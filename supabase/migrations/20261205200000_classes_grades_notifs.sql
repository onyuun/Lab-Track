-- End class (archive), grades, attendance, notifications and low-stock alerts.

------------------------------------------------------------------ End class
-- Classes are archived, never deleted: their requests and charges stay on record.
alter table public.classes
  add column archived_at timestamptz,
  add column grade_scale numeric(6, 2) not null default 100 check (grade_scale > 0);

drop policy if exists "Faculty delete own classes" on public.classes;
revoke delete on public.classes from authenticated;

create or replace function public.class_archive_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.archived and not old.archived then
    if exists (select 1 from public.material_requests
               where class_id = new.id and status in ('submitted', 'approved', 'released', 'returned')) then
      raise exception 'A group still has a request in progress or items out. Finish those at the lab desk first.';
    end if;
    if exists (select 1 from public.request_findings f
               join public.material_requests r on r.id = f.request_id
               where r.class_id = new.id and f.sent_at is null and f.dismissed_at is null) then
      raise exception 'Some damage reports are still waiting for the admin to review them.';
    end if;
    new.archived_at := now();
  elsif old.archived and not new.archived then
    new.archived_at := null;
  end if;
  return new;
end $$;

create trigger class_archive_guard before update of archived on public.classes
  for each row execute function public.class_archive_guard();

-- No new requests in an ended class.
create or replace function public.request_open_class()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.classes where id = new.class_id and archived) then
    raise exception 'This class has ended.';
  end if;
  return new;
end $$;

create trigger request_open_class before insert on public.material_requests
  for each row execute function public.request_open_class();

------------------------------------------------------------------ Grades
create or replace function public.is_class_member_of(p_class uuid, p_student uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class_members where class_id = p_class and student_id = p_student)
$$;

create table public.experiment_grades (
  experiment_id uuid not null references public.experiments (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  score numeric(6, 2) not null check (score >= 0),
  remarks text not null default '',
  graded_by uuid not null default auth.uid() references public.profiles (id),
  updated_at timestamptz not null default now(),
  primary key (experiment_id, student_id)
);

create index experiment_grades_class_idx on public.experiment_grades (class_id);
create index experiment_grades_student_idx on public.experiment_grades (student_id);

create or replace function public.grade_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_scale numeric;
begin
  select grade_scale into v_scale from public.classes where id = new.class_id;
  if new.score > v_scale then
    raise exception 'Score % is above the class scale of %.', new.score, v_scale;
  end if;
  if public.experiment_class(new.experiment_id) <> new.class_id then
    raise exception 'That experiment is not in this class.';
  end if;
  new.updated_at := now();
  new.graded_by := coalesce(auth.uid(), new.graded_by);
  return new;
end $$;

create trigger grade_check before insert or update on public.experiment_grades
  for each row execute function public.grade_check();

alter table public.experiment_grades enable row level security;

create policy "Students see own grades, teacher and admin see the class"
  on public.experiment_grades for select to authenticated
  using (student_id = auth.uid() or public.is_class_faculty(class_id) or public.is_admin());
create policy "Class teacher grades"
  on public.experiment_grades for insert to authenticated
  with check (public.is_class_faculty(class_id) and public.is_class_member_of(class_id, student_id));
create policy "Class teacher edits grades"
  on public.experiment_grades for update to authenticated
  using (public.is_class_faculty(class_id)) with check (public.is_class_faculty(class_id));
create policy "Class teacher removes grades"
  on public.experiment_grades for delete to authenticated using (public.is_class_faculty(class_id));

------------------------------------------------------------------ Attendance
-- Teacher's attendance for the whole class, one row per student per day.
create table public.attendance (
  class_id uuid not null,
  session_date date not null,
  student_id uuid not null,
  status text not null check (status in ('present', 'late', 'absent', 'excused')),
  updated_at timestamptz not null default now(),
  primary key (class_id, session_date, student_id),
  foreign key (class_id, student_id) references public.class_members (class_id, student_id) on delete cascade
);

create index attendance_student_idx on public.attendance (student_id);

alter table public.attendance enable row level security;

create policy "Students see own attendance, teacher and admin see the class"
  on public.attendance for select to authenticated
  using (student_id = auth.uid() or public.is_class_faculty(class_id) or public.is_admin());
create policy "Class teacher takes attendance"
  on public.attendance for insert to authenticated with check (public.is_class_faculty(class_id));
create policy "Class teacher edits attendance"
  on public.attendance for update to authenticated
  using (public.is_class_faculty(class_id)) with check (public.is_class_faculty(class_id));
create policy "Class teacher removes attendance"
  on public.attendance for delete to authenticated using (public.is_class_faculty(class_id));

------------------------------------------------------------------ Notifications
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null default '',
  link text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

create policy "Own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "Mark own notifications read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update, delete on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Sends one notification to each person, skipping whoever caused it.
create or replace function public.notify(p_users uuid[], p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, title, body, link)
  select distinct u, p_title, coalesce(p_body, ''), coalesce(p_link, '')
  from unnest(p_users) u
  where u is not null and u is distinct from auth.uid()
$$;

-- NAS of the lab a class uses (or every NAS when the class has no lab set).
create or replace function public.class_nas(p_class uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.id), '{}') from public.profiles p
  where p.role = 'nas' and (
    p.department_id is null
    or p.department_id is not distinct from (select department_id from public.classes where id = p_class)
    or (select department_id from public.classes where id = p_class) is null)
$$;

create or replace function public.group_people(p_group uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(student_id), '{}') from public.group_members where group_id = p_group
$$;

create or replace function public.notify_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_group text;
  v_exp text;
  v_link text := '/requests/' || new.id;
begin
  select name into v_group from public.groups where id = new.group_id;
  select title into v_exp from public.experiments where id = new.experiment_id;
  if tg_op = 'INSERT' then
    perform public.notify(public.class_nas(new.class_id), 'New request from ' || v_group, v_exp, v_link);
  elsif new.status is distinct from old.status then
    perform public.notify(public.group_people(new.group_id),
      case new.status
        when 'approved' then 'Request approved'
        when 'rejected' then 'Request rejected'
        when 'released' then 'Items released to your group'
        when 'cleared' then 'Return checked: all good'
        when 'flagged' then 'Return checked: problems found'
        else null end,
      case new.status
        when 'approved' then v_exp || ': go to the lab desk with your ID to pick up the items.'
        when 'rejected' then v_exp || coalesce(': ' || nullif(new.staff_note, ''), '')
        when 'released' then v_exp || ': return all items to the lab desk before the lab ends.'
        when 'cleared' then v_exp || ': nothing missing or damaged. Get your ID back at the desk.'
        when 'flagged' then v_exp || ': the NAS found missing or damaged items.'
        else '' end,
      v_link)
    where new.status in ('approved', 'rejected', 'released', 'cleared', 'flagged');
    if new.status = 'cancelled' and old.status = 'approved' then
      perform public.notify(public.class_nas(new.class_id), v_group || ' cancelled their request', v_exp, v_link);
    end if;
  end if;
  return null;
end $$;

create trigger notify_request after insert or update of status on public.material_requests
  for each row execute function public.notify_request();

create or replace function public.notify_issue()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_class uuid;
begin
  select class_id into v_class from public.material_requests where id = new.request_id;
  if tg_op = 'INSERT' then
    perform public.notify(public.class_nas(v_class),
      'Problem reported: ' || new.item_name,
      case new.kind when 'missing' then 'Missing' else 'Broken' end || coalesce(' · ' || nullif(new.details, ''), ''),
      '/requests/' || new.request_id);
  elsif new.resolution is not null and old.resolution is null then
    perform public.notify(array[new.reported_by], 'Your report was handled',
      new.item_name || ' was ' || case new.resolution when 'replaced' then 'replaced by the NAS.' else 'settled.' end,
      '/requests/' || new.request_id);
  end if;
  return null;
end $$;

create trigger notify_issue after insert or update of resolution on public.issue_reports
  for each row execute function public.notify_issue();

create or replace function public.notify_finding()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_admins uuid[];
begin
  if tg_op = 'INSERT' then
    select coalesce(array_agg(id), '{}') into v_admins from public.profiles where role = 'admin';
    -- One alert per return check, not one per item: only the first row of the batch sends it.
    if new.id = (select f.id from public.request_findings f
                 where f.request_id = new.request_id and f.created_at = new.created_at
                 order by f.id limit 1) then
      perform public.notify(v_admins, 'New report to review',
        (select count(*) from public.request_findings f
         where f.request_id = new.request_id and f.created_at = new.created_at)
        || ' missing or damaged item(s) found on return', '/admin/reports');
    end if;
  elsif new.sent_at is not null and old.sent_at is null then
    perform public.notify(array[new.charged_to], 'Charge sent to accounting',
      new.item_name || ' × ' || new.quantity || ': ₱' || to_char(new.charge, 'FM999,990.00') || ' added to your school account.',
      '/requests/' || new.request_id);
  elsif new.dismissed_at is not null and old.dismissed_at is null then
    perform public.notify(array[new.charged_to], 'Report dismissed',
      new.item_name || ': no charge.' || coalesce(' ' || nullif(new.admin_note, ''), ''),
      '/requests/' || new.request_id);
  end if;
  return null;
end $$;

create trigger notify_finding after insert or update of sent_at, dismissed_at on public.request_findings
  for each row execute function public.notify_finding();

create or replace function public.notify_grade()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.score is distinct from old.score then
    perform public.notify(array[new.student_id], 'Grade posted',
      (select title from public.experiments where id = new.experiment_id),
      '/classes/' || new.class_id || '?tab=record');
  end if;
  return null;
end $$;

create trigger notify_grade after insert or update of score on public.experiment_grades
  for each row execute function public.notify_grade();

------------------------------------------------------------------ Low stock
alter table public.inventory_items
  add column low_stock_at integer not null default 0 check (low_stock_at >= 0); -- 0 = no alert

-- Items whose available count (total - out - reserved, same as the Inventory page) is at or below their alert level.
create or replace function public.low_stock_items(p_department smallint default null)
returns table (item_id uuid, department_id smallint, name text, unit text, total_qty integer, available bigint, low_stock_at integer)
language sql stable security definer set search_path = '' as $$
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
    and public.is_lab_staff()
  order by s.avail - i.low_stock_at, i.name
$$;

------------------------------------------------------------------ Helpers and grants
revoke execute on function public.notify(uuid[], text, text, text) from public, anon, authenticated;
revoke execute on function public.class_nas(uuid) from public, anon, authenticated;
revoke execute on function public.group_people(uuid) from public, anon, authenticated;
revoke execute on function public.low_stock_items(smallint) from public, anon;
grant execute on function public.low_stock_items(smallint) to authenticated;
revoke execute on function public.is_class_member_of(uuid, uuid) from public, anon;
grant execute on function public.is_class_member_of(uuid, uuid) to authenticated;
grant select, insert, update, delete on public.experiment_grades, public.attendance to authenticated;
grant select on public.notifications to authenticated;
