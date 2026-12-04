import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import validationReceipt from './fixtures/home-service-price-order-validation.json' with { type: 'json' }
import { theOneFamousPriorSource, theOneFamousWorkingTreePaths } from './the-one-famous-catalogue-20261204-scope.mjs'

// Exact, reviewed source changes for the homepage card's two selected prices.
// Historical guards must still catch unsanctioned edits in these same files.
const approved = Object.freeze({
  'components/discovery-business-card.js': 'c7d42053fd3bb6371d67161fd6f653ea680c42c9e2394061a0675500f57c89ac',
  'lib/discovery/rail.mjs': '1df27bc91dfb8fcca375c8b446305df5c0050e49caf59641adea790cf6714c9c',
})
const priorDigests = Object.freeze({
  'components/discovery-business-card.js': '97fc6f3391de382f1f6a3a27e6747490a8bd233d0197670520fc178b2cbcac0f',
  'lib/discovery/rail.mjs': '740d5b0ea6a948c0aa3cbf9859347ab811131b3c5988cddf7da3c705b0d55552',
})
export const HOME_SERVICE_PRICE_ORDER_BASE = 'a8bb5d9f6862362268c68c159be95d92dce6b488'
export const HOME_SERVICE_PRICE_ORDER_VALIDATION_RECEIPT = 'tests/fixtures/home-service-price-order-validation.json'
export const HOME_SERVICE_PRICE_ORDER_RUNTIME = Object.freeze(Object.keys(approved))
const root = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
const hash = source => createHash('sha256').update(source).digest('hex')
const prior = new Map()
const digest = /^[a-f0-9]{64}$/u
export const HOME_SERVICE_PRICE_ORDER_VALIDATION_FILES = Object.freeze([
  'tests/catalogue-offer-recheck-20261204-scope.mjs',
  'tests/catalogue-offer-recheck-20261204.test.mjs',
  'tests/catalogue-only-release-scope.mjs',
  'tests/discovery-card-location-services.test.mjs',
  'tests/discovery-performance-scope.mjs',
  'tests/discovery-performance-scope.test.mjs',
  'tests/home-service-price-order-scope.mjs',
  'tests/public-detail-photo-preview-scope.mjs',
  'tests/quick-choice-cards.test.mjs',
  'tests/sofia-location-image-integrity-20261124-scope.mjs',
])
const validationFiles = HOME_SERVICE_PRICE_ORDER_VALIDATION_FILES

function exactBytes(path, expected, source) {
  try {
    const file = new URL(path, root), mode = lstatSync(file)
    if (!mode.isFile() || (mode.mode & 0o111)) return false
    const bytes = theOneFamousPriorSource(path, readFileSync(file))
    return (source === undefined || bytes.equals(Buffer.from(theOneFamousPriorSource(path, source)))) && hash(bytes) === expected
  } catch {
    return false
  }
}

export function homeServicePriceOrderMatches(path, source) {
  return Object.hasOwn(approved, path) && exactBytes(path, approved[path], source)
}

function predecessor(path, source, expected) {
  if (!prior.has(path)) {
    const bytes = git('show', HOME_SERVICE_PRICE_ORDER_BASE + ':' + path)
    if (hash(bytes) !== expected) throw Error('Homepage price-order predecessor mismatch: ' + path)
    prior.set(path, bytes)
  }
  const bytes = prior.get(path)
  return typeof source === 'string' ? bytes.toString('utf8') : Buffer.from(bytes)
}

export function homeServicePriceOrderPriorSource(path, source) {
  if (!homeServicePriceOrderMatches(path, source)) return source
  return predecessor(path, source, priorDigests[path])
}

function validationEntry(path) {
  if (!validationFiles.includes(path) || validationReceipt.base !== HOME_SERVICE_PRICE_ORDER_BASE) return null
  const entry = validationReceipt.files?.[path]
  return entry && (entry.before === null || digest.test(entry.before)) && digest.test(entry.after) ? entry : null
}

export function homeServicePriceOrderValidationPriorSource(path, source) {
  source = theOneFamousPriorSource(path, source)
  const entry = validationEntry(path)
  return entry?.before && exactBytes(path, entry.after, source) ? predecessor(path, source, entry.before) : source
}

export function priceOrderWorkingTreePaths(pathList, historicalBase) {
  const historicalPaths = new Set(git('diff', '--name-only', '--no-renames', '-z', historicalBase, HOME_SERVICE_PRICE_ORDER_BASE, '--').toString('utf8').split('\0'))
  return theOneFamousWorkingTreePaths(pathList, historicalBase).filter(path => {
    if (historicalPaths.has(path)) return true
    if (path === HOME_SERVICE_PRICE_ORDER_VALIDATION_RECEIPT) return !priceOrderValidationReceiptMatches()
    const entry = validationEntry(path)
    return !(homeServicePriceOrderMatches(path) || entry && exactBytes(path, entry.after))
  })
}

export function priceOrderValidationReceiptMatches() {
  if (Object.keys(validationReceipt.files ?? {}).sort().join('\0') !== validationFiles.join('\0')) return false
  return validationFiles.every(path => {
    const entry = validationEntry(path)
    if (!entry || !exactBytes(path, entry.after)) return false
    if (entry.before === null) return git('ls-tree', HOME_SERVICE_PRICE_ORDER_BASE, '--', path).length === 0
    return hash(git('show', HOME_SERVICE_PRICE_ORDER_BASE + ':' + path)) === entry.before
  })
}
