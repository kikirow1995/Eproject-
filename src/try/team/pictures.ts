// The photos and the papers of the made-up company, each drawn the first time somebody looks at it. They have to be there, or half of
// what is pressed on a job would open on nothing; and drawn like this they cannot be taken for photos of anybody's home.

import { paper } from '../../certiphase/data/paper'
import { shrink } from '../../certiphase/data/files'
import { clientOf, placeOf } from '../../certiphase/model/jobs'
import type { All } from '../../certiphase/model/types'
import { full } from '../../certiphase/model/when'
import { boardSvg } from '../../tour/aBoard'

const box = (x: number, y: number, w: number, h: number, fill: string, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`
const line = (d: string, colour: string, width: number, more = '') => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
const dot = (x: number, y: number, r: number, fill: string, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`
const text = (x: number, y: number, size: number, words: string, more = '') => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${words}</text>`
const many = (n: number, one: (i: number) => string) => Array.from({ length: n }, (_, i) => one(i)).join('')

/** Two pins, an earth and a switch, twice over. */
const socket = (x: number, y: number) =>
  box(x, y, 292, 172, '#fff', 'rx="12" stroke="#c6c9cc" stroke-width="3"') +
  many(2, (i) => {
    const at = x + 38 + i * 146
    return box(at + 26, y + 58, 14, 34, '#30353a') + box(at + 2, y + 108, 26, 13, '#30353a') + box(at + 40, y + 108, 26, 13, '#30353a') + box(at + 16, y + 14, 34, 28, '#eceeef', 'rx="4" stroke="#c6c9cc" stroke-width="2"') + box(at + 26, y + 18, 14, 6, '#dc4437')
  })
const wall = (fill = '#e4ddd0', floor = '#b99a74') => box(0, 0, 1200, 900, fill) + box(0, 770, 1200, 130, floor) + box(0, 748, 1200, 24, '#f7f4ee')
/** Bare, as it is once the old plaster is off. */
const bare = box(0, 0, 1200, 900, '#c98f73') + many(12, (r) => many(8, (c) => box(c * 170 - (r % 2 ? 85 : 0), r * 78, 160, 68, (r * 5 + c * 3) % 4 ? '#b8694b' : '#a85c40', 'rx="4"')))
const room = (night: boolean) => {
  const lit = night ? '' : many(4, (i) => dot(210 + i * 260, 58, 26, '#fff') + dot(210 + i * 260, 120, 230, 'url(#glow)'))
  return wall(night ? '#4a4d58' : '#efe3cb', night ? '#3a2f28' : '#b58d62') + box(0, 0, 1200, 60, night ? '#565a66' : '#fbf6ea') + box(760, 210, 270, 300, night ? '#1d2536' : '#9ec3df', 'stroke="#fff" stroke-width="16"') + box(120, 520, 500, 170, night ? '#33384a' : '#5c7892', 'rx="28"') + box(150, 440, 440, 130, night ? '#3b4156' : '#6b88a3', 'rx="28"') + (night ? line('M600 60v90', '#22252d', 5) + dot(600, 176, 30, '#c8b98a') : lit)
}

/** A room as it is on a plan, and a wall of it as it is seen square-on, with what is to be done lit up in red: as EProject takes them. */
const LIT = '#ff2d2d'
const plan = (inside: string) =>
  box(0, 0, 1200, 900, '#fff') + box(170, 130, 860, 620, '#f4f5f6') + line('M640 750H1030V130H170V750H470', '#2c3238', 22) + line('M470 750A170 170 0 0 1 640 580V750', '#8b939b', 3) + line('M420 130h260', '#fff', 14) + line('M420 122h260M420 138h260', '#2c3238', 3) +
  box(181, 141, 120, 470, '#e3e6e9', 'stroke="#aab1b8" stroke-width="3"') + box(199, 420, 84, 120, '#fff', 'rx="10" stroke="#8b939b" stroke-width="3"') + text(440, 420, 34, 'Utility room', 'text-anchor="middle" fill="#5b646d"') + inside
const double = (x: number, y: number, lit: boolean) => `<g transform="translate(${x} ${y})" fill="none" stroke="${lit ? LIT : '#39424b'}" stroke-width="6">${lit ? dot(0, -12, 62, 'none', `stroke="${LIT}" stroke-width="7" opacity=".55"`) : ''}<path d="M-34 0a34 34 0 0 1 68 0zM0 -34v-22M-16 -50h32"/></g>`
const lamp = (x: number, y: number, lit: boolean) => `<g transform="translate(${x} ${y})" fill="none" stroke="${lit ? LIT : '#39424b'}" stroke-width="6">${lit ? dot(0, 0, 72, 'none', `stroke="${LIT}" stroke-width="7" opacity=".55"`) : ''}<circle r="34"/><path d="M-24 -24L24 24M24 -24L-24 24"/></g>`

const PICS: Record<string, () => string> = {
  'plan-sockets': () => plan(double(560, 196, true) + double(820, 196, true) + lamp(640, 360, false) + text(560, 290, 30, 'S4', `text-anchor="middle" fill="${LIT}" font-weight="700"`) + text(820, 290, 30, 'S5', `text-anchor="middle" fill="${LIT}" font-weight="700"`)),
  'plan-light': () => plan(double(560, 196, false) + double(820, 196, false) + lamp(640, 360, true) + line('M640 434V610Q640 690 720 690', LIT, 5, 'stroke-dasharray="18 14"') + dot(736, 690, 15, LIT) + text(790, 701, 30, 'Switch', `fill="${LIT}" font-weight="700"`)),
  'wall-sockets': () =>
    box(0, 0, 1200, 900, '#fff') + box(80, 120, 1040, 640, '#f4f1ea', 'stroke="#2c3238" stroke-width="8"') + box(80, 470, 1040, 30, '#cfd4d9', 'stroke="#8b939b" stroke-width="3"') + box(120, 520, 330, 236, '#e3e6e9', 'rx="8" stroke="#aab1b8" stroke-width="3"') + dot(285, 640, 78, '#fff', 'stroke="#8b939b" stroke-width="6"') +
    many(2, (i) => `<g transform="translate(${500 + i * 320} 330) scale(.5)">${socket(0, 0)}</g>` + box(488 + i * 320, 318, 170, 110, 'none', `rx="12" stroke="${LIT}" stroke-width="8"`)) +
    line('M1010 374V756', LIT, 4, 'stroke-dasharray="14 12"') + line('M980 374h60M980 756h60', LIT, 4) + text(960, 590, 30, '1100 mm', `text-anchor="end" fill="${LIT}" font-weight="700"`),
  wall: () => bare + box(440, 380, 320, 210, '#5b6168', 'rx="8"') + box(458, 398, 284, 174, '#3b4046', 'rx="5"') + line('M600 0v398', '#8c9196', 40) + line('M560 470q40 60 90 10M585 430q10 70 60 60M640 430q-20 60 20 90', '#a9793f', 11),
  socket: () => wall() + socket(454, 400),
  'fuse-box': () =>
    wall('#d8cfbd') + box(300, 230, 600, 400, '#5b3b24', 'rx="14"') + box(326, 256, 548, 348, '#754c2e', 'rx="8"') +
    many(6, (i) => box(352 + i * 84, 330, 68, 200, '#efe8d8', 'rx="6" stroke="#b9ad94" stroke-width="3"') + box(368 + i * 84, 352, 36, 78, i % 3 ? '#b04a35' : '#3a6ea5', 'rx="4"') + text(386 + i * 84, 484, 26, String([5, 5, 15, 30, 30, 45][i]), 'text-anchor="middle" fill="#3b2c1c"')) +
    line('M400 230V60M560 230V60M760 230V60', '#8d8d86', 18),
  tester: () =>
    wall('#dfe3e2') + box(360, 150, 480, 600, '#e8b321', 'rx="42"') + box(388, 178, 424, 544, '#2c3036', 'rx="26"') + box(430, 220, 340, 180, '#cfe0c4', 'rx="10"') +
    text(600, 330, 92, '0.42 Ω', 'text-anchor="middle" fill="#1b2a17" font-weight="700"') + text(600, 380, 28, 'Zs  L-PE  230 V', 'text-anchor="middle" fill="#33452d"') + dot(600, 540, 96, '#454b53') + line('M600 540l52 -58', '#f5f5f5', 14) +
    line('M460 750q-60 120 -260 90M740 750q40 130 260 70', '#c93b30', 14) + line('M600 750q0 110 40 140', '#2f7d3c', 14),
  'kitchen-bare': () => bare + box(0, 770, 1200, 130, '#8d8579') + many(4, (i) => box(150 + i * 270, 420, 120, 84, '#3b4046', 'rx="6"') + line(`M${210 + i * 270} 0V420`, '#8c9196', 26) + line(`M${190 + i * 270} 460q30 50 60 6`, '#a9793f', 9)),
  kitchen: () =>
    wall('#f1ece1', '#9d8b76') + box(60, 110, 1080, 210, '#3f5a57', 'rx="6"') + many(4, (i) => box(72 + i * 268, 122, 256, 186, '#4a6a66', 'rx="4"') + dot(304 + i * 268, 290, 7, '#d9c48f')) + box(60, 320, 1080, 180, 'url(#under)') + box(40, 540, 1120, 34, '#d8c7a8') + box(60, 574, 1080, 196, '#3f5a57') +
    many(4, (i) => box(72 + i * 268, 586, 256, 172, '#4a6a66', 'rx="4"')) + `<g transform="translate(250 382) scale(.62)">${socket(0, 0)}</g><g transform="translate(790 382) scale(.62)">${socket(0, 0)}</g>`,
  charger: () => bare + box(470, 250, 260, 400, '#f4f5f6', 'rx="60"') + dot(600, 390, 62, '#1d2329') + dot(600, 390, 46, 'none', 'stroke="#43c26b" stroke-width="10"') + line('M600 650v60q0 130 160 120t140 -170', '#20262c', 26) + box(870, 520, 64, 130, '#20262c', 'rx="16"'),
  'dark-room': () => room(true),
  'lit-room': () => room(false),
  garden: () => box(0, 0, 1200, 900, '#1a2740') + box(0, 330, 1200, 290, '#54402d') + many(17, (i) => box(i * 72, 330, 66, 290, i % 2 ? '#62492f' : '#5a432c')) + box(0, 610, 1200, 290, '#243a26') + many(5, (i) => dot(140 + i * 230, 560, 150, 'url(#glow)') + line(`M${140 + i * 230} 640v90`, '#101510', 12) + box(118 + i * 230, 592, 44, 54, '#11161b', 'rx="8"')),
  alarm: () => box(0, 0, 1200, 900, '#f3efe6') + dot(600, 450, 260, '#d9d6cf') + dot(600, 440, 250, '#fff', 'stroke="#d5d2ca" stroke-width="4"') + many(28, (i) => `<g transform="rotate(${(i * 360) / 28} 600 440)">${line('M600 230v36', '#b9b6ae', 8)}</g>`) + dot(600, 440, 74, '#f0eee9', 'stroke="#cfccc4" stroke-width="4"') + dot(690, 340, 12, '#38b35c'),
  racking: () => box(0, 0, 1200, 900, '#5d6670') + box(80, 60, 1040, 780, '#444c55', 'rx="10"') + many(4, (r) => box(80, 230 + r * 195, 1040, 16, '#c9ced3') + many(5, (c) => box(110 + c * 202, 102 + r * 195, 176, 128, ['#2f6fa8', '#d9912b', '#5a8f4e', '#b6483c'][(r + c) % 4], 'rx="8"') + box(140 + c * 202, 150 + r * 195, 116, 34, '#f7f7f5', 'rx="3"'))),
  invoice: () =>
    box(0, 0, 1200, 900, '#8b7a66') + box(270, 30, 660, 860, '#fff') + text(320, 120, 44, 'INVOICE', 'font-weight="700" fill="#223"') + text(320, 164, 24, 'Made up, for trying the app out', 'fill="#667"') + line('M320 210h560', '#99a', 3) +
    many(6, (i) => box(320, 246 + i * 62, 250 + ((i * 47) % 120), 16, '#c8ccd3') + box(790, 246 + i * 62, 90, 16, '#c8ccd3')) + line('M320 640h560', '#99a', 3) + many(3, (i) => box(640, 672 + i * 46, 100, 16, '#aab') + box(780, 672 + i * 46, 100, 16, '#889')),
  signature: () => box(0, 0, 1200, 900, '#fff') + line('M170 520c60 -210 150 -210 120 -60s-120 130 -20 40 130 -90 130 -20 40 40 90 -50 90 -60 80 20 70 20 130 -110 60 -120 20 60 90 60 170 -20 110 -40 180 -10', '#16225a', 13),
}
const wrapped = (inside: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900" width="1200" height="900" font-family="Arial, Helvetica, sans-serif"><defs><radialGradient id="glow"><stop offset="0" stop-color="#ffe9b0" stop-opacity=".95"/><stop offset="1" stop-color="#ffe9b0" stop-opacity="0"/></radialGradient><linearGradient id="under" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9b0"/><stop offset="1" stop-color="#f1ece1"/></linearGradient></defs>${inside}</svg>`

/** What is said on the papers. None of it is anybody's: it only has to be plain what each would be. */
const SAID: Record<string, string[]> = {
  'Health and safety policy': ['Everybody goes home in one piece. Nothing here is urgent enough to be done live.', 'Look round before you start, write down what could go wrong, and stop if it changes.', 'Report every accident and every near miss the same day, however small.'],
  'Company vehicle policy': ['Look over the van every Monday, and before a long run.', 'Nothing of value is left in it overnight. The racking is locked whenever you are not beside it.'],
  'Safe isolation procedure': ['1. Prove the tester on a known supply.', '2. Isolate the circuit, lock it off and keep the key on you.', '3. Prove it dead: every line to neutral, to earth and to each other.', '4. Prove the tester again.'],
  'Employee handbook': ['Hours are 8:00 to 16:30 with half an hour for lunch.', 'Holidays are asked for in the app, and so are receipts and mileage.'],
  'Employment contract': ['This would be the contract that you both signed when you started.'],
}
const NOT_REAL = 'Made up, for trying the app out. It is nobody’s, and nothing on it counts.'

async function pdf(kind: string, name: string, facts: [string, string][], words: string[]): Promise<Blob> {
  const on = await paper(name)
  // the company's own papers have its logo at the top, and nothing made up is to go about with that on it
  on.y = 18
  on.text(kind, { size: 11, bold: true, gap: 1.5 })
  on.text(name, { size: 21, bold: true, gap: 3 })
  if (facts.length) on.facts(facts)
  on.y += 3
  for (const w of words) on.text(w, { gap: 3 })
  on.y += 4
  on.text(NOT_REAL, { size: 9.5 })
  return on.finish()
}

/** What is kept at one of the made-up places: a photo as a JPEG, or a paper as a PDF. Nothing, if there is no such thing there. */
export async function madeUp(path: string, all: All): Promise<Blob | undefined> {
  const [, what, name] = path.split('/')
  if (!path.startsWith('made-up/')) return undefined
  if (what === 'paper') return pdf(SAID[name] ? 'Document' : 'Payslip', name, [], SAID[name] ?? ['The hours, the pay and what comes off it would be here.'])
  if (what === 'cert') {
    const c = Object.values(all.certs).find((x) => x.number === name)
    const j = c?.job_id ? all.jobs[c.job_id] : undefined
    if (!c || !j) return undefined
    const client = clientOf(j, all.clients)
    const place = placeOf(j, client)
    return pdf(c.kind, c.number, [['For', client?.name ?? ''], ['At', [place.address, place.postcode].filter(Boolean).join('\n')], ['Issued', c.issued_on ? full(c.issued_on) : ''], ['Next test due', c.next_on ? full(c.next_on) : '']], [`The installation is ${c.outcome ?? 'as described'}.`])
  }
  const drawn = what === 'board' ? boardSvg() : PICS[what] && wrapped(PICS[what]())
  if (!drawn) return undefined
  const svg = new Blob([drawn], { type: 'image/svg+xml' })
  // a PDF, and a file that is saved, want a picture of the kind that a camera makes. Where there is no page to draw it on, it stays as it is
  return typeof document === 'undefined' ? svg : (await shrink(svg)).full
}
