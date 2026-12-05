-- Students can fix a wrong ID number until the lab has used it. The admin can edit anyone's profile.

grant update (id_number) on public.profiles to authenticated;

-- True once the lab has relied on this person's ID number: the NAS held it for a release, or a charge is in their name.
create or replace function public.id_number_locked(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.material_requests where requested_by = p_user and id_held is not null)
      or exists (select 1 from public.request_findings where charged_to = p_user)
$$;

create or replace function public.profile_id_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.id_number := upper(trim(coalesce(new.id_number, '')));
  if new.id_number is not distinct from old.id_number then
    return new;
  end if;
  if new.id_number !~ '^[0-9][0-9-]{4,18}[0-9]$' then
    raise exception 'Enter your school ID number, like 24-1234-567.';
  end if;
  if exists (select 1 from public.profiles where id_number = new.id_number and id <> new.id) then
    raise exception 'Another account already uses ID number %. Ask the lab admin if that''s yours.', new.id_number;
  end if;
  if not public.is_admin() and public.id_number_locked(new.id) then
    raise exception 'Your ID number is locked because the lab has already used it. Ask the lab admin to change it.';
  end if;
  return new;
end $$;

create trigger profile_id_guard before update of id_number on public.profiles
  for each row execute function public.profile_id_guard();

-- Log role changes, every ID number change, and any profile edit made by someone else (the admin).
create or replace function public.audit_profiles()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text := coalesce(nullif(new.full_name, ''), new.email);
begin
  if new.role is distinct from old.role or new.department_id is distinct from old.department_id then
    perform public.audit('people', 'Changed role',
      v_name || ': ' || old.role || ' → ' || new.role
      || coalesce(' (' || (select code from public.departments where id = new.department_id) || ')', ''));
  end if;
  if new.id_number is distinct from old.id_number then
    perform public.audit('people', 'Changed ID number',
      v_name || ': ' || coalesce(nullif(old.id_number, ''), '(none)') || ' → ' || new.id_number
      || case when auth.uid() = new.id then ' (by themselves)' else '' end);
  end if;
  if auth.uid() is distinct from new.id and (
       new.full_name is distinct from old.full_name or new.program_id is distinct from old.program_id
       or (old.avatar_url is not null and new.avatar_url is null)) then
    perform public.audit('people', 'Edited profile',
      v_name
      || case when new.full_name is distinct from old.full_name then ' · name was ' || coalesce(nullif(old.full_name, ''), '(none)') else '' end
      || case when new.program_id is distinct from old.program_id then ' · program changed' else '' end
      || case when old.avatar_url is not null and new.avatar_url is null then ' · photo removed' else '' end);
  end if;
  return null;
end $$;

drop trigger if exists audit_profiles on public.profiles;
create trigger audit_profiles after update of role, department_id, id_number, first_name, last_name, full_name, program_id, avatar_url
  on public.profiles for each row execute function public.audit_profiles();

-- The admin fixes someone's name, ID number, program or photo.
create or replace function public.admin_update_profile(
  p_user uuid, p_first text, p_last text, p_id_number text, p_program int default null, p_remove_photo boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only the lab admin can edit other people''s profiles.';
  end if;
  update public.profiles set
    first_name = coalesce(p_first, first_name),
    last_name = coalesce(p_last, last_name),
    id_number = coalesce(p_id_number, id_number),
    program_id = p_program,
    avatar_url = case when p_remove_photo then null else avatar_url end
  where id = p_user;
  if not found then
    raise exception 'That person no longer exists.';
  end if;
end $$;

-- The admin can delete a photo file that shouldn't be there.
create policy "Admin removes photos" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and public.is_admin());

revoke execute on function public.id_number_locked(uuid) from public, anon;
revoke execute on function public.admin_update_profile(uuid, text, text, text, int, boolean) from public, anon;
grant execute on function public.id_number_locked(uuid) to authenticated;
grant execute on function public.admin_update_profile(uuid, text, text, text, int, boolean) to authenticated;
