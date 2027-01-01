// Everybody in the demos who has an account, and what is in it: for whoever runs the app, for an electrician, and for a
// customer. Everything that can be seen by one of them of another is the same from both sides.

import { fileOf, paperRow } from '../account/papers'
import { MADE_UP, type Role } from '../account/state'
import { paperId, type PaperKind, papersOf, sumsFor } from '../model/papers'
import { tradeOf } from '../model/quote'
import { addNote } from '../model/notes'
import { clientCopy, shareFor, sharedBy } from '../model/share'
import { jobCalled, lookCopy, placeOfNote } from '../model/shown'
import { metaOf } from '../model/store'
import type { ID, Party, Project, Settings } from '../model/types'
import { wantOf, wantTitle } from '../model/wishes'
import { RACK } from './aRack'
import { ALEX, ALI, CHRIS, day, DEE, madeFirm, madeHouse, madeSite, PAT, ROBIN } from './firm'
import { CARDS } from './cards'
import type { Files, Row, Tables } from './server'
import type { As } from './step'

/** The number of somebody or something here. */
export const id = (n: number): ID => MADE_UP + String(n).padStart(12, '0')
const [CARTER, MARSH, REED] = [id(1), id(2), id(3)]
/** About so many days from now, and not at a weekend. */
export const weekday = (days: number): string => {
  const at = new Date(`${day(days)}T12:00:00`).getDay()
  return day(days + (at === 6 ? 2 : at === 0 ? 1 : 0))
}
/** A time so many days ago. */
export const ago = (days: number): string => new Date(Date.now() - days * 86400000).toISOString()

/** Which Claude there is for everybody to begin with, and how hard each can think. */
const OPEN = Object.fromEntries(['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'].map((m) => [m, ['low', 'medium', 'high']]))

export interface Account {
  /** Whoever the demo is seen as. */
  me: ID
  tables: Tables
  files: Files
}

/** What makes the lines of the lists out of what is in a company and its jobs. `from`: they are numbered on from there. */
export function linesOf(settings: Settings, files: Files, from = 100) {
  const { company } = settings
  let n = from
  const line = (x: Row): Row => ({ id: id(++n), ...x })

  const firm = (id: ID, name: string, owner_id: ID, x: Row): Row => ({ id, name, owner_id, free: false, company: { name }, created_at: ago(200), ...x })
  const person = (id: ID, role: Role, p: Pick<Party, 'name' | 'email' | 'phone'>, x: Row = {}): Row => ({ id, role, name: p.name, email: p.email, phone: p.phone, status: 'active', free: false, firm_id: null, agreed_at: ago(180), created_at: ago(190), ...x })
  const paying = (x: Row): Row => line({ firm_id: null, customer_id: null, status: 'active', seats: 1, period_end: `${day(16)}T09:00:00Z`, ending: false, card: { ...CARDS.pays }, ...x })
  const kept = (firm_id: ID, p: Project, days: number): Row => ({ firm_id, id: p.id, meta: metaOf(p), data: p, updated: p.updated, rev: 1, saved_at: ago(days), deleted_at: null })
  const copy = (p: Project, to: Party, days: number): Row => line({ firm_id: CARTER, job_id: p.id, customer_email: to.email, name: p.name, by_name: company.name, data: clientCopy(p, sharedBy(settings), shareFor(p)), shared_at: ago(days) })

  /** One of a job’s quotes, or the invoice for it, as it was put in their account. Its PDF is made when it is opened. */
  const paper = (p: Project, title: string | undefined, kind: PaperKind, to: Party, days: number, x: Row = {}): Row => {
    const q = papersOf(p).find((y) => y.title === title)!
    const row = line({ firm_id: CARTER, job_id: p.id, paper_id: paperId(q), kind, customer_email: to.email, ready: true, sent_at: ago(days), seen_at: ago(days - 0.4), answer: null, answered_at: null, ...paperRow(p, q, kind, sumsFor(p, q, kind, tradeOf(settings).prices).total, company.name), ...x })
    files.set(fileOf({ id: row.id, kind }), async () => (await (await import('../print/quotePdf')).buildQuotePdf(p, q, settings, kind)).output('blob'))
    return row
  }
  const ask = (from: Row, about: Row | undefined, x: Row): Row =>
    line({ copy_id: about?.id ?? null, firm_id: CARTER, job_id: about?.job_id ?? null, job_name: about?.name ?? '', customer_id: from.id, place: '', done_by: '', done_on: null, files: [], wants: [], job_firm: null, fee_pence: 0, paid_at: null, status: 'sent', answer: '', visit_pence: null, visited_on: null, day: null, half: '', days: [], offers: [], priority: false, picked_at: null, move_at: null, done_at: null, answered_by: null, answered_at: null, ...x, changed_at: x.created_at })
  const said = (from: Row, x: Row): Row => line({ user_id: from.id, pictures: 0, device: '', trouble: '', status: 'new', talk: [], new_to_creator: false, new_to_them: false, made_at: x.sent_at, ...x })
  return { line, firm, person, paying, kept, copy, paper, ask, said }
}

/** What Jo has made for the library, and would have everybody have. Only in the demo for whoever runs the app: where everything is tried out, somebody makes one there. */
export const sentIn = (): Row => ({ ...RACK, id: id(90), firm_id: MARSH, by_id: id(13), made: 'you', v: 1, state: 'offered', answer: '', new_to_them: false, from_id: null, from_v: null, made_at: ago(3), changed_at: ago(2) })

export function madeAccount(as: As): Account {
  const { settings, jobs } = madeFirm()
  const { company } = settings
  const files: Files = new Map()
  const { line, firm, person, paying, kept, copy, paper, ask, said } = linesOf(settings, files)

  const alex = person(id(11), as === 'creator' ? 'creator' : 'engineer', ALEX, { firm_id: CARTER })
  const jo = person(id(13), 'engineer', { name: 'Jo Marsh', email: 'jo@marsh.example', phone: '01632 960 130' }, { firm_id: MARSH, created_at: ago(60), agreed_at: ago(58) })
  // somebody who pays is a better guide to what a customer has than somebody who does not
  const pat = person(id(21), 'customer', PAT, { free: as !== 'customer', created_at: ago(40), agreed_at: ago(39) })
  const ali = person(id(22), 'customer', ALI, { created_at: ago(120), agreed_at: ago(119) })
  const dee = person(id(23), 'customer', DEE, { created_at: ago(50), agreed_at: ago(49) })
  const lane = { ...ALI, name: 'Lane Estates', email: 'office@lane.example', phone: '01632 960 260', address: 'Unit 1, Mill Lane\nWestbury', postcode: 'BA13 4YZ' }

  const flat = madeHouse('made-flat', 'Flat 6, Mill Court', { ...lane, name: 'Mill Court', email: 'keys@court.example', address: 'Flat 6, Mill Court\nWestbury', postcode: 'BA13 4WW' })
  const kitchen = flat.buildings[0].levels[0].rooms.find((r) => r.name === 'Kitchen') ?? flat.buildings[0].levels[0].rooms[0]
  const pipe = addNote(flat, { text: 'A gas pipe lies under this floor, close to the outside wall. Mind it if you lift the boards.', on: { t: 'room', id: kitchen.id, side: 'floor' }, by: jo.name, created: ago(0.4) })
  /** A note that Jo has shared with Alex. */
  const passed = (): Row => line({ kind: 'note', from_firm: MARSH, job_id: flat.id, item_id: pipe.id, to_email: ALEX.email, to_name: ALEX.name, by_id: jo.id, by_name: jo.name, by_email: jo.email, by_firm: 'Marsh & Co', job_name: jobCalled(flat), title: pipe.text, place: placeOfNote(flat, pipe), data: lookCopy(flat, { kind: 'note', id: pipe.id }, { name: 'Marsh & Co', phone: jo.phone, email: jo.email, website: '', logo: '' }), ready: true, sent_at: ago(0.4), seen_at: null })

  // the workshop was put in Pat’s account when they joined. The house is there in Pat’s own demo, and is still to be shared in the others
  const workshop = copy(jobs.workshop, PAT, 38)
  const house = copy(jobs.orchard, PAT, 13)
  const customer = as === 'customer'
  // shown by Pat in the living room, in 3D
  const [home] = jobs.orchard.buildings
  const wants = (
    [
      ['socket2', 4.5, 2.7, 0.45, Math.PI],
      ['wall-light', 1.2, 4, 1.7, -Math.PI / 2],
      ['wall-light', 3.2, 4, 1.7, -Math.PI / 2],
    ] as const
  ).map(([kind, x, y, h, angle], i) => wantOf(jobs.orchard, { id: `made-want-${i}`, kind, buildingId: home.id, levelId: home.levels[0].id, x, y, h, angle, ...(i ? { words: 'To read by' } : {}) }))
  return {
    me: customer ? pat.id : as === 'staff' ? id(12) : alex.id,
    files,
    tables: {
      // nobody pays for the company of whoever runs the app
      firms: [firm(CARTER, company.name, alex.id, { company, free: as === 'creator' }), firm(MARSH, 'Marsh & Co', jo.id, { free: true, created_at: ago(60) }), firm(REED, 'Reed Electrical', id(14), {})],
      profiles: [
        alex,
        person(id(12), 'engineer', ROBIN, { firm_id: CARTER }),
        jo,
        person(id(14), 'engineer', { name: 'Sam Reed', email: 'sam@reed.example', phone: '01632 960 140' }, { firm_id: REED }),
        person(id(15), 'engineer', { name: 'Lee Novak', email: 'lee@reed.example', phone: '01632 960 141' }, { firm_id: REED }),
        pat,
        ali,
        dee,
        person(id(24), 'customer', CHRIS, { free: true, agreed_at: null, created_at: ago(5) }),
      ],
      memberships: [paying({ firm_id: REED, seats: 2, monthly_pence: 2000 }), paying({ customer_id: ali.id, monthly_pence: 2500 }), paying({ customer_id: dee.id, monthly_pence: 1000 }), ...(as === 'engineer' || as === 'staff' ? [paying({ firm_id: CARTER, seats: 2, monthly_pence: 2000 })] : customer ? [paying({ customer_id: pat.id, monthly_pence: 1000 })] : [])],
      invites: [],
      prices: [{ only_row: true, engineer_first: 1500, engineer_extra: 500, customer: 1000, request: 500, trial_days: 0 }],
      packages: [line({ customer_email: ALI.email, name: 'Landlord care', covers: 'A full test and report every five years, a look over every year, and call-outs with nothing more to pay.', monthly_pence: 2500, includes_membership: true, test_every_months: 60, next_test: day(24), status: 'active', created_at: ago(119) })],
      jobs: [...Object.values(jobs).map((p, i) => kept(CARTER, p, i)), kept(REED, madeSite('made-site', lane), 2), kept(MARSH, flat, 1)],
      copies: customer ? [house, workshop] : [workshop],
      papers: [
        paper(jobs.orchard, 'Car charger on the drive', 'quote', PAT, 3),
        paper(jobs.orchard, undefined, 'invoice', PAT, 13),
        paper(jobs.mill, 'Kitchen rewire', 'invoice', DEE, 23),
        paper(jobs.high, 'Power to the garden office', 'quote', CHRIS, 5, { seen_at: null }),
      ],
      requests: customer
        ? [
            ask(pat, workshop, { kind: 'work', title: 'Two more sockets in the workshop', details: 'One each side of the window.', days: [{ day: weekday(2), half: '' }], offers: [{ day: weekday(8), half: 'am' }, { day: weekday(10), half: '' }], answer: 'We are on another job until then.', answered_by: alex.id, answered_at: ago(0.3), created_at: ago(1) }),
            ask(pat, house, { kind: 'work', title: 'A socket by the bench in the garage', details: 'For the freezer. The one by the door is always in use.', place: 'Garage', status: 'accepted', day: day(4), answer: 'No problem. I will bring a double one, first thing.', answered_by: alex.id, answered_at: ago(1), created_at: ago(2) }),
          ]
        : [
            ask(dee, undefined, { kind: 'fault', title: 'The kitchen lights flicker', details: 'Only when the oven is on. It started on Monday.', place: '3 Mill Lane, Westbury, BA13 4YY', created_at: ago(0.2) }),
            ask(pat, undefined, { kind: 'work', title: wantTitle(wants), wants, details: 'No hurry. Please come to the side door.', days: [{ day: weekday(6), half: 'am' }, { day: weekday(9), half: '' }], priority: true, job_id: jobs.orchard.id, job_name: jobs.orchard.name, created_at: ago(0.6) }),
            ask(ali, undefined, { kind: 'test', title: 'A test for the café', details: 'The insurance people have asked for a new report.', job_id: jobs.cafe.id, job_name: jobs.cafe.name, status: 'accepted', day: day(0), answer: 'I will be there when you open.', answered_by: alex.id, answered_at: ago(5), created_at: ago(6) }),
          ],
      handed: customer ? [] : [line({ from_firm: MARSH, job_id: flat.id, to_email: ALEX.email, to_name: ALEX.name, name: flat.name, by_name: jo.name, by_email: jo.email, by_firm: 'Marsh & Co', data: flat, ready: true, status: 'waiting', sent_at: ago(0.3) })],
      shown: customer ? [] : [passed()],
      feedback: [
        said(jo, { kind: 'idea', words: 'Could the names of the rooms be bigger when the plan is printed?', place: 'Drawings', new_to_creator: true, sent_at: ago(0.5) }),
        said(dee, { kind: 'problem', words: 'My quote would not open on my old phone.', place: 'Your builds', status: 'done', talk: [{ by: 'creator', at: ago(9), words: 'Thank you for telling me. It opens now: try it again.' }], sent_at: ago(10) }),
      ],
      feedback_key: [],
      settings: [],
      board_reader: [{ one: true, who: 'company', most: 40 }],
      board_reads: [],
      library: [],
      film_card: [{ one: true, shown: true }],
      // to begin with only the creator's own company has the AI, so where there is no creator among them it has been switched on
      ai_settings: [{ one: true, company: true, engineers: as !== 'creator', customers: false, staff: false, fee: 20, rate: 0.8, models: Object.keys(OPEN).sort(), effort: 'high', open: { ...OPEN }, cp_open: { ...OPEN }, turn_cents: 300, month_cents: 5000, put_in_cents: null, put_in_at: null }],
      ai_people: [],
      ai_credit: as === 'creator' ? [] : [{ id: 1, at: ago(20), firm_id: CARTER, customer_id: null, what: 'bought', pence: 2000, by_id: alex.id, said: '', chat_id: null, board_id: null, cents: 0 }],
      ai_tabs: [],
      ai_payments: [],
      ai_chats: [],
      ai_said: [],
      lessons: [],
      lessons_done: [],
    },
  }
}
