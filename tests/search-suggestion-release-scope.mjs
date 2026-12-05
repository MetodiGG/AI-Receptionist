import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import receipt from './fixtures/search-suggestion-release-scope.json' with { type: 'json' }

export const SEARCH_SUGGESTION_RELEASE_BASE = 'e2a5360e1e98e5d70533b561431e5d120383203a'
export const SEARCH_SUGGESTION_RELEASE_RECEIPT_PATH = 'tests/fixtures/search-suggestion-release-scope.json'
export const SEARCH_SUGGESTION_RELEASE_RUNTIME = Object.freeze([
  'components/discovery-autocomplete.js',
  'lib/discovery/suggestions-ui.mjs',
  'lib/discovery/suggestions.mjs',
])
export const SEARCH_SUGGESTION_RELEASE_TESTS = Object.freeze([
  'tests/catalogue-only-release-scope.mjs',
  'tests/discovery-autocomplete.test.mjs',
  'tests/discovery-performance-scope.mjs',
  'tests/discovery-performance-scope.test.mjs',
  'tests/discovery-suggestions.test.mjs',
  'tests/public-english-scope.test.mjs',
  'tests/regional-catalogue-20261122-scope.mjs',
  'tests/regional-catalogue-20261122-scope.test.mjs',
  'tests/search-suggestion-release-scope.mjs',
  'tests/search-suggestion-release-scope.test.mjs',
  'tests/winter-decoration-release-scope.mjs',
])
const permittedPaths = new Set([...SEARCH_SUGGESTION_RELEASE_RUNTIME, ...SEARCH_SUGGESTION_RELEASE_TESTS])
const root = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
const digest = value => createHash('sha256').update(value).digest('hex')
const expectedDigest = /^[a-f0-9]{64}$/u
const originals = new Map(), historicalPaths = new Map()

function entry(path) {
  if (receipt.base !== SEARCH_SUGGESTION_RELEASE_BASE || !permittedPaths.has(path) || !Object.hasOwn(receipt.files, path)) return null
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
    const bytes = regularBytes(path)
    return Boolean(bytes && (source === undefined || bytes.equals(Buffer.from(source))) && digest(bytes) === file.after)
  } catch {
    return false
  }
}

export const searchSuggestionReleaseAllowsRuntime = path => SEARCH_SUGGESTION_RELEASE_RUNTIME.includes(path) && exactMatch(path)

// Keep the approved winter and all other historical originals enforceable.
// Neither path names alone nor separately changed source input are accepted.
export function searchSuggestionReleasePriorSource(path, source) {
  const expected = entry(path)?.before
  if (!expected || !exactMatch(path, source)) return source
  if (!originals.has(path)) {
    const bytes = git('show', SEARCH_SUGGESTION_RELEASE_BASE + ':' + path)
    if (digest(bytes) !== expected) throw Error('Search suggestion predecessor mismatch: ' + path)
    originals.set(path, bytes)
  }
  const bytes = originals.get(path)
  return typeof source === 'string' ? bytes.toString('utf8') : Buffer.from(bytes)
}

export function searchSuggestionReleaseReceiptMatches() {
  try {
    return Boolean(regularBytes(SEARCH_SUGGESTION_RELEASE_RECEIPT_PATH)) &&
      receipt.base === SEARCH_SUGGESTION_RELEASE_BASE && Object.keys(receipt.files).length === permittedPaths.size &&
      [...permittedPaths].every(path => {
        if (!exactMatch(path)) return false
        const { before } = entry(path)
        if (before === null) return git('ls-tree', SEARCH_SUGGESTION_RELEASE_BASE, '--', path).length === 0
        const tree = git('ls-tree', SEARCH_SUGGESTION_RELEASE_BASE, '--', path).toString('utf8')
        return tree.startsWith('100644 blob ') && digest(git('show', SEARCH_SUGGESTION_RELEASE_BASE + ':' + path)) === before && before !== entry(path).after
      })
  } catch {
    return false
  }
}

export function searchSuggestionWorkingTreePaths(pathList, historicalBase) {
  if (!historicalPaths.has(historicalBase)) historicalPaths.set(historicalBase, new Set(git('diff', '--name-only', '--no-renames',
    '-z', historicalBase, SEARCH_SUGGESTION_RELEASE_BASE, '--').toString('utf8').split('\0')))
  const earlier = historicalPaths.get(historicalBase)
  return [...pathList].filter(path => earlier.has(path) || (
    path === SEARCH_SUGGESTION_RELEASE_RECEIPT_PATH ? !searchSuggestionReleaseReceiptMatches() : !exactMatch(path)
  ))
}
