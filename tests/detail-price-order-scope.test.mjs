import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import receipt from './fixtures/detail-price-order-scope.json' with { type: 'json' }
import { bookingWavePriorSource, bookingWaveWorkingTreePaths } from './catalogue-booking-wave-01-scope.mjs'
import {
  DETAIL_PRICE_ORDER_BASE, DETAIL_PRICE_ORDER_RECEIPT_PATH, DETAIL_PRICE_ORDER_RUNTIME, DETAIL_PRICE_ORDER_VALIDATION,
  detailPriceOrderAllowsFileChange, detailPriceOrderAllowsNewFile, detailPriceOrderPriorSource,
  detailPriceOrderReleaseReceiptMatches,
} from './detail-price-order-scope.mjs'

const root = new URL('../', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 8 * 1024 * 1024 })
const fileList = bytes => bytes.toString('utf8').split('\0').filter(Boolean)

test('only the two menu components and their display-only price sort change from the catalogue release', () => {
  const changed = bookingWaveWorkingTreePaths(new Set([...fileList(git('diff', '--name-only', '--no-renames', '-z', DETAIL_PRICE_ORDER_BASE, '--')),
    ...fileList(git('ls-files', '--others', '--exclude-standard', '-z'))]), DETAIL_PRICE_ORDER_BASE)
    .filter(path => path !== DETAIL_PRICE_ORDER_RECEIPT_PATH).sort()
  assert.deepEqual(changed, [...DETAIL_PRICE_ORDER_RUNTIME, ...DETAIL_PRICE_ORDER_VALIDATION].sort())
  assert.deepEqual(changed, Object.keys(receipt.files).sort())
  assert.equal(detailPriceOrderReleaseReceiptMatches(), true)
  for (const [path, { before }] of Object.entries(receipt.files)) {
    const current = bookingWavePriorSource(path, readFileSync(new URL(path, root)))
    assert.equal(before === null ? detailPriceOrderAllowsNewFile(path) : detailPriceOrderAllowsFileChange(path), true, path)
    if (before) assert.deepEqual(detailPriceOrderPriorSource(path, current), git('show', DETAIL_PRICE_ORDER_BASE + ':' + path), path)
    else assert.equal(detailPriceOrderPriorSource(path, current), current, path)
    const different = Buffer.concat([current, Buffer.from('\n')])
    assert.equal(detailPriceOrderPriorSource(path, different), different, path)
  }
  for (const path of ['app/businesses/catalogue/[id]/page.js', 'lib/discovery/business-details.mjs',
    'lib/discovery/rail.mjs', 'lib/discovery/sofia-catalogue.mjs', 'lib/seo.mjs', 'lib/booking-engine.mjs',
    'lib/booking-mode.mjs', 'components/public-booking-page.js', 'components/public-service-menu.module.css', 'app/layout.js']) {
    assert.equal(detailPriceOrderAllowsFileChange(path) || detailPriceOrderAllowsNewFile(path), false, path)
  }
})
