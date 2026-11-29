import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { createClient } from '@supabase/supabase-js'
import { HOME_CATEGORY_IDS, HOME_DISCOVERY_COPY, homeCategories, homeFilterCount, defaultHomeFilters, applyHomeFilters, homeBusinessDistance, homeBusinessPhoto, homeBusinesses } from '../lib/discovery/home.mjs'
import { CATEGORY_IDS } from '../lib/discovery/categories.mjs'
import { discoveryCategorySelection, discoverySearchInput } from '../lib/discovery/search-ui.mjs'
import { discoveryRequestSchema, parseIntent } from '../lib/discovery/intent.mjs'
import { readDirectoryRows, directoryCoordinates } from '../lib/public-directory.mjs'
import { bookingAction } from '../lib/booking-mode.mjs'
import { DateTime } from 'luxon'
import { containDialogTab } from '../lib/dialog-focus.mjs'
import { DISCOVERY_COPY } from '../lib/discovery/copy.mjs'
import { REFINED_CATEGORY_IDS, REFINEMENT_NEW_MEDIA, CAR_WASH_REFINEMENT_NEW_MEDIA } from './discovery-refinement-20261122-scope.mjs'

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const revisedCategoryIds = new Set([...REFINED_CATEGORY_IDS, 'car_wash'])
const origin = { latitude: 42.6627, longitude: 23.2849, consent: true }
const business = (patch = {}) => ({ id: 'public-fixture', slug: 'public-fixture', name: 'Local Fixture', city_ekatte: '68134', neighborhood: 'Манастирски ливади', industry: 'beauty', booking_mode: 'gorez', services: [{ id: 's', name: 'Маникюр', active: true, price: 25, duration_min: 45 }], coordinates: { ...origin }, photos: [], ...patch })

test('homepage uses the exact bilingual heading and truthful browsing title', () => {
  assert.equal(HOME_DISCOVERY_COPY.bg.title, 'Намери услуга. Запази час.')
  assert.equal(HOME_DISCOVERY_COPY.en.title, 'Find a service. Book a time.')
  assert.equal(HOME_DISCOVERY_COPY.bg.explore, 'Разгледай бизнеси')
  assert.equal(HOME_DISCOVERY_COPY.en.explore, 'Explore Businesses')
  for (const key of Object.keys(HOME_DISCOVERY_COPY.bg)) assert.ok(HOME_DISCOVERY_COPY.en[key], key)
})
test('every thumbnail maps exactly to an existing taxonomy id and usable BG/EN category selection', () => {
  assert.deepEqual([...HOME_CATEGORY_IDS].sort(), [...CATEGORY_IDS].sort())
  assert.equal(new Set(HOME_CATEGORY_IDS).size, HOME_CATEGORY_IDS.length)
  for (const locale of ['bg', 'en']) for (const category of homeCategories(locale)) {
    assert.ok(category.label); assert.equal(discoveryCategorySelection('', category.id, locale).category, category.id)
    assert.ok(discoveryRequestSchema.safeParse(discoverySearchInput(discoveryCategorySelection('', category.id, locale))).success)
    const refined = revisedCategoryIds.has(category.id)
    const version = category.id === 'car_wash' ? 5 : category.id === 'other' ? 4 : refined ? 3 : 2
    assert.equal(category.photo, `/category-photos/${category.id}-v${version}.webp`)
    assert.equal(category.photo2x, `/category-photos/${category.id}-2x-v${version}.webp`)
    assert.equal(category.photoLarge, refined ? `/category-photos/${category.id}-large-v${version}.webp` : undefined)
    assert.equal(category.photoHeight, category.id === 'beauty' ? 360 : undefined)
    assert.equal(category.photoPosition, category.id === 'beauty' ? '50% 0%' : undefined)
  }
})
test('homepage prioritizes Sports, Lessons, Home, Auto repair and Car wash while keeping every remaining category in its original relative order', () => {
  const original = ['hair', 'nails', 'beauty', 'barber', 'auto_repair', 'car_wash', 'fitness', 'education', 'pets', 'home_services', 'health', 'consulting', 'detailing', 'other']
  const priority = ['fitness', 'education', 'home_services', 'auto_repair', 'car_wash']
  assert.deepEqual(HOME_CATEGORY_IDS.slice(0, priority.length), priority)
  assert.deepEqual(HOME_CATEGORY_IDS.slice(priority.length), original.filter(id => !priority.includes(id)))
  assert.equal(new Set(HOME_CATEGORY_IDS).size, 14)
  assert.deepEqual([...HOME_CATEGORY_IDS].sort(), [...original].sort())
  for (const locale of ['bg', 'en']) assert.deepEqual(homeCategories(locale).map(category => category.id), HOME_CATEGORY_IDS)
})
test('all fourteen historical owner attachments are preserved alongside the explicitly approved 2026-11-22 replacements', async () => {
  const manifest = JSON.parse(await read('docs/homepage-category-photos-2026-11-04.json'))
  const own = manifest.assets.filter(row => row.origin !== 'generated')
  assert.equal(own.length, 14); assert.equal(new Set(own.map(row => row.source)).size, 14)
  assert.match(manifest.mode, /Owner-supplied/)
  const sourceGroups = new Set(own.map(row => row.source.split('/')[0]))
  assert.deepEqual([...sourceGroups].sort(), ['B155FE42-F514-478B-B522-304A41594CED', 'BECF761C-5CAF-4865-95F6-C7A7D56354BD', 'D914A4EC-9A84-4943-A760-068512CDA293'])
  assert.equal(manifest.assets.find(row => row.id === 'fitness').source, 'D914A4EC-9A84-4943-A760-068512CDA293/8-Photo-8.jpg')
  assert.equal(manifest.assets.find(row => row.id === 'home_services').source, 'B155FE42-F514-478B-B522-304A41594CED/1-Photo-1.jpg')
  assert.equal(manifest.assets.find(row => row.id === 'health').source, 'B155FE42-F514-478B-B522-304A41594CED/3-Photo-3.jpg')
  const finalCarWashFiles = new Set(CAR_WASH_REFINEMENT_NEW_MEDIA.map(path => path.split('/').at(-1)))
  assert.ok((await readdir(new URL('../public/category-photos/', import.meta.url))).every(name => /-v[234]\.webp$/.test(name) || finalCarWashFiles.has(name)), 'only the three final car-wash v5 siblings may extend historical version names')
  const other = manifest.assets.find(row => row.id === 'other')
  assert.equal(other.origin, undefined); assert.equal(other.source, 'BECF761C-5CAF-4865-95F6-C7A7D56354BD/1-Photo-1.jpg')
  assert.notEqual(other.source, manifest.assets.find(row => row.id === 'consulting').source)
})
test('the first three generated scenes and selected real Beauty photo retain their original provenance/ratios while the other nine mappings stay unchanged', async () => {
  const manifest = JSON.parse(await read('docs/category-photo-refinement-20261122.json'))
  assert.equal(manifest.date, '2026-11-22')
  assert.match(manifest.mode, /[Bb]uilt-in imagegen/)
  assert.match(manifest.usage, /not photographs of actual partner/)
  assert.match(manifest.usage, /(?:Never|Do not) assign these images to partner galleries or row\.photos/)
  assert.deepEqual(manifest.assets.map(asset => asset.id).sort(), [...REFINED_CATEGORY_IDS].sort())
  assert.deepEqual(manifest.assets.flatMap(asset => asset.files.map(file => file.file)).sort(), [...REFINEMENT_NEW_MEDIA].sort())
  let total = 0
  for (const asset of manifest.assets) {
    if (asset.id === 'beauty') {
      assert.equal(asset.origin, 'stock_photo', 'the real selected photograph must not be labelled generated')
      assert.equal(asset.author, 'George Milton')
      assert.equal(asset.photoUrl, 'https://www.pexels.com/photo/anonymous-young-female-visagiste-applying-blush-on-cheeks-of-customer-6953629/')
      assert.match(asset.downloadUrl, /^https:\/\/images\.pexels\.com\/photos\/6953629\/pexels-photo-6953629\.jpeg\?/)
      assert.equal(asset.license, 'Pexels License')
      assert.equal(asset.licenseUrl, 'https://www.pexels.com/license/')
      assert.equal(asset.licenseReviewed, '2026-11-22')
      assert.match(asset.ownerSelection, /Option\s*4/i)
      assert.equal(asset.prompt, null, 'a real stock photograph has no generation prompt')
    } else {
      assert.equal(asset.origin, 'generated')
      assert.ok(asset.prompt.length > 100, `${asset.id}: retain the actual production prompt`)
    }
    assert.match(asset.sourceSha256, /^[a-f0-9]{64}$/)
    assert.equal(asset.files.length, 3)
    for (const [index, entry] of asset.files.entries()) {
      const size = [160, 240, 640][index]
      const height = asset.id === 'beauty' ? size * 1.5 : size
      assert.equal(entry.width, size); assert.equal(entry.height, height)
      const bytes = await readFile(new URL('../' + entry.file, import.meta.url))
      assert.equal(bytes.length, entry.bytes)
      assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256)
      const image = await sharp(bytes).metadata()
      assert.equal(image.format, 'webp'); assert.equal(image.width, size); assert.equal(image.height, height)
      assert.equal(image.exif, undefined); assert.equal(image.xmp, undefined)
      assert.ok(bytes.length < (size === 640 ? 160000 : 30000), `${entry.file}: bounded local tile payload`)
      total += bytes.length
    }
  }
  assert.ok(total < 600000, `all twelve new category variants remain under 600 kB: ${total}`)
  const original = execFileSync('git', ['show', '4be84916a4e2699e00e73243208c88f5aab1aae7:lib/discovery/home.mjs'], { cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8' })
  const replaceCategoryPresentation = source => source
    .replace(/export function homeCategories\(locale = 'bg'\) \{[\s\S]*?\n\}/, 'CATEGORY_PRESENTATION')
    .replace(/export const HOME_CATEGORY_IDS = Object\.freeze\(\[[^\n]+\]\)/, 'CATEGORY_DISPLAY_ORDER')
  assert.equal(replaceCategoryPresentation(await read('lib/discovery/home.mjs')), replaceCategoryPresentation(original), 'category imagery cannot change home data, location, filtering, search or pricing functions')
  for (const category of homeCategories()) if (!revisedCategoryIds.has(category.id)) {
    const version = category.id === 'other' ? 4 : 2
    assert.equal(category.photo, `/category-photos/${category.id}-v${version}.webp`)
    assert.equal(category.photo2x, `/category-photos/${category.id}-2x-v${version}.webp`)
    assert.equal(category.photoLarge, undefined)
  }
})
test('all photographic thumbnails have fixed responsive sizes, stripped metadata and a bounded payload', async () => {
  let total = 0
  for (const category of homeCategories()) for (const [src, size] of [[category.photo, 160], [category.photo2x, 240]]) {
    const path = new URL(`../public${src}`, import.meta.url), metadata = await sharp(path.pathname).metadata()
    assert.equal(metadata.format, 'webp'); assert.equal(metadata.width, size); assert.equal(metadata.height, category.id === 'beauty' ? size * 1.5 : size)
    assert.equal(metadata.exif, undefined); assert.equal(metadata.xmp, undefined)
    const bytes = (await stat(path)).size; total += bytes; assert.ok(bytes < 30000)
  }
  assert.ok(total < 300000, `thumbnail total: ${total}`)
})
test('filters default to Sofia and 2 km, expose honest active counts and reset without clearing natural language', () => {
  const defaults = defaultHomeFilters(), current = { ...defaults, query: 'Маникюр утре след 13:00 ч.', coordinates: origin, cityWasChosen: true }
  assert.equal(homeFilterCount(defaults), 0)
  assert.equal(homeFilterCount({ cityCode: '56784', neighborhood: 'Център', category: 'nails', radiusKm: 1 }), 4)
  const reset = applyHomeFilters(current, { ...defaults, reset: true })
  assert.equal(reset.radiusKm, 2); assert.equal(reset.cityCode, '68134'); assert.equal(reset.coordinates, null)
  assert.equal(reset.cityWasChosen, false); assert.equal(reset.query, current.query)
})
test('filter application carries only supported choices and choosing a city leaves nearby mode', () => {
  const next = applyHomeFilters({ query: 'test', category: '', cityCode: '68134', cityWasChosen: false, coordinates: origin }, { cityCode: '56784', neighborhood: '', category: 'auto_repair', radiusKm: 1 }, 'bg')
  assert.equal(next.query, 'Автосервиз'); assert.equal(next.coordinates, null); assert.equal(next.cityWasChosen, true)
  assert.equal(discoverySearchInput(next).cityCode, '56784')
  const invalid = applyHomeFilters({ query: 'test' }, { cityCode: 'not-a-city', category: '__proto__', radiusKm: 10000 })
  assert.equal(invalid.cityCode, '68134'); assert.equal(invalid.category, ''); assert.equal(invalid.radiusKm, 2)
})
test('nearby filter changes preserve the authorized origin without adding a city or stale quarter', () => {
  const next = applyHomeFilters({ query: 'Маникюр', coordinates: origin, cityCode: '68134', cityWasChosen: false }, { cityCode: '', neighborhood: 'Стар квартал', category: '', radiusKm: 1 })
  assert.deepEqual(next.coordinates, origin); assert.equal(next.neighborhood, ''); assert.equal(next.radiusKm, 1)
  const request = discoverySearchInput(next)
  assert.deepEqual(request.coordinates, origin); assert.equal(request.cityCode, undefined); assert.equal(request.neighborhood, undefined)
})
test('opening and applying filters cannot replace an ambiguous typed city with a fabricated manual choice', () => {
  const next = applyHomeFilters({ query: 'Маникюр в София и Пловдив', category: '', coordinates: null, cityCode: '68134', cityWasChosen: false }, { cityCode: '', neighborhood: '', category: '', radiusKm: 2 })
  assert.equal(next.cityCode, ''); assert.equal(next.cityWasChosen, false); assert.equal(next.coordinates, null)
  const intent = parseIntent(discoveryRequestSchema.parse(discoverySearchInput(next)), DateTime.fromISO('2026-11-04T10:00:00Z'))
  assert.equal(intent.clarification.field, 'city')
})
test('natural-language dates, time, locale and API validation still use the existing parser', () => {
  const now = DateTime.fromISO('2026-11-04T10:00:00Z')
  for (const query of ['Маникюр утре след 13:00 ч.', 'Manicure tomorrow after 1 PM']) {
    const intent = parseIntent(discoveryRequestSchema.parse(discoverySearchInput({ query })), now)
    assert.equal(intent.category, 'nails'); assert.equal(intent.date, '2026-11-05'); assert.equal(intent.timeFrom, '13:00')
  }
})
test('the default carousel includes only public businesses from the established city and does not invent distances', () => {
  const rows = homeBusinesses([business(), business({ id: 'elsewhere', city_ekatte: '56784' }), business({ id: 'inactive', active: false }), business({ id: 'pending', platform_status: 'pending' }), business({ id: 'unsafe', slug: '../private' })])
  assert.equal(rows.length, 1); assert.equal(rows[0].distanceKm, null)
  assert.equal(homeBusinessDistance(business(), null), null); assert.equal(homeBusinessDistance(business(), { ...origin, consent: false }), null)
})
test('nearby carousel respects actual 2 km / 1 km constraints, nearest-first order and unknown-point exclusion', () => {
  const far = business({ id: 'far', coordinates: { latitude: origin.latitude + .025, longitude: origin.longitude } })
  const middle = business({ id: 'middle', coordinates: { latitude: origin.latitude + .014, longitude: origin.longitude } })
  const near = business({ id: 'near', coordinates: { latitude: origin.latitude + .002, longitude: origin.longitude } })
  const rows = [far, middle, business({ id: 'unknown', coordinates: null }), near]
  assert.deepEqual(homeBusinesses(rows, { coordinates: origin }).map(row => row.id), ['near', 'middle'])
  assert.deepEqual(homeBusinesses(rows, { coordinates: origin, radiusKm: 1 }).map(row => row.id), ['near'])
  assert.ok(homeBusinesses(rows, { coordinates: origin })[0].distanceKm > 0)
})
test('manual quarter and service constraints cannot be overridden for partner visibility', () => {
  const vruhbnitsa = business({ id: 'elsewhere', neighborhood: 'Връбница' })
  const wrongService = business({ id: 'wrong', services: [{ id: 'b', name: 'Оформяне на брада', active: true }] })
  assert.deepEqual(homeBusinesses([vruhbnitsa, wrongService, business()], { neighborhood: 'Манастирски ливади', category: 'nails' }).map(row => row.id), ['public-fixture'])
})
test('carousel limits are bounded and alphabetical browsing never fabricates popularity or ratings', () => {
  const rows = Array.from({ length: 30 }, (_, i) => business({ id: `id-${i}`, name: `Business ${String(i).padStart(2, '0')}` }))
  const result = homeBusinesses(rows.reverse(), { limit: 500 })
  assert.equal(result.length, 12); assert.equal(result[0].name, 'Business 00')
  assert.equal(result[0].rating, undefined); assert.equal(result[0].popularityScore, undefined)
})
test('business photographs accept only actual public media paths, never generic category art or copied Google photos', () => {
  const photo = src => homeBusinessPhoto(business({ photos: [{ src }] }))
  assert.ok(photo('/businesses/vesi-studio/interior-20261026.webp'))
  assert.ok(photo('/api/business-media/11111111-1111-4111-8111-111111111111'))
  for (const src of ['/category-photos/hair-v2.webp', '/category-art/hair-v1.webp', 'https://maps.googleapis.com/photo', 'https://example.com/a.jpg', 'javascript:alert(1)']) assert.equal(photo(src), null)
})
test('the directory exposes only valid public coordinate pairs, not guessed locations or null-as-zero coercion', () => {
  assert.equal(directoryCoordinates(origin), null)
  assert.deepEqual(directoryCoordinates(verifiedNativeFixture({ city_ekatte: '68134' }, origin)), { latitude: origin.latitude, longitude: origin.longitude })
  for (const row of [{}, { latitude: null, longitude: null }, { latitude: 42, longitude: null }, { latitude: '42', longitude: '23' }, { latitude: Infinity, longitude: 23 }, { latitude: 91, longitude: 23 }]) assert.equal(directoryCoordinates(row), null)
})
test('public directory selects explicit map and booking contact fields, retaining publication filters and rate-safe own-data reads', async () => {
  let called
  const db = createClient('https://project.example.com', 'test-public-fixture', { global: { fetch: async (url, init) => { called = new URL(url); return Response.json([], { headers: { 'Content-Range': '0-0/0' } }) } } })
  assert.deepEqual(await readDirectoryRows(db), [])
  const fields = called.searchParams.get('select')
  assert.match(fields, /latitude:public_profile->latitude,longitude:public_profile->longitude/)
  assert.match(fields, /(?:^|,)booking_phones:public_profile->booking_phones,/)
  const remaining = fields.replace('latitude:public_profile->latitude,longitude:public_profile->longitude,location_kind:public_profile->>location_kind,', '')
    .replace('booking_phones:public_profile->booking_phones,', '')
  assert.doesNotMatch(remaining, /public_profile|owner_id|contact_email|customers|appointments|token/)
  assert.equal(called.searchParams.get('active'), 'eq.true'); assert.equal(called.searchParams.get('platform_status'), 'eq.enabled')
})
test('both partner booking modes retain fixed first-party entry points and current booking revalidation', () => {
  assert.equal(bookingAction(business(), 'en').href, '/book/public-fixture?lang=en')
  assert.equal(bookingAction(business({ booking_mode: 'external' }), 'bg').href, '/out/business/public-fixture?lang=bg')
})
test('homepage preserves the search panel and mounts persistent inline choices and summary before always-visible results', async () => {
  const home = await read('components/home-page.js'), search = await read('components/discovery-search.js')
  assert.match(home, /accountDeleted=\{accountDeleted\} home directoryData=/)
  assert.match(search, /home \? homeCopy\.title : copy\.title/)
  assert.match(search, /!compact && !home && <DiscoveryRouteArt/)
  assert.doesNotMatch(search, /className="discovery-partner-entry"/)
  let previous = search.indexOf('</SearchPanel>')
  for (const component of ['<InlineCategoryGrid', '<DiscoverySubcategories inline', '<InlineDiscoverySummary', '<DiscoveryHomeBusinesses']) {
    const index = search.indexOf(component)
    assert.ok(index > previous, `${component} follows the preceding inline level`)
    previous = index
  }
  assert.match(search, /home && !compact && <InlineCategoryGrid/)
  assert.match(search, /const inlinePanelOpen = Boolean\(category\)/)
  assert.match(search, /home && !compact && <InlineDiscoveryPanel open=\{inlinePanelOpen\}>\{inlinePanelOpen \? <DiscoverySubcategories inline/)
  assert.match(search, /const inlineOptions = subcategoryOptions\.filter\(item => item.category === category && item.count > 0\)/)
  assert.match(search, /options=\{inlineOptions\}/)
  assert.match(search, /home && !compact && <InlineDiscoverySummary/)
  assert.match(search, /!compact && <DiscoveryHomeBusinesses/)
  assert.doesNotMatch(search, /GuidedServiceDiscovery|guideStage/)
  assert.doesNotMatch(search, /<DiscoveryHomeRail/)
  assert.equal((search.match(/<DiscoveryHomeBusinesses /g) || []).length, 1)
  assert.doesNotMatch(search, /className="discovery-results"|className="discovery-understood"|className="discovery-source-tabs"/)
  assert.match(search, /!compact && !home && <DiscoverySubcategories/)
  assert.doesNotMatch(search, /DiscoveryHomeBottom/)
})
test('folded-map toggle requests permission only explicitly, exposes actual on/off state and ignores stale grants', async () => {
  const search = await read('components/discovery-search.js')
  assert.match(search, /aria-haspopup="dialog" aria-expanded=\{filtersOpen\}/)
  assert.match(search, /aria-label=\{homeCopy.location\}/)
  assert.match(search, /home-inline-location[^\n]*aria-pressed=\{locationEnabled\}[^\n]*<Icon name="map"/)
  assert.match(search, /if \(freshDiscoveryLocation\(activePoint\)\) \{[\s\S]*?locationVersion.current\+\+[\s\S]*?setCoordinates\(null\)[\s\S]*?return null/)
  assert.match(search, /useState\(Boolean\(initialCoordinates\)\)/)
  assert.doesNotMatch(search, /locate\(\{ automatic: true, searchAfter: false \}\)/)
  assert.match(search, /onSubmit=\{submit\}/); assert.match(search, /type="submit"/)
  assert.match(search, /if \(canDiscover\(\)\) execute\(payload\(\{ coordinates: position, neighborhood: '' \}\)\)/)
  assert.match(search, /350/); assert.match(search, /controller\.current\?\.abort\(\)/)
  assert.doesNotMatch(search, /watchPosition|localStorage|sessionStorage/)
})
test('turning location off removes coordinates and expansion while retaining the chosen city and service', () => {
  const current = { query: 'Маникюр утре след 13:00 ч.', category: 'nails', locale: 'bg', cityCode: '56784', cityWasChosen: true, coordinates: origin, neighborhood: '', radiusKm: 2, expandNearby: true }
  const enabled = discoverySearchInput(current)
  assert.deepEqual(enabled.coordinates, origin); assert.equal(enabled.expandNearby, true); assert.equal(enabled.cityCode, undefined)
  const disabled = discoverySearchInput({ ...current, coordinates: null, neighborhood: '' })
  assert.equal(disabled.coordinates, undefined); assert.equal(disabled.expandNearby, undefined)
  assert.equal(disabled.cityCode, '56784'); assert.equal(disabled.category, 'nails'); assert.equal(disabled.radiusKm, 2)
  assert.equal(disabled.query, current.query); assert.equal(disabled.locale, current.locale)
  assert.deepEqual(homeBusinesses([business()], { coordinates: null })[0].distanceKm, null)
})
test('the short bilingual placeholder is legible and no applied-options summary appears above the bar', async () => {
  const search = await read('components/discovery-search.js'), css = await read('app/discovery-home.css'), icons = await read('components/icon.js')
  assert.equal(DISCOVERY_COPY.bg.placeholder, 'Пиши тук…'); assert.equal(DISCOVERY_COPY.en.placeholder, 'Type here…')
  assert.match(search, /placeholder=\{copy.placeholder\}/)
  assert.doesNotMatch(search + css, /home-search-origin|home-location-ready/)
  assert.match(search, /title=\{locating \? copy.locating : locationAction\}/)
  assert.match(css, /\.home-inline-location\.is-active \{[^}]*color: #17683f/)
  assert.match(icons, /map: <>[\s\S]*?fill="currentColor" stroke="none"/)
  for (const locale of ['bg', 'en']) for (const key of ['location', 'locationOn', 'locationOff', 'locationEnabled', 'locationDisabled']) assert.ok(HOME_DISCOVERY_COPY[locale][key])
})
test('filter sheet uses native modal focus/keyboard semantics, explicit apply/reset and no network calls', async () => {
  const sheet = await read('components/discovery-filter-sheet.js')
  assert.match(sheet, /node.showModal\(\)/); assert.match(sheet, /onCancel=\{onClose\}/)
  assert.match(sheet, /triggerRef.current\?\.focus/); assert.match(sheet, /aria-labelledby=/)
  assert.match(sheet, /onKeyDown=\{event => containDialogTab/)
  assert.match(sheet, /defaultHomeFilters\(\)/); assert.match(sheet, /onApply\(draft\)/)
  for (const field of ['cityCode', 'neighborhood', 'category', 'radiusKm']) assert.match(sheet, new RegExp(`draft\\.${field}`))
  assert.doesNotMatch(sheet, /fetch\(|google|geolocation|trackProductEvent/)
})
test('dialog Tab cycling covers forward/backward boundaries, hidden fields and WebKit button skipping', () => {
  const focused = [], field = (name, visible = true) => ({ name, tabIndex: 0, getClientRects: () => visible ? [{}] : [], focus: () => focused.push(name) })
  const close = field('close'), city = field('city'), hidden = field('hidden', false), apply = field('apply')
  const dialog = { querySelectorAll: () => [close, city, hidden, apply], ownerDocument: { activeElement: apply }, focus: () => focused.push('dialog') }
  let prevented = 0
  const event = { key: 'Tab', shiftKey: false, preventDefault: () => prevented++ }
  assert.equal(containDialogTab(event, dialog), true); assert.deepEqual(focused, ['close'])
  dialog.ownerDocument.activeElement = close
  containDialogTab({ ...event, shiftKey: true }, dialog); assert.equal(focused.at(-1), 'apply')
  dialog.ownerDocument.activeElement = city
  containDialogTab(event, dialog); assert.equal(focused.at(-1), 'apply')
  assert.equal(containDialogTab({ ...event, key: 'Escape' }, dialog), false)
  assert.equal(prevented, 3)
})
test('legacy carousels retain accessible controls while the homepage mounts the complete photographic inline grid', async () => {
  const rail = await read('components/discovery-home-rail.js'), css = await read('app/discovery-home.css'), search = await read('components/discovery-search.js'), grid = await read('components/inline-category-grid.js')
  assert.match(rail, /node\.scrollTo\(\{ left: railScrollTarget\(node, direction\)/); assert.match(rail, /aria-controls=\{id\}/); assert.match(rail, /tabIndex=\{0\}/)
  assert.match(rail, /prefers-reduced-motion/); assert.doesNotMatch(rail, /setInterval|fetch\(|cloneNode/)
  assert.match(css, /overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-inline: contain/)
  assert.match(css, /\.home-discovery-rail > li \{[^}]*scroll-snap-align: start/)
  assert.match(search, /home && !compact && <InlineCategoryGrid/)
  assert.doesNotMatch(search, /<DiscoveryHomeRail/)
  assert.match(grid, /homeCategories\(language\)\.map\(\(item, index\) =>/)
  assert.match(grid, /<img className="inline-category-photo"[^\n]*loading=\{priority \? 'eager' : 'lazy'\}/)
  assert.doesNotMatch(grid, /\.slice\(|overflow|showMore|fetch\(|requestDiscoveryLocation/)
})
test('the single browse rail uses actual photos and only server-budgeted Google plans; compact previews omit reviews', async () => {
  const browse = await read('components/discovery-home-browse.js'), card = await read('components/discovery-business-card.js')
  assert.match(browse, /useDirectory/); assert.match(card, /homeBusinessPhoto\(row\)/)
  assert.match(card, /loading="lazy"/)
  assert.match(card, /<DiscoveryDistanceBadge origin=\{distanceOrigin\} destination=\{row.coordinates\}/)
  assert.doesNotMatch(card, /useBusinessReviews|PartnerRailReviews|home-business-reviews/)
  assert.match(await read('components/public-booking-page.js'), /<BusinessReviews reviews=\{reviews\}/)
  assert.match(card, /const actions = \(business = row\) =>/)
  assert.match(card, /OutboundBookingButton business=\{business\}/)
  assert.match(browse, /google\(result\?\.external, 'near-google'\)/)
  assert.doesNotMatch(browse, /fetch\(|googleapis|Most Popular|Най-популярни/)
})
test('the bottom section follows discovery content with the existing locale-aware partner and onboarding routes', async () => {
  const browse = await read('components/discovery-home-browse.js')
  assert.match(browse, /home-discovery-bottom/)
  assert.match(browse, /href=\{`\/partners\?lang=\$\{locale\}`\}/)
  assert.match(browse, /href=\{`\/for-businesses\?lang=\$\{locale\}`\}/)
  assert.equal(HOME_DISCOVERY_COPY.bg.register, 'Регистрирай бизнеса си безплатно')
})
test('development fixture cannot publish fictional businesses, locations or bookings', async () => {
  const page = await read('app/dev/homepage/page.js'), fixture = await read('app/dev/homepage/preview.js')
  assert.match(page, /process.env.NODE_ENV !== 'development' \|\| !discoveryConfig\(process.env\).devMock\) notFound\(\)/)
  assert.match(fixture, /home preview directoryData=/); assert.match(fixture, /ЛОКАЛЕН ПРЕГЛЕД/)
  assert.doesNotMatch(fixture, /fetch\(|\.from\(|signIn|GoogleDiscoveryList|trackProductEvent/)
})
import { verifiedNativeFixture } from './helpers/verified-native-location.mjs'
