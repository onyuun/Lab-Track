-- Inventory per department, materials picked from it, and Admin tools.

-- Inventory -------------------------------------------------------------------
create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  department_id smallint not null references public.departments (id),
  name text not null check (length(trim(name)) > 0),
  kind text not null default 'component' check (kind in ('equipment', 'component')),
  unit text not null default 'pcs',
  total_qty integer not null default 0 check (total_qty >= 0),
  asset_tags text not null default '', -- equipment only, e.g. "DT-01, DT-02"
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index inventory_items_dept_name on public.inventory_items (department_id, lower(name));

alter table public.inventory_items enable row level security;

create policy "Everyone signed in sees the inventory"
  on public.inventory_items for select to authenticated using (true);
create policy "Admin adds inventory"
  on public.inventory_items for insert to authenticated with check (public.is_admin());
create policy "Admin edits inventory"
  on public.inventory_items for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admin removes inventory"
  on public.inventory_items for delete to authenticated using (public.is_admin());

-- Materials and requests point at inventory items (null = typed in as "Other").
alter table public.experiment_materials add column item_id uuid references public.inventory_items (id) on delete set null;
alter table public.request_items add column item_id uuid references public.inventory_items (id) on delete set null;
alter table public.request_findings add column item_id uuid references public.inventory_items (id) on delete set null;

-- Report review: the Admin confirms (price + send) or dismisses what the NAS found.
alter table public.request_findings
  add column dismissed_at timestamptz,
  add column dismissed_by uuid references public.profiles (id),
  add column admin_note text not null default '';

-- Live stock for one department: out now = handed out and not yet returned;
-- reserved = approved, waiting at the counter; lost = recorded missing/damaged and not dismissed.
create or replace function public.inventory_stock(p_department smallint)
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
  where i.department_id = p_department
$$;


create or replace function public.admin_dismiss_finding(p_finding uuid, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only the admin can do this.';
  end if;
  update public.request_findings
  set dismissed_at = now(), dismissed_by = auth.uid(), admin_note = coalesce(trim(p_note), '')
  where id = p_finding and sent_at is null and dismissed_at is null;
  if not found then
    raise exception 'This report was already handled. Refresh the page.';
  end if;
end;
$$;

-- People: the Admin assigns roles and departments.
create or replace function public.admin_set_role(p_user uuid, p_role public.app_role, p_department smallint default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only the admin can change roles.';
  end if;
  if p_user = auth.uid() and p_role <> 'admin' then
    raise exception 'You can''t remove your own admin role.';
  end if;
  update public.profiles set role = p_role, department_id = coalesce(p_department, department_id), requested_role = null
  where id = p_user;
end;
$$;

-- Leaders send item ids with their request now.
create or replace function public.submit_request(p_experiment uuid, p_items jsonb, p_note text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_class uuid;
  v_group uuid;
  v_request uuid;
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
end;
$$;

-- The NAS's findings keep the item link.
create or replace function public.nas_act(p_request uuid, p_action text, p_note text default '', p_findings jsonb default '[]')
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.material_requests;
  v_from text;
  v_to text;
  v_note text := coalesce(trim(p_note), '');
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'nas') then
    raise exception 'Only the NAS on duty can do this.';
  end if;
  select * into r from public.material_requests where id = p_request for update;
  if r.id is null then
    raise exception 'Request not found.';
  end if;
  select f, t into v_from, v_to from (values
    ('approve', 'submitted', 'approved'),
    ('reject', 'submitted', 'rejected'),
    ('release', 'approved', 'released'),
    ('return', 'released', 'returned'),
    ('clear', 'returned', 'cleared'),
    ('flag', 'returned', 'flagged')
  ) as steps(a, f, t) where a = p_action;
  if v_to is null then
    raise exception 'Unknown action.';
  end if;
  if r.status <> v_from then
    raise exception 'This request is already %. Refresh the page.', r.status;
  end if;
  if p_action = 'reject' and v_note = '' then
    raise exception 'Say why it was rejected, so the group knows what to do.';
  end if;
  update public.material_requests set
    status = v_to,
    staff_note = case when v_note <> '' then v_note else staff_note end,
    handled_by = auth.uid(),
    updated_at = now(),
    approved_at = case when p_action = 'approve' then now() else approved_at end,
    released_at = case when p_action = 'release' then now() else released_at end,
    returned_at = case when p_action = 'return' then now() else returned_at end,
    checked_at = case when p_action in ('clear', 'flag') then now() else checked_at end,
    id_held = case when p_action = 'release'
      then (select nullif(id_number, '') from public.profiles where id = r.requested_by) else id_held end,
    id_returned = case when p_action in ('clear', 'flag') then true else id_returned end
  where id = p_request;
  if p_action = 'flag' then
    if jsonb_typeof(p_findings) <> 'array' or jsonb_array_length(p_findings) = 0 then
      raise exception 'List what was missing or damaged.';
    end if;
    insert into public.request_findings (request_id, item_id, item_name, problem, quantity, charge, note, charged_to, recorded_by)
    select p_request,
           (select ri.item_id from public.request_items ri where ri.request_id = p_request and ri.item_name = trim(f ->> 'item_name') limit 1),
           trim(f ->> 'item_name'), f ->> 'problem',
           greatest(coalesce((f ->> 'quantity')::int, 1), 1), 0,
           coalesce(trim(f ->> 'note'), ''), r.requested_by, auth.uid()
    from jsonb_array_elements(p_findings) f;
  end if;
end;
$$;

revoke execute on function public.inventory_stock(smallint) from public, anon;
revoke execute on function public.admin_dismiss_finding(uuid, text) from public, anon;
revoke execute on function public.admin_set_role(uuid, public.app_role, smallint) from public, anon;
grant execute on function public.inventory_stock(smallint) to authenticated;
grant execute on function public.admin_dismiss_finding(uuid, text) to authenticated;
grant execute on function public.admin_set_role(uuid, public.app_role, smallint) to authenticated;
