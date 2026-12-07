-- Admin controls: deactivate accounts, write off inventory, and log lab desk activity.

alter table public.audit_log drop constraint audit_log_category_check;
alter table public.audit_log add constraint audit_log_category_check
  check (category in ('people', 'inventory', 'reports', 'classes', 'labs', 'desk'));

------------------------------------------------------------------ Deactivate accounts
alter table public.profiles
  add column deactivated_at timestamptz,
  add column deactivated_by uuid references public.profiles (id);

-- p_active false = deactivate (can't sign in, history kept), true = reactivate.
create or replace function public.admin_set_active(p_user uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  if not public.is_admin() then
    raise exception 'Only the admin can do this.';
  end if;
  if p_user = auth.uid() then
    raise exception 'You can''t deactivate your own account.';
  end if;
  if not p_active and exists (select 1 from public.material_requests r
                              where r.requested_by = p_user and r.status = 'released') then
    raise exception 'This person''s group still has items out. Wait until they are returned.';
  end if;

  update public.profiles
  set deactivated_at = case when p_active then null else now() end,
      deactivated_by = case when p_active then null else auth.uid() end
  where id = p_user
  returning coalesce(nullif(full_name, ''), email) into who;
  if who is null then
    raise exception 'Account not found.';
  end if;

  -- Block (or allow) sign-in. If this project can't touch auth tables, the app still signs them out.
  begin
    update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end where id = p_user;
    if not p_active then
      delete from auth.sessions where user_id = p_user;
    end if;
  exception when others then null;
  end;

  perform public.audit('people', case when p_active then 'Reactivated account' else 'Deactivated account' end, who);
end $$;
revoke execute on function public.admin_set_active(uuid, boolean) from public, anon;
grant execute on function public.admin_set_active(uuid, boolean) to authenticated;

-- Deactivated NAS are never on duty and get no alerts.
create or replace function public.on_duty(p_department smallint)
returns table (nas_id uuid, name text, ends time)
language sql stable security definer set search_path = '' as $$
  with now_ph as (select (now() at time zone 'Asia/Manila') as t)
  select s.nas_id, coalesce(nullif(p.full_name, ''), p.email), max(s.ends)
  from public.nas_shifts s
  join public.profiles p on p.id = s.nas_id
  cross join now_ph n
  where p.role = 'nas' and p.deactivated_at is null
    and s.department_id = p_department
    and s.weekday = extract(dow from n.t)
    and n.t::time >= s.starts and n.t::time < s.ends
  group by s.nas_id, p.full_name, p.email
  order by 2
$$;

create or replace function public.class_nas(p_class uuid)
returns uuid[] language plpgsql stable security definer set search_path = '' as $$
declare
  dept smallint;
  duty uuid[];
begin
  select department_id into dept from public.classes where id = p_class;
  if dept is not null then
    select array_agg(d.nas_id) into duty from public.on_duty(dept) d;
    if coalesce(array_length(duty, 1), 0) > 0 then
      return duty;
    end if;
  end if;
  return (select coalesce(array_agg(p.id), '{}') from public.profiles p
          where p.role = 'nas' and p.deactivated_at is null
            and (p.department_id is null or dept is null or p.department_id = dept));
end $$;

------------------------------------------------------------------ Write off inventory
create table public.inventory_writeoffs (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items (id) on delete cascade,
  quantity integer not null check (quantity > 0),
  reason text not null check (reason in ('broken', 'lost', 'used_up', 'other')),
  note text not null default '',
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);
create index inventory_writeoffs_item on public.inventory_writeoffs (item_id, created_at desc);
alter table public.inventory_writeoffs enable row level security;
create policy "Lab staff see write-offs" on public.inventory_writeoffs for select to authenticated using (public.is_lab_staff());
grant select on public.inventory_writeoffs to authenticated;

-- The stock trigger skips its own "Changed stock" line during a write-off (the write-off line says it all).
create or replace function public.audit_inventory()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_lab text;
begin
  if coalesce(current_setting('labtrack.writeoff', true), '') = '1' then
    return null;
  end if;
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

create or replace function public.admin_write_off(p_item uuid, p_quantity integer, p_reason text, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  it public.inventory_items;
  v_free bigint;
  v_lab text;
begin
  if not public.is_admin() then
    raise exception 'Only the admin can write off items.';
  end if;
  if p_reason not in ('broken', 'lost', 'used_up', 'other') then
    raise exception 'Pick a reason.';
  end if;
  if p_reason = 'other' and coalesce(trim(p_note), '') = '' then
    raise exception 'Say why in the note.';
  end if;
  select * into it from public.inventory_items where id = p_item for update;
  if it.id is null then
    raise exception 'Item not found.';
  end if;
  select it.total_qty - coalesce(sum(ri.quantity), 0) into v_free
  from public.request_items ri join public.material_requests r on r.id = ri.request_id
  where ri.item_id = it.id and r.status in ('approved', 'released');
  if coalesce(p_quantity, 0) < 1 or p_quantity > v_free then
    raise exception 'You can write off 1 to % (the rest are out or reserved).', greatest(v_free, 0);
  end if;

  insert into public.inventory_writeoffs (item_id, quantity, reason, note) values (it.id, p_quantity, p_reason, coalesce(trim(p_note), ''));
  perform set_config('labtrack.writeoff', '1', true);
  update public.inventory_items set total_qty = total_qty - p_quantity where id = it.id;
  perform set_config('labtrack.writeoff', '', true);

  select code into v_lab from public.departments where id = it.department_id;
  perform public.audit('inventory', 'Wrote off',
    v_lab || ' · ' || it.name || ' × ' || p_quantity || ' (' || replace(p_reason, '_', ' ') || ')'
      || case when coalesce(trim(p_note), '') <> '' then ': ' || trim(p_note) else '' end
      || ' · ' || it.total_qty || ' → ' || (it.total_qty - p_quantity) || ' ' || it.unit,
    '/inventory/item/' || it.id);
end $$;
revoke execute on function public.admin_write_off(uuid, integer, text, text) from public, anon;
grant execute on function public.admin_write_off(uuid, integer, text, text) to authenticated;

------------------------------------------------------------------ Lab desk activity in the log
create or replace function public.audit_request_status()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_what text;
  v_label text;
begin
  if new.status is not distinct from old.status then
    return null;
  end if;
  v_what := case new.status
    when 'approved' then 'Approved request'
    when 'rejected' then 'Rejected request'
    when 'released' then 'Handed out items'
    when 'returned' then 'Took back items'
    when 'cleared' then 'Checked: all good'
    when 'flagged' then 'Checked: problem found'
    else null end;
  if v_what is null then
    return null; -- students cancelling isn't desk activity
  end if;
  select g.name || ' · ' || c.subject_code || ' ' || c.section || ' · ' || e.title
         || case when new.code is not null then ' · #' || new.code else '' end
    into v_label
  from public.groups g, public.classes c, public.experiments e
  where g.id = new.group_id and c.id = new.class_id and e.id = new.experiment_id;
  perform public.audit('desk', v_what, coalesce(v_label, ''), '/requests/' || new.id);
  return null;
end $$;
drop trigger if exists audit_request_status on public.material_requests;
create trigger audit_request_status after update of status on public.material_requests
  for each row execute function public.audit_request_status();

create or replace function public.audit_report_resolution()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_group text;
begin
  if new.resolution is null or new.resolution is not distinct from old.resolution then
    return null;
  end if;
  select g.name into v_group from public.material_requests r join public.groups g on g.id = r.group_id where r.id = new.request_id;
  perform public.audit('desk',
    case new.resolution when 'charged' then 'Marked group at fault' when 'replaced' then 'Replaced item' else 'No fault' end,
    coalesce(v_group, '') || ' · ' || new.item_name || ' (' || new.kind || ')'
      || case when new.resolution_note <> '' then ': ' || new.resolution_note else '' end,
    '/requests/' || new.request_id);
  return null;
end $$;
drop trigger if exists audit_report_resolution on public.issue_reports;
create trigger audit_report_resolution after update of resolution on public.issue_reports
  for each row execute function public.audit_report_resolution();

create or replace function public.audit_class_created()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.audit('classes', 'Created class', new.subject_code || ' ' || new.section || ' · ' || new.subject_name, '/classes/' || new.id);
  return null;
end $$;
drop trigger if exists audit_class_created on public.classes;
create trigger audit_class_created after insert on public.classes
  for each row execute function public.audit_class_created();
