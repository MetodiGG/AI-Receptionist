import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import receipt from './fixtures/signup-booking-phones-approval.json' with { type: 'json' }
import { searchLocationContactPriorSource } from './search-location-contact-scope.mjs'

export const SIGNUP_BOOKING_PHONES_BASE = 'a50c524a0eaab5d8b70f3911fc65294f8f5aaa72'
export const SIGNUP_BOOKING_PHONES_RUNTIME = Object.freeze([
  'app/api/owner/public-profile/route.js',
  'app/api/public/businesses/route.js',
  'app/business-signup-refresh.css',
  'components/alternate-booking-phones.js',
  'components/alternate-booking-phones.module.css',
  'components/booking-mode-fields.js',
  'components/business-setup.js',
  'components/discovery-business-details.js',
  'components/public-booking-page.js',
  'lib/booking-mode.mjs',
  'lib/business-application.mjs',
  'lib/business-booking-phones.mjs',
  'lib/business-content.mjs',
  'lib/business-profile.mjs',
  'lib/discovery/internal-search.mjs',
  'lib/discovery/public-details.mjs',
  'lib/discovery/public-search-inventory.mjs',
  'lib/profile-management.mjs',
  'lib/public-booking.js',
  'lib/public-directory.mjs',
  'lib/seo-businesses.js',
  'lib/signup-phone.mjs',
])
const root = new URL('../', import.meta.url)
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const digest = /^[a-f0-9]{64}$/u
const predecessors = new Map()

function exact(path) {
  if (typeof path !== 'string' || (!path.startsWith('tests/') && !SIGNUP_BOOKING_PHONES_RUNTIME.includes(path))) return null
  if (receipt.base !== SIGNUP_BOOKING_PHONES_BASE || !Object.hasOwn(receipt.files, path)) return null
  const entry = receipt.files[path]
  if (!digest.test(entry.after) || !(entry.before === null || digest.test(entry.before))) return null
  try {
    const file = new URL(path, root), stat = lstatSync(file)
    return stat.isFile() && !(stat.mode & 0o111) && sha(searchLocationContactPriorSource(path, readFileSync(file))) === entry.after ? entry : null
  } catch { return null }
}

export const signupBookingPhonesAllowsPath = path => Boolean(exact(path))
export const signupBookingPhonesAllowsNewFile = path => exact(path)?.before === null
export const signupBookingPhonesAllowsFileChange = path => Boolean(exact(path)?.before)

// Test-only history replay: validate the exact successor bytes before rewinding.
export function signupBookingPhonesPriorSource(path, source) {
  source = searchLocationContactPriorSource(path, source)
  const entry = exact(path)
  if (!entry?.before || sha(source) !== entry.after) return source
  if (!predecessors.has(path)) {
    const old = execFileSync('git', ['show', SIGNUP_BOOKING_PHONES_BASE + ':' + path], { cwd: root, maxBuffer: 6 * 1024 * 1024 })
    if (sha(old) !== entry.before) throw Error('Mismatched booking-phone baseline: ' + path)
    predecessors.set(path, old)
  }
  const old = predecessors.get(path)
  return typeof source === 'string' ? old.toString('utf8') : Buffer.from(old)
}
