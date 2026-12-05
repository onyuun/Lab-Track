-- LabTrack foundation: roles, departments, profiles, classes and join codes.

-- Roles -----------------------------------------------------------------------
create type public.app_role as enum ('student', 'faculty', 'nas', 'admin');

-- Departments -----------------------------------------------------------------
create table public.departments (
  id smallint generated always as identity primary key,
  code text not null unique,
  name text not null
);

insert into public.departments (code, name) values
  ('CPE', 'Computer Engineering'),
  ('CHEM', 'Chemistry'),
  ('PHYS', 'Physics');

-- Profiles (one per sign-in account) -----------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role public.app_role not null default 'student',
  department_id smallint references public.departments (id),
  created_at timestamptz not null default now()
);

-- The signed-in user's role, used by the security rules below.
create or replace function public.my_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid()
$$;

-- Only @cit.edu emails may sign up.
create or replace function public.enforce_cit_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null or lower(split_part(new.email, '@', 2)) <> 'cit.edu' then
    raise exception 'Only @cit.edu email addresses can sign up for LabTrack.';
  end if;
  return new;
end;
$$;

create trigger enforce_cit_email
  before insert or update of email on auth.users
  for each row execute function public.enforce_cit_email();

-- Every new account gets a profile.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts that existed before this migration get a profile too.
insert into public.profiles (id, email, full_name)
select id, lower(email), coalesce(raw_user_meta_data ->> 'full_name', '')
from auth.users
where lower(split_part(email, '@', 2)) = 'cit.edu'
on conflict (id) do nothing;

-- Classes ---------------------------------------------------------------------
create or replace function public.new_join_code()
returns text
language sql
volatile
set search_path = ''
as $$
  -- 6 characters, no look-alikes such as 0/O or 1/I.
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  from generate_series(1, 6)
$$;

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  subject_code text not null,
  subject_name text not null,
  section text not null,
  schedule text not null default '',
  department_id smallint references public.departments (id),
  faculty_id uuid not null references public.profiles (id) default auth.uid(),
  join_code text not null unique default public.new_join_code(),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.class_members (
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);

create index class_members_student_idx on public.class_members (student_id);
create index classes_faculty_idx on public.classes (faculty_id);

-- Helpers that avoid recursive security checks.
create or replace function public.is_class_faculty(p_class uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes where id = p_class and faculty_id = auth.uid())
$$;

create or replace function public.is_class_member(p_class uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class_members where class_id = p_class and student_id = auth.uid())
$$;

-- Students join with a code; returns the class id.
create or replace function public.join_class(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class uuid;
begin
  if auth.uid() is null then
    raise exception 'Please sign in first.';
  end if;
  select id into v_class from public.classes
  where join_code = upper(trim(p_code)) and not archived;
  if v_class is null then
    raise exception 'No class has that code. Check it with your teacher.';
  end if;
  insert into public.class_members (class_id, student_id)
  values (v_class, auth.uid())
  on conflict do nothing;
  return v_class;
end;
$$;

-- Security rules (Row Level Security) -----------------------------------------
alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;

create policy "Anyone signed in can read departments"
  on public.departments for select to authenticated using (true);

create policy "Read own profile, classmates' teachers and own students"
  on public.profiles for select to authenticated using (
    id = auth.uid()
    or public.my_role() in ('admin', 'nas')
    or exists (
      select 1 from public.class_members m
      join public.classes c on c.id = m.class_id
      where (m.student_id = profiles.id and c.faculty_id = auth.uid())
         or (c.faculty_id = profiles.id and m.student_id = auth.uid())
    )
  );

create policy "Update own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- People may change their own name only. Roles and departments are set in the
-- Supabase dashboard for now; an Admin screen comes later.
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

create policy "See own classes"
  on public.classes for select to authenticated using (
    faculty_id = auth.uid() or public.is_class_member(id) or public.my_role() in ('admin', 'nas')
  );

create policy "Faculty create classes"
  on public.classes for insert to authenticated
  with check (faculty_id = auth.uid() and public.my_role() in ('faculty', 'admin'));

create policy "Faculty edit own classes"
  on public.classes for update to authenticated
  using (faculty_id = auth.uid()) with check (faculty_id = auth.uid());

create policy "Faculty delete own classes"
  on public.classes for delete to authenticated using (faculty_id = auth.uid());

create policy "See memberships of own classes"
  on public.class_members for select to authenticated using (
    student_id = auth.uid() or public.is_class_faculty(class_id) or public.my_role() = 'admin'
  );

create policy "Faculty add students"
  on public.class_members for insert to authenticated
  with check (public.is_class_faculty(class_id));

create policy "Faculty remove students"
  on public.class_members for delete to authenticated
  using (public.is_class_faculty(class_id));

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.enforce_cit_email() from public, anon, authenticated;
revoke execute on function public.join_class(text) from public, anon;
grant execute on function public.join_class(text) to authenticated;
