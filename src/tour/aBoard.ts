// A fuse board that was never fitted anywhere: a picture of it, drawn here, and what Claude would put down on seeing it. For
// the demos, and for trying the reading of a photo without having one read.

const W = 2000
const H = 1500

interface Way {
  name: string
  /** Letter and rating. None: a blank plate. */
  marked?: string
  /** What the chart says: the rating and the cable. */
  chart?: string
  live?: number
  /** The sun is on it. */
  glare?: boolean
}
const WAYS: Way[] = [
  { name: 'Cooker', marked: 'B32', chart: '32 A', live: 6 },
  { name: 'Shower', marked: 'B40', chart: '40 A', live: 10 },
  { name: 'Kitchen sockets', marked: 'B32', chart: '32 A', live: 2.5 },
  { name: 'Ground floor sockets', marked: 'B32', chart: '32 A', live: 2.5 },
  { name: 'First floor sockets', marked: 'B32', chart: '32 A', live: 2.5 },
  { name: 'Ground floor lights', marked: 'B6', chart: '6 A', live: 1.5 },
  { name: 'First floor lights', marked: 'B6', chart: '6 A', live: 1.5 },
  { name: 'Smoke alarms', marked: 'B6', chart: '6 A', live: 1.5 },
  { name: 'Immersion heater', marked: 'B16', chart: '20 A', live: 2.5 },
  { name: 'Garage', marked: 'B20', chart: '20 A', live: 4, glare: true },
  { name: 'Spare' },
  { name: 'Spare' },
]

/** Where the row of devices starts, and how wide one is. */
const X0 = 262
const Y0 = 742
const ONE = 92
const TALL = 372
/** The main switch and the surge protection take two places each. */
const at = (way: number) => ({ x: X0 + (4 + way) * ONE, y: Y0 })
/** The lines of the chart in the lid, in two columns. */
const line = (way: number) => ({ x: way < 6 ? 1010 : 1400, y: 196 + (way % 6) * 42 })

const text = (x: number, y: number, size: number, words: string, more = '') => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${words}</text>`
const box = (x: number, y: number, w: number, h: number, fill: string, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`
const screw = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="11" fill="url(#screw)" stroke="#8b8f94" stroke-width="1.5"/><path d="M${x - 7} ${y}h14M${x} ${y - 7}v14" stroke="#5d6166" stroke-width="2.6"/>`

function rcbo(way: number, w: Way): string {
  const { x, y } = at(way)
  const mid = x + ONE / 2
  const out = [box(x + 2, y, ONE - 4, TALL, 'url(#body)', 'rx="5" stroke="#a9adb2" stroke-width="1.6"')]
  if (!w.marked) return out.concat(box(x + 10, y + 12, ONE - 20, TALL - 24, '#e9ebed', 'rx="4" stroke="#c9cdd1"')).join('')
  out.push(
    screw(mid, y + 26),
    text(mid, y + 72, 13, 'OAKFIELD', 'text-anchor="middle" fill="#4b5563" font-weight="700"'),
    text(mid, y + 110, 31, w.marked, 'text-anchor="middle" fill="#111827" font-weight="700"'),
    text(mid, y + 131, 13, '230V~  50Hz', 'text-anchor="middle" fill="#374151"'),
    box(mid - 27, y + 139, 54, 21, 'none', 'stroke="#111827" stroke-width="1.8"'),
    text(mid, y + 155, 15, '6000', 'text-anchor="middle" fill="#111827" font-weight="700"'),
    // the lever, up
    box(mid - 25, y + 170, 50, 84, '#1f2937', 'rx="4"'),
    box(mid - 19, y + 174, 38, 36, 'url(#lever)', 'rx="3"'),
    text(mid, y + 245, 13, 'I-ON', 'text-anchor="middle" fill="#fff" font-weight="700"'),
    // the test button, what it trips at and the mark for type A
    box(x + 12, y + 264, 27, 27, '#facc15', 'rx="4" stroke="#a16207"'),
    text(x + 25.5, y + 284, 18, 'T', 'text-anchor="middle" fill="#422006" font-weight="700"'),
    `<path d="M${x + 46} ${y + 272}q5 -11 10 0t10 0M${x + 46} ${y + 286}q5 -11 10 0h2q5 -11 10 0" fill="none" stroke="#111827" stroke-width="1.8"/>`,
    text(mid, y + 309, 14, 'I∆n 30mA', 'text-anchor="middle" fill="#111827" font-weight="700"'),
    text(mid, y + 326, 11, 'BS EN 61009-1', 'text-anchor="middle" fill="#374151"'),
    screw(mid, y + 349),
  )
  return out.join('')
}

const HEAD = (x: number) => text(x, 150, 20, 'No.', 'font-weight="700"') + text(x + 48, 150, 20, 'Circuit', 'font-weight="700"') + text(x + 258, 150, 20, 'A', 'font-weight="700"') + text(x + 306, 150, 20, 'mm²', 'font-weight="700"')

/** The picture, as an SVG. */
export function boardSvg(): string {
  const main = X0
  const spd = X0 + 2 * ONE
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, 'Liberation Sans', sans-serif">
<defs>
<linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9d4c9"/><stop offset="1" stop-color="#b9b2a4"/></linearGradient>
<linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdfdfd"/><stop offset="1" stop-color="#dfe2e6"/></linearGradient>
<linearGradient id="lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfd3d8"/><stop offset="1" stop-color="#f1f3f5"/></linearGradient>
<linearGradient id="body" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#eceef0"/><stop offset=".5" stop-color="#ffffff"/><stop offset="1" stop-color="#e3e6e9"/></linearGradient>
<linearGradient id="lever" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b7280"/><stop offset="1" stop-color="#374151"/></linearGradient>
<linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ef4444"/><stop offset="1" stop-color="#b91c1c"/></linearGradient>
<radialGradient id="screw"><stop offset="0" stop-color="#f3f4f6"/><stop offset="1" stop-color="#b6bbc1"/></radialGradient>
<radialGradient id="glare"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".55" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="light" cx=".72" cy=".2" r="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></radialGradient>
<filter id="soft" x="-10%" y="-10%" width="120%" height="125%"><feGaussianBlur stdDeviation="22"/></filter>
</defs>
${box(0, 0, W, H, 'url(#wall)')}
${box(168, 560, 1700, 830, '#000', 'rx="26" opacity=".38" filter="url(#soft)"')}
<path d="M150 540L196 84Q198 70 212 70H1788Q1802 70 1804 84L1850 540Z" fill="url(#lid)" stroke="#aeb3b9" stroke-width="3"/>
${box(262, 118, 640, 366, '#f8fafc', 'rx="8" stroke="#cbd5e1" stroke-width="2"')}
${text(296, 184, 38, 'DB1', 'font-weight="700" fill="#111827"')}
${text(296, 236, 25, 'Consumer unit, 100 A supply', 'fill="#1f2937"')}
${text(296, 278, 25, 'Surge protection fitted: type 2', 'fill="#1f2937"')}
<path d="M296 316h572" stroke="#94a3b8" stroke-width="2"/>
${text(296, 356, 21, 'This installation has 30 mA RCD protection on', 'fill="#334155"')}
${text(296, 386, 21, 'every circuit. Press each test button twice a', 'fill="#334155"')}
${text(296, 416, 21, 'year. If a device does not switch off, call an', 'fill="#334155"')}
${text(296, 446, 21, 'electrician.', 'fill="#334155"')}
${box(980, 104, 800, 380, '#fffef7', 'rx="4" stroke="#c9c3ae" stroke-width="2" transform="rotate(-.5 1380 290)"')}
<g fill="#1f2937">${HEAD(1010)}${HEAD(1400)}<path d="M1008 162h360M1398 162h352" stroke="#6b7280" stroke-width="2"/>
${WAYS.map((w, i) => {
  const { x, y } = line(i)
  return text(x, y, 21, String(i + 1)) + text(x + 48, y, 21, w.name) + (w.chart ? text(x + 258, y, 21, w.chart.replace(' A', '')) + text(x + 306, y, 21, String(w.live)) : '')
}).join('')}</g>
${box(150, 540, 1700, 790, 'url(#steel)', 'rx="20" stroke="#aeb3b9" stroke-width="3"')}
${text(196, 612, 30, 'OAKFIELD', 'font-weight="700" fill="#6b7280" letter-spacing="3"')}
${text(1804, 612, 22, '12-way metal consumer unit  BS EN 61439-3', 'text-anchor="end" fill="#6b7280"')}
${box(X0 - 26, Y0 - 58, 16 * ONE + 52, TALL + 176, '#cfd4d9', 'rx="12"')}
${box(X0 - 12, Y0 - 24, 16 * ONE + 24, TALL + 48, '#2b3036', 'rx="6"')}
${box(main + 2, Y0, 2 * ONE - 4, TALL, 'url(#body)', 'rx="5" stroke="#a9adb2" stroke-width="1.6"')}
${screw(main + 46, Y0 + 26)}${screw(main + 138, Y0 + 26)}${screw(main + 46, Y0 + 349)}${screw(main + 138, Y0 + 349)}
${text(main + 92, Y0 + 76, 20, 'MAIN SWITCH', 'text-anchor="middle" font-weight="700" fill="#111827"')}
${text(main + 92, Y0 + 116, 34, '100A', 'text-anchor="middle" font-weight="700" fill="#111827"')}
${text(main + 92, Y0 + 142, 16, 'AC-22A  230/400V~', 'text-anchor="middle" fill="#374151"')}
${box(main + 40, Y0 + 162, 104, 112, '#1f2937', 'rx="5"')}${box(main + 48, Y0 + 168, 88, 52, 'url(#red)', 'rx="4"')}${text(main + 92, Y0 + 261, 20, 'I-ON', 'text-anchor="middle" fill="#fff" font-weight="700"')}
${text(main + 92, Y0 + 304, 16, 'BS EN 60947-3', 'text-anchor="middle" fill="#374151"')}
${box(spd + 2, Y0, 2 * ONE - 4, TALL, 'url(#body)', 'rx="5" stroke="#a9adb2" stroke-width="1.6"')}
${screw(spd + 46, Y0 + 26)}${screw(spd + 138, Y0 + 26)}${screw(spd + 46, Y0 + 349)}${screw(spd + 138, Y0 + 349)}
${text(spd + 92, Y0 + 82, 20, 'SURGE PROTECTION', 'text-anchor="middle" font-weight="700" fill="#111827" textLength="164" lengthAdjust="spacingAndGlyphs"')}
${text(spd + 92, Y0 + 116, 26, 'Type 2  T2', 'text-anchor="middle" font-weight="700" fill="#111827"')}
${text(spd + 92, Y0 + 142, 16, 'Uc 275V~  Up 1.5kV', 'text-anchor="middle" fill="#374151"')}
${[0, 1].map((n) => box(spd + 22 + n * 74, Y0 + 162, 66, 112, '#e5e7eb', 'rx="5" stroke="#9ca3af"') + box(spd + 38 + n * 74, Y0 + 176, 34, 22, '#22c55e', 'rx="3" stroke="#15803d"')).join('')}
${text(spd + 92, Y0 + 304, 16, 'BS EN 61643-11', 'text-anchor="middle" fill="#374151"')}
${WAYS.map((w, i) => rcbo(i, w)).join('')}
${WAYS.map((_, i) => text(at(i).x + ONE / 2, Y0 + TALL + 78, 34, String(i + 1), 'text-anchor="middle" font-weight="700" fill="#1f2937"')).join('')}
${WAYS.map((w, i) => (w.glare ? `<ellipse cx="${at(i).x + 50}" cy="${Y0 + 96}" rx="62" ry="46" fill="url(#glare)"/>` : '')).join('')}
${text(196, 1290, 21, 'CAUTION: This consumer unit has been fitted with surge protection. Switch it off before any insulation test.', 'fill="#92400e"')}
${box(0, 0, W, H, 'url(#light)')}
</svg>`
}
export const BOARD_SIZE = { w: W, h: H }

const none = { afdd: false, live: null, cpc: null, wiring: null, method: null, points: null, ring: null }
/** What is put down for it, in the way that Claude does. */
export function boardSaid(): Record<string, unknown> {
  return {
    readable: true,
    board: {
      name: 'DB1',
      location: null,
      fed_from: null,
      make: 'Oakfield 12-way',
      phases: 1,
      ways: 12,
      main: { kind: 'switch', standard: 'BS EN 60947-3', rating: 100, poles: 2, ma: null, rcd_type: null },
      surge: { fitted: true, type: 'T2' },
      unsure: [],
    },
    circuits: WAYS.map((w, i) => {
      const [d, c] = [at(i), line(i)]
      const seen = [
        { photo: 1, left: d.x, top: d.y, right: d.x + ONE, bottom: d.y + TALL },
        { photo: 1, left: c.x - 8, top: c.y - 25, right: c.x + 356, bottom: c.y + 10 },
      ]
      if (!w.marked) return { no: String(i + 1), use: 'spare', name: null, device: null, standard: null, curve: null, rating: null, ka: null, poles: null, rcd: null, ...none, afdd: null, seen, unsure: [] }
      const rating = Number(w.marked.slice(1))
      return {
        no: String(i + 1),
        use: 'circuit',
        name: w.name,
        device: 'RCBO',
        standard: 'BS EN 61009-1',
        curve: 'B',
        rating,
        ka: 6,
        poles: 1,
        rcd: { where: 'device', type: 'A', ma: 30, rating, standard: 'BS EN 61009-1' },
        ...none,
        live: w.live,
        seen,
        unsure: [
          ...(w.glare ? [{ what: 'rating', why: 'glare across the number' }] : []),
          ...(w.chart !== `${rating} A` ? [{ what: 'rating', why: `the chart says ${w.chart}, the breaker ${rating} A` }] : []),
        ],
      }
    }),
    say: 'The chart has the immersion heater on 20 A, and the breaker fitted for it is 16 A.',
  }
}
