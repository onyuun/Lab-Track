-- CIT programs (courses), from https://cit.edu/cit-university-programs/ (read 2026-12-05).
-- Students pick theirs at sign-up, so admins can see which programs a lab serves.

create table public.programs (
  id smallint generated always as identity primary key,
  name text not null unique,
  college text not null,
  level text not null default 'undergraduate',
  aliases text not null default '' -- extra words people may search with
);

insert into public.programs (name, college, level, aliases) values
  ('BS Architecture', 'College of Engineering and Architecture', 'undergraduate', 'arch'),
  ('BS Chemical Engineering', 'College of Engineering and Architecture', 'undergraduate', 'che chem'),
  ('BS Civil Engineering', 'College of Engineering and Architecture', 'undergraduate', 'ce'),
  ('BS Computer Engineering', 'College of Engineering and Architecture', 'undergraduate', 'cpe compe'),
  ('BS Electrical Engineering', 'College of Engineering and Architecture', 'undergraduate', 'ee'),
  ('BS Electronics Engineering', 'College of Engineering and Architecture', 'undergraduate', 'ece'),
  ('BS Industrial Engineering', 'College of Engineering and Architecture', 'undergraduate', 'ie'),
  ('BS Mechanical Engineering with Computational Science', 'College of Engineering and Architecture', 'undergraduate', 'me mech'),
  ('BS Mechanical Engineering with Mechatronics', 'College of Engineering and Architecture', 'undergraduate', 'me mech'),
  ('BS Mining Engineering', 'College of Engineering and Architecture', 'undergraduate', 'mining'),
  ('Diploma in Manufacturing and Semiconductor Technology', 'College of Engineering and Architecture', 'diploma', 'semiconductor'),
  ('BS Accountancy', 'College of Management, Business and Accountancy', 'undergraduate', 'accounting'),
  ('BS Accounting Information Systems', 'College of Management, Business and Accountancy', 'undergraduate', 'ais'),
  ('BS Management Accounting', 'College of Management, Business and Accountancy', 'undergraduate', ''),
  ('BS Business Administration', 'College of Management, Business and Accountancy', 'undergraduate', 'bsba business'),
  ('BS Hospitality Management', 'College of Management, Business and Accountancy', 'undergraduate', 'hm'),
  ('BS Tourism Management', 'College of Management, Business and Accountancy', 'undergraduate', 'tm'),
  ('BS Office Administration', 'College of Management, Business and Accountancy', 'undergraduate', ''),
  ('Bachelor in Public Administration', 'College of Management, Business and Accountancy', 'undergraduate', 'bpa'),
  ('AB Communication', 'College of Arts, Sciences, and Education', 'undergraduate', 'comm'),
  ('AB English Language with Applied Linguistics', 'College of Arts, Sciences, and Education', 'undergraduate', ''),
  ('Bachelor of Elementary Education', 'College of Arts, Sciences, and Education', 'undergraduate', 'beed educ'),
  ('Bachelor of Secondary Education', 'College of Arts, Sciences, and Education', 'undergraduate', 'bsed educ'),
  ('Bachelor of Multimedia Arts', 'College of Arts, Sciences, and Education', 'undergraduate', 'mma'),
  ('BS Biology', 'College of Arts, Sciences, and Education', 'undergraduate', 'bio'),
  ('BS Math with Applied Industrial Mathematics', 'College of Arts, Sciences, and Education', 'undergraduate', 'mathematics'),
  ('BS Psychology', 'College of Arts, Sciences, and Education', 'undergraduate', 'psych'),
  ('Bachelor of Special Needs Education', 'College of Arts, Sciences, and Education', 'undergraduate', 'sned educ'),
  ('BS Nursing', 'College of Nursing and Allied Health Sciences', 'undergraduate', 'bsn'),
  ('BS Pharmacy', 'College of Nursing and Allied Health Sciences', 'undergraduate', 'pharma'),
  ('BS Medical Technology / Medical Laboratory Science', 'College of Nursing and Allied Health Sciences', 'undergraduate', 'medtech mls'),
  ('BS Computer Science', 'College of Computer Studies', 'undergraduate', 'cs'),
  ('BS Information Technology', 'College of Computer Studies', 'undergraduate', 'it'),
  ('BS Criminology', 'College of Criminal Justice', 'undergraduate', 'crim');

alter table public.programs enable row level security;
-- Sign-up happens before sign-in, so the list is readable without an account.
create policy "Anyone can read programs" on public.programs for select to anon, authenticated using (true);

alter table public.profiles add column program_id smallint references public.programs (id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  first text := trim(coalesce(meta ->> 'first_name', ''));
  last text := trim(coalesce(meta ->> 'last_name', ''));
begin
  insert into public.profiles (id, email, first_name, last_name, full_name, id_number, program_id)
  values (
    new.id,
    lower(new.email),
    first,
    last,
    coalesce(nullif(trim(first || ' ' || last), ''), meta ->> 'full_name', ''),
    trim(coalesce(meta ->> 'id_number', '')),
    (select id from public.programs where id::text = meta ->> 'program_id')
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant update (program_id) on public.profiles to authenticated;
