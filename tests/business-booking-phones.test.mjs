import test from 'node:test'
import assert from 'node:assert/strict'
import { applicationRecord, businessApplicationSchema, createBusinessApplicationHandler } from '../lib/business-application.mjs'
import { preserveStoredBookingPhones, storedBookingPhones } from '../lib/business-booking-phones.mjs'
import { profileWriteDetailsSchema, publicProfileDetails } from '../lib/business-profile.mjs'
import { businessLocationUpdatePayload } from '../lib/business-content.mjs'
import { createProfileUpdateHandler } from '../lib/profile-management.mjs'
import { emptyOpeningHours } from '../lib/booking-mode.mjs'

const phones = ['+359888121212', '+359879131313', '+359888141414']
const contact = '+359881234567'
const profile = { description: { bg: 'Описание за тест', en: 'Test description' }, payments: ['card'], brands: ['Test'], latitude: null, longitude: null }
const businessId = '10000000-0000-4000-8000-000000000003'
const user = { id: '20000000-0000-4000-8000-000000000004', email_confirmed_at: '2026-11-01', email: 'bookings@example.com' }
const makeApplication = (booking_mode = 'phone', patch = {}) => ({
  business: {
    name: 'Offline booking numbers', slug: 'offline-booking-numbers', phone: contact, contact_email: user.email,
    address: 'Offline test address 1', timezone: 'Europe/Sofia', industry: 'beauty', city_ekatte: '68134',
    neighborhood: 'Център', booking_mode, opening_hours: emptyOpeningHours(), public_profile: profile,
    ...(booking_mode === 'external' ? { external_booking_url: 'https://booking.example.com/appointments', external_booking_consent: true } : {}),
    ...patch,
  },
  services: [{ name: 'Offline service', price: 25, duration_min: 30 }],
  staff: booking_mode === 'gorez' ? [{ name: 'Offline specialist' }] : [],
  schedule: booking_mode === 'gorez' ? Array.from({ length: 7 }, (_, i) => ({ weekday: i + 1, enabled: i < 5,
    open: '09:00', close: '17:00', breakEnabled: false, breakStart: '12:00', breakEnd: '13:00' })) : [],
  account: { email: user.email, password: 'offline-test-only' }, consent: true, company: '', locale: 'bg',
})

test('signup isolates the contact phone and stores one, two or three normalized booking phones without changing their order', () => {
  const formats = ['0888 12 12 12', '00359 (879) 13-13-13', '+359 888 14 14 14']
  for (const count of [1, 2, 3]) {
    const raw = makeApplication('phone', { booking_phones: formats.slice(0, count) })
    const parsed = businessApplicationSchema.parse(raw)
    assert.deepEqual(parsed.business.booking_phones, phones.slice(0, count))
    const record = applicationRecord(parsed)
    assert.equal(record.business.phone, contact)
    assert.deepEqual(record.business.public_profile, { ...profile, booking_phones: phones.slice(0, count) })
    assert.equal(Object.hasOwn(record.business, 'booking_phones'), false)
    assert.deepEqual(raw.business.public_profile, profile)
  }
  const older = applicationRecord(businessApplicationSchema.parse(makeApplication()))
  assert.equal(older.business.phone, contact)
  assert.equal(Object.hasOwn(older.business.public_profile, 'booking_phones'), false)
})

test('signup refuses duplicate, unsafe and excessive numbers and refuses the booking-only field in other modes or through generic profile', () => {
  for (const booking_phones of [[], [...phones, '+359888151515'], [phones[0], '0888 12 12 12'],
    [''], ['12345'], ['+448888312121'], ['tel:+359888121212'], ['+359888121212;12'], [12345678], [null], {}]) {
    assert.equal(businessApplicationSchema.safeParse(makeApplication('phone', { booking_phones })).success, false)
  }
  for (const mode of ['gorez', 'external']) {
    assert.equal(businessApplicationSchema.safeParse(makeApplication(mode)).success, true, mode)
    assert.equal(businessApplicationSchema.safeParse(makeApplication(mode, { booking_phones: phones })).success, false, mode)
  }
  assert.equal(businessApplicationSchema.safeParse(makeApplication('phone', { public_profile: { ...profile, booking_phones: phones } })).success, false)
  assert.equal(profileWriteDetailsSchema.safeParse({ ...profile, booking_phones: phones }).success, false)
})

test('actual application handler passes validated booking numbers to persistence and rejects invalid ones before doing any work', async () => {
  const writes = [], checks = []
  const accept = async booking_phones => {
    const handle = createBusinessApplicationHandler({
      readSubmission: async () => ({ value: makeApplication('phone', { booking_phones }), files: [{ staffIndex: null }] }),
      prepareImages: async () => [{ staffIndex: null, image: { data: Buffer.from('offline') } }],
      authenticate: async () => user, reserved: () => false, allowAttempt: async () => (checks.push(true), true),
      createAccount: () => assert.fail('signed-in applicant does not create a second account'),
      save: async value => (writes.push(value), { photosSaved: 1 }), notify: async () => {},
    })
    return handle(new Request('https://gorez.example/api/public/business-applications', { method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=offline-qa' }, body: 'offline-qa' }))
  }
  assert.equal((await accept(['0888 12 12 12', '+359888121212'])).status, 422)
  assert.deepEqual(checks, []); assert.deepEqual(writes, [])
  assert.equal((await accept(phones)).status, 201)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].record.business.phone, contact)
  assert.deepEqual(writes[0].record.business.public_profile.booking_phones, phones)
})

test('legacy owner/admin content updates preserve assigned numbers and existing public profile details', async () => {
  const previous = { ...profile, booking_phones: phones }
  assert.deepEqual(publicProfileDetails({ public_profile: previous }), profile)
  assert.deepEqual(storedBookingPhones(previous.booking_phones), phones)
  assert.deepEqual(storedBookingPhones([phones[0], 'javascript:alert(1)']), [])
  assert.deepEqual(preserveStoredBookingPhones(profile, { booking_phones: null }), { ...profile, booking_phones: [] })
  const unchanged = { address: 'Offline address', city_ekatte: '68134', neighborhood: 'Център' }
  const patch = businessLocationUpdatePayload({ ...unchanged, public_profile: previous }, { ...unchanged, public_profile: profile })
  assert.deepEqual(patch.public_profile, previous)
  const writes = []
  const save = createProfileUpdateHandler({ authenticate: async () => user, allowAttempt: async () => true,
    ownsBusiness: async () => ({ public_profile: previous }), update: async (...params) => writes.push(params) })
  const request = public_profile => new Request('https://gorez.example/api/owner/public-profile', {
    method: 'PATCH', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ businessId, revision: 4, profile: public_profile, reviewRequestsEnabled: false }),
  })
  assert.equal((await save(request({ ...profile, booking_phones: ['+359881111111'] }))).status, 422)
  assert.deepEqual(writes, [])
  assert.equal((await save(request(profile))).status, 200)
  assert.deepEqual(writes[0], [businessId, user.id, { public_profile: previous, review_requests_enabled: false }, 4])
})
