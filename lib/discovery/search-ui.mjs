import { discoveryCitiesInQuery } from './location-query.mjs'
import { DEFAULT_DISCOVERY_CITY, DEFAULT_DISCOVERY_RADIUS_KM } from './defaults.mjs'
import { categoryById, normalizeSearchText } from './categories.mjs'
import { discoveryPosition, discoveryRequestPoint } from './geolocation.mjs'
import { subcategoryById } from './subcategories.mjs'
export { subcategoryById, subcategorySelection } from './subcategories.mjs'

export { DEFAULT_DISCOVERY_CITY } from './defaults.mjs'
export const DISCOVERY_SHORTCUTS = Object.freeze(['hair', 'nails', 'car_wash', 'fitness', 'auto_repair'])

// No arbitrary category is preselected for a new visitor. Deliberate incoming
// searches still win, including an intentional all-category search.
export function discoveryInitialInput(draft, { home = false, compact = false } = {}) {
  if (compact) return null
  return draft?.request || draft || null
}

// A deliberate category choice supplies a complete usable query, even after
// another category/query was used. Clearing the filter preserves editable text.
// Never submits a search, requests location or contacts a provider on selection.
export function discoveryCategorySelection(query, category, locale = 'bg') {
  const item = categoryById(category)
  return item ? { category: item.id, query: item[locale === 'en' ? 'en' : 'bg'] } : { category: '', query }
}

export function discoveryCitySelection(query, cityCode = DEFAULT_DISCOVERY_CITY, cityWasChosen = false) {
  if (cityWasChosen || !query.trim()) return cityCode
  const cities = discoveryCitiesInQuery(query)
  return cities.length === 1 ? cities[0].code : cities.length > 1 ? '' : cityCode
}

export function discoverySearchInput({ query = '', locale = 'bg', cityCode = DEFAULT_DISCOVERY_CITY, cityWasChosen = false, neighborhood = '', category = '', subcategory = '', radiusKm = DEFAULT_DISCOVERY_RADIUS_KM, coordinates = null, expandNearby = false, browse = false, categoryBrowse = false }) {
  const item = categoryById(category)
  // Category shortcuts display the category label in the input, while their
  // request explicitly browses that category. "Other service" is not a literal
  // service name, and "Pet grooming" must not discard cat-only groomers.
  const categoryOnly = categoryBrowse && item && [item.bg, item.en].some(label => normalizeSearchText(label) === normalizeSearchText(query))
  const text = categoryOnly ? '' : query.trim()
  const resolvedCity = coordinates ? '' : discoveryCitySelection(query, cityCode, cityWasChosen)
  // Keep a manually chosen city explicit. A city found only in query text is
  // parsed by the server instead of being mislabeled as a manual selection:
  // a real brand/branch name may itself contain "Борово" or "Левски".
  const queryCity = !coordinates && !cityWasChosen && discoveryCitiesInQuery(query).length > 0
  const boundNeighborhood = resolvedCity && resolvedCity === cityCode && neighborhood
  return { query: text, locale, radiusKm, ...((browse || categoryOnly) && !text ? { browse: true } : {}),
    ...(category ? { category } : {}), ...(resolvedCity && (!queryCity || boundNeighborhood) ? { cityCode: resolvedCity } : {}),
    ...(subcategoryById(subcategory)?.category === category ? { subcategory } : {}),
    ...(boundNeighborhood ? { neighborhood } : {}),
    ...(coordinates ? { coordinates: discoveryRequestPoint(coordinates), ...(expandNearby ? { expandNearby: true } : {}) } : {}),
  }
}

// Coordinates are returned only after the browser grants permission. The
// homepage loads by city immediately; this helper runs only on an explicit
// location action. No watch, IP-based location, storage or analytics.
export function requestDiscoveryLocation(geolocation, { secure = true, deadlineMs = 11000, signal } = {}) {
  return new Promise((resolve, reject) => {
    const fail = code => reject(new Error(code))
    if (!secure) { fail('LOCATION_INSECURE'); return }
    if (!geolocation?.getCurrentPosition) { fail('LOCATION_UNSUPPORTED'); return }
    if (signal?.aborted) { fail('LOCATION_CANCELLED'); return }
    const startedAt = Date.now()
    let finished = false
    const finish = (error, value) => {
      if (finished) return
      finished = true; clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      if (error) fail(error); else resolve(value)
    }
    const cancel = () => finish('LOCATION_CANCELLED')
    const timer = setTimeout(() => finish('LOCATION_TIMEOUT'), deadlineMs)
    signal?.addEventListener('abort', cancel, { once: true })
    function acquire(canRetry) {
      const remaining = deadlineMs - (Date.now() - startedAt)
      if (remaining <= 0) { finish('LOCATION_TIMEOUT'); return }
      let answered = false
      try {
        geolocation.getCurrentPosition(position => {
          if (answered || finished) return
          answered = true
          try { finish(null, discoveryPosition(position)) }
          catch (error) {
            // A native provider can still report an old observation despite
            // maximumAge: 0. Ask once more within this same explicit action;
            // never refresh the old timestamp or start a background watch.
            if (error.message === 'LOCATION_STALE' && canRetry) acquire(false)
            else finish(error.message)
          }
        }, error => {
          if (answered || finished) return
          answered = true
          finish(error?.code === 1 ? 'LOCATION_DENIED' : error?.code === 3 ? 'LOCATION_TIMEOUT' : 'LOCATION_UNAVAILABLE')
        }, { enableHighAccuracy: true, timeout: Math.min(10000, remaining), maximumAge: 0 })
      } catch { if (!answered) finish('LOCATION_UNAVAILABLE') }
    }
    acquire(true)
  })
}
