-- NAS see whether a damaged or missing item is cleared, never how much it cost.
-- Faculty, admin and the charged student still see the amounts.

-- 1. Nobody reads request_findings.charge straight from the table any more.
revoke select on public.request_findings from anon, authenticated;
grant select (id, request_id, item_name, problem, quantity, note, charged_to, recorded_by, settled, created_at,
              report_id, sent_at, sent_by, item_id, dismissed_at, dismissed_by, admin_note)
  on public.request_findings to authenticated;

-- 2. Amounts come from here instead: rows the caller can see, and nothing at all for NAS accounts.
create or replace function public.finding_charges(p_ids uuid[])
returns table (id uuid, charge numeric) language sql stable security definer set search_path = '' as $$
  select f.id, f.charge
  from public.request_findings f
  where f.id = any (p_ids)
    and public.my_role() in ('student', 'faculty', 'admin')
    and public.can_see_request(f.request_id)
$$;
revoke execute on function public.finding_charges(uuid[]) from public, anon;
grant execute on function public.finding_charges(uuid[]) to authenticated;

-- 3. The borrow receipt leaves the amount out (null) for NAS accounts.
create or replace function public.request_receipt(p_request uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r public.material_requests;
  result jsonb;
begin
  if not public.can_see_request(p_request) then
    raise exception 'This request doesn''t exist or isn''t yours to see.';
  end if;
  select * into r from public.material_requests where id = p_request;

  select jsonb_build_object(
    'id', r.id, 'code', r.code, 'status', r.status, 'note', r.note, 'staff_note', r.staff_note,
    'created_at', r.created_at, 'approved_at', r.approved_at, 'released_at', r.released_at,
    'due_at', r.due_at, 'returned_at', r.returned_at, 'checked_at', r.checked_at,
    'pickup_checked_at', r.pickup_checked_at, 'id_held', r.id_held, 'id_returned', r.id_returned,
    'experiment', (select title from public.experiments where id = r.experiment_id),
    'lab_date', (select lab_date from public.experiments where id = r.experiment_id),
    'class', (select jsonb_build_object('label', c.subject_code || ' ' || c.section, 'name', c.subject_name,
                'room', c.room, 'schedule', c.schedule,
                'teacher', (select coalesce(nullif(full_name, ''), email) from public.profiles where id = c.faculty_id),
                'lab', (select name from public.departments where id = c.department_id))
              from public.classes c where c.id = r.class_id),
    'group', (select name from public.groups where id = r.group_id),
    'leader', (select jsonb_build_object('name', coalesce(nullif(full_name, ''), email), 'id_number', id_number,
                 'rules_agreed_at', rules_agreed_at)
               from public.profiles where id = r.requested_by),
    'members', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(nullif(p.full_name, ''), p.email),
                   'id_number', p.id_number, 'leader', gm.is_leader) order by gm.is_leader desc, p.full_name)
                 from public.group_members gm join public.profiles p on p.id = gm.student_id
                 where gm.group_id = r.group_id), '[]'),
    'handled_by', (select coalesce(nullif(full_name, ''), email) from public.profiles where id = r.handled_by),
    'checked_by', (select coalesce(nullif(full_name, ''), email) from public.profiles where id = r.checked_by),
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', item_name, 'quantity', quantity,
                 'asset_tags', asset_tags, 'is_extra', is_extra) order by position, item_name)
               from public.request_items where request_id = r.id), '[]'),
    'findings', coalesce((select jsonb_agg(jsonb_build_object('item_name', item_name, 'problem', problem,
                 'quantity', quantity,
                 'charge', case when public.my_role() = 'nas' then null else charge end, 'sent', sent_at is not null,
                 'dismissed', dismissed_at is not null) order by created_at)
               from public.request_findings where request_id = r.id), '[]'),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('item_name', item_name, 'kind', kind,
                 'timing', timing, 'resolution', resolution) order by created_at)
               from public.issue_reports where request_id = r.id), '[]')
  ) into result;
  return result;
end $$;
revoke execute on function public.request_receipt(uuid) from public, anon;
grant execute on function public.request_receipt(uuid) to authenticated;
