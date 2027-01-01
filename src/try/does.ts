// What there is to try, done without the page: each by what its buttons call, so that what is proven is the way from there to the
// made-up account and back. They are gone through in turn, and each begins with whatever the ones before it have left. What is only
// there to be looked at is looked for, and it is said if it is not there.

import { ask, check, db, sorry, toPay } from '../account/api'
import { type BoardRow, putAway, sendBoard } from '../account/boardPhoto'
import { changeFeedback, deleteFeedback, type FeedbackItem, listFeedback, markFeedback, sayFeedback, sendFeedback, unsayFeedback } from '../account/feedback'
import { lookForDue, nextTest, type Pack, tested } from '../account/packs'
import { answerPaper, lookForPapers, paperPdf, type PaperSent, putPaper, seePaper, sentFor, takeBackPaper, usePapers } from '../account/papers'
import { lookForLibrary, offerThing, useLibrary } from '../account/library'
import { answerLessons, doneLesson, lookForLessons, useLessons } from '../account/lessons'
import { answerIt, type AskKind, chooseDay, lookForElectricians, lookForRequests, moveIt, otherDays, type Request, useElectricians, useRequests } from '../account/requests'
import { allUp, answerOffer, copiesOf, give, hand, invite, sendTo, sentOf, stopSharing, takeBack, takeOffer } from '../account/share'
import { dropShown, lookForShown, openShown, showTo, stopShowing, useShown } from '../account/shown'
import { rulesNow, saidOfThem, say, setLevel, setModel } from '../account/aiPeople'
import { useAccount } from '../account/state'
import { blobOf, FILES, lookForOffers, openTheirs, syncCopies } from '../account/sync'
import { asSent, filesOf, sendPictures } from '../account/told'
import { linkFor } from '../account/words'
import { makePdf } from '../certs/actions'
import { newCertificate } from '../certs/autofill'
import { putOn, tidyRead } from '../certs/boardPhoto'
import { bringIn, markOf, noDetails } from '../certs/bring'
import { checkCertificate, measuredAll, quickFixes } from '../certs/check'
import { FORM } from '../certs/forms'
import { amendCert, issueCert } from '../certs/life'
import { catchUp, planPull } from '../certs/merge'
import { allItems, chkKey, OPTIONAL_ROLES, sigKey } from '../certs/schema'
import { startJob } from '../features/jobs'
import { changePaper, invoiceIs, makeInvoiceOf, makePaper, startPaper, sumOf, trade } from '../features/papers'
import { inOneLine } from '../model/address'
import { addTest } from '../model/assets'
import { loadShelf, onRegister, shelfNow } from '../model/library'
import { readLesson, type Sort, type Written } from '../model/lessons'
import { placeAuto } from '../model/auto'
import { fillReadings } from '../model/demo'
import { addStep, light } from '../model/explain'
import { CARDS } from '../tour/cards'
import { noJob } from '../model/jobstart'
import { addNote } from '../model/notes'
import { addObservation, addRoom, today, uid } from '../model/ops'
import { paperId, papersOf, quoteStep, setQuoteStep } from '../model/papers'
import { keepTest, missTest, patRecord, patRound, startPat } from '../model/patround'
import { addPhoto } from '../model/photos'
import { logDay, startProgress } from '../model/progress'
import { defaultShare } from '../model/share'
import { settingsOn } from '../model/company'
import { isAside, useStore } from '../model/store'
import { readSuits, stillToCome, type Suit } from '../model/suits'
import type { ID, Party, Project } from '../model/types'
import { addWish, bringWants, readWants, wantOf, wantTitle, wishesOf } from '../model/wishes'
import { getPicture, putPicture } from '../platform/pictures'
import { SIGNED } from '../model/examples/carter'
import { day } from '../tour/firm'
import { weekday } from '../tour/account'
import type { Spend } from '../ai/spend'
import type { AtTheirPage } from './state'
import { COPIES, FIRMS, JOBS, WHO } from './people'
import { useTry } from './state'

const S = () => useStore.getState()
const me = () => useAccount.getState().me!
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
/** What there has to be for this to be tried. If it is not there, something before this has gone wrong. */
function the<T>(x: T | undefined | null, what: string): T {
  if (x === undefined || x === null) throw new Error(`There is no ${what} to try this with.`)
  return x
}
const so = (x: unknown, not: string): void => {
  if (!x) throw new Error(not)
}
const fine = <T>({ data, error }: { data: T; error: { message: string } | null }): T => {
  if (error) throw new Error(error.message)
  return data
}
async function until(is: () => unknown, not: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (is()) return
    await wait(50)
  }
  throw new Error(not)
}
/** It is as it should be that this is turned down, in these words. */
async function turnedDown(fn: () => Promise<unknown>, words: string): Promise<void> {
  const how = await fn().then(
    () => undefined,
    (e: unknown) => sorry(e),
  )
  so(how !== undefined, 'It went through, and should not have.')
  if (how !== words) throw new Error(how)
}

// ───────────────────────── the pages of the card company ─────────────────────────

/** Do something that costs money, and pay for it on the page that opens. `yes` false: come back from there without. */
async function pay(body: Record<string, unknown>, yes = true): Promise<void> {
  let been = false
  const off = useTry.subscribe(({ pay: page }) => {
    if (!page || been) return
    been = true
    useTry.setState({ pay: undefined })
    page.done(yes)
  })
  try {
    if (yes) await toPay(body)
    else await turnedDown(() => toPay(body), 'Nothing has been paid.')
  } finally {
    off()
  }
  so(been, 'Nobody was asked to pay anything.')
}
/** To the page where they see to how they pay, and back once this has happened there. The app is not told: it finds out when it is opened again. */
async function card(how: AtTheirPage): Promise<void> {
  const was = me()
  let no: unknown
  const off = useTry.subscribe(({ card: page }) => {
    if (!page) return
    useTry.setState({ card: undefined })
    page.done(how)
  })
  try {
    ask('billing', { do: 'portal' }).catch((e: unknown) => (no = e))
    await until(() => no || me() !== was, 'The app never heard what happened there.')
  } finally {
    off()
  }
  if (no) throw no
}

/** Do something that has them give a card, and give this one on the page that opens. */
async function giving(which: keyof typeof CARDS, fn: () => Promise<unknown>): Promise<void> {
  let been = false
  const off = useTry.subscribe(({ give: page }) => {
    if (!page || been) return
    been = true
    useTry.setState({ give: undefined })
    page.done({ ...CARDS[which] })
  })
  try {
    await fn()
  } finally {
    off()
  }
  so(been, 'Nobody was asked for a card.')
  await check()
}
const newCard = (which: keyof typeof CARDS) => giving(which, () => toPay({ do: 'card' }))
/** What has been spent on the AI, as whoever is there is told it. */
const spent = async () => the(fine(await db.rpc('ai_spending')) as Spend | null, 'account of what has been spent')

// ───────────────────────── the same for several of them ─────────────────────────

/** As small as a photo can be. */
const PIC = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z'
const PHOTO = { name: 'photo.jpg', data: PIC }
const suits = (...n: number[]): Suit[] => n.map((x, i) => ({ day: weekday(x), half: i ? '' : 'am' }))
const somebody = async (id: ID) => the(fine(await db.from('profiles').select('*').eq('id', id).maybeSingle()) as { id: ID; name: string; email: string; phone: string } | null, 'such person')

async function open(id: ID): Promise<Project> {
  await S().openProject(id)
  const p = S().project
  if (p?.id !== id) throw new Error('That build could not be opened.')
  return p
}
const change = (fn: (p: Project) => void): void => {
  const was = S().project
  S().mutate(fn)
  so(S().project !== was, 'Nothing could be changed on it.')
}
/** A picture that is on it is there to be seen. */
async function seen(p: Project): Promise<void> {
  const pic = p.photos?.[0]
  if (pic) so(await getPicture(pic.id), 'The photos did not come with it.')
}
const isPdf = async (b: Blob | undefined) => (await b?.slice(0, 5).text()) === '%PDF-'
/** The PDF of one that has been issued. */
async function printed(p: Project): Promise<void> {
  const c = the(p.certificates.find((x) => x.status === 'issued'), 'certificate')
  so(await isPdf((await makePdf(c, p))?.blob), 'The PDF could not be made.')
}
/** What another firm leaves with its work: a page of its own, as plain as such a page often is, for as much to be read off it as can be. */
async function theirCertificate(p: Project, by: string, on: string): Promise<{ name: string; data: Blob }> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF()
  doc.setFontSize(15).text('MINOR ELECTRICAL INSTALLATION WORKS CERTIFICATE', 15, 22)
  doc.setFontSize(10)
  const lines = ['Made up, to try this with', 'Certificate No: MW-2207', `Contractor: ${by}`, `Client: ${p.client.name}`, `Installation address: ${inOneLine(p.siteAddress, p.sitePostcode)}`, `Date of inspection: ${on.split('-').reverse().join('/')}`]
  lines.forEach((x, i) => doc.text(x, 15, 36 + i * 9))
  return { name: 'certificate.pdf', data: doc.output('blob') }
}

async function asks(who: ID, kind: AskKind, is: (r: Request) => unknown = () => true): Promise<Request> {
  await lookForRequests()
  // the oldest, where there are several: what was asked for while this was being tried comes after it
  const [r] = (useRequests.getState().list ?? []).filter((x) => x.customer_id === who && x.kind === kind && is(x)).sort((a, b) => a.created_at.localeCompare(b.created_at))
  return the(r as Request | undefined, 'request')
}
const asker = (r: Request) => the(useRequests.getState().people[r.customer_id], 'name of whoever asked for it')
/** What the page for asking sends, with the photos that go with it, or the certificate. */
async function send(kind: AskKind, x: Record<string, unknown>, files: { name: string; data: string | Blob }[] = []): Promise<ID> {
  const { id } = fine(await db.from('requests').insert({ details: '', place: '', done_by: '', done_on: null, days: [], priority: false, ...x, kind }).select('id').single()) as { id: ID }
  const all: { path: string; name: string; size: number }[] = []
  for (const f of files) {
    const blob = typeof f.data === 'string' ? await blobOf(f.data) : f.data
    const path = `requests/${id}/${uid()}${f.name.slice(f.name.lastIndexOf('.'))}`
    fine(await db.storage.from(FILES).upload(path, blob, { contentType: blob.type }))
    all.push({ path, name: f.name, size: blob.size })
  }
  if (all.length) fine(await db.from('requests').update({ files: all }).eq('id', id))
  if (kind !== 'add') fine(await db.rpc('send_request', { request: id }))
  await lookForRequests()
  return id
}

async function paper(kind: 'quote' | 'invoice', is: (x: PaperSent) => unknown = () => true): Promise<PaperSent> {
  await lookForPapers()
  return the(usePapers.getState().list?.find((x) => x.kind === kind && x.customer_email === me().email && is(x)), kind)
}
/** Opened as it would be printed, by whoever it was sent to. */
async function read(kind: 'quote' | 'invoice'): Promise<void> {
  const x = await paper(kind)
  so(await isPdf(await paperPdf(x)), 'It could not be opened.')
  await seePaper(x)
}

/** Signed, with what the check can put right by itself put right, and issued: as the page does it once there is nothing left on its list that has to be seen to. */
function issue(id: ID): void {
  const s = settingsOn(S().project!, S().settings)
  const cert = () => S().project!.certificates.find((c) => c.id === id)!
  const form = FORM[cert().formId]
  change((d) => {
    const c = d.certificates.find((x) => x.id === id)!
    for (const sec of form.sections) {
      if (sec.kind === 'checklist') for (const i of allItems(sec, c.data)) c.data[chkKey(sec.id, i.no)] ??= '✓'
      if (sec.kind === 'signatures') for (const r of sec.roles) if (!OPTIONAL_ROLES.has(r.id)) Object.assign(c.data, { [sigKey(r.id, 'name')]: me().name, [sigKey(r.id, 'position')]: 'Electrician', [sigKey(r.id, 'date')]: today(), [sigKey(r.id, 'signature')]: SIGNED })
    }
  })
  const put = quickFixes(form, cert(), S().project!, today()).data
  S().mutate((d) => void Object.assign(d.certificates.find((x) => x.id === id)!.data, put))
  const left = checkCertificate(form, cert(), S().project!, today(), s.company).filter((r) => r.level === 'error')
  if (left.length) throw new Error(`It cannot be issued yet. ${left.map((r) => r.text).join(' ')}`)
  change((d) => issueCert(d, id, s, form))
}
/** Sent, and in their account: as the page for sending one does it. One that is there already is brought up to date. */
async function sendQuote(at: { job: ID; paper: ID }, email: string): Promise<void> {
  const kind = 'quote' as const
  const it = () => the(papersOf(S().project!).find((q) => paperId(q) === at.paper), 'quote')
  const file = the(await makePaper(S().project!, it(), kind), 'PDF of the quote')
  await putPaper(S().project!, it(), kind, sumOf(S().project!, it()).total, email, file.blob)
  await changePaper(at, (q, d) => setQuoteStep(d, q, 'sent', sumOf(d, q), trade()))
}
/** A note about the job as a whole, shared with somebody in another company. */
async function shareNote(on: ID, text: string, email: string, name: string): Promise<void> {
  await open(on)
  let id: ID | undefined
  change((d) => (id = addNote(d, { text, on: { t: 'job' }, by: me().name }).id))
  await showTo({ kind: 'note', id: id! }, { email, name })
}
/** Said to the AI, and whatever it wants done is done by the app. */
async function tell(on: ID, words: string): Promise<void> {
  await open(on)
  const [{ send }, { useAi }, { lookForAi }] = await Promise.all([import('../ai/chat'), import('../ai/state'), import('../ai/ask')])
  const can = await lookForAi()
  so(can?.may, 'The AI is not there for them.')
  if (can?.why) throw new Error(can.said ?? 'The AI has stopped for them.')
  useAi.setState({ chat: undefined, said: [], draft: { words, pics: [] } })
  await send()
  const { trouble } = useAi.getState()
  if (trouble) throw new Error(trouble)
}
/** All that is said in the chat that is open, but for what was done. */
const aiSaid = async () => (await import('../ai/state')).useAi.getState().said.map((m) => m.words).join('\n')
/** Whatever is written to whoever runs the app. */
const feedback = (words: string) => sendFeedback({ kind: 'idea', words, place: 'Somewhere else', device: 'Tried out by itself', trouble: '', pics: [PIC] }).then((went) => so(went, 'It has not gone.'))
async function details(x: { name?: string; phone?: string }): Promise<void> {
  fine(await db.from('profiles').update({ name: me().name, phone: me().phone, ...x }).eq('id', me().id))
  await check()
}
/** Somebody who is not in the list to pick from. */
const NEW = { joined: false, id: null }
const newJob = (name: string, client: Party) => startJob({ ...noJob(), name, client, address: client.address, postcode: client.postcode })
const TONI: Party = { name: 'Toni Field', email: 'toni.field@example.com', phone: '01632 960 291', address: '9 Mill Lane\nWestbury', postcode: 'BA13 4YZ' }

const DOES: Record<string, () => unknown> = {
  // ───────── the creator ─────────
  'boss/invite': async () => {
    const got = await linkFor({ email: TONI.email, name: TONI.name, role: 'customer', free: false })
    so(got.kind === 'join' && got.link, 'There is no link to send them.')
    const { id } = the(fine(await db.from('profiles').select('id').eq('email', TONI.email).maybeSingle()) as { id: ID } | null, 'new customer')
    await ask('people', { do: 'change', id, name: TONI.name, email: TONI.email, phone: '01632 960 299', role: 'customer' })
  },
  'boss/free': async () => {
    for (const free of [false, true]) await ask('people', { do: 'free', firm: FIRMS.marsh, free })
    for (const what of ['remove', 'restore']) await ask('people', { do: what, firm: FIRMS.marsh })
  },
  'boss/access': async () => {
    for (const eproject of [false, true]) await ask('people', { do: 'access', id: WHO['let-in'], eproject })
  },
  'boss/prices': async () => {
    fine(await db.from('prices').update({ customer: 1200 }).eq('only_row', true))
    fine(await db.from('ai_settings').update({ customers: true }).eq('one', true))
  },
  'boss/ai-person': async () => {
    await say(WHO.staff, { off: ['certificates'] })
    const { open } = await rulesNow()
    await say(WHO.staff, { open: the(setModel(open, 'claude-opus-5-6', false), 'other Claude') })
    const them = await saidOfThem(WHO.staff)
    so(them.off.includes('certificates') && !them.open?.['claude-opus-5-6']?.length, 'It is not as it was put.')
  },
  'boss/ai-models': async () => {
    const { open } = await rulesNow()
    fine(await db.from('ai_settings').update({ open: the(setLevel(open, 'claude-opus-5-6', 'high', false), 'other way for it to think') }).eq('one', true))
    so(!(await rulesNow()).open['claude-opus-5-6'].includes('high'), 'It is as it was.')
  },
  'boss/credit': async () => void fine(await db.rpc('give_ai_credit', { firm: FIRMS.marsh, customer: null, pence: 2000, how: 'given', note: 'To begin with' })),
  'boss/theirs': async () => {
    await openTheirs({ id: FIRMS.reed, name: 'Reed Electrical' }, JOBS.weir)
    change((d) => void (d.notes = 'Changed by whoever runs the app.'))
  },
  'boss/package': async () => {
    const { email } = await somebody(WHO.customer)
    await ask('people', { do: 'package', email, name: 'Home care', covers: 'A test of the whole house every five years, and somebody out the same day if anything goes off.', pence: 1500, months: 60, next: day(60), includes: true })
  },
  'boss/end': async () => {
    const { id, name, covers, test_every_months: months, next_test: next } = await packOf(WHO.package)
    await ask('people', { do: 'edit-package', id, name, covers: `${covers} Lamps and batteries as well.`, months, next })
    await ask('people', { do: 'end-package', id })
    // there is no test of theirs to see to after that, and Home looks for it by itself only now and then
    await lookForDue(true)
  },
  'boss/tested': async () => {
    const pack = await packOf(WHO.package)
    await tested(pack, nextTest(pack, today()), (await somebody(WHO.package)).name, () => lookForDue(true))
  },
  'boss/days': async () => moveIt(await asks(WHO.customer, 'fault'), { offers: suits(3, 6, 8) }),
  'boss/yes': async () => {
    const r = await asks(WHO.home, 'work')
    const [s] = stillToCome(readSuits(r.days), today())
    await moveIt(r, { day: the(s, 'day').day, half: s.half })
  },
  'boss/quote': async () => {
    const r = await asks(WHO.home, 'work')
    await openTheirs(me().firm!, the(r.job_id, 'job'))
    let shown: ID[] = []
    // they are on it already where somebody has been to see where each of them goes
    S().mutate((d) => {
      bringWants(d, r.id, readWants(r.wants))
      shown = wishesOf(d).flatMap((w) => (w.ask === r.id ? [w.id] : []))
    })
    so(shown.length, 'What they showed is not on the build.')
    const at = the(await startPaper('quote', { job: r.job_id!, title: r.title, details: r.details, shown }), 'quote')
    const sum = sumOf(S().project!, papersOf(S().project!).find((q) => paperId(q) === at.paper)!)
    so(sum.total > 0, 'It comes to nothing.')
    so(!sum.unpriced, 'Something on it has no price.')
    await sendQuote(at, (await somebody(WHO.home)).email)
  },
  'boss/visit': async () => {
    const r = await asks(WHO.customer, 'add')
    await ask('people', { do: 'waive', request: r.id })
    await answerIt(await asks(WHO.customer, 'add'), 'visit', { visit: 4500, words: 'I shall have to see it before it goes on.' })
  },
  'boss/new-job': async () => {
    const p = await open(JOBS.half)
    const id = uid()
    const sockets = p.points.filter((x) => x.kind.startsWith('socket'))
    await putPicture('try-scene', PIC)
    for (const [i, words] of ['Change this one for a double with USB.', 'Test this one while you are there: it has been loose.'].entries())
      change((d) => addStep(d, id, light(d, { id: uid(), pic: 'try-scene', w: 1, h: 1, view: 'plan', marks: [], words }, [{ id: uid(), t: 'thing', on: { t: 'point', id: the(sockets[i], 'socket').id } }]), { by: me().name }))
    so(S().project!.explains?.find((e) => e.id === id)?.steps.length === 2, 'It does not have both of its scenes.')
  },
  'boss/take': async () => {
    await lookForOffers()
    const o = the(useAccount.getState().offers?.[0], 'build that was sent')
    await takeOffer(o)
    so(S().index.some((m) => m.id === o.id), 'It is not among their builds.')
  },
  'boss/share': async () => {
    const { id, email, name } = await somebody(WHO.package)
    await sendTo([JOBS.cafe], { id, email, name, kind: 'customer', joined: true }, defaultShare())
  },
  'boss/notes': async () => {
    await lookForShown()
    const x = the(useShown.getState().mine?.[0], 'note that was shared')
    await openShown(x, false)
    await dropShown(x)
    so(!useShown.getState().mine?.some((y) => y.id === x.id), 'It is still on the list.')
    await lookForShown(true)
    so(useShown.getState().every?.length, 'None of everybody’s notes are there.')
  },
  'boss/own': async () => {
    await lookForLibrary()
    const x = the(useLibrary.getState().asked?.[0], 'thing of somebody else’s that waits')
    const { useMade } = await import('../model/made')
    await the(useMade.getState().ways, 'library in the account').decide(x, true, 'Just what a narrow hall wants.')
    await lookForLibrary()
    so(!useLibrary.getState().asked?.length, 'It is still waiting.')
  },
  'boss/lesson': async () => {
    await lookForLessons(true)
    await until(() => useLessons.getState().ready, 'The lessons that come with the app have not come.')
    const { shelves } = await import('../learn/shelf')
    const { rows, ready } = useLessons.getState()
    await answerLessons([the(shelves(rows, ready, me().id).wait.find((x) => x.ready), 'lesson that waits')], true)
  },
  'boss/feedback': async () => {
    const f = the((await listFeedback()).find((x) => x.user_id === WHO.free), 'message')
    await sayFeedback(f.id, 'They will be.')
    await unsayFeedback(f.id, f.talk.length)
    await sayFeedback(f.id, 'They will be, from next week. Thank you.')
    await markFeedback(f.id, 'looking')
  },
  'boss/key': async () => {
    so(fine(await db.rpc('make_feedback_key')), 'No key was made.')
    fine(await db.rpc('stop_feedback_key'))
  },
  'boss/films': async () => void fine(await db.from('film_card').update({ shown: false }).eq('one', true)),

  // ───────── a company that pays ─────────
  'owner/job': async () => {
    the(await newJob('9 Mill Lane', TONI), 'new build')
    const [b] = S().project!.buildings
    change((d) => void addRoom(d, b.id, b.levels[0].id, [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 4 }, { x: 0, y: 4 }], 'living'))
  },
  'owner/photo': async () => {
    const p = await open(JOBS.weir)
    await putPicture('try-photo', PIC)
    change((d) => void addPhoto(d, { id: 'try-photo', w: 1, h: 1, on: { t: 'board', id: p.boards[0].id }, caption: 'Before anything was touched' }))
  },
  'owner/share': async () => {
    const { client } = await open(JOBS.weir)
    await sendTo([JOBS.weir], { ...NEW, email: client.email, name: client.name, kind: 'customer' }, defaultShare())
    await invite(client.email, client.name)
  },
  'owner/hand': async () => sendTo([JOBS.weir], { ...NEW, email: 'jo@marsh.example', name: 'Jo Marsh', kind: 'engineer' }, defaultShare()),
  'owner/cert': async () => {
    const p = await open(JOBS.weir)
    const c = newCertificate('eic', p, settingsOn(p, S().settings))
    Object.assign(c.data, measuredAll(c.data), { workType: 'New installation', extent: 'The whole house.', nextInspection: '10 years' })
    change((d) => void d.certificates.push(c))
    issue(c.id)
    await printed(S().project!)
  },
  'owner/again': async () => {
    const p = await open(JOBS.weir)
    const was = the(p.certificates.find((c) => c.status === 'issued'), 'certificate that has been issued')
    change((d) => void amendCert(d, was.id))
    so(JSON.stringify(S().project!.certificates.find((c) => c.id === was.id)) === JSON.stringify(was), 'What was issued has been changed.')
  },
  'owner/board': async () => {
    const p = await open(JOBS.weir)
    const c = the(p.certificates.find((x) => x.replaces), 'new version of a certificate')
    await putPicture('try-board', PIC)
    const photos = [{ id: 'try-board', w: 1600, h: 1200 }]
    change((d) => void addPhoto(d, { ...photos[0], on: { t: 'job' }, caption: 'For the circuit details' }))
    const id = await sendBoard(p.id, c.id, { board: '', photos, parts: [], words: '' }, [await blobOf(PIC)], () => {})
    await wait(2600)
    const now = await ask<BoardRow>('board', { do: 'look', id })
    const got = tidyRead(now.found, photos)
    so(now.status === 'done' && got?.lines.length, 'Nothing was read.')
    change((d) => {
      const x = d.certificates.find((y) => y.id === c.id)!.data
      x.boards = putOn(x, { called: 'DB2', lines: got!.lines.map((l) => l.row), board: got!.board, over: false }).boards
    })
    await putAway(id)
  },
  'owner/add': async () => {
    await ask('billing', { do: 'add-engineer', email: 'max@reed.example', name: 'Max Reed' })
    await check()
  },
  'owner/off': async () => {
    for (const on of [false, true]) await ask('billing', { do: 'engineer', id: WHO.staff, on })
    await check()
  },
  'owner/card': async () => {
    await card('stop')
    so(me().membership?.ending, 'The app does not say that it is going to end.')
    await card('carry on')
  },
  'owner/refused': async () => {
    await card('refused')
    so(me().may, 'The app is shut to them, and should not be yet.')
    await newCard('pays')
    so(me().membership?.status === 'active', 'It is still to be paid.')
  },
  'owner/change': async () => {
    await newCard('another')
    so(me().membership?.card?.last4 === CARDS.another.last4, 'It is the same card as before.')
  },
  'owner/ai-paid': async () => {
    const was = await spent()
    await tell(JOBS.weir, 'What is still to be done on this build?')
    const now = await spent()
    so(was.kind === 'pays' && now.kind === 'pays' && now.paid!.length === was.paid!.length + 1, 'Nothing has been taken for it.')
    so((await aiSaid()).includes('has been taken from your card'), 'The chat does not say that it has been.')
  },
  'owner/ai-week': async () => {
    const week = async (pence: number) => {
      fine(await db.rpc('set_ai_week', { pence }))
      return (await import('../ai/ask')).lookForAi()
    }
    so((await week(100))?.why === 'week', 'It has not stopped.')
    so(!(await week(2000))?.why, 'It has not carried on.')
  },
  'owner/details': () => details({ phone: '01632 960 148' }),
  'owner/company': () => S().setSettings((s) => void (s.company.phone = '01632 960 149')),
  'owner/email': async () => {
    const { error } = await db.auth.updateUser({ email: 'sam.reed@reed.example' })
    if (error) throw error
    await check()
    so(me().email === 'sam.reed@reed.example', 'The app still goes by the old one.')
    const { error: no } = await db.auth.updateUser({ password: 'something longer' })
    if (no) throw no
  },

  // ───────── somebody who works for it ─────────
  'staff/theirs': async () => {
    const known: readonly string[] = Object.values(JOBS)
    await open(the(S().index.find((m) => !known.includes(m.id)), 'build that Sam has started').id)
    change((d) => void addNote(d, { text: 'The meter is in the garage.', on: { t: 'job' }, by: me().name }))
  },
  'staff/assets': async () => {
    await open(JOBS.park)
    change((d) => addTest(the(d.assets.find(onRegister), 'line on the register'), { date: today(), cls: 'I', visual: true, earthOhm: 0.08, irMOhm: 199, fuse: '13', result: 'pass', by: me().name, note: '' }, 12))
  },
  'staff/furnish': async () => {
    const p = await open(JOBS.weir)
    const [{ furnishing, putIn, roomsOf }] = await Promise.all([import('../model/furnish'), loadShelf()])
    const { planned } = furnishing(p, p.buildings.flatMap((b) => roomsOf(b)))
    so(planned.length > 10, 'There is next to nothing to furnish it with.')
    change((d) => void putIn(d, planned))
  },
  'staff/pat': async () => {
    const p = await open(JOBS.weir)
    const { list } = patRound(p)
    const [a, b] = [the(list[0], 'appliance'), the(list[1], 'second appliance')]
    change((d) => {
      const { rec, months } = startPat(d, a, me().name)
      const cls = rec.cls === 'I' ? { earthOhm: 0.08 } : {}
      keepTest(d, a.id, patRecord(a, { ...rec, ...cls, irMOhm: 299, visual: true }, 'pass'), months, a.elec)
      missTest(the(d.assets.find((x) => x.id === b.id), 'second appliance'), 'In use')
    })
    so(patRound(S().project!).done > patRound(p).done, 'The round has got no further.')
  },
  'staff/glass': async () => {
    const p = await open(JOBS.weir)
    const { addConservatory, USUAL } = await import('../model/conservatory')
    // against whichever outside wall there is the room in front of
    change((d) => {
      const [b] = d.buildings
      const [l] = b.levels
      const tries = l.rooms.flatMap((r) => r.poly.map((q, i) => ({ x: (q.x + r.poly[(i + 1) % r.poly.length].x) / 2, y: (q.y + r.poly[(i + 1) % r.poly.length].y) / 2 })))
      tries.some((at) => typeof addConservatory(d, { buildingId: b.id, levelId: l.id, at }, USUAL) !== 'string')
    })
    so(S().project!.buildings[0].levels[0].rooms.length > p.buildings[0].levels[0].rooms.length, 'There was no wall that it would go against.')
  },
  'staff/own': async () => {
    await loadShelf()
    const sofa = the([...shelfNow().values()].find((x) => /^Sofa, two/.test(x.name)), 'sofa in the library')
    const [{ comesTo, likeIt }, { keepMine }] = await Promise.all([import('../model/makeown'), import('../model/made')])
    const { thing, wrong } = comesTo({ ...likeIt(sofa), name: 'Sofa for the hall', size: { w: 1.4, d: 0.8, ht: 0.8 } })
    if (!thing) throw new Error(wrong.join(' '))
    keepMine(thing)
    await lookForLibrary()
    await offerThing(thing.id)
  },
  'staff/quick': async () => {
    const p = await open(JOBS.weir)
    const { putUsual } = await import('../certs/usualIn')
    const c = newCertificate('meiwc', p, settingsOn(p, S().settings))
    putUsual(FORM[c.formId], c)
    Object.assign(c.data, measuredAll(c.data), { extent: 'One double socket added in the front bedroom, as a spur from the ring.' })
    change((d) => void d.certificates.push(c))
    issue(c.id)
    await printed(S().project!)
  },
  'staff/progress': async () => {
    await open(JOBS.weir)
    change((d) => {
      const { stages } = startProgress(d, 'install')
      logDay(d, { date: today(), engineer: me().name, hours: 7.5, people: 1, notes: 'The floors are up, and the old wiring is out.', holdUps: '', stages: { [stages[0].id]: 60 } })
    })
  },
  'staff/note': () => shareNote(JOBS.weir, 'The main fuse is an old one. Have it changed before the board goes in.', 'alex@carter.example', 'Alex Carter'),
  'staff/no-pay': () => turnedDown(() => toPay({ do: 'start' }), 'Your membership is paid by whoever set up your company’s account.'),
  'staff/feedback': () => feedback('A list of what is left to do on every build at once would save a lot of looking.'),

  // ───────── a company let in free ─────────
  'free/no': async () => {
    await lookForOffers()
    await answerOffer(the(useAccount.getState().offers?.find((o) => o.by_email !== 'sam@reed.example'), 'build from Alex'), false)
  },
  'free/take': async () => {
    await lookForOffers()
    const o = the(useAccount.getState().offers?.[0], 'build from Sam')
    await takeOffer(o)
    so(S().index.some((m) => m.id === o.id), 'It is not among their builds.')
  },
  'free/hand-back': async () => {
    await hand([JOBS.walk], { email: 'alex@carter.example', name: 'Alex Carter' })
    await takeBack(the((await sentOf(JOBS.walk))[0], 'build that is waiting').id)
  },
  'free/note': async () => {
    await shareNote(JOBS.walk, 'The loft hatch sticks. Push it from the hinge side.', 'alex@carter.example', 'Alex Carter')
    await stopShowing(the(useShown.getState().sent?.find((x) => x.job_id === JOBS.walk), 'note that has been shared'))
  },
  'free/steps': async () => {
    await lookForShown()
    await openShown(the(useShown.getState().mine?.find((x) => x.kind === 'steps'), 'job that has been shared'), false)
    so(S().project?.explains?.some((e) => e.steps.length > 1), 'What there is to do is not there.')
  },
  'free/customer': async () => {
    const { client } = await open(JOBS.walk)
    await invite(client.email, client.name)
  },
  'free/ask': () => tell(JOBS.walk, 'What is still to be done on this build?'),
  'free/answer': async () => {
    const f: FeedbackItem = the((await listFeedback()).find((x) => x.talk.at(-1)?.by === 'creator'), 'answer from Alex')
    await sayFeedback(f.id, 'That would be a help. Thank you.')
  },

  // ───────── one that has not paid ─────────
  'unpaid/look': async () => {
    const p = await open(JOBS.nina)
    S().mutate((d) => void (d.notes = 'Changed'))
    so(S().project === p, 'It could be changed.')
    const n = S().index.length
    await newJob('Not to be made', TONI)
    so(S().index.length === n, 'A build could be made.')
  },
  'unpaid/back': () => pay({ do: 'start' }, false),
  'unpaid/pay': async () => {
    await pay({ do: 'start' })
    so(me().may && !S().locked, 'It is paid for, and still shut.')
  },
  'unpaid/ai': async () => {
    await ask('billing', { do: 'ai-yes' })
    const now = await spent()
    so(now.kind === 'pays' && now.card_on, 'It has not been started.')
  },
  'unpaid/job': () => newJob('9 Mill Lane', TONI).then((x) => the(x, 'new build')),
  'unpaid/stopped': async () => {
    await card('stopped')
    so(S().locked, 'It has stopped, and builds can still be changed.')
    so(S().index.length, 'Their builds are not there to look at.')
  },

  // ───────── a customer who pays ─────────
  'customer/day': async () => {
    const r = await asks(me().id, 'fault')
    await chooseDay(r, the(stillToCome(readSuits(r.offers), today())[0], 'day on offer'))
  },
  'customer/other-days': async () => otherDays(await asks(me().id, 'fault'), suits(12, 14), 'We are away until then.'),
  'customer/ask': async () => {
    const to = await electrician()
    await send('work', { firm_id: to, title: 'A socket for the freezer', details: 'In the garage, where the photo shows.', place: 'Garage', days: suits(5) }, [PHOTO])
  },
  'customer/by-others': async () => pay({ do: 'request', id: await send('add', { copy_id: await theirBuild(), title: 'A new shower', details: 'Put in by whoever did the bathroom.', done_by: 'Another firm' }) }, false),
  'customer/take-back': async () => {
    const r = await asks(me().id, 'work', (x) => x.status === 'sent')
    fine(await db.from('requests').update({ details: 'One that comes on by itself, but not in the day.' }).eq('id', r.id))
    const files = filesOf(r)
    if (files.length) await db.storage.from(FILES).remove(files)
    fine(await db.from('requests').delete().eq('id', r.id))
    await lookForRequests()
  },
  'customer/invoice': () => read('invoice'),
  'customer/package': () => toPay({ do: 'package' }),
  'customer/details': () => details({ phone: '01632 960 238' }),
  'customer/feedback': async () => {
    await feedback('It would be good to see how old each light is.')
    const all = await listFeedback()
    const { id, kind, place } = the(all.find((x) => !x.talk.length), 'message that has just gone')
    await changeFeedback(id, { kind, place, words: 'It would be good to see how old each light is, and what lamp it takes.' })
    await deleteFeedback(the(all.find((x) => x.talk.some((y) => y.by === 'creator')), 'message that has been answered'))
  },
  'customer/stop': async () => {
    await card('stop')
    so(me().membership?.ending && me().may, 'Everything should be there until the end of what is paid for.')
  },

  // ───────── one with a package ─────────
  'package/see': async () => {
    await syncCopies()
    const row = fine(await db.from('copies').select('id').eq('job_id', JOBS.cafe).maybeSingle()) as { id: ID } | null
    const p = await open(the(row, 'café in their account').id)
    so(p.shared && p.circuits.length, 'There is nothing on it.')
    await printed(p)
  },
  'package/test': async () => send('test', { firm_id: await electrician(), title: 'A test for the flat over the café', days: suits(20) }),
  'package/date': async () => {
    const pack = fine(await db.from('packages').select('*').eq('status', 'active').single()) as Pack
    so(pack.next_test && pack.next_test > day(30), 'It is still the old day.')
  },
  'package/still': async () => {
    const old = await paper('quote', (x) => !x.answer && x.until && x.until < today())
    await send('work', { firm_id: old.firm_id, title: `Does quote ${old.number} still stand?`, details: old.title })
  },

  // ───────── one let in free, with a quote ─────────
  'let-in/quote': () => read('quote'),
  'let-in/no': async () => {
    await answerPaper(await paper('quote'), 'no')
    await answerPaper(await paper('quote'), null)
  },
  'let-in/accept': async () => answerPaper(await paper('quote'), 'yes'),

  // ───────── one who has not paid ─────────
  'not-paid/waiting': async () => {
    const list = fine(await db.rpc('waiting')) as unknown[]
    so(list.length === 2 && !S().index.length, 'There should be two builds waiting, and none of them open.')
  },
  'not-paid/quote': () => read('quote'),
  'not-paid/answer': async () => answerPaper(await paper('quote'), 'yes'),
  'not-paid/ask': async () => send('work', { firm_id: await electrician(), title: 'A light over the back step', place: '14 Orchard Close', days: suits(7) }),
  'not-paid/back': () => pay({ do: 'start' }, false),
  'not-paid/pay': async () => {
    await pay({ do: 'start' })
    so(me().may, 'It is paid for, and still shut.')
  },
  'not-paid/build': async () => {
    await syncCopies()
    so(S().index.length === 2, 'Both builds should be there.')
    const p = await open(the(S().index.find((m) => m.name === '14 Orchard Close'), 'house').id)
    so(p.shared && p.circuits.length, 'There is nothing on it.')
    await seen(p)
  },
  'not-paid/package': () => toPay({ do: 'package' }),

  // ───────── one who has only been asked ─────────
  'asked/join': async () => {
    const { error } = await db.auth.updateUser({ password: 'something long' })
    if (error) throw error
    fine(await db.from('profiles').update({ name: me().name }).eq('id', me().id))
    fine(await db.rpc('agree'))
    // as the page itself does once they have pressed Start
    useAccount.setState({ phase: 'in' })
    await check()
    so(me().agreed && me().may, 'They have joined, and are not let in.')
  },
  'asked/quote': () => read('quote'),
  'asked/answer': async () => answerPaper(await paper('quote'), 'yes'),

  // ───────── the clients from the films ─────────
  'home/look': async () => {
    const p = await open(COPIES.home)
    so(p.shared && p.buildings.length > 1 && p.circuits.length, 'There is nothing to look round.')
    await seen(p)
  },
  'home/cert': async () => printed(await open(COPIES.home)),
  'home/photos': async () => {
    const p = await open(COPIES.home)
    await seen(p)
    so(p.photos?.length && p.photos.every((x) => x.caption), 'The photos do not say what they are of.')
    so(p.notebook?.length, 'Nothing has been written down for them.')
    so(p.circuits.some((c) => c.test.zs !== undefined), 'There are no readings.')
  },
  'home/want': async () => {
    const p = await open(COPIES.home)
    const room = p.buildings[0].levels[0]
    let id: ID | undefined
    // a customer can put nothing else on it
    S().propose((d) => void (id = addWish(d, { kind: 'socket-out', buildingId: p.buildings[0].id, levelId: room.id, x: 0.6, y: 7, h: 0.5, angle: Math.PI / 2, words: 'For the mower' }).id))
    const wants = [wantOf(S().project!, S().project!.wishes!.find((w) => w.id === id)!)]
    await send('work', { copy_id: p.id, title: wantTitle(wants), wants, days: suits(6, 9) })
  },
  'home/explain': async () => {
    const p = await open(COPIES.home)
    const pic = 'try-step'
    await putPicture(pic, PIC)
    const told = { id: uid(), name: 'The gate at the side', created: new Date().toISOString(), steps: [{ id: uid(), pic, w: 1, h: 1, view: 'photo' as const, marks: [], words: 'A light here, that comes on as somebody walks up.' }] }
    const id = await send('work', { copy_id: p.id, title: told.name, explain: asSent(told), days: suits(9) })
    await sendPictures(id, told)
  },
  'home/accept': async () => answerPaper(await paper('quote', (x) => x.answer === null && x.sent_at > day(0)), 'yes'),
  'home/booked': async () => {
    const r = await asks(me().id, 'work', (x) => x.status === 'accepted')
    so(r.day, 'There is no day on it.')
  },

  'trade/wire': async () => {
    const p = await open(JOBS.half)
    const [b] = p.buildings
    const [room] = b.levels[0].rooms
    let on: ID | undefined
    change((d) => (on = placeAuto(d, 'light', { buildingId: b.id, levelId: b.levels[0].id, x: room.poly[0].x + 1, y: room.poly[0].y + 1, h: 2.4, angle: 0 }).circuitId))
    so(on, 'It was put on no circuit.')
  },
  'trade/test': async () => {
    await open(JOBS.half)
    change((d) => {
      Object.assign(d.supply, { polarityConfirmed: true, earthChecked: true, bondChecked: true })
      fillReadings(d, undefined, today(), (c) => c.test.zs === undefined)
    })
  },
  'trade/fault': async () => {
    await open(JOBS.half)
    change((d) => void addObservation(d, { code: 'C3', text: 'No label at the meter for the second board.', where: 'Garage' }))
  },
  'trade/fine': async () => {
    const p = await open(JOBS.half)
    const [{ tickFaults }, { siteFaults }] = await Promise.all([import('../features/answer'), import('../elec/faults')])
    const f = the(siteFaults(p)[0], 'thing that does not look right')
    change((d) => tickFaults(d, [f], me().name, 'It is on a circuit of its own, and has been checked on site.'))
    so(!siteFaults(S().project!).some((x) => x.key === f.key), 'It is still in the list.')
  },
  'trade/progress': async () => {
    const { stages } = (await open(JOBS.half)).progress!
    change((d) => void logDay(d, { date: today(), engineer: me().name, hours: 8, people: 2, notes: 'The shower is on and tested, and the garage board is up.', holdUps: '', stages: { [stages[2].id]: 90 } }))
  },
  'trade/cert': async () => {
    const p = await open(JOBS.half)
    const c = the(p.certificates.find((x) => x.status !== 'issued'), 'certificate that has been begun')
    // what has been tested since it was begun goes on it first
    S().mutate((d) => {
      const x = d.certificates.find((y) => y.id === c.id)!
      const s = settingsOn(d, S().settings)
      catchUp(planPull(FORM[c.formId], x, d, s), x, FORM[c.formId], d, s)
      Object.assign(x.data, measuredAll(x.data))
    })
    issue(c.id)
  },
  'trade/ask': async () => {
    const n = (await open(JOBS.half)).points.length
    await tell(JOBS.half, 'Put a double socket in the study')
    so(S().project!.points.length > n, 'There is nothing new on the drawing.')
  },
  'trade/quote': async () => {
    const at = the(await startPaper('quote', { who: TONI, title: 'Two more sockets', lines: ['Two double sockets in the front room'] }), 'quote')
    await changePaper(at, (q) => void (q.lines[0].price = 180))
    const q = papersOf(S().project!).find((x) => paperId(x) === at.paper)!
    so(await makePaper(S().project!, q, 'quote'), 'The PDF of it could not be made.')
    await changePaper(at, (x, d) => setQuoteStep(d, x, 'sent', sumOf(d, x), trade()))
  },
  'trade/again': async () => {
    const known: readonly string[] = Object.values(JOBS)
    let at: { job: ID; paper: ID } | undefined
    for (const m of S().index.filter((x) => !known.includes(x.id))) {
      const q = papersOf(await open(m.id)).find((x) => quoteStep(x) === 'sent')
      if (q) at = { job: m.id, paper: paperId(q) }
    }
    const quote = the(at, 'quote for somebody new')
    const { email } = (await open(quote.job)).client
    await sendQuote(quote, email)
    await changePaper(quote, (q) => void (q.lines[0].price = 240))
    await sendQuote(quote, email)
    const has = sentFor(usePapers.getState().list, S().project!, quote.paper, 'quote')
    so(has.length === 1 && has[0].total_pence === Math.round(sumOf(S().project!, papersOf(S().project!).find((x) => paperId(x) === quote.paper)!).total * 100), 'They should have the one, at the new price.')
    await takeBackPaper(has[0])
  },
  'trade/answer': async () => {
    await lookForPapers()
    const p = await open(JOBS.church)
    await until(() => papersOf(S().project ?? p).some((q) => quoteStep(q) === 'accepted'), 'Their answer has not come through to the build.')
  },
  'trade/invoice': async () => {
    const p = await open(JOBS.church)
    const at = { job: p.id, paper: paperId(the(papersOf(p).find((q) => quoteStep(q) === 'accepted' && !q.invoice), 'quote that was accepted')) }
    await makeInvoiceOf(at)
    for (const step of ['sent', 'paid'] as const) await invoiceIs({ ...at, kind: 'invoice' }, '', step)
  },
  'trade/job': async () => {
    const r = await asks(WHO.customer, 'fault')
    const { name, email, phone } = asker(r)
    const made = the(await newJob(r.title, { name, email, phone, address: '', postcode: '' }), 'new build')
    await allUp([made.id])
    await moveIt(r, { job: made.id, name: made.name })
  },
  'trade/no': async () => {
    await lookForRequests()
    const is = (id: ID) => useRequests.getState().list?.find((x) => x.id === id)
    const r = the(useRequests.getState().list?.find((x) => x.status === 'sent' && x.kind !== 'add' && x.firm_id === me().firm!.id), 'request that is waiting')
    await answerIt(r, 'declined', { words: 'We cannot get to it before the spring.' })
    await lookForRequests()
    so(is(r.id)?.status === 'declined', 'They have not been told no.')
    await answerIt(r, 'sent')
  },
  'trade/by-others': async () => {
    const r = await asks(WHO.work, 'add')
    await answerIt(r, 'accepted', { words: 'That is all in order.' })
    const job = the(r.job_id, 'job')
    const [file] = r.files
    const pdf = fine(await db.storage.from(FILES).download(the(file, 'certificate with it').path))!
    await open(job)
    const got = await bringIn([{ key: uid(), name: file.name, pdf: { blob: pdf, pages: 1, mark: markOf(new Uint8Array(await pdf.arrayBuffer())), read: false }, said: { ...noDetails(), by: r.done_by, issued: r.done_on ?? '' }, job }])
    so(got.done.length, 'The certificate did not go on the build.')
    await give([job], asker(r).email)
    await moveIt(r, { done: true })
  },
  'trade/lesson': async () => {
    await lookForLessons(true)
    const { rows, done } = useLessons.getState()
    const x = the(rows?.find((r) => r.state === 'used' && !done[r.id]), 'lesson that is not ticked off')
    const { lesson } = readLesson({ ...(x.data as Written), id: x.id, sort: (x.data as { sort: Sort }).sort })
    // each question has the answer that is right among those that there are to press, and says why
    for (const { ask: q } of the(lesson, 'lesson that can be read').slides) if (q) so(q.answers[q.right - 1] && q.why, 'A question in it has no right answer.')
    await doneLesson(x.id, x.v)
  },
  'trade/steps': async () => {
    const e = the((await open(JOBS.half)).explains?.find((x) => x.name === 'Two sockets to move'), 'job to share')
    // it is done for them before they go through it as Jo, so it has a picture that is worth looking at: the same wall once more
    const { pic, w, h, view } = e.steps[0]
    await putPicture('try-explained', (await getPicture(pic)) ?? PIC)
    change((d) => addStep(d, e.id, { id: uid(), pic: 'try-explained', w, h, view, marks: [], words: 'Fill the old holes once the boxes are out.' }, { by: me().name }))
    await showTo({ kind: 'steps', id: e.id }, { email: 'jo@marsh.example', name: 'Jo Marsh' })
  },
  'trade/done': async () => {
    const r = await asks(WHO.package, 'test', (x) => x.status === 'accepted')
    for (const done of [true, false, true]) await moveIt(r, { done })
  },
  'trade/keep': async () => moveIt(await asks(WHO.customer, 'fault'), { stay: true }),
  'trade/stop': async () => {
    const [c] = await copiesOf(JOBS.workshop)
    await give([JOBS.workshop], the(c, 'copy').customer_email, { ...defaultShare(), photos: false })
    await stopSharing(c)
  },

  'site/plots': async () => {
    const p = await open(COPIES.site)
    so(p.shared && p.buildings.length > 8, 'The plots are not all there.')
    await seen(p)
  },
  'site/cert': async () => {
    const p = await open(COPIES.site)
    so(p.certificates.length === 9, 'There should be one for each plot, and one for the road.')
    await printed(p)
  },
  'site/due': async () => {
    const p = await open(COPIES.site)
    const list = p.assets.filter(onRegister)
    so(list.length && list.every((a) => a.nextDue), 'Something on the register has no day that it is due.')
  },
  'site/progress': async () => {
    const { progress } = await open(COPIES.site)
    so(progress?.days.length && progress.days.every((d) => d.notes), 'The days are not there.')
  },
  'site/ai-refused': async () => {
    await tell(COPIES.site, 'What is each fuse for?')
    const was = await spent()
    so(was.kind === 'pays' && was.stuck && was.why === 'card', 'Nothing has been refused.')
    so((await aiSaid()).includes('could not be taken from your card'), 'The chat does not say that it has been.')
    await newCard('pays')
    const now = await spent()
    so(now.kind === 'pays' && !now.stuck && !now.why, 'It has not been paid with the other.')
  },
  'site/ask': async () => send('work', { copy_id: COPIES.site, title: 'A second light by the gate of plot 3', place: 'Plot 3', days: suits(8) }),

  'work/find': async () => {
    await syncCopies()
    so(S().index.length === 12, 'All twelve places should be there.')
    const p = await open(the(S().index.find((m) => m.name.includes('Quay')), 'place by the quay').id)
    so(p.certificates.length, 'There is no report on it.')
  },
  'work/cert': async () => printed(await open(COPIES.work)),
  'work/test': async () => send('test', { copy_id: the(S().index.find((m) => m.name.includes('Quay')), 'place by the quay').id, title: 'The five-year test', days: suits(15, 17) }),
  'work/by-others': async () => {
    const [by, on] = ['Fernhill Electrical', day(-9)]
    const pdf = await theirCertificate(await open(COPIES.work), by, on)
    await pay({ do: 'request', id: await send('add', { copy_id: COPIES.work, title: 'A heater over the front door', details: 'Put in by whoever did the doors.', done_by: by, done_on: on }, [pdf]) })
  },
}

/** The package that somebody has taken. */
async function packOf(who: ID): Promise<Pack> {
  const { email } = await somebody(who)
  return fine(await db.from('packages').select('*').eq('customer_email', email).eq('status', 'active').single()) as Pack
}

/** Whoever a customer asks when they have not said. */
async function electrician(): Promise<ID> {
  await lookForElectricians()
  return the(useElectricians.getState().list?.[0]?.id, 'electrician')
}
/** One of the builds that a customer has. */
async function theirBuild(): Promise<ID> {
  await syncCopies()
  return the(S().index.find((m) => m.sharedBy), 'build of theirs').id
}

/** Do one of them, as whoever it is for. With nobody made up there it would be the creator's own that it is done to, so it is not done at all. */
export async function does(id: string): Promise<void> {
  if (!isAside() || !useAccount.getState().me?.madeUp || useTry.getState().on !== id.split('/')[0]) throw new Error('The one who does that is not there.')
  await DOES[id]()
}
