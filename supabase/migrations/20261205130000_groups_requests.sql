-- Groups, material requests and problem reports (student side).

-- Groups ----------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (id, class_id)
);

create index groups_class_idx on public.groups (class_id);

-- One group per student per class. Leaving the class removes them from the group.
create table public.group_members (
  group_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  is_leader boolean not null default false,
  primary key (group_id, student_id),
  unique (class_id, student_id),
  foreign key (group_id, class_id) references public.groups (id, class_id) on delete cascade,
  foreign key (class_id, student_id) references public.class_members (class_id, student_id) on delete cascade
);

create unique index group_members_one_leader on public.group_members (group_id) where is_leader;

create or replace function public.is_group_member(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members where group_id = p_group and student_id = auth.uid())
$$;

create or replace function public.group_class(p_group uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select class_id from public.groups where id = p_group
$$;

alter table public.groups enable row level security;
alter table public.group_members enable row level security;

create policy "Class sees its groups"
  on public.groups for select to authenticated using (public.can_see_class(class_id));
create policy "Class teacher adds groups"
  on public.groups for insert to authenticated with check (public.is_class_faculty(class_id));
create policy "Class teacher renames groups"
  on public.groups for update to authenticated
  using (public.is_class_faculty(class_id)) with check (public.is_class_faculty(class_id));
create policy "Class teacher deletes groups"
  on public.groups for delete to authenticated using (public.is_class_faculty(class_id));

create policy "Class sees group members"
  on public.group_members for select to authenticated using (public.can_see_class(class_id));
create policy "Class teacher adds group members"
  on public.group_members for insert to authenticated with check (public.is_class_faculty(class_id));
create policy "Class teacher edits group members"
  on public.group_members for update to authenticated
  using (public.is_class_faculty(class_id)) with check (public.is_class_faculty(class_id));
create policy "Class teacher removes group members"
  on public.group_members for delete to authenticated using (public.is_class_faculty(class_id));

-- Classmates in the same class can see each other's names (for groups and rosters).
create or replace function public.is_classmate(p_other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.class_members me
    join public.class_members them on them.class_id = me.class_id
    where me.student_id = auth.uid() and them.student_id = p_other
  )
$$;

create policy "Classmates see each other"
  on public.profiles for select to authenticated using (public.is_classmate(id));

-- Material requests -------------------------------------------------------------
-- submitted -> approved | rejected | cancelled; approved -> released -> returned -> cleared | flagged
create table public.material_requests (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  experiment_id uuid not null references public.experiments (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  requested_by uuid not null references public.profiles (id),
  status text not null default 'submitted'
    check (status in ('submitted', 'approved', 'rejected', 'cancelled', 'released', 'returned', 'cleared', 'flagged')),
  note text not null default '',
  staff_note text not null default '',
  handled_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index material_requests_group_idx on public.material_requests (group_id);
create index material_requests_class_idx on public.material_requests (class_id);
create index material_requests_status_idx on public.material_requests (status);

create table public.request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.material_requests (id) on delete cascade,
  item_name text not null check (length(trim(item_name)) > 0),
  quantity integer not null check (quantity > 0),
  is_extra boolean not null default false, -- not on the teacher's list
  position smallint not null default 0
);

create index request_items_request_idx on public.request_items (request_id);

create or replace function public.can_see_request(p_request uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.material_requests r
    where r.id = p_request
      and (
        public.is_group_member(r.group_id)
        or public.is_class_faculty(r.class_id)
        or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'nas'))
      )
  )
$$;

alter table public.material_requests enable row level security;
alter table public.request_items enable row level security;

create policy "Group, teacher and lab staff see requests"
  on public.material_requests for select to authenticated using (public.can_see_request(id));
create policy "Group, teacher and lab staff see request items"
  on public.request_items for select to authenticated using (public.can_see_request(request_id));
-- Writes go through the functions below.

-- The group leader submits a request. p_items: [{"item_name": "...", "quantity": 1, "is_extra": false}, ...]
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

  insert into public.request_items (request_id, item_name, quantity, is_extra, position)
  select v_request, trim(i ->> 'item_name'), (i ->> 'quantity')::int, coalesce((i ->> 'is_extra')::boolean, false), (n - 1)::smallint
  from jsonb_array_elements(p_items) with ordinality as t(i, n);

  return v_request;
end;
$$;

-- The leader can cancel while the request is still waiting.
create or replace function public.cancel_request(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.material_requests r
  set status = 'cancelled', updated_at = now()
  where r.id = p_request and r.status = 'submitted'
    and exists (select 1 from public.group_members m
                where m.group_id = r.group_id and m.student_id = auth.uid() and m.is_leader);
  if not found then
    raise exception 'This request can no longer be cancelled.';
  end if;
end;
$$;

-- Problem reports -------------------------------------------------------------
create table public.issue_reports (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.material_requests (id) on delete cascade,
  item_name text not null check (length(trim(item_name)) > 0),
  kind text not null check (kind in ('missing', 'broken')),
  details text not null default '',
  reported_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);

create index issue_reports_request_idx on public.issue_reports (request_id);

alter table public.issue_reports enable row level security;

create policy "Group, teacher and lab staff see reports"
  on public.issue_reports for select to authenticated using (public.can_see_request(request_id));
create policy "Group members report problems on their requests"
  on public.issue_reports for insert to authenticated with check (
    reported_by = auth.uid()
    and exists (select 1 from public.material_requests r
                where r.id = request_id and public.is_group_member(r.group_id)
                  and r.status in ('approved', 'released', 'returned'))
  );

revoke execute on function public.submit_request(uuid, jsonb, text) from public, anon;
revoke execute on function public.cancel_request(uuid) from public, anon;
grant execute on function public.submit_request(uuid, jsonb, text) to authenticated;
grant execute on function public.cancel_request(uuid) to authenticated;
