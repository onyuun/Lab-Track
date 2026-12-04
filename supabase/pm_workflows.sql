-- LabTrack PM feedback migration
-- Run after schema.sql. Additive only: preserves existing equipment and request data.
begin;

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  faculty_id uuid not null references public.profiles(id),
  subject_code text not null,
  subject_name text not null,
  semester text,
  school_year text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  section_code text not null,
  schedule text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(class_id, section_code)
);
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections(id) on delete cascade,
  group_name text not null,
  group_code text not null,
  request_frozen boolean not null default false,
  freeze_reason text,
  frozen_at timestamptz,
  frozen_by uuid references public.profiles(id),
  cleared_at timestamptz,
  cleared_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(section_id, group_code)
);
create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  membership_role text not null default 'Member' check(membership_role in ('Member','Group Leader')),
  active boolean not null default true,
  joined_at timestamptz not null default now(),
  unique(group_id,user_id)
);
create table if not exists public.material_presets (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  name text not null,
  version integer not null default 1,
  status text not null default 'Draft' check(status in ('Draft','Published','Archived')),
  required boolean not null default false,
  created_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now()
);
create table if not exists public.preset_items (
  id uuid primary key default gen_random_uuid(),
  preset_id uuid not null references public.material_presets(id) on delete cascade,
  equipment_id uuid not null references public.equipment(id),
  quantity integer not null check(quantity > 0),
  optional boolean not null default false
);

alter table public.borrow_requests add column if not exists group_id uuid references public.groups(id);
alter table public.borrow_requests add column if not exists preset_id uuid references public.material_presets(id);
alter table public.borrow_requests add column if not exists flagged_reason text;
alter table public.borrow_requests add column if not exists flagged_at timestamptz;
alter table public.borrow_requests drop constraint if exists borrow_requests_status_check;
alter table public.borrow_requests add constraint borrow_requests_status_check check(status in ('Pending','Approved','Rejected','Cancelled','Released','Returned','Overdue','Flagged'));
alter table public.incident_reports add column if not exists group_id uuid references public.groups(id);
alter table public.incident_reports add column if not exists status text not null default 'Open' check(status in ('Open','Under investigation','Resolved'));
alter table public.incident_reports add column if not exists resolution_note text;
alter table public.incident_reports add column if not exists resolved_at timestamptz;
alter table public.incident_reports add column if not exists resolved_by uuid references public.profiles(id);

create table if not exists public.roster_notification_summaries (
  id uuid primary key default gen_random_uuid(),
  faculty_id uuid not null references public.profiles(id) on delete cascade,
  section_id uuid not null references public.sections(id) on delete cascade,
  joined_count integer not null default 0,
  summary text not null,
  first_event_at timestamptz not null default now(),
  last_event_at timestamptz not null default now(),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace view public.duty_queue as
select r.id as request_id, r.id as id, r.status, r.created_at as submitted_at,
       r.group_id, g.group_name, g.group_code, s.section_code,
       c.subject_code, c.subject_name, r.purpose, r.flagged_reason
from public.borrow_requests r
left join public.groups g on g.id=r.group_id
left join public.sections s on s.id=g.section_id
left join public.classes c on c.id=s.class_id
where r.status in ('Pending','Approved','Released','Overdue','Flagged');

create or replace function public.is_group_leader(target_group uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.group_members where group_id=target_group and user_id=auth.uid() and membership_role='Group Leader' and active);
$$;
create or replace function public.is_group_member(target_group uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.group_members where group_id=target_group and user_id=auth.uid() and active);
$$;
create or replace function public.is_class_faculty(target_class uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.classes where id=target_class and faculty_id=auth.uid());
$$;

create or replace function public.submit_group_borrow_request(request_payload jsonb, items_payload jsonb, target_group uuid, target_preset uuid default null)
returns uuid language plpgsql security invoker set search_path=public as $$
declare new_id uuid; item record;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.is_group_leader(target_group) then raise exception 'Only the assigned Group Leader can submit this request'; end if;
  if exists(select 1 from public.groups where id=target_group and request_frozen) then raise exception 'This group is frozen while an incident is unresolved'; end if;
  if target_preset is not null and not exists(select 1 from public.material_presets where id=target_preset and status='Published') then raise exception 'Preset is not published'; end if;
  if exists(select 1 from public.borrow_requests where group_id=target_group and preset_id is not distinct from target_preset and status in ('Pending','Approved','Released','Overdue')) then raise exception 'This group already has an active request for this experiment'; end if;
  insert into public.borrow_requests(requester_id,group_id,preset_id,purpose,notes,borrow_date,due_date,status)
  values(auth.uid(),target_group,target_preset,request_payload->>'purpose',coalesce(request_payload->>'notes',''),(request_payload->>'borrow_date')::date,(request_payload->>'due_date')::date,'Pending') returning id into new_id;
  for item in select * from jsonb_to_recordset(items_payload) as x(equipment_id uuid, quantity integer) loop
    if item.quantity is null or item.quantity < 1 then raise exception 'Quantity must be positive'; end if;
    if not exists(select 1 from public.equipment where id=item.equipment_id and archived_at is null and available>=item.quantity and status not in ('Damaged','Missing','Under Maintenance')) then raise exception 'Requested equipment is unavailable'; end if;
    insert into public.request_items(request_id,equipment_id,quantity) values(new_id,item.equipment_id,item.quantity);
  end loop;
  return new_id;
end; $$;

create or replace function public.escalate_group_incident(incident_uuid uuid, target_group uuid, target_request uuid, target_faculty uuid)
returns void language plpgsql security invoker set search_path=public as $$
declare incident_note text; incident_type text;
begin
  if not public.is_lab_staff() then raise exception 'Laboratory staff access required'; end if;
  select type,note into incident_type,incident_note from public.incident_reports where id=incident_uuid;
  update public.incident_reports set group_id=target_group,status='Under investigation' where id=incident_uuid;
  update public.groups set request_frozen=true,freeze_reason=incident_type||' incident · under investigation',frozen_at=now(),frozen_by=auth.uid() where id=target_group;
  update public.borrow_requests set status='Flagged',flagged_reason=incident_note,flagged_at=now() where id=target_request;
  insert into public.notifications(user_id,title,body,type) values(target_faculty,'Equipment incident requires review','A group request was flagged after a '||lower(incident_type)||' incident.','incident_escalation');
end; $$;

create or replace function public.resolve_group_incident(incident_uuid uuid, resolution_note text)
returns void language plpgsql security invoker set search_path=public as $$
declare target_group uuid;
begin
  if not public.is_lab_staff() then raise exception 'Laboratory staff access required'; end if;
  select group_id into target_group from public.incident_reports where id=incident_uuid;
  update public.incident_reports set status='Resolved',resolution_note=resolve_group_incident.resolution_note,resolved_at=now(),resolved_by=auth.uid() where id=incident_uuid;
  update public.groups set request_frozen=false,freeze_reason=null,cleared_at=now(),cleared_by=auth.uid() where id=target_group;
end; $$;

grant execute on function public.submit_group_borrow_request(jsonb,jsonb,uuid,uuid) to authenticated;
grant execute on function public.escalate_group_incident(uuid,uuid,uuid,uuid) to authenticated;
grant execute on function public.resolve_group_incident(uuid,text) to authenticated;

alter table public.classes enable row level security;
alter table public.sections enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.material_presets enable row level security;
alter table public.preset_items enable row level security;
alter table public.roster_notification_summaries enable row level security;

drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated using(faculty_id=auth.uid() or public.is_lab_staff() or exists(select 1 from public.sections s join public.groups g on g.section_id=s.id join public.group_members gm on gm.group_id=g.id where s.class_id=classes.id and gm.user_id=auth.uid() and gm.active));
drop policy if exists sections_read on public.sections;
create policy sections_read on public.sections for select to authenticated using(public.is_lab_staff() or public.is_class_faculty(class_id) or exists(select 1 from public.groups g join public.group_members gm on gm.group_id=g.id where g.section_id=sections.id and gm.user_id=auth.uid() and gm.active));
drop policy if exists groups_read on public.groups;
create policy groups_read on public.groups for select to authenticated using(public.is_lab_staff() or public.is_group_member(id) or exists(select 1 from public.sections s where s.id=section_id and public.is_class_faculty(s.class_id)));
drop policy if exists group_members_read on public.group_members;
create policy group_members_read on public.group_members for select to authenticated using(user_id=auth.uid() or public.is_lab_staff() or exists(select 1 from public.groups g join public.sections s on s.id=g.section_id where g.id=group_id and public.is_class_faculty(s.class_id)));
drop policy if exists presets_read on public.material_presets;
create policy presets_read on public.material_presets for select to authenticated using(public.is_lab_staff() or public.is_class_faculty(class_id) or exists(select 1 from public.sections s join public.groups g on g.section_id=s.id join public.group_members gm on gm.group_id=g.id where s.class_id=material_presets.class_id and gm.user_id=auth.uid() and gm.active));
drop policy if exists roster_summary_read on public.roster_notification_summaries;
create policy roster_summary_read on public.roster_notification_summaries for select to authenticated using(faculty_id=auth.uid());

drop policy if exists requests_read on public.borrow_requests;
create policy requests_read on public.borrow_requests for select to authenticated using(
  requester_id=auth.uid() or public.is_lab_staff() or
  (group_id is not null and public.is_group_member(group_id)) or
  (group_id is not null and exists(select 1 from public.groups g join public.sections s on s.id=g.section_id where g.id=group_id and public.is_class_faculty(s.class_id)))
);
drop policy if exists request_items_read on public.request_items;
create policy request_items_read on public.request_items for select to authenticated using(exists(select 1 from public.borrow_requests r where r.id=request_id and (r.requester_id=auth.uid() or public.is_lab_staff() or (r.group_id is not null and public.is_group_member(r.group_id)))));

commit;
