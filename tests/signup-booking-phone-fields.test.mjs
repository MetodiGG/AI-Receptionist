import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { signupBookingPhoneDraft } from '../lib/signup-phone.mjs'

const require = createRequire(import.meta.url)
const { loadBindings, transform } = require('next/dist/build/swc')
await loadBindings()
const filename = '../components/booking-mode-fields.js'
const { code } = await transform(await readFile(new URL(filename, import.meta.url), 'utf8'), {
  filename,
  jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } },
  module: { type: 'commonjs' },
})
const module = { exports: {} }
new Function('require', 'module', 'exports', code)(path => path === './icon' ? { Icon: () => null } : require(path), module, module.exports)
const { BookingModeFields } = module.exports
const render = (mode, { presentation = 'cards', locale = 'bg', values = [''], issue, disabled } = {}) =>
  renderToStaticMarkup(createElement(BookingModeFields, {
    mode, presentation, locale, url: '', consent: false, onChange() {},
    bookingPhones: { values, issue, disabled, onChange() {} },
  }))

test('only the phone option in public signup renders the booking phone panel', () => {
  const bg = render('phone')
  assert.match(bg, /По телефон[\s\S]*Телефон за резервации/)
  assert.match(bg, /Основен номер/)
  assert.match(bg, /Добави още един номер/)
  assert.equal([...bg.matchAll(/type="tel"/g)].length, 1)
  assert.equal([...bg.matchAll(/required=""/g)].length, 1)
  assert.match(bg, />\+359</)
  assert.match(render('phone', { locale: 'en' }), /Phone for bookings/)
  for (const html of [render('external'), render('gorez'), render('phone', { presentation: 'classic' })]) {
    assert.doesNotMatch(html, /signup-booking-phones|type="tel"/)
  }
})

test('the booking phone panel caps entries at three, labels optional rows and links an error to its field', () => {
  const html = render('phone', {
    values: ['882000001', '882000002', '882000002'], issue: { problem: 'duplicate', index: 2 },
  })
  assert.equal([...html.matchAll(/type="tel"/g)].length, 3)
  assert.equal([...html.matchAll(/required=""/g)].length, 1)
  assert.equal([...html.matchAll(/aria-invalid="true"/g)].length, 1)
  assert.match(html, /aria-describedby="[^"]*-error"/)
  assert.match(html, /role="alert">Телефоните за резервации трябва да са различни\./)
  assert.match(html, /Премахни допълнителен номер 2/)
  assert.doesNotMatch(html, /Добави още един номер/)
  assert.match(render('phone', { locale: 'en', values: ['882000001', ''], disabled: true }), /Remove additional number 1/)
})

test('draft normalizes mixed Bulgarian formatting, keeps order, and rejects missing, invalid and duplicate phones', () => {
  assert.deepEqual(signupBookingPhoneDraft(['088 200 0001', '+359 882 000 002', '00359 88 200 0003']), {
    numbers: ['+359882000001', '+359882000002', '+359882000003'],
  })
  assert.deepEqual(signupBookingPhoneDraft(['882000001', '', '882000003']), {
    numbers: ['+359882000001', '+359882000003'],
  })
  assert.deepEqual(signupBookingPhoneDraft(['', '882000003']), { problem: 'primary', index: 0 })
  assert.deepEqual(signupBookingPhoneDraft(['882000001', '123']), { problem: 'invalid', index: 1 })
  assert.deepEqual(signupBookingPhoneDraft(['882000001', '+359 (882) 000 001']), { problem: 'duplicate', index: 1 })
  assert.deepEqual(signupBookingPhoneDraft(['882000001', '882000002', '882000003', '882000004']), { problem: 'limit', index: 2 })
})
