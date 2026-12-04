// Offline inventory only. Website text/path signals rank manual work; they
// must never be treated as verified booking forms or used as price amounts.
import { writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { PUBLIC_CATALOGUE, PUBLIC_CATALOGUE_PRICE_REVIEWS } from '../lib/discovery/public-catalogue.mjs'
import { BOOKING_PRICE_REVIEWS } from '../lib/discovery/catalogue-data/pricing-booking-review-v1.mjs'
import { approvedCatalogueRecord } from '../lib/discovery/catalogue-policy.mjs'
import { assessPricingReview } from '../lib/discovery/catalogue-pricing-review.mjs'

const { values } = parseArgs({ options: {
  on: { type: 'string' }, output: { type: 'string' }, top: { type: 'string' },
} })
const day = values.on ?? new Date().toISOString().slice(0, 10)
const now = Date.parse(day + 'T12:00:00Z')
if (!Number.isFinite(now) || new Date(now).toISOString().slice(0, 10) !== day) throw Error('Use --on YYYY-MM-DD')
const top = Number(values.top ?? 0)
if (!Number.isSafeInteger(top) || top < 0 || top > 100) throw Error('Use --top 0–100')
const receipts = new Map([...BOOKING_PRICE_REVIEWS, ...PUBLIC_CATALOGUE_PRICE_REVIEWS].map(receipt => [receipt.id, receipt]))
const formWords = /онлайн|online|форма|form|календар|calendar|резервационна система|booking system/iu
const formPath = /(?:^|[/.?=_ -])(?:book(?:ing)?s?|appointment|calendar|reservation|rezerv|zapis|zapazi|fitsys|timify)(?:$|[/.?&_ =-])/iu
const unavailableOnline = /(?:онлайн\s+(?:записването|резервирането|резервациите?).{0,55}(?:не е възможно|недостъпно|преустановено)|online booking.{0,55}(?:not available|disabled|unavailable))/iu
const describedRange = /публикуван диапазон|published range|(?:между|between)\s+\d/iu

const summary = { records: PUBLIC_CATALOGUE.length, visible: 0, notCurrentlyVisible: 0, formRecorded: 0,
  phoneRecorded: 0, phoneWithFormSignals: 0, phoneWithUnavailableFormNote: 0, withRange: 0, rangeOffers: 0, fromOffers: 0,
  startingPriceRangeClues: 0, noVisiblePrice: 0 }

const records = PUBLIC_CATALOGUE.map(raw => {
  const row = approvedCatalogueRecord(raw, now)
  const identity = { id: raw.id, name: raw.name, cityCode: raw.cityCode, category: raw.category,
    neighborhood: raw.neighborhood, address: raw.address, officialWebsite: raw.website }
  if (!row) {
    summary.notCurrentlyVisible++
    return { ...identity, visible: false, reasons: ['not_currently_public'] }
  }
  summary.visible++
  const hasForm = row.booking.kind === 'form'
  summary[hasForm ? 'formRecorded' : 'phoneRecorded']++
  const receipt = receipts.get(row.id)
  const reasons = []
  if (!hasForm) {
    const sources = [row.verification.booking.url, ...(receipt?.reviewedUrls ?? [])]
    if (unavailableOnline.test(row.verification.booking.excerpt)) {
      summary.phoneWithUnavailableFormNote++
      reasons.push('existing_source_notes_online_booking_unavailable')
    } else if (formWords.test(row.verification.booking.excerpt) || sources.some(url => formPath.test(url))) {
      summary.phoneWithFormSignals++
      reasons.push('verify_online_booking_signal')
    } else {
      reasons.push('look_for_official_booking_form')
    }
  }
  const rangeClues = [], counts = { fixed: 0, from: 0, range: 0, unpriced: 0 }
  for (const service of row.services) {
    if (!service.price) {
      counts.unpriced++
      continue
    }
    counts[service.price.kind]++
    if (service.price.kind === 'from' && describedRange.test(service.description ?? '')) {
      rangeClues.push({ service: service.name, publishedFloor: service.price.amount,
        currency: service.price.currency, sourceUrl: service.price.sourceUrl })
    }
  }
  if (counts.range) summary.withRange++
  summary.rangeOffers += counts.range
  summary.fromOffers += counts.from
  if (rangeClues.length) {
    summary.startingPriceRangeClues += rangeClues.length
    reasons.push('verify_claimed_upper_bound')
  }
  if (counts.unpriced === row.services.length) {
    summary.noVisiblePrice++
    reasons.push('no_price_in_public_catalogue')
  }
  const { state: existingPriceReceipt } = assessPricingReview(raw, receipt, now)
  return { ...identity, visible: true, booking: hasForm ? { kind: 'form', url: row.booking.url } : { kind: 'phone' },
    bookingEvidence: row.verification.booking.url, existingPriceReceipt, counts, rangeClues, reasons }
})

const score = row => Number(row.reasons.includes('verify_online_booking_signal')) * 4
  + Number(row.reasons.includes('verify_claimed_upper_bound')) * 3
  + Number(row.reasons.includes('look_for_official_booking_form')) * 2
  + Number(row.reasons.includes('no_price_in_public_catalogue'))
const ordered = records.filter(row => row.visible).sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))
const notice = 'Current repository-backed catalogue only, not owner-managed records or a fresh website review. Signals are research leads, not verified prices or forms. No network, reservations or data writes.'
if (values.output) {
  // Refuse to overwrite an existing report or follow a pre-existing link.
  await writeFile(values.output, JSON.stringify({ day, notice, summary, records: [
    ...ordered, ...records.filter(row => !row.visible),
  ] }, null, 2) + '\n', { flag: 'wx' })
}
console.log(JSON.stringify({ day, notice, summary, ...(top ? { reviewQueue: ordered.filter(row => row.reasons.length).slice(0, top) } : {}) }, null, 2))
