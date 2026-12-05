-- Experiments: the teacher's template for each lab activity in a class.

alter table public.classes add column manual_path text; -- whole-semester lab manual PDF

create table public.experiments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null,
  description text not null default '',
  notes text not null default '',
  lab_date date,
  manual_path text, -- this experiment's own PDF, optional
  created_at timestamptz not null default now()
);

create index experiments_class_idx on public.experiments (class_id);

-- Materials each group needs. Free text for now; linked to inventory items later.
create table public.experiment_materials (
  id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null references public.experiments (id) on delete cascade,
  item_name text not null,
  quantity integer not null default 1 check (quantity > 0),
  position smallint not null default 0
);

create index experiment_materials_experiment_idx on public.experiment_materials (experiment_id);

create or replace function public.can_see_class(p_class uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classes c
    where c.id = p_class
      and (
        c.faculty_id = auth.uid()
        or exists (select 1 from public.class_members m where m.class_id = c.id and m.student_id = auth.uid())
        or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'nas'))
      )
  )
$$;

create or replace function public.experiment_class(p_experiment uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select class_id from public.experiments where id = p_experiment
$$;

alter table public.experiments enable row level security;
alter table public.experiment_materials enable row level security;

create policy "Class members see experiments"
  on public.experiments for select to authenticated using (public.can_see_class(class_id));
create policy "Class teacher adds experiments"
  on public.experiments for insert to authenticated with check (public.is_class_faculty(class_id));
create policy "Class teacher edits experiments"
  on public.experiments for update to authenticated
  using (public.is_class_faculty(class_id)) with check (public.is_class_faculty(class_id));
create policy "Class teacher deletes experiments"
  on public.experiments for delete to authenticated using (public.is_class_faculty(class_id));

create policy "Class members see materials"
  on public.experiment_materials for select to authenticated
  using (public.can_see_class(public.experiment_class(experiment_id)));
create policy "Class teacher adds materials"
  on public.experiment_materials for insert to authenticated
  with check (public.is_class_faculty(public.experiment_class(experiment_id)));
create policy "Class teacher edits materials"
  on public.experiment_materials for update to authenticated
  using (public.is_class_faculty(public.experiment_class(experiment_id)))
  with check (public.is_class_faculty(public.experiment_class(experiment_id)));
create policy "Class teacher deletes materials"
  on public.experiment_materials for delete to authenticated
  using (public.is_class_faculty(public.experiment_class(experiment_id)));

-- PDF storage. Files live under <class id>/..., private, PDFs up to 20 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lab-manuals', 'lab-manuals', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;

create policy "Class members read lab manuals"
  on storage.objects for select to authenticated
  using (bucket_id = 'lab-manuals' and public.can_see_class(((storage.foldername(name))[1])::uuid));
create policy "Class teacher uploads lab manuals"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'lab-manuals' and public.is_class_faculty(((storage.foldername(name))[1])::uuid));
create policy "Class teacher replaces lab manuals"
  on storage.objects for update to authenticated
  using (bucket_id = 'lab-manuals' and public.is_class_faculty(((storage.foldername(name))[1])::uuid));
create policy "Class teacher deletes lab manuals"
  on storage.objects for delete to authenticated
  using (bucket_id = 'lab-manuals' and public.is_class_faculty(((storage.foldername(name))[1])::uuid));
