import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { detailPriceOrderPriorSource, detailPriceOrderWorkingTreePaths } from './detail-price-order-scope.mjs'
import { bookingWavePriorCatalogue } from './catalogue-booking-wave-01-scope.mjs'
import receipt from './fixtures/the-one-famous-catalogue-20261204-scope.json' with { type: 'json' }
import {
  THE_ONE_FAMOUS_BASE, THE_ONE_FAMOUS_ID, THE_ONE_FAMOUS_RECEIPT_PATH,
  theOneFamousAllowsFileChange, theOneFamousAllowsNewFile, theOneFamousPriorCatalogue,
  theOneFamousPriorSource, theOneFamousReleaseReceiptMatches,
} from './the-one-famous-catalogue-20261204-scope.mjs'
import { BOOKING_PRICE_REVIEWS } from '../lib/discovery/catalogue-data/pricing-booking-review-v1.mjs'
import { applyVerifiedBookingAndRangesDec04 } from '../lib/discovery/catalogue-data/verified-booking-and-ranges-20261204.mjs'
import { approvedCatalogueRecord, catalogueRecordSchema } from '../lib/discovery/catalogue-policy.mjs'
import { assessPricingReview } from '../lib/discovery/catalogue-pricing-review.mjs'
import { normalizeCatalogueBusinesses } from '../lib/discovery/catalogue-search.mjs'
import { detailPriceLabel } from '../lib/discovery/business-details.mjs'
import { orderCardServicesByPrice, railExternalAction, railServiceItems } from '../lib/discovery/rail.mjs'
import { PUBLIC_CATALOGUE, PUBLIC_CATALOGUE_PRICE_REVIEWS } from '../lib/discovery/public-catalogue.mjs'
import { RAW_SOFIA_CATALOGUE, SOFIA_CATALOGUE } from '../lib/discovery/sofia-catalogue.mjs'
import { presentPublicBusiness } from '../lib/locale/public-content-server.mjs'
import { publicDetailServiceThumbnail } from '../lib/service-detail-photo-presentation.mjs'

const root = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
const split = bytes => bytes.toString('utf8').split('\0').filter(Boolean)
const now = Date.parse('2026-12-04T15:00:00Z')
const bookingUrl = 'https://studiotheone.customer.fitsys.co/reservations/start?site=5'
const website = 'https://www.wearetheone.bg/studio.php?id=10'
const destinations = new Map([
  ['sofia-mobile-luxury-carwash', 'https://www.mobileluxurybg.com/rezervatsia.html?usluga=full'],
  ['sofia-flowhaven-pilates', 'https://book.flowhavenpilates.com/calendar/public'],
  ['sofia-pilates-maria-reduta', 'https://book.pilatesmaria.com/calendar/public'],
  ['sofia-pilates54-mladost1-block54a', 'https://book.pilates54.bg/calendar/public'],
  ['sofia-jp-studio-reformer', 'https://book.jpstudio.bg/?from=top_nav'],
  ['sofia-noa-beauty-dragan-tsankov', 'https://book.noabeautylounge.com/reservations/start?site=3'],
  ['sofia-topal-center', 'https://book.topalcenter.com/reservations/start?site=1'],
  ['sofia-autobic-asen-yordanov-6b', 'https://autobic.bg/zapazi-chas'],
  ['sofia-kometa-autocenter', 'https://autocenter-sofia.bg/'],
])
const handoffIds = [...destinations.keys()]
const publiclyUnpriced = new Set(['sofia-pilates-maria-reduta', 'sofia-kometa-autocenter'])
const fourRanges = [
  ['sofia-motorista-carwash', 'Пране на целия салон · лек автомобил', 200, 340],
  ['sofia-abi-beauty-lozenets', 'Дамско подстригване със сешоар', 23.01, 28.12],
  ['sofia-abi-beauty-druzhba-1', 'Дамско подстригване със сешоар', 23.01, 28.12],
  ['sofia-lux-mbal-sveta-sofia-carwash', 'Полиране на фарове', 35, 40],
]
const current = PUBLIC_CATALOGUE.find(row => row.id === THE_ONE_FAMOUS_ID)
const priorReleaseCatalogue = bookingWavePriorCatalogue(PUBLIC_CATALOGUE)
const priorCatalogue = theOneFamousPriorCatalogue(priorReleaseCatalogue)
const prior = priorCatalogue.find(row => row.id === THE_ONE_FAMOUS_ID)
const review = BOOKING_PRICE_REVIEWS.find(row => row.id === THE_ONE_FAMOUS_ID)
const formerRows = new Map(priorCatalogue.map(row => [row.id, row]))
const liveRows = new Map(PUBLIC_CATALOGUE.map(row => [row.id, row]))
const verifiedReviews = new Map(BOOKING_PRICE_REVIEWS.map(row => [row.id, row]))
const liveView = row => normalizeCatalogueBusinesses([row], { cityCode: row.cityCode, category: row.category, browse: true }, { now })[0]

test('the combined release seals only explicitly reviewed listings and exact files', () => {
  assert.equal(theOneFamousReleaseReceiptMatches(), true)
  const observed = detailPriceOrderWorkingTreePaths(new Set([...split(git('diff', '--name-only', '--no-renames', '-z', THE_ONE_FAMOUS_BASE, '--')),
    ...split(git('ls-files', '--others', '--exclude-standard', '-z'))]), THE_ONE_FAMOUS_BASE)
    .filter(path => path !== THE_ONE_FAMOUS_RECEIPT_PATH).sort()
  assert.deepEqual(observed, Object.keys(receipt.files).sort())
  assert.deepEqual(observed.filter(path => !path.startsWith('tests/')), [
    'docs/catalogue-pricing/booking-and-ranges-20261204.md',
    'docs/catalogue-pricing/the-one-famous-20261204.md',
    'lib/catalogue-service-photo-associations.mjs',
    'lib/discovery/catalogue-data/pricing-booking-review-v1.mjs',
    'lib/discovery/catalogue-data/the-one-famous-prices-20261204.mjs',
    'lib/discovery/catalogue-data/verified-booking-and-ranges-20261204.mjs',
    'lib/discovery/sofia-catalogue.mjs',
    'lib/locale/service-english.json',
    'scripts/audit-catalogue-booking-and-ranges.mjs',
  ])
  for (const [path, { before }] of Object.entries(receipt.files)) {
    const bytes = detailPriceOrderPriorSource(path, readFileSync(new URL(path, root)))
    assert.equal(before === null ? theOneFamousAllowsNewFile(path) : theOneFamousAllowsFileChange(path), true, path)
    if (before) assert.deepEqual(theOneFamousPriorSource(path, bytes), git('show', THE_ONE_FAMOUS_BASE + ':' + path), path)
    const tampered = Buffer.concat([bytes, Buffer.from('\n')])
    assert.equal(theOneFamousPriorSource(path, tampered), tampered, path)
  }
  const allowedIds = [THE_ONE_FAMOUS_ID, ...handoffIds, ...fourRanges.map(([id]) => id)].sort()
  assert.deepEqual(priorReleaseCatalogue.filter((row, i) => JSON.stringify(row) !== JSON.stringify(priorCatalogue[i])).map(row => row.id).sort(), allowedIds)
  assert.deepEqual([...new Set(receipt.variants.map(item => item.id ?? item.row.id))].sort(), allowedIds)
  for (const id of allowedIds) {
    const row = liveRows.get(id)
    const tampered = { ...row, name: row.name + ' altered' }
    assert.equal(theOneFamousPriorCatalogue([tampered])[0], tampered, id)
    const receipt = verifiedReviews.get(id)
    const tamperedReview = { ...receipt, bookingEntry: 'https://unrelated.example.com/' }
    assert.equal(theOneFamousPriorCatalogue([tamperedReview])[0], tamperedReview, id)
  }
  for (const path of ['lib/booking-engine.mjs', 'app/layout.js', 'lib/discovery/rail.mjs', 'components/discovery-business-card.js', 'lib/discovery/catalogue-policy.mjs']) {
    assert.equal(theOneFamousAllowsFileChange(path) || theOneFamousAllowsNewFile(path), false, path)
  }
})

test('reviewing the thirteen follow-up rows preserves each branch point and public contact', () => {
  for (const id of [...handoffIds, ...fourRanges.map(([id]) => id)]) {
    const live = liveRows.get(id), former = formerRows.get(id)
    for (const key of ['name', 'address', 'cityCode', 'category', 'neighborhood', 'locationKind', 'website',
      'coordinates', 'phone', 'photo', 'gorezBusinessId', 'openingHours']) assert.deepEqual(live[key], former[key], id + ' ' + key)
  }
})

test('the nine reviewed online handoffs are preferred while price-less services stay price-less', () => {
  for (const [id, href] of destinations) {
    const row = liveRows.get(id), datedReview = verifiedReviews.get(id)
    assert.equal(formerRows.get(id).booking.kind, 'phone', id)
    assert.deepEqual(row.booking, { kind: 'form', url: href }, id)
    assert.equal(datedReview.bookingEntry, href, id)
    assert.ok(datedReview.reviewedUrls.includes(href), id)
    const business = liveView(row)
    assert.deepEqual(railExternalAction(business, now), { kind: 'form', href }, id)
    assert.deepEqual(business.availability, { status: 'external', slots: [] }, id)
    assert.equal(assessPricingReview(row, datedReview, now).state, publiclyUnpriced.has(id) ? 'service_reviewed' : 'reviewed', id)
  }
  const offers = id => liveView(liveRows.get(id)).details.services
  assert.deepEqual(offers('sofia-mobile-luxury-carwash').filter(service => service.price != null).map(service => service.price), [40])
  assert.deepEqual(offers('sofia-flowhaven-pilates').filter(service => service.price != null).map(service => [service.price, service.priceKind]), [[17, 'fixed']])
  assert.ok(offers('sofia-pilates-maria-reduta').every(service => service.price == null))
  assert.deepEqual(offers('sofia-pilates54-mladost1-block54a').filter(service => service.price != null).map(service => [service.price, service.priceKind]), [[18, 'fixed']])
})

test('additional reviewed businesses keep exact service and package prices; expired or unconfirmed offers stay out', () => {
  const priced = id => liveView(liveRows.get(id)).details.services.filter(service => service.price != null)
  const jp = priced('sofia-jp-studio-reformer')
  assert.deepEqual(jp.map(service => service.price).sort((a, b) => a - b), [12, 30, 45, 80, 120, 190, 280])
  assert.ok(jp.every(service => service.priceKind === 'fixed' && !/дуо|4 индивидуални/u.test(service.name)))
  for (const [pattern, amount] of [
    [/^Групова тренировка/u, 12], [/^Индивидуална тренировка/u, 30],
    [/4 групови/u, 45], [/8 групови/u, 80], [/12 групови/u, 120],
    [/8 индивидуални/u, 190], [/12 индивидуални/u, 280],
  ]) assert.equal(jp.find(service => pattern.test(service.name))?.price, amount)
  assert.equal(formerRows.get('sofia-jp-studio-reformer').services.length - liveRows.get('sofia-jp-studio-reformer').services.length, 5)

  const noa = priced('sofia-noa-beauty-dragan-tsankov')
  assert.deepEqual(noa.map(service => service.price), [27, 30, 40])
  const gel = noa.find(service => service.price === 40)
  assert.match(gel.description, /5\s*€/u)
  assert.match(gel.description, /свалян|премахван/u)

  const topal = 'sofia-topal-center'
  const reviewedTopal = new Map([
    ['Преглед и консултация', 30], ['Мануална терапия', 50],
    ['Комплексна мануална терапия', 80], ['Физиотерапия и рехабилитация', 55],
  ])
  for (const [name, price] of reviewedTopal) {
    const service = priced(topal).find(item => item.name === name)
    assert.deepEqual([service?.priceKind, service?.price], ['fixed', price], name)
  }
  const remaining = row => row.services.filter(service => !reviewedTopal.has(service.name))
  assert.deepEqual(remaining(liveRows.get(topal)), remaining(formerRows.get(topal)))

  const [tyre] = priced('sofia-autobic-asen-yordanov-6b')
  assert.deepEqual([tyre?.priceKind, tyre?.price, tyre?.priceMaximum], ['range', 10, 23])
  assert.equal(tyre.name, 'Смяна и баланс · за една гума')
  assert.match(tyre.priceUnit, /гума/u)
  const [formerBic, liveBic] = [formerRows, liveRows].map(pool => liveView(pool.get('sofia-autobic-asen-yordanov-6b')))
  const previousPhoto = publicDetailServiceThumbnail(formerBic.details.services[0], { business: formerBic }).src
  assert.ok(previousPhoto)
  assert.equal(publicDetailServiceThumbnail(tyre, { business: liveBic }).src, previousPhoto)
  assert.deepEqual(priced('sofia-kometa-autocenter'), [])
})

test('the verified changes cannot be copied to another branch or overwrite changed evidence', () => {
  for (const id of [...handoffIds, ...fourRanges.map(([id]) => id)]) {
    const former = formerRows.get(id), live = liveRows.get(id)
    assert.deepEqual(catalogueRecordSchema.parse(applyVerifiedBookingAndRangesDec04([former])[0]), live, id)
    assert.equal(applyVerifiedBookingAndRangesDec04([live])[0], live, id)
    for (const different of [
      { ...former, id: former.id + '-other-branch' },
      { ...former, address: (former.address || 'София') + ', ул. Друга 10' },
      { ...former, booking: { kind: 'form', url: 'https://unrelated.example.com/' } },
      { ...former, services: [{ ...former.services[0], name: former.services[0].name + ' · нова тарифа' }, ...former.services.slice(1)] },
    ]) assert.equal(applyVerifiedBookingAndRangesDec04([different])[0], different, id)
  }
})

test('the four new closed ranges show only the two verified endpoints and keep their booking actions', () => {
  for (const [id, name, minimum, maximum] of fourRanges) {
    const row = liveRows.get(id), former = formerRows.get(id), datedReview = verifiedReviews.get(id)
    assert.deepEqual(row.booking, former.booking, id)
    assert.equal(former.services.find(service => service.name === name).price.kind, 'from', id)
    const raw = row.services.find(service => service.name === name)
    assert.deepEqual([raw.price.kind, raw.price.currency, raw.price.amount, raw.price.maximum], ['range', 'EUR', minimum, maximum], id)
    assert.ok(datedReview.reviewedUrls.includes(raw.price.sourceUrl), id)
    assert.equal(assessPricingReview(row, datedReview, now).state, 'reviewed', id)
    const service = liveView(row).details.services.find(item => item.name === name)
    assert.deepEqual([service.priceKind, service.price, service.priceMaximum], ['range', minimum, maximum], id)
    for (const locale of ['bg', 'en']) {
      const label = detailPriceLabel(service, locale, { compact: true })
      assert.match(label, /[-–—]/u, id)
      assert.doesNotMatch(label, /^(от|from) /iu, id)
    }
  }
})

test('the exact successor receipt reconstructs all production catalogues and review ledgers, in order', () => {
  // Independently computed from the deployed c7e0fba tree, not the receipt
  // generator and not hashes of the edited catalogue.
  const sofia = '65ed2cb562c21e35e5d130cd04ed968a4f927d10c5bcf651d02294669eb4778f'
  for (const [live, count, sha256] of [
    [RAW_SOFIA_CATALOGUE, 1846, sofia],
    [SOFIA_CATALOGUE, 1846, sofia],
    [PUBLIC_CATALOGUE, 1851, '35a651d7fccbc06f2e4db49328f616ef89308056d06e9262669d366eff24131e'],
    [BOOKING_PRICE_REVIEWS, 1436, '94a0c5dabc028fc7c38f533af08a52a874c8499cba9da01489ecd8969b3f5e58'],
    [PUBLIC_CATALOGUE_PRICE_REVIEWS, 5, '4d4cb462b73846b1632e800ae00ebff0d2db492b89482584021137f8d7129f18'],
  ]) {
    const prior = theOneFamousPriorCatalogue(live)
    assert.equal(prior.length, count)
    assert.equal(createHash('sha256').update(JSON.stringify(prior)).digest('hex'), sha256)
  }
})

test('the offline audit covers the full catalogue and never promotes website text into a form or price', () => {
  const audit = JSON.parse(execFileSync(process.execPath, ['scripts/audit-catalogue-booking-and-ranges.mjs',
    '--on', '2026-12-04', '--top', '10'], { cwd: root, encoding: 'utf8' }))
  const visible = PUBLIC_CATALOGUE.map(row => approvedCatalogueRecord(row, now)).filter(Boolean)
  assert.equal(audit.summary.records, PUBLIC_CATALOGUE.length)
  assert.equal(audit.summary.visible, visible.length)
  assert.equal(audit.summary.formRecorded, visible.filter(row => row.booking.kind === 'form').length)
  assert.equal(audit.summary.phoneRecorded + audit.summary.formRecorded, audit.summary.visible)
  assert.equal(audit.summary.rangeOffers, visible.flatMap(row => row.services).filter(service => service.price?.kind === 'range').length)
  assert.match(audit.notice, /signals are research leads, not verified prices or forms/iu)
  for (const pending of audit.reviewQueue) {
    const row = liveRows.get(pending.id)
    if (pending.reasons.includes('verify_online_booking_signal')) {
      assert.deepEqual(pending.booking, { kind: 'phone' }, pending.id)
      assert.equal(row.booking.kind, 'phone', pending.id)
    }
    for (const clue of pending.rangeClues) {
      assert.equal(row.services.find(service => service.name === clue.service).price.kind, 'from', pending.id)
      assert.equal(Object.hasOwn(clue, 'maximum'), false, pending.id)
    }
  }
  assert.ok(audit.reviewQueue.some(row => row.reasons.includes('verify_online_booking_signal')))
})

test('the verified Famous branch leads to its actual provider and never falls back to the phone', () => {
  for (const key of ['name', 'address', 'cityCode', 'category', 'neighborhood', 'locationKind']) assert.equal(current[key], prior[key], key)
  const { latitude, longitude, sourceWebsite, checkedOn, ...pointIdentity } = current.coordinates
  const { latitude: oldLat, longitude: oldLon, sourceWebsite: oldSite, checkedOn: oldDate, ...oldPointIdentity } = prior.coordinates
  assert.deepEqual(pointIdentity, oldPointIdentity)
  assert.deepEqual([latitude, longitude], [42.695756, 23.322756])
  assert.ok(Math.abs(latitude - oldLat) < 0.000001 && Math.abs(longitude - oldLon) < 0.000001)
  assert.equal(oldSite, 'https://www.wearetheone.bg/')
  assert.ok([oldDate, '2026-12-04'].includes(checkedOn))
  assert.equal(sourceWebsite, website)
  assert.equal(current.website, website)
  assert.equal(prior.booking.kind, 'phone')
  assert.equal(current.phone, null)
  assert.deepEqual(current.booking, { kind: 'form', url: bookingUrl })
  assert.equal(assessPricingReview(current, review, now).state, 'reviewed')
  assert.equal(review.bookingEntry, bookingUrl)
  assert.equal(review.bookingReview, 'provider_booking_reviewed')
  const [business] = normalizeCatalogueBusinesses([current], { cityCode: '68134', category: 'barber', browse: true }, { now })
  assert.deepEqual(railExternalAction(business, now), { kind: 'form', href: bookingUrl })
  assert.doesNotMatch(JSON.stringify(business.details.services), /senan/iu)
})

test('Famous prices use verified bookable roles; starting tariffs are not range bounds', () => {
  const expected = new Map([
    ['Подстригване', ['range', 20, 25, 30]],
    ['Коса и брада', ['range', 30, 35, null]],
    ['Оформяне на брада', ['range', 15, 20, 30]],
    ['Оформяне на вежди', ['fixed', 10, null, null]],
    ['VIP комбо · коса, брада, вежди и маска', ['fixed', 45, null, 60]],
    ['VIP СПА комбо', ['fixed', 60, null, 90]],
    ['VIP ROOM комбо', ['fixed', 80, null, 90]],
  ])
  assert.equal(current.services.length, expected.size)
  for (const service of current.services) {
    const { name, durationMin, price: { kind, amount, maximum, sourceUrl, currency } } = service
    assert.deepEqual([kind, amount, maximum ?? null, durationMin ?? null], expected.get(name), name)
    assert.equal(sourceUrl, bookingUrl, name)
    assert.equal(currency, 'EUR', name)
  }
  const [business] = normalizeCatalogueBusinesses([current], { cityCode: '68134', category: 'barber', browse: true }, { now })
  const juniorStartingPrices = new Map([['Подстригване', 10], ['Коса и брада', 15], ['Оформяне на брада', 8]])
  for (const service of presentPublicBusiness(business).details.services.filter(service => service.priceKind === 'range')) {
    assert.match(service.description, /опит.*не беше налична/u)
    assert.ok(service.description.includes(`от ${juniorStartingPrices.get(service.name)} €`))
    assert.match(service.presentationEn.description, /experience.*not listed for online booking/u)
    assert.ok(service.presentationEn.description.includes(`€${juniorStartingPrices.get(service.name)}`))
  }
  const preview = orderCardServicesByPrice(railServiceItems(business))
  assert.deepEqual(preview.map(({ name, price, priceMaximum }) => [name, price, priceMaximum]), [
    ['Подстригване', 20, 25], ['Коса и брада', 30, 35],
  ])
  for (const locale of ['bg', 'en']) {
    for (const [service, bounds] of [[preview[0], ['20', '25']], [preview[1], ['30', '35']]]) {
      const label = detailPriceLabel(service, locale, { compact: true })
      assert.deepEqual(label.match(/\d+/gu), bounds, label)
      assert.match(label, /[-–—]/u)
      assert.doesNotMatch(label, /от|from/iu)
    }
  }
})

test('renaming the named-staff entries keeps the already-reviewed service images', () => {
  const [business] = normalizeCatalogueBusinesses([current], { cityCode: '68134', category: 'barber', browse: true }, { now })
  const [former] = normalizeCatalogueBusinesses([prior], { cityCode: '68134', category: 'barber', browse: true }, { now })
  assert.equal(business.illustrativeCoverPhotoKey, former.illustrativeCoverPhotoKey)
  const previousPhotos = new Map(former.details.services.filter(service => service.name.endsWith(' · Senan'))
    .map(service => [service.name.replace(/ · Senan$/u, ''), publicDetailServiceThumbnail(service, { business: former }).src]))
  const currentPhotos = new Map(business.details.services
    .map(service => [service.name, publicDetailServiceThumbnail(service, { business }).src]))
  assert.equal(previousPhotos.size, 7)
  for (const [service, before] of previousPhotos) {
    assert.ok(before, service)
    assert.equal(currentPhotos.get(service), before, service)
  }
})
