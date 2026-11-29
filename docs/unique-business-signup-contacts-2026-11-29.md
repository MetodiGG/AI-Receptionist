# Business registration contact guard

Registration rejects a phone number **or** business contact email already used
by another stored business. Bulgarian national and international phone
spellings (including `0`, `+359`, `00359` and formatting) and email letter
case do not bypass the rule. Email aliases are not merged. This is separate
from login identity; a signed-in owner can still register a new business using
distinct business contacts. Existing, pending and archived business records
participate so a later restore does not reveal a duplicate. Directory-only
listings and standalone expressions of interest are not registrations and do
not prevent an owner from registering their business.

The database guard applies during the existing registration transaction and
also to direct business inserts and contact-key changes; a legacy duplicate
can remain unchanged, be reformatted or be corrected to an unused value.
No data is backfilled, changed or deduplicated. The migration adds two
non-unique indexes, private normalizers and a trigger. It has no booking,
schedule, calendar, authentication or notification changes. The trigger
locks the changed normalized keys in a consistent order and checks after
locking with a fresh snapshot under PostgREST's READ COMMITTED isolation.
Higher isolation contact writes fail safely rather than accepting a stale
snapshot. The rate-limited signup endpoint returns a generic conflict with
no account lookup, matching field, contact value or other business details.

## Release

1. Run `node --test tests/business-signup-contact-guard.test.mjs` locally;
   this runs the real application migrations and the guard in PGlite. Before
   production, rehearse the exact pending migration against a separately
   approved staging database and use test-only owners/records. Confirm a
   duplicate phone with a new email and a duplicate email with a new phone
   return the same error, and a fresh registration succeeds. Do not submit test
   registrations, send notifications or touch booking data in production.
2. After approval, release the client/API handling of `BUSINESS_CONTACT_IN_USE`
   and apply only
   `supabase/migrations/20261129130000_unique_business_signup_contacts.sql`
   through the established Supabase migration workflow. The new app is
   compatible before the migration, but enforcement begins only once the
   migration is applied. Prefer this order so an older app does not render a
   generic failure for the new database error. Verify both matching indexes
   and the enabled business trigger by schema introspection rather than live
   data writes.
3. If the migration needs reverting, use an explicitly approved forward
   rollback migration: in one transaction drop trigger
   `guard_business_signup_contacts` on `public.businesses`; drop indexes
   `public.business_signup_phone_key_idx` and
   `public.business_signup_email_key_idx`; then drop functions
   `public.guard_business_signup_contacts()`,
   `public.business_signup_phone_key(text)`, and
   `public.business_signup_email_key(text)`. Do not edit historical
   migration files, delete existing contacts or cascade through other objects.
