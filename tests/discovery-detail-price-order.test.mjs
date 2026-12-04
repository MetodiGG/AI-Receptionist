import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadPublicServiceMenu } from './helpers/public-service-menu.mjs'
import { businessDetailServices, catalogueBusinessDetails, detailPriceLabel } from '../lib/discovery/business-details.mjs'
import { orderDetailServicesByPrice } from '../lib/discovery/detail-price-order.mjs'
import { servicePriceForDisplay } from '../lib/currency-display.mjs'
import { PUBLIC_CATALOGUE } from '../lib/discovery/public-catalogue.mjs'
import { approvedCatalogueRecord } from '../lib/discovery/catalogue-policy.mjs'

const service = (name, price, more = {}) => ({ name, price, currency: 'EUR', ...more })
const fixture = Object.freeze([
  service('No listed price', null, { category: 'hair' }),
  service('First equal price', 15, { category: 'nails' }),
  service('Haircut', 50, { category: 'hair', priceSourceUrl: 'https://example.test/tariffs/haircut' }),
  service('Proven range', 7, { category: 'nails', priceKind: 'range', priceMaximum: 25 }),
  service('Incomplete range', 1, { category: 'hair', priceKind: 'range' }),
  service('Second equal price', 15, { category: 'hair' }),
  service('Price in leva', 19.56, { category: 'nails', currency: 'BGN' }),
  service('Free consultation', 0, { category: 'beauty' }),
  service('Starting price', 5, { category: 'hair', priceKind: 'from' }),
  service('Negative price', -10, { category: 'beauty' }),
].map(Object.freeze))
const expected = [7, 8, 3, 6, 1, 5, 2, 0, 4, 9]

test('whole detail menu uses displayed amounts across categories, valid range floors and stable ties', () => {
  const before = structuredClone(fixture)
  const ordered = orderDetailServicesByPrice(fixture)
  assert.deepEqual(ordered, expected.map(i => fixture[i]))
  assert.ok(ordered.every((row, i) => row === fixture[expected[i]]))
  assert.deepEqual(fixture, before)
})

test('unconverted currencies are grouped independently instead of comparing amounts like exchange rates', () => {
  const rows = [service('USD high', 40, { currency: 'USD' }), service('EUR high', 50), service('EUR low', 5), service('USD low', 9, { currency: 'USD' })]
  assert.deepEqual(orderDetailServicesByPrice(rows), [rows[3], rows[0], rows[2], rows[1]])
})

test('actual modal menu renders the globally sorted grid with intact photos, anchors and source links', async () => {
  const { PublicServiceMenu } = await loadPublicServiceMenu()
  const photos = fixture.map((item, index) => [{ src: `/service-photos/fixture-price-${index}.webp`,
    type: 'photo', photoMatch: 'exact', illustration: false, alt: { bg: item.name, en: item.name } }])
  const serviceAnchors = new Map(fixture.map((item, index) => [item, `stable-service-${index}`]))
  const render = props => renderToStaticMarkup(createElement(PublicServiceMenu, { services: fixture, photoCandidates: photos, serviceAnchors, ...props }))
  for (const locale of ['bg', 'en']) {
    const html = render({ locale, ascendingPrices: true })
    const cards = [...html.matchAll(/<li\b[^>]*data-service-price-card[^>]*>[\s\S]*?<\/li>/gu)].map(match => match[0])
    assert.equal(cards.length, fixture.length)
    for (const [index, original] of expected.entries()) {
      assert.match(cards[index], new RegExp(`id="stable-service-${original}"`))
      assert.ok(cards[index].includes(photos[original][0].src))
    }
    assert.match(cards[expected.indexOf(2)], /https:\/\/example\.test\/tariffs\/haircut/u)
    assert.match(cards[expected.indexOf(4)], /class="public-service-menu-unpriced"/u)
    assert.equal([...html.matchAll(/class="public-service-menu-grid"/gu)].length, 1)
  }
  const defaultProfile = render({})
  assert.equal([...defaultProfile.matchAll(/class="public-service-menu-grid"/gu)].length, 3)
})

test('the discovery dialog applies the same order during loading/retry and after loading the full menu', async () => {
  const source = await readFile(new URL('../components/discovery-business-details.js', import.meta.url), 'utf8')
  assert.match(source, /<PublicServiceMenu services=\{previewServices\}[^>]*ascendingPrices/u)
  assert.match(source, /<PublicServiceMenu services=\{services\}[^>]*ascendingPrices/u)
})

test('every currently visible catalogue record can render in ascending order without changing its service inventory', () => {
  const now = Date.parse('2026-12-04T12:00:00Z')
  let tested = 0
  for (const raw of PUBLIC_CATALOGUE) {
    const record = approvedCatalogueRecord(raw, now)
    if (!record) continue
    const services = businessDetailServices({ details: catalogueBusinessDetails(record, now) })
    const ordered = orderDetailServicesByPrice(services)
    assert.equal(ordered.length, services.length, raw.id)
    assert.equal(new Set(ordered).size, services.length, raw.id)
    let previous = -1, encounteredUnknown = false
    for (const offer of ordered) {
      if (detailPriceLabel(offer) === null) { encounteredUnknown = true; continue }
      const { price, currency } = servicePriceForDisplay(offer)
      assert.equal(currency, 'EUR', raw.id)
      assert.ok(!encounteredUnknown && price >= previous, raw.id)
      previous = price
    }
    tested++
  }
  assert.equal(tested, 1824)
})
