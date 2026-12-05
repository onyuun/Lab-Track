-- The NAS only records what was missing or damaged. The Admin sets the price and
-- sends it to the school's accounting office (simulated: we only record that it was sent).
alter table public.request_findings
  add column sent_at timestamptz,
  add column sent_by uuid references public.profiles (id);

-- Writes go through the function below only.
drop policy if exists "Lab staff mark charges settled" on public.request_findings;
revoke update on public.request_findings from authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function public.admin_send_to_accounting(p_finding uuid, p_amount numeric)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only the admin can send charges to accounting.';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter the price.';
  end if;
  update public.request_findings
  set charge = p_amount, sent_at = now(), sent_by = auth.uid()
  where id = p_finding and sent_at is null;
  if not found then
    raise exception 'This was already sent to accounting. Refresh the page.';
  end if;
end;
$$;

revoke execute on function public.admin_send_to_accounting(uuid, numeric) from public, anon;
grant execute on function public.admin_send_to_accounting(uuid, numeric) to authenticated;
