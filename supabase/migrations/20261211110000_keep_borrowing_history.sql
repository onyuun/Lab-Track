-- Keep borrowing history safe.
-- 1. A student who leaves a group (moved, removed from the class) still sees the requests
--    that group made while they were in it, read-only, in My lab history.
-- 2. A group that has borrowed anything can't be deleted (it used to delete its requests and charges with it).
-- 3. A group leader can't be removed while their group has a request in progress
--    (their school ID is with the NAS and the items are signed out to them).

------------------------------------------------------------ 1. Past group members
create table if not exists public.past_group_members (
  group_id uuid not null,
  class_id uuid not null,
  student_id uuid not null references public.profiles (id) on delete cascade,
  was_leader boolean not null default false,
  removed_at timestamptz not null default now(),
  primary key (group_id, student_id, removed_at)
);
create index if not exists past_group_members_student_idx on public.past_group_members (student_id);

alter table public.past_group_members enable row level security;
drop policy if exists "Own past groups" on public.past_group_members;
create policy "Own past groups" on public.past_group_members for select to authenticated
  using (student_id = (select auth.uid()) or public.is_class_faculty(class_id) or public.my_role() = 'admin');
grant select on public.past_group_members to authenticated;

create or replace function public.remember_past_member()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.past_group_members (group_id, class_id, student_id, was_leader)
  values (old.group_id, old.class_id, old.student_id, old.is_leader)
  on conflict do nothing;
  return old;
end $$;
revoke execute on function public.remember_past_member() from public, anon, authenticated;
drop trigger if exists remember_past_member on public.group_members;
create trigger remember_past_member after delete on public.group_members
  for each row execute function public.remember_past_member();

-- Requests a student can still see: their current group's, plus their old groups' from before they left.
create or replace function public.was_in_group_when(p_group uuid, p_at timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.past_group_members p
    where p.group_id = p_group and p.student_id = auth.uid() and p_at < p.removed_at
  )
$$;
revoke execute on function public.was_in_group_when(uuid, timestamptz) from public, anon;
grant execute on function public.was_in_group_when(uuid, timestamptz) to authenticated;

create or replace function public.can_see_request(p_request uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.material_requests r
    join public.classes c on c.id = r.class_id
    where r.id = p_request
      and (
        public.is_group_member(r.group_id)
        or public.was_in_group_when(r.group_id, r.created_at)
        or c.faculty_id = auth.uid()
        or public.staff_sees_lab(c.department_id)
      )
  )
$$;

-- Names for a list of requests (experiment, class, group). A student who left a class can no longer
-- read the class itself, so their history gets the labels from here.
create or replace function public.request_labels(p_ids uuid[])
returns table (id uuid, experiment_title text, class_label text, group_name text)
language sql stable security definer set search_path = '' as $$
  select r.id, e.title, c.subject_code || ' ' || c.section, g.name
  from public.material_requests r
  join public.experiments e on e.id = r.experiment_id
  join public.classes c on c.id = r.class_id
  join public.groups g on g.id = r.group_id
  where r.id = any (p_ids) and public.can_see_request(r.id)
$$;
revoke execute on function public.request_labels(uuid[]) from public, anon;
grant execute on function public.request_labels(uuid[]) to authenticated;

-- Every request id a student can see as a group member, now or before.
create or replace function public.my_history_request_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select r.id from public.material_requests r
  where public.is_group_member(r.group_id) or public.was_in_group_when(r.group_id, r.created_at)
$$;
revoke execute on function public.my_history_request_ids() from public, anon;
grant execute on function public.my_history_request_ids() to authenticated;

------------------------------------------------------------ 2. Groups with records can't be deleted
create or replace function public.group_delete_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.material_requests where group_id = old.id) then
    raise exception '% has borrowing records, so it can''t be deleted. Rename it or move its members instead.', old.name;
  end if;
  return old;
end $$;
drop trigger if exists group_delete_guard on public.groups;
create trigger group_delete_guard before delete on public.groups
  for each row execute function public.group_delete_guard();

------------------------------------------------------------ 3. Leader can't leave mid-request
create or replace function public.leader_leave_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.is_leader and exists (
    select 1 from public.material_requests
    where group_id = old.group_id and status in ('submitted', 'approved', 'released', 'returned')
  ) then
    raise exception '% is the leader of a group with a request in progress. Wait until the NAS finishes checking it, or make someone else the leader first.',
      coalesce((select nullif(full_name, '') from public.profiles where id = old.student_id), 'This student');
  end if;
  return old;
end $$;
drop trigger if exists leader_leave_guard on public.group_members;
create trigger leader_leave_guard before delete on public.group_members
  for each row execute function public.leader_leave_guard();

------------------------------------------------------------ 4. Signed-out visitors can't call database functions
-- (Supabase security advisor: "Public can execute SECURITY DEFINER function".) Nothing in LabTrack calls a function
-- before signing in. Signed-in users keep exactly the functions they could call before.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, has_function_privilege('authenticated', p.oid, 'EXECUTE') as signed_in_ok
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    if f.signed_in_ok then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;
