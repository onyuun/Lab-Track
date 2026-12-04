-- LabTrack Faculty staff and class-management migration
-- Run after schema.sql, pm_workflows.sql, and admin_role_approvals.sql.
-- Faculty receive the same operational access as Laboratory Personnel, while
-- class ownership rules keep Faculty-created classes scoped to their account.
begin;

create or replace function public.is_lab_staff()
returns boolean language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from public.profiles
    where id=auth.uid() and role in ('Faculty','Laboratory Personnel','Admin')
  );
$$;

create or replace function public.is_lab_manager()
returns boolean language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from public.profiles
    where id=auth.uid() and role in ('Laboratory Personnel','Admin')
  );
$$;

-- Classes: Faculty can create and manage only their own classes. Laboratory
-- Personnel and Admin retain broad operational management access.
drop policy if exists classes_insert on public.classes;
create policy classes_insert on public.classes for insert to authenticated
  with check(faculty_id=auth.uid() or public.is_lab_manager());
drop policy if exists classes_update on public.classes;
create policy classes_update on public.classes for update to authenticated
  using(faculty_id=auth.uid() or public.is_lab_manager())
  with check(faculty_id=auth.uid() or public.is_lab_manager());
drop policy if exists classes_delete on public.classes;
create policy classes_delete on public.classes for delete to authenticated
  using(faculty_id=auth.uid() or public.is_lab_manager());

-- Sections inherit ownership from their parent class.
drop policy if exists sections_insert on public.sections;
create policy sections_insert on public.sections for insert to authenticated
  with check(
    public.is_lab_manager() or exists(
      select 1 from public.classes c where c.id=class_id and c.faculty_id=auth.uid()
    )
  );
drop policy if exists sections_update on public.sections;
create policy sections_update on public.sections for update to authenticated
  using(
    public.is_lab_manager() or exists(
      select 1 from public.classes c where c.id=sections.class_id and c.faculty_id=auth.uid()
    )
  )
  with check(
    public.is_lab_manager() or exists(
      select 1 from public.classes c where c.id=class_id and c.faculty_id=auth.uid()
    )
  );
drop policy if exists sections_delete on public.sections;
create policy sections_delete on public.sections for delete to authenticated
  using(
    public.is_lab_manager() or exists(
      select 1 from public.classes c where c.id=sections.class_id and c.faculty_id=auth.uid()
    )
  );

-- Groups inherit ownership from their section's class.
drop policy if exists groups_insert on public.groups;
create policy groups_insert on public.groups for insert to authenticated
  with check(
    public.is_lab_manager() or exists(
      select 1 from public.sections s join public.classes c on c.id=s.class_id
      where s.id=section_id and c.faculty_id=auth.uid()
    )
  );
drop policy if exists groups_update on public.groups;
create policy groups_update on public.groups for update to authenticated
  using(
    public.is_lab_manager() or exists(
      select 1 from public.sections s join public.classes c on c.id=s.class_id
      where s.id=groups.section_id and c.faculty_id=auth.uid()
    )
  )
  with check(
    public.is_lab_manager() or exists(
      select 1 from public.sections s join public.classes c on c.id=s.class_id
      where s.id=section_id and c.faculty_id=auth.uid()
    )
  );
drop policy if exists groups_delete on public.groups;
create policy groups_delete on public.groups for delete to authenticated
  using(
    public.is_lab_manager() or exists(
      select 1 from public.sections s join public.classes c on c.id=s.class_id
      where s.id=groups.section_id and c.faculty_id=auth.uid()
    )
  );

-- Faculty can add members and designate exactly one or more active Group Leaders
-- per group. The unique group/user key makes this safe to upsert.
drop policy if exists group_members_insert on public.group_members;
create policy group_members_insert on public.group_members for insert to authenticated
  with check(
    public.is_lab_manager() or exists(
      select 1 from public.groups g
      join public.sections s on s.id=g.section_id
      join public.classes c on c.id=s.class_id
      where g.id=group_id and c.faculty_id=auth.uid()
    )
  );
drop policy if exists group_members_update on public.group_members;
create policy group_members_update on public.group_members for update to authenticated
  using(
    public.is_lab_manager() or exists(
      select 1 from public.groups g
      join public.sections s on s.id=g.section_id
      join public.classes c on c.id=s.class_id
      where g.id=group_members.group_id and c.faculty_id=auth.uid()
    )
  )
  with check(
    public.is_lab_manager() or exists(
      select 1 from public.groups g
      join public.sections s on s.id=g.section_id
      join public.classes c on c.id=s.class_id
      where g.id=group_id and c.faculty_id=auth.uid()
    )
  );
drop policy if exists group_members_delete on public.group_members;
create policy group_members_delete on public.group_members for delete to authenticated
  using(
    public.is_lab_manager() or exists(
      select 1 from public.groups g
      join public.sections s on s.id=g.section_id
      join public.classes c on c.id=s.class_id
      where g.id=group_members.group_id and c.faculty_id=auth.uid()
    )
  );

commit;
