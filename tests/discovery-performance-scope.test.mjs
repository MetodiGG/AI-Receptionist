import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import receipt from './fixtures/discovery-performance-approval.json' with { type: 'json' }
import { discoveryPerformanceAllowsPath, discoveryPerformancePriorSource } from './discovery-performance-scope.mjs'
import { detailPreviewAllowsPath } from './public-detail-photo-preview-scope.mjs'
import { preparedPhotosAllowsPath } from './mobile-details-prepared-photos-scope.mjs'
import { staticWebpCacheCpuAllowsFileChange } from './discovery-static-webp-cache-cpu-scope.mjs'
import { mobileDiscoveryFirstPaintAllowsFileChange } from './mobile-discovery-first-paint-scope.mjs'
import { homepageBrowseStartAllowsPath } from './homepage-browse-start-scope.mjs'
import { catalogueIntakeAllowsPath } from './catalogue-mopart-20261127-scope.mjs'
import { releaseRuleMatches } from './catalogue-only-release-scope.mjs'
import { providerRolePhotosAllowsNewFile } from './provider-role-photo-scope.mjs'
import { businessOnboardingSofiaAllowsPath } from './business-onboarding-sofia-scope.mjs'
import { businessSignupHoursAllowsPath } from './business-signup-hours-scope.mjs'
import { signupBookingPhonesAllowsPath } from './signup-booking-phones-scope.mjs'
import { searchLocationContactAllowsPath } from './search-location-contact-scope.mjs'
import { homeServicePriceOrderMatches } from './home-service-price-order-scope.mjs'
import {
  WINTER_RELEASE_BASE, WINTER_RELEASE_RECEIPT_PATH, WINTER_RELEASE_RUNTIME,
  winterReleaseAllowsPath, winterReleasePriorSource, winterReleaseReceiptMatches, winterReleaseWorkingTreePaths,
} from './winter-decoration-release-scope.mjs'
import winterReceipt from './fixtures/winter-decoration-release-scope.json' with { type: 'json' }
import { searchSuggestionReleaseAllowsRuntime, searchSuggestionWorkingTreePaths } from './search-suggestion-release-scope.mjs'

test('the winter snapshot changes only reviewed ornaments and rejects unrelated edits', async () => {
  const cwd = fileURLToPath(new URL('../', import.meta.url))
  const git = (...args) => execFileSync('git', args, { cwd })
  const entries = bytes => bytes.toString('utf8').split('\0').filter(Boolean)
  const observed = searchSuggestionWorkingTreePaths(
    [...entries(git('diff', '--name-only', '--no-renames', '-z', WINTER_RELEASE_BASE, '--')),
      ...entries(git('ls-files', '--others', '--exclude-standard', '-z'))], WINTER_RELEASE_BASE)
  assert.equal(winterReleaseReceiptMatches(), true)
  assert.deepEqual([...observed].sort(), [...Object.keys(winterReceipt.files), WINTER_RELEASE_RECEIPT_PATH].sort())
  assert.deepEqual([...observed].filter(path => !path.startsWith('tests/')).sort(), [...WINTER_RELEASE_RUNTIME].sort())

  const homepage = 'app/page.js'
  const current = await readFile(new URL('../' + homepage, import.meta.url))
  const tampered = Buffer.concat([current, Buffer.from('\n')])
  assert.deepEqual(winterReleasePriorSource(homepage, current), git('show', WINTER_RELEASE_BASE + ':' + homepage))
  assert.equal(winterReleasePriorSource(homepage, tampered), tampered)
  const outOfScope = ['components/public-booking-page.js', 'lib/booking-engine.mjs', 'vercel.json', 'AGENTS.md']
  assert.deepEqual(winterReleaseWorkingTreePaths([...observed, ...outOfScope], WINTER_RELEASE_BASE), outOfScope)
})

test('the performance patch does not change booking, settings, catalogue records or original photography', async () => {
  const cwd = fileURLToPath(new URL('../', import.meta.url))
  const git = (...args) => execFileSync('git', args, { cwd })
  const split = bytes => bytes.toString('utf8').split('\0').filter(Boolean)
  const expected = [
    'app/inline-discovery-panel.css', 'app/inline-discovery.css', 'components/business-cover-photo.js',
    'components/discovery-search.js', 'components/inline-discovery-panel.js', 'components/marketing-navigation.js',
    'components/public-action.module.css', 'lib/discovery-photo-cover-owners.json', 'lib/discovery-photo-presentation.mjs',
    'lib/discovery/catalogue-search.mjs', 'lib/public-action-motion.mjs', 'lib/public-business-cover-photo.mjs',
  ].sort()
  assert.deepEqual([...Object.keys(receipt.changed), ...Object.keys(receipt.added)].sort(), expected)
  const paths = new Set([...split(git('diff', '--name-only', '-z', receipt.baseline, '--')),
    ...split(git('ls-files', '--others', '--exclude-standard', '-z'))])
  for (const path of paths) if (homeServicePriceOrderMatches(path) ||
    !expected.includes(path) && (winterReleaseAllowsPath(path) || searchSuggestionReleaseAllowsRuntime(path))) paths.delete(path)
  assert.deepEqual([...paths].filter(path => path !== 'node_modules' && !path.startsWith('tests/') && !businessSignupHoursAllowsPath(path) && !businessOnboardingSofiaAllowsPath(path) && !providerRolePhotosAllowsNewFile(path) && !releaseRuleMatches(path) && (expected.includes(path) || (!searchLocationContactAllowsPath(path) && !signupBookingPhonesAllowsPath(path) && !catalogueIntakeAllowsPath(path) && !detailPreviewAllowsPath(path) && !preparedPhotosAllowsPath(path) && !staticWebpCacheCpuAllowsFileChange(path) && !mobileDiscoveryFirstPaintAllowsFileChange(path) && !homepageBrowseStartAllowsPath(path)))).sort(), expected)
  for (const path of expected) assert.ok(discoveryPerformanceAllowsPath(path), path)
  for (const path of [...Object.keys(receipt.changed), ...Object.keys(receipt.adapters)]) {
    const current = await readFile(new URL('../' + path, import.meta.url))
    assert.deepEqual(discoveryPerformancePriorSource(path, current), git('show', receipt.baseline + ':' + path))
    const tampered = Buffer.concat([current, Buffer.from('\n')])
    assert.equal(discoveryPerformancePriorSource(path, tampered), tampered)
  }
})
