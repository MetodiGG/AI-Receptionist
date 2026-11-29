import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import receipt from './fixtures/business-signup-hours-approval.json' with { type: 'json' }
import { searchLocationContactPriorSource } from './search-location-contact-scope.mjs'

export const SIGNUP_HOURS_BASE = '046bf8b56d263ebcdba3c5e0242dbde628b0c0c6'
export const SIGNUP_HOURS_CHANGED = Object.freeze([
  'AGENTS.md',
  'app/business-signup-refresh.css',
  'components/booking-mode-fields.js',
  'components/business-onboarding.js',
  'components/business-setup.js',
])
export const SIGNUP_HOURS_ADDED = Object.freeze([
  'app/api/public/signup-service-suggestions/route.js',
  'components/signup-service-suggestions.js',
  'components/signup-weekly-hours.js',
  'lib/signup-phone.mjs',
  'lib/signup-service-catalogue.mjs',
  'lib/signup-weekly-hours.mjs',
])

const cwd = new URL('../', import.meta.url)
const changed = new Set(SIGNUP_HOURS_CHANGED), added = new Set(SIGNUP_HOURS_ADDED)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const digest = /^[a-f0-9]{64}$/u
const authorizedEpoch = receipt.baseline === SIGNUP_HOURS_BASE
const predecessors = new Map()

function matchesFile(path, expected) {
  if (!authorizedEpoch || typeof expected !== 'string' || !digest.test(expected)) return false
  try {
    const file = new URL(path, cwd), stat = lstatSync(file)
    return stat.isFile() && !(stat.mode & 0o111) && hash(searchLocationContactPriorSource(path, readFileSync(file))) === expected
  } catch { return false }
}

export const businessSignupHoursAllowsFileChange = path => changed.has(path) && Object.hasOwn(receipt.changed, path) && matchesFile(path, receipt.changed[path].after)
export const businessSignupHoursAllowsNewFile = path => added.has(path) && Object.hasOwn(receipt.added, path) && matchesFile(path, receipt.added[path])
export const businessSignupHoursAllowsPath = path => businessSignupHoursAllowsFileChange(path) || businessSignupHoursAllowsNewFile(path)

// Test-only history replay. Both the supplied bytes and the on-disk bytes/mode
// must match this exact successor; the predecessor is loaded from the pinned Git tree.
export function businessSignupHoursPriorSource(path, source) {
  source = searchLocationContactPriorSource(path, source)
  if (!businessSignupHoursAllowsFileChange(path)) return source
  const { before, after } = receipt.changed[path]
  if (typeof before !== 'string' || !digest.test(before) || hash(source) !== after) return source
  if (!predecessors.has(path)) {
    const original = execFileSync('git', ['show', SIGNUP_HOURS_BASE + ':' + path], { cwd, maxBuffer: 5 * 1024 * 1024 })
    if (hash(original) !== before) throw Error('Signup working hours predecessor differs from the pinned receipt: ' + path)
    predecessors.set(path, original)
  }
  const original = predecessors.get(path)
  return typeof source === 'string' ? original.toString('utf8') : Buffer.from(original)
}

export function businessSignupHoursPredecessorMatches(path, snapshot) {
  if (!businessSignupHoursAllowsFileChange(path)) return false
  try {
    const current = searchLocationContactPriorSource(path, readFileSync(new URL(path, cwd)))
    const before = businessSignupHoursPriorSource(path, current)
    return !before.equals(current) && before.equals(execFileSync('git', ['show', snapshot + ':' + path], { cwd }))
  } catch { return false }
}
