-- Photos on problem reports are optional (the NAS checks the item at the desk).

create or replace function public.prepare_issue_report()
returns trigger language plpgsql security definer set search_path = '' as $$
declare req public.material_requests;
begin
  select * into req from public.material_requests where id = new.request_id;

  if new.photo_path is not null and new.photo_path not like new.request_id::text || '/%' then
    raise exception 'That photo does not belong to this request.';
  end if;

  -- Set here, never by the student.
  new.timing := case
    when req.status = 'approved' then 'at_pickup'
    when req.status = 'released' and req.pickup_checked_at is null
         and req.released_at > now() - interval '15 minutes' then 'at_pickup'
    else 'during_use'
  end;
  new.resolution := null;
  new.resolved_by := null;
  new.resolved_at := null;

  select ri.item_id into new.item_id from public.request_items ri
  where ri.request_id = new.request_id and lower(ri.item_name) = lower(new.item_name) and ri.item_id is not null
  limit 1;
  return new;
end $$;
