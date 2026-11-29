import { discoveryHeaders, sameSiteRequest } from './http.mjs'
import { normalizeInternalBusinesses } from './internal-search.mjs'
import { catalogueDetailsWithServicePhotos } from '../catalogue-service-photo-keys.mjs'
import { approvedCatalogueRecord } from './catalogue-policy.mjs'
import { catalogueIdPattern } from '../catalogue-photo-view.mjs'
import { attachSharedCataloguePhotos } from '../catalogue-shared-covers.mjs'
import { publicPhoneBookingContact, safeBookingUrl } from '../booking-mode.mjs'
import { railPhone } from './rail.mjs'
import { presentPublicBusiness } from '../locale/public-content-server.mjs'
import { findCity } from '../business-location.mjs'
import { catalogueProvenance } from './catalogue-provenance.mjs'
import { cataloguePublicLocation } from './catalogue-public-location.mjs'
import { attachNativeLocationEvidence } from '../native-location-evidence.mjs'
import { publicDetailPhotoPayload } from '../public-detail-photo-payload.mjs'

const businessIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export const PUBLIC_DETAILS_FIELDS = 'id,name,slug,active,platform_status,booking_mode,opening_hours,address,phone,city_ekatte,city,neighborhood,industry,public_profile,website_url,media_gallery_managed,media:business_media(id,staff_id,width,height,alt_text,sort_order,active,curated_src),services(id,name,description,category,price,currency,price_details,duration_min,active),staff(id),workingHours:working_hours(staff_id,weekday,open_time,close_time,break_start,break_end)'

export async function readPublishedPartnerDetails(db, id) {
  const { data, error } = await db.from('businesses').select(PUBLIC_DETAILS_FIELDS)
    .eq('id', id).eq('active', true).eq('platform_status', 'enabled').eq('services.active', true).eq('staff.active', true)
    .limit(500, { referencedTable: 'services' }).limit(40, { referencedTable: 'staff' }).limit(280, { referencedTable: 'workingHours' }).maybeSingle()
  if (error) throw error
  return data ? (await attachNativeLocationEvidence(db, [data]))[0] : null
}

function publicPartner(raw, id) {
  // Recheck publication even if an adapter unexpectedly returns an unfiltered
  // row. Test/suspended accounts and inactive menus/photos never become public.
  if (!raw || raw.id !== id || raw.active !== true || raw.platform_status !== 'enabled') return null
  const normalized = normalizeInternalBusinesses([raw], { browse: true, searchV2: true, requirements: [] }, { detailLimit: 500 })[0]
  if (!normalized) return null
  const { id: businessId, source, slug, booking_mode, name, businessCategory, illustrativeCoverPhotoKey, industry, address, city, cityCode, neighborhood, coordinates, locationVerified, locationStatus, locationBinding, locationKind, photos, hours, details } = normalized
  const bookingContact = publicPhoneBookingContact(raw, { details: true })
  return { id: businessId, source, slug, booking_mode, ...bookingContact, name, businessCategory, illustrativeCoverPhotoKey, industry, address, city, cityCode, neighborhood, coordinates, locationVerified, locationStatus, locationBinding, ...(locationKind ? { locationKind } : {}), photos, hours,
    details: { ...details, sourceUrl: safeBookingUrl(raw.website_url), phone: booking_mode === 'phone' ? bookingContact.phone : railPhone(raw.phone) ? raw.phone : null } }
}

export function createPublicBusinessDetailsHandler(deps) {
  const reply = (body, status = 200, extra = {}) => Response.json(body, { status, headers: { ...discoveryHeaders, ...extra } })
  return async (request, id) => {
    if (!deps.config.enabled || (!catalogueIdPattern.test(id || '') && !businessIdPattern.test(id || ''))) return reply({ error: { code: 'NOT_FOUND' } }, 404)
    if (!sameSiteRequest(request, { development: deps.config.environment === 'development' })) return reply({ error: { code: 'FORBIDDEN' } }, 403)
    try {
      if (!await deps.allowAttempt(request)) return reply({ error: { code: 'RATE_LIMITED' } }, 429, { 'Retry-After': '60' })
      let business
      if (catalogueIdPattern.test(id)) {
        const raw = await deps.findCatalogue(id)
        const now = deps.now?.() ?? Date.now()
        const entry = approvedCatalogueRecord(raw, now)
        if (!entry) return reply({ error: { code: 'NOT_FOUND' } }, 404)
        const row = { id: entry.id, source: 'catalogue', name: entry.name, category: entry.category, businessCategory: entry.category,
          address: entry.address, city: findCity(entry.cityCode)?.name || '', cityCode: entry.cityCode, neighborhood: entry.neighborhood, locationKind: entry.locationKind,
          ...cataloguePublicLocation(entry),
          website: entry.website, phone: entry.phone,
          ...(entry.verification.sourceKind ? { provenance: catalogueProvenance(entry) } : {}),
          booking: { ...entry.booking, verified: true, checkedOn: entry.verification.checkedOn, validUntil: entry.verification.validUntil },
          photo: entry.photo ? { src: entry.photo.src, alt: entry.photo.alt } : null,
          details: { ...catalogueDetailsWithServicePhotos(entry, now), phone: entry.phone } }
        // One batched photo metadata read, once on open. Storage failure must
        // not make an otherwise verified service menu unavailable.
        let photos = []
        try { photos = await deps.readCataloguePhotos?.([id]) || [] } catch { /* rights-checked static fallback only */ }
        business = attachSharedCataloguePhotos([row], photos)[0]
      } else business = publicPartner(await deps.readPartner(id), id)
      if (!business) return reply({ error: { code: 'NOT_FOUND' } }, 404)
      const presented = presentPublicBusiness(business)
      // Opt-in preserves compatibility for other callers. This uses the same
      // approved menu and gallery; it does not add a provider or another read.
      const includePhotos = new URL(request.url).searchParams.get('photos') === '1'
      return reply({ business: includePhotos ? { ...presented, detailServicePhotos: publicDetailPhotoPayload(presented) } : presented })
    } catch { return reply({ error: { code: 'DETAILS_UNAVAILABLE' } }, 503) }
  }
}
