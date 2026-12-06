-- Students in a class get a notification when the teacher adds an experiment.
create or replace function public.notify_new_experiment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cls record;
begin
  select subject_code, section, archived_at into cls from public.classes where id = new.class_id;
  if new.archived or cls.archived_at is not null then
    return null;
  end if;
  perform public.notify(
    (select coalesce(array_agg(student_id), '{}') from public.class_members where class_id = new.class_id),
    'New experiment · ' || cls.subject_code || ' ' || cls.section,
    new.title || case when new.lab_date is not null then ' · ' || to_char(new.lab_date, 'Dy, Mon FMDD') else '' end,
    '/classes/' || new.class_id || '/experiments/' || new.id);
  return null;
end $$;

drop trigger if exists notify_new_experiment on public.experiments;
create trigger notify_new_experiment after insert on public.experiments
  for each row execute function public.notify_new_experiment();
