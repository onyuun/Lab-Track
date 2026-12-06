-- Stop "it came broken" claims for things a group broke itself.
-- 1. The group leader checks the items at pickup and confirms.
-- 2. "Came broken" only counts within 15 minutes of release (and before that confirmation);
--    later reports are "broke during use" and the NAS can mark the group at fault (Admin prices it).
-- 3. The NAS sees the item's last return checks.
-- 4. Broken-item reports need a photo.

------------------------------------------------------------------ Pickup check
alter table public.material_requests
  add column pickup_checked_at timestamptz,
  add column pickup_checked_by uuid references public.profiles (id),
  add column checked_by uuid references public.profiles (id);

-- Remember who did the return check (nas_act sets checked_at).
create or replace function public.set_checked_by()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.checked_at is distinct from old.checked_at and new.checked_at is not null then
    new.checked_by := auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists set_checked_by on public.material_requests;
create trigger set_checked_by before update of checked_at on public.material_requests
  for each row execute function public.set_checked_by();

create or replace function public.confirm_pickup(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare req public.material_requests;
begin
  select * into req from public.material_requests where id = p_request for update;
  if req.id is null then
    raise exception 'Request not found.';
  end if;
  if not exists (select 1 from public.group_members
                 where group_id = req.group_id and student_id = auth.uid() and is_leader) then
    raise exception 'Only the group leader can confirm the pickup check.';
  end if;
  if req.status <> 'released' then
    raise exception 'You can only confirm items your group has with them.';
  end if;
  if req.pickup_checked_at is not null then
    return;
  end if;
  update public.material_requests set pickup_checked_at = now(), pickup_checked_by = auth.uid() where id = p_request;
end $$;

revoke execute on function public.confirm_pickup(uuid) from public, anon;
grant execute on function public.confirm_pickup(uuid) to authenticated;

------------------------------------------------------------------ Report timing + photo
alter table public.issue_reports
  add column timing text check (timing in ('at_pickup', 'during_use')),
  add column photo_path text,
  add column item_id uuid references public.inventory_items (id) on delete set null;

create or replace function public.prepare_issue_report()
returns trigger language plpgsql security definer set search_path = '' as $$
declare req public.material_requests;
begin
  select * into req from public.material_requests where id = new.request_id;

  if new.kind = 'broken' and coalesce(new.photo_path, '') = '' then
    raise exception 'Add a photo of the broken item.';
  end if;
  if new.photo_path is not null and new.photo_path not like new.request_id::text || '/%' then
    raise exception 'That photo does not belong to this request.';
  end if;

  -- Set here, never by the student.
  new.timing := case
    when req.status = 'approved' then 'at_pickup'
    when req.status = 'released' and req.pickup_checked_at is null
         and req.released_at > now() - interval '15 minutes' then 'at_pickup'
    else 'during_use'
  end;
  new.resolution := null;
  new.resolved_by := null;
  new.resolved_at := null;

  select ri.item_id into new.item_id from public.request_items ri
  where ri.request_id = new.request_id and lower(ri.item_name) = lower(new.item_name) and ri.item_id is not null
  limit 1;
  return new;
end $$;

drop trigger if exists prepare_issue_report on public.issue_reports;
create trigger prepare_issue_report before insert on public.issue_reports
  for each row execute function public.prepare_issue_report();

-- Private photo bucket: <request id>/<file>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 2097152, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.report_photo_request(p_name text)
returns uuid language sql immutable set search_path = '' as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f-]{36}$' then split_part(p_name, '/', 1)::uuid end
$$;

drop policy if exists "Group uploads report photos" on storage.objects;
create policy "Group uploads report photos" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'report-photos'
    and exists (select 1 from public.material_requests r
                where r.id = public.report_photo_request(name) and public.is_group_member(r.group_id)
                  and r.status in ('approved', 'released', 'returned'))
  );
drop policy if exists "Request viewers see report photos" on storage.objects;
create policy "Request viewers see report photos" on storage.objects for select to authenticated
  using (bucket_id = 'report-photos' and public.can_see_request(public.report_photo_request(name)));

------------------------------------------------------------------ NAS settles a report
-- 'charged' = the group is at fault. Only for reports made after the pickup window.
-- The NAS never sets a price: it goes to Admin "To review" like a return finding.
create or replace function public.nas_resolve_report(p_report uuid, p_resolution text, p_note text default '', p_charge numeric default 0)
returns void language plpgsql security definer set search_path = '' as $$
declare
  rep public.issue_reports;
  req public.material_requests;
begin
  if not public.is_lab_staff() then
    raise exception 'Only NAS staff can do this.';
  end if;
  if p_resolution not in ('replaced', 'charged', 'no_fault') then
    raise exception 'Unknown resolution.';
  end if;

  select * into rep from public.issue_reports where id = p_report for update;
  if rep.id is null then
    raise exception 'Report not found.';
  end if;
  if rep.resolution is not null then
    raise exception 'This problem was already settled. Refresh the page.';
  end if;
  select * into req from public.material_requests where id = rep.request_id;
  if req.status not in ('approved', 'released', 'returned') then
    raise exception 'This request is already %, so its problems can no longer change.', req.status;
  end if;
  if p_resolution = 'charged' and rep.timing = 'at_pickup' then
    raise exception 'This was reported at pickup, so the group can''t be charged for it.';
  end if;

  update public.issue_reports set
    resolution = p_resolution,
    resolution_note = coalesce(trim(p_note), ''),
    resolved_by = auth.uid(),
    resolved_at = now()
  where id = p_report;

  if p_resolution = 'charged' then
    insert into public.request_findings (request_id, item_id, item_name, problem, quantity, charge, note, charged_to, recorded_by, report_id)
    values (rep.request_id, rep.item_id, rep.item_name, case when rep.kind = 'missing' then 'missing' else 'damaged' end, 1,
            0, coalesce(nullif(trim(p_note), ''), rep.details), req.requested_by, auth.uid(), rep.id);
  end if;
end;
$$;

------------------------------------------------------------------ Item history for the NAS
-- The last return checks of the same item in the same lab, before this report.
create or replace function public.report_item_history(p_report uuid)
returns table (request_id uuid, checked_at timestamptz, checked_by_name text, group_name text, class_label text, asset_tags text, had_problem boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  rep public.issue_reports;
  dept smallint;
begin
  if not public.is_lab_staff() then
    raise exception 'Only lab staff can see item history.';
  end if;
  select * into rep from public.issue_reports where id = p_report;
  select c.department_id into dept from public.material_requests m join public.classes c on c.id = m.class_id where m.id = rep.request_id;

  return query
  select m.id, m.checked_at, coalesce(nullif(p.full_name, ''), p.email), g.name, c.subject_code || ' ' || c.section, ri.asset_tags,
         exists (select 1 from public.request_findings f
                 where f.request_id = m.id and (f.item_id = ri.item_id or lower(f.item_name) = lower(ri.item_name)))
         or exists (select 1 from public.issue_reports x
                    where x.request_id = m.id and (x.item_id = ri.item_id or lower(x.item_name) = lower(ri.item_name)))
  from public.request_items ri
  join public.material_requests m on m.id = ri.request_id
  join public.classes c on c.id = m.class_id
  join public.groups g on g.id = m.group_id
  left join public.profiles p on p.id = m.checked_by
  where m.id <> rep.request_id
    and m.checked_at is not null
    and m.checked_at < rep.created_at
    and c.department_id = dept
    and ((rep.item_id is not null and ri.item_id = rep.item_id) or lower(ri.item_name) = lower(rep.item_name))
  order by m.checked_at desc
  limit 3;
end $$;

revoke execute on function public.report_item_history(uuid) from public, anon;
grant execute on function public.report_item_history(uuid) to authenticated;
