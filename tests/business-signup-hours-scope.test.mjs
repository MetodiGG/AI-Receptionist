import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import test from 'node:test'
import receipt from './fixtures/business-signup-hours-approval.json' with { type: 'json' }
import { SIGNUP_BOOKING_PHONES_BASE, signupBookingPhonesAllowsPath, signupBookingPhonesPriorSource } from './signup-booking-phones-scope.mjs'
import { searchLocationContactAllowsPath } from './search-location-contact-scope.mjs'
import { SIGNUP_HOURS_BASE, SIGNUP_HOURS_CHANGED, SIGNUP_HOURS_ADDED,
  businessSignupHoursAllowsFileChange, businessSignupHoursAllowsNewFile,
  businessSignupHoursAllowsPath, businessSignupHoursPriorSource } from './business-signup-hours-scope.mjs'

import { offerRecheckWorkingTreePaths } from './catalogue-offer-recheck-20261204-scope.mjs'

const cwd = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd, maxBuffer: 8 * 1024 * 1024 })
const sha = source => createHash('sha256').update(source).digest('hex')
const paths = bytes => bytes.toString('utf8').split('\0').filter(Boolean)
const runtimePaths = list => list.filter(path => path !== 'node_modules' && !path.startsWith('tests/')).sort()
const reviewFiles = [
  'tests/business-application-photo-required.test.mjs',
  'tests/business-onboarding-sofia-scope.mjs',
  'tests/business-onboarding-sofia-scope.test.mjs',
  'tests/business-setup-catalogue.test.mjs',
  'tests/business-signup-hours-scope.mjs',
  'tests/business-signup-hours-scope.test.mjs',
  'tests/catalogue-only-release-scope.mjs',
  'tests/discovery-performance-scope.mjs',
  'tests/discovery-performance-scope.test.mjs',
  'tests/fixtures/business-signup-hours-approval.json',
  'tests/navigation-and-duration.test.mjs',
  'tests/phone-booking.test.mjs',
  'tests/provider-role-photo-scope.test.mjs',
  'tests/quick-choice-onboarding.test.mjs',
  'tests/service-name-input.test.mjs',
  'tests/signup-phone.test.mjs',
  'tests/signup-service-suggestions.test.mjs',
  'tests/signup-weekly-hours.test.mjs',
].sort()
const current = path => {
  const file = new URL(path, cwd), stat = lstatSync(file)
  assert.ok(stat.isFile() && !(stat.mode & 0o111), 'only normal nonexecutable files may be sealed: ' + path)
  return signupBookingPhonesPriorSource(path, readFileSync(file))
}

test('the signup successor seals each reviewed file against the actual Nov 27 deployment and does not include unrelated runtime paths', () => {
  assert.equal(receipt.baseline, SIGNUP_HOURS_BASE)
  assert.deepEqual(Object.keys(receipt.changed).sort(), [...SIGNUP_HOURS_CHANGED].sort())
  assert.deepEqual(Object.keys(receipt.added).sort(), [...SIGNUP_HOURS_ADDED].sort())
  const observed = new Set(offerRecheckWorkingTreePaths(new Set([...paths(git('diff', '--name-only', '--no-renames', '-z', SIGNUP_HOURS_BASE, '--')),
    ...paths(git('ls-files', '--others', '--exclude-standard', '-z'))]), SIGNUP_HOURS_BASE))
  const previous = new Set(paths(git('diff', '--name-only', '--no-renames', '-z', SIGNUP_HOURS_BASE, SIGNUP_BOOKING_PHONES_BASE, '--')))
  for (const path of observed) {
    if (!previous.has(path) && (path === 'tests/fixtures/signup-booking-phones-approval.json'
      || path === 'tests/fixtures/search-location-contact-approval.json' || signupBookingPhonesAllowsPath(path)
      || searchLocationContactAllowsPath(path))) observed.delete(path)
  }
  assert.deepEqual(runtimePaths([...observed]), [...SIGNUP_HOURS_CHANGED, ...SIGNUP_HOURS_ADDED].sort())
  assert.deepEqual([...observed].filter(path => path.startsWith('tests/')).sort(), reviewFiles,
    'only the listed validation tests and exact-source history adapters are included')
  for (const path of SIGNUP_HOURS_CHANGED) {
    const before = git('show', SIGNUP_HOURS_BASE + ':' + path), now = current(path)
    assert.equal(sha(before), receipt.changed[path].before, path)
    assert.equal(sha(now), receipt.changed[path].after, path)
    assert.notEqual(sha(now), sha(before), path)
    assert.ok(businessSignupHoursAllowsFileChange(path), path)
    assert.equal(businessSignupHoursAllowsNewFile(path), false, path)
    assert.deepEqual(businessSignupHoursPriorSource(path, now), before, path)
    assert.equal(businessSignupHoursPriorSource(path, now.toString()), before.toString(), path)
    assert.equal(businessSignupHoursPriorSource(path, before), before, path)
    const tampered = Buffer.concat([now, Buffer.from('\n')])
    assert.equal(businessSignupHoursPriorSource(path, tampered), tampered, 'later edits must stay visible: ' + path)
  }
  for (const path of SIGNUP_HOURS_ADDED) {
    const now = current(path)
    assert.equal(sha(now), receipt.added[path], path)
    assert.deepEqual(paths(git('ls-tree', '--name-only', '-r', '-z', SIGNUP_HOURS_BASE, '--', path)), [], path)
    assert.ok(businessSignupHoursAllowsNewFile(path), path)
    assert.equal(businessSignupHoursAllowsFileChange(path), false, path)
    assert.equal(businessSignupHoursPriorSource(path, now), now, path)
  }
})

test('signup authorization cannot include bookings, staff calendars, migrations, authentication, original photos, configuration or neighboring files', () => {
  const probe = Buffer.from('Unapproved bytes')
  for (const path of ['app/api/public/business-applications/route.js', 'lib/business-application.mjs', 'lib/booking-engine.mjs',
    'app/dashboard/appointments/page.js', 'app/book/[slug]/page.js', 'components/weekly-schedule-fields.js',
    'components/opening-hours-editor.js', 'components/signup-other.js', 'lib/server-auth.js',
    'lib/discovery/sofia-catalogue.mjs', 'public/business-cover-photos/unreviewed.webp',
    'supabase/migrations/unreviewed.sql', 'package.json', 'pnpm-lock.yaml', 'next.config.mjs', 'vercel.json',
    'tests/fixtures/business-onboarding-sofia-approval.json', '../outside.mjs', '__proto__']) {
    assert.equal(businessSignupHoursAllowsPath(path), false, path)
    assert.equal(businessSignupHoursPriorSource(path, probe), probe, path)
  }
})
