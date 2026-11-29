import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import * as bookingMode from '../../lib/booking-mode.mjs'

export async function loadAlternateBookingPhones() {
  const require = createRequire(import.meta.url), { loadBindings, transform } = require('next/dist/build/swc')
  await loadBindings()
  const source = await readFile(new URL('../../components/alternate-booking-phones.js', import.meta.url), 'utf8')
  const { code } = await transform(source, { filename: 'alternate-booking-phones.js',
    jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } })
  const output = { exports: {} }, stubs = { '../lib/booking-mode.mjs': bookingMode, './icon': { Icon: () => null }, './alternate-booking-phones.module.css': { phones: 'phone-links' } }
  new Function('require', 'module', 'exports', code)(name => name in stubs ? stubs[name] : require(name), output, output.exports)
  return output.exports
}
