-- Admin insights (dashboard analytics) and NAS duty hours.

------------------------------------------------------------------ NAS duty hours
-- One row per weekly shift: which NAS, which lab, which weekday (0 = Sunday), from-to (Philippine time).
create table public.nas_shifts (
  id uuid primary key default gen_random_uuid(),
  nas_id uuid not null references public.profiles (id) on delete cascade,
  department_id smallint not null references public.departments (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  starts time not null,
  ends time not null,
  created_at timestamptz not null default now(),
  check (ends > starts)
);
create index nas_shifts_lookup on public.nas_shifts (department_id, weekday);
create index nas_shifts_nas on public.nas_shifts (nas_id);

alter table public.nas_shifts enable row level security;
create policy "Lab staff see shifts" on public.nas_shifts for select to authenticated using (public.is_lab_staff());
create policy "Admin adds shifts" on public.nas_shifts for insert to authenticated with check (public.is_admin());
create policy "Admin edits shifts" on public.nas_shifts for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admin removes shifts" on public.nas_shifts for delete to authenticated using (public.is_admin());
grant select, insert, update, delete on public.nas_shifts to authenticated;

-- Only NAS accounts can hold shifts.
create or replace function public.check_nas_shift()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = new.nas_id and role = 'nas') then
    raise exception 'Only NAS accounts can have duty hours.';
  end if;
  return new;
end $$;
create trigger check_nas_shift before insert or update on public.nas_shifts
  for each row execute function public.check_nas_shift();

-- Who is on duty in a lab right now (Philippine time). Anyone signed in may ask (students see the name).
create or replace function public.on_duty(p_department smallint)
returns table (nas_id uuid, name text, ends time)
language sql stable security definer set search_path = '' as $$
  with now_ph as (select (now() at time zone 'Asia/Manila') as t)
  select s.nas_id, coalesce(nullif(p.full_name, ''), p.email), max(s.ends)
  from public.nas_shifts s
  join public.profiles p on p.id = s.nas_id
  cross join now_ph n
  where p.role = 'nas'
    and s.department_id = p_department
    and s.weekday = extract(dow from n.t)
    and n.t::time >= s.starts and n.t::time < s.ends
  group by s.nas_id, p.full_name, p.email
  order by 2
$$;
revoke execute on function public.on_duty(smallint) from public, anon;
grant execute on function public.on_duty(smallint) to authenticated;

-- New-request alerts go to the NAS on duty in that lab. If nobody is on duty (or no hours are set), every NAS of the lab gets them.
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
          where p.role = 'nas' and (p.department_id is null or dept is null or p.department_id = dept));
end $$;
revoke execute on function public.class_nas(uuid) from public, anon, authenticated;

------------------------------------------------------------------ Admin insights
-- Everything the dashboard charts need, for a date range and (optionally) one lab. Admin only.
create or replace function public.admin_insights(p_from timestamptz, p_to timestamptz, p_department smallint default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only the admin can see this.';
  end if;

  with reqs as (
    select m.*, c.department_id as dept, c.subject_code || ' ' || c.section as class_label
    from public.material_requests m join public.classes c on c.id = m.class_id
    where (p_department is null or c.department_id = p_department)
  ),
  in_range as (select * from reqs where created_at >= p_from and created_at < p_to),
  borrowed as (select * from reqs where released_at >= p_from and released_at < p_to),
  item_use as (
    select coalesce(i.name, ri.item_name) as name, b.dept, sum(ri.quantity) as qty, count(distinct b.id) as times,
           coalesce(ri.item_id::text, lower(ri.item_name)) as k
    from borrowed b join public.request_items ri on ri.request_id = b.id
    left join public.inventory_items i on i.id = ri.item_id
    group by 1, 2, 5
  ),
  problems as (
    select coalesce(x.item_id::text, lower(x.item_name)) as k, count(*) as n from (
      select f.item_id, f.item_name, f.request_id from public.request_findings f where f.dismissed_at is null
      union all
      select r.item_id, r.item_name, r.request_id from public.issue_reports r where r.resolution is distinct from 'no_fault'
    ) x join borrowed b on b.id = x.request_id
    group by 1
  )
  select jsonb_build_object(
    'total', (select count(*) from in_range),
    'borrowed', (select count(*) from borrowed),
    'trend', coalesce((select jsonb_agg(t order by t.week, t.dept) from (
        select to_char(date_trunc('week', created_at at time zone 'Asia/Manila'), 'YYYY-MM-DD') as week, dept, count(*) as n
        from in_range group by 1, 2) t), '[]'),
    'busy', coalesce((select jsonb_agg(t) from (
        select extract(isodow from created_at at time zone 'Asia/Manila')::int as dow,
               extract(hour from created_at at time zone 'Asia/Manila')::int as hour, count(*) as n
        from in_range group by 1, 2) t), '[]'),
    'top_items', coalesce((select jsonb_agg(t) from (
        select u.name, u.dept, u.qty, u.times from item_use u order by u.qty desc, u.name limit 8) t), '[]'),
    'problem_items', coalesce((select jsonb_agg(t) from (
        select u.name, u.dept, p.n as problems, u.times, round(100.0 * p.n / greatest(u.times, 1)) as rate
        from item_use u join problems p on p.k = u.k
        order by p.n desc, rate desc limit 8) t), '[]'),
    'charges', jsonb_build_object(
        'to_review', (select count(*) from public.request_findings f join reqs r on r.id = f.request_id
                      where f.sent_at is null and f.dismissed_at is null),
        'sent_count', (select count(*) from public.request_findings f join reqs r on r.id = f.request_id
                       where f.sent_at >= p_from and f.sent_at < p_to),
        'sent_total', (select coalesce(sum(f.charge), 0) from public.request_findings f join reqs r on r.id = f.request_id
                       where f.sent_at >= p_from and f.sent_at < p_to),
        'by_lab', coalesce((select jsonb_agg(t) from (
            select r.dept, sum(f.charge) as total, count(*) as n from public.request_findings f join reqs r on r.id = f.request_id
            where f.sent_at >= p_from and f.sent_at < p_to group by 1 order by 2 desc) t), '[]')),
    'overdue', coalesce((select jsonb_agg(t) from (
        select r.id, r.code, g.name as group_name, r.class_label, r.dept, r.due_at
        from reqs r join public.groups g on g.id = r.group_id
        where r.status = 'released' and r.due_at < now() order by r.due_at limit 25) t), '[]'),
    'overdue_count', (select count(*) from reqs where status = 'released' and due_at < now()),
    'late_by_class', coalesce((select jsonb_agg(t) from (
        select class_label, count(*) filter (where returned_at > due_at) as late, count(*) as total
        from borrowed where returned_at is not null and due_at is not null
        group by 1 having count(*) filter (where returned_at > due_at) > 0
        order by 2 desc, 3 desc limit 10) t), '[]')
  ) into result;
  return result;
end $$;
revoke execute on function public.admin_insights(timestamptz, timestamptz, smallint) from public, anon;
grant execute on function public.admin_insights(timestamptz, timestamptz, smallint) to authenticated;
