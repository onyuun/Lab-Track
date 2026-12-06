-- A group's leader marks an experiment done (and can undo it to request again).

create table public.experiment_done (
  experiment_id uuid not null references public.experiments (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  marked_by uuid not null default auth.uid() references public.profiles (id),
  marked_at timestamptz not null default now(),
  primary key (experiment_id, group_id)
);
create index experiment_done_class on public.experiment_done (class_id);

alter table public.experiment_done enable row level security;
create policy "Group, teacher and lab staff see done marks" on public.experiment_done for select to authenticated
  using (public.is_group_member(group_id) or public.is_class_faculty(class_id) or public.is_lab_staff());
grant select on public.experiment_done to authenticated;

-- p_done true = mark done, false = undo. Leader only; not while items are still out or waiting.
create or replace function public.set_experiment_done(p_experiment uuid, p_done boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_class uuid;
  v_group uuid;
begin
  select class_id into v_class from public.experiments where id = p_experiment;
  if v_class is null then
    raise exception 'That experiment no longer exists.';
  end if;
  select group_id into v_group from public.group_members where class_id = v_class and student_id = auth.uid() and is_leader;
  if v_group is null then
    raise exception 'Only your group leader can do this.';
  end if;
  if exists (select 1 from public.classes where id = v_class and archived) then
    raise exception 'This class has ended.';
  end if;

  if p_done then
    if exists (select 1 from public.material_requests where experiment_id = p_experiment and group_id = v_group
               and status in ('submitted', 'approved', 'released', 'returned')) then
      raise exception 'Finish your request first: everything must be returned and checked at the lab desk.';
    end if;
    insert into public.experiment_done (experiment_id, group_id, class_id) values (p_experiment, v_group, v_class)
    on conflict do nothing;
  else
    delete from public.experiment_done where experiment_id = p_experiment and group_id = v_group;
  end if;
end $$;
revoke execute on function public.set_experiment_done(uuid, boolean) from public, anon;
grant execute on function public.set_experiment_done(uuid, boolean) to authenticated;

-- No new requests while the group has it marked done (Undo first).
create or replace function public.request_block_reason(p_experiment uuid, p_group uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when e.archived then 'Your teacher archived this experiment.'
    when c.archived then 'This class has ended.'
    when e.close_after_date and e.lab_date is not null
         and e.lab_date < (now() at time zone 'Asia/Manila')::date
      then 'Requests closed after the lab date (' || to_char(e.lab_date, 'Mon DD') || '). Ask your teacher if you need to redo it.'
    when exists (select 1 from public.experiment_done d where d.experiment_id = e.id and d.group_id = p_group)
      then 'Your group marked this experiment done.'
    when exists (select 1 from public.material_requests r where r.experiment_id = e.id and r.group_id = p_group
                 and r.status in ('submitted', 'approved'))
      then 'Your group already has a request waiting at the lab desk.'
    else '' end
  from public.experiments e join public.classes c on c.id = e.class_id
  where e.id = p_experiment
$$;
