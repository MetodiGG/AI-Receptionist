import { approvedCatalogueRecord } from './discovery/catalogue-policy.mjs'
import { catalogueReviewDay } from './discovery/business-details.mjs'
import { discoveryHeaders, readBoundedJson, sameSiteRequest } from './discovery/http.mjs'
import { normalizedSearchKey } from './discovery/text-match.mjs'
import { serviceDisplayName } from './locale/public-content.mjs'
import { presentPublicService } from './locale/public-content-server.mjs'
import { visiblePublicServices } from './public-service-eligibility.mjs'
import { isSofiaDiscoveryBusiness } from './sofia-location-scope.mjs'

const sharedCatalogue = new WeakMap()
const sharedPartnerIndex = new WeakMap()
const noTranslation = 'Service · English translation pending'
const maxResults = 12
const maxTitleLength = 120
const maxPartnerCandidates = 24

/** Do not turn a catalogue price, destination or contact bundled into source
 * text into a suggestion for the owner's new service. Keep substantive titles
 * complete; the owner can still enter a different title in the form. */
export function signupServiceTitle(value) {
  if (typeof value !== 'string') return ''
  const title = value.normalize('NFC').replace(/\s+/gu, ' ').trim()
  if (/(?:https?:\/\/|www\.|[\p{L}\p{N}_.+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}|(?:\+359|00359|0)(?:[\s().-]*\d){8,9}(?!\d))/iu.test(title)) return ''
  const cleaned = title.replace(/\p{Cc}/gu, '')
    .replace(/\s*(?:(?:от|до|from|up to)\s+)?\d+(?:[.,]\d{1,2})?(?:\s*[-–—]\s*\d+(?:[.,]\d{1,2})?)?\s*(?:€|EUR(?!\p{L})|BGN(?!\p{L})|лв\.?(?!\p{L}))/giu, ' ')
    .replace(/[·|:;–—-]+\s*$/u, '').replace(/\s+/gu, ' ').trim()
  return cleaned.length <= maxTitleLength && (cleaned.match(/\p{L}/gu) || []).length >= 2 ? cleaned : ''
}

export function signupServiceSuggestionQuery(value) {
  if (typeof value !== 'string' || value.length > maxTitleLength) return ''
  const text = value.trim()
  return (text.match(/\p{L}/gu) || []).length >= 2 ? normalizedSearchKey(text) : ''
}

function entry(service, locale, fallbackCategory, businessId) {
  const original = signupServiceTitle(service.name)
  if (!original) return null
  const name = locale === 'en'
    ? signupServiceTitle(serviceDisplayName(presentPublicService({ name: service.name, category: service.category || fallbackCategory }), 'en')) : original
  if (!name || name === noTranslation) return null
  const keys = [...new Set([name, original].map(normalizedSearchKey))].map(text => ({ text, words: text.split(' ') }))
  return { name, id: normalizedSearchKey(name), keys, exactSource: service.name.normalize('NFC').replace(/\s+/gu, ' ').trim() === original,
    ...(businessId ? { businessId } : {}) }
}

function catalogueIndex(catalogue, locale, now) {
  const date = catalogueReviewDay(now)
  if (!date) return []
  let saved = sharedCatalogue.get(catalogue)
  if (saved?.date !== date) saved = { date }
  if (saved[locale]) return saved[locale]
  const entries = new Map()
  for (const source of catalogue) {
    const approved = approvedCatalogueRecord(source, now)
    if (!approved) continue
    for (const service of approved.services) {
      const row = entry(service, locale, approved.category)
      if (!row) continue
      const existing = entries.get(row.id)
      if (!existing) entries.set(row.id, row)
      else for (const key of row.keys) if (!existing.keys.some(known => known.text === key.text)) existing.keys.push(key)
    }
  }
  saved[locale] = [...entries.values()]
  if (Object.isFrozen(catalogue)) sharedCatalogue.set(catalogue, saved)
  return saved[locale]
}

const publicPartnerId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
function partnerIndex(partners, locale, cache = false) {
  const existing = cache ? sharedPartnerIndex.get(partners) || {} : null
  if (existing?.[locale]) return existing[locale]
  const result = partners.flatMap(row => row.active === true && row.platform_status === 'enabled' && publicPartnerId.test(row.id || '')
    && /^[a-z0-9-]{1,64}$/.test(row.slug || '') && isSofiaDiscoveryBusiness(row) ? visiblePublicServices(row)
      .filter(service => service.active === true).map(service => entry(service, locale, row.industry, row.id)).filter(Boolean) : [])
  if (cache) { existing[locale] = result; sharedPartnerIndex.set(partners, existing) }
  return result
}

function matchRank(entry, query, words) {
  let rank = Infinity
  for (const key of entry.keys) {
    if (key.text === query) return 0
    if (key.text.startsWith(query)) rank = Math.min(rank, 1)
    else if (key.text.includes(` ${query}`)) rank = Math.min(rank, 2)
    else if (words.every(prefix => key.words.some(token => token.startsWith(prefix)))) rank = Math.min(rank, 3)
  }
  return rank
}

function ranked(entries, query, locale) {
  const words = query.split(' ')
  const matches = []
  for (const entry of entries) {
    const rank = matchRank(entry, query, words)
    if (Number.isFinite(rank)) matches.push({ entry, rank })
  }
  return matches.sort((a, b) => a.rank - b.rank || a.entry.name.length - b.entry.name.length ||
    Number(b.entry.exactSource) - Number(a.entry.exactSource) || a.entry.name.localeCompare(b.entry.name, locale))
}

export function signupServiceSuggestions({ catalogue = [], partners = [], query, locale = 'bg', now = Date.now() }) {
  const key = signupServiceSuggestionQuery(query)
  if (!key) return []
  const entries = [...catalogueIndex(catalogue, locale, now), ...partnerIndex(partners, locale)]
  const names = new Map()
  for (const { entry } of ranked(entries, key, locale)) {
    if (!names.has(entry.id)) names.set(entry.id, entry.name)
    if (names.size === maxResults) break
  }
  return [...names.values()]
}

export function createSignupServiceSuggestionsHandler({ catalogue, readPartners, verifyPartners, allowAttempt, now = Date.now, development = false }) {
  const reply = (body, status = 200) => Response.json(body, { status, headers: discoveryHeaders })
  return async request => {
    if (!sameSiteRequest(request, { development })) return reply({ error: 'FORBIDDEN' }, 403)
    let input
    try { input = await readBoundedJson(request, 1024) } catch { return reply({ error: 'INVALID_QUERY' }, 422) }
    if (!input || typeof input !== 'object' || Object.keys(input).length !== 2 || !['bg', 'en'].includes(input.locale) || !signupServiceSuggestionQuery(input.query)) {
      return reply({ error: 'INVALID_QUERY' }, 422)
    }
    let permitted = null
    try { permitted = await allowAttempt(request) } catch {
      // With no database available, the static reviewed titles are still
      // safe to read; fail closed on all native evidence rather than leaking
      // a stale cached partner or retrying a busy backend.
    }
    if (permitted === false) return reply({ error: 'RATE_LIMITED' }, 429)
    let partners = []
    if (permitted === true) {
      try {
        const locale = input.locale, key = signupServiceSuggestionQuery(input.query)
        const snapshot = await readPartners(), rows = Array.isArray(snapshot) ? snapshot : snapshot.rows
        const matches = ranked(partnerIndex(rows, locale, true), key, locale)
        const ids = [...new Set(matches.map(({ entry }) => entry.businessId))].slice(0, maxPartnerCandidates)
        if (ids.length) partners = (snapshot?.current === true ? rows : await verifyPartners(ids)).filter(row => ids.includes(row.id))
      } catch { /* The independently reviewed static catalogue still works. */ }
    }
    return reply({ suggestions: signupServiceSuggestions({ catalogue, partners, query: input.query, locale: input.locale, now: now() }) })
  }
}
