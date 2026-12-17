-- Teacher approval for class joins.
-- When a class has join_approval on (the default), a student who enters the
-- class code sends a join request instead of getting in at once. The teacher
-- accepts or declines it on the class page. Teachers can turn approval off.

alter table public.classes add column if not exists join_approval boolean not null default true;

create table if not exists public.class_join_requests (
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  requested_at timestamptz not null default now(),
  primary key (class_id, student_id)
);
create index if not exists class_join_requests_student_idx on public.class_join_requests (student_id);

alter table public.class_join_requests enable row level security;

drop policy if exists "See own join requests or own class's" on public.class_join_requests;
create policy "See own join requests or own class's"
  on public.class_join_requests for select to authenticated
  using (student_id = (select auth.uid()) or public.is_class_faculty(class_id));

-- Students cancel their own request; teachers answer through answer_join_request().
drop policy if exists "Students cancel own join request" on public.class_join_requests;
create policy "Students cancel own join request"
  on public.class_join_requests for delete to authenticated
  using (student_id = (select auth.uid()));

revoke insert, update on public.class_join_requests from authenticated;

-- Join with a code. Returns the class id when the student is in, or null when
-- a request was sent to the teacher instead.
create or replace function public.join_class(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.classes;
  v_name text;
begin
  if auth.uid() is null then
    raise exception 'Please sign in first.';
  end if;
  select * into v_class from public.classes
  where join_code = upper(trim(p_code)) and not archived;
  if v_class.id is null then
    raise exception 'No class has that code. Check it with your teacher.';
  end if;
  if v_class.faculty_id = auth.uid()
     or exists (select 1 from public.class_members where class_id = v_class.id and student_id = auth.uid()) then
    return v_class.id;
  end if;
  if not v_class.join_approval then
    insert into public.class_members (class_id, student_id)
    values (v_class.id, auth.uid())
    on conflict do nothing;
    delete from public.class_join_requests where class_id = v_class.id and student_id = auth.uid();
    return v_class.id;
  end if;
  if not exists (select 1 from public.class_join_requests where class_id = v_class.id and student_id = auth.uid()) then
    insert into public.class_join_requests (class_id, student_id) values (v_class.id, auth.uid());
    select coalesce(nullif(full_name, ''), email) into v_name from public.profiles where id = auth.uid();
    perform public.notify(
      array[v_class.faculty_id],
      'Join request: ' || v_class.subject_code || ' ' || v_class.section,
      coalesce(v_name, 'A student') || ' wants to join your class.',
      '/classes/' || v_class.id
    );
  end if;
  return null;
end;
$$;
revoke execute on function public.join_class(text) from public, anon;
grant execute on function public.join_class(text) to authenticated;

-- Pending requests of a class, with names (the teacher can't read these
-- students' profiles yet, since they aren't in the class).
create or replace function public.class_join_requests_list(p_class uuid)
returns table (student_id uuid, full_name text, email text, id_number text, requested_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.student_id, p.full_name, p.email, p.id_number, r.requested_at
  from public.class_join_requests r
  join public.profiles p on p.id = r.student_id
  where r.class_id = p_class
    and (public.is_class_faculty(p_class) or public.my_role() = 'admin')
  order by r.requested_at
$$;
revoke execute on function public.class_join_requests_list(uuid) from public, anon;
grant execute on function public.class_join_requests_list(uuid) to authenticated;

-- The student's own pending requests, with the class names.
create or replace function public.my_join_requests()
returns table (class_id uuid, subject_code text, subject_name text, section text, teacher text, requested_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.subject_code, c.subject_name, c.section, coalesce(nullif(t.full_name, ''), t.email), r.requested_at
  from public.class_join_requests r
  join public.classes c on c.id = r.class_id
  left join public.profiles t on t.id = c.faculty_id
  where r.student_id = auth.uid() and not c.archived
  order by r.requested_at desc
$$;
revoke execute on function public.my_join_requests() from public, anon;
grant execute on function public.my_join_requests() to authenticated;

-- Teacher accepts or declines. p_students null = every pending request.
create or replace function public.answer_join_requests(p_class uuid, p_students uuid[], p_accept boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.classes;
  v_ids uuid[];
begin
  select * into v_class from public.classes where id = p_class;
  if v_class.id is null or v_class.faculty_id is distinct from auth.uid() then
    raise exception 'Only the class teacher can answer join requests.';
  end if;
  if v_class.archived then
    raise exception 'This class has ended.';
  end if;
  with gone as (
    delete from public.class_join_requests
    where class_id = p_class and (p_students is null or student_id = any (p_students))
    returning student_id
  )
  select coalesce(array_agg(student_id), '{}') into v_ids from gone;
  if p_accept then
    insert into public.class_members (class_id, student_id)
    select p_class, u from unnest(v_ids) u
    on conflict do nothing;
  end if;
  perform public.notify(
    v_ids,
    case when p_accept then 'You joined ' else 'Join request declined: ' end || v_class.subject_code || ' ' || v_class.section,
    case when p_accept then 'Your teacher accepted your join request.' else 'Your teacher declined your request. Ask them if this is a mistake.' end,
    case when p_accept then '/classes/' || p_class else '/classes' end
  );
  return coalesce(array_length(v_ids, 1), 0);
end;
$$;
revoke execute on function public.answer_join_requests(uuid, uuid[], boolean) from public, anon;
grant execute on function public.answer_join_requests(uuid, uuid[], boolean) to authenticated;

-- Realtime: the teacher's list updates when a student sends a request.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'class_join_requests') then
    alter publication supabase_realtime add table public.class_join_requests;
  end if;
end $$;
