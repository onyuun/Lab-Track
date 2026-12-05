-- Live updates, stricter requests, and NAS notes in notifications.

-- 1. Realtime: the bell hears about new notifications at once, so pages update without a refresh.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- 2. Groups can only ask for what the lab has: items from the class's lab inventory,
--    or materials the teacher listed on the experiment. 1 to 100 of each.
create or replace function public.submit_request(p_experiment uuid, p_items jsonb, p_note text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_class uuid;
  v_lab smallint;
  v_group uuid;
  v_request uuid;
  v_block text;
  v_bad text;
begin
  select e.class_id, c.department_id into v_class, v_lab
  from public.experiments e join public.classes c on c.id = e.class_id where e.id = p_experiment;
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
  if jsonb_array_length(p_items) > 60 then
    raise exception 'That''s too many different items for one request.';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) i
             where coalesce(i ->> 'quantity', '') !~ '^[0-9]{1,3}$' or (i ->> 'quantity')::int not between 1 and 100) then
    raise exception 'Ask for 1 to 100 of each item.';
  end if;

  select trim(i ->> 'item_name') into v_bad
  from jsonb_array_elements(p_items) i
  where not exists (
          select 1 from public.inventory_items ii
          where ii.id::text = nullif(i ->> 'item_id', '') and (v_lab is null or ii.department_id = v_lab))
    and not exists (
          select 1 from public.experiment_materials m
          where m.experiment_id = p_experiment and lower(trim(m.item_name)) = lower(trim(i ->> 'item_name')))
  limit 1;
  if v_bad is not null then
    raise exception '“%” isn''t in the lab''s list. Pick items from the list.', coalesce(nullif(v_bad, ''), 'That item');
  end if;

  insert into public.material_requests (class_id, experiment_id, group_id, requested_by, note)
  values (v_class, p_experiment, v_group, auth.uid(), left(coalesce(trim(p_note), ''), 500))
  returning id into v_request;

  -- Listed items keep the inventory's own name.
  insert into public.request_items (request_id, item_id, item_name, quantity, is_extra, position)
  select v_request, ii.id, coalesce(ii.name, trim(i ->> 'item_name')), (i ->> 'quantity')::int,
         coalesce((i ->> 'is_extra')::boolean, false), (n - 1)::smallint
  from jsonb_array_elements(p_items) with ordinality as t(i, n)
  left join public.inventory_items ii on ii.id::text = nullif(i ->> 'item_id', '');

  return v_request;
end $$;

-- 3. The NAS's note goes into the group's notification, and the group hears when the return is received.
create or replace function public.notify_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_group text;
  v_exp text;
  v_link text := '/requests/' || new.id;
  v_note text := '';
begin
  select name into v_group from public.groups where id = new.group_id;
  select title into v_exp from public.experiments where id = new.experiment_id;
  if tg_op = 'INSERT' then
    perform public.notify(public.class_nas(new.class_id), 'New request from ' || v_group, v_exp, v_link);
  elsif new.status is distinct from old.status then
    -- Only a note written with this step (older notes were already sent).
    if new.staff_note is distinct from old.staff_note then
      v_note := coalesce(' NAS note: ' || nullif(trim(new.staff_note), ''), '');
    end if;
    perform public.notify(public.group_people(new.group_id),
      case new.status
        when 'approved' then 'Request approved'
        when 'rejected' then 'Request rejected'
        when 'released' then 'Items released to your group'
        when 'returned' then 'Items received at the lab desk'
        when 'cleared' then 'Return checked: all good'
        when 'flagged' then 'Return checked: problems found'
        else null end,
      case new.status
        when 'approved' then v_exp || ': go to the lab desk with your ID to pick up the items.'
        when 'rejected' then v_exp || '.'
        when 'released' then v_exp || ': return all items to the lab desk before the lab ends.'
        when 'returned' then v_exp || ': the NAS is checking the items now.'
        when 'cleared' then v_exp || ': nothing missing or damaged. Get your ID back at the desk.'
        when 'flagged' then v_exp || ': the NAS found missing or damaged items.'
        else '' end || v_note,
      v_link)
    where new.status in ('approved', 'rejected', 'released', 'returned', 'cleared', 'flagged');
    if new.status = 'cancelled' and old.status = 'approved' then
      perform public.notify(public.class_nas(new.class_id), v_group || ' cancelled their request', v_exp, v_link);
    end if;
  end if;
  return null;
end $$;
