-- Return reminder: 15 minutes before items are due back, the group gets a heads-up.
-- The same job still sends the "overdue" notice once the time has passed. It now runs every 5 minutes.

alter table public.material_requests
  add column if not exists due_soon_notified_at timestamptz;

create or replace function public.notify_overdue()
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  -- 1. Due within 15 minutes: remind the group once.
  for r in
    select m.id, m.group_id, m.due_at
    from public.material_requests m
    where m.status = 'released' and m.due_at > now() and m.due_at <= now() + interval '15 minutes'
      and m.due_soon_notified_at is null
  loop
    perform public.notify(public.group_people(r.group_id), 'Items due back soon',
      'Return everything to the lab desk by '
        || to_char(r.due_at at time zone 'Asia/Manila', 'FMHH12:MI AM')
        || ' so your group isn''t marked late.', '/requests/' || r.id);
    update public.material_requests set due_soon_notified_at = now() where id = r.id;
  end loop;

  -- 2. Past due: tell the group and the lab's NAS (unchanged).
  for r in
    select m.id, m.class_id, m.group_id, m.due_at, g.name as group_name
    from public.material_requests m join public.groups g on g.id = m.group_id
    where m.status = 'released' and m.due_at < now() and m.overdue_notified_at is null
  loop
    perform public.notify(public.group_people(r.group_id), 'Items are overdue',
      'Please return everything to the lab desk now. Your leader''s ID is held until then.', '/requests/' || r.id);
    perform public.notify(public.class_nas(r.class_id), r.group_name || ' is late returning items', '', '/requests/' || r.id);
    update public.material_requests set overdue_notified_at = now() where id = r.id;
  end loop;
end $$;
revoke execute on function public.notify_overdue() from public, anon, authenticated;

-- If the due time is moved, the reminders can go out again for the new time.
create or replace function public.reset_due_reminders()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.due_at is distinct from old.due_at then
    new.due_soon_notified_at := null;
    new.overdue_notified_at := null;
  end if;
  return new;
end $$;
drop trigger if exists reset_due_reminders on public.material_requests;
create trigger reset_due_reminders before update of due_at on public.material_requests
  for each row execute function public.reset_due_reminders();

select cron.unschedule('labtrack-overdue') where exists (select 1 from cron.job where jobname = 'labtrack-overdue');
select cron.schedule('labtrack-overdue', '*/5 * * * *', 'select public.notify_overdue()');
