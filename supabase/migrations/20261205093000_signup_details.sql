-- Sign-up details: name parts, school ID number, department, and the role a
-- person asked for. Everyone starts as a student; an admin approves Faculty
-- and NAS requests, so nobody can make themselves a teacher.

alter table public.profiles
  add column first_name text not null default '',
  add column last_name text not null default '',
  add column id_number text not null default '',
  add column requested_role public.app_role;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  wanted text := meta ->> 'requested_role';
  first text := trim(coalesce(meta ->> 'first_name', ''));
  last text := trim(coalesce(meta ->> 'last_name', ''));
begin
  insert into public.profiles (id, email, first_name, last_name, full_name, id_number, department_id, requested_role)
  values (
    new.id,
    lower(new.email),
    first,
    last,
    coalesce(nullif(trim(first || ' ' || last), ''), meta ->> 'full_name', ''),
    trim(coalesce(meta ->> 'id_number', '')),
    (select id from public.departments where code = meta ->> 'department'),
    case when wanted in ('faculty', 'nas') then wanted::public.app_role end
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- People can fix their own name and ID number, but not their role or request.
grant update (first_name, last_name, id_number) on public.profiles to authenticated;
