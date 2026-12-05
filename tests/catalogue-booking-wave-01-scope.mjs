import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import receipt from './fixtures/catalogue-booking-wave-01-scope.json' with { type: 'json' }
import { winterReleaseAllowsNewFile, winterReleasePriorSource, winterReleaseWorkingTreePaths } from './winter-decoration-release-scope.mjs'

export const BOOKING_WAVE_BASE = '67df4786bf141c46a87e0adccf557a25269d2e69'
export const BOOKING_WAVE_RECEIPT_PATH = 'tests/fixtures/catalogue-booking-wave-01-scope.json'
const allowed = new Set([
  'docs/catalogue-pricing/booking-and-ranges-189-wave-01-20261204.md',
  'lib/catalogue-service-photo-keys.mjs',
  'lib/discovery/catalogue-data/booking-and-ranges-189-wave-01-20261204.mjs',
  'lib/discovery/catalogue-data/pricing-booking-review-v1.mjs',
  'lib/discovery/sofia-catalogue.mjs',
  'lib/locale/service-english.json',
  'tests/catalogue-booking-wave-01-live.test.mjs',
  'tests/catalogue-booking-wave-01-scope.mjs',
  'tests/catalogue-2000-home016-beauty016.test.mjs',
  'tests/catalogue-expanded-services.test.mjs',
  'tests/catalogue-2000-checkpoint1523.test.mjs',
  'tests/catalogue-2000-auto009-beauty008-home009.test.mjs',
  'tests/detail-price-order-scope.mjs',
  'tests/detail-price-order-scope.test.mjs',
  'tests/neighborhood-expansion-20261111.test.mjs',
  'tests/the-one-famous-catalogue-20261204-scope.mjs',
  'tests/the-one-famous-catalogue-20261204.test.mjs',
])
const root = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
const digest = value => createHash('sha256').update(value).digest('hex')
const expectedDigest = /^[a-f0-9]{64}$/u
const originals = new Map(), historicalPaths = new Map()
const knownVariants = new Map(receipt.variants.map(row => [row.id + ':' + row.after, row]))
const reviewedIds = new Set(receipt.variants.map(row => row.id))

function entry(path) {
  if (receipt.base !== BOOKING_WAVE_BASE || !allowed.has(path) || !Object.hasOwn(receipt.files, path)) return null
  const file = receipt.files[path]
  return (file.before === null || expectedDigest.test(file.before)) && expectedDigest.test(file.after) ? file : null
}

function exactMatch(path, source) {
  const file = entry(path)
  if (!file) return false
  try {
    const url = new URL(path, root), mode = lstatSync(url)
    if (!mode.isFile() || (mode.mode & 0o111)) return false
    const bytes = winterReleasePriorSource(path, readFileSync(url))
    return (source === undefined || bytes.equals(Buffer.from(source))) && digest(bytes) === file.after
  } catch {
    return false
  }
}

export function bookingWavePriorSource(path, source) {
  source = winterReleasePriorSource(path, source)
  const expected = entry(path)?.before
  if (!expected || !exactMatch(path, source)) return source
  if (!originals.has(path)) {
    const preimage = git('show', BOOKING_WAVE_BASE + ':' + path)
    if (digest(preimage) !== expected) throw Error('Booking wave source predecessor mismatch: ' + path)
    originals.set(path, preimage)
  }
  const preimage = originals.get(path)
  return typeof source === 'string' ? preimage.toString('utf8') : Buffer.from(preimage)
}

export function bookingWaveReceiptMatches() {
  return receipt.base === BOOKING_WAVE_BASE && Object.keys(receipt.files).length === allowed.size && [...allowed].every(path => {
    if (!exactMatch(path)) return false
    const { before } = entry(path)
    return before === null ? git('ls-tree', BOOKING_WAVE_BASE, '--', path).length === 0
      : digest(git('show', BOOKING_WAVE_BASE + ':' + path)) === before
  })
}

export const bookingWaveAllowsNewFile = path => entry(path)?.before === null && exactMatch(path) || winterReleaseAllowsNewFile(path)

export function bookingWaveWorkingTreePaths(pathList, historicalBase) {
  if (!historicalPaths.has(historicalBase)) historicalPaths.set(historicalBase, new Set(git('diff', '--name-only', '--no-renames',
    '-z', historicalBase, BOOKING_WAVE_BASE, '--').toString('utf8').split('\0')))
  const earlier = historicalPaths.get(historicalBase)
  return winterReleaseWorkingTreePaths(pathList, historicalBase).filter(path => earlier.has(path) || (
    path === BOOKING_WAVE_RECEIPT_PATH ? !bookingWaveReceiptMatches() : !exactMatch(path)
  ))
}

export function bookingWavePriorCatalogue(rows) {
  if (receipt.base !== BOOKING_WAVE_BASE) return rows
  const restored = []
  for (const row of rows) {
    if (!reviewedIds.has(row?.id)) { restored.push(row); continue }
    const variant = knownVariants.get(row?.id + ':' + digest(JSON.stringify(row)))
    if (!variant) { restored.push(row); continue }
    if (variant.row === null && variant.before === null) {
      if (Object.hasOwn(row, 'bookingEntry') && !Object.hasOwn(row, 'services')) continue
      throw Error('Unexpected non-review row without predecessor: ' + row.id)
    }
    if (variant.row?.id !== row.id || digest(JSON.stringify(variant.row)) !== variant.before) throw Error('Booking wave row predecessor mismatch: ' + row.id)
    restored.push(structuredClone(variant.row))
  }
  return restored
}
