import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as bookingMode from '../lib/booking-mode.mjs'
import { publicProfileDetails } from '../lib/business-profile.mjs'
import { visiblePublicServices } from '../lib/public-service-eligibility.mjs'
import { publicNativeBusinessLocation } from '../lib/native-location-evidence.mjs'
import { normalizeInternalBusinesses } from '../lib/discovery/internal-search.mjs'
import { PUBLIC_SEARCH_INDEX_FIELDS } from '../lib/discovery/public-search-inventory.mjs'
import { createPublicBusinessDetailsHandler } from '../lib/discovery/public-details.mjs'
import { loadAlternateBookingPhones } from './helpers/alternate-booking-phones.mjs'

const { bookingAction, bookingPhoneNumbers, publicPhoneBookingContact } = bookingMode
const id = '10000000-0000-4000-8000-000000000025'
const contact = '+359888111990'
const phones = ['+359888001001', '+359888001002', '+359888001003']
const record = (patch = {}) => ({ id, slug: 'fixture-multiple-phones', source: 'gorez', name: 'Offline QA partner',
  booking_mode: 'phone', phone: contact, contact_email: 'owner@fixture.invalid', active: true, platform_status: 'enabled',
  city_ekatte: '68134', city: 'София', industry: 'beauty', address: 'Fixture 1', services: [{ id: 's1', name: 'Маникюр', active: true, category: 'nails' }],
  public_profile: { description: { bg: 'Контакт за клиенти', en: 'Customer contact' }, booking_phones: phones }, ...patch })

test('dedicated numbers drive phone bookings; legacy and other booking modes keep their destinations', () => {
  assert.deepEqual(bookingPhoneNumbers(record()), phones)
  assert.deepEqual(publicPhoneBookingContact(record()), { phone: phones[0] })
  assert.deepEqual(publicPhoneBookingContact(record(), { details: true }), { phone: phones[0], booking_phones: phones })
  assert.equal(bookingAction(record(), 'bg').href, `tel:${phones[0]}`)
  assert.equal(bookingAction(record({ public_profile: {}, phone: '0888 234 567' }), 'en').href, 'tel:0888234567')
  for (const [mode, href] of [['external', '/out/business/fixture-multiple-phones?lang=en'], ['gorez', '/book/fixture-multiple-phones?lang=en']]) {
    assert.equal(bookingAction(record({ booking_mode: mode }), 'en').href, href)
    assert.deepEqual(bookingPhoneNumbers(record({ booking_mode: mode })), [])
    assert.deepEqual(publicPhoneBookingContact(record({ booking_mode: mode }), { details: true }), {})
  }
})

test('a damaged dedicated list cannot fall back to the separate contact number', () => {
  for (const booking_phones of [null, [], [phones[0], phones[0]], [phones[0], 'https://example.invalid/'], [...phones, contact], '0888001001']) {
    const business = record({ public_profile: { booking_phones } })
    assert.deepEqual(bookingPhoneNumbers(business), [])
    assert.equal(bookingAction(business).href, null)
    assert.deepEqual(publicPhoneBookingContact(business, { details: true }), { phone: null })
  }
  assert.equal(bookingAction(record({ public_profile: {}, booking_phones: [] })).href, null)
})

test('discovery cards disclose only the primary while fresh public details give the alternate numbers', async () => {
  assert.match(PUBLIC_SEARCH_INDEX_FIELDS, /booking_phones:public_profile->booking_phones/)
  const [full] = normalizeInternalBusinesses([record()], { browse: true, searchV2: true, requirements: [] })
  const [thin] = normalizeInternalBusinesses([record({ public_profile: {}, booking_phones: phones })], { browse: true, searchV2: true, requirements: [] })
  for (const row of [full, thin]) {
    assert.equal(row.phone, phones[0])
    assert.equal(row.booking_phones, undefined)
    assert.doesNotMatch(JSON.stringify(row), new RegExp(contact.slice(1)))
  }
  const check = async (raw) => {
    const respond = createPublicBusinessDetailsHandler({ config: { enabled: true }, allowAttempt: async () => true, readPartner: async () => raw })
    const response = await respond(new Request(`https://gorez.test/api/public/discovery/business/${id}?photos=1`), id)
    return { status: response.status, ...(await response.json()) }
  }
  const { status, business } = await check(record())
  assert.equal(status, 200)
  assert.equal(business.phone, phones[0])
  assert.deepEqual(business.booking_phones, phones)
  assert.equal(business.details.phone, phones[0])
  assert.doesNotMatch(JSON.stringify(business), new RegExp(contact.slice(1)))
  const corrupt = (await check(record({ public_profile: { booking_phones: [] } }))).business
  assert.equal(corrupt.phone, null)
  assert.equal(corrupt.details.phone, null)
  assert.equal((await check(record({ platform_status: 'pending' }))).status, 404)
})

test('direct business booking DTO exposes only customer phones and retains unrelated public profile data', async () => {
  const source = await readFile(new URL('../lib/public-booking.js', import.meta.url), 'utf8')
  const fn = source.match(/export function toPublicBusiness\(business\) \{[\s\S]*?\n\}/u)?.[0]
  assert.ok(fn)
  const toPublicBusiness = new Function('visiblePublicServices', 'publicPhoneBookingContact', 'publicProfileDetails', 'getBusinessPhotos', 'notificationAvailability', 'publicNativeBusinessLocation', 'process', `return (${fn.replace(/^export /u, '')})`)(visiblePublicServices, publicPhoneBookingContact, publicProfileDetails, () => [], () => ({}), publicNativeBusinessLocation, { env: {} })
  const view = toPublicBusiness(record())
  assert.equal(view.phone, phones[0])
  assert.deepEqual(view.booking_phones, phones)
  assert.deepEqual(view.public_profile.description, { bg: 'Контакт за клиенти', en: 'Customer contact' })
  assert.equal(view.public_profile.booking_phones, undefined)
  assert.equal(view.contact_email, undefined)
  assert.equal(toPublicBusiness(record({ booking_mode: 'external' })).booking_phones, undefined)
})

test('rendered additional numbers are real tel links in BG and EN, never in preview or for other booking modes', async () => {
  const { AlternateBookingPhones } = await loadAlternateBookingPhones()
  const render = props => renderToStaticMarkup(React.createElement(AlternateBookingPhones, props))
  for (const [locale, label] of [['bg', 'Други телефони за резервации'], ['en', 'Other booking numbers']]) {
    const html = render({ business: record(), locale })
    assert.ok(html.includes(label))
    assert.deepEqual([...html.matchAll(/href="tel:([^"]+)"/gu)].map(([, value]) => value), phones.slice(1))
    assert.doesNotMatch(html, /<form|<button|method=/u)
  }
  assert.equal(render({ business: record({ public_profile: { booking_phones: [phones[0]] } }) }), '')
  assert.equal(render({ business: record({ booking_mode: 'external' }) }), '')
  assert.equal(render({ business: record(), preview: true }), '')
})
