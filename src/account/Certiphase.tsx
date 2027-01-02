// The Certiphase part of the app: jobs, calendar, hours, time off and bonuses for the creator and the people who
// work for the company. All of it is in src/certiphase, which knows nothing of the rest of the app. Here it is
// given what it needs from it: who is signed in, the way to the account system, and the jobs and certificates.

import { useEffect, useMemo } from 'react'
import { Certiphase, freshen, getReady, type Host, leaveFor, type Rates, useCp, used, wake } from '../certiphase'
import { payNow } from '../certiphase/data/doing'
import { live } from '../certiphase/data/live'
import { passOver } from '../certiphase/data/passing'
import { keepUsual } from '../certiphase/data/usual'
import type { Drawn } from '../certiphase/host'
import { type Doc, docsOf } from '../certiphase/model/documents'
import { testersOf } from '../certiphase/model/testers'
import type { Paying } from '../certiphase/model/types'
import { today } from '../certiphase/model/when'
import { buildsHere, docsHere } from '../model/docs'
import { linesOf } from '../model/papers'
import { addQuietly, putIn, useStore } from '../model/store'
import { tradeOf } from '../model/quote'
import type { Project, ProjectMeta } from '../model/types'
import { troubleLately } from '../features/feedback'
import { install, installState } from '../platform/install'
import { ask, db, here, leave, sorry } from './api'
import { jobAt, lostJob } from './certiphaseDb'
import { drawnFrom, jobsThere, papersOn, projectFor, putRight } from './certiphaseJobs'
import { bringAgain, link, linkSoon, onChanged } from './certiphaseLink'
import { own } from './certiphaseOwn'
import { requested } from './certiphaseRequests'
import { hearOfScenes } from './certiphaseScenes'
import { ADDRESS, setSide } from './side'
import { lookForTeamAi } from '../ai/team/ask'
import { teamUnfinished } from '../ai/team/state'
import { teamAi } from '../ai/team/way'
import { goOutBy, toEProject } from './Sides'
import { lookNow, setLook, useSkin } from './skin'
import { inEProject, onTeam, type Standing, useAccount } from './state'
import { useFeedback } from './feedback'
import { markThem } from './goesOver'
import { countNews, freshenHere, syncNow } from './sync'
import { both, setTheirDocs, setTheirJobs, setTheirs, setTheirScenes, setTheirTeam, setTheirTesters } from './theirs'
import { keepLearning, trainingFor } from './training'

const now = useStore.getState

const back = () => {
  toEProject()
  void countNews()
}
/** What has been said about EProject, and not what is about this: that has just been looked at. */
const itsFeedback = () => {
  now().setUi({ screen: 'feedback', from: { label: 'Certiphase', ui: { screen: 'certiphase' } } })
  useFeedback.setState({ app: 'eproject' })
}
/** What is charged for work goes with the job there: the prices that are set here under Settings, and used on every quote and invoice. */
function rates(): Rates {
  const { trade } = now().settings
  const t = tradeOf(now().settings)
  return { rate_pence: Math.round(t.rate * 100), markup: t.markup, vat_rate: t.vat === undefined ? null : t.reverse ? 0 : t.vat, ...(t.vat && t.reverse ? { reverse: t.vat } : {}), own: !!trade }
}
/** How an invoice is to be paid is put in once, and goes for the invoices there as well until something else is put in there. */
function paying(): Partial<Paying> {
  const { trade } = now().settings
  if (!trade) return {}
  const { bank, vatNo, payTo, dueDays } = tradeOf(now().settings)
  const said = { name: bank?.name, bank: bank?.at, sort: bank?.sort, account: bank?.account, vat_no: vatNo, words: payTo }
  return { ...Object.fromEntries(Object.entries(said).filter(([, x]) => x?.trim())), ...(Number.isFinite(dueDays) ? { days: dueDays } : {}) }
}
/** The jobs here as they are listed there: the same list for as long as nothing in it changes. `boss`: with how the quotes and the invoices on them stand. */
let listed: { index: ProjectMeta[]; boss: boolean; list: Drawn[] } | undefined
function jobsHere(boss: boolean): Drawn[] {
  const { index } = now()
  if (listed?.index !== index || listed.boss !== boss) listed = { index, boss, list: drawnFrom(index, boss) }
  return listed.list
}
const eproject: NonNullable<Host['eproject']> = {
  jobs: () => jobsHere(false),
  watch: (told) => useStore.subscribe((s, was) => void (s.index !== was.index && told())),
  client: async (id) => (await jobAt(id))?.client,
  async open(id, at) {
    await now().openProject(id)
    const p = now().own ?? now().project
    if (p?.id !== id) return
    const from = { label: 'Certiphase', ui: { screen: 'certiphase' as const } }
    now().setUi({ ...(at === 'faults' ? { tab: 'notes', noteShow: 'fault' } : {}), from })
    const job = typeof at === 'object' ? p.explains?.find((e) => e.id === at.job) : undefined
    if (!job || typeof at !== 'object') return
    // at the scene that was on the screen there, or the first that is still to be done
    const i = job.steps.findIndex((s) => s.id === at.scene)
    ;(await import('../features/explaining')).openJob(job.id, i < 0 ? undefined : i)
    now().setUi({ from })
  },
  async make(job, client) {
    const p = projectFor(job, client)
    if (!(await addQuietly(p))) throw new Error('The build could not be created in EProject because your membership is not active.')
    return p.id
  },
  number: async (id, ref) => void (await putIn(id, (p) => void (p.ref = ref))),
  async certs(id) {
    const p = await jobAt(id)
    // the forms are a good deal to fetch, and are only wanted once a certificate is
    return p ? (await import('./certiphaseCerts')).issuedOn(p) : []
  },
  async pdf(id, cert) {
    const p = await jobAt(id)
    const c = p?.certificates.find((x) => x.id === cert)
    const made = c && (await (await import('../certs/actions')).makePdf(c, p))
    if (!made) throw new Error('The PDF could not be created on this device. Open the build in EProject and send it from there.')
    return made
  },
  // the documents there are not copied over: what has been made here is listed there as it stands
  docs: () => docsHere(now().index),
  look: freshenHere,
  docPdf: async (d: Doc) => (await import('../features/docs')).docPdf(d),
  async docOpen(d: Doc) {
    if (!(await (await import('../features/docs')).openDoc(d))) return
    now().setUi({ from: { label: 'Certiphase', ui: { screen: 'certiphase' } } })
  },
  builds: () => buildsHere(now().index),
  buildFile: async (id) => (await import('../features/docs')).buildFile(id),
}

/** What only the creator does with them: what is quoted and what is charged is theirs, and so is what a job is called. */
const forBoss: Partial<NonNullable<Host['eproject']>> = {
  jobs: () => jobsHere(true),
  lost: lostJob,
  rates,
  paying,
  async change(id, was, is) {
    const p = await jobAt(id)
    const to = p ? putRight(p, was, is) : {}
    const keys = Object.keys(to) as (keyof Project)[]
    if (!p || !keys.length) return undefined
    const put = (what: Partial<Project>, over?: Partial<Project>) =>
      putIn(id, (d) => {
        for (const k of keys) if (!over || JSON.stringify(d[k]) === JSON.stringify(over[k])) Object.assign(d, { [k]: what[k] })
      })
    if (!(await put(to))) return undefined
    // whatever has been put right there by hand in the meantime stays
    return async () => void (await put(p, to))
  },
  async papers(id) {
    return papersOn(now().index.find((m) => m.id === id)?.papers ?? [], async () => {
      const p = await jobAt(id)
      return p && linesOf(p, tradeOf(now().settings))
    })
  },
}

/** The same, and what else goes by it there is put right in a moment. */
const andLink = <A extends unknown[], T>(fn: (...x: A) => Promise<T>) => async (...x: A): Promise<T> => {
  const got = await fn(...x)
  wake()
  linkSoon(1000)
  return got
}
const ownHere: NonNullable<NonNullable<Host['eproject']>['own']> = { ...own, turn: andLink((c, pdf, look) => (own.isHere(c) ? own.turn(c, pdf, look) : bringAgain(c, pdf, look))), back: andLink(own.back) }

const hostFor = (me: Pick<Standing, 'id' | 'name' | 'email' | 'role' | 'ours' | 'may'>): Host => ({
  me: { id: me.id, name: me.name, email: me.email, boss: me.role === 'creator' },
  backend: live(db, ask),
  // the jobs in EProject are for whoever is in the company there. Somebody who works for it may have an account of their own
  // instead, as a customer or with another company, and an employee has only this
  ...(me.role === 'creator' || (me.role === 'engineer' && me.ours !== false) ? { eproject: { ...eproject, ...(me.role === 'creator' ? { ...forBoss, link, own: ownHere } : {}) } } : {}),
  ...(me.role === 'creator' ? { requests: requested } : {}),
  ai: teamAi(me.role === 'creator'),
  training: trainingFor(me),
  ...(me.role === 'employee' ? {} : inEProject(me) ? { back, bar: true, feedback: itsFeedback } : { back: () => setSide('eproject') }),
  marked: async (picture, on) => (await import('../features/Marks')).withMarks(picture, on),
  // everything that reads one is a good deal to fetch, and is only wanted once there is one to read
  readCertificate: async (pdf) => (await import('./certiphaseCerts')).readCertificate(pdf),
  openPdf: async (pdf) => (await import('../platform/pdf')).openPdf(pdf),
  trouble: troubleLately,
  signOut: () => void leave(),
  async password(to) {
    const { error } = await db.auth.updateUser({ password: to })
    if (error) throw new Error(sorry(error))
  },
  door: here() + ADDRESS,
  install: { now: installState, go: install },
  theme: { now: lookNow, set: setLook },
})

/** A customer or a certificate has been changed on this side: the other has it as soon as the account does. */
function stayInStep(): () => void {
  onChanged(wake)
  requested.look()
  // whoever has just come over from the other side finds here what they put in there. The page itself comes first
  const soon = setTimeout(() => void syncNow(), 1200)
  let moved = false
  const told = new Set<string>()
  const stop = useCp.subscribe((s, was) => {
    if (s.phase !== 'ready') return
    if (s.all.clients !== was.all.clients) setTheirs(Object.values(s.all.clients))
    // somebody has requested something, or has chosen a date: it is told of here first
    if (s.all.alerts !== was.all.alerts && Object.values(s.all.alerts).some((a) => a.kind === 'request' && !was.all.alerts[a.id])) requested.look()
    // one that somebody else has put in is brought over as soon as it is seen here, and not at the next time round. Each is only asked for once
    if (s.all.certs !== was.all.certs || was.phase !== 'ready') {
      const fresh = Object.values(s.all.certs).filter((c) => !c.eproject && !c.superseded && c.file_id && c.by_id !== s.me.id && !told.has(c.id))
      for (const c of fresh) told.add(c.id)
      if (fresh.length) linkSoon(1500)
    }
    // only what is done here, and not what has just been fetched
    if (s.queue.length > was.queue.length) moved ||= s.queue.some((o) => o.do !== 'up' && ['clients', 'certs', 'jobs'].includes(o.t))
    if (moved && !s.queue.length) {
      moved = false
      linkSoon(4000)
    }
  })
  return () => {
    clearTimeout(soon)
    stop()
    onChanged(undefined)
  }
}

/** The jobs there that are drawn up here, and how each stands: the page of a job here says so, whichever side is on the screen. */
let telling = false
function tellOfJobs(): void {
  if (telling) return
  telling = true
  type There = ReturnType<typeof useCp.getState>
  const theirs = ({ me, phase }: There) => phase === 'ready' && me.id === useAccount.getState().me?.id
  const tell = (s: There) => void (theirs(s) && setTheirJobs(jobsThere(Object.values(s.all.jobs), Object.values(s.all.visits))))
  // and the testers there, for a certificate here to name. Somebody else who signs in on this device has others, or none
  const list = (s: There) => setTheirTesters(theirs(s) ? testersOf(Object.values(s.all.kit), s.me.id) : [])
  // and everybody who works there, for a job on a build here to be given to
  const crew = (s: There) => setTheirTeam(theirs(s) ? Object.values(s.all.staff).flatMap((x) => (x.active ? [x.name] : [])) : [])
  list(useCp.getState())
  crew(useCp.getState())
  useCp.subscribe((s, was) => {
    const other = s.phase !== was.phase || s.me !== was.me
    if (other || s.all.kit !== was.all.kit) list(s)
    if (other || s.all.staff !== was.all.staff) crew(s)
  })
  useAccount.subscribe((s, was) => {
    if (s.me?.id === was.me?.id) return
    list(useCp.getState())
    crew(useCp.getState())
  })
  tell(useCp.getState())
  useCp.subscribe((s, was) => void ((s.all.jobs !== was.all.jobs || s.all.visits !== was.all.visits || s.phase !== was.phase) && tell(s)))
  // the jobs on a build that are there as well: which each of them is, what has been said of them there, and the ones that have still to go
  const made = (s: There) => {
    if (!theirs(s)) return
    setTheirScenes(Object.values(s.all.scenes), s.has.includes('scenes'))
    void markThem().catch((e) => console.warn('A job could not be marked for Certiphase:', e))
  }
  made(useCp.getState())
  useCp.subscribe((s, was) => void ((s.all.scenes !== was.all.scenes || s.has !== was.has || s.phase !== was.phase) && made(s)))
  hearOfScenes()
}

/**
 * Before it is opened: what was kept of it on the device is read, so that it is all there when it is. For whoever has the company's builds as well, it goes on
 * being asked from then on with the other side on the screen: what is said here of a job on a build is on the build in moments, and not when this is next opened.
 */
function ready(): void {
  const me = useAccount.getState().me
  if (me && !me.madeUp && me.role !== 'employee' && onTeam(me) && now().ui.screen !== 'certiphase') void getReady(hostFor(me), !!both())
}
/**
 * The documents there, for the list of them here, and what is made here, for the jobs there. Each is gone through a moment after something has changed, and
 * neither while it would only be in the way: the list is not wanted with the other side on the screen, and is made when this one comes back.
 */
let sharing = false
function shareDocs(): void {
  if (sharing) return
  sharing = true
  const OF = ['quotes', 'jobs', 'clients', 'money', 'charges', 'payments', 'certs', 'files'] as const
  let [list, over]: (ReturnType<typeof setTimeout> | undefined)[] = []
  let stale = true
  /** It is to be gone through again once the account has been heard from. */
  let waiting = false
  const tell = () => {
    const s = useCp.getState()
    if (now().ui.screen === 'certiphase') return
    stale = false
    const theirs = s.phase === 'ready' && s.me.id === useAccount.getState().me?.id && (s.me.boss || !!s.me.papers)
    setTheirDocs(theirs ? docsOf(s.all, payNow().days, today()) : [])
  }
  const soon = () => {
    stale = true
    clearTimeout(list)
    list = setTimeout(tell, 400)
  }
  const go = (after: number) => {
    clearTimeout(over)
    over = setTimeout(() => {
      // with nothing read from the device yet, there would seem to be no prices set here
      if (!now().ready) return go(2000)
      keepUsual()
      passOver().then(
        (n) => void (waiting = n === undefined),
        (e: unknown) => console.warn('What was invoiced here could not be put on its job in Certiphase:', e),
      )
    }, after)
  }
  useCp.subscribe((s, was) => {
    if (s.phase !== was.phase || s.me !== was.me || OF.some((t) => s.all[t] !== was.all[t])) soon()
    // once it has been heard from, and each time that a job there is put on a build
    if (s.me.boss && s.phase === 'ready' && ((s.heard && !was.heard) || s.phase !== was.phase || s.all.jobs !== was.all.jobs || (waiting && s.heard !== was.heard))) go(1500)
  })
  useStore.subscribe((s, was) => {
    if (s.ui.screen !== was.ui.screen && stale) soon()
    // the list of documents is to have what somebody else has only just made there
    if (s.ui.screen !== was.ui.screen && s.ui.screen === 'papers') freshen()
    if (s.index !== was.index || s.settings.trade !== was.settings.trade) go(2500)
  })
  useAccount.subscribe((s, was) => void (s.me?.id !== was.me?.id && soon()))
  soon()
  go(3000)
}
let warmed = false
export function warm(): void {
  tellOfJobs()
  shareDocs()
  ready()
  if (warmed) return
  warmed = true
  // somebody else, or the same again once they have signed back in
  useAccount.subscribe((s, was) => void (s.me?.id !== was.me?.id && ready()))
  const known = () => now().ui.screen !== 'certiphase' && !!both() && useCp.getState().me.id === both()
  for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, () => void (known() && used()), { capture: true, passive: true })
  const back = () => void (document.visibilityState === 'visible' && known() && wake())
  for (const e of ['online', 'pageshow'] as const) addEventListener(e, back)
  document.addEventListener('visibilitychange', back)
}

export default function CertiphaseScreen() {
  const { id, name, email, role, ours, may } = useAccount((s) => s.me)!
  useSkin()
  const host = useMemo(() => hostFor({ id, name, email, role, ours, may }), [id, name, email, role, ours, may])
  // the bar along the top goes out by the way that is kept for it here, and what is on this page is there to come back to
  useEffect(() => {
    goOutBy((then) => void leaveFor(() => (then(), void countNews()), true))
    return () => goOutBy(undefined)
  }, [])
  useEffect(() => (role === 'creator' ? stayInStep() : undefined), [role])
  // whether they can have the AI here is asked once they are in, and something it was in the middle of is gone on with
  useEffect(() => {
    if (teamUnfinished()) void import('../ai/team/chat').then((m) => m.engine.pickUp()).catch(() => {})
    const t = setTimeout(() => void lookForTeamAi(), 1000)
    return () => clearTimeout(t)
  }, [id])
  useEffect(keepLearning, [id])
  return <Certiphase host={host} />
}
