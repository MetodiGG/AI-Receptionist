import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import receipt from './fixtures/detail-price-order-scope.json' with { type: 'json' }
import { bookingWavePriorSource, bookingWaveWorkingTreePaths } from './catalogue-booking-wave-01-scope.mjs'

export const DETAIL_PRICE_ORDER_BASE = '5107b041b8608ed9e8db1fc2351781eb21232375'
export const DETAIL_PRICE_ORDER_RECEIPT_PATH = 'tests/fixtures/detail-price-order-scope.json'
export const DETAIL_PRICE_ORDER_RUNTIME = Object.freeze([
  'components/discovery-business-details.js',
  'components/public-service-menu.js',
  'lib/discovery/detail-price-order.mjs',
])
export const DETAIL_PRICE_ORDER_VALIDATION = Object.freeze([
  'tests/catalogue-offer-recheck-20261204-scope.mjs',
  'tests/catalogue-only-release-scope.mjs',
  'tests/detail-price-order-scope.mjs',
  'tests/detail-price-order-scope.test.mjs',
  'tests/discovery-detail-price-order.test.mjs',
  'tests/the-one-famous-catalogue-20261204-scope.mjs',
  'tests/the-one-famous-catalogue-20261204.test.mjs',
])
const permittedPaths = new Set([...DETAIL_PRICE_ORDER_RUNTIME, ...DETAIL_PRICE_ORDER_VALIDATION])
const root = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
const digest = value => createHash('sha256').update(value).digest('hex')
const expectedDigest = /^[a-f0-9]{64}$/u
const originals = new Map(), historicalPaths = new Map()

function entry(path) {
  if (receipt.base !== DETAIL_PRICE_ORDER_BASE || !permittedPaths.has(path) || !Object.hasOwn(receipt.files, path)) return null
  const file = receipt.files[path]
  return (file.before === null || expectedDigest.test(file.before)) && expectedDigest.test(file.after) ? file : null
}

function exactMatch(path, source) {
  const file = entry(path)
  if (!file) return false
  try {
    const url = new URL(path, root), mode = lstatSync(url)
    if (!mode.isFile() || (mode.mode & 0o111)) return false
    const bytes = bookingWavePriorSource(path, readFileSync(url))
    return (source === undefined || bytes.equals(Buffer.from(source))) && digest(bytes) === file.after
  } catch {
    return false
  }
}

export const detailPriceOrderAllowsNewFile = path => entry(path)?.before === null && exactMatch(path)
export const detailPriceOrderAllowsFileChange = path => Boolean(entry(path)?.before) && exactMatch(path)

// This independent test-only receipt reverses reviewed bytes, never data or
// a path pattern. Old tests still enforce their exact original snapshots.
export function detailPriceOrderPriorSource(path, source) {
  source = bookingWavePriorSource(path, source)
  const expected = entry(path)?.before
  if (!expected || !exactMatch(path, source)) return source
  if (!originals.has(path)) {
    const predecessor = git('show', DETAIL_PRICE_ORDER_BASE + ':' + path)
    if (digest(predecessor) !== expected) throw Error('Detail price order predecessor mismatch: ' + path)
    originals.set(path, predecessor)
  }
  const predecessor = originals.get(path)
  return typeof source === 'string' ? predecessor.toString('utf8') : Buffer.from(predecessor)
}

export function detailPriceOrderReleaseReceiptMatches() {
  if (receipt.base !== DETAIL_PRICE_ORDER_BASE || Object.keys(receipt.files).length !== permittedPaths.size) return false
  return [...permittedPaths].every(path => {
    if (!exactMatch(path)) return false
    const { before } = entry(path)
    return before === null ? git('ls-tree', DETAIL_PRICE_ORDER_BASE, '--', path).length === 0
      : digest(git('show', DETAIL_PRICE_ORDER_BASE + ':' + path)) === before
  })
}

export function detailPriceOrderWorkingTreePaths(pathList, historicalBase) {
  // An exact successor never hides a path that belonged to the older release.
  if (!historicalPaths.has(historicalBase)) {
    historicalPaths.set(historicalBase, new Set(git('diff', '--name-only', '--no-renames',
      '-z', historicalBase, DETAIL_PRICE_ORDER_BASE, '--').toString('utf8').split('\0')))
  }
  const earlier = historicalPaths.get(historicalBase)
  return bookingWaveWorkingTreePaths(pathList, historicalBase).filter(path => earlier.has(path) || (
    path === DETAIL_PRICE_ORDER_RECEIPT_PATH ? !detailPriceOrderReleaseReceiptMatches() : !exactMatch(path)
  ))
}
