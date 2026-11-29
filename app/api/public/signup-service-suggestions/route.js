import 'server-only'
import { PUBLIC_CATALOGUE } from '../../../../lib/discovery/public-catalogue.mjs'
import { readPublishedSearchCandidates, readPublishedSuggestionInventory } from '../../../../lib/discovery/public-search-inventory.mjs'
import { consumeRateLimit } from '../../../../lib/rate-limit'
import { createSignupServiceSuggestionsHandler } from '../../../../lib/signup-service-catalogue.mjs'
import { SOFIA_CITY_CODE } from '../../../../lib/sofia-location-scope.mjs'
import { getSupabaseAdmin } from '../../../../lib/supabase-admin'

export const runtime = 'nodejs'

export const POST = createSignupServiceSuggestionsHandler({
  catalogue: PUBLIC_CATALOGUE,
  development: process.env.NODE_ENV === 'development',
  allowAttempt: request => consumeRateLimit(request, { scope: 'signup-service-suggestions', limit: 120, windowSeconds: 60, includeUserAgent: false }),
  readPartners: () => readPublishedSuggestionInventory(getSupabaseAdmin(), { cityCode: SOFIA_CITY_CODE }),
  verifyPartners: ids => readPublishedSearchCandidates(getSupabaseAdmin(), ids),
})
