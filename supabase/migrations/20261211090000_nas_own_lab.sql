-- Each NAS works only in their own lab.
-- A NAS sees and acts on requests, classes, inventory, write-offs, duty hours and people of the lab the
-- admin assigned them to. A NAS with no lab assigned sees none until the admin sets one. The admin still sees every lab.

------------------------------------------------------------------ Helpers
-- The signed-in person's lab.
create or replace function public.my_lab()
returns smallint language sql stable security definer set search_path = '' as $$
  select department_id from public.profiles where id = auth.uid()
$$;

-- Can the signed-in lab staff member see this lab? Admin: every lab. NAS: only their own.
create or replace function public.staff_sees_lab(p_dept smallint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.deactivated_at is null
      and (p.role = 'admin' or (p.role = 'nas' and p.department_id is not null and p.department_id = p_dept))
  )
$$;

create or replace function public.class_lab(p_class uuid)
returns smallint language sql stable security definer set search_path = '' as $$
  select department_id from public.classes where id = p_class
$$;

revoke execute on function public.my_lab() from public, anon;
revoke execute on function public.staff_sees_lab(smallint) from public, anon;
revoke execute on function public.class_lab(uuid) from public, anon;
grant execute on function public.my_lab() to authenticated;
grant execute on function public.staff_sees_lab(smallint) to authenticated;
grant execute on function public.class_lab(uuid) to authenticated;

------------------------------------------------------------------ Classes and requests
create or replace function public.can_see_class(p_class uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classes c
    where c.id = p_class
      and (
        c.faculty_id = auth.uid()
        or exists (select 1 from public.class_members m where m.class_id = c.id and m.student_id = auth.uid())
        or public.staff_sees_lab(c.department_id)
      )
  )
$$;

create or replace function public.can_see_request(p_request uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.material_requests r
    join public.classes c on c.id = r.class_id
    where r.id = p_request
      and (
        public.is_group_member(r.group_id)
        or c.faculty_id = auth.uid()
        or public.staff_sees_lab(c.department_id)
      )
  )
$$;

drop policy if exists "See own classes" on public.classes;
create policy "See own classes"
  on public.classes for select to authenticated using (
    faculty_id = (select auth.uid()) or public.is_class_member(id) or public.staff_sees_lab(department_id)
  );

drop policy if exists "Group, teacher and lab staff see done marks" on public.experiment_done;
create policy "Group, teacher and lab staff see done marks"
  on public.experiment_done for select to authenticated using (
    public.is_group_member(group_id) or public.is_class_faculty(class_id) or public.staff_sees_lab(public.class_lab(class_id))
  );

------------------------------------------------------------------ Inventory, write-offs, duty hours
-- Students and teachers still see every lab's item list (to pick materials); a NAS sees only their lab's.
drop policy if exists "Everyone signed in sees the inventory" on public.inventory_items;
create policy "Everyone signed in sees the inventory"
  on public.inventory_items for select to authenticated using (
    (select public.my_role()) <> 'nas' or public.staff_sees_lab(department_id)
  );

drop policy if exists "Lab staff see write-offs" on public.inventory_writeoffs;
create policy "Lab staff see write-offs"
  on public.inventory_writeoffs for select to authenticated using (
    public.staff_sees_lab((select i.department_id from public.inventory_items i where i.id = item_id))
  );

drop policy if exists "Lab staff see shifts" on public.nas_shifts;
create policy "Lab staff see shifts"
  on public.nas_shifts for select to authenticated using (public.staff_sees_lab(department_id));

------------------------------------------------------------------ People
-- A NAS sees lab staff, plus the students and teachers of classes in their own lab.
create or replace function public.nas_can_see_person(p_person uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles me
    where me.id = auth.uid() and me.role = 'nas' and me.department_id is not null
      and (
        exists (select 1 from public.profiles x where x.id = p_person and x.role in ('nas', 'admin'))
        or exists (select 1 from public.class_members m join public.classes c on c.id = m.class_id
                   where m.student_id = p_person and c.department_id = me.department_id)
        or exists (select 1 from public.classes c where c.faculty_id = p_person and c.department_id = me.department_id)
      )
  )
$$;
revoke execute on function public.nas_can_see_person(uuid) from public, anon;
grant execute on function public.nas_can_see_person(uuid) to authenticated;

drop policy if exists "Read own profile, classmates' teachers and own students" on public.profiles;
create policy "Read own profile, classmates' teachers and own students"
  on public.profiles for select to authenticated using (
    id = (select auth.uid())
    or (select public.my_role()) = 'admin'
    or ((select public.my_role()) = 'nas' and public.nas_can_see_person(id))
    or exists (
      select 1 from public.class_members m
      join public.classes c on c.id = m.class_id
      where (m.student_id = profiles.id and c.faculty_id = (select auth.uid()))
         or (c.faculty_id = profiles.id and m.student_id = (select auth.uid()))
    )
  );

------------------------------------------------------------------ Desk actions only in the NAS's own lab

CREATE OR REPLACE FUNCTION public.nas_act(p_request uuid, p_action text, p_note text DEFAULT ''::text, p_findings jsonb DEFAULT '[]'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.material_requests;
  v_from text;
  v_to text;
  v_note text := coalesce(trim(p_note), '');
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'nas') then
    raise exception 'Only the NAS on duty can do this.';
  end if;
  select * into r from public.material_requests where id = p_request for update;
  if r.id is null then
    raise exception 'Request not found.';
  end if;
  if not public.staff_sees_lab(public.class_lab(r.class_id)) then
    raise exception 'This request belongs to another lab''s desk.';
  end if;
  select f, t into v_from, v_to from (values
    ('approve', 'submitted', 'approved'),
    ('reject', 'submitted', 'rejected'),
    ('release', 'approved', 'released'),
    ('return', 'released', 'returned'),
    ('clear', 'returned', 'cleared'),
    ('flag', 'returned', 'flagged')
  ) as steps(a, f, t) where a = p_action;
  if v_to is null then
    raise exception 'Unknown action.';
  end if;
  if r.status <> v_from then
    raise exception 'This request is already %. Refresh the page.', r.status;
  end if;
  if p_action = 'reject' and v_note = '' then
    raise exception 'Say why it was rejected, so the group knows what to do.';
  end if;
  update public.material_requests set
    status = v_to,
    staff_note = case when v_note <> '' then v_note else staff_note end,
    handled_by = auth.uid(),
    updated_at = now(),
    approved_at = case when p_action = 'approve' then now() else approved_at end,
    released_at = case when p_action = 'release' then now() else released_at end,
    returned_at = case when p_action = 'return' then now() else returned_at end,
    checked_at = case when p_action in ('clear', 'flag') then now() else checked_at end,
    id_held = case when p_action = 'release'
      then (select nullif(id_number, '') from public.profiles where id = r.requested_by) else id_held end,
    id_returned = case when p_action in ('clear', 'flag') then true else id_returned end
  where id = p_request;
  if p_action = 'flag' then
    if jsonb_typeof(p_findings) <> 'array' or jsonb_array_length(p_findings) = 0 then
      raise exception 'List what was missing or damaged.';
    end if;
    insert into public.request_findings (request_id, item_id, item_name, problem, quantity, charge, note, charged_to, recorded_by)
    select p_request,
           (select ri.item_id from public.request_items ri where ri.request_id = p_request and ri.item_name = trim(f ->> 'item_name') limit 1),
           trim(f ->> 'item_name'), f ->> 'problem',
           greatest(coalesce((f ->> 'quantity')::int, 1), 1), 0,
           coalesce(trim(f ->> 'note'), ''), r.requested_by, auth.uid()
    from jsonb_array_elements(p_findings) f;
  end if;
end;
$function$;


CREATE OR REPLACE FUNCTION public.nas_resolve_report(p_report uuid, p_resolution text, p_note text DEFAULT ''::text, p_charge numeric DEFAULT 0)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if not public.staff_sees_lab(public.class_lab(req.class_id)) then
    raise exception 'This request belongs to another lab''s desk.';
  end if;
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
$function$;


CREATE OR REPLACE FUNCTION public.report_item_history(p_report uuid)
 RETURNS TABLE(request_id uuid, checked_at timestamp with time zone, checked_by_name text, group_name text, class_label text, asset_tags text, had_problem boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  rep public.issue_reports;
  dept smallint;
begin
  if not public.is_lab_staff() then
    raise exception 'Only lab staff can see item history.';
  end if;
  select * into rep from public.issue_reports where id = p_report;
  select c.department_id into dept from public.material_requests m join public.classes c on c.id = m.class_id where m.id = rep.request_id;
  if not public.staff_sees_lab(dept) then
    raise exception 'That item belongs to another lab.';
  end if;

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
end $function$;


------------------------------------------------------------------ Lab lists and alerts

CREATE OR REPLACE FUNCTION public.low_stock_items(p_department smallint DEFAULT NULL::smallint)
 RETURNS TABLE(item_id uuid, department_id smallint, name text, unit text, total_qty integer, available bigint, low_stock_at integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select i.id, i.department_id, i.name, i.unit, i.total_qty, s.avail, i.low_stock_at
  from public.inventory_items i
  cross join lateral (
    select i.total_qty
      - coalesce((select sum(ri.quantity) from public.request_items ri
                  join public.material_requests r on r.id = ri.request_id
                  where ri.item_id = i.id and r.status in ('released', 'approved')), 0) as avail
  ) s
  where i.low_stock_at > 0 and s.avail <= i.low_stock_at
    and (p_department is null or i.department_id = p_department)
    and public.staff_sees_lab(i.department_id)
  order by s.avail - i.low_stock_at, i.name
$function$;


CREATE OR REPLACE FUNCTION public.lab_summary()
 RETURNS TABLE(department_id smallint, items bigint, equipment bigint, components bigint, not_set bigint, out_now bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d.id,
    (select count(*) from public.inventory_items i where i.department_id = d.id),
    (select count(*) from public.inventory_items i where i.department_id = d.id and i.kind = 'equipment'),
    (select count(*) from public.inventory_items i where i.department_id = d.id and i.kind = 'component'),
    (select count(*) from public.inventory_items i where i.department_id = d.id and i.total_qty = 0),
    coalesce((select sum(ri.quantity) from public.request_items ri
              join public.material_requests r on r.id = ri.request_id
              join public.inventory_items i on i.id = ri.item_id
              where i.department_id = d.id and r.status = 'released'), 0)
  from public.departments d
  where (select public.my_role()) <> 'nas' or d.id = public.my_lab()
  order by d.id
$function$;


CREATE OR REPLACE FUNCTION public.prep_list(p_from date, p_to date, p_department smallint DEFAULT NULL::smallint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
  if not public.is_lab_staff() then
    raise exception 'Only the NAS and the admin can see the prep list.';
  end if;
  -- A NAS always gets their own lab.
  if public.my_role() = 'nas' then
    p_department := public.my_lab();
    if p_department is null then
      raise exception 'Ask the admin to assign your lab first.';
    end if;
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
end $function$;


-- Alerts go only to NAS of the class's own lab.
CREATE OR REPLACE FUNCTION public.class_nas(p_class uuid)
 RETURNS uuid[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
          where p.role = 'nas' and p.deactivated_at is null and p.department_id = dept);
end $function$;

