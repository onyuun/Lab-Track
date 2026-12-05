-- Labs are no longer fixed: the admin adds, renames, recolors and hides them.

alter table public.departments
  add column color text not null default 'blue' check (color in ('blue', 'teal', 'violet', 'amber', 'rose', 'green', 'slate')),
  add column hidden boolean not null default false;

-- The name is what everyone sees ("CPE Lab"); the short code is used in links and can't change.
update public.departments set
  name = case code when 'CPE' then 'CPE Lab' when 'CHEM' then 'Chemistry Lab' when 'PHYS' then 'Physics Lab' else name end,
  color = case code when 'CPE' then 'blue' when 'CHEM' then 'teal' when 'PHYS' then 'violet' else color end;

alter table public.departments
  add constraint departments_code_format check (code ~ '^[A-Z0-9]{2,10}$'),
  add constraint departments_name_length check (length(trim(name)) between 2 and 60);
create unique index departments_name_unique on public.departments (lower(trim(name)));

create policy "Admin adds labs" on public.departments for insert to authenticated with check (public.is_admin());
create policy "Admin edits labs" on public.departments for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admin removes unused labs" on public.departments for delete to authenticated using (public.is_admin());

revoke insert, update, delete on public.departments from authenticated;
grant insert (code, name, color) on public.departments to authenticated;
grant update (name, color, hidden) on public.departments to authenticated;
grant delete on public.departments to authenticated;

-- A lab with items, classes or people can't be removed (the database refuses); hide it instead.

-- New classes must use a lab that isn't hidden.
create or replace function public.class_lab_check()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.department_id is not null and (tg_op = 'INSERT' or new.department_id is distinct from old.department_id)
     and exists (select 1 from public.departments where id = new.department_id and hidden) then
    raise exception 'That lab is no longer in use. Pick another lab.';
  end if;
  return new;
end $$;
create trigger class_lab_check before insert or update of department_id on public.classes
  for each row execute function public.class_lab_check();

-- Activity log.
alter table public.audit_log drop constraint audit_log_category_check;
alter table public.audit_log add constraint audit_log_category_check check (category in ('people', 'inventory', 'reports', 'classes', 'labs'));
create or replace function public.audit_labs()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.audit('labs', 'Added lab', new.name || ' (' || new.code || ')', '/inventory/' || lower(new.code));
  elsif tg_op = 'DELETE' then
    perform public.audit('labs', 'Removed lab', old.name || ' (' || old.code || ')');
  elsif new.hidden is distinct from old.hidden then
    perform public.audit('labs', case when new.hidden then 'Hid lab' else 'Showed lab' end, new.name, '/inventory/' || lower(new.code));
  elsif new.name is distinct from old.name or new.color is distinct from old.color then
    perform public.audit('labs', 'Edited lab',
      case when new.name is distinct from old.name then old.name || ' → ' || new.name else new.name end, '/inventory/' || lower(new.code));
  end if;
  return null;
end $$;
create trigger audit_labs after insert or update or delete on public.departments
  for each row execute function public.audit_labs();
