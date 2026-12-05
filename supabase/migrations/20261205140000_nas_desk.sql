-- NAS desk: approve, hand out, take back and check requests; record charges.

alter table public.material_requests
  add column id_held text,             -- the leader's school ID number the NAS is holding
  add column id_returned boolean not null default false,
  add column approved_at timestamptz,
  add column released_at timestamptz,
  add column returned_at timestamptz,
  add column checked_at timestamptz;

create or replace function public.is_lab_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('nas', 'admin'))
$$;

-- What the NAS found missing or damaged on return. Charged to the group leader.
create table public.request_findings (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.material_requests (id) on delete cascade,
  item_name text not null check (length(trim(item_name)) > 0),
  problem text not null check (problem in ('missing', 'damaged')),
  quantity integer not null default 1 check (quantity > 0),
  charge numeric(10, 2) not null default 0 check (charge >= 0),
  note text not null default '',
  charged_to uuid not null references public.profiles (id),
  recorded_by uuid not null references public.profiles (id),
  settled boolean not null default false,
  created_at timestamptz not null default now()
);

create index request_findings_request_idx on public.request_findings (request_id);
create index request_findings_charged_idx on public.request_findings (charged_to);

alter table public.request_findings enable row level security;

create policy "Group, teacher and lab staff see findings"
  on public.request_findings for select to authenticated using (public.can_see_request(request_id));
create policy "Lab staff mark charges settled"
  on public.request_findings for update to authenticated
  using (public.is_lab_staff()) with check (public.is_lab_staff());

revoke update on public.request_findings from authenticated;
grant update (settled) on public.request_findings to authenticated;

-- One function for every NAS step, so a request can only move forward in order.
-- p_action: approve | reject | release | return | clear | flag
-- p_findings (flag only): [{"item_name": "...", "problem": "damaged", "quantity": 1, "charge": 150, "note": "..."}]
create or replace function public.nas_act(p_request uuid, p_action text, p_note text default '', p_findings jsonb default '[]')
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.material_requests;
  v_from text;
  v_to text;
  v_note text := coalesce(trim(p_note), '');
begin
  if not public.is_lab_staff() then
    raise exception 'Only NAS staff can do this.';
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
    insert into public.request_findings (request_id, item_name, problem, quantity, charge, note, charged_to, recorded_by)
    select p_request, trim(f ->> 'item_name'), f ->> 'problem',
           greatest(coalesce((f ->> 'quantity')::int, 1), 1),
           greatest(coalesce((f ->> 'charge')::numeric, 0), 0),
           coalesce(trim(f ->> 'note'), ''), r.requested_by, auth.uid()
    from jsonb_array_elements(p_findings) f;
  end if;
end;
$$;

revoke execute on function public.nas_act(uuid, text, text, jsonb) from public, anon;
grant execute on function public.nas_act(uuid, text, text, jsonb) to authenticated;
