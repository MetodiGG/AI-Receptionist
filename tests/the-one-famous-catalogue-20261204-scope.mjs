import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import receipt from './fixtures/the-one-famous-catalogue-20261204-scope.json' with { type: 'json' }
import { detailPriceOrderPriorSource, detailPriceOrderWorkingTreePaths } from './detail-price-order-scope.mjs'
import { bookingWaveAllowsNewFile, bookingWavePriorCatalogue } from './catalogue-booking-wave-01-scope.mjs'

export const THE_ONE_FAMOUS_BASE = 'c7e0fba53953b70b3c31003b15d99970ceb0bd93'
export const THE_ONE_FAMOUS_ID = 'sofia-the-one-famous'
export const THE_ONE_FAMOUS_RECEIPT_PATH = 'tests/fixtures/the-one-famous-catalogue-20261204-scope.json'
const root = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
const digest = value => createHash('sha256').update(value).digest('hex')
const expectedDigest = /^[a-f0-9]{64}$/u
const originals = new Map()

function entry(path) {
  if (receipt.base !== THE_ONE_FAMOUS_BASE || !Object.hasOwn(receipt.files, path)) return null
  const file = receipt.files[path]
  return (file.before === null || expectedDigest.test(file.before)) && expectedDigest.test(file.after) ? file : null
}

function exactMatch(path, source) {
  const file = entry(path)
  if (file === null) return false
  try {
    const url = new URL(path, root)
    const info = lstatSync(url)
    if (!info.isFile() || (info.mode & 0o111)) return false
    const bytes = detailPriceOrderPriorSource(path, readFileSync(url))
    return (source === undefined || bytes.equals(Buffer.from(detailPriceOrderPriorSource(path, source)))) && digest(bytes) === file.after
  } catch {
    return false
  }
}

export const theOneFamousAllowsNewFile = path => entry(path)?.before === null && exactMatch(path) || bookingWaveAllowsNewFile(path)
export const theOneFamousAllowsFileChange = path => Boolean(entry(path)?.before) && exactMatch(path)

export function theOneFamousPriorSource(path, source) {
  source = detailPriceOrderPriorSource(path, source)
  const expected = entry(path)?.before
  if (!expected || !exactMatch(path, source)) return source
  if (!originals.has(path)) {
    const predecessor = git('show', THE_ONE_FAMOUS_BASE + ':' + path)
    if (digest(predecessor) !== expected) throw Error('The One Famous source predecessor mismatch: ' + path)
    originals.set(path, predecessor)
  }
  const predecessor = originals.get(path)
  return typeof source === 'string' ? predecessor.toString('utf8') : Buffer.from(predecessor)
}

export function theOneFamousReleaseReceiptMatches() {
  if (receipt.base !== THE_ONE_FAMOUS_BASE || !Object.keys(receipt.files).length) return false
  return Object.keys(receipt.files).every(path => {
    if (path === THE_ONE_FAMOUS_RECEIPT_PATH || !exactMatch(path)) return false
    const { before } = entry(path)
    return before === null ? git('ls-tree', THE_ONE_FAMOUS_BASE, '--', path).length === 0
      : digest(git('show', THE_ONE_FAMOUS_BASE + ':' + path)) === before
  })
}

export function theOneFamousWorkingTreePaths(pathList, historicalBase) {
  // Do not hide a prior release's own path just because this successor
  // subsequently changed the same file.
  const historicalPaths = new Set(git('diff', '--name-only', '--no-renames', '-z', historicalBase, THE_ONE_FAMOUS_BASE, '--').toString('utf8').split('\0'))
  return detailPriceOrderWorkingTreePaths(pathList, historicalBase).filter(path => historicalPaths.has(path) || (
    path === THE_ONE_FAMOUS_RECEIPT_PATH ? !theOneFamousReleaseReceiptMatches() : !exactMatch(path)
  ))
}

export function theOneFamousPriorCatalogue(rows) {
  rows = bookingWavePriorCatalogue(rows)
  if (receipt.base !== THE_ONE_FAMOUS_BASE) return rows
  const reviewedIds = new Set(receipt.variants.map(item => item.id ?? item.row?.id))
  const restored = []
  for (const row of rows) {
    if (!reviewedIds.has(row?.id)) { restored.push(row); continue }
    const hash = digest(JSON.stringify(row))
    const former = receipt.variants.find(item => (item.id ?? item.row?.id) === row.id && item.after === hash)
    if (!former) { restored.push(row); continue }
    if (former.before === null && former.row === null) {
      // An exact newly appended review has no predecessor. Business rows
      // cannot use this mechanism to disappear from a historic inventory.
      if (Object.hasOwn(row, 'bookingEntry') && !Object.hasOwn(row, 'services')) continue
      throw Error('Booking review expected for absent predecessor: ' + row.id)
    }
    if (former.row?.id !== row.id || digest(JSON.stringify(former.row)) !== former.before) {
      throw Error('Dec 4 catalogue row predecessor mismatch: ' + row.id)
    }
    restored.push(structuredClone(former.row))
  }
  return restored
}
