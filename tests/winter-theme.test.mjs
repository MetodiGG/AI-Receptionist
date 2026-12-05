import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { winterThemeEnabled } from '../lib/winter-theme.mjs'

const enabled = { GOREZ_WINTER_THEME: '1' }

test('winter ornaments default on in season in production and expire at local Sofia midnight', () => {
  const at = (date, config = enabled) => winterThemeEnabled(config, new Date(date))
  assert.equal(at('2026-12-05T12:00:00Z', {}), false)
  assert.equal(at('2026-12-05T12:00:00Z', { NODE_ENV: 'production' }), true)
  assert.equal(at('2026-12-05T12:00:00Z', { NODE_ENV: 'production', GOREZ_WINTER_THEME: '0' }), false)
  assert.equal(at('2026-12-05T12:00:00Z', { GOREZ_WINTER_THEME: '0' }), false)
  assert.equal(at('2026-11-30T21:59:59Z'), false)
  assert.equal(at('2026-11-30T22:00:00Z'), true)
  assert.equal(at('2027-01-06T21:59:59Z'), true)
  assert.equal(at('2027-01-06T22:00:00Z'), false)
  assert.equal(at('2027-07-01T10:00:00Z'), false)
  assert.equal(at('invalid-date'), false)
})

test('snow is isolated, finite, and absent with reduced motion', async () => {
  const style = await readFile(new URL('../components/winter-ornaments.module.css', import.meta.url), 'utf8')
  const ui = await readFile(new URL('../components/winter-ornaments.js', import.meta.url), 'utf8')
  assert.match(style, /animation: winter-fall 4\.2s ease-out var\(--flake-delay\) 1 both/)
  assert.doesNotMatch(style, /infinite/)
  assert.match(style, /@media \(prefers-reduced-motion: reduce\) \{\s*\.snow \{ display: none; \}/)
  assert.match(style, /\.wideFlake, \.footerTreeOuter \{ display: none; \}/)
  assert.match(ui, /<div className=\{styles\.heroAnchor\} aria-hidden="true">/)
  assert.match(ui, /data-winter-flake[^\n]*<WinterFlake crystalId=\{crystalId\}\/>/)
  assert.match(ui, /length: 6.*index/s)
  assert.match(ui, /const halfArm = \[/)
  assert.match(ui, /<defs><path id=\{crystalId\} d=\{crystal\}\/><\/defs>/)
  assert.match(ui, /<use href=[^\n]*fill="#fff"[^\n]*strokeWidth="1.7"/)
  assert.match(style, /translate3d\(var\(--flake-drift\), 55px, 0\)/)
  assert.doesNotMatch(ui, /setTimeout|setInterval|requestAnimationFrame|<canvas|fetch\(/)
})

test('artisan garland is decorative and seasonal, with fewer lamps on narrow screens', async () => {
  const [nav, search, home, ui, style, tree] = await Promise.all([
    '../components/marketing-navigation.js', '../components/discovery-search.js', '../app/page.js', '../components/winter-ornaments.js',
    '../components/winter-ornaments.module.css', '../components/winter-atelier-tree.js',
  ].map(path => readFile(new URL(path, import.meta.url), 'utf8')))
  assert.match(nav, /\{decoration\?\.garland\}[\s\S]*className="launch-nav-actions"/)
  assert.doesNotMatch(nav + search, /from ['"].*winter-ornaments/)
  assert.match(home, /winterThemeEnabled\(process\.env\)[\s\S]*await import\('\.\.\/components\/winter-ornaments'\)/)
  assert.match(ui, /aria-hidden="true" data-winter-garland/)
  assert.match(ui, /translate\(72 0\) scale\(-1 1\)/)
  assert.match(style, /\.brand > \.hat \{[\s\S]*?inline-size: 32px;/)
  assert.match(style, /transform-origin: 74% 70%;\s*transform: translateY\(-119%\) rotate\(-22deg\);/)
  assert.match(style, /max-width: 350px[\s\S]*?\.brand > \.hat \{ inline-size: 28px;/)
  assert.match(ui, /data-winter-fastener="brand"/)
  assert.match(ui, /data-winter-fastener="theme"/)
  assert.match(style, /--winter-theme-anchor: 19px;/)
  assert.match(style, /\.themeFastener \{[\s\S]*?inset-block-start: 14px;/)
  assert.match(style, /\.garland \{[\s\S]*?pointer-events: none;/)
  assert.match(style, /\.garlandFrame \{\s*inline-size: 100%;/)
  assert.match(style, /\.lamp:not\(\.lampNarrow\) \{ display: none; \}/)
  assert.match(style, /max-width: 350px[\s\S]*?\.lampPhone \{ display: none; \}/)
  assert.match(tree, /aria-hidden="true"/)
  assert.match(tree, /data-winter-tree/)
  assert.match(tree, /<symbol id=\{instance\}/)
  assert.match(tree, /<use href=\{/)
  assert.doesNotMatch(tree, /<animate|<script|https?:\/\//)
  assert.doesNotMatch(style, /infinite/)
})
