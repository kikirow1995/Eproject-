// The company in the demos, with its customers, prices and jobs. None of it is real: the telephone numbers are ones that
// are kept for made-up people, and the email addresses and postcodes are nobody's.

import { freeze } from 'immer'
import { newCertificate } from '../certs/autofill'
import { measuredAll, quickFixes } from '../certs/check'
import { FORM } from '../certs/forms'
import { issueCert } from '../certs/life'
import { allItems, mayBeUnsigned, sigKey, chkKey, type FormDef } from '../certs/schema'
import { newTemplate } from '../certs/templates'
import { buildDemo, buildSiteDemo, fillReadings } from '../model/demo'
import { fileJobs, makeFolder, pinJobs } from '../model/filing'
import { takeOff } from '../model/materials'
import { addNote } from '../model/notes'
import { newProject } from '../model/ops'
import { addPaper, setInvoiceStep, setPaid, setQuoteStep } from '../model/papers'
import { defaultTrade, makeInvoice, newLine, priceUp } from '../model/quote'
import { proposedRows } from '../model/proposed'
import { countFrom } from '../model/quotefor'
import { defaultSettings } from '../model/store'
import type { Certificate, ID, Party, Project, Quote, Settings, Trade } from '../model/types'

/** So many days from today, yyyy-mm-dd. */
export function day(n: number): string {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}
/** The same day so many years before. */
const yearsBefore = (iso: string, n: number): string => `${Number(iso.slice(0, 4)) - n}${iso.slice(4)}`.replace(/02-29$/, '02-28')

const party = (name: string, email: string, phone: string, address: string, postcode: string): Party => ({ name, email, phone, address, postcode })
export const PAT = party('Pat Lowe', 'pat.lowe@example.com', '01632 960 214', '8 Orchard Road\nWestbury', 'BA13 4XX')
export const ALI = party('Ali Khan', 'ali.khan@example.com', '01632 960 220', '5 Station Road\nWestbury', 'BA13 3XX')
export const DEE = party('Dee Walsh', 'dee.walsh@example.com', '01632 960 233', '3 Mill Lane\nWestbury', 'BA13 4YY')
export const CHRIS = party('Chris Hall', 'chris.hall@example.com', '01632 960 241', '22 High Street\nWestbury', 'BA13 3YY')
export const MORGAN = party('Morgan Price', 'morgan.price@example.com', '01632 960 252', '14 Church Street\nWestbury', 'BA13 3XY')

export const ALEX = { name: 'Alex Carter', email: 'alex@carter.example', phone: '01632 960 101' }
export const ROBIN = { name: 'Robin Shaw', email: 'robin@carter.example', phone: '01632 960 102' }

/** Alex’s signature. */
const SIGNED =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAOYAAABMBAMAAACLw9YAAAAAMFBMVEUWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlRvOfnnAAAAEHRSTlMAESIzRFVmd4iZqrvM3e7/dpUBFQAABUFJREFUeNrtmG1sU1UYx3/3tuvabs7iFkIQ1sIkhOikOoxGIq9KiCFQXaKGBBkvJgjyGj4oIa6GxIQAbpqIhgmbb4sayaYmIoO5QmIwMCxEgWGAUgShBml1Dsa22+OHu7X3tt1222z71OdLT57ec/7P+/OcA1nKUpayNABZzg07hJzImGL1jLiebc7TI62n9cbfE0dazaku6+2RxjyA5W4S07Sl9eDyYYPM9WHuSWSaW4QQ0Q3DZ1rkqCPB5Q3RA6+s8ve4hwnzIEhhl563MLoJMDf8MTyQpiAQ0CtkEW+pZlccw4KZXwG06IvC+t96F5V1/W/My1yedQBVFVpWTnffcbbq/je+nLme1wEqdRE6tc7IxkPpoJh1ReguwOVHtLx9ZUaq2ZMZ177JXoCI1je5kww1o2jGpt3nAJjq05rWUCm4JxhbjiorT8e28kvLAcJaPd8sN4I5xw+j7ps4saRARLg12NeSZm0/5wQo+NUZ/7s93whm7e1rc+fcutT6S2sgkmbhU5MhL6hxZ6OBfUWrwyJ6fPOETNzZoBY92z8aRw0+NJi2CiE2uzKLIHNvE7O2x3lPDR6yAWX3dCXTOcHapf5q43764Cd8X7j6anqYmride1L9VTRyPDToAV1roCLj9PTP6o3VjjjvY0M7Ax0ZQpoVbdWVngaQDRVbs/jXcLPU2za3u28VpHDuY2MPA7KhbLNwySjkgXk6zGmh3uL1QNEe5eTuAIYxi35sNxiwH9br9axoAGnaM+Wu1vAH/lRdp1967hs16qR7BxZReuMnva9MwlWyJSB66mezON7+vck7S5JGgouLZgFMaTo+YGWQVm9M4NiUNUIcX+HQJWUyprwzfH52gpM6ZroA6diEYu+AkMsSWTOEaJujLh+Mz0dJh6wTQijq8DK/6e1HAeyRKhdgraZYbXxjmralgHw1UUvGhEPP963HOfrFtIq28vniP4CxoVX+qBdwVu8HGO+iwQ0gBS6GzycOw9KOJC0tQsSbc15sQ15iflb9CZy8CdDgRq5qBN5xfA2whd6bzvh3kRcktHpTzcbkFNuumd7tsWZi9yWK5gFqmoGcTmBpBUjXOQFwlirVKseA3Fn6fYc2pppsuzQGjAlpvaz/auYNgO37gfx2oNYN9iDnAbnd1qnKWQ1YdZhPXPCk6isrNLexaCzklUI95s6/APIjQFkz4L4Mk5YiAJOofx2AZRsAocka6bXvVqZs/X4N1xxby526j3LafIB0ehdQ6wHpJvAztAE5inqfMR0BMMUDYXRLyJ2yf5rcmiE9LmRU3zCmlJ8CzOEIyEt9QAFYrBAB5GgpAI8vAlAsfUouDt2ZfCplwtq0l075Snxc0fpFPlPgBfI9C8F+GzB1QqkLvgRmqEGb86367f3vAUjzA92b+isSD+sUuhYPGm3glnqcXmAJxS5mHgGkO5J0BtgKpqvNANKevvDf9cMLL+64pNT3f3laH9S9ncTTRvO4YD6Dsw6ka+RX4HcDhCjdAJQ6WOtZVAesjRURaVVN0xcrBrqutehy+LCm8sf9v9dNQRDGNZLjs6myVM07C2D75Nmj5PasnPbRZ+nMCDqB9sWXlVf7VksawdbpMF90wCG/KqPthCpSzefAdKF8msZcYtfnxPp4dtmjvRVkwVlADv8eOArkbkt1SmFaQ27xFf1ArykbtcomoGhvlwNggQgN1Z2+Un+Fdnq1M7O48FWzCPXqUDZUjwpSQG+VAq0Io/cLEX1/yJ8uzN0JxUmnjFQyZMppXz3aGUlSh1zZR5aylKUsZSlLWcpSAv0Pyqt8pgenADIAAAAASUVORK5CYII='

/** What Carter Electrical pays for a thing, and how long it takes to fit, by what it is called in the list of materials. */
const COSTS: [RegExp, number, number?][] = [
  [/^board:Consumer unit/, 168, 150],
  [/^board:/, 74, 90],
  [/^device:RCBO.*type B$/, 96, 15],
  [/^device:RCBO/, 21.5, 10],
  [/^device:/, 6.4, 6],
  [/^cable:Armoured.*10 mm/, 4.85],
  [/^cable:Armoured/, 3.1],
  [/^cable:.*10\/4/, 3.9],
  [/^cable:.*6\/2.5/, 2.35],
  [/^cable:.*2.5\/1.5/, 0.92],
  [/^cable:3-core/, 1.05],
  [/^cable:/, 0.58],
  [/^item:socket2/, 4.6, 25],
  [/^item:ev/, 640, 240],
  [/^item:shower/, 185, 120],
  [/^item:thermostat/, 68, 30],
  [/^item:post-lantern/, 64, 50],
  [/^item:doorbell/, 42, 40],
  [/^item:(extractor|floodlight)/, 34, 60],
  [/^item:heat/, 31.5, 30],
  [/^item:outside-light/, 28.5, 40],
  [/^item:smoke/, 27, 30],
  [/^item:shaver/, 26.5, 30],
  [/^item:batten/, 24.5, 35],
  [/^item:spike-light/, 16.5, 25],
  [/^item:socket-usb/, 16.4, 25],
  [/^item:socket-out/, 14.8, 40],
  [/^item:cooker-switch/, 14.6, 30],
  [/^item:dimmer/, 14.2, 20],
  [/^item:deck-light/, 12.8, 25],
  [/^item:pull-cord-45/, 11.8, 30],
  [/^item:(light|wall-light)/, 11.5, 25],
  [/^item:downlight/, 8.9, 20],
  [/^item:(fcu|boiler)/, 7.9, 20],
  [/^item:data/, 6.2, 25],
  [/^item:pull-cord/, 5.6, 20],
  [/^item:switch-int/, 5.4, 20],
  [/^item:cooker-outlet/, 4.9, 20],
  [/^item:switch3/, 4.9, 20],
  [/^item:switch2/, 3.4, 20],
  [/^item:socket-appliance/, 3.2, 20],
  [/^item:switch-2way/, 2.6, 20],
  [/^item:switch1/, 2.3, 15],
  [/^item:/, 9.4, 20],
]
export const pricesFor = (p: Project): Trade['prices'] =>
  Object.fromEntries(
    [...takeOff(p), ...proposedRows(p, (p.wishes ?? []).map((w) => w.id))].flatMap((r) => {
      const c = COSTS.find(([like]) => like.test(r.key))
      return c ? [[r.key, { cost: c[1], ...(c[2] ? { mins: c[2] } : {}) }]] : []
    }),
  )

/** Fill a certificate in as somebody would have, sign it, and issue it on a day. */
function certify(p: Project, s: Settings, formId: 'eic' | 'eicr', on: string, says: Record<string, unknown>, from = p): Certificate {
  const form: FormDef = FORM[formId]
  const c = newCertificate(formId, from, s)
  const d = c.data
  Object.assign(d, measuredAll(d), { polaritySupply: 'Yes', bondWater: true, bondGas: true, clientName: p.client.name, clientAddress: `${p.client.address}\n${p.client.postcode}`, siteAddress: `${p.siteAddress}\n${p.sitePostcode}` }, says)
  for (const sec of form.sections) {
    if (sec.kind === 'checklist') for (const i of allItems(sec, d)) d[chkKey(sec.id, i.no)] ??= '✓'
    if (sec.kind === 'signatures')
      for (const r of sec.roles) if (!mayBeUnsigned(r)) Object.assign(d, { [sigKey(r.id, 'name')]: ALEX.name, [sigKey(r.id, 'position')]: 'Electrician', [sigKey(r.id, 'date')]: on, [sigKey(r.id, 'signature')]: SIGNED })
  }
  Object.assign(d, quickFixes(form, c, from, on).data)
  p.certificates.push(c)
  issueCert(p, c.id, s, form, [], on)
  return c
}

type Line = [text: string, price: number]
interface Paper {
  title?: string
  intro?: string
  /** What is charged for, line by line. Without it, it is worked out from the drawing. */
  lines?: Line[]
  /** It is for what is only shown on the drawing so far. */
  shows?: true
  /** So many days ago. */
  sent: number
  yes?: number
  invoiced?: number
  paid?: number
}
/** A quote, with all that has come of it so far. */
function price(p: Project, t: Trade, o: Paper): Quote {
  const q = addPaper(p, 'quote', t, o.title)
  t.quoteSeq++
  if (o.intro) q.intro = o.intro
  if (o.shows) countFrom(p, q, 'shown')
  if (o.lines) {
    q.plain = true
    q.lines = o.lines.map(([text, each]) => ({ ...newLine(), text, price: each }))
  }
  const now = () => priceUp(p, q, t.prices)
  setQuoteStep(p, q, 'sent', now(), t, day(-o.sent))
  if (o.yes !== undefined) setQuoteStep(p, q, 'accepted', now(), t, day(-o.yes))
  if (o.invoiced !== undefined) {
    makeInvoice(q, t)
    t.invoiceSeq++
    setInvoiceStep(p, q, 'sent', now(), t, day(-o.invoiced))
  }
  if (o.paid !== undefined) setPaid(p, q, q.invoice!.total, now(), t)
  return q
}

function job(id: ID, name: string, who: Party, o: { only?: 'certs' | 'paper'; from?: Project; address?: string; postcode?: string } = {}): Project {
  const p = o.from ?? newProject(name)
  Object.assign(p, { id, name, ref: '', client: { ...who }, siteAddress: o.address ?? who.address, sitePostcode: o.postcode ?? who.postcode, notes: '' })
  if (o.only) p.only = o.only
  return p
}

export interface Firm {
  settings: Settings
  /** The jobs that are on the device, by a name to go by. */
  jobs: Record<'orchard' | 'workshop' | 'mill' | 'cafe' | 'high' | 'church', Project>
}

let had: Firm | undefined
/** Carter Electrical as it is today: made once, the first time that a demo needs it. */
export function madeFirm(): Firm {
  if (had) return had
  const settings = defaultSettings()
  const trade: Trade = { ...defaultTrade(), rate: 48, vat: 20, vatNo: 'GB 000 0000 00', quoteSeq: 31, invoiceSeq: 22, terms: 'Work to be paid for within 14 days of the invoice.', bank: { name: 'Carter Electrical', sort: '00-00-00', account: '00000000' }, payTo: '' }
  Object.assign(settings, {
    company: { name: 'Carter Electrical', address: '2 Market Place\nWestbury', postcode: 'BA13 3ZZ', phone: '01632 960 100', email: 'office@carter.example', website: 'carter.example', scheme: '', registration: 'EX 10442', logo: '' },
    engineers: [
      { id: 'alex', name: ALEX.name, position: 'Electrician', signature: SIGNED },
      { id: 'robin', name: ROBIN.name, position: 'Electrician', signature: '' },
    ],
    instruments: { ...settings.instruments, mft: 'MT 40211' },
    trade,
    welcomed: true,
  } satisfies Partial<Settings>)

  // a whole house, drawn, wired, tested and paid for, with a quote for something more that is waiting for an answer
  const orchard = job('made-orchard', '8 Orchard Road', PAT, { from: buildDemo() })
  orchard.observations = []
  fillReadings(orchard, undefined, day(-14))
  // the drawing is settled: the way each cable runs is then worked out once, and not for every price and certificate
  for (const part of [orchard.buildings, orchard.circuits, orchard.boards, orchard.points, orchard.cables]) freeze(part, true)
  orchard.wishes = [{ id: 'made-charger', kind: 'ev', buildingId: orchard.buildings[0].id, levelId: orchard.buildings[0].levels[0].id, x: 8.6, y: 0, h: 1.2, angle: -Math.PI / 2 }]
  trade.prices = pricesFor(orchard)
  addNote(orchard, { kind: 'note', on: { t: 'board', id: orchard.boards[0].id }, text: 'The main switch is on the left. The garage has a board of its own, by its side door.', client: true })
  price(orchard, trade, { intro: 'Rewire the house and the garage. Test and certify.', sent: 74, yes: 70, invoiced: 13, paid: 6 })
  price(orchard, trade, { title: 'Car charger on the drive', intro: 'Fit a car charger to the front wall, with a circuit of its own.', shows: true, sent: 3 })
  certify(orchard, settings, 'eic', day(-14), { workType: 'New installation', extent: 'Rewire of the house and the garage', nextInspection: '10 years' })

  // a report from years ago, which is nearly due again
  const next = day(18)
  const workshop = job('made-workshop', 'Workshop, Low Farm', PAT, { only: 'certs', address: 'Workshop, Low Farm\nWestbury', postcode: 'BA13 4ZZ' })
  const before = yearsBefore(next, 5)
  certify(
    workshop,
    settings,
    'eicr',
    before,
    { reason: 'The last report was due', inspDateFrom: before, inspDateTo: before, extent: 'The whole of the workshop and its lean-to', agreedLimitations: 'None', generalCondition: 'Good. The board and the wiring are about ten years old and have been looked after.', overall: 'SATISFACTORY', nextInspectionDate: next, premisesDescription: 'Workshop' },
    orchard,
  )

  const mill = job('made-mill', '3 Mill Lane', DEE, { only: 'paper' })
  price(mill, trade, { title: 'Kitchen rewire', intro: 'Rewire the kitchen, with a new consumer unit.', lines: [['New ring for the worktops, a cooker circuit and lights', 780], ['Ten-way consumer unit with surge protection', 420], ['Test and certificate', 120]], sent: 48, yes: 45, invoiced: 23 })

  const cafe = job('made-cafe', 'The Corner Café', ALI, { only: 'certs', address: 'The Corner Café, 1 Market Place\nWestbury', postcode: 'BA13 3ZY' })
  Object.assign(cafe, { booked: { day: day(0) }, status: 'booked' } satisfies Partial<Project>)

  const high = job('made-high', '22 High Street', CHRIS, { only: 'paper' })
  price(high, trade, { title: 'Power to the garden office', intro: 'Run power to the garden office, with sockets, lights and a heater inside.', lines: [['Armoured cable from the house, in a trench', 640], ['Sockets, lights and a heater inside', 520], ['Test and certificate', 110]], sent: 5, yes: 1 })

  const church = job('made-church', '14 Church Street', MORGAN, { only: 'paper' })
  price(church, trade, { title: 'Lights in the loft room', intro: 'Six downlights and a switch, and a smoke alarm linked to the ones below.', lines: [['Six downlights and a switch', 310], ['Smoke alarm linked to the ones below', 85]], sent: 9 })

  const landlords = makeFolder(settings, 'Landlords')
  fileJobs(settings, [workshop.id, cafe.id], landlords)
  pinJobs(settings, [orchard.id], true)
  settings.certSeq = 48
  settings.templates = [{ ...newTemplate('eicr', 'Shops and cafés'), id: 'made-template', data: { premisesDescription: 'Shop', agreedLimitations: 'Nothing above the ceilings was opened up. The fridges and freezers were left on.', reason: 'For the landlord' } }]
  had = { settings, jobs: { orchard, workshop, mill, cafe, high, church } }
  return had
}

/** A job of another company’s: the same house, with other people in it. */
export function madeHouse(id: ID, name: string, who: Party): Project {
  const p = structuredClone(madeFirm().jobs.orchard)
  Object.assign(p, { id, name, client: { ...who }, siteAddress: who.address, sitePostcode: who.postcode, certificates: [] })
  // how the first company got on with it is not how anybody else has
  for (const k of ['quote', 'quotes', 'wishes', 'status', 'booked', 'share', 'asked'] as const) delete p[k]
  return p
}
export const madeSite = (id: ID, who: Party): Project => job(id, 'Mill Lane Business Park', who, { from: buildSiteDemo() })
