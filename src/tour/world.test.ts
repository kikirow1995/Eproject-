// The world that the demos are played in: that whoever is made up for one can do there what the app asks for, by the rules
// of the real account, and that the person's own account and jobs are as they were when it is over.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))

import { ask, check, db } from '../account/api'
import { lookForDue, useDue } from '../account/packs'
import { answerPaper, paperPdf, putPaper, takeBackPaper, usePapers } from '../account/papers'
import { lookAtPeople, usePeople } from '../account/people'
import { wishesOn } from '../model/placing'
import { bringWants, readWants, sayLine, wantLines, wishesOf } from '../model/wishes'
import { answerIt, lookForElectricians, lookForRequests, moveIt, useElectricians, useRequests } from '../account/requests'
import { answersInStep, buildFor, seeOffer } from '../account/proposing'
import { contacts, copiesOf, give, sendTo, stopSharing, takeOffer } from '../account/share'
import { listFeedback, markFeedback, sendFeedback } from '../account/feedback'
import { type Standing, useAccount } from '../account/state'
import { useTested } from '../account/tested'
import { lookForShown, openEvery, openShown, showTo, stopShowing, useShown, whoHas } from '../account/shown'
import { countShown, lookForOffers } from '../account/sync'
import { loadShelf } from '../model/library'
import { useMade } from '../model/made'
import { addNote } from '../model/notes'
import { newProject } from '../model/ops'
import { readThing } from '../model/readthing'
import { defaultShare } from '../model/share'
import { readOnly, useStore, stepAside, type Aside } from '../model/store'
import { toDo } from '../model/today'
import type { Project } from '../model/types'
import { who } from '../platform/who'
import { day } from './firm'
import { makeWorld, type World } from './world'

const S = () => useStore.getState()
const A = () => useAccount.getState()
const ME: Standing = { id: 'own', role: 'creator', email: 'own@example.com', name: 'Own Person', phone: '', status: 'active', agreed: true, free: true, may: true, firm: { id: 'own-firm', name: 'Own firm', owner: true, company: {} }, membership: null }
const open = async (name: string): Promise<Project> => {
  await S().openProject(S().index.find((m) => m.name === name)!.id)
  return S().project!
}

let table: Aside
let world: World
beforeEach(async () => {
  await S().init()
  useAccount.setState({ me: ME, phase: 'in', sync: 'waiting', asks: 7, told: 3 })
  useTested.setState({ 'own-cert': '2031-05-01' }, true)
  if (!S().index.length) await S().importProject(newProject('Own job'))
  world = await makeWorld()
  table = await stepAside()
})
afterEach(async () => {
  table.clear()
  world.gone()
  await table.back()
})

describe('the electrician’s demo', () => {
  beforeEach(() => world.reset('creator', false))

  it('has a company with things to do, and jobs, files and prices', () => {
    expect(A().me).toMatchObject({ name: 'Alex Carter', role: 'creator', may: true, firm: { name: 'Carter Electrical', owner: true } })
    expect(S().index.map((m) => m.name)).toEqual(['8 Orchard Road', 'Workshop, Low Farm', '3 Mill Lane', 'The Corner Café', '22 High Street', '14 Church Street'])
    expect(toDo(S().index, S().settings.filing!, day(0), [])).toHaveLength(6)
    expect([A().asks, A().offers?.length, A().told]).toEqual([2, 1, 1])
    expect(who()).toBe(A().me!.id)
  })

  it('has everybody on its page of people, and what they pay', async () => {
    await lookAtPeople()
    const { all } = usePeople.getState()
    expect(all!.people).toHaveLength(9)
    expect(all!.firms.map((f) => f.name)).toEqual(expect.arrayContaining(['Carter Electrical', 'Marsh & Co', 'Reed Electrical']))
    expect(all!.jobs).toHaveLength(8)
    await lookForDue(true)
    expect(useDue.getState().tests).toHaveLength(1)
    expect(useDue.getState().noWayIn).toEqual([])
  })

  it('lets somebody in, for nothing or to pay, and takes them off again', async () => {
    const got = await ask<{ link?: string }>('people', { do: 'invite', role: 'customer', email: 'New@Example.com', name: 'New Person', free: true, link: true })
    expect(got.link).toContain('example.com')
    await lookAtPeople()
    const p = usePeople.getState().all!.people.find((x) => x.email === 'new@example.com')!
    expect(p).toMatchObject({ free: true, role: 'customer', name: 'New Person' })
    await ask('people', { do: 'free', id: p.id, free: false })
    await ask('people', { do: 'remove', id: p.id })
    await lookAtPeople()
    expect(usePeople.getState().all!.people.find((x) => x.id === p.id)).toMatchObject({ free: false, status: 'removed' })
    await expect(ask('people', { do: 'invite', role: 'customer', email: 'pat.lowe@example.com', name: 'Pat', free: true })).rejects.toThrow('already an account')
  })

  it('shares a job with its customer, who then has it, and stops', async () => {
    const p = await open('8 Orchard Road')
    expect(await copiesOf(p.id)).toEqual([])
    await give([p.id], 'pat.lowe@example.com')
    const [c] = await copiesOf(p.id)
    expect(c).toMatchObject({ customer_email: 'pat.lowe@example.com' })
    const { data } = await db.from('copies').select('data').eq('id', c.id).single()
    expect(data!.data.shared.by.name).toBe('Carter Electrical')
    expect(data!.data.quote).toBeUndefined()
    await stopSharing(c)
    expect(await copiesOf(p.id)).toEqual([])
    expect((await contacts()).map((x) => x.name)).toEqual(expect.arrayContaining(['Pat Lowe', 'Robin Shaw', 'Jo Marsh', 'Morgan Price']))
  })

  it('gives somebody new a link to join with, and somebody who has joined the words to tell them', async () => {
    const p = await open('14 Church Street')
    const terry = { name: 'Terry New', email: 'terry@example.com', joined: null, id: null }
    const sent = await sendTo([p.id], { ...terry, kind: 'customer', free: true }, defaultShare())
    expect(sent.link).toMatchObject({ kind: 'join', name: 'Terry New', role: 'customer', free: true })
    expect((await copiesOf(p.id)).find((c) => c.customer_email === 'terry@example.com')?.to_name).toBe('Terry New')
    expect((await sendTo([p.id], { ...terry, email: 'new@example.com', kind: 'engineer', free: false, company: 'New Electrical' }, defaultShare())).link).toMatchObject({ kind: 'join', role: 'engineer', free: false })
    const pat = (await contacts()).find((c) => c.kind === 'customer' && c.joined)!
    const told = await sendTo([p.id], { ...pat, free: undefined }, defaultShare())
    expect([told.link, told.tell]).toEqual([undefined, expect.stringContaining('14 Church Street')])
  })
  it('puts a quote in an account and takes it back', async () => {
    const before = usePapers.getState().list!.length
    expect(before).toBe(4)
    const p = await open('14 Church Street')
    await putPaper(p, p.quote!, 'quote', 474, 'ali.khan@example.com', new Blob(['%PDF'], { type: 'application/pdf' }))
    const [x] = usePapers.getState().list!
    expect(x).toMatchObject({ customer_email: 'ali.khan@example.com', total_pence: 47400, ready: true, by_name: 'Carter Electrical' })
    expect(await (await paperPdf(x)).text()).toBe('%PDF')
    await takeBackPaper(x)
    expect(usePapers.getState().list).toHaveLength(before)
  })

  it('answers what customers ask for, and takes in a job that another company has sent', async () => {
    await lookForRequests()
    const r = useRequests.getState().list!.find((x) => x.status === 'sent')!
    expect(r.title).toBe('The kitchen lights flicker')
    expect(useRequests.getState().people[r.customer_id].name).toBe('Dee Walsh')
    await moveIt(r, { day: day(2), words: 'After nine' })
    expect(useRequests.getState().list!.find((x) => x.id === r.id)).toMatchObject({ status: 'accepted', day: day(2), answer: 'After nine' })
    await answerIt(r, 'sent')
    expect(useRequests.getState().list!.find((x) => x.id === r.id)).toMatchObject({ status: 'sent', day: null })
    await takeOffer(A().offers![0])
    await lookForOffers()
    expect(A().offers).toEqual([])
    expect(S().index.some((m) => m.name === 'Flat 6, Mill Court')).toBe(true)
  })

  it('goes to a note that another engineer has shared, and shares one of its own', async () => {
    await countShown()
    expect(A().shown).toBe(1)
    await lookForShown(true)
    const [x] = useShown.getState().mine!
    expect(x).toMatchObject({ by_name: 'Jo Marsh', by_firm: 'Marsh & Co', job_name: 'Flat 6, Mill Court', seen_at: null })
    await openShown(x, true)
    expect(S().project).toMatchObject({ shared: { look: x.id }, client: { name: '' }, certificates: [] })
    expect(S().ui).toMatchObject({ screen: 'project', tab: 'model', mode: 'walk', selection: { t: 'note', id: x.item_id } })
    // it is only to be looked at, and is not one of the jobs
    expect(readOnly(S())).toBe(true)
    await S().closeProject()
    expect(S().index.some((m) => m.id.startsWith('look-'))).toBe(false)
    expect(A().shown).toBe(0)
    // everybody's: the same note, on the job that it is on
    const all = useShown.getState().every!
    const flat = all.find((n) => n.item.id === x.item_id)!
    expect(flat).toMatchObject({ firm: 'Marsh & Co', of_mine: false, job: 'Flat 6, Mill Court' })
    await openEvery(flat, false)
    expect(S().project).toMatchObject({ name: 'Flat 6, Mill Court', from: { name: 'Marsh & Co' } })
    expect(S().ui).toMatchObject({ tab: 'model', selection: { t: 'note', id: x.item_id } })
    await S().closeProject()

    const p = await open('8 Orchard Road')
    let id = ''
    S().mutate((d) => void (id = addNote(d, { text: 'This wall is plasterboard' }).id))
    await showTo({ kind: 'note', id }, { email: 'Jo@Marsh.example', name: 'Jo Marsh' })
    const mine = whoHas(useShown.getState().sent, p, id)
    expect(mine).toMatchObject([{ to_email: 'jo@marsh.example', title: 'This wall is plasterboard', seen_at: null }])
    // again, once it has changed: it is brought up to date, not sent twice
    S().mutate((d) => void (d.notebook!.find((n) => n.id === id)!.text = 'This wall is brick'))
    await showTo({ kind: 'note', id }, { email: 'jo@marsh.example', name: 'Jo Marsh' })
    expect(whoHas(useShown.getState().sent, p, id)).toMatchObject([{ id: mine[0].id, title: 'This wall is brick' }])
    const { data } = await db.from('shown').select('data').eq('id', mine[0].id).single()
    expect(JSON.stringify(data)).not.toContain('Pat Lowe')
    await stopShowing(mine[0])
    expect(whoHas(useShown.getState().sent, p, id)).toEqual([])
  })

  it('answers what is said about the app', async () => {
    const list = await listFeedback()
    expect(list.map((x) => x.status)).toEqual(['new', 'done'])
    await markFeedback(list[0].id, 'looking')
    expect((await listFeedback())[0].status).toBe('looking')
    expect(await sendFeedback({ kind: 'idea', words: 'One more', place: 'Home', device: '', trouble: '', pics: [] })).toBe(true)
    expect(await listFeedback()).toHaveLength(3)
  })

  it('has one thing that another company has made waiting for a yes, and everybody has it once that is said', async () => {
    await loadShelf()
    const { asked, ways } = useMade.getState()
    expect(asked!.map((x) => [x.thing.name, x.name, x.firm])).toEqual([['Rack for cable drums', 'Jo Marsh', 'Marsh & Co']])
    // there is nothing wrong with it, or it could not be looked at
    expect(readThing(asked![0].thing)).toMatchObject({ wrong: [], eased: [] })
    await ways!.decide(asked![0], true, 'Just what a workshop wants.')
    expect(useMade.getState().asked).toEqual([])
    expect(useMade.getState().everybody.map((t) => t.name)).toEqual(['Rack for cable drums'])
  })

  it('starts each part afresh', async () => {
    await S().deleteProject('made-church')
    await ask('people', { do: 'invite', role: 'customer', email: 'new@example.com', name: 'New', free: true })
    table.clear()
    await world.reset('creator', false)
    expect(S().index).toHaveLength(6)
    await lookAtPeople()
    expect(usePeople.getState().all!.people).toHaveLength(9)
  })
})

describe('what a customer has shown in 3D', () => {
  it('is on the house as it is drawn, in the room they put it in', async () => {
    await world.reset('creator', false)
    await lookForRequests()
    const r = useRequests.getState().list!.find((x) => readWants(x.wants).length)!
    expect(wantLines(readWants(r.wants)).map(sayLine)).toEqual(['Double socket, House, Living room', '2 × Wall light, House, Living room: To read by'])
    await S().openProject(r.job_id!)
    S().mutate((d) => void expect(bringWants(d, r.id, readWants(r.wants))).toBe(3))
    const n = S().project!.points.length
    wishesOn(wishesOf(S().project!).filter((w) => w.ask).map((w) => w.id))
    expect(S().project!.points).toHaveLength(n + 3)
    // what they are being quoted for is still to be said yes to
    expect(wishesOf(S().project!).map((w) => w.kind)).toEqual(['ev'])
  })
})

describe('the engineer’s demo', () => {
  beforeEach(() => world.reset('engineer', false))

  it('sees its own company and nobody else’s', async () => {
    expect(A().me).toMatchObject({ role: 'engineer', membership: { status: 'active', seats: 2, monthly: 2000 } })
    const { data } = await db.from('profiles').select('name')
    expect(data!.map((x) => x.name)).toEqual(['Alex Carter', 'Robin Shaw'])
    expect((await db.from('jobs').select('id')).data).toHaveLength(6)
    expect(A().asks).toBe(2)
  })

  it('pays for one more engineer from when they are added', async () => {
    await ask('billing', { do: 'add-engineer', email: 'kit@carter.example', name: 'Kit Moss' })
    expect((await check())!.membership).toMatchObject({ seats: 3, monthly: 2500 })
  })
})

describe('the customer’s demo', () => {
  beforeEach(() => world.reset('customer', false))

  it('has their builds, their quotes and what they asked for', async () => {
    expect(A().me).toMatchObject({ name: 'Pat Lowe', role: 'customer', may: true, membership: { monthly: 1000 } })
    expect(S().index.map((m) => m.name).sort()).toEqual(['8 Orchard Road', 'Workshop, Low Farm'])
    expect(S().index.every((m) => m.sharedBy)).toBe(true)
    expect(usePapers.getState().list!.map((x) => [x.kind, x.answer])).toEqual([['quote', null], ['invoice', null]])
    // one that somebody is coming to look at, and one with days to choose from
    expect(A().asks).toBe(2)
    await lookForElectricians()
    expect(useElectricians.getState().list).toMatchObject([{ name: 'Carter Electrical' }])
    // what the electrician keeps to themselves never comes with it
    const p = await open('8 Orchard Road')
    expect(JSON.stringify([p.quote, p.quotes, p.extras])).toBe('[null,null,null]')
    expect(p.certificates).toHaveLength(1)
  })

  it('see what a quote is for on their own house, until they say no to it', async () => {
    const x = usePapers.getState().list!.find((y) => y.kind === 'quote')!
    const build = buildFor(x, S().index)!
    expect(build.name).toBe('8 Orchard Road')
    expect(buildFor({ ...x, by_name: 'Somebody Else' }, S().index)).toBeUndefined()
    expect(buildFor(usePapers.getState().list!.find((y) => y.kind === 'invoice')!, S().index)).toBeUndefined()
    await seeOffer(build.id, x)
    expect(S().ui).toMatchObject({ tab: 'model', mode: '3d', selection: { t: 'wish', id: 'made-charger' }, layers: { allLevels: false } })
    // something out of doors is seen with the whole of the house beside it
    const w = S().project!.wishes!.find((y) => y.id === 'made-charger')!
    const [indoors, garden] = [w.buildingId, S().project!.buildings.find((b) => b.grounds)!]
    S().settle((d) => void Object.assign(d.wishes!.find((y) => y.id === w.id)!, { buildingId: garden.id, levelId: garden.levels[0].id }))
    await seeOffer(build.id, x)
    expect(S().ui.layers).toMatchObject({ allLevels: true, roof: true })
    S().settle((d) => void Object.assign(d.wishes!.find((y) => y.id === w.id)!, { buildingId: indoors, levelId: w.levelId }))
    await seeOffer(build.id, x)
    expect(S().ui.layers.allLevels).toBe(false)
    answersInStep([{ ...x, answer: 'no' }])
    expect(wishesOf(S().project!)).toEqual([])
    answersInStep([x])
    expect(wishesOf(S().project!)).toMatchObject([{ kind: 'ev', offer: { no: x.number } }])
  })

  it('says yes to a quote, and reads the PDF of it', async () => {
    const x = usePapers.getState().list!.find((y) => y.kind === 'quote')!
    const pdf = await paperPdf(x)
    expect((await pdf.text()).slice(0, 5)).toBe('%PDF-')
    await answerPaper(x, 'yes')
    expect(usePapers.getState().list!.find((y) => y.id === x.id)!.answer).toBe('yes')
    await answerPaper(x, null)
    expect(usePapers.getState().list!.find((y) => y.id === x.id)!.answer).toBe(null)
  })

  it('asks for something new', async () => {
    const { data } = await db.from('requests').insert({ kind: 'fault', firm_id: '00000000-0000-4000-8000-000000000001', title: 'No lights in the hall' }).select('id').single()
    await db.rpc('send_request', { request: data!.id })
    await lookForRequests()
    expect(useRequests.getState().list!.find((r) => r.id === data!.id)).toMatchObject({ status: 'sent', fee_pence: 0 })
  })
})

describe('when it is over', () => {
  it('everything is theirs again, and nothing of the demo is left', async () => {
    const own = S().index.length
    await world.reset('creator', false)
    expect(own).toBe(0)
    expect(useTested.getState()).toEqual({})
    table.clear()
    world.gone()
    await table.back()
    expect(A()).toMatchObject({ me: ME, asks: 7, told: 3, sync: 'waiting' })
    expect(S().index.map((m) => m.name)).toEqual(['Own job'])
    expect(S().settings.company.name).not.toBe('Carter Electrical')
    expect(usePapers.getState().list).toBeUndefined()
    expect(useTested.getState()).toEqual({ 'own-cert': '2031-05-01' })
    expect(who()).not.toContain('0000')
  })

  it('leaves no store of the app out: each is put by or put away as somebody made up comes and goes, or has nothing of anybody’s in it', () => {
    const files = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.*', '!../{certiphase,films,try}/**'], { query: '?raw', eager: true, import: 'default' })
    const stores = Object.values(files).flatMap((x) => [...x.matchAll(/const (use\w+) = create\b/g)].map((m) => m[1]))
    // the jobs and the settings are put by in stepAside, what looks out of place goes by the job that is open, and the figures in the tools by who is there. What has been
    // made for the library is said again out of useLibrary whenever that changes. The rest is about the app or the demo itself
    const stays = ['useStore', 'useMade', 'useSeen', 'useFigures', 'useWalking', 'useSide', 'useNewer', 'useTour', 'usePointer', 'useGoing']
    expect(stores.length).toBeGreaterThan(25)
    expect(stores.filter((s) => !stays.includes(s) && !new RegExp(`\\b${s}\\b`).test(files['./world.ts']))).toEqual([])
  })

  it('leaves what was built only with somebody who can have jobs of their own', async () => {
    const canKeep = async (me?: Standing) => {
      useAccount.setState({ me })
      const w = await makeWorld()
      return w.canKeep
    }
    expect(await canKeep({ ...ME, role: 'engineer' })).toBe(true)
    expect(await canKeep({ ...ME, role: 'engineer', may: false })).toBe(false)
    expect(await canKeep({ ...ME, role: 'customer', firm: null })).toBe(false)
    expect(await canKeep(undefined)).toBe(false)
  })
})
