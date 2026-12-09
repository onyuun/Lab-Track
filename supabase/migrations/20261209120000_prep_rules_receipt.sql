-- Prep list for the NAS, lab rules agreement, and borrow receipts.

------------------------------------------------------------------ Lab rules agreement
-- A group leader agrees to the lab rules once, before their first request.
alter table public.profiles
  add column if not exists rules_agreed_at timestamptz,
  add column if not exists rules_version smallint;

create or replace function public.agree_lab_rules(p_version smallint)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_at timestamptz := now();
begin
  if auth.uid() is null then
    raise exception 'Please sign in first.';
  end if;
  update public.profiles set rules_agreed_at = v_at, rules_version = p_version where id = auth.uid();
  return v_at;
end $$;
revoke execute on function public.agree_lab_rules(smallint) from public, anon;
grant execute on function public.agree_lab_rules(smallint) to authenticated;

-- Requests sent from the app need the leader's agreement first.
create or replace function public.request_rules_check()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.requested_by = auth.uid()
     and not exists (select 1 from public.profiles where id = new.requested_by and rules_agreed_at is not null) then
    raise exception 'Read and agree to the lab rules before sending a request.';
  end if;
  return new;
end $$;
revoke execute on function public.request_rules_check() from public, anon, authenticated;

drop trigger if exists request_rules_check on public.material_requests;
create trigger request_rules_check
  before insert on public.material_requests
  for each row execute function public.request_rules_check();

------------------------------------------------------------------ Prep list
-- What upcoming lab days need, so the NAS can prepare before students arrive.
-- One entry per experiment with a lab date in the range, in classes that are still running.
create or replace function public.prep_list(p_from date, p_to date, p_department smallint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_lab_staff() then
    raise exception 'Only the NAS and the admin can see the prep list.';
  end if;
  if p_to < p_from or p_to - p_from > 31 then
    raise exception 'Pick up to a month at a time.';
  end if;

  with sessions as (
    select e.id, e.title, e.lab_date, e.groups_choose_materials,
           c.id as class_id, c.subject_code || ' ' || c.section as class_label, c.subject_name,
           c.schedule, c.room, c.department_id,
           coalesce(nullif(p.full_name, ''), p.email) as teacher,
           (select count(*) from public.groups g where g.class_id = c.id) as groups,
           (select count(distinct m.group_id) from public.material_requests m
             where m.experiment_id = e.id and m.status not in ('rejected', 'cancelled')) as requested
    from public.experiments e
    join public.classes c on c.id = e.class_id
    left join public.profiles p on p.id = c.faculty_id
    where e.lab_date between p_from and p_to
      and not e.archived and not c.archived
      and (p_department is null or c.department_id = p_department)
  )
  select jsonb_build_object(
    'sessions', coalesce((select jsonb_agg(jsonb_build_object(
        'experiment_id', s.id, 'title', s.title, 'lab_date', s.lab_date,
        'groups_choose_materials', s.groups_choose_materials,
        'class_id', s.class_id, 'class_label', s.class_label, 'subject_name', s.subject_name,
        'schedule', s.schedule, 'room', s.room, 'department_id', s.department_id, 'teacher', s.teacher,
        'groups', s.groups, 'requested', s.requested,
        'materials', coalesce((select jsonb_agg(jsonb_build_object(
            'item_id', m.item_id, 'item_name', coalesce(i.name, m.item_name),
            'unit', coalesce(i.unit, 'pcs'), 'per_group', m.quantity) order by m.position)
          from public.experiment_materials m
          left join public.inventory_items i on i.id = m.item_id
          where m.experiment_id = s.id), '[]'))
        order by s.lab_date, s.class_label) from sessions s), '[]'),
    'stock', coalesce((select jsonb_agg(jsonb_build_object(
        'item_id', i.id, 'name', i.name, 'unit', i.unit, 'total_qty', i.total_qty,
        'out_now', st.out_now, 'reserved', st.reserved))
      from public.inventory_items i
      cross join lateral public.inventory_stock_ids(array[i.id]) st
      where i.id in (select m.item_id from public.experiment_materials m join sessions s on s.id = m.experiment_id)), '[]')
  ) into result;
  return result;
end $$;
revoke execute on function public.prep_list(date, date, smallint) from public, anon;
grant execute on function public.prep_list(date, date, smallint) to authenticated;

------------------------------------------------------------------ Borrow receipt
-- Everything a printed receipt shows, for anyone who can see the request.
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
                 'quantity', quantity, 'charge', charge, 'sent', sent_at is not null,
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
