import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  SEARCH_SUGGESTION_RELEASE_BASE, SEARCH_SUGGESTION_RELEASE_RECEIPT_PATH,
  SEARCH_SUGGESTION_RELEASE_RUNTIME, SEARCH_SUGGESTION_RELEASE_TESTS,
  searchSuggestionReleaseAllowsRuntime, searchSuggestionReleasePriorSource,
  searchSuggestionReleaseReceiptMatches, searchSuggestionWorkingTreePaths,
} from './search-suggestion-release-scope.mjs'

const cwd = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd, maxBuffer: 8 * 1024 * 1024 })
const paths = bytes => bytes.toString('utf8').split('\0').filter(Boolean)

test('the isolated release changes only the three search suggestion runtime files and their tests', () => {
  const observed = new Set([...paths(git('diff', '--name-only', '--no-renames', '-z', SEARCH_SUGGESTION_RELEASE_BASE, '--')),
    ...paths(git('ls-files', '--others', '--exclude-standard', '-z'))])
  assert.deepEqual([...observed].filter(path => !path.startsWith('tests/')).sort(), [...SEARCH_SUGGESTION_RELEASE_RUNTIME])
  assert.deepEqual([...observed].sort(), [
    ...SEARCH_SUGGESTION_RELEASE_RUNTIME, ...SEARCH_SUGGESTION_RELEASE_TESTS, SEARCH_SUGGESTION_RELEASE_RECEIPT_PATH,
  ].sort())
  assert.equal(searchSuggestionReleaseReceiptMatches(), true)
  for (const path of SEARCH_SUGGESTION_RELEASE_RUNTIME) {
    const current = readFileSync(new URL(path, cwd))
    const tampered = Buffer.concat([current, Buffer.from('\n')])
    assert.equal(searchSuggestionReleaseAllowsRuntime(path), true, path)
    assert.deepEqual(searchSuggestionReleasePriorSource(path, current), git('show', SEARCH_SUGGESTION_RELEASE_BASE + ':' + path))
    assert.equal(searchSuggestionReleasePriorSource(path, tampered), tampered, path)
  }
  assert.deepEqual(searchSuggestionWorkingTreePaths(observed, SEARCH_SUGGESTION_RELEASE_BASE), [])
})

test('the search scope rejects booking, calendars, decorations, settings and unrelated search changes', () => {
  const excluded = ['lib/booking-engine.mjs', 'app/book/[slug]/page.js', 'lib/calendar-sync.mjs',
    'components/winter-ornaments.module.css', 'components/winter-ornaments.js', 'components/discovery-page.js',
    'app/api/public/discovery/suggestions/route.js', 'lib/discovery/public-search-inventory.mjs',
    'lib/discovery/sofia-catalogue.mjs', 'next.config.mjs', 'vercel.json', 'AGENTS.md']
  const sample = Buffer.from('not approved')
  for (const path of excluded) {
    assert.equal(searchSuggestionReleaseAllowsRuntime(path), false, path)
    assert.equal(searchSuggestionReleasePriorSource(path, sample), sample, path)
  }
  assert.deepEqual(searchSuggestionWorkingTreePaths(excluded, SEARCH_SUGGESTION_RELEASE_BASE), excluded)
})
