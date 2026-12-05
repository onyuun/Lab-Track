-- Some experiments (e.g. CLC design) let each group pick its own parts.
alter table public.experiments
  add column if not exists groups_choose_materials boolean not null default false;
