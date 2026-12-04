import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import receipt from './fixtures/catalogue-offer-recheck-20261204-scope.json' with { type: 'json' }
import {
  OFFER_RECHECK_BASE, OFFER_RECHECK_RECEIPT_PATH, offerRecheckAllowsPath, offerRecheckPriorCatalogue,
  offerRecheckPriorSource, offerRecheckReleaseReceiptMatches,
} from './catalogue-offer-recheck-20261204-scope.mjs'
import { applyOfferRecheckDec04 } from '../lib/discovery/catalogue-data/offer-recheck-20261204.mjs'
import { BOOKING_PRICE_REVIEWS } from '../lib/discovery/catalogue-data/pricing-booking-review-v1.mjs'
import { expiredCatalogueOfferHold } from '../lib/discovery/catalogue-expired-offer-holds.mjs'
import { approvedCatalogueRecord } from '../lib/discovery/catalogue-policy.mjs'
import { assessPricingReview } from '../lib/discovery/catalogue-pricing-review.mjs'
import { PUBLIC_CATALOGUE, PUBLIC_CATALOGUE_PRICE_REVIEWS } from '../lib/discovery/public-catalogue.mjs'
import { cataloguePublicationState } from '../scripts/check-sofia-catalogue.mjs'
import { priceOrderWorkingTreePaths } from './home-service-price-order-scope.mjs'
import { theOneFamousPriorCatalogue, theOneFamousPriorSource } from './the-one-famous-catalogue-20261204-scope.mjs'

const root = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
const split = bytes => bytes.toString('utf8').split('\0').filter(Boolean)
const now = Date.parse('2026-12-04T12:00:00Z')
const predecessorCatalogue = theOneFamousPriorCatalogue(PUBLIC_CATALOGUE)
const catalogue = byId(predecessorCatalogue)
const prior = byId(offerRecheckPriorCatalogue(predecessorCatalogue))
const reviews = byId(theOneFamousPriorCatalogue([...BOOKING_PRICE_REVIEWS, ...PUBLIC_CATALOGUE_PRICE_REVIEWS]))
const max = 'sofia-maxplus-triaditsa-courses', mobile = 'sofia-mobile-luxury-carwash', svet = 'sofia-svetlinki-sheynovo13a'
const excluding = (value, keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))

function byId(values) { return new Map(values.map(row => [row.id, row])) }

test('December 4 price recheck seals exact files, full row variants and the historical data preimages', () => {
  assert.equal(offerRecheckReleaseReceiptMatches(), true)
  const observed = priceOrderWorkingTreePaths(new Set([...split(git('diff', '--name-only', '--no-renames', '-z', OFFER_RECHECK_BASE, '--')),
    ...split(git('ls-files', '--others', '--exclude-standard', '-z'))]), OFFER_RECHECK_BASE)
    .filter(path => path !== OFFER_RECHECK_RECEIPT_PATH).sort()
  assert.deepEqual(observed, [...Object.keys(receipt.runtime), ...Object.keys(receipt.validation)].sort())
  for (const [path, { before }] of Object.entries(receipt.runtime)) {
    const current = theOneFamousPriorSource(path, readFileSync(new URL(path, root)))
    assert.ok(offerRecheckAllowsPath(path), path)
    if (before) assert.deepEqual(offerRecheckPriorSource(path, current), git('show', OFFER_RECHECK_BASE + ':' + path), path)
    else assert.equal(offerRecheckPriorSource(path, current), current, path)
    const tampered = Buffer.concat([current, Buffer.from('\n')])
    assert.equal(offerRecheckPriorSource(path, tampered), tampered, path)
  }
  for (const path of ['lib/booking-engine.mjs', 'app/layout.js', 'lib/discovery/catalogue-policy.mjs', 'next.config.mjs', 'package.json']) {
    assert.equal(offerRecheckAllowsPath(path), false, path)
  }
  const tampered = { ...catalogue.get(max), coordinates: { lat: 42, lng: 23 } }
  assert.equal(offerRecheckPriorCatalogue([tampered])[0], tampered)
  assert.equal(prior.size, catalogue.size)
  const changedRows = [...catalogue.keys()].filter(id => catalogue.get(id) !== prior.get(id))
  assert.deepEqual(changedRows.sort(), Object.keys(receipt.rows).sort())
  for (const id of changedRows) {
    const old = prior.get(id), current = catalogue.get(id)
    const ignored = id === 'lom-gpoint-slavyanska51' ? ['services', 'verification'] : ['services']
    assert.deepEqual(excluding(current, ignored), excluding(old, ignored), id)
    if (id === 'lom-gpoint-slavyanska51') {
      assert.deepEqual(excluding(current.verification, ['checkedOn', 'validUntil']), excluding(old.verification, ['checkedOn', 'validUntil']))
    }
    assert.deepEqual(applyOfferRecheckDec04([current]), [current], id)
  }
})

test('the official five MaxPlus course totals stay unchanged with fresh review dates and no booking edits', () => {
  const [old, current] = [prior.get(max), catalogue.get(max)]
  assert.deepEqual(approvedCatalogueRecord(current, now).services.map(service => service.price.amount), [90, 120, 320, 340, 540])
  assert.equal(approvedCatalogueRecord(old, now), null)
  assert.deepEqual(assessPricingReview(current, reviews.get(max), now), { id: max, state: 'reviewed', checkedOn: '2026-12-04', reviewedPriceCount: 5 })
  for (const edit of [
    { ...old, address: old.address + ', вх. А' },
    { ...old, booking: { ...old.booking, phone: '+359899000000' } },
    { ...old, services: [{ ...old.services[0], price: { ...old.services[0].price, amount: 1 } }, ...old.services.slice(1)] },
  ]) assert.equal(applyOfferRecheckDec04([edit])[0], edit)
})

test('mobile car wash keeps the expired offer off the site and publishes only the current EUR 40 amount', () => {
  const [old, current] = [prior.get(mobile), catalogue.get(mobile)]
  assert.equal(current.address, null)
  assert.equal(current.coordinates, null)
  assert.deepEqual(current.booking, old.booking)
  assert.deepEqual(current.services[0], old.services[0])
  assert.equal(current.services[0].price.amount, 34)
  assert.deepEqual(approvedCatalogueRecord(current, now).services.map(service => [service.appointmentModel, service.price.amount]), [['home_visit', 40]])
  assert.equal(assessPricingReview(current, reviews.get(mobile), now).reviewedPriceCount, 1)
  assert.equal(approvedCatalogueRecord(current, Date.parse('2026-12-19T00:00:00Z')), null)
})

test('Svetlinki remains byte-identical and withheld for verification, without relabelling its historical review', () => {
  const row = catalogue.get(svet)
  assert.equal(row, prior.get(svet))
  assert.equal(reviews.get(svet).checkedOn, '2026-11-22')
  assert.equal(approvedCatalogueRecord(row, now), null)
  assert.equal(expiredCatalogueOfferHold(row, now).reason, 'expired_workshops_pending_exact_branch_pin')
  const withheld = cataloguePublicationState([row], now)
  assert.deepEqual(withheld.current, [])
  assert.deepEqual(withheld.withheldExpiredOffers.map(hold => hold.id), [svet])
})

test('each exact G Point branch uses only witnessed current prices; one missing item is never republished', () => {
  const ids = [...catalogue.keys()].filter(id => id.startsWith('sofia-gpoint-') || id === 'lom-gpoint-slavyanska51')
  assert.equal(ids.length, 44)
  let published = 0
  for (const id of ids) {
    const row = catalogue.get(id)
    const result = assessPricingReview(row, reviews.get(id), now)
    assert.equal(result.state, 'reviewed', id)
    assert.equal(result.checkedOn, '2026-12-04', id)
    const fresh = approvedCatalogueRecord(row, now).services.filter(service => service.price)
    assert.equal(fresh.length, result.reviewedPriceCount, id)
    assert.ok(fresh.every(service => service.price.checkedOn === '2026-12-04' && service.price.validUntil === '2026-12-11'), id)
    published += fresh.length
  }
  assert.equal(published, 1812)
  const l10 = catalogue.get('sofia-gpoint-lyulin-10')
  const retired = l10.services.find(service => service.name === 'Лазерна епилация · Интим · мъже')
  assert.equal(retired.price.validUntil, '2026-11-29')
  assert.ok(!approvedCatalogueRecord(l10, now).services.some(service => service.name === retired.name))
})
