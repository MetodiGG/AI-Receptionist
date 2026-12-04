import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import test from 'node:test'
import receipt from './fixtures/signup-booking-phones-approval.json' with { type: 'json' }
import { SEARCH_LOCATION_CONTACT_BASE, searchLocationContactAllowsPath, searchLocationContactPriorSource } from './search-location-contact-scope.mjs'
import {
  SIGNUP_BOOKING_PHONES_BASE, SIGNUP_BOOKING_PHONES_RUNTIME, signupBookingPhonesAllowsPath,
  signupBookingPhonesAllowsNewFile, signupBookingPhonesAllowsFileChange, signupBookingPhonesPriorSource,
} from './signup-booking-phones-scope.mjs'

import { offerRecheckWorkingTreePaths } from './catalogue-offer-recheck-20261204-scope.mjs'

const cwd = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd, maxBuffer: 8 * 1024 * 1024 })
const sha = data => createHash('sha256').update(data).digest('hex')
const paths = bytes => bytes.toString('utf8').split('\0').filter(Boolean)
const receiptPath = 'tests/fixtures/signup-booking-phones-approval.json'

test('the signup booking-phone change stays within its exact runtime and validation scope', () => {
  assert.equal(receipt.base, SIGNUP_BOOKING_PHONES_BASE)
  const priorRelease = new Set(paths(git('diff', '--name-only', '--no-renames', '-z', receipt.base, SEARCH_LOCATION_CONTACT_BASE, '--')))
  const observed = offerRecheckWorkingTreePaths(new Set([...paths(git('diff', '--name-only', '--no-renames', '-z', receipt.base, '--')),
    ...paths(git('ls-files', '--others', '--exclude-standard', '-z'))]), receipt.base)
    .filter(path => path !== receiptPath && path !== 'tests/fixtures/search-location-contact-approval.json'
      && (priorRelease.has(path) || !searchLocationContactAllowsPath(path))).sort()
  assert.deepEqual(observed, Object.keys(receipt.files).sort())
  assert.deepEqual(observed.filter(path => !path.startsWith('tests/')), [...SIGNUP_BOOKING_PHONES_RUNTIME].sort())
  for (const path of observed) {
    const expected = receipt.files[path], file = new URL(path, cwd), stat = lstatSync(file)
    const current = searchLocationContactPriorSource(path, readFileSync(file))
    assert.ok(stat.isFile() && !(stat.mode & 0o111), path)
    assert.equal(sha(current), expected.after, path)
    assert.equal(signupBookingPhonesAllowsPath(path), true, path)
    assert.equal(signupBookingPhonesAllowsNewFile(path), expected.before === null, path)
    assert.equal(signupBookingPhonesAllowsFileChange(path), expected.before !== null, path)
    if (expected.before === null) {
      assert.equal(git('ls-tree', receipt.base, '--', path).length, 0, path)
      assert.equal(signupBookingPhonesPriorSource(path, current), current, path)
    } else {
      const before = git('show', receipt.base + ':' + path)
      assert.equal(sha(before), expected.before, path)
      assert.notEqual(sha(current), expected.before, path)
      assert.deepEqual(signupBookingPhonesPriorSource(path, current), before, path)
    }
    const tampered = Buffer.concat([current, Buffer.from('\n')])
    assert.equal(signupBookingPhonesPriorSource(path, tampered), tampered, path)
  }
})

test('the signup booking-phone approval excludes real bookings, calendars, location rules and migrations', () => {
  for (const path of ['lib/booking-engine.mjs', 'app/dashboard/appointments/page.js', 'components/monthly-booking-calendar.js',
    'app/api/public/[slug]/bookings/route.js', 'app/api/calendar/[token]/route.js', 'lib/business-directions.mjs',
    'lib/discovery/sofia-catalogue.mjs', 'scripts/prepare-staging.mjs', 'supabase/config.toml', 'package.json',
    'pnpm-lock.yaml', 'supabase/migrations/20261129130000_unique_business_signup_contacts.sql', '../outside', '__proto__']) {
    assert.equal(signupBookingPhonesAllowsPath(path), false, path)
  }
})
