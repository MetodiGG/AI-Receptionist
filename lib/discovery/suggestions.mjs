import { z } from 'zod'
import { findCity } from '../business-location.mjs'
import { visiblePublicServices } from '../public-service-eligibility.mjs'
import { approvedCatalogueRecord } from './catalogue-policy.mjs'
import { cataloguePartnerMatcher } from './catalogue-search.mjs'
import { catalogueReviewDay } from './business-details.mjs'
import { DISCOVERY_CATEGORIES, categoryById } from './categories.mjs'
import { DEFAULT_DISCOVERY_CITY } from './defaults.mjs'
import { matchesNeighborhood } from './internal-search.mjs'
import { discoveryCitiesInQuery, neighborhoodIn } from './location-query.mjs'
import { SERVICE_LEXICON, createServiceEvidenceMatcher, identifySearchService, serviceSearchPhrase } from './service-lexicon.mjs'
import { normalizedSearchKey, prepareSearchTextKey } from './text-match.mjs'
import { discoveryHeaders, readBoundedJson, sameSiteRequest } from './http.mjs'
import { DISCOVERY_SUGGESTION_LIMIT, DISCOVERY_SUGGESTION_COPY, DISCOVERY_SUGGESTION_STREAM_TYPE } from './suggestions-ui.mjs'
import { presentPublicService } from '../locale/public-content-server.mjs'
import { serviceDisplayName, postalDisplay } from '../locale/public-content.mjs'
import { isSofiaDiscoveryBusiness, SOFIA_CITY_CODE } from '../sofia-location-scope.mjs'
export { DISCOVERY_SUGGESTION_LIMIT, DISCOVERY_SUGGESTION_DEBOUNCE_MS, DISCOVERY_SUGGESTION_COPY } from './suggestions-ui.mjs'
const schema = z.object({ query: z.string().trim().min(2).max(120), locale: z.enum(['bg', 'en']).default('bg'),
  cityCode: z.string().regex(/^\d{5}$/).refine(value => Boolean(findCity(value))).default(DEFAULT_DISCOVERY_CITY),
  neighborhood: z.string().trim().max(120).default(''), category: z.enum(DISCOVERY_CATEGORIES.map(item => item.id)).optional(),
}).strict()
const cachedRows = new WeakMap()
const catalogueIndexes = new WeakMap()
const sofiaSources = new WeakMap()
const canonicalEvidence = new WeakMap()
const nativeId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const labelKeys = { service: 'services', business: 'businesses', category: 'categories' }

export function parseDiscoverySuggestionInput(value) { return schema.parse(value) }

function prepared(row, source) {
  if (Object.isFrozen(row) && cachedRows.has(row)) return cachedRows.get(row)
  const value = { row, source, nameKey: normalizedSearchKey(row.name), services: (source === 'catalogue' ? row.services : visiblePublicServices(row))
    .filter(service => source === 'catalogue' || service.active === true)
    .filter(service => typeof service.name === 'string' && service.name.trim())
    .map(service => {
      const text = `${service.name} ${service.description || ''} ${service.category || ''}`
      let textKey
      return { label: service.name.trim(), key: normalizedSearchKey(service.name),
        category: categoryById(service.category)?.id || identifySearchService(service.name)?.category,
        text, get textKey() { return textKey ??= normalizedSearchKey(text) } }
    }) }
  if (Object.isFrozen(row)) cachedRows.set(row, value)
  return value
}

function preparedCatalogue(catalogue, now) {
  // Query-independent static index. Expired offers fall out on the first
  // request of a new catalogue review day, including on warm server workers.
  const day = catalogueReviewDay(now), cached = catalogueIndexes.get(catalogue)
  if (cached?.day === day) return cached.rows
  const rows = []
  for (const raw of catalogue) {
    const row = approvedCatalogueRecord(raw, now)
    if (row) rows.push(prepared(row, 'catalogue'))
  }
  if (day && Object.isFrozen(catalogue) && catalogue.every(row => row && Object.isFrozen(row)
    && Array.isArray(row.services) && Object.isFrozen(row.services) && row.services.every(Object.isFrozen) && Object.isFrozen(row.verification))) {
    catalogueIndexes.set(catalogue, { day, rows })
  }
  return rows
}

function selectedRows(catalogue, partners, input, now) {
  const publicPartners = (partners || []).filter(row => row.active === true && row.platform_status === 'enabled'
    && nativeId.test(row.id || '') && /^[a-z0-9-]{1,64}$/.test(row.slug || ''))
  const staticRows = preparedCatalogue(catalogue || [], now)
  const duplicate = publicPartners.length ? cataloguePartnerMatcher(publicPartners) : null
  const rows = duplicate ? [...publicPartners.map(row => prepared(row, 'gorez')), ...staticRows.filter(({ row }) => !duplicate(row))] : staticRows
  return rows.filter(({ row, source }) => (source === 'catalogue' ? row.cityCode : row.city_ekatte) === input.cityCode
    && (!input.neighborhood || matchesNeighborhood(row.neighborhood, input.neighborhood)))
}

function compare(a, b) { return b.tier - a.tier || b.score - a.score || a.label.localeCompare(b.label, 'bg') || a.id.localeCompare(b.id) }
function evidenceFor(query) {
  const key = normalizedSearchKey(query), matchKey = prepareSearchTextKey(key)
  return (actual, aliases) => bestEvidence(actual, key, matchKey, aliases)
}
function bestEvidence(actual, key, matchKey, aliases) {
  // Two-letter real brands (e.g. IN Beauty) remain discoverable even when
  // the same token is an English preposition in ordinary sentence matching.
  if (key.length >= 2 && key.length <= 3) {
    if (actual === key) return { tier: 4, score: 100 }
    const words = actual.split(' ')
    if (words.includes(key)) return { tier: 3, score: 90 }
    if (words.some(word => word.startsWith(key))) return { tier: 2, score: 78 }
    // Two-letter input cannot safely use edit distance. A cheap normalized
    // prefix check also avoids a full matcher call for every unrelated name.
    if (!aliases) return null
  }
  const match = matchKey(actual, aliases)
  return match ? { tier: match.tier, score: match.score } : null
}

function hasCanonicalEvidence(row, { matcher, known }) {
  // Store both positive and negative evidence for immutable catalogue offers.
  // Keys are reviewed dictionary objects, never user queries or live partners.
  // This cache belongs to prepared eligible rows; expiry and area checks still
  // happen before every use.
  if (row.source !== 'catalogue' || !Object.isFrozen(row.row)) return row.services.some(service => matcher(service.text, service.textKey))
  if (known.has(row)) return known.get(row)
  const matches = row.services.some(service => matcher(service.text, service.textKey))
  known.set(row, matches)
  return matches
}

// Only already-public, real inventories provide suggestion evidence. Category
// names and canonical aliases are suggestions, never invented business facts,
// appointment slots, prices, ratings or a claim of popularity.
export function discoverySuggestions({ catalogue = [], partners = [] }, rawInput, { now = Date.now(), cataloguePreview = false, serviceMatches = new Map() } = {}) {
  const input = parseDiscoverySuggestionInput(rawInput), copy = DISCOVERY_SUGGESTION_COPY[input.locale]
  const typedCities = discoveryCitiesInQuery(input.query)
  const cityCode = typedCities.length === 1 ? typedCities[0].code : input.cityCode
  const neighborhood = input.neighborhood || neighborhoodIn(input.query.toLocaleLowerCase('bg'), cityCode) || ''
  const rows = selectedRows(catalogue, partners, { ...input, cityCode, neighborhood }, now)
  let query = normalizedSearchKey(input.query)
  for (const place of [neighborhood, ...typedCities.map(city => city.name), ...typedCities.map(city => city.nameEn)].filter(Boolean)) {
    query = query.replace(normalizedSearchKey(place), ' ').trim()
  }
  query = query.replace(/\s+/g, ' ').replace(/\s+(?:v|vav|in)$/u, '').trim()
  const identified = identifySearchService(input.query)
  let serviceQuery = serviceSearchPhrase(input.query, identified, { city: typedCities[0]?.name, neighborhood }) || query
  if (identified?.aliases.some(alias => normalizedSearchKey(alias) === normalizedSearchKey(serviceQuery))) serviceQuery = identified.service
  const matchesService = identified ? createServiceEvidenceMatcher(serviceQuery) : null
  const rawEvidence = evidenceFor(input.query), queryEvidence = evidenceFor(query), serviceEvidence = evidenceFor(serviceQuery)
  const groups = { service: [], business: [], category: [] }, services = new Map(), presentCategories = new Set()
  for (const item of rows) {
    const { row, source } = item
    const nameEvidence = !cataloguePreview && (rawEvidence(item.nameKey) || queryEvidence(item.nameKey))
    if (nameEvidence) groups.business.push({ id: row.id, kind: 'business', label: row.name,
      detail: postalDisplay(row.neighborhood, input.locale) || (input.locale === 'en' ? findCity(cityCode)?.nameEn : findCity(cityCode)?.name) || '',
      source, partner: source === 'gorez', href: source === 'gorez' ? `/book/${row.slug}?lang=${input.locale}` : `/businesses/catalogue/${row.id}?lang=${input.locale}`,
      ...nameEvidence })
    for (const service of item.services) {
      const serviceCategory = service.category
      if (serviceCategory) presentCategories.add(serviceCategory)
      if (services.has(service.key)) continue
      if (!serviceMatches.has(service.key)) serviceMatches.set(service.key, serviceEvidence(service.key))
      const evidence = serviceMatches.get(service.key)
      if (evidence && (!matchesService || matchesService(service.text, service.textKey))) services.set(service.key, {
        id: `service-${service.key}`, kind: 'service', label: service.label, query: service.label,
        presentationCategory: serviceCategory || (source === 'catalogue' ? row.category : input.category),
        cityCode, neighborhood, ...evidence,
      })
    }
    const industryCategories = DISCOVERY_CATEGORIES.filter(category => category.industry === row.industry)
    const category = source === 'catalogue' ? categoryById(row.category) : industryCategories.length === 1 ? industryCategories[0] : null
    if (category && item.services.length) presentCategories.add(category.id)
  }
  // Offer an economical canonical phrase (e.g. Manicure) only when a real
  // service supplies evidence. Dictionary entries alone never create results.
  for (const entry of SERVICE_LEXICON) {
    const evidence = serviceEvidence(normalizedSearchKey(entry.service), entry.aliases)
    if (!evidence) continue
    let hasEvidence = canonicalEvidence.get(entry)
    if (!hasEvidence) { hasEvidence = { matcher: createServiceEvidenceMatcher(entry.service), known: new WeakMap() }; canonicalEvidence.set(entry, hasEvidence) }
    if (!rows.some(row => hasCanonicalEvidence(row, hasEvidence))) continue
    const key = normalizedSearchKey(entry.service)
    services.set(key, { id: `service-${key}`, kind: 'service', label: input.locale === 'en'
      ? entry.aliases.find(alias => /^[\x20-\x7e]+$/.test(alias) && /[a-z]/i.test(alias)) || entry.service : entry.service,
    query: entry.service, presentationCategory: entry.category, cityCode, neighborhood, ...evidence })
  }
  groups.service = [...services.values()].sort(compare)
  groups.business.sort(compare)
  for (const category of DISCOVERY_CATEGORIES.filter(category => presentCategories.has(category.id))) {
    const evidence = queryEvidence(normalizedSearchKey(category[input.locale]), [category.bg, category.en, ...category.terms])
    if (evidence) groups.category.push({ id: category.id, kind: 'category', category: category.id,
      label: category[input.locale], cityCode, neighborhood, ...evidence })
  }
  groups.category.sort(compare)
  const selected = { service: [], business: [], category: [] }
  // Fairly reserve space for all matching groups, then fill unused slots.
  for (let round = 0, count = 0; count < DISCOVERY_SUGGESTION_LIMIT; round++) {
    let added = false
    for (const kind of ['service', 'business', 'category']) {
      const item = groups[kind][round]
      if (item && count < DISCOVERY_SUGGESTION_LIMIT) { selected[kind].push(item); count++; added = true }
    }
    if (!added) break
  }
  const visible = ['service', 'business', 'category'].filter(kind => selected[kind].length)
    .map(kind => ({ kind, label: copy[labelKeys[kind]], items: selected[kind].map(({ tier, score, presentationCategory, ...item }) => item.kind === 'service'
      ? { ...item, label: serviceDisplayName(presentPublicService({ name: item.label, category: presentationCategory || input.category }), input.locale) } : item) }))
  const total = visible.reduce((sum, group) => sum + group.items.length, 0)
  const alternatives = total ? [] : DISCOVERY_CATEGORIES.filter(category => presentCategories.has(category.id)).slice(0, 4)
    .map(category => ({ id: category.id, kind: 'category', category: category.id, label: category[input.locale], cityCode, neighborhood }))
  return { groups: visible, total, alternatives }
}

function streamSuggestions(preview, complete) {
  const encoder = new TextEncoder()
  let cancelled = false
  const stream = new ReadableStream({
    async start(controller) {
      const send = (phase, result) => controller.enqueue(encoder.encode(JSON.stringify({ phase, result }) + '\n'))
      try {
        const first = preview()
        if (first.total) send('catalogue', { ...first, partial: false })
        const final = await complete()
        if (!cancelled) { send('complete', final); controller.close() }
      } catch {
        if (!cancelled) controller.error(Error('SUGGESTIONS_UNAVAILABLE'))
      }
    },
    cancel() { cancelled = true },
  })
  return new Response(stream, { headers: { ...discoveryHeaders, 'Content-Type': DISCOVERY_SUGGESTION_STREAM_TYPE + '; charset=utf-8',
    'Cache-Control': discoveryHeaders['Cache-Control'] + ', no-transform', Vary: 'Accept' } })
}

export function createDiscoverySuggestionsHandler({ config, catalogue, readInventory, revalidatePartners, allowAttempt, now = Date.now, sofiaOnly = false }) {
  const reply = (body, status = 200) => Response.json(body, { status, headers: { ...discoveryHeaders, Vary: 'Accept' } })
  return async request => {
    if (!config.enabled) return reply({ error: { code: 'NOT_FOUND' } }, 404)
    if (!sameSiteRequest(request, { development: config.environment === 'development' })) return reply({ error: { code: 'FORBIDDEN' } }, 403)
    try {
      if (!await allowAttempt(request)) return reply({ error: { code: 'RATE_LIMITED' } }, 429)
      const input = parseDiscoverySuggestionInput(await readBoundedJson(request))
      const typed = discoveryCitiesInQuery(input.query), cityCode = typed.length === 1 ? typed[0].code : input.cityCode
      if (sofiaOnly && (cityCode !== SOFIA_CITY_CODE || input.cityCode !== SOFIA_CITY_CODE))
        return reply({ groups: [], total: 0, alternatives: [], partial: false })
      const inArea = rows => sofiaOnly ? (rows || []).filter(isSofiaDiscoveryBusiness) : rows
      // Start the existing partner read while preparing the checked catalogue.
      // Only service/category suggestions from that catalogue can appear early.
      const inventory = (async () => {
        try {
          const snapshot = await readInventory({ cityCode })
          return { partners: inArea(Array.isArray(snapshot) ? snapshot : snapshot.rows), snapshotCurrent: !Array.isArray(snapshot) && snapshot.current === true, partial: false }
        } catch { return { partners: [], snapshotCurrent: false, partial: true } }
      })()
      const rawRecords = typeof catalogue === 'function' ? await catalogue() : catalogue
      let records = sofiaOnly && rawRecords ? sofiaSources.get(rawRecords) : undefined
      if (!records) {
        records = inArea(rawRecords)
        if (sofiaOnly && rawRecords && Object.isFrozen(rawRecords) && rawRecords.every(Object.isFrozen)) {
          Object.freeze(records); sofiaSources.set(rawRecords, records)
        }
      }
      const serviceMatches = new Map()
      const complete = async () => {
        let { partners, partial, snapshotCurrent } = await inventory
        let result = discoverySuggestions({ catalogue: records, partners }, input, { now: now(), serviceMatches })
        const finalists = result.groups.flatMap(group => group.items)
        const ids = finalists.filter(item => item.source === 'gorez').map(item => item.id)
        const categoryIds = new Set([...finalists, ...result.alternatives].filter(item => item.kind === 'category').map(item => item.category))
        // Service/category evidence also needs validation. Reserve the emitted
        // business finalists before filling the small bound with that evidence.
        const serviceEvidence = result.groups.find(group => group.kind === 'service')?.items.map(item => createServiceEvidenceMatcher(item.query)) || []
        const evidenceIds = partners.filter(row => visiblePublicServices(row).some(service =>
          categoryIds.has(service.category || identifySearchService(service.name)?.category)
          || serviceEvidence.some(matches => matches(`${service.name} ${service.description || ''}`))))
          .map(row => row.id)
        const candidates = [...new Set([...ids, ...evidenceIds])].slice(0, 24)
        if (candidates.length) {
          if (snapshotCurrent) partners = partners.filter(row => candidates.includes(row.id))
          else try { partners = inArea(await revalidatePartners(candidates)) } catch { partners = []; partial = true }
          result = discoverySuggestions({ catalogue: records, partners }, input, { now: now(), serviceMatches })
        } else if (partners.length) {
          // Don't retain a category solely on an unvalidated cached partner.
          result = discoverySuggestions({ catalogue: records, partners: [] }, input, { now: now(), serviceMatches })
        }
        return { ...result, partial }
      }
      if (request.headers.get('accept')?.split(',').some(type => type.trim().toLowerCase() === DISCOVERY_SUGGESTION_STREAM_TYPE))
        return streamSuggestions(() => discoverySuggestions({ catalogue: records }, input, { now: now(), cataloguePreview: true, serviceMatches }), complete)
      return reply(await complete())
    } catch (error) {
      return reply({ error: { code: error?.name === 'ZodError' || error instanceof SyntaxError ? 'VALIDATION_ERROR' : 'SUGGESTIONS_UNAVAILABLE' } }, error?.name === 'ZodError' || error instanceof SyntaxError ? 422 : 503)
    }
  }
}
