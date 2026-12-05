-- Request rules (one waiting request at a time, optional close after the lab date) and archiving experiments.
-- Groups may request again on another day (work can take more than one session).

alter table public.experiments
  add column archived boolean not null default false,
  add column close_after_date boolean not null default false; -- teacher's option: no requests after lab_date

-- Why a group can't request for this experiment right now ('' = it can).
create or replace function public.request_block_reason(p_experiment uuid, p_group uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when e.archived then 'Your teacher archived this experiment.'
    when c.archived then 'This class has ended.'
    when e.close_after_date and e.lab_date is not null
         and e.lab_date < (now() at time zone 'Asia/Manila')::date
      then 'Requests closed after the lab date (' || to_char(e.lab_date, 'Mon DD') || '). Ask your teacher if you need to redo it.'
    when exists (select 1 from public.material_requests r where r.experiment_id = e.id and r.group_id = p_group
                 and r.status in ('submitted', 'approved'))
      then 'Your group already has a request waiting at the lab desk.'
    else '' end
  from public.experiments e join public.classes c on c.id = e.class_id
  where e.id = p_experiment
$$;

create or replace function public.submit_request(p_experiment uuid, p_items jsonb, p_note text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_class uuid;
  v_group uuid;
  v_request uuid;
  v_block text;
begin
  select class_id into v_class from public.experiments where id = p_experiment;
  if v_class is null then
    raise exception 'That experiment no longer exists.';
  end if;
  select group_id into v_group from public.group_members
  where class_id = v_class and student_id = auth.uid() and is_leader;
  if v_group is null then
    raise exception 'Only your group leader can request materials.';
  end if;
  v_block := public.request_block_reason(p_experiment, v_group);
  if v_block <> '' then
    raise exception '%', v_block;
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one item.';
  end if;

  insert into public.material_requests (class_id, experiment_id, group_id, requested_by, note)
  values (v_class, p_experiment, v_group, auth.uid(), coalesce(trim(p_note), ''))
  returning id into v_request;

  insert into public.request_items (request_id, item_id, item_name, quantity, is_extra, position)
  select v_request, nullif(i ->> 'item_id', '')::uuid, trim(i ->> 'item_name'), (i ->> 'quantity')::int,
         coalesce((i ->> 'is_extra')::boolean, false), (n - 1)::smallint
  from jsonb_array_elements(p_items) with ordinality as t(i, n);

  return v_request;
end $$;

-- An experiment with requests can't be deleted (its history and charges would go too): archive it.
create or replace function public.experiment_delete_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.material_requests where experiment_id = old.id) then
    raise exception 'Groups already requested materials for this experiment. Archive it instead.';
  end if;
  return old;
end $$;

create trigger experiment_delete_guard before delete on public.experiments
  for each row execute function public.experiment_delete_guard();

revoke execute on function public.request_block_reason(uuid, uuid) from public, anon;
grant execute on function public.request_block_reason(uuid, uuid) to authenticated;
