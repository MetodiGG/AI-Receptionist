// Draw the farthest bough first; each successive silhouette tucks under the
// one above it, leaving the serrated needle tips and frost visibly separate.
const boughs = [
  {
    needles: 'M49 73 66 74C73 87 85 98 105 109l-9-1 6 6-12-2 4 5-12-2-2 5-10-3-7 6-10-5-7 5-8-4-10 2 2-4-12 2 3-5-13 3 6-7-10 1c13-6 28-14 40-30z',
    frost: 'M12 110c11-4 23-10 36-22m32 10c6 4 12 7 20 10M32 117l6-3m32 2 7-3',
  },
  {
    needles: 'M51 59h12c9 12 22 25 38 34l-8-1 4 6-10-2 4 5-11-3-3 5-9-3-6 5-7-3-8 4-6-4-8 3 1-5-10 1 4-6-11 3 4-6-9 2c14-8 29-20 39-35z',
    frost: 'M20 92c11-6 21-14 31-23m23 12 15 10m-44 10 5-4',
  },
  {
    needles: 'M53 47h12c6 10 16 21 29 30l-7-1 3 5-9-2 2 5-10-3-2 4-8-2-7 5-8-5-7 3-5-5-10 2 4-5-10 1c12-6 24-19 33-32z',
    frost: 'M26 76c10-5 20-14 28-25m21 15 10 8m-43 7 5-4',
  },
  {
    needles: 'M57 35h8c6 12 15 20 24 26l-7-1 3 5-9-2 1 4-9-3-7 6-7-4-8 3-5-4-8 2 4-5-9 1c14-9 23-19 29-28z',
    frost: 'M34 61c8-5 15-12 21-19m17 12 10 6',
  },
  {
    needles: 'M61 18c6 14 12 24 20 31l-7-2 2 5-7-3-2 5-6-2-6 4-6-3-6 1 3-5-8 2c11-9 19-19 23-33z',
    frost: 'M42 49c7-6 14-14 17-22m9 8 8 12',
  },
]

// Tarnished copper on the outside, champagne cores on the far-side fairy lights.
const lights = [
  [56, 38, 1.5], [63, 48, 1.9], [46, 55, 1.55], [72, 60, 2.15],
  [59, 64, 1.65], [42, 69, 1.5], [53, 78, 2.05], [69, 78, 1.45],
  [79, 83, 1.95], [37, 91, 1.9], [49, 98, 1.7], [67, 96, 2.1],
  [88, 101, 2.05], [27, 105, 1.75], [57, 110, 2.15], [75, 111, 1.65],
]

const instance = 'gorez-home-winter-fir'

export function WinterAtelierTree({ className }) {
  return <svg className={className} viewBox="0 0 116 144" aria-hidden="true" focusable="false" data-winter-tree>
    <use href={`#${instance}`}/>
  </svg>
}

export function WinterAtelierTreeDefinition({ className }) {
  const paint = name => `url(#${instance}-${name})`
  return <svg className={className} width="0" height="0" aria-hidden="true" focusable="false">
    <symbol id={instance} viewBox="0 0 116 144">
    <defs>
      <linearGradient id={`${instance}-pine`} x1="13%" y1="9%" x2="86%" y2="94%">
        <stop stopColor="var(--winter-fir-tip, #7d9881)"/>
        <stop offset=".45" stopColor="var(--winter-fir-mid, #4a7056)"/>
        <stop offset="1" stopColor="var(--winter-fir-shadow, #1d433b)"/>
      </linearGradient>
      <linearGradient id={`${instance}-basket`} x1="0%" y1="0%" x2="85%" y2="100%">
        <stop stopColor="var(--winter-fir-copper-light, #bd8f65)"/>
        <stop offset=".55" stopColor="#956342"/>
        <stop offset="1" stopColor="#634232"/>
      </linearGradient>
      <linearGradient id={`${instance}-bauble`} x2="95%" y2="85%">
        <stop stopColor="#f3bf98"/>
        <stop offset=".6" stopColor="#c87e54"/>
        <stop offset="1" stopColor="#a7523f"/>
      </linearGradient>
      <radialGradient id={`${instance}-light`}>
        <stop stopColor="#ffe1a4" stopOpacity=".84"/>
        <stop offset=".48" stopColor="#e9b468" stopOpacity=".3"/>
        <stop offset="1" stopColor="#db9f57" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id={`${instance}-ground`}>
        <stop stopColor="var(--winter-fir-ground, #956342)" stopOpacity=".3"/>
        <stop offset="1" stopColor="var(--winter-fir-ground, #956342)" stopOpacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="57" cy="135" rx="43" ry="7" fill={paint('ground')}/>
    <path d="M56 104h8l-1 25h-8z" fill="#624733"/>
    <path d="M43 121h30l-4 12q-10 3-23 0z" fill={paint('basket')}/>
    <path d="M47 125q12 2 23 0m-22 4q10 2 21 0m-18-6 2 9m2-8 1 9m4-9v9m4-9-1 9m4-9-1 8" fill="none" stroke="#f1ca93" strokeWidth=".65" opacity=".54"/>
    <path d="M43 122q15 2 30 0" fill="none" stroke="#7e563d" strokeWidth="1.8" strokeLinecap="round"/>
    {boughs.map(({ needles, frost }) => <g key={needles}>
      <path d={needles} transform="translate(0 1.9)" fill="var(--winter-fir-shadow, #1d433b)" opacity=".29"/>
      <path d={needles} fill={paint('pine')}/>
      <path d={frost} stroke="var(--winter-fir-frost, #d6ddbd)" fill="none" opacity=".48" strokeWidth=".85" strokeLinecap="round"/>
    </g>)}
    <path d="M24 95q29 17 61-1m-47-24q19 15 42 5M48 51q11 11 22 9" stroke="#7b4c32" strokeWidth="1.25" fill="none" opacity=".64" strokeLinecap="round"/>
    <path d="M24 94q29 17 61-1m-47-24q19 15 42 5M48 50q11 11 22 9" stroke="#daa46c" strokeWidth="1.05" fill="none" strokeDasharray="1 .95" strokeLinecap="round"/>
    <path d="M42 83v3m29-18v4m-18 25v4m28-14v4" stroke="#f0c28c" strokeWidth="1.02" strokeLinecap="round"/>
    <g fill={paint('bauble')} stroke="#a76b4c" strokeWidth=".6">
      <circle cx="42" cy="88.4" r="3.1"/><circle cx="71" cy="74.5" r="2.85"/><circle cx="53" cy="104" r="3.4"/><circle cx="81" cy="94" r="2.65"/>
    </g>
    <path d="M40.8 87.6h.1m28.9-14h.1m-18.2 29.5h.1m28-10.4h.1" stroke="#ffe0bb" strokeWidth="1.2" strokeLinecap="round"/>
    {lights.map(([x, y, radius], index) => <g key={x}>
      <circle cx={x} cy={y} r={radius * 3.2} fill={paint('light')}/>
      <circle cx={x} cy={y} r={radius} fill={index % 4 === 1 ? '#f5bc8a' : 'var(--winter-fir-lamp, #ffeaca)'}/>
    </g>)}
    <circle cx="61" cy="17" r="15" fill={paint('light')}/>
    <path d="M61 7.5 63.1 14.2 69.8 16.4 63.1 18.5 61 25.2 58.9 18.5 52.2 16.4 58.9 14.2Z" fill="#e1ae6e" stroke="#b77c48" strokeWidth=".55"/>
    <path d="m61 9 1 6.2 5 1.2-5 1.2-1 6.2-1-6.2-5-1.2 5-1.2z" fill="#fff0c8"/>
    </symbol>
  </svg>
}
