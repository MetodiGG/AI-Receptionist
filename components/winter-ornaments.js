import { useId } from 'react'
import styles from './winter-ornaments.module.css'
import { WinterAtelierTree, WinterAtelierTreeDefinition } from './winter-atelier-tree'

// Called only by the server homepage. Client navigation/search receive the
// already-rendered slots and do not bundle the decorative artwork.
export function createWinterHomeDecor() {
  return {
    pageClass: styles.seasonal,
    definitions: <WinterAtelierTreeDefinition className={styles.treeDefinition}/>,
    header: {
      brandClass: styles.brand, navigationClass: styles.navigation,
      hat: <WinterLogoHat/>, garland: <WinterHeaderGarland/>,
    },
    hero: <WinterHeroOrnaments/>,
    divider: <WinterDividerOrnaments/>,
    footer: <WinterFooterOrnaments/>,
  }
}

export function WinterLogoHat() {
  const id = useId()
  return <svg className={styles.hat} viewBox="0 0 72 49" aria-hidden="true" focusable="false" data-winter-hat>
    <defs>
      <linearGradient id={`${id}-velvet`} x1="20%" y1="8%" x2="78%" y2="100%">
        <stop stopColor="#e38366"/><stop offset=".37" stopColor="#af4539"/><stop offset=".75" stopColor="#862e2d"/><stop offset="1" stopColor="#552125"/>
      </linearGradient>
      <linearGradient id={`${id}-fur`} x1="18%" y1="0%" x2="68%" y2="100%">
        <stop stopColor="#fff8e9"/><stop offset=".55" stopColor="#f1dcc7"/><stop offset="1" stopColor="#cfa992"/>
      </linearGradient>
      <radialGradient id={`${id}-pom`} cx="31%" cy="24%" r="77%">
        <stop stopColor="#fffdf3"/><stop offset=".7" stopColor="#f4dfc8"/><stop offset="1" stopColor="#d0a892"/>
      </radialGradient>
    </defs>
    <g transform="translate(72 0) scale(-1 1)">
    <path d="M10 37C12 23 19 9 31 5c12-4 23 1 28 11 2.6 5.2 5.5 8.3 9 11.6l-9.4 2.1C53 24 48 19 42 21c-3.2 1.1-5.2 5.2-5.6 12Z" fill={`url(#${id}-velvet)`} stroke="#713129" strokeWidth=".8" strokeLinejoin="round"/>
    <path d="M14.4 31C18.6 17 25 10.6 34.1 8.1c7.2-1.9 14.5-.4 19.8 4.8-7-3.3-13.2-3-18.7-.9-7.3 2.8-11.8 8.4-14.4 16.4Z" fill="#f3a48a" opacity=".34"/>
    <path d="M29 33c3-10.4 7.2-16.3 13.5-17.5 4.3-.9 8.3.8 11.4 4.1-10.7-3.7-15.5 3.7-17.5 13.4Z" fill="#6d232a" opacity=".65"/>
    <path d="M17 29.5c3.2-9.7 10.7-17.6 20.7-18.2" fill="none" stroke="#edb498" strokeWidth=".8" strokeLinecap="round" strokeDasharray=".6 2.25" opacity=".8"/>
    <path d="M8.8 33.3c8.9-2.8 20.2-5.3 32.5-4 3.6.4 5.8 4.3 4.4 7.1-1.2 2.7-4.1 3.5-6.7 2.9-2.2 1.4-5.4 1.9-7.9 1.4-2.4 1.4-5.3 1.8-8.3 1.4-2.2 1.6-5.3 2-7.9 1.6-3.5 1.8-8.3.5-9.6-3.5-.9-2.8.8-5.8 3.5-6.9Z" fill={`url(#${id}-fur)`} stroke="#c9a58d" strokeWidth=".7"/>
    <path d="M9.3 36.2c9.2-3.6 20.2-5.3 31.7-4.1" fill="none" stroke="#fffbec" strokeWidth="1.25" strokeLinecap="round" opacity=".8"/>
    <path d="M63 21.3c1.8-.9 3.6.2 4.4 1.5 2 .3 3.2 2 3.1 3.8 1.2 1.5.4 3.5-.8 4.6-.4 2.1-2.8 3.1-4.5 2.7-1.9 1.1-4.2.3-5.2-1.3-2.2-.5-3.6-2.2-3.2-4.3-.4-1.9.8-3.8 2.6-4.3.7-1.5 2.1-2.6 3.6-2.7Z" fill={`url(#${id}-pom)`} stroke="#d7ae91" strokeWidth=".7"/>
    <path d="M60.4 26.5c.3-1.3 1.8-2.4 3.1-2.4" fill="none" stroke="#fff9e9" strokeWidth="1.05" strokeLinecap="round"/>
    </g>
  </svg>
}

// The same points define the wire and the lamp sockets. Endpoints are the
// last letter of the wordmark and the upper tip of the moon icon.
const wideCable = [[0, 19], [100, 43], [200, 19], [300, 49], [400, 14]]
const shortCable = [[0, 19], [200, 44], [400, 14]]
const winterLamps = [
  [3.8, 'honey', -16], [12, 'apricot', -12, 'narrow'], [24, 'moss', -4],
  [34, 'cream', 6], [44, 'honey', 10, 'narrow'], [54, 'cedar', -15],
  [65, 'cream', -8, 'phone'], [75, 'apricot', 1], [84, 'moss', 7],
  [90, 'cedar', 10, 'narrow'], [96.4, 'honey', 15],
]

function cablePath([start, bend, join, otherBend, end]) {
  const firstCurve = `M${start.join(' ')} Q${bend.join(' ')} ${join.join(' ')}`
  return end ? `${firstCurve} Q${otherBend.join(' ')} ${end.join(' ')}` : firstCurve
}

function cableHeight(x, points) {
  const secondArc = points.length === 5 && x >= 50
  const pointIndex = secondArc ? 2 : 0
  const u = points.length === 5 ? (x - (secondArc ? 50 : 0)) / 50 : x / 100
  const v = 1 - u
  return v * v * points[pointIndex][1] + 2 * u * v * points[pointIndex + 1][1] + u * u * points[pointIndex + 2][1]
}

export function WinterHeaderGarland() {
  return <span className={styles.garland} aria-hidden="true" data-winter-garland>
    <span className={styles.garlandFrame}>
      <svg className={styles.wire} viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <g className={styles.archedWire}>
          <path className={styles.wireShadow} d={cablePath(wideCable)} vectorEffect="non-scaling-stroke"/>
          <path className={styles.wireCopper} d={cablePath(wideCable)} vectorEffect="non-scaling-stroke"/>
        </g>
        <g className={styles.shortWire}>
          <path className={styles.wireShadow} d={cablePath(shortCable)} vectorEffect="non-scaling-stroke"/>
          <path className={styles.wireCopper} d={cablePath(shortCable)} vectorEffect="non-scaling-stroke"/>
        </g>
      </svg>
      <i className={styles.brandFastener} data-winter-fastener="brand"/>
      <i className={styles.themeFastener} data-winter-fastener="theme"/>
      {winterLamps.map(([x, tone, lean, narrow]) => <span key={x}
        className={`${styles.lamp} ${styles[tone]}${narrow ? ` ${styles.lampNarrow}` : ''}${narrow === 'phone' ? ` ${styles.lampPhone}` : ''}`}
        style={{ '--lamp-x': `${x}%`, '--lamp-y': `${cableHeight(x, wideCable)}px`, '--lamp-short-y': `${cableHeight(x, shortCable)}px`, '--lamp-lean': `${lean}deg` }} data-winter-lamp>
        <i className={styles.socket}/><i className={styles.glass}/>
      </span>)}
    </span>
  </span>
}

// The mobile fall is concentrated by the edges; the wide header gets a few
// additional flakes. Delay + duration always stays under five seconds.
const flakes = [
  [1, 0, 50, 13], [6, 28, 310, 10], [11, 6, 470, 15],
  [18, 19, 210, 11], [25, 1, 575, 9], [76, 11, 190, 10], [85, 3, 540, 14],
  [91, 24, 70, 12], [96, 1, 355, 9],
  [34, 3, 145, 12], [43, 16, 445, 10], [56, 1, 280, 15],
  [68, 11, 505, 9],
]

// One pointed, fern-like arm and its reflection, with open gaps between the
// fronds. Rotate it six ways without adding a centre ring or a disc.
const halfArm = [
  [0, -19], [0.75, -16.3], [1.9, -17.3], [1.65, -16], [0.73, -15.1],
  [0.78, -13.1], [3.15, -15.35], [3, -13.8], [0.89, -11.42],
  [0.91, -9.84], [4.85, -13.45], [4.5, -11.38], [1.05, -7.85],
  [1.08, -6.5], [4.48, -9.45], [4.05, -7.52], [1.12, -4.7],
  [1.17, -3.2], [3.35, -5.02], [2.77, -3.42], [1.24, -1.6], [1.16, 0.9],
]
const arm = [...halfArm, ...halfArm.slice(1).reverse().map(([x, y]) => [-x, y])]
const crystal = Array.from({ length: 6 }, (_, index) => {
  const radians = index * Math.PI / 3
  const c = Math.cos(radians), s = Math.sin(radians)
  const point = ([x, y]) => [20 + x * c - y * s, 20 + x * s + y * c]
    .map(value => Number(value.toFixed(2))).join(' ')
  const [tip, ...edge] = arm.map(point)
  return `M${tip}L${edge.join(' ')}Z`
}).join('')

function WinterFlake({ crystalId }) {
  return <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <use href={`#${crystalId}`} fill="#fff" stroke="var(--flake-outline, #79583e99)" strokeWidth="1.7" strokeLinejoin="round" paintOrder="stroke fill"/>
  </svg>
}

export function WinterHeroOrnaments() {
  const crystalId = `winter-crystal-${useId()}`
  return <div className={styles.heroAnchor} aria-hidden="true">
    <span className={styles.snow} data-winter-snow>
      <svg className={styles.crystalDefinitions} width="0" height="0" aria-hidden="true" focusable="false">
        <defs><path id={crystalId} d={crystal}/></defs>
      </svg>
      {flakes.map(([x, y, delay, size], index) => <i key={x} className={index > 8 ? styles.wideFlake : undefined} data-winter-flake style={{ '--flake-x': `${x}%`, '--flake-y': `${y}px`, '--flake-delay': `${delay}ms`, '--flake-size': `${size}px`, '--flake-drift': index % 2 ? '15px' : '7px' }}><WinterFlake crystalId={crystalId}/></i>)}
    </span>
    <span className={styles.heroVignette}><WinterAtelierTree className={styles.heroTree}/></span>
  </div>
}

export function WinterDividerOrnaments() {
  return <div className={styles.dividerAnchor} aria-hidden="true"><i/><WinterAtelierTree className={styles.dividerTree}/><i/></div>
}

export function WinterFooterOrnaments() {
  return <div className={styles.footerAnchor} aria-hidden="true">
    <div className={styles.footerCopse}><WinterAtelierTree className={styles.footerTreeOuter}/><WinterAtelierTree className={styles.footerTree}/><WinterAtelierTree className={styles.footerTreeOuter}/></div>
  </div>
}
