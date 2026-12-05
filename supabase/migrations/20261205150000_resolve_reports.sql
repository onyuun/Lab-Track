-- The NAS settles each problem a group reports: replace the item, charge the leader, or no fault.

alter table public.issue_reports
  add column resolution text check (resolution in ('replaced', 'charged', 'no_fault')),
  add column resolution_note text not null default '',
  add column resolved_by uuid references public.profiles (id),
  add column resolved_at timestamptz;

alter table public.request_findings
  add column report_id uuid references public.issue_reports (id) on delete set null;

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
  if p_resolution = 'charged' and coalesce(p_charge, 0) <= 0 then
    raise exception 'Enter the amount to charge.';
  end if;

  update public.issue_reports set
    resolution = p_resolution,
    resolution_note = coalesce(trim(p_note), ''),
    resolved_by = auth.uid(),
    resolved_at = now()
  where id = p_report;

  if p_resolution = 'charged' then
    insert into public.request_findings (request_id, item_name, problem, quantity, charge, note, charged_to, recorded_by, report_id)
    values (rep.request_id, rep.item_name, case when rep.kind = 'missing' then 'missing' else 'damaged' end, 1,
            p_charge, coalesce(nullif(trim(p_note), ''), rep.details), req.requested_by, auth.uid(), rep.id);
  end if;
end;
$$;

revoke execute on function public.nas_resolve_report(uuid, text, text, numeric) from public, anon;
grant execute on function public.nas_resolve_report(uuid, text, text, numeric) to authenticated;
