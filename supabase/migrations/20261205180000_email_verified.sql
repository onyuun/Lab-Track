-- Profiles are made at sign-up, before the email code is entered.
-- Track verification so the Admin only sees real, verified people.
alter table public.profiles add column email_verified boolean not null default false;

update public.profiles p set email_verified = true
from auth.users u where u.id = p.id and u.email_confirmed_at is not null;

create or replace function public.sync_email_verified()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email_verified = (new.email_confirmed_at is not null) where id = new.id;
  return new;
end;
$$;

-- Named to run after the trigger that creates the profile.
create trigger zz_sync_email_verified
  after insert or update of email_confirmed_at on auth.users
  for each row execute function public.sync_email_verified();

revoke execute on function public.sync_email_verified() from public, anon, authenticated;
