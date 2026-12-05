-- Profile page: photo, name and program. For display only.

alter table public.profiles add column avatar_url text check (avatar_url is null or avatar_url ~* '^https://');

revoke update on public.profiles from authenticated;
grant update (first_name, last_name, full_name, program_id, avatar_url) on public.profiles to authenticated;

-- Keep full_name in step with first + last name.
create or replace function public.profile_full_name()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.first_name := left(trim(new.first_name), 60);
  new.last_name := left(trim(new.last_name), 60);
  if new.first_name is distinct from old.first_name or new.last_name is distinct from old.last_name then
    if new.first_name = '' or new.last_name = '' then
      raise exception 'Enter both your first and last name.';
    end if;
    new.full_name := new.first_name || ' ' || new.last_name;
  end if;
  return new;
end $$;

create trigger profile_full_name before update of first_name, last_name on public.profiles
  for each row execute function public.profile_full_name();

-- Profile photos: anyone signed in can see them; each person writes only their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 524288, allowed_mime_types = excluded.allowed_mime_types;

create policy "People upload their own photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "People replace their own photo" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "People remove their own photo" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
