import { servicePriceForDisplay } from '../currency-display.mjs'

// Presentation only. Compare the amount the customer sees (or the lower
// bound for a published range), without mutating objects used by photos,
// source links, eligibility and booking.
export function orderDetailServicesByPrice(services) {
  if (services.length < 2) return services
  const currencies = new Map(), unpriced = []
  for (const service of services) {
    const { price } = service
    const range = service.priceKind === 'range'
    if (!Number.isFinite(price) || price < 0 ||
        (range && (!Number.isFinite(service.priceMaximum) || service.priceMaximum < price))) {
      unpriced.push(service)
      continue
    }
    const display = servicePriceForDisplay(service)
    if (!Number.isFinite(display.price) || (range && !Number.isFinite(display.priceMaximum))) {
      unpriced.push(service)
      continue
    }
    const currency = display.currency || 'EUR'
    if (!currencies.has(currency)) currencies.set(currency, [])
    currencies.get(currency).push({ service, amount: display.price })
  }
  // BGN already displays as EUR. For any other currency keep an independent
  // sorted bucket in its original first-seen order; do not compare raw amounts.
  return [...[...currencies.values()].flatMap(bucket => bucket.sort((a, b) => a.amount - b.amount).map(item => item.service)), ...unpriced]
}
