import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { createBusinessApplicationHandler } from '../lib/business-application.mjs'
import { emptyOpeningHours } from '../lib/booking-mode.mjs'
import { buildStagingBootstrap, STAGING_PROJECT_REF } from '../scripts/prepare-staging.mjs'

const owner = '20000000-0000-4000-8000-000000000001'
const partner = '20000000-0000-4000-8000-000000000002'
const migrations = new URL('../supabase/migrations/', import.meta.url)
const phone = '+359 88 899 0011'
const contact = 'office@example.test'
const conflict = { code: 'BZ409', message: 'BUSINESS_CONTACT_IN_USE' }
const migrationName = '20261129130000_unique_business_signup_contacts.sql'
let db, unchanged, legacy

const rows = async (sql, args = []) => (await db.query(sql, args)).rows
const insert = (slug, number, email, status = 'pending', ownerId = partner) =>
  db.query('insert into businesses(owner_id, name, slug, phone, contact_email, platform_status) values($1,$2,$2,$3,$4,$5) returning id',
    [ownerId, slug, number, email, status])
const apply = async name => db.exec(await readFile(new URL(name, migrations), 'utf8'))
const snapshot = async () => ({
  businesses: await rows('select * from businesses order by slug'),
  auth: await rows('select * from auth.users order by id'),
  leads: await rows('select * from partner_leads order by id'),
  services: await rows('select * from services order by id'),
  appointments: await rows('select * from appointments order by id'),
  notifications: await rows('select * from notification_outbox order by id'),
})
const input = (slug, number, email, mode = 'phone') => ({
  business: {
    name: 'Offline contact QA', slug, phone: number, contact_email: email, address: 'Local 1', timezone: 'Europe/Sofia',
    industry: 'beauty', city_ekatte: '68134', city: 'София', neighborhood: 'Център', default_duration_min: 30,
    booking_slot_minutes: 15, booking_mode: mode, opening_hours: emptyOpeningHours(),
    ...(mode === 'external' ? { external_booking_url: 'https://booking.example.com/slots', external_booking_consent: true } : {}),
  },
  email: 'owner@example.test', locale: 'bg',
  services: [{ name: 'Local QA service', price: 25, duration_min: 30 }],
  staff: mode === 'gorez' ? [{ name: 'Offline specialist' }] : [],
  hours: mode === 'gorez' ? [{ weekday: 1, open_time: '09:00', close_time: '18:00', break_start: null, break_end: null }] : [],
})
const submit = async (...args) => rows('select submit_business_application($1, true, $2::jsonb) id', [owner, JSON.stringify(input(...args))])

test.before(async () => {
  db = new PGlite({ extensions: { btree_gist } })
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, deleted_at timestamptz);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated,service_role; grant execute on function auth.uid() to authenticated,service_role;
    create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
  `)
  await db.exec((await buildStagingBootstrap(STAGING_PROJECT_REF)).sql)
  for (const name of ['20261030100000_business_content_and_media.sql', '20261104170000_external_booking_modes.sql',
    '20261104171000_external_business_applications.sql', '20261111190000_service_price_details.sql', '20261112100000_phone_booking_mode.sql']) await apply(name)
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'owner@example.test',now()),($2,'partner@example.test',now())", [owner, partner])
  legacy = (await insert('old-archived', '0888 990 011', '  OFFICE@EXAMPLE.TEST ', 'archived')).rows[0].id
  await insert('old-pending', phone, contact)
  await db.query("insert into services(business_id,name,price,duration_min) values($1,'Unchanged legacy service',25,30)", [legacy])
  unchanged = await snapshot()
  await apply(migrationName)
})
test.after(async () => db?.close())

test('install keeps legacy duplicate contacts and all existing rows unchanged', async () => {
  assert.deepEqual(await snapshot(), unchanged)
  const indexes = await rows("select indisunique from pg_index where indexrelid in ('business_signup_phone_key_idx'::regclass,'business_signup_email_key_idx'::regclass)")
  assert.deepEqual(indexes, [{ indisunique: false }, { indisunique: false }])
})

test('canonical phone spellings and email case match old pending/archived profiles without leaking details', async () => {
  for (const number of ['0888 990 011', '888990011', '+359-888-990-011', '+359 (0) 888-990-011', '00359 888990011', '359 888990011']) {
    await assert.rejects(insert('duplicate-phone', number, 'unique-phone@example.test'), { ...conflict, detail: undefined })
  }
  for (const email of ['Office@Example.TEST', '  office@example.test  ', '\toffice@example.test\t']) {
    await assert.rejects(insert('duplicate-email', '+359888990022', email), { ...conflict, detail: undefined })
  }
  await insert('separate-contacts', '+359888990022', 'office+branch@example.test')
  await insert('international', '0044 20 7946 0123', 'international@example.test')
  await assert.rejects(insert('duplicate-international', '+44 (20) 7946-0123', 'other@example.test'), conflict)
})

test('all existing application RPC modes reject either reused contact and keep linked data atomic', async () => {
  for (const mode of ['gorez', 'phone', 'external']) {
    const before = await snapshot()
    await db.exec('set role service_role')
    try {
      await assert.rejects(submit(`signup-phone-${mode}`, phone, `new-${mode}@example.test`, mode), conflict)
      await assert.rejects(submit(`signup-email-${mode}`, '+359 88 899 0077', contact, mode), conflict)
    } finally { await db.exec('reset role') }
    assert.deepEqual(await snapshot(), before)
  }
  await db.exec('set role service_role')
  try {
    await submit('new-pending', '+359 88 899 0077', 'safe-new@example.test')
    await submit('new-external', '00359 88 899 0066', 'safe-external@example.test', 'external')
    await submit('new-native', '0888 990 055', 'safe-native@example.test', 'gorez')
    await assert.rejects(submit('another-pending', '0888 990 077', 'other-new@example.test'), conflict)
  } finally { await db.exec('reset role') }
  assert.deepEqual(await rows("select platform_status, booking_mode from businesses where slug='new-pending'"), [{ platform_status: 'pending', booking_mode: 'phone' }])
  assert.deepEqual(await rows("select slug,booking_mode from businesses where slug in ('new-external','new-native') order by slug"),
    [{ slug: 'new-external', booking_mode: 'external' }, { slug: 'new-native', booking_mode: 'gorez' }])
  assert.equal((await rows("select count(*)::int n from partner_leads l join businesses b on b.id=l.business_id where b.slug='new-pending'"))[0].n, 1)
})

test('unchanged legacy contacts and unrelated writes still work; changed contacts get the same guard', async () => {
  await db.query("update businesses set name='Updated historical name', phone=$1, contact_email=$2 where id=$3", [phone, contact, legacy])
  await assert.rejects(db.query("update businesses set phone=$1 where slug='separate-contacts'", [phone]), conflict)
  await assert.rejects(db.query("update businesses set contact_email=$1 where slug='separate-contacts'", [contact]), conflict)
  await db.query("update businesses set contact_email='free-contact@example.test' where slug='separate-contacts'")
  await db.query("update businesses set phone=null, contact_email=null where slug='separate-contacts'")
  await insert('missing-optional-contact', null, null)
  assert.deepEqual(await rows('select name, phone, contact_email from businesses where id=$1', [legacy]),
    [{ name: 'Updated historical name', phone, contact_email: contact }])
})

test('direct browser inserts cannot bypass the constraint or query private helpers; a batch conflict rolls back', async () => {
  for (const signature of ['business_signup_phone_key(text)', 'business_signup_email_key(text)', 'guard_business_signup_contacts()']) {
    assert.equal((await rows('select to_regprocedure($1) result', ['public.' + signature]))[0].result, null)
  }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner])
  for (const role of ['anon', 'authenticated', 'service_role']) {
    await db.exec(`set role ${role}`)
    try {
      await assert.rejects(db.query("select gorez_signup_private.business_signup_phone_key('0888990011')"), /permission denied for schema/)
      await assert.rejects(db.query("select gorez_signup_private.business_signup_email_key('office@example.test')"), /permission denied for schema/)
      await assert.rejects(db.query('select gorez_signup_private.guard_business_signup_contacts()'), /permission denied for schema/)
      if (role === 'authenticated') {
        assert.equal((await rows('select id from businesses where id=$1', [legacy])).length, 0, 'tenant RLS is unchanged')
      }
      if (role !== 'anon') await assert.rejects(insert('direct-duplicate', phone, 'never-written@example.test', 'pending', owner), conflict)
    } finally { await db.exec('reset role') }
  }
  await assert.rejects(db.query(`insert into businesses(owner_id,name,slug,phone) values
    ($1,'Batch One','batch-one','0888990091'),($1,'Batch Two','batch-two','+359888990091')`, [owner]), conflict)
  assert.equal((await rows("select id from businesses where slug in ('batch-one','batch-two')")).length, 0)
  await db.exec('begin isolation level repeatable read')
  try {
    await assert.rejects(insert('stale-snapshot', '0888990092', 'new-key@example.test'), { code: '25001', message: 'BUSINESS_CONTACT_REQUIRES_READ_COMMITTED' })
  } finally { await db.exec('rollback') }
})

test('direct business writers can insert and update unique contacts without gaining direct access to private functions', async () => {
  // Use only the guard's table/privilege boundary here. The full schema tests
  // above separately exercise the real signup RPC and production constraints.
  const fixture = new PGlite()
  try {
    await fixture.exec(`
      create role anon; create role authenticated; create role service_role;
      create table public.businesses(id integer primary key, name text, phone text, contact_email text);
      grant select, insert, update on public.businesses to authenticated, service_role;
      insert into public.businesses values(1,'Existing','0888990011','office@example.test');
    `)
    await fixture.exec(await readFile(new URL(migrationName, migrations), 'utf8'))
    const permissions = (await fixture.query(`select role,
      has_schema_privilege(role,'gorez_signup_private','USAGE') as schema_usage,
      has_function_privilege(role,'gorez_signup_private.business_signup_phone_key(text)','EXECUTE') as phone_execute,
      has_function_privilege(role,'gorez_signup_private.business_signup_email_key(text)','EXECUTE') as email_execute,
      has_function_privilege(role,'gorez_signup_private.guard_business_signup_contacts()','EXECUTE') as guard_execute
      from (values ('anon'), ('authenticated'), ('service_role')) roles(role)`)).rows
    assert.deepEqual(permissions, [
      { role: 'anon', schema_usage: false, phone_execute: false, email_execute: false, guard_execute: false },
      { role: 'authenticated', schema_usage: false, phone_execute: true, email_execute: true, guard_execute: false },
      { role: 'service_role', schema_usage: false, phone_execute: true, email_execute: true, guard_execute: false },
    ])
    for (const [index, role] of ['authenticated', 'service_role'].entries()) {
      const id = index + 2
      const validPhone = `+35988899010${id}`
      await fixture.exec(`set role ${role}`)
      try {
        await assert.rejects(fixture.query('select gorez_signup_private.business_signup_phone_key($1)', [validPhone]), /permission denied for schema/)
        await fixture.query('insert into public.businesses values($1,$2,$3,$4)', [id, 'Valid', validPhone, `${role}@example.test`])
        await fixture.query('update public.businesses set name=$2, phone=$3, contact_email=$4 where id=$1',
          [id, 'Changed', `+35988899020${id}`, `changed-${role}@example.test`])
        await fixture.query("update public.businesses set name='Unrelated' where id=$1", [id])
        await assert.rejects(fixture.query('update public.businesses set phone=$2 where id=$1', [id, phone]), conflict)
        await assert.rejects(fixture.query('update public.businesses set contact_email=$2 where id=$1', [id, contact]), conflict)
        assert.deepEqual((await fixture.query('select name,phone,contact_email from public.businesses where id=$1', [id])).rows,
          [{ name: 'Unrelated', phone: `+35988899020${id}`, contact_email: `changed-${role}@example.test` }])
      } finally { await fixture.exec('reset role') }
    }
  } finally { await fixture.close() }
})

function applicationForHandler() {
  const value = input('offline-qa-signup', phone, contact)
  const { city: _city, ...business } = value.business
  return { business, services: value.services, staff: [], schedule: [], account: { email: 'owner@example.test', password: 'offline-test-password' }, locale: 'bg', consent: true, company: '' }
}

test('signup HTTP reports only a generic 409, preserves other errors and cleans up only newly created identities', async () => {
  const calls = []
  for (const [error, code, currentUser] of [
    [{ ...conflict, details: 'never return another business contact' }, 'BUSINESS_CONTACT_IN_USE', null],
    [conflict, 'BUSINESS_CONTACT_IN_USE', { id: owner, email_confirmed_at: true, email: 'owner@example.test' }],
    [{ code: '23505' }, 'ADDRESS_IN_USE', null],
    [{ code: '25001' }, 'APPLICATION_UNAVAILABLE', null],
  ]) {
    calls.length = 0
    const handle = createBusinessApplicationHandler({
      readSubmission: async () => ({ value: applicationForHandler(), files: [{ staffIndex: null }] }),
      prepareImages: async () => [{ staffIndex: null, image: true }],
      allowAttempt: async () => true, authenticate: async () => currentUser, reserved: () => false,
      createAccount: async () => { calls.push('create'); return { id: 'just-created' } },
      deleteAccount: async id => calls.push(['delete', id]),
      save: async () => { calls.push('save'); throw error },
      notify: async () => assert.fail('Rejected registration must not notify'),
    })
    const response = await handle(new Request('https://gorez.test/api/public/business-applications', { method: 'POST', headers: { 'Content-Type': 'multipart/form-data' } }))
    assert.equal(response.status, code === 'APPLICATION_UNAVAILABLE' ? 503 : 409)
    assert.match(response.headers.get('cache-control'), /no-store/)
    assert.deepEqual(await response.json(), { error: { code } })
    assert.deepEqual(calls, currentUser ? ['save'] : ['create', 'save', ['delete', 'just-created']])
  }
})
