import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import receipt from './fixtures/winter-decoration-release-scope.json' with { type: 'json' }
import { searchSuggestionReleasePriorSource, searchSuggestionWorkingTreePaths } from './search-suggestion-release-scope.mjs'

export const WINTER_RELEASE_BASE = '2c54a04ab7248455e6f375ef00c0a050df3b6e78'
export const WINTER_RELEASE_RECEIPT_PATH = 'tests/fixtures/winter-decoration-release-scope.json'
export const WINTER_RELEASE_RUNTIME = Object.freeze([
  'app/page.js',
  'components/discovery-page.js',
  'components/discovery-search.js',
  'components/home-page.js',
  'components/marketing-navigation.js',
  'components/winter-atelier-tree.js',
  'components/winter-ornaments.js',
  'components/winter-ornaments.module.css',
  'lib/winter-theme.mjs',
])
const permittedPaths = new Set([
  ...WINTER_RELEASE_RUNTIME,
  'tests/catalogue-booking-wave-01-scope.mjs',
  'tests/catalogue-only-release-scope.mjs',
  'tests/discovery-entry.test.mjs',
  'tests/discovery-performance-scope.mjs',
  'tests/discovery-performance-scope.test.mjs',
  'tests/winter-decoration-release-scope.mjs',
  'tests/winter-theme.test.mjs',
])
const root = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
const digest = value => createHash('sha256').update(value).digest('hex')
const expectedDigest = /^[a-f0-9]{64}$/u
const originals = new Map(), historicalPaths = new Map()

function entry(path) {
  if (receipt.base !== WINTER_RELEASE_BASE || !permittedPaths.has(path) || !Object.hasOwn(receipt.files, path)) return null
  const file = receipt.files[path]
  return file && (file.before === null || expectedDigest.test(file.before)) && expectedDigest.test(file.after) ? file : null
}

function regularBytes(path) {
  const url = new URL(path, root), mode = lstatSync(url)
  return mode.isFile() && !(mode.mode & 0o111) ? readFileSync(url) : null
}

function exactMatch(path, source) {
  const file = entry(path)
  if (!file) return false
  try {
    const current = regularBytes(path)
    if (!current) return false
    const bytes = searchSuggestionReleasePriorSource(path, current)
    return (source === undefined || bytes.equals(Buffer.from(source))) && digest(bytes) === file.after
  } catch {
    return false
  }
}

export const winterReleaseAllowsNewFile = path => entry(path)?.before === null && exactMatch(path)
export const winterReleaseAllowsFileChange = path => Boolean(entry(path)?.before) && exactMatch(path)
export const winterReleaseAllowsPath = path => exactMatch(path)

// Only exact reviewed successor bytes can replay the previous version.
// Unknown paths, changed buffers, symlinks, and drifted files stay visible.
export function winterReleasePriorSource(path, source) {
  source = searchSuggestionReleasePriorSource(path, source)
  const expected = entry(path)?.before
  if (!expected || !exactMatch(path, source)) return source
  if (!originals.has(path)) {
    const predecessor = git('show', WINTER_RELEASE_BASE + ':' + path)
    if (digest(predecessor) !== expected) throw Error('Winter release predecessor mismatch: ' + path)
    originals.set(path, predecessor)
  }
  const predecessor = originals.get(path)
  return typeof source === 'string' ? predecessor.toString('utf8') : Buffer.from(predecessor)
}

export function winterReleaseReceiptMatches() {
  return receipt.base === WINTER_RELEASE_BASE && Object.keys(receipt.files).length === permittedPaths.size && [...permittedPaths].every(path => {
    if (!exactMatch(path)) return false
    const { before } = entry(path)
    return before === null ? git('ls-tree', WINTER_RELEASE_BASE, '--', path).length === 0
      : digest(git('show', WINTER_RELEASE_BASE + ':' + path)) === before
  })
}

export function winterReleaseWorkingTreePaths(pathList, historicalBase) {
  if (!historicalPaths.has(historicalBase)) historicalPaths.set(historicalBase, new Set(git('diff', '--name-only', '--no-renames',
    '-z', historicalBase, WINTER_RELEASE_BASE, '--').toString('utf8').split('\0')))
  const earlier = historicalPaths.get(historicalBase)
  return searchSuggestionWorkingTreePaths(pathList, historicalBase).filter(path => earlier.has(path) || (
    path === WINTER_RELEASE_RECEIPT_PATH ? !winterReleaseReceiptMatches() : !exactMatch(path)
  ))
}
