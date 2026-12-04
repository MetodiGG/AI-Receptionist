import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import receipt from './fixtures/catalogue-offer-recheck-20261204-scope.json' with { type: 'json' }
import { homeServicePriceOrderValidationPriorSource, priceOrderWorkingTreePaths } from './home-service-price-order-scope.mjs'
import { theOneFamousAllowsNewFile, theOneFamousPriorCatalogue, theOneFamousPriorSource } from './the-one-famous-catalogue-20261204-scope.mjs'
import { DETAIL_PRICE_ORDER_RUNTIME, detailPriceOrderAllowsNewFile } from './detail-price-order-scope.mjs'

export const OFFER_RECHECK_BASE = 'a71fc0a511fd5d678107900bfd91ca3af636d8c4'
export const OFFER_RECHECK_RECEIPT_PATH = 'tests/fixtures/catalogue-offer-recheck-20261204-scope.json'
const root = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
const digest = value => createHash('sha256').update(value).digest('hex')
const expectedDigest = /^[a-f0-9]{64}$/u
const originals = new Map()

function entry(path, entries) {
  if (receipt.base !== OFFER_RECHECK_BASE || !Object.hasOwn(entries, path)) return null
  const file = entries[path]
  return (file.before === null || expectedDigest.test(file.before)) && expectedDigest.test(file.after) ? file : null
}

function exactBytes(path, after, source) {
  try {
    const file = new URL(path, root)
    const info = lstatSync(file)
    if (!info.isFile() || (info.mode & 0o111)) return false
    const bytes = homeServicePriceOrderValidationPriorSource(path, readFileSync(file))
    return (source === undefined || bytes.equals(Buffer.from(source))) && digest(bytes) === after
  } catch {
    return false
  }
}

function releaseMatches(path, entries, before, source) {
  const file = entry(path, entries)
  return Boolean(file && (before === undefined || (file.before !== null) === before) && exactBytes(path, file.after, source))
}

function predecessor(path, source, entries) {
  if (!releaseMatches(path, entries, true, source)) return source
  if (!originals.has(path)) {
    const bytes = git('show', OFFER_RECHECK_BASE + ':' + path)
    if (digest(bytes) !== entry(path, entries).before) throw Error('Offer recheck predecessor mismatch: ' + path)
    originals.set(path, bytes)
  }
  const bytes = originals.get(path)
  return typeof source === 'string' ? bytes.toString('utf8') : Buffer.from(bytes)
}

export const offerRecheckAllowsFileChange = path => releaseMatches(path, receipt.runtime, true)
export const offerRecheckAllowsNewFile = path => releaseMatches(path, receipt.runtime, false) || (!path.startsWith('tests/') && theOneFamousAllowsNewFile(path)) ||
  DETAIL_PRICE_ORDER_RUNTIME.includes(path) && detailPriceOrderAllowsNewFile(path)
export const offerRecheckAllowsPath = path => releaseMatches(path, receipt.runtime)
export const offerRecheckPriorSource = (path, source) => predecessor(path, theOneFamousPriorSource(path, source), receipt.runtime)
export const offerRecheckValidationPriorSource = (path, source) =>
  predecessor(path, homeServicePriceOrderValidationPriorSource(path, source), receipt.validation)

// Keep paths belonging to a historical release in that release's own scope.
// Only exact later additions may be hidden from the earlier path checks.
export function offerRecheckWorkingTreePaths(pathList, historicalBase) {
  const historicalPaths = new Set(git('diff', '--name-only', '--no-renames', '-z', historicalBase, OFFER_RECHECK_BASE, '--').toString('utf8').split('\0'))
  return priceOrderWorkingTreePaths(pathList, historicalBase).filter(path => historicalPaths.has(path) || (
    path === OFFER_RECHECK_RECEIPT_PATH ? !offerRecheckReleaseReceiptMatches()
      : !offerRecheckAllowsPath(path) && !releaseMatches(path, receipt.validation)
  ))
}

export function offerRecheckReleaseReceiptMatches() {
  if (receipt.base !== OFFER_RECHECK_BASE) return false
  for (const entries of [receipt.runtime, receipt.validation]) {
    for (const path of Object.keys(entries)) {
      if (!releaseMatches(path, entries)) return false
      const { before } = entries[path]
      if (before === null) {
        if (git('ls-tree', OFFER_RECHECK_BASE, '--', path).length !== 0) return false
      } else if (digest(git('show', OFFER_RECHECK_BASE + ':' + path)) !== before) return false
    }
  }
  return true
}

function restoreRow(row, edits) {
  const copy = structuredClone(row)
  for (const [path, before, remove] of edits) {
    let node = copy
    for (const key of path.slice(0, -1)) {
      if (!Object.hasOwn(node, key)) throw Error('Offer recheck missing predecessor path: ' + path.join('.'))
      node = node[key]
    }
    const key = path.at(-1)
    if (!Object.hasOwn(node, key)) throw Error('Offer recheck missing predecessor field: ' + path.join('.'))
    if (remove) {
      if (Array.isArray(node)) node.splice(key, 1)
      else delete node[key]
    } else node[key] = before
  }
  return copy
}

// Reconstruct only exact witnessed rows. Older catalog guards still verify
// the complete predecessor snapshot, including the coordinates and booking.
export function offerRecheckPriorCatalogue(rows) {
  if (receipt.base !== OFFER_RECHECK_BASE) return rows
  return theOneFamousPriorCatalogue(rows).map(row => {
    if (!Object.hasOwn(receipt.rows, row?.id)) return row
    if (row.checkedOn !== '2026-12-04' && !row.services?.some(service => service.price?.checkedOn === '2026-12-04')) return row
    const hash = digest(JSON.stringify(row))
    const variant = receipt.rows[row.id].find(entry => entry.after === hash)
    if (!variant) return row
    const original = restoreRow(row, receipt.inverses[variant.inverse])
    if (digest(JSON.stringify(original)) !== variant.before) throw Error('Offer recheck catalogue predecessor mismatch: ' + row.id)
    return original
  })
}
