import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import test from 'node:test'
import receipt from './fixtures/search-location-contact-approval.json' with { type: 'json' }
import {
  SEARCH_LOCATION_CONTACT_BASE, SEARCH_LOCATION_CONTACT_RUNTIME, searchLocationContactAllowsPath, searchLocationContactAllowsNewFile,
  searchLocationContactAllowsFileChange, searchLocationContactPriorSource,
} from './search-location-contact-scope.mjs'

import { offerRecheckValidationPriorSource, offerRecheckWorkingTreePaths } from './catalogue-offer-recheck-20261204-scope.mjs'

const cwd = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd, maxBuffer: 8 * 1024 * 1024 })
const sha = data => createHash('sha256').update(data).digest('hex')
const paths = bytes => bytes.toString('utf8').split('\0').filter(Boolean)
const receiptPath = 'tests/fixtures/search-location-contact-approval.json'

test('the search, nearby and signup contact fixes are sealed against the previous GoRez production revision', () => {
  assert.equal(receipt.base, SEARCH_LOCATION_CONTACT_BASE)
  const observed = offerRecheckWorkingTreePaths(new Set([...paths(git('diff', '--name-only', '--no-renames', '-z', receipt.base, '--')),
    ...paths(git('ls-files', '--others', '--exclude-standard', '-z'))]), receipt.base).filter(path => path !== receiptPath).sort()
  assert.deepEqual(observed, Object.keys(receipt.files).sort())
  assert.deepEqual(observed.filter(path => !path.startsWith('tests/')), [...SEARCH_LOCATION_CONTACT_RUNTIME].sort())
  for (const path of observed) {
    const expected = receipt.files[path], file = new URL(path, cwd), stat = lstatSync(file)
    const current = offerRecheckValidationPriorSource(path, readFileSync(file))
    assert.ok(stat.isFile() && !(stat.mode & 0o111), path)
    assert.equal(sha(current), expected.after, path)
    assert.equal(searchLocationContactAllowsPath(path), true, path)
    assert.equal(searchLocationContactAllowsNewFile(path), expected.before === null, path)
    assert.equal(searchLocationContactAllowsFileChange(path), expected.before !== null, path)
    if (expected.before === null) {
      assert.equal(git('ls-tree', receipt.base, '--', path).length, 0, path)
      assert.equal(searchLocationContactPriorSource(path, current), current, path)
    } else {
      const before = git('show', receipt.base + ':' + path)
      assert.equal(sha(before), expected.before, path)
      assert.notEqual(sha(current), expected.before, path)
      assert.deepEqual(searchLocationContactPriorSource(path, current), before, path)
    }
    const tampered = Buffer.concat([current, Buffer.from('\n')])
    assert.equal(searchLocationContactPriorSource(path, tampered), tampered, path)
  }
})

test('this approval does not include booking, calendars, real photos, catalogue data, settings or nearby files', () => {
  const probe = Buffer.from('not approved')
  for (const path of ['lib/booking-engine.mjs', 'app/dashboard/appointments/page.js', 'app/book/[slug]/page.js',
    'app/api/public/[slug]/bookings/route.js', 'app/dashboard/settings/page.js', 'lib/discovery/sofia-catalogue.mjs',
    'public/businesses/vesi-studio/interior-20261026.webp', 'next.config.mjs', 'supabase/config.toml',
    'package.json', 'pnpm-lock.yaml', 'supabase/migrations/unrelated.sql', '../outside', '__proto__']) {
    assert.equal(searchLocationContactAllowsPath(path), false, path)
    assert.equal(searchLocationContactPriorSource(path, probe), probe, path)
  }
})
