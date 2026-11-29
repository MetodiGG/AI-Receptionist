-- Protect registered business contacts (including pending profiles) without
-- rewriting or de-duplicating any legacy business. No booking or Auth changes.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';

-- Index expressions execute with their table writer's function permissions.
-- Keep the normalizers off the exposed public API and out of direct SQL
-- resolution for writers while letting the saved OIDs execute in indexes.
create schema gorez_signup_private;
revoke all on schema gorez_signup_private from public, anon, authenticated, service_role;

create function gorez_signup_private.business_signup_phone_key(v text) returns text
language sql immutable strict set search_path='' as $$
  with cleaned as (
    select regexp_replace(v, '[()[:space:].-]', '', 'g') as phone
  ), normalized as (
    select case when phone ~ '^00[1-9][0-9]{6,14}$' then '+' || substr(phone, 3)
                else phone end as phone
      from cleaned
  )
  select case
    when phone ~ '^\+?3590?[1-9][0-9]{6,8}$' then '+359' || regexp_replace(phone, '^\+?3590?', '')
    when phone ~ '^0?[1-9][0-9]{6,8}$' then '+359' || ltrim(phone, '0')
    when phone ~ '^\+?[0-9]{7,15}$' then '+' || ltrim(phone, '+')
  end from normalized
$$;

create function gorez_signup_private.business_signup_email_key(v text) returns text
language sql immutable strict set search_path='' as $$
  select nullif(lower(regexp_replace(v, '^[[:space:]]+|[[:space:]]+$', '', 'g')), '')
$$;

revoke all on function gorez_signup_private.business_signup_phone_key(text), gorez_signup_private.business_signup_email_key(text)
  from public, anon, authenticated, service_role;
grant execute on function gorez_signup_private.business_signup_phone_key(text), gorez_signup_private.business_signup_email_key(text)
  to authenticated, service_role;

-- Non-unique on purpose: legacy duplicate contacts remain untouched, while
-- registration and changed contact keys use indexed equality lookups.
create index business_signup_phone_key_idx on public.businesses (gorez_signup_private.business_signup_phone_key(phone));
create index business_signup_email_key_idx on public.businesses (gorez_signup_private.business_signup_email_key(contact_email));

create function gorez_signup_private.guard_business_signup_contacts() returns trigger
language plpgsql volatile security definer set search_path='' as $$
declare
  new_phone text := gorez_signup_private.business_signup_phone_key(new.phone);
  new_email text := gorez_signup_private.business_signup_email_key(new.contact_email);
  lock_id bigint;
begin
  if tg_op = 'UPDATE' then
    if new_phone is not distinct from gorez_signup_private.business_signup_phone_key(old.phone) then new_phone := null; end if;
    if new_email is not distinct from gorez_signup_private.business_signup_email_key(old.contact_email) then new_email := null; end if;
  end if;
  if new_phone is null and new_email is null then return new; end if;

  -- PostgREST uses READ COMMITTED. Its per-query snapshots let this VOLATILE
  -- trigger see a competing writer's committed row after waiting for its key.
  -- Refuse contact writes in snapshot-isolated transactions rather than
  -- permit a stale-snapshot bypass of the prospective uniqueness rule.
  if current_setting('transaction_isolation') not in ('read committed', 'read uncommitted') then
    raise exception 'BUSINESS_CONTACT_REQUIRES_READ_COMMITTED' using errcode='25001';
  end if;
  for lock_id in
    select distinct hashtextextended(keys.key, 0) from
      (values ('gorez/business/phone:' || new_phone), ('gorez/business/email:' || new_email)) as keys(key)
    where keys.key is not null order by 1
  loop
    perform pg_advisory_xact_lock(lock_id);
  end loop;
  if (new_phone is not null and exists (
        select 1 from public.businesses b
        where gorez_signup_private.business_signup_phone_key(b.phone) = new_phone and b.id is distinct from new.id
      )) or (new_email is not null and exists (
        select 1 from public.businesses b
        where gorez_signup_private.business_signup_email_key(b.contact_email) = new_email and b.id is distinct from new.id
      )) then
    -- Do not expose which contact collided, its value, the other profile or
    -- its owner/status, either through the RPC or the older direct insert.
    raise exception 'BUSINESS_CONTACT_IN_USE' using errcode='BZ409';
  end if;
  return new;
end
$$;
revoke all on function gorez_signup_private.guard_business_signup_contacts() from public, anon, authenticated, service_role;

create trigger guard_business_signup_contacts
  before insert or update of phone, contact_email on public.businesses
  for each row execute function gorez_signup_private.guard_business_signup_contacts();
commit;
