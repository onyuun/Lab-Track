-- Manual links, request codes (QR), return-by time and overdue reminders,
-- asset tags per borrowing, class announcements and the admin audit log.

------------------------------------------------------------------ Manual links
alter table public.classes add column manual_url text check (manual_url ~* '^https?://');
alter table public.experiments add column manual_url text check (manual_url ~* '^https?://');
update storage.buckets set file_size_limit = 10485760 where id = 'lab-manuals'; -- 10 MB

------------------------------------------------------------------ Request code (QR)
alter table public.material_requests
  add column code text generated always as (upper(left(id::text, 6))) stored,
  add column due_at timestamptz,
  add column overdue_notified_at timestamptz;
create index material_requests_code_idx on public.material_requests (code);

------------------------------------------------------------------ Asset tags + return-by time
alter table public.request_items add column asset_tags text not null default '';

-- NAS hands out the items: same as nas_act('release'), plus the return-by time and asset tags.
-- p_tags: [{"id": "<request_item id>", "tags": "DT-03, DT-04"}]
create or replace function public.nas_release(p_request uuid, p_due_at timestamptz, p_tags jsonb default '[]')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_due_at is null or p_due_at < now() - interval '5 minutes' then
    raise exception 'Pick a return time later than now.';
  end if;
  perform public.nas_act(p_request, 'release');
  update public.material_requests set due_at = p_due_at where id = p_request;
  update public.request_items ri set asset_tags = left(trim(t ->> 'tags'), 200)
  from jsonb_array_elements(coalesce(p_tags, '[]')) t
  where ri.request_id = p_request and ri.id = (t ->> 'id')::uuid;
end $$;

-- Every 10 minutes: tell the group (and the lab's NAS) once when items are late.
create or replace function public.notify_overdue()
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select m.id, m.class_id, m.group_id, m.due_at, g.name as group_name
    from public.material_requests m join public.groups g on g.id = m.group_id
    where m.status = 'released' and m.due_at < now() and m.overdue_notified_at is null
  loop
    perform public.notify(public.group_people(r.group_id), 'Items are overdue',
      'Please return everything to the lab desk now. Your leader''s ID is held until then.', '/requests/' || r.id);
    perform public.notify(public.class_nas(r.class_id), r.group_name || ' is late returning items', '', '/requests/' || r.id);
    update public.material_requests set overdue_notified_at = now() where id = r.id;
  end loop;
end $$;

create extension if not exists pg_cron;
select cron.unschedule('labtrack-overdue') where exists (select 1 from cron.job where jobname = 'labtrack-overdue');
select cron.schedule('labtrack-overdue', '*/10 * * * *', 'select public.notify_overdue()');

------------------------------------------------------------------ Announcements
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id),
  body text not null check (length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index announcements_class_idx on public.announcements (class_id, created_at desc);

alter table public.announcements enable row level security;
create policy "Class sees announcements" on public.announcements for select to authenticated using (public.can_see_class(class_id));
create policy "Class teacher posts" on public.announcements for insert to authenticated
  with check (public.is_class_faculty(class_id) and author_id = auth.uid()
              and not exists (select 1 from public.classes c where c.id = class_id and c.archived));
create policy "Class teacher deletes posts" on public.announcements for delete to authenticated using (public.is_class_faculty(class_id));
grant select, insert, delete on public.announcements to authenticated;

create or replace function public.notify_announcement()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify(
    (select coalesce(array_agg(student_id), '{}') from public.class_members where class_id = new.class_id),
    'New announcement · ' || (select subject_code || ' ' || section from public.classes where id = new.class_id),
    left(new.body, 140), '/classes/' || new.class_id);
  return null;
end $$;
create trigger notify_announcement after insert on public.announcements
  for each row execute function public.notify_announcement();

------------------------------------------------------------------ Audit log (admin only)
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  category text not null check (category in ('people', 'inventory', 'reports', 'classes')),
  action text not null,
  details text not null default '',
  link text not null default '',
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);

alter table public.audit_log enable row level security;
create policy "Admin reads the audit log" on public.audit_log for select to authenticated using (public.is_admin());
grant select on public.audit_log to authenticated;

create or replace function public.audit(p_category text, p_action text, p_details text, p_link text default '')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, category, action, details, link)
  values (auth.uid(), p_category, p_action, coalesce(p_details, ''), coalesce(p_link, ''))
$$;

create or replace function public.audit_profiles()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role or new.department_id is distinct from old.department_id then
    perform public.audit('people', 'Changed role',
      coalesce(nullif(new.full_name, ''), new.email) || ': ' || old.role || ' → ' || new.role
      || coalesce(' (' || (select code from public.departments where id = new.department_id) || ')', ''));
  end if;
  return null;
end $$;
create trigger audit_profiles after update of role, department_id on public.profiles
  for each row execute function public.audit_profiles();

create or replace function public.audit_inventory()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_lab text;
begin
  select code into v_lab from public.departments where id = coalesce(new.department_id, old.department_id);
  if tg_op = 'INSERT' then
    perform public.audit('inventory', 'Added item', v_lab || ' · ' || new.name || ' · ' || new.total_qty || ' ' || new.unit, '/inventory/item/' || new.id);
  elsif tg_op = 'DELETE' then
    perform public.audit('inventory', 'Removed item', v_lab || ' · ' || old.name);
  elsif new.total_qty <> old.total_qty then
    perform public.audit('inventory', 'Changed stock', v_lab || ' · ' || new.name || ': ' || old.total_qty || ' → ' || new.total_qty || ' ' || new.unit, '/inventory/item/' || new.id);
  elsif new.name <> old.name or new.low_stock_at <> old.low_stock_at or new.asset_tags <> old.asset_tags then
    perform public.audit('inventory', 'Edited item', v_lab || ' · ' || new.name, '/inventory/item/' || new.id);
  end if;
  return null;
end $$;
create trigger audit_inventory after insert or update or delete on public.inventory_items
  for each row execute function public.audit_inventory();

create or replace function public.audit_findings()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_who text;
begin
  select coalesce(nullif(full_name, ''), email) into v_who from public.profiles where id = new.charged_to;
  if new.sent_at is not null and old.sent_at is null then
    perform public.audit('reports', 'Sent to accounting',
      v_who || ' · ' || new.item_name || ' × ' || new.quantity || ' · ₱' || to_char(new.charge, 'FM999,990.00'), '/requests/' || new.request_id);
  elsif new.dismissed_at is not null and old.dismissed_at is null then
    perform public.audit('reports', 'Dismissed report',
      v_who || ' · ' || new.item_name || coalesce(' · ' || nullif(new.admin_note, ''), ''), '/requests/' || new.request_id);
  end if;
  return null;
end $$;
create trigger audit_findings after update of sent_at, dismissed_at on public.request_findings
  for each row execute function public.audit_findings();

create or replace function public.audit_classes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.archived <> old.archived then
    perform public.audit('classes', case when new.archived then 'Ended class' else 'Restored class' end,
      new.subject_code || ' ' || new.section, '/classes/' || new.id);
  end if;
  return null;
end $$;
create trigger audit_classes after update of archived on public.classes
  for each row execute function public.audit_classes();

------------------------------------------------------------------ Grants
revoke execute on function public.nas_release(uuid, timestamptz, jsonb) from public, anon;
grant execute on function public.nas_release(uuid, timestamptz, jsonb) to authenticated;
revoke execute on function public.notify_overdue() from public, anon, authenticated;
revoke execute on function public.audit(text, text, text, text) from public, anon, authenticated;
