import assert from 'node:assert/strict'
import test from 'node:test'
import { approvedCatalogueRecord } from '../lib/discovery/catalogue-policy.mjs'
import { PUBLIC_CATALOGUE } from '../lib/discovery/public-catalogue.mjs'
import { createSignupServiceSuggestionsHandler, signupServiceSuggestions, signupServiceTitle } from '../lib/signup-service-catalogue.mjs'

const now = () => Date.parse('2026-11-29T12:00:00Z')
const partnerId = '11111111-1111-4111-8111-111111111111'
const partner = (services, patch = {}) => ({ id: partnerId, slug: 'public-fixture-studio', city_ekatte: '68134', city: 'София', active: true, platform_status: 'enabled',
  services: services.map((value, index) => typeof value === 'string' ? { id: `svc-${index}`, name: value, category: 'nails', active: true, price: 12, duration_min: 45 } : value), ...patch })
const request = (body, headers = {}) => new Request('https://gorez.example/api/public/signup-service-suggestions',
  { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })

test('signup finds real currently eligible catalogue names after two letters, across service categories', () => {
  assert.deepEqual(signupServiceSuggestions({ catalogue: PUBLIC_CATALOGUE, query: 'г', now: now() }), [])
  const nails = signupServiceSuggestions({ catalogue: PUBLIC_CATALOGUE, query: 'ге', now: now() })
  assert.ok(nails.some(name => /гел/iu.test(name)))
  assert.ok(nails.length <= 12)
  const other = signupServiceSuggestions({ catalogue: PUBLIC_CATALOGUE, query: 'подстригване', now: now() })
  assert.ok(other.some(name => /подстригване/iu.test(name)))
  const en = signupServiceSuggestions({ catalogue: PUBLIC_CATALOGUE, query: 'manicure', locale: 'en', now: now() })
  assert.ok(en.some(name => /manicure/iu.test(name)))
  assert.ok(en.every(name => !/[а-я]/iu.test(name)))
})

test('prefix and token matching keep precise titles, deduplicate them and remove embedded contacts and tariff amounts', () => {
  assert.equal(signupServiceTitle('Гел лак · 24,50 €'), 'Гел лак')
  assert.equal(signupServiceTitle('Гел лак – 24–37 лв.'), 'Гел лак')
  assert.equal(signupServiceTitle('Хидратираща терапия · студио@demo.example'), '')
  assert.equal(signupServiceTitle('Хидратираща терапия · +359 880 000 000'), '')
  assert.equal(signupServiceTitle('Гел лак | https://demo.example'), '')
  const partners = [partner(['Гел лак', 'гел лак · 24,50 €', 'Обикновен лак', 'Терапия с гел', 'Подсилване с гел'])]
  assert.deepEqual(signupServiceSuggestions({ partners, query: 'гел ла' }), ['Гел лак'])
  assert.deepEqual(signupServiceSuggestions({ partners, query: 'под ге' }), ['Подсилване с гел'])
  assert.equal(signupServiceSuggestions({ partners, query: 'гел лак' })[0], 'Гел лак')
})

test('expired catalogue entries do not leak from a daily cached index', () => {
  const row = PUBLIC_CATALOGUE.find(item => approvedCatalogueRecord(item, now())?.services.some(service => signupServiceTitle(service.name).length >= 2))
  assert.ok(row)
  const query = approvedCatalogueRecord(row, now()).services.map(service => signupServiceTitle(service.name)).find(Boolean)
  const catalogue = Object.freeze([row])
  assert.ok(signupServiceSuggestions({ catalogue, query, now: now() }).includes(query))
  const later = Date.parse(row.verification.validUntil) + 86400000
  assert.deepEqual(signupServiceSuggestions({ catalogue, query, now: later }), [])
})

test('only revalidated eligible partner titles are emitted from a bounded cached read', async () => {
  const stale = partner(['Уникална записана услуга'])
  const live = partner(['Уникална обявена услуга'], { id: '22222222-2222-4222-8222-222222222222', slug: 'second-public-fixture' })
  const hidden = { id: 'hidden-menu', name: 'Уникална неактивна услуга', active: false }
  const foreign = partner(['Уникална чужда услуга'], { id: '33333333-3333-4333-8333-333333333333', city_ekatte: '56784' })
  let verified
  const handler = createSignupServiceSuggestionsHandler({ catalogue: [], now, allowAttempt: async () => true,
    readPartners: async () => [stale, live, foreign], verifyPartners: async ids => { verified = ids; return [stale, { ...live, services: [...live.services, hidden] }, foreign].slice(1) } })
  const response = await handler(request({ query: 'ун', locale: 'bg' }))
  assert.equal(response.status, 200)
  assert.deepEqual(new Set(verified), new Set([stale.id, live.id]))
  assert.deepEqual(await response.json(), { suggestions: ['Уникална обявена услуга'] })
})

test('the signup suggestion index reuses only current native evidence and rechecks a later hit', async () => {
  const rows = [partner(['Уникална текуща услуга'])], query = { query: 'ун', locale: 'bg' }
  let current = true, calls = 0
  const handler = createSignupServiceSuggestionsHandler({ catalogue: [], now, allowAttempt: async () => true,
    readPartners: async () => ({ rows, current }), verifyPartners: async () => { calls++; return [] } })
  assert.deepEqual(await (await handler(request(query))).json(), { suggestions: ['Уникална текуща услуга'] })
  assert.equal(calls, 0)
  current = false
  assert.deepEqual(await (await handler(request(query))).json(), { suggestions: [] })
  assert.equal(calls, 1)
})

test('HTTP validation, same-site and rate limits run before any partner lookup; static fallback remains independent', async () => {
  let attempted = 0
  const fallback = createSignupServiceSuggestionsHandler({ catalogue: PUBLIC_CATALOGUE, now,
    allowAttempt: async () => { attempted++; throw Error('unavailable') }, readPartners: () => assert.fail('must not access partners'), verifyPartners: () => assert.fail('must not access partners') })
  for (const body of [{ query: 'м', locale: 'bg' }, { query: 'ма', locale: 'bg', phone: 'test' }, { query: 'ма', locale: 'xx' }]) {
    assert.equal((await fallback(request(body))).status, 422)
  }
  assert.equal((await fallback(request({ query: 'ма', locale: 'bg' }, { Origin: 'https://other.example', 'Sec-Fetch-Site': 'cross-site' }))).status, 403)
  assert.equal(attempted, 0)
  const response = await fallback(request({ query: 'ма', locale: 'bg' }))
  assert.equal(response.status, 200)
  assert.match(response.headers.get('Cache-Control'), /no-store/u)
  assert.ok((await response.json()).suggestions.length)
  const blocked = createSignupServiceSuggestionsHandler({ catalogue: [], now, allowAttempt: async () => false, readPartners: () => assert.fail('rate limit must be checked first') })
  assert.equal((await blocked(request({ query: 'ма', locale: 'bg' }))).status, 429)
})
