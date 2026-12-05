-- Inventory that scales to thousands of items: counts for one page of items at a
-- time, and a small per-lab summary for the lab cards.

create or replace function public.inventory_stock_ids(p_ids uuid[])
returns table (item_id uuid, out_now bigint, reserved bigint, lost bigint)
language sql stable security definer set search_path = '' as $$
  select i.id,
    coalesce((select sum(ri.quantity) from public.request_items ri
              join public.material_requests r on r.id = ri.request_id
              where ri.item_id = i.id and r.status = 'released'), 0),
    coalesce((select sum(ri.quantity) from public.request_items ri
              join public.material_requests r on r.id = ri.request_id
              where ri.item_id = i.id and r.status = 'approved'), 0),
    coalesce((select sum(f.quantity) from public.request_findings f
              where f.item_id = i.id and f.dismissed_at is null), 0)
  from public.inventory_items i
  where i.id = any (p_ids)
$$;

create or replace function public.lab_summary()
returns table (department_id smallint, items bigint, equipment bigint, components bigint, not_set bigint, out_now bigint)
language sql stable security definer set search_path = '' as $$
  select d.id,
    (select count(*) from public.inventory_items i where i.department_id = d.id),
    (select count(*) from public.inventory_items i where i.department_id = d.id and i.kind = 'equipment'),
    (select count(*) from public.inventory_items i where i.department_id = d.id and i.kind = 'component'),
    (select count(*) from public.inventory_items i where i.department_id = d.id and i.total_qty = 0),
    coalesce((select sum(ri.quantity) from public.request_items ri
              join public.material_requests r on r.id = ri.request_id
              join public.inventory_items i on i.id = ri.item_id
              where i.department_id = d.id and r.status = 'released'), 0)
  from public.departments d
  order by d.id
$$;

create index if not exists request_items_item_idx on public.request_items (item_id);
create index if not exists request_findings_item_idx on public.request_findings (item_id);
create index if not exists profiles_role_idx on public.profiles (role) where email_verified;

revoke execute on function public.inventory_stock_ids(uuid[]) from public, anon;
revoke execute on function public.lab_summary() from public, anon;
grant execute on function public.inventory_stock_ids(uuid[]) to authenticated;
grant execute on function public.lab_summary() to authenticated;
