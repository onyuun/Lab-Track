-- LabTrack's scope is engineering labs, so only engineering programs are listed.
delete from public.programs
where name not in (
  'BS Chemical Engineering',
  'BS Civil Engineering',
  'BS Computer Engineering',
  'BS Electrical Engineering',
  'BS Electronics Engineering',
  'BS Industrial Engineering',
  'BS Mechanical Engineering with Computational Science',
  'BS Mechanical Engineering with Mechatronics',
  'BS Mining Engineering'
)
and not exists (select 1 from public.profiles where profiles.program_id = programs.id);
