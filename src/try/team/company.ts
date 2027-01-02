// A made-up company for the creator to be in while trying the app out: five people, who they work for, and two months of jobs behind
// them with some ahead, worked out from today. Nobody in it is real: the telephone numbers are ones that are kept for made-up people,
// and the addresses, the postcodes and the email addresses are nobody's.
//
// Whatever there is to try as one of them is there from the start, whatever the day or the hour it is opened on: somebody is always at
// work, and there is always something waiting to be sent in, signed for, answered or sent out.

import { asFiled, whole } from '../../certiphase/data/rules'
import { amount, periodOf, resultFor } from '../../certiphase/model/bonus'
import { standingOf } from '../../certiphase/model/charge'
import { markOf } from '../../certiphase/model/checks'
import { CHOICES, choicesOf } from '../../certiphase/model/choices'
import { type Feedback, placed } from '../../certiphase/model/feedback'
import { daysOff } from '../../certiphase/model/holidays'
import { nextNumber } from '../../certiphase/model/jobs'
import { measure } from '../../certiphase/model/measure'
import { holdsTo, quoteNumber } from '../../certiphase/model/quote'
import { turnId } from '../../certiphase/model/todos'
import { type Client, type Day, type FileKind, type HandedItem, type ID, type Leave, nothing, type Quote, type Row, type Status, type Table, type Tables, type Todo, type Visit } from '../../certiphase/model/types'
import { addDays, addMonths, at, brief, dayOf, daysBetween, firstOf, lastOf, monday, month, timeOf, weekday } from '../../certiphase/model/when'
import type { World } from './backend'
import { ALEX, JESS, no, PRIYA, SAM, TOM } from './now'

/** Two who are only on the other side of the app: a customer, and an electrician with a company of her own. */
const [MORGAN, NINA] = [no(6), no(7)]

/** The same "chance" every time, so that it is the same company each time it is started again. */
function dice(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const CLIENTS: Partial<Client>[] = [
  { name: 'Mrs A. Patel', phone: '01632 960 301', email: 'patel@elmroad.example', address: '4 Elm Road\nWestbury', postcode: 'BA13 4XX' },
  { name: 'Hartley Lettings', kind: 'agent', contact: 'Dawn Hartley', phone: '01632 960 302', email: 'repairs@hartley.example', address: '18 Station Road\nWestbury', postcode: 'BA13 3XX', notes: 'Reports are wanted within two days. Keys are held at the office.' },
  { name: 'Brook & Sons Builders', kind: 'builder', contact: 'Martin Brook', phone: '01632 960 303', email: 'site@brook.example', address: 'Unit 6, Canal Works\nWestbury', postcode: 'BA13 4YY' },
  { name: 'The Old Swan', kind: 'business', contact: 'Rhian Lloyd', phone: '01632 960 304', email: 'bar@oldswan.example', address: '2 High Street\nWestbury', postcode: 'BA13 3YY', notes: 'Closed to customers until 11:00. Early starts are best.' },
  { name: 'Riverside Dental', kind: 'business', contact: 'Practice manager', phone: '01632 960 305', email: 'desk@riverside.example', address: '40 Mill Lane\nWestbury', postcode: 'BA13 4XY' },
  { name: 'Dr O. Nwosu', phone: '01632 960 306', email: 'nwosu@parkavenue.example', address: '27 Park Avenue\nWestbury', postcode: 'BA13 4YX' },
  { name: 'L. Fraser', kind: 'landlord', phone: '01632 960 307', email: 'fraser@beechgrove.example', address: '9 Beech Grove\nWestbury', postcode: 'BA13 3XY', notes: 'Six flats. Call the landlord before the tenants.' },
  { name: 'Meadow View Primary', kind: 'business', contact: 'Site manager', phone: '01632 960 308', email: 'office@meadowview.example', address: 'Meadow Lane\nWestbury', postcode: 'BA13 3YX', notes: 'Sign in at reception. No noisy work before 15:30.' },
  { name: 'Mr and Mrs Jones', phone: '01632 960 309', address: '61 Cross Lane\nWestbury', postcode: 'BA13 4XX' },
  { name: 'Oakwood Court', kind: 'agent', contact: 'Imran Aziz', phone: '01632 960 310', email: 'court@oakwood.example', address: 'Oakwood Lane\nWestbury', postcode: 'BA13 4YY' },
  { name: 'Miss K. Winters', phone: '01632 960 311', address: '15 Mill Street\nWestbury', postcode: 'BA13 3XX' },
  { name: 'Calder Coffee', kind: 'business', contact: 'Bea Calder', phone: '01632 960 312', email: 'hello@calder.example', address: '3 Market Place\nWestbury', postcode: 'BA13 3YY' },
  { name: 'Mr D. Kowalski', phone: '01632 960 313', address: '88 Spen Lane\nWestbury', postcode: 'BA13 4XY' },
  { name: 'Northgate Joinery', kind: 'business', contact: 'Paul Reeve', phone: '01632 960 314', address: 'Unit 2, Northgate Mill\nWestbury', postcode: 'BA13 4YX' },
]

const EIC = 'Electrical Installation Certificate (EIC)'
const EICR = 'Condition Report (EICR)'
const MINOR = 'Minor Works Certificate (MEIWC)'
const EMERGENCY = 'Emergency lighting certificate'
interface Sort {
  title: string
  kind: string
  days: number
  /** Between these, in pounds. */
  price: [number, number]
  cert?: string
  /** What it looked like before, and after. */
  pics: [string, string]
  about?: string
  parts: [name: string, code: string, qty: number, unit: string, pence: number][]
}
const SORTS: Sort[] = [
  { title: 'Consumer unit replacement', kind: 'Consumer unit', days: 1, price: [520, 720], cert: EIC, pics: ['fuse-box', 'board'], about: 'Take out the old fuse board with rewireable fuses. Fit a metal consumer unit with surge protection and an RCBO on every circuit. Check the main bonding to gas and water.', parts: [['12-way metal board with surge protection', 'MB12-SPD', 1, 'each', 11850], ['RCBO 32 A type A', 'RCBO-32A', 4, 'each', 1890], ['RCBO 6 A type A', 'RCBO-6A', 3, 'each', 1890]] },
  { title: 'EICR, three-bedroom house', kind: 'Inspection and test', days: 0.5, price: [180, 240], cert: EICR, pics: ['tester', 'board'], parts: [['Test label pack', 'LBL-20', 1, 'pack', 650]] },
  { title: 'EICR, flat', kind: 'Inspection and test', days: 0.5, price: [140, 180], cert: EICR, pics: ['tester', 'board'], parts: [] },
  { title: 'Kitchen first and second fix', kind: 'Kitchen or bathroom', days: 2, price: [980, 1450], cert: EIC, pics: ['kitchen-bare', 'kitchen'], about: 'Eight sockets, cooker circuit, lights under the cupboards and an extractor. The units are fitted between first and second fix.', parts: [['2.5 mm² twin and earth', 'TE25-100', 1, 'drum', 8900], ['Double socket, brushed steel', 'SKT-2BS', 8, 'each', 940], ['LED strip and driver', 'LEDS-3M', 1, 'kit', 4200]] },
  { title: 'EV charger installation, 7 kW', kind: 'EV charger', days: 1, price: [760, 990], cert: EIC, pics: ['wall', 'charger'], about: 'On the side wall by the drive. Work out the load first, and tell the network operator.', parts: [['7 kW charge point, tethered', 'EVC-7T', 1, 'each', 46900], ['6 mm² SWA cable', 'SWA6-3C', 14, 'm', 390], ['Type B RCD', 'RCD-40B', 1, 'each', 8700]] },
  { title: 'Lounge downlights', kind: 'Lighting', days: 0.5, price: [260, 420], cert: MINOR, pics: ['dark-room', 'lit-room'], parts: [['Fire-rated downlight, warm white', 'DL-FR27', 8, 'each', 1150]] },
  { title: 'Fault: lighting circuit tripping', kind: 'Fault finding', days: 0.5, price: [90, 190], pics: ['tester', 'lit-room'], about: 'It trips after about ten minutes, more often in wet weather.', parts: [['Junction box, IP66', 'JB-66', 1, 'each', 480]] },
  { title: 'Garden lighting and outside sockets', kind: 'Outdoor', days: 1, price: [420, 640], cert: MINOR, pics: ['wall', 'garden'], parts: [['Outdoor double socket, IP66', 'SKT-66', 2, 'each', 1980], ['Spike light', 'SPK-5W', 6, 'each', 1450]] },
  { title: 'Mains-linked smoke and heat alarms', kind: 'Fire and smoke alarms', days: 0.5, price: [220, 340], cert: MINOR, pics: ['wall', 'alarm'], parts: [['Smoke alarm, mains with battery', 'SM-MB', 3, 'each', 2850], ['Heat alarm, mains with battery', 'HT-MB', 1, 'each', 3100]] },
  { title: 'Part rewire, first floor', kind: 'Rewire', days: 2, price: [1650, 2300], cert: EIC, pics: ['kitchen-bare', 'lit-room'], about: 'Two bedrooms and the landing. The carpets are staying, so cover them.', parts: [['2.5 mm² twin and earth', 'TE25-100', 2, 'drum', 8900], ['1.5 mm² twin and earth', 'TE15-100', 1, 'drum', 5600], ['Double socket, white', 'SKT-2W', 10, 'each', 310]] },
  { title: 'Extra office sockets', kind: 'Sockets and power', days: 0.5, price: [190, 320], cert: MINOR, pics: ['wall', 'socket'], parts: [['Double socket with USB-C', 'SKT-2U', 4, 'each', 1460]] },
  { title: 'Emergency lighting test', kind: 'Commercial', days: 0.5, price: [160, 240], cert: EMERGENCY, pics: ['dark-room', 'lit-room'], parts: [['Emergency battery pack', 'EMB-3', 2, 'each', 1790]] },
]
const SUPPLIERS = ['Northside Electrical', 'Volt & Co Wholesale', 'Trade Counter Direct']
const DONE = ['Installation tested and commissioned. Handed over to the customer.', 'Work completed and site cleared. Test results recorded.', 'Finished ahead of time. All circuits labelled.', 'Work completed. The customer has asked about garden lighting for spring.', 'Tested and signed off.']
const PRAISE = ['Arrived on time, worked tidily and explained everything clearly.', 'Excellent service from start to finish. Would use again.', 'Quick to answer, fair price and very good work.', 'Very professional, and left everything clean and tidy.', 'Found the fault quickly after two other companies could not.', 'Polite and careful, and the new lighting looks excellent.']

/** All of it, as it stands at the moment that it is opened. */
export function company(now = new Date()): World {
  const all = nothing()
  const roll = dice(27)
  const pick = <T,>(xs: T[]): T => xs[Math.floor(roll() * xs.length)]
  let n = 15
  const next = () => no(++n)
  /** Whatever is not said is as the account would start it off. */
  const put = <T extends Table>(t: T, row: Partial<Tables[T]>, when: string): ID => {
    const id = row.id ?? next()
    ;(all[t] as Record<ID, Row>)[id] = whole(t, { created_at: when, updated_at: when, ...row, id } as never)
    return id
  }
  const day0 = dayOf(now)
  const nowISO = now.toISOString()
  const back = (days: number, time = '09:00') => at(addDays(day0, -days), time)
  const before = (mins: number) => new Date(now.getTime() - mins * 60000).toISOString()
  /** Never later than this moment. */
  const past = (m: string) => (m > nowISO ? nowISO : m)
  const last7 = addDays(monday(day0), -7)

  const settings = put('settings', {
    job_next: 212, job_restart: false,
    data: { company: { name: 'Carter Electrical', phone: '01632 960 100', email: 'office@carter.example', address: 'Unit 3, Station Yard\nWestbury', web: '' }, suppliers: SUPPLIERS, tasks: [], review: 'https://reviews.example/carter-electrical', pay: { name: 'Carter Electrical', bank: 'Example Bank', sort: '00-00-00', account: '12345678', vat_no: 'GB 123 4567 89' } },
  }, back(400))
  const choices = choicesOf(all.settings[settings])
  const number = (when: string) => {
    const s = all.settings[settings]
    const got = nextNumber(s, Number(when.slice(0, 4)))
    s.job_next++
    return got
  }

  // ── who there is ──
  const people: [ID, name: string, title: string, colour: number, hour: number, cost: number, here: number, more: Partial<Tables['people']>][] = [
    [ALEX, 'Alex Morgan', 'Owner', 3, 0, 2600, 1500, {}],
    [SAM, 'Sam Carter', 'Electrician', 0, 2250, 2900, 1400, { kin_name: 'Chris Carter', kin_phone: '01632 960 321', kin_is: 'Partner', sizes: { Top: 'L', Trousers: '34 R', Boots: '9', Gloves: 'L' } }],
    [PRIYA, 'Priya Shah', 'Inspector and tester', 2, 2600, 3300, 1100, { kin_name: 'Neha Shah', kin_phone: '01632 960 322', kin_is: 'Sister' }],
    [TOM, 'Tom Okafor', 'Electrician', 1, 2150, 2750, 640, {}],
    [JESS, 'Jess Byrne', 'Apprentice, third year', 4, 1180, 1500, 820, { kin_name: 'Maura Byrne', kin_phone: '01632 960 323', kin_is: 'Mum' }],
  ]
  for (const [i, [id, name, title, colour, hour, cost, here, more]] of people.entries()) {
    put('staff', { id, name, title, phone: `01632 960 11${i}`, colour, boss: id === ALEX, above: id === JESS ? SAM : null }, back(here))
    put('people', { id, email: `${name.split(' ')[0].toLowerCase()}@carter.example`, started_on: addDays(day0, -here), days: [1, 2, 3, 4, 5], day_start: '08:00:00', day_end: '16:30:00', break_mins: 30, leave_days: 28, ...more }, back(here))
    put('pay', { id, hour_pence: hour, cost_pence: cost, shown: id !== JESS }, back(here))
    // what they are paid now is from their last rise, and what they had before it from when they began. Jess went up a year of her apprenticeship in the middle of a month
    const rose = id === JESS ? addDays(addMonths(firstOf(day0), -1), 14) : id === SAM ? addMonths(firstOf(day0), -5) : ''
    if (rose) put('rates', { staff_id: id, from_on: addDays(day0, -here), hour_pence: hour - 120, cost_pence: cost - 150 }, back(here))
    put('rates', { staff_id: id, from_on: rose || addDays(day0, -here), hour_pence: hour, cost_pence: cost }, back(rose ? daysBetween(rose, day0) : here))
  }
  const named = (id: ID) => all.staff[id].name.split(' ')[0]
  const clients = CLIENTS.map((c, i) => put('clients', c, back(380 - i * 20)))
  put('client_notes', { id: clients[1], notes: 'Pays at the end of the month, whatever the invoice says. The rates we agreed are up for renewal in spring.' }, back(300))
  put('client_notes', { id: clients[12], notes: 'Two invoices were late last year. Ask for a deposit before anything over £500.' }, back(120))

  // ── two months of work, one gang at a time ──
  const off = daysOff(addDays(day0, -120), addDays(day0, 60), choices)
  const days: Day[] = []
  for (let d = addDays(monday(day0), -56); d <= addDays(day0, 18); d = addDays(d, 1)) if ((weekday(d) < 6 && !off.has(d)) || d === day0) days.push(d)
  // somebody is off now and then, and the work goes round them
  const [been, ahead] = [days.filter((d) => d < day0), days.filter((d) => d > day0)]
  const away: { who: ID; kind: Leave['kind']; from: Day; to: Day; note: string }[] = [
    { who: SAM, kind: 'sick', from: been.at(-9)!, to: been.at(-9)!, note: 'Back pain' },
    { who: PRIYA, kind: 'appointment', from: ahead[3], to: ahead[3], note: 'Hospital appointment' },
    { who: JESS, kind: 'holiday', from: ahead[1], to: ahead[2], note: '' },
  ]
  const gone = (who: ID, d: Day) => away.some((a) => a.who === who && a.from <= d && a.to >= d)
  const made: { sort: Sort; crew: ID[]; slots: { day: Day; start: string; end: string }[]; client: ID; pence: number }[] = []
  for (const crew of [[SAM], [PRIYA], [TOM, JESS]]) {
    const inspector = crew[0] === PRIYA
    const theirs = SORTS.filter((s) => (inspector ? s.days < 2 : s.kind !== 'Inspection and test' || roll() > 0.6))
    let half = 0
    let last = -1
    while (half < days.length * 2) {
      let i = Math.floor(roll() * theirs.length)
      if (inspector && roll() < 0.45) i = theirs.findIndex((s) => s.kind === 'Inspection and test')
      if (i === last) i = (i + 1) % theirs.length
      last = i
      const sort = theirs[i]
      if (sort.days >= 1 && half % 2) {
        half++
        continue
      }
      const first = half >> 1
      const slots = sort.days === 0.5 ? [half % 2 ? { day: days[first], start: '13:00', end: '16:30' } : { day: days[first], start: '08:00', end: '12:15' }] : days.slice(first, first + sort.days).map((day) => ({ day, start: '08:00', end: '16:30' }))
      half += sort.days * 2
      const here = crew.filter((who) => !slots.some((x) => gone(who, x.day)))
      // the further ahead, the emptier the diary
      if (!here.length || (slots[0].day > day0 && roll() < (slots[0].day > addDays(day0, 7) ? 0.6 : 0.22))) continue
      const [from, to] = sort.price
      made.push({ sort, crew: here, slots, client: pick(clients), pence: Math.round((from + roll() * (to - from)) / 5) * 500 })
    }
  }
  made.sort((a, b) => (a.slots[0].day + a.slots[0].start < b.slots[0].day + b.slots[0].start ? -1 : 1))

  const log = (job_id: ID, by_id: ID, what: Tables['log']['what'], detail: string, when: string) => put('log', { job_id, by_id, what, detail }, when)
  const photo = (kind: FileKind, pic: string, job_id: ID, by_id: ID, when: string) => put('files', { job_id, kind, path: `made-up/${pic}`, thumb: `made-up/${pic}`, name: `${pic}.jpg`, type: 'image/jpeg', size: 240000, by_id }, when)
  // one from the last few days was not finished, so that there is somewhere to go back to
  const stuck = made.findLastIndex((m) => m.slots.length === 1 && m.crew.includes(TOM) && at(m.slots[0].day, m.slots[0].end) <= nowISO && m.sort.kind !== 'Fault finding')
  let certNo = 641
  let billNo = 20418
  for (const [i, { sort, crew, slots, client, pence }] of made.entries()) {
    const start = at(slots[0].day, slots[0].start)
    const end = at(slots.at(-1)!.day, slots.at(-1)!.end)
    const asked = past(at(addDays(slots[0].day, -4 - Math.floor(roll() * 9)), '10:15'))
    const over = end <= nowISO
    const running = !over && start < nowISO
    const again = (over && roll() < 0.07) || i === stuck
    const shut = over && dayOf(end) < last7 && i !== stuck
    const status: Status = i === stuck ? 'unfinished' : shut ? 'closed' : over ? 'finished' : running ? 'going' : 'booked'
    const done = shut || status === 'finished'
    const lead = crew[0]
    const c = all.clients[client]
    const id = put('jobs', {
      number: number(asked), title: sort.title, kind: sort.kind, status, urgent: sort.kind === 'Fault finding' && !over, client_id: client, access: c.kind === 'agent' ? 'Collect the keys from the letting office.' : roll() < 0.3 ? 'There is room to park on the drive.' : '', about: sort.about ?? '',
      due_on: addDays(dayOf(end), roll() < 0.12 ? -1 : Math.floor(roll() * 4)), hours: sort.days * 8, staff: crew, returns: again ? 1 : 0, finished_at: done ? end : null, finished_by: done ? lead : null, closed_at: shut ? past(at(addDays(dayOf(end), 2), '17:30')) : null, by_id: ALEX,
    }, asked)
    all.jobs[id].updated_at = past(over ? end : start)
    // they have a fortnight to pay in, and most do. The odd one has to be asked
    const slow = i % 9 === 4
    const [due_on, came] = [addDays(dayOf(end), 16), addDays(dayOf(end), slow ? 31 : 12)]
    put('money', { id, quote_pence: pence, ...(shut ? { invoice_number: `INV-${1300 + i}`, invoice_pence: pence, invoiced_on: addDays(dayOf(end), 2), due_on, paid_on: came < day0 ? came : null, reminded_on: slow && addDays(due_on, 7) < day0 ? addDays(due_on, 7) : null } : {}) }, asked)
    log(id, ALEX, 'made', '', asked)
    for (const [k, s] of slots.entries()) {
      const [a, z] = [at(s.day, s.start), at(s.day, s.end)]
      put('visits', { job_id: id, kind: 'job', starts: a, ends: z, staff: crew, by_id: ALEX }, asked)
      log(id, ALEX, 'booked', `${brief(s.day)}, ${s.start} · ${crew.map(named).join(', ')}`, asked)
      if (a > nowISO) continue
      const last = k === slots.length - 1 && z <= nowISO
      for (const who of crew) {
        const starts = past(new Date(Date.parse(a) + (Math.floor(roll() * 14) - 4) * 60000).toISOString())
        const ends = z <= nowISO ? new Date(Date.parse(z) + (Math.floor(roll() * 30) - 14) * 60000).toISOString() : null
        // what everybody else did last week has been sent in, and is waiting for the creator. Sam's is still to be
        const state = s.day < last7 ? 'agreed' : s.day < monday(day0) && who !== SAM ? 'sent' : 'open'
        const note = last && who === lead ? (status === 'unfinished' ? 'One circuit is still to be tested. It needs about an hour.' : pick(DONE)) : ''
        const outcome = last ? (status === 'unfinished' ? 'unfinished' : 'finished') : null
        put('times', { staff_id: who, job_id: id, kind: 'job', starts, ends, break_mins: s.end > '14:00' && s.start < '11:00' ? 30 : 0, outcome, note, state, ...(state === 'agreed' ? { agreed_by: ALEX, agreed_at: past(at(addDays(monday(s.day), 7), '08:20')) } : {}) }, starts)
        if (note) put('notes', { job_id: id, text: note, outcome, by_id: who }, ends!)
      }
    }
    if (start < nowISO) photo('before', sort.pics[0], id, lead, past(at(slots[0].day, '08:20')))
    if (over) {
      log(id, lead, 'status', status === 'unfinished' ? 'unfinished' : 'finished', end)
      if (done && roll() < 0.88) photo('after', sort.pics[1], id, lead, end)
      if (done && sort.cert) {
        const report = sort.cert === EICR
        const no = `${/\((\w+)\)/.exec(sort.cert)?.[1] ?? 'CERT'}-${String(certNo++).padStart(4, '0')}`
        const file_id = put('files', { job_id: id, kind: 'certificate', path: `made-up/cert/${no}`, name: `${no}.pdf`, type: 'application/pdf', size: 88000, by_id: lead }, end)
        // a minor works is never due again, and emergency lighting is tested every year
        const months = sort.cert === MINOR ? 0 : sort.cert === EMERGENCY ? 12 : c.kind === 'home' && !report ? 120 : 60
        put('certs', { job_id: id, kind: sort.cert, number: no, outcome: report && roll() < 0.3 ? 'unsatisfactory' : 'satisfactory', issued_on: dayOf(end), next_on: months ? addMonths(dayOf(end), months) : null, file_id, by_id: lead }, end)
      }
    }
    if (slots[0].day < addDays(day0, 3) && sort.parts.length && roll() < 0.75) {
      const net = sort.parts.reduce((t, p) => t + p[2] * p[4], 0)
      const when = past(at(addDays(slots[0].day, -1), '16:10'))
      const file_id = put('files', { job_id: id, kind: 'invoice', path: 'made-up/invoice', thumb: 'made-up/invoice', name: 'Invoice.jpg', type: 'image/jpeg', size: 180000, by_id: lead }, when)
      const card = billNo % 5 === 0
      const checked = roll() < 0.5
      const bill_id = put('bills', { supplier: pick(SUPPLIERS), number: String(billNo++), dated: dayOf(when), net_pence: net, vat_pence: Math.round(net / 5), state: shut || (checked && card) ? 'paid' : checked ? 'checked' : 'new', card, job_id: id, file_id, by_id: lead }, when)
      for (const [name, code, qty, unit, each] of sort.parts) put('materials', { job_id: id, bill_id, name, code, qty, unit, pence: each, state: over ? 'used' : 'got', by_id: lead }, when)
    }
    if (!over && slots[0].day <= addDays(day0, 6)) for (const [sort_, text] of ['Isolate and prove dead', 'Take photos before the work starts', sort.title, 'Test and write down the results'].entries()) put('tasks', { job_id: id, text, sort: sort_, ...(running && sort_ < 2 ? { done_at: past(at(day0, '08:30')), done_by: lead } : {}), by_id: ALEX }, asked)
  }
  const bills = Object.values(all.bills)
  if (!bills.some((b) => b.state === 'new')) bills.at(-1)!.state = 'new'

  // Sam is at work whenever this is opened: in the evening, or before the day has begun, it is a call-out
  const on = Object.values(all.times).find((t) => t.staff_id === SAM && !t.ends)
  if (on) on.starts = [on.starts, before(20)].sort()[0]
  else {
    const [rang, there] = [before(95), before(47)]
    const id = put('jobs', { number: number(rang), title: 'Emergency call-out: no power at all', kind: 'Fault finding', status: 'going', urgent: true, client_id: clients[3], access: 'Use the side door.', about: 'Everything has gone off, and the main switch will not go back on.', due_on: day0, hours: 2, staff: [SAM], by_id: ALEX }, rang)
    put('money', { id, quote_pence: 14500 }, rang)
    put('visits', { job_id: id, kind: 'job', starts: there, ends: before(-73), staff: [SAM], by_id: ALEX }, rang)
    log(id, ALEX, 'made', '', rang)
    put('times', { staff_id: SAM, job_id: id, kind: 'job', starts: there }, there)
    for (const [sort, text] of ['Isolate and prove dead', 'Find the fault and put it right', 'Test and write down the results'].entries()) put('tasks', { job_id: id, text, sort, ...(sort ? {} : { done_at: there, done_by: SAM }), by_id: ALEX }, rang)
  }

  // what the office has bought for the job that Sam is on: he sees what it is and how many, and not what it cost
  const his = Object.values(all.times).find((t) => t.staff_id === SAM && !t.ends)!.job_id!
  const came = past(back(1, '15:20'))
  const theirs = put('bills', { supplier: SUPPLIERS[0], number: '20397', dated: dayOf(came), net_pence: 6450, vat_pence: 1290, state: 'checked', job_id: his, by_id: ALEX, file_id: put('files', { job_id: his, kind: 'invoice', path: 'made-up/invoice', thumb: 'made-up/invoice', name: 'Invoice.jpg', type: 'image/jpeg', size: 180000, by_id: ALEX }, came) }, came)
  put('materials', { job_id: his, bill_id: theirs, name: 'Surge protection device, type 2', code: 'SPD-T2', qty: 1, unit: 'each', pence: 6450, state: 'got', by_id: ALEX }, came)

  // One that was made on a build in EProject, for Sam to go through scene by scene. The first of it has been done
  const drew = past(back(2, '15:05'))
  const scenes: [name: string, words: string, pic: string, view: string, photos: string[]][] = [
    ['Sockets S4 and S5', 'Two double sockets over the worktop, on the ring for the kitchen. Chase the cables up from the floor void.', 'plan-sockets', 'plan', ['kitchen-bare']],
    ['Sockets S4 and S5', 'The middle of each is 1100 mm from the floor. Leave 300 mm from the sink.', 'wall-sockets', 'wall', []],
    ['Ceiling light', 'Move the light to the middle of the room and put a switch by the door. Make good the old hole.', 'plan-light', 'plan', []],
  ]
  const shown = put('jobs', { number: number(drew), title: 'Utility room: two sockets and a light', kind: 'Sockets and power', client_id: clients[5], about: 'The units are on order, so the sockets have to be in before Friday week.', due_on: addDays(day0, 9), hours: 6, staff: [SAM], eproject: 'try-utility', explain: 'utility', by_id: ALEX }, drew)
  put('money', { id: shown, quote_pence: 38500 }, drew)
  log(shown, ALEX, 'made', '', drew)
  for (const [i, [name, words, pic, view, photos]] of scenes.entries())
    put('scenes', { job_id: shown, eproject: 'try-utility', explain: 'utility', step: `s${i + 1}`, sort: i + 1, called: all.jobs[shown].title, say: i ? '' : all.jobs[shown].about, view, name, words, pic: `made-up/${pic}`, w: 1200, h: 900, marks: [], photos: photos.map((p) => ({ path: `made-up/${p}`, w: 1200, h: 900, marks: [] })), ...(i ? {} : { done_at: past(back(1, '16:10')), done_by: SAM }) }, drew)

  // some that nobody has been given yet
  const loose: [title: string, kind: string, client: number, pence: number, about: string, urgent: boolean][] = [
    ['Fault: consumer unit buzzing', 'Fault finding', 5, 9500, 'Rung in. The unit is buzzing, and is warm to touch. They have been told to leave it switched off.', true],
    ['Garden room lighting and power', 'Outdoor', 12, 118000, 'The building goes up next week. Armoured cable from the house, about 18 metres.', false],
    ['EICRs, flats 1 to 6', 'Inspection and test', 6, 84000, 'All six in one visit if it can be done. The tenants want 24 hours’ notice.', false],
    ['Front bar lighting', 'Commercial', 3, 236000, 'The client has picked the fittings. Only before opening hours.', false],
  ]
  const waits = loose.map(([title, kind, c, pence, about, urgent], i) => {
    const when = past(back(i, `0${8 + (i % 2)}:4${i}`))
    const id = put('jobs', { number: number(when), title, kind, urgent, client_id: clients[c], about, due_on: addDays(day0, urgent ? 1 : 10 + i * 3), hours: urgent ? 2 : 8 + i * 4, by_id: ALEX }, when)
    put('money', { id, quote_pence: pence }, when)
    log(id, ALEX, 'made', '', when)
    return id
  })

  // ── the rest of the calendar ──
  const nextDay = (from: Day, want: number) => {
    let d = from
    while (weekday(d) !== want || off.has(d)) d = addDays(d, 1)
    return d
  }
  const entry = (x: Partial<Visit>, day: Day, start: string, end: string, when: string) => put('visits', { staff: [ALEX], by_id: ALEX, ...x, starts: at(day, start), ends: at(day, end) }, when)
  entry({ kind: 'meeting', title: 'Toolbox talk: working at height', staff: people.map((p) => p[0]), notes: 'At the office.' }, nextDay(addDays(day0, 1), 5), '07:30', '08:00', back(3))
  entry({ job_id: waits.at(-1), kind: 'quote' }, nextDay(addDays(day0, 1), 3), '09:30', '10:30', back(1))
  entry({ kind: 'training', title: 'College', all_day: true, staff: [JESS] }, nextDay(addDays(day0, 2), 2), '09:00', '16:00', back(40))
  entry({ kind: 'own', title: 'Dentist', staff: [SAM], by_id: SAM }, nextDay(addDays(day0, 2), 4), '16:45', '17:30', back(6))

  // ── time off ──
  const leave = (staff_id: ID, kind: Leave['kind'], from_on: Day, to_on: Day, state: Leave['state'], note = '', days: number | null = null, when = past(at(addDays(from_on, kind === 'sick' ? 0 : -20), '07:12'))) =>
    put('leave', { staff_id, kind, from_on, to_on, days, note, state, ...(state === 'agreed' ? { decided_by: kind === 'sick' ? null : ALEX, decided_at: when } : {}) }, when)
  const soon = nextDay(addDays(day0, 20), 1)
  leave(PRIYA, 'holiday', soon, addDays(soon, 2), 'asked', 'Family visit', null, back(1, '19:12'))
  const later = nextDay(addDays(day0, 27), 1)
  leave(TOM, 'holiday', later, addDays(later, 4), 'agreed', '', 5, back(8, '18:40'))
  for (const a of away) leave(a.who, a.kind, a.from, a.to, 'agreed', a.note, a.kind === 'holiday' ? daysBetween(a.from, a.to) + 1 : null)
  const mon = monday(day0)
  for (const [who, kind, from, to, count] of [[SAM, 'holiday', 154, 150, 5], [SAM, 'holiday', 245, 241, 5], [JESS, 'sick', 84, 83, null], [JESS, 'holiday', 126, 117, 8], [TOM, 'holiday', 98, 94, 5]] as const) leave(who, kind, addDays(mon, -from), addDays(mon, -to), 'agreed', kind === 'sick' ? 'Illness' : '', count)

  // ── bonuses, and what was said about the work ──
  const bonus = (x: Partial<Tables['bonuses']>) => put('bonuses', { period: 'month', ...x }, back(90))
  const jobs = bonus({ name: 'Jobs completed', metric: 'jobs', steps: [{ at: 10, pence: 5000 }, { at: 16, pence: 10000 }, { at: 22, pence: 17500 }], paid_how: 'on the last working day of the month', icon: 'job', sort: 0 })
  bonus({ name: 'Right first time', metric: 'first_time', steps: [{ at: 85, pence: 4000 }, { at: 95, pence: 8000 }], at_least: 5, icon: 'target', note: 'Counts once five jobs have been completed in the month.', sort: 1 })
  bonus({ name: 'Five-star reviews', metric: 'reviews', steps: [{ at: 1, pence: 1500 }], pays: 'per', per_pence: 1500, paid_by: 'voucher', paid_how: 'supermarket gift card', icon: 'star', sort: 2 })
  bonus({ name: 'Team target', metric: 'jobs', period: 'quarter', who: 'team', steps: [{ at: 60, pence: 10000 }, { at: 100, pence: 20000 }, { at: 140, pence: 35000 }], paid_by: 'bank', paid_how: 'within 14 days of the end of the quarter', icon: 'team', note: 'Paid to everybody once the team gets there.', sort: 3 })
  const [clean, tools] = [next(), next()]
  const vans = bonus({
    name: 'Van and site standards', metric: 'count', unit: 'measures', steps: [{ at: 3, pence: 2500 }], paid_how: 'on the last working day of the month', icon: 'tick', sort: 4,
    checks: [
      { id: clean, name: 'Van clean and stock in order', about: 'Photograph the racking and the load area.', photo: true, pence: 1500 },
      { id: tools, name: 'Tools tested and tagged', about: '', photo: false, pence: 1000 },
      { id: next(), name: 'Complete 4 jobs', about: '', photo: false, metric: 'jobs', at: 4, pence: 2000 },
    ],
  })
  // one that has been switched off since
  bonus({ name: 'Out-of-hours calls answered', metric: 'count', unit: 'calls', steps: [{ at: 2, pence: 3000 }], paid_how: 'on the last working day of the month', icon: 'clock', sort: 5, active: false, off_on: addDays(day0, -40) })
  const from_on = firstOf(day0)
  const answer = (check_id: ID, staff_id: ID, said: 'done' | 'not', note: string, when: string) => put('answers', { id: markOf('answer', vans, check_id, staff_id, from_on), bonus_id: vans, check_id, staff_id, from_on, said, note, said_at: when }, when)
  const [said, seen] = [past(back(0, '00:10')), past(back(0, '00:20'))]
  const racking = answer(clean, SAM, 'done', 'Racking labelled again as well', said)
  put('files', { staff_id: SAM, kind: 'photo', path: 'made-up/racking', thumb: 'made-up/racking', name: 'Racking.jpg', type: 'image/jpeg', size: 240000, for_id: racking, by_id: SAM }, said)
  answer(tools, SAM, 'not', 'Waiting for the tester to come back', said)
  answer(clean, PRIYA, 'done', '', said)
  put('ticks', { id: markOf('tick', vans, clean, PRIYA, from_on), bonus_id: vans, check_id: clean, staff_id: PRIYA, from_on, passed: true, ticked_at: seen, by_id: ALEX }, seen)
  put('targets', { bonus_id: jobs, staff_id: JESS, steps: [{ at: 8, pence: 3000 }, { at: 12, pence: 6000 }, { at: 16, pence: 10000 }] }, back(60))
  put('awards', { staff_id: JESS, title: 'Exam result', note: 'Level 3 passed with distinction', pence: 5000, paid_by: 'bank', by_id: ALEX }, back(6, '17:05'))

  // what is in the archive has its client as they were, and what they paid: some in two goes, and some only a deposit
  for (const [i, j] of Object.values(all.jobs).filter((x) => x.status === 'closed').entries()) {
    j.filed = asFiled(all.clients[j.client_id!])
    const m = all.money[j.id]
    m.vat_pence = Math.round(m.invoice_pence! / 5)
    const due = m.invoice_pence! + m.vat_pence
    const pay = (on_day: Day, pence: number, note = '') => put('payments', { job_id: j.id, on_day, pence, how: i % 5 === 1 ? 'card' : 'bank', note, by_id: ALEX }, past(at(on_day, '12:30')))
    const part = i % 4 ? 0 : Math.round(due / 4)
    if (part) pay(m.paid_on ? addDays(m.paid_on, -12) : m.invoiced_on!, part, 'Deposit')
    if (m.paid_on) pay(m.paid_on, due - part)
  }
  // two that they had before they were clients here: one is due again in a few weeks, and one is overdue
  for (const [i, kind, number, months, due] of [[2, EICR, 'EICR-0102', 60, 26], [4, 'PAT test report', 'PAT-0217', 12, -9]] as const)
    put('certs', { client_id: clients[i], kind, number, outcome: 'satisfactory', issued_on: addMonths(addDays(day0, due), -months), next_on: addDays(day0, due), by_id: ALEX }, back(30))
  const finished = Object.values(all.jobs).filter((j) => j.finished_at).sort((a, b) => (a.finished_at! < b.finished_at! ? 1 : -1))
  for (const [i, j] of finished.entries()) {
    if (i % 7 !== 3) continue
    const on_day = [addDays(dayOf(j.finished_at!), 1), day0].sort()[0]
    put('reviews', { job_id: j.id, staff: j.staff, stars: i % 35 === 3 && i > 10 ? 4 : 5, text: PRAISE[Math.floor(i / 7) % PRAISE.length], who: all.clients[j.client_id!].name, on_day }, past(at(on_day, '20:10')))
  }

  // last month's have been given, but for one that is still to be and one that is not going to be
  const then = addDays(from_on, -1)
  const p = periodOf('month', then)
  const did = measure(all, p.from, p.to)
  const rows = <T,>(t: Record<ID, T>) => Object.values(t)
  for (const b of rows(all.bonuses).filter((x) => x.who === 'each'))
    for (const who of [SAM, PRIYA, TOM, JESS]) {
      const got = resultFor(b, who, did, { targets: rows(all.targets), counts: rows(all.counts), answers: rows(all.answers), ticks: rows(all.ticks) }, p)
      if (!got.pence || (b.sort === 1 && who === TOM)) continue
      if (b.sort === 2 && who === JESS) {
        put('withheld', { bonus_id: b.id, staff_id: who, from_on: p.from }, past(at(addDays(p.to, 1), '08:42')))
        continue
      }
      put('awards', { staff_id: who, bonus_id: b.id, title: `${b.name}, ${p.name}`, note: amount(b, got.value), pence: got.pence, paid_by: b.paid_by, paid_how: b.paid_how, from_on: p.from, to_on: p.to, paid_on: addDays(p.to, 5) > day0 ? null : addDays(p.to, 5), by_id: ALEX }, past(at(addDays(p.to, 1), '08:40')))
    }

  // ── announcements and documents ──
  const checks = put('posts', { title: 'Weekly vehicle checks', text: 'Check tyres, oil, lights and ladder fixings every Monday before you set off. Report anything wrong under Vehicles & equipment.', pinned: true, must_read: true, by_id: ALEX }, back(9, '16:20'))
  put('posts', { title: `${month(then)} bonuses paid`, text: 'Bonuses for the month have been paid. Thank you all for your work.', by_id: ALEX }, back(4, '12:05'))
  const stock = put('posts', { title: 'Stock: 6 mm² cable', text: 'A new drum is in the store. Put down what you use against the job.', by_id: ALEX }, back(1, '15:40'))
  const read = (what: ID, who: ID[], days: number) => who.forEach((staff_id) => put('seen', { what, staff_id }, back(days)))
  read(checks, [PRIYA, TOM], 8)
  const paper = (kind: FileKind, name: string, staff_id: ID | null, days: number, must_read = false) => put('files', { staff_id, kind, path: `made-up/paper/${name}`, name: `${name}.pdf`, type: 'application/pdf', size: 88000, must_read, by_id: ALEX }, back(days))
  read(paper('safety', 'Health and safety policy', null, 200, true), [SAM, PRIYA, TOM, JESS], 190)
  paper('policy', 'Company vehicle policy', null, 180)
  read(paper('safety', 'Safe isolation procedure', null, 12, true), [PRIYA, TOM], 11)
  paper('policy', 'Employee handbook', null, 340)
  for (const who of [SAM, PRIYA, TOM, JESS]) {
    paper('contract', 'Employment contract', who, 600)
    for (let m = 1; m <= 4; m++) {
      const on = addMonths(from_on, -m)
      paper('payslip', `Payslip ${month(on)}`, who, Math.max(1, daysBetween(lastOf(on), day0)))
    }
  }
  const card = (staff_id: ID, name: string, no: string, got: number, until: number | null) => put('quals', { staff_id, name, number: no, got_on: addDays(day0, -got), until_on: until === null ? null : addDays(day0, until) }, back(got))
  card(SAM, 'ECS gold card', '40118832', 700, 395)
  card(SAM, '18th Edition (BS 7671)', 'C-22817', 900, null)
  card(SAM, 'First aid at work', 'FA-7741', 1068, 27)
  card(PRIYA, 'ECS gold card', '40102219', 300, 795)
  card(PRIYA, '2391 Inspection and testing', 'IT-3388', 800, null)
  card(PRIYA, 'IPAF', 'P-55120', 1700, 125)
  card(TOM, 'ECS gold card', '40125570', 900, -6)
  card(TOM, 'Driving licence', '', 2000, 2400)
  card(JESS, 'ECS JIB apprentice card', '40190031', 420, 310)
  card(JESS, 'Asbestos awareness', 'AA-1290', 330, 35)

  // ── vans, testers and what they have been handed ──
  const kit = (x: Partial<Tables['kit']>) => put('kit', x, back(300))
  const due = (...dates: [name: string, days: number][]) => dates.map(([name, on]) => ({ name, on: addDays(day0, on) }))
  kit({ kind: 'van', name: 'Transit Custom', ident: 'MADE UP 1', staff_id: SAM, dates: due(['MOT', 19], ['Insurance', 140], ['Service', 64]) })
  kit({ kind: 'van', name: 'Vivaro', ident: 'MADE UP 2', staff_id: TOM, dates: due(['MOT', 210], ['Insurance', 140]), fault: 'Nearside brake light not working', fault_by: TOM, fault_at: back(1, '07:50') })
  kit({ kind: 'van', name: 'Caddy', ident: 'MADE UP 3', staff_id: PRIYA, dates: due(['MOT', 330], ['Insurance', 140]) })
  kit({ kind: 'tester', name: 'Multifunction tester', ident: 'MFT-0417', staff_id: PRIYA, dates: due(['Calibration', 11]) })
  kit({ kind: 'tester', name: 'Multifunction tester', ident: 'MFT-0533', staff_id: SAM, dates: due(['Calibration', 188]) })
  kit({ kind: 'ladder', name: 'Podium steps', ident: 'LAD-04', dates: due(['Inspection', 72]) })
  kit({ kind: 'key', name: 'Store keys', ident: 'Set 3', staff_id: JESS })
  const given = (name: string, ago: number, more: Partial<HandedItem> = {}): HandedItem => ({ id: next(), name, ident: '', qty: 1, state: 'good', note: '', given_on: addDays(day0, -ago), back_on: null, kit_id: null, ...more })
  const items = [...rows(all.kit).filter((k) => k.staff_id === SAM).map((k) => given(k.name, 200, { ident: k.ident, kit_id: k.id })), given('Insulated screwdriver set', 200, { state: 'new', note: 'Seven pieces, in a case' })]
  const first = next()
  const sign_id = put('files', { staff_id: SAM, kind: 'signature', path: 'made-up/signature', name: 'Signature.png', type: 'image/png', size: 4000, caption: 'Sam Carter', by_id: SAM, for_id: first }, back(199))
  put('handovers', { id: first, staff_id: SAM, items, words: CHOICES.handed, signed_name: 'Sam Carter', signed_rev: 1, signed_at: back(199), signed_by: SAM, sign_id, by_id: ALEX }, back(200))
  put('handovers', { staff_id: SAM, items: [...items, given('Cordless drill, 18 V', 2, { ident: 'DRL-22', state: 'new' })], words: CHOICES.handed, by_id: ALEX }, back(2, '16:30'))

  // ── tasks ──
  const todo = (x: Partial<Todo>) => put('todos', { by_id: ALEX, ...x }, back(30))
  const van = todo({ title: 'Clean and restock the van', about: 'Photograph the load area and the cab.', staff: [SAM, TOM], every: 'week', starts_on: addDays(day0, -14) })
  todo({ title: 'Book the ladder inspection', about: '', staff: [PRIYA], photo: false, starts_on: addDays(day0, 9) })
  // what nobody else sees, unless it has been shared with them
  todo({ title: 'Quotes for a bigger store', about: 'Two or three to look at, with the rent and the rates.', staff: [PRIYA], private: true, photo: false, told: true, starts_on: addDays(day0, 6) })
  todo({ title: 'Renew the van insurance', private: true, photo: false, starts_on: addDays(day0, 3) })
  todo({ title: 'Book the 18th Edition course', private: true, photo: false, starts_on: addDays(day0, 4), by_id: SAM })
  // and one that somebody has sent to the person below them
  const label = todo({ title: 'Label the test leads', about: 'Each of them, with the date.', staff: [JESS], photo: false, told: true, starts_on: addDays(day0, -1), by_id: SAM })
  put('dones', { id: turnId('done', all.todos[label], JESS, addDays(day0, -1)), todo_id: label, staff_id: JESS, due_on: addDays(day0, -1), said: 'done', note: 'All eight done, and two new crocodile clips fitted', said_at: back(1, '15:20') }, back(1, '15:20'))
  const did_ = (who: ID, ago: number, note: string) => {
    const due_on = addDays(day0, -ago)
    const id = turnId('done', all.todos[van], who, due_on)
    put('dones', { id, todo_id: van, staff_id: who, due_on, said: 'done', note, said_at: back(ago, '16:00') }, back(ago, '16:00'))
    put('files', { staff_id: who, kind: 'photo', path: 'made-up/racking', thumb: 'made-up/racking', name: 'Van.jpg', type: 'image/jpeg', size: 240000, for_id: id, by_id: who }, back(ago, '15:58'))
    return due_on
  }
  for (const who of [SAM, TOM]) {
    const due_on = did_(who, 14, '')
    put('passes', { id: turnId('pass', all.todos[van], who, due_on), todo_id: van, staff_id: who, due_on, passed: true, ticked_at: back(13), by_id: ALEX }, back(13))
  }
  did_(TOM, 7, 'Two boxes of clips on order')

  // ── one that is charged by the hour, with its first visit invoiced ──
  const worked = new Set(rows(all.times).filter((t) => t.ends).map((t) => t.job_id))
  const hourly = rows(all.jobs).find((j) => (j.status === 'unfinished' || j.status === 'going') && worked.has(j.id)) ?? rows(all.jobs).find((j) => j.status === 'finished')!
  Object.assign(all.money[hourly.id], { basis: 'hourly', quote_pence: null, rate_pence: 4500, markup: 15, vat_rate: 20, paid_on: null })
  const called = addDays(rows(all.times).filter((t) => t.job_id === hourly.id).map((t) => dayOf(t.starts)).sort()[0], -3)
  put('times', { staff_id: ALEX, job_id: hourly.id, kind: 'job', starts: at(called, '17:30'), ends: at(called, '19:30'), note: 'Made safe, and the rest looked over', state: 'agreed', agreed_by: ALEX, agreed_at: at(called, '19:35') }, at(called, '17:30'))
  put('materials', { job_id: hourly.id, name: 'RCBO, 32 A, type B, 30 mA', code: 'RB32', qty: 1, unit: 'each', pence: 1480, state: 'used', by_id: ALEX }, at(called, '19:30'))
  const visit = standingOf(all, hourly.id)!.days[0]
  const vat_pence = Math.round((visit.labour + visit.materials) / 5)
  const invoice = { on_day: addDays(called, 1), number: hourly.number, vat_pence, due_on: addDays(called, 15) }
  put('charges', { job_id: hourly.id, ...invoice, labour_pence: visit.labour, material_pence: visit.materials, by_id: ALEX }, at(invoice.on_day, '17:00'))
  Object.assign(all.money[hourly.id], { invoice_pence: visit.labour + visit.materials, vat_pence, invoiced_on: invoice.on_day, invoice_number: invoice.number })

  // ── materials ──
  // what is still to be bought for the jobs ahead, what is on its way, and what was over from one that is finished
  const from_ = (id: ID) => rows(all.visits).filter((v) => v.job_id === id).map((v) => v.starts).sort()[0]
  const parts = (j: { title: string }) => SORTS.find((s) => s.title === j.title)?.parts ?? []
  const coming = rows(all.jobs).filter((j) => j.status === 'booked' && parts(j).length).sort((a, b) => (from_(a.id) < from_(b.id) ? -1 : 1))
  for (const [i, j] of [...coming.filter((j) => j.staff.includes(SAM)).slice(0, 2), ...coming.filter((j) => !j.staff.includes(SAM)).slice(0, 4)].entries())
    for (const [k, [name, code, qty, unit, pence]] of parts(j).entries()) put('materials', { job_id: j.id, name, code, qty, unit, pence: k % 4 === 3 ? null : pence, state: i % 3 === 2 ? 'ordered' : 'needed', by_id: i === 1 ? j.staff[0] : ALEX }, past(back(1, '16:20')))
  const over = rows(all.jobs).find((j) => j.status === 'finished' && j.staff.includes(SAM)) ?? rows(all.jobs).find((j) => j.status === 'finished')
  if (over) put('materials', { job_id: over.id, name: 'Double socket, white', code: 'SKT-2W', qty: 3, unit: 'each', pence: 320, state: 'spare', by_id: over.staff[0] }, past(back(1, '16:40')))

  // ── expenses ──
  const cost = (staff_id: ID, kind: Tables['costs']['kind'], ago: number, pence: number, state: Tables['costs']['state'], note: string, more: Partial<Tables['costs']> = {}) => put('costs', { staff_id, kind, on_day: addDays(day0, -ago), pence, note, state, decided_at: state === 'asked' ? null : back(ago - 1), ...more }, back(ago, '17:10'))
  cost(SAM, 'parking', 2, 840, 'asked', 'Two hours, Mill Lane')
  cost(TOM, 'mileage', 3, 1890, 'asked', 'Own car while the van was in for its service', { miles: 42 })
  cost(SAM, 'materials', 12, 2360, 'agreed', 'Fixings', { vat_pence: 393 })
  cost(PRIYA, 'parking', 16, 600, 'paid', 'Multi-storey car park', { paid_on: addDays(day0, -11) })

  // ── what people have been told ──
  const tell = (to_id: ID, kind: string, title: string, text: string, page: string, ref: ID | null, when: string, read = false) => put('alerts', { to_id, kind, title, text, page, ref, at: when, read_at: read ? when : null }, when)
  for (const [i, j] of finished.slice(0, 3).entries()) tell(ALEX, 'finished', `${j.number} completed by ${named(j.finished_by!)}`, j.title, 'job', j.id, j.finished_at!, i > 1)
  tell(ALEX, 'leave', 'Priya requested leave', `${brief(soon)} to ${brief(addDays(soon, 2))}`, 'leave', null, back(1, '19:12'))
  tell(ALEX, 'kit', 'Fault reported: Vivaro', 'Nearside brake light not working', 'kit', null, back(1, '07:50'))
  const soonest = rows(all.visits).filter((v) => v.staff.includes(SAM) && v.starts > nowISO && v.job_id).sort((a, b) => (a.starts < b.starts ? -1 : 1))[1]
  if (soonest) tell(SAM, 'booked', `${all.jobs[soonest.job_id!].number} ${all.jobs[soonest.job_id!].title}`, `${brief(dayOf(soonest.starts))}, ${timeOf(soonest.starts)}`, 'calendar', soonest.id, back(1, '16:44'))
  tell(SAM, 'handover', 'Equipment list to check and sign', `${items.length + 1} items`, 'kit', SAM, back(2, '16:30'))
  tell(SAM, 'award', 'Bonus awarded: £175', 'Jobs completed', 'bonus', null, back(9), true)
  tell(SAM, 'post', 'Stock: 6 mm² cable', 'A new drum is in the store.', 'board', stock, back(1, '15:40'))

  // ── what has been said about the app ──
  const feedback: Feedback[] = [
    { id: next(), user_id: JESS, kind: 'idea', words: 'Could the calendar show who has the van on each day?', place: placed('Calendar'), device: 'Phone', trouble: '', made_at: back(3, '12:20'), sent_at: back(3, '12:20'), pictures: 0, status: 'new', talk: [], new_to_creator: true, new_to_them: false },
  ]
  // ── and on the other side of the app: one of them has it as well as this, and two have only that ──
  const there: World['there'] = new Map([
    [SAM, { name: 'Sam Carter', email: 'sam@carter.example', kind: 'engineer', ours: true, company: '', open: true }],
    [MORGAN, { name: 'Morgan Price', email: 'morgan@price.example', kind: 'customer', ours: false, company: '', open: true }],
    [NINA, { name: 'Nina Spark', email: 'nina@spark.example', kind: 'engineer', ours: false, company: 'Spark & Co', open: true }],
  ])

  // ── quotes: one that waits for an answer, one that is still being written, and one that came to nothing ──
  const line = (words: string, qty: number, pence: number) => ({ id: next(), words, qty, pence })
  const quoted = (client: number, ago: number, x: Partial<Quote>) => {
    const made_on = addDays(day0, -ago)
    put('quotes', { number: quoteNumber(rows(all.quotes), made_on), client_id: clients[client], vat_rate: 20, made_on, until_on: holdsTo(made_on), by_id: ALEX, ...x }, back(ago, '18:10'))
  }
  quoted(3, 41, { title: 'Two more sockets in the store', lines: [line('Double sockets in metal boxes, fitted', 2, 9500)], state: 'declined', sent_on: addDays(day0, -41), decided_on: addDays(day0, -30) })
  quoted(0, 6, { title: 'Garden lighting', about: 'Along the path and round the patio, switched from the kitchen.', lines: [line('Spike lights, fitted', 8, 4500), line('Armoured cable, laid and connected', 30, 850), line('Discount for both areas at once', 1, -4000)], terms: 'The ground is to be clear on the day that we start.', state: 'sent', sent_on: addDays(day0, -5) })
  quoted(1, 1, { title: 'Consumer unit replacement', lines: [line('New consumer unit with RCBOs, fitted and tested', 1, 64000)], state: 'draft' })
  return { all, there, waiting: new Set(), files: new Map(), feedback }
}
