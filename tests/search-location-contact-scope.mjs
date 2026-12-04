import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import receipt from './fixtures/search-location-contact-approval.json' with { type: 'json' }
import { offerRecheckValidationPriorSource } from './catalogue-offer-recheck-20261204-scope.mjs'

export const SEARCH_LOCATION_CONTACT_BASE = '75908879281528f002dedd33acad23eb5634be50'
export const SEARCH_LOCATION_CONTACT_RUNTIME = Object.freeze([
  'app/api/public/discovery/suggestions/route.js',
  'app/api/public/signup-service-suggestions/route.js',
  'components/business-setup.js',
  'components/discovery-search.js',
  'docs/unique-business-signup-contacts-2026-11-29.md',
  'lib/business-application.mjs',
  'lib/discovery/public-search-inventory.mjs',
  'lib/discovery/search-ui.mjs',
  'lib/discovery/service-lexicon.mjs',
  'lib/discovery/suggestions.mjs',
  'lib/discovery/text-match.mjs',
  'lib/signup-service-catalogue.mjs',
  'scripts/prepare-staging.mjs',
  'supabase/migrations/20261129130000_unique_business_signup_contacts.sql',
])
const root = new URL('../', import.meta.url)
const sha = source => createHash('sha256').update(source).digest('hex')
const digests = /^[a-f0-9]{64}$/
const historical = new Map()

function sealed(path) {
  if (typeof path !== 'string' || (!path.startsWith('tests/') && !SEARCH_LOCATION_CONTACT_RUNTIME.includes(path))) return null
  if (receipt.base !== SEARCH_LOCATION_CONTACT_BASE || !Object.hasOwn(receipt.files, path)) return null
  const entry = receipt.files[path]
  if (!(entry.before === null || digests.test(entry.before)) || !digests.test(entry.after)) return null
  try {
    const file = new URL(path, root), stat = lstatSync(file)
    return stat.isFile() && !(stat.mode & 0o111) && sha(offerRecheckValidationPriorSource(path, readFileSync(file))) === entry.after ? entry : null
  } catch { return null }
}

export const searchLocationContactAllowsPath = path => Boolean(sealed(path))
export const searchLocationContactAllowsNewFile = path => sealed(path)?.before === null
export const searchLocationContactAllowsFileChange = path => Boolean(sealed(path)?.before)

// Preserve earlier single-release assertions without giving their files a
// path-only exemption. Both the disk bytes and the supplied bytes must match.
export function searchLocationContactPriorSource(path, source) {
  source = offerRecheckValidationPriorSource(path, source)
  const entry = sealed(path)
  if (!entry?.before || sha(source) !== entry.after) return source
  if (!historical.has(path)) {
    const old = execFileSync('git', ['show', SEARCH_LOCATION_CONTACT_BASE + ':' + path], { cwd: root, maxBuffer: 6 * 1024 * 1024 })
    if (sha(old) !== entry.before) throw Error('Mismatched search/location/contact baseline: ' + path)
    historical.set(path, old)
  }
  const old = historical.get(path)
  return typeof source === 'string' ? old.toString('utf8') : Buffer.from(old)
}
