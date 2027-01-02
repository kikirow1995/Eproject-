// The made-up companies and everybody round them, as they all are before anything has been tried: the people and the jobs of the
// demos (tour/account.ts), and those that are only here. Each of the clients from the films has the finished build of that film.

import { readingsMark } from '../certs/covers'
import { addMonths } from '../certs/due'
import { rectPoly, v } from '../geom/geom'
import { startAgain } from '../model/again'
import { placeAuto } from '../model/auto'
import { SIGNED } from '../model/examples/carter'
import { AT_HOME, issued, knownLoads, pricesOf, tested, workday } from '../model/examples/finish'
import { exampleOf } from '../model/examples'
import { NOTHING_WRONG, reported, WORKSHOP } from '../model/examples/places'
import { fileJobs, makeFolder, pinJobs } from '../model/filing'
import { withJob } from '../model/job'
import { addNote } from '../model/notes'
import { addBoard, addOpening, addRoom, newProject } from '../model/ops'
import { addPaper, papersOf, quoteStep, setQuoteStep } from '../model/papers'
import { defaultTrade, newLine, priceUp } from '../model/quote'
import { defaultSettings } from '../model/store'
import type { Certificate, Circuit, Engineer, ID, Party, Placed, Project, RoomType, Settings, Trade } from '../model/types'
import { wantOf, wantTitle } from '../model/wishes'
import { ago, linesOf, madeAccount, weekday } from '../tour/account'
import { ALI, day, DEE, madeFirm, madeHouse, MORGAN, PAT, pricesFor } from '../tour/firm'
import type { Files, Row, Tables } from '../tour/server'
import { CARDS } from '../tour/cards'
import { madeLessons } from './lessons'
import { COPIES, FIRMS, JOBS, WHO } from './people'
import { usedBefore } from './used'

export interface Made {
  tables: Tables
  files: Files
}

const { carter: CARTER, marsh: MARSH, reed: REED, spark: SPARK } = FIRMS
const party = (name: string, email: string, phone: string, address: string, postcode: string): Party => ({ name, email, phone, address, postcode })
const UNA = party('Una Field', 'una.field@example.com', '01632 960 271', '14 Orchard Close\nWestbury', 'BA13 4XX')
const WEIR = party('Kim Weir', 'kim.weir@example.com', '01632 960 284', '12 Weir Road\nWestbury', 'BA13 4XW')
const CHURCHILL = party('Jan Moss', 'jan.moss@example.com', '01632 960 285', '4 Church Walk\nWestbury', 'BA13 3XW')
const TENANT = party('Lee Marsh', 'lee.marsh@example.com', '01632 960 286', '9 Station Road\nWestbury', 'BA13 3XV')

/** How somebody has the app who has had it for a while: their company, who signs, and what things cost them. */
function settingsOf(company: Partial<Settings['company']>, names: string[], rate: number, like: Project): Settings {
  const s = defaultSettings()
  const engineers: Engineer[] = names.map((name, i) => ({ id: `made-${i}`, name, position: 'Electrician', signature: SIGNED }))
  Object.assign(s, {
    company: { ...s.company, ...company },
    engineers,
    instruments: { ...s.instruments, mft: 'MT 40318' },
    trade: { ...defaultTrade(), rate, vat: 20, vatNo: 'GB 000 0000 01', prices: pricesFor(like), quoteSeq: 12, invoiceSeq: 8, terms: 'Work to be paid for within 14 days of the invoice.', bank: { name: company.name ?? '', sort: '00-00-00', account: '00000001' }, payTo: '' },
    certSeq: 21,
    welcomed: true,
  } satisfies Partial<Settings>)
  return s
}

interface Built {
  p: Project
  pics: Record<ID, string>
  more: Project[]
  /** What everything on it costs Alex. */
  prices: Trade['prices']
}
/** One of the finished builds, as a job like any other: here it is somebody's, and what is on it does count. */
async function build(of: 'home' | 'trade' | 'site' | 'work' | 'house' | 'plots', as: ID): Promise<Built> {
  const { p, pics, more = [] } = await exampleOf(of).make()
  for (const x of [p, ...more]) delete x.example
  p.id = as
  more.forEach((x, i) => (x.id = `${as}-${i + 1}`))
  return { p, pics, more, prices: pricesOf(p) }
}
let drawn: { on: string; builds: Promise<Built[]> } | undefined
/** All six. They take a while to draw and are dated from today, so they are drawn once in a day, and what is given out each time is a copy. */
async function builds(): Promise<Built[]> {
  const on = day(0)
  if (drawn?.on !== on) drawn = { on, builds: Promise.all([build('home', JOBS.home), build('trade', JOBS.half), build('site', JOBS.site), build('work', JOBS.work), build('house', JOBS.una), build('plots', JOBS.park)]) }
  try {
    return structuredClone(await drawn.builds)
  } catch (e) {
    // the next to ask has them drawn again
    drawn = undefined
    throw e
  }
}

/** Which way something looks that is on the wall along the top of the plan, along the bottom, on the left and on the right. */
const [TOP, BOTTOM, LEFT, RIGHT] = [Math.PI / 2, -Math.PI / 2, 0, Math.PI]
/** The café as a drawing, wired, with the report from the last time that it was tested. In the demos it is only a name: here somebody is to look round it. */
function drawnCafe(was: Project, s: Settings): Project {
  const p = newProject(was.name)
  const { id, client, siteAddress, sitePostcode, booked, status } = was
  Object.assign(p, structuredClone({ id, client, siteAddress, sitePostcode, booked, status }), { premises: 'commercial' } satisfies Partial<Project>)
  const [b] = p.buildings
  const [l] = b.levels
  b.name = 'Café'
  const rooms: [name: string, type: RoomType, x: number, y: number, to: number, down: number][] = [
    ['Tables', 'commercial', 0, 0, 8, 4.6],
    ['Kitchen', 'kitchen', 0, 4.6, 4.6, 7],
    ['Toilet', 'wc', 4.6, 4.6, 6.2, 7],
    ['Store', 'store', 6.2, 4.6, 8, 7],
  ]
  for (const [name, type, x, y, to, down] of rooms) addRoom(p, b.id, l.id, rectPoly(v(x, y), v(to, down)), type, name)
  for (const [x, y, width] of [[4, 0, 1], [2.4, 4.6, 0.8], [5.4, 4.6, 0.76], [7.1, 4.6, 0.76]] as const) addOpening(p, b.id, l.id, { kind: 'door', x, y, angle: 0, width, height: 2, sill: 0 })
  for (const x of [1.8, 6.2]) addOpening(p, b.id, l.id, { kind: 'window', x, y: 0, angle: 0, width: 2.2, height: 1.5, sill: 0.6 })
  addOpening(p, b.id, l.id, { kind: 'window', x: 1.4, y: 7, angle: 0, width: 1.2, height: 1, sill: 1.1 })
  const at = (x: number, y: number, h: number, angle = 0): Placed => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
  addBoard(p, at(8, 5.8, 1.6, RIGHT), { name: 'Consumer unit', ways: 12, make: 'Oakfield 12-way metal', mainRating: 100 })
  const up = 2.4
  const things: [kind: string, x: number, y: number, h: number, angle?: number][] = [
    ...[1.4, 3.3].flatMap((y): [string, number, number, number][] => [1.4, 4, 6.6].map((x) => ['downlight', x, y, up])),
    ['switch1', 4.9, 0, 1.2, TOP],
    ...([[0, 1.4, LEFT], [0, 3.4, LEFT], [8, 1.4, RIGHT], [8, 3.4, RIGHT]] as const).map(([x, y, a]): [string, number, number, number, number] => ['socket2', x, y, 0.45, a]),
    ['exit-sign', 4, 0, 2.2, TOP],
    ['smoke', 4, 2.3, up],
    ['batten', 2.3, 5.8, up],
    ['switch1', 3.2, 4.6, 1.2, TOP],
    ...[0.7, 2.8, 4].map((x): [string, number, number, number, number] => ['socket2', x, 7, 1.1, BOTTOM]),
    ['cooker-switch', 0, 5.4, 1.2, LEFT],
    ['cooker-outlet', 0, 5.9, 0.5, LEFT],
    ['heat', 2.3, 5.2, up],
    ['light', 5.4, 5.8, up],
    ['switch1', 5.85, 4.6, 1.2, TOP],
    ['extractor', 5.4, 7, 2.2, BOTTOM],
    ['light', 7.1, 5.8, up],
    ['switch1', 7.6, 4.6, 1.2, TOP],
    ['socket2', 7.1, 7, 0.45, BOTTOM],
  ]
  for (const [kind, x, y, h, angle] of things) placeAuto(p, kind, at(x, y, h, angle))
  const on = workday(1810)
  // where people come in to eat, the cable to the alarms is one that goes on working in a fire
  for (const c of p.circuits) if (c.kind === 'fire') Object.assign(c, { cable: 'fp', cpc: c.csa, method: 'C' } satisfies Partial<Circuit>)
  tested(p, on)
  // from before all the others, and so with a number from before them
  issued(p, { ...s, certSeq: 1 }, 'eicr', on, { ...NOTHING_WRONG, occupier: ALI.name, reason: 'For the insurance.', inspDateFrom: on, wiringAge: '9', recordsAvailable: 'No', lastInspection: 'N/A', agreedWith: ALI.name, nextInspectionDate: addMonths(on, 60) })
  return p
}
/** The workshop, with the whole of its report, which is nearly due again. In the demos there is only as much of it as is looked at there. */
function reportedWorkshop(was: Project, s: Settings): Project {
  const p = structuredClone(was)
  const [{ issued: on, data }] = p.certificates
  p.certificates = []
  const says = { occupier: PAT.name, reason: 'The last report was due.', wiringAge: '10', recordsAvailable: 'Yes', lastInspection: addMonths(on!, -60), agreedWith: PAT.name, nextInspectionDate: data.nextInspectionDate }
  reported(p, { ...s, certSeq: 2 }, on!, WORKSHOP, says, 3, 0.8)
  return p
}
/** A photo of theirs. It comes with the app, and is only fetched when somebody looks at it. */
const fetched = (file: string) => async () => {
  const r = await fetch(`demos/${file}`)
  if (!r.ok) throw new Error('That picture could not be had just now.')
  return r.blob()
}

/** All of it as it is at first: everything in it is new each time, so nothing that was done to the last one is on it. */
export async function madeWorld(): Promise<Made> {
  await withJob()
  const { tables: t, files } = madeAccount('creator')
  const settings = structuredClone(madeFirm().settings) as Settings
  const { jobs } = madeFirm()
  const { line, firm, person, paying, kept, copy, paper, ask } = linesOf(settings, files, 500)
  const [home, half, site, work, close, park] = await builds()
  half.p.name = '8 Orchard Road, half way'
  // whatever is asked for or put on one of these has its price, as what was quoted for it before had
  settings.trade!.prices = Object.assign({ 'item:socket-out': { cost: 14.5, mins: 40 } }, ...[home, half, site, work].map((x) => x.prices), settings.trade!.prices)

  // ───────── who there is ─────────
  const [alex, robin, jo, sam, lee, pat, dee] = [WHO.boss, WHO.trade, WHO.free, WHO.owner, WHO.staff, WHO.home, WHO.customer].map((id): Row => t.profiles.find((p) => p.id === id)!)
  const nina = person(WHO.unpaid, 'engineer', { name: 'Nina Spark', email: 'nina@spark.example', phone: '01632 960 150' }, { firm_id: SPARK, created_at: ago(4), agreed_at: ago(3) })
  const una = person(WHO['not-paid'], 'customer', UNA, { created_at: ago(7), agreed_at: ago(6) })
  const morgan = person(WHO['let-in'], 'customer', MORGAN, { free: true, created_at: ago(9), agreed_at: ago(8) })
  const rowan = person(WHO.site, 'customer', { name: 'Rowan Ellis', email: site.p.client.email, phone: site.p.client.phone }, { created_at: ago(70), agreed_at: ago(69) })
  const erin = person(WHO.work, 'customer', { name: 'Erin Cole', email: work.p.client.email, phone: work.p.client.phone }, { created_at: ago(160), agreed_at: ago(159) })
  t.profiles.push(nina, una, morgan, rowan, erin)
  // each of the clients from the films pays, as most people with a building of their own do
  pat.free = false
  t.memberships.push(...[pat, rowan, erin].map((p) => paying({ customer_id: p.id, monthly_pence: t.prices[0].customer })))

  // ───────── the companies ─────────
  const weir = madeHouse(JOBS.weir, '12 Weir Road', WEIR)
  const walk = madeHouse(JOBS.walk, '4 Church Walk', CHURCHILL)
  const station = madeHouse(JOBS.nina, '9 Station Road', TENANT)
  const studio = madeHouse(JOBS.ninas, 'Kiln Lane studio', { ...TENANT, address: 'The Studio, Kiln Lane\nWestbury', postcode: 'BA13 3XU' })
  const reeds = settingsOf({ name: 'Reed Electrical', address: '31 Bridge Street\nWestbury', postcode: 'BA13 3ZX', phone: '01632 960 142', email: 'office@reed.example', website: 'reed.example', registration: 'EX 20871' }, [sam.name, lee.name], 45, weir)
  const marshs = settingsOf({ name: 'Marsh & Co', address: '6 Mill Court\nWestbury', postcode: 'BA13 4WX', phone: '01632 960 131', email: 'hello@marsh.example', registration: 'EX 31190' }, [jo.name], 42, walk)
  const sparks = settingsOf({ name: 'Spark & Co', address: '7 Kiln Lane\nWestbury', postcode: 'BA13 3WW', phone: '01632 960 150', email: 'nina@spark.example' }, [nina.name], 40, station)
  t.firms.push(firm(SPARK, 'Spark & Co', nina.id, { created_at: ago(4) }))
  for (const [of, s] of [[REED, reeds], [MARSH, marshs], [SPARK, sparks]] as const) t.firms.find((f) => f.id === of)!.company = s.company

  // ───────── the jobs ─────────
  // the finished house takes the place of the one in the demos, which is the same house. The one with the new kitchen is drawn here, for there to be something to look round
  const mill = Object.assign(madeHouse(JOBS.mill, jobs.mill.name, DEE), structuredClone({ quote: jobs.mill.quote, quotes: jobs.mill.quotes }))
  const cafe = drawnCafe(jobs.cafe, settings)
  // one that was sent so long ago that there is no accepting it any more, with a number from before all the others
  const yard = addPaper(cafe, 'quote', { ...settings.trade!, quoteSeq: 20 }, 'Lights in the yard')
  Object.assign(yard, { plain: true, intro: 'Put two lights in the yard behind the café, that come on by themselves.', lines: [{ ...newLine(), text: 'Two lights, their cable and a sensor', price: 280 }] })
  setQuoteStep(cafe, yard, 'sent', priceUp(cafe, yard, settings.trade!.prices), settings.trade!, day(-50))
  const workshop = reportedWorkshop(jobs.workshop, settings)
  const drawings = [mill, cafe, workshop]
  const others = t.jobs
    .filter((j) => j.firm_id === CARTER && j.id !== jobs.orchard.id)
    .map((j) => {
      const p = drawings.find((x) => x.id === j.id)
      return p ? kept(CARTER, p, 2) : j
    })
  // the business park is the finished one, with nothing on it of how the first company got on there
  const elsewhere = t.jobs
    .filter((j) => j.firm_id !== CARTER)
    .map((j) => {
      if (j.id !== JOBS.park) return j
      const { name, client, siteAddress, sitePostcode } = j.data as Project
      startAgain(park.p, {})
      for (const k of ['explains', 'wishes', 'status'] as const) delete park.p[k]
      return kept(REED, Object.assign(park.p, { name, client, siteAddress, sitePostcode }), 2)
    })
  Object.assign(close.p, { name: '14 Orchard Close', client: { ...UNA }, siteAddress: UNA.address, sitePostcode: UNA.postcode } satisfies Partial<Project>)
  // and it is hers on its certificates as well
  close.p.certificates = JSON.parse(JSON.stringify(close.p.certificates).replace(/Mr (& Mrs )?A\. Sample/g, UNA.name)) as Certificate[]
  for (const c of close.p.certificates) if (c.pulled?.mark) c.pulled.mark = readingsMark(close.p, c.covers, c.formId)
  addNote(close.p, { text: 'The fuse board is in the utility room. The main switch is the one on the left.', on: { t: 'board', id: close.p.boards[0].id }, by: alex.name, client: true })
  const annexe = madeHouse(JOBS.unas, '2 Field Row', { ...UNA, address: '2 Field Row\nWestbury', postcode: 'BA13 4XT' })
  const q = addPaper(close.p, 'quote', settings.trade!, 'A circuit for the new shower')
  Object.assign(q, { plain: true, intro: 'Put in a circuit of its own for the new shower, with an isolator outside the door.', lines: [['Cable, breaker and isolator', 145], ['Fitting and testing', 190]].map(([text, price]) => ({ ...newLine(), text: String(text), price: Number(price) })) })
  settings.trade!.quoteSeq++
  setQuoteStep(close.p, q, 'sent', priceUp(close.p, q, settings.trade!.prices), settings.trade!, day(-4))
  t.jobs = [...[home.p, half.p].map((p, i) => kept(CARTER, p, i)), ...others, ...[site.p, work.p, ...work.more, close.p, annexe].map((p, i) => kept(CARTER, p, 8 + i)), ...elsewhere, kept(REED, weir, 1), kept(MARSH, walk, 3), kept(SPARK, station, 2), kept(SPARK, studio, 3)]

  // the houses are all the one from the demos: what is really on each circuit is what is on the finished one, and nothing on any of them is overdue
  const same: readonly ID[] = [JOBS.mill, JOBS.unas, JOBS.weir, JOBS.walk, JOBS.flat, JOBS.nina, JOBS.ninas]
  for (const { data: p } of t.jobs as { data: Project }[]) {
    if (!same.includes(p.id)) continue
    knownLoads(p, AT_HOME)
    for (const a of p.assets) if (a.nextDue && a.nextDue < day(30)) a.nextDue = day(240)
  }

  // ───────── what customers have in their accounts ─────────
  const first = (id: ID, x: Row): Row => ({ ...x, id })
  t.copies = t.copies.map((c) => (c.job_id === workshop.id ? { ...c, data: copy(workshop, PAT, 0).data } : c))
  t.copies.push(first(COPIES.home, copy(home.p, PAT, 7)), first(COPIES.site, copy(site.p, { ...PAT, email: rowan.email }, 5)), first(COPIES.work, copy(work.p, { ...PAT, email: erin.email }, 3)), ...work.more.map((p, i) => copy(p, { ...PAT, email: erin.email }, 41 + i)), copy(close.p, UNA, 4), copy(annexe, UNA, 3), copy(mill, DEE, 12))
  t.papers = t.papers.filter((x) => x.job_id !== jobs.orchard.id)
  t.papers.push(
    ...papersOf(home.p).filter((x) => quoteStep(x) === 'sent' && !x.invoice).map((x) => paper(home.p, x.title, 'quote', PAT, 3, { seen_at: null })),
    ...papersOf(home.p).filter((x) => x.invoice).map((x) => paper(home.p, x.title, 'invoice', PAT, 20)),
    paper(jobs.church, 'Lights in the loft room', 'quote', MORGAN, 9, { seen_at: null }),
    paper(close.p, q.title, 'quote', UNA, 4, { seen_at: null }),
    paper(cafe, yard.title, 'quote', ALI, 50),
  )
  // the one for the kitchen came this week, and has not been opened
  Object.assign(t.papers.find((x) => x.customer_email === dee.email)!, { seen_at: null })
  t.packages.push(line({ customer_email: una.email, name: 'Home care', covers: 'A test of the whole house every five years, and somebody out the same day if anything goes off.', monthly_pence: 1500, includes_membership: true, test_every_months: 60, next_test: day(80), status: 'offered', created_at: ago(4) }))

  // ───────── what has been asked for ─────────
  const g = home.p.buildings[0].levels[0]
  // both on the wall at the back, one on each side of the doors to the patio: the quote that is on the house already is for the living room
  const wants = ([['socket-out', 4.2, 0.5], ['outside-light', 1.1, 2.1]] as const).map(([kind, x, h], i) => wantOf(home.p, { id: `try-want-${i}`, kind, buildingId: home.p.buildings[0].id, levelId: g.id, x, y: 7, h, angle: Math.PI / 2, ...(i ? { words: 'To eat outside by' } : {}) }))
  t.requests = t.requests.filter((r) => r.customer_id !== pat.id)
  t.requests.push(
    ask(pat, t.copies.find((c) => c.job_id === home.p.id), { kind: 'work', title: wantTitle(wants), wants, details: 'No hurry. Please come to the side door.', days: [{ day: weekday(6), half: 'am' }, { day: weekday(9), half: '' }], priority: true, created_at: ago(0.6) }),
    ask(dee, t.copies.find((c) => c.job_id === mill.id), { kind: 'work', title: 'A light in the porch', details: 'One that comes on by itself.', place: 'Porch', created_at: ago(2) }),
  )

  // ───────── between the companies ─────────
  t.handed.push(line({ from_firm: CARTER, job_id: jobs.workshop.id, to_email: jo.email, to_name: jo.name, name: jobs.workshop.name, by_name: alex.name, by_email: alex.email, by_firm: 'Carter Electrical', data: workshop, ready: true, status: 'waiting', sent_at: ago(1), answered_at: null }))

  // ───────── the AI ─────────
  // switched on for every company that pays for what it uses, so that it can be seen from both sides, for whoever works for the creator, and for one customer by name
  Object.assign(t.ai_settings[0], { engineers: true, staff: true })
  t.ai_people = [{ id: rowan.id, eproject: true, certiphase: null, off: [], open: null, cp_open: null, free: false, month_cents: null }]
  usedBefore(t, { boss: alex, trade: robin, owner: sam, staff: lee, customer: rowan })
  // the bank has stopped Rowan's since the last time that it paid, and nobody knows that yet
  t.memberships.find((m) => m.customer_id === rowan.id)!.card = { ...CARDS.refused }

  // ───────── how each of them has the app ─────────
  settings.filing = undefined
  fileJobs(settings, [JOBS.workshop, JOBS.cafe], makeFolder(settings, 'Landlords'))
  fileJobs(settings, [work.p, ...work.more].map((p) => p.id), makeFolder(settings, 'Harbour Group'))
  pinJobs(settings, [JOBS.home, JOBS.half], true)
  t.settings = ([[alex, settings], [robin, settings], [sam, reeds], [lee, reeds], [jo, marshs], [nina, sparks]] as const).map(([p, s]) => ({ user_id: p.id, data: structuredClone(s), updated_at: ago(1) }))

  // their photos are with the company and with each copy
  for (const { p, pics } of [home, half, site, work, close])
    for (const [pic, file] of Object.entries(pics)) {
      files.set(`jobs/${CARTER}/${pic}`, fetched(file))
      for (const c of t.copies) if (c.job_id === p.id) files.set(`copies/${c.id}/${pic}`, fetched(file))
    }

  // ───────── lessons ─────────
  t.lessons = await madeLessons()
  t.lessons_done = [{ who: robin.id, lesson: t.lessons[0].id, v: 1, at: ago(12) }]

  t.did = []
  return { tables: t, files }
}
