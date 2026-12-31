// The quick demo: one small job, from an empty page to something the customer can look round. It is the one to start
// with, so it goes through a whole job in the order it is done in, with a step for each part and no more.

import { newCertificate } from '../certs/autofill'
import { defaultRoof } from '../geom/roof'
import { rectPoly, v } from '../geom/geom'
import { addGrid } from '../model/auto'
import { fillReadings } from '../model/demo'
import { loadShelf } from '../model/library'
import { addBoard, newProject } from '../model/ops'
import { addPaper } from '../model/papers'
import { tradeOf } from '../model/quote'
import { defaultLayers } from '../model/store'
import type { Project, Settings } from '../model/types'
import { pricesFor } from './firm'
import { OFFICE } from './furniture'
import { DEMO_ID } from './house'
import { door, E, furnish, G, hit, house, N, put, room, S, scene, W, win } from './making'
import { first, makeShow, T, type Ctx, type Step } from './step'

const STEPS: Step[] = [
  {
    title: 'Welcome',
    say: 'One small job from start to finish: a garden office. It takes two minutes. Tap anywhere to stop it and have a go yourself, then carry on.',
    ui: scene(),
  },
  {
    title: 'Draw the room',
    say: 'Drag from one corner to the other. You see the sizes as you go, and can type them in. This one is 5.4 m by 3.4 m.',
    at: T('tool-room'),
    ui: scene('g', { tool: 'room', roomType: 'office' }),
    run: (p, c) => room(p, c, 'g', 'office', 0, 0, 5.4, 3.4, 'office', 'Office'),
    then: hit('room', 'office'),
    fit: true,
  },
  {
    title: 'Doors and windows',
    say: 'Choose one and tap a wall. It goes in square, and you can give it any size you like.',
    at: T('tool-door'),
    ui: scene('g', { tool: 'door' }),
    run: (p, c) => {
      door(p, c, 'g', 'doors', 2.9, 3.4, 0, 1.8, 2.1)
      win(p, c, 'g', 'w1', 0, 1.1, N, 1.2)
      win(p, c, 'g', 'w2', 5.4, 2.4, N, 0.9)
    },
    then: hit('opening', 'doors'),
    fit: true,
  },
  {
    title: 'The board',
    say: 'Tap the wall where the consumer unit goes. Everything you put in after this is wired back to it.',
    at: T('tool-board'),
    ui: scene('g', { tool: 'board' }),
    run: (p, c) => {
      c.id.cu = addBoard(p, G(c, 0, 2.6, 1.6, E), { name: 'Consumer unit', ways: 8, make: 'All-RCBO, with surge protection', mainRating: 63 }).id
    },
    then: hit('board', 'cu'),
    fit: true,
  },
  {
    title: 'Sockets',
    say: 'Choose an item and tap where it goes. The app makes the circuit, runs the cable and numbers it. You can move any of it, or draw the cable yourself.',
    at: '.tray-items',
    ui: scene('g', { tool: 'point', placeKind: 'socket2' }),
    run: (p, c) => {
      c.id.sockets = put(p, c, 's1', 'socket2', G(c, 1.1, 0, 0.45, N), 'Desk socket 1').circuitId!
      put(p, c, 's2', 'socket2', G(c, 2.7, 0, 0.45, N), 'Desk socket 2')
      put(p, c, 's3', 'socket2', G(c, 4.3, 0, 0.45, N), 'Desk socket 3')
      put(p, c, 's4', 'socket2', G(c, 5.4, 1.3, 0.45, W), 'Printer socket')
      put(p, c, 's5', 'socket2', G(c, 4.7, 3.4, 0.45, S), 'Socket by the door')
    },
    then: hit('point', 's2'),
  },
  {
    title: 'Lights, and what works them',
    say: 'Lay out a whole grid at once. Put the switch in and it works the lights in its room. A heater gets a circuit of its own.',
    at: '.tray-items',
    ui: scene('g', { tool: 'point', placeKind: 'downlight' }),
    run: (p, c) => {
      addGrid(p, c.id.house, c.id.g, rectPoly(v(0, 0), v(5.4, 3.4)), 'downlight', 2, 3)
      put(p, c, 'sw', 'switch1', G(c, 1.75, 3.4, 1.2, S), 'Office switch')
      put(p, c, 'heat', 'heater', G(c, 5.4, 0.5, 0.3, W), 'Panel heater')
    },
    then: hit('point', 'sw'),
  },
  {
    title: 'The furniture',
    say: 'Over a thousand things to choose from by picture: choose one, and tap where it goes. Or press Furnish it all, and what is usual in an office is in, each with its number.',
    at: '.things-group .btn',
    ui: scene('g', { panel: 'things' }),
    run: (p, c) => {
      c.id.desk = furnish(p, c, 'g', OFFICE)!
    },
    after: { panel: 'none' },
    then: hit('asset', 'desk'),
    fit: true,
  },
  {
    title: 'See it standing',
    say: 'Put a roof on it, and there it is in 3D. Drag to turn it round, and pinch or scroll to come closer. You can build and change it in here too, with the same tools.',
    ui: scene('g', { mode: '3d', layers: { ...defaultLayers, allLevels: true } }),
    run: (p, c) => {
      house(p, c).roof = defaultRoof('mono')
    },
    shot: { from: [9.5, 4.6, 11], to: [2.7, 1.1, 1.7] },
  },
  {
    title: 'Walk into it',
    say: 'Walk puts you inside, with every cable where it will run. You can see it all before a wall is touched.',
    ui: scene('g', { mode: 'walk' }),
    go: (c) => ({ t: 'room', id: c.id.office }),
  },
  {
    title: 'Checked as you draw',
    say: 'Circuits has every one of them, checked to BS 7671: the cable, the breaker, the volt drop, and how fast it trips.',
    at: T('nav-circuits'),
    ui: scene('g', { tab: 'circuits' }),
  },
  {
    title: 'A price for it',
    say: 'The cable, the accessories and the hours are counted up from the drawing, at your own prices. Send it as a PDF. When they say yes, the invoice is made from it.',
    ui: scene('g', { tab: 'more', moreView: 'prices', pricePage: 'quote' }),
    // their own prices where they have them, and something sensible for the rest
    settings: (s, p) => void (s.trade = { ...tradeOf(s), prices: { ...pricesFor(p), ...tradeOf(s).prices } }),
    run: (p, c) => {
      const q = addPaper(p, 'quote', tradeOf(c.settings), 'Garden office')
      q.intro = 'Wire the new garden office: sockets, lighting and a heater. Test and certify.'
    },
  },
  {
    title: 'Test it',
    say: 'Start testing takes you round the board one reading at a time, and says what each should be. Here they are, filled in.',
    at: T('nav-test'),
    ui: scene('g', { tab: 'test', testView: 'schedule' }),
    run: (p) => fillReadings(p),
  },
  {
    title: 'The certificate',
    say: 'It opens filled in: the client, the supply, every circuit and every reading. Look it over, sign it on the screen, and issue it.',
    at: T('nav-certs'),
    ui: scene('g', { tab: 'certs' }),
    run: (p, c) => {
      const cert = newCertificate('eic', p, c.settings)
      p.certificates.unshift(cert)
      c.id.cert = cert.id
    },
    after: (c) => ({ certId: c.id.cert }),
    then: first(T('cert-parts'), '.cert-nav'),
  },
  {
    title: 'Give it to them',
    say: 'They look round it in 3D on their own phone, with the certificate to hand. They cannot change anything, and they see no prices.',
    ui: scene('g', { tab: 'more', moreView: 'share' }),
    at: first(T('share-account'), T('share-preview')),
  },
  {
    title: 'That is a job',
    say: 'Press Finish, and you can keep this one to try things out on. The other demos go through each part slowly. They are on the menu whenever you want them.',
    ui: scene('g', { mode: '3d', layers: { ...defaultLayers, allLevels: true } }),
    shot: { from: [-6, 4.2, 9.5], to: [2.7, 1.1, 1.7] },
  },
]

function fresh(settings: Settings): { p: Project; c: Ctx } {
  const p = newProject('Guided demo — garden office')
  p.id = DEMO_ID
  p.ref = 'DEMO'
  p.client = { name: 'Pat Lowe', address: '8 Orchard Road, Westbury', postcode: 'BA13 4XX', phone: '01632 960 214', email: 'pat.lowe@example.com' }
  p.siteAddress = p.client.address
  p.sitePostcode = p.client.postcode
  p.occupier = 'Owner-occupier'
  p.notes = 'Built by the demo. It is yours to explore and change.'
  const b = p.buildings[0]
  b.name = 'Garden office'
  return { p, c: { id: { house: b.id, g: b.levels[0].id }, settings } }
}

export const QUICK = makeShow({
  id: 'quick',
  title: 'Quick start',
  blurb: 'One small job from an empty page to the certificate: drawn, wired, priced, tested and shared.',
  sections: [{ id: 'quick', title: 'A job from start to finish', blurb: 'A garden office, all the way through', steps: STEPS }],
  fresh,
  needs: loadShelf,
  keptAs: 'Demo garden office',
})
