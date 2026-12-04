import assert from 'node:assert/strict'
import test from 'node:test'
import { assessPricingReview } from '../lib/discovery/catalogue-pricing-review.mjs'
import { PUBLIC_CATALOGUE } from '../lib/discovery/public-catalogue.mjs'
import { RAW_SOFIA_CATALOGUE } from '../lib/discovery/sofia-catalogue.mjs'
import { BOOKING_PRICE_REVIEWS } from '../lib/discovery/catalogue-data/pricing-booking-review-v1.mjs'
import { applyBookingAndRanges189Wave01 } from '../lib/discovery/catalogue-data/booking-and-ranges-189-wave-01-20261204.mjs'

const now = Date.parse('2026-12-04T20:00:00+02:00')
const publicRows = new Map(PUBLIC_CATALOGUE.map(row => [row.id, row]))
const rawRows = new Map(RAW_SOFIA_CATALOGUE.map(row => [row.id, row]))
const forms = new Map([
  ['sofia-escapeway-crystal-skull', 'https://escapeway.bg/rooms/crystal-skull/book'],
  ['sofia-balkan-barber-prespa', 'https://book.balkanbarber.com/reservations/start?site=1'],
  ['sofia-barberians', 'https://barberians.setmore.com/bg'],
  ['sofia-bulgarian-male-cherkovna', 'https://book.bulgarianmale.com/reservations/start?site=1'],
  ['sofia-house-of-pilates-van-gogh1', 'https://book.houseofpilates.bg/calendar/public'],
  ['sofia-reformer-vibe', 'https://reformer-vibe.com/booking'],
  ['sofia-a3-maria-luiza', 'https://barbershop-a3.bg/booking/'],
  ['sofia-kosara-style-knyaz-boris132', 'https://kosara.style/zapazi-chas'],
])

test('only the confirmed exact form is exposed; ambiguous branch, phone-only and court hire stay on phone', () => {
  for (const [id, url] of forms) {
    assert.deepEqual(publicRows.get(id)?.booking, { kind: 'form', url }, id)
  }
  for (const id of ['sofia-a3-skobelev', 'sofia-my-reformer-space-levski-g-vazov39',
    'sofia-premier-padel-private-georgi-belov5', 'sofia-autotest-gtp-metro-lyulin',
    'sofia-vr-sofia-west-mall-lyulin7', 'sofia-veronique-dance-20ti-april13']) {
    const row = publicRows.get(id)
    assert.deepEqual(row?.booking, { kind: 'phone', phone: row?.phone }, id)
  }
})

test('brand tariff tiers and group totals are accurate and duplicate staff lines are not shown', () => {
  const barber = publicRows.get('sofia-balkan-barber-prespa')
  assert.deepEqual(barber.services.filter(s => s.price.kind === 'range').map(s => [s.price.amount, s.price.maximum]), [
    [40, 55], [30, 45], [50, 65], [75, 85], [30, 45],
  ])
  assert.ok(barber.services.filter(s => s.price.kind === 'range').every(s => /масаж се заплаща отделно/u.test(s.description)))
  assert.equal(barber.services.length, 7)
  const [escape] = publicRows.get('sofia-escapeway-crystal-skull').services
  assert.deepEqual([escape.price.kind, escape.price.amount, escape.price.maximum, escape.price.unit], ['range', 68, 128, 'общо за групата'])
  const [dance] = publicRows.get('sofia-veronique-dance-20ti-april13').services
  assert.deepEqual([dance.price.kind, dance.price.amount], ['fixed', 13])
  const [wheel] = publicRows.get('sofia-smart-repair-samokovsko151').services
  assert.deepEqual([wheel.price.kind, wheel.price.amount, wheel.price.maximum], ['from', 102, undefined])
})

test('review stamps stay tied to exact inventory and the bounded correction does not reapply', () => {
  let count = 0
  for (const id of [...forms.keys(), 'sofia-veronique-dance-20ti-april13']) {
    const row = rawRows.get(id)
    const receipt = BOOKING_PRICE_REVIEWS.find(value => value.id === id)
    const assessment = assessPricingReview(row, receipt, now)
    assert.equal(assessment.state, 'reviewed', id)
    count += assessment.reviewedPriceCount
    assert.strictEqual(applyBookingAndRanges189Wave01([row])[0], row)
    assert.equal(assessPricingReview({ ...row, services: [] }, receipt, now).state, 'pending')
  }
  assert.equal(count, 36)
})
