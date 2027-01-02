// What there is to try as each of the made-up people, in the order that somebody would do it. The page that lists it, the button
// that goes through it all by itself and the test of it go by this one list. What has gone through is told by what is different in the
// lists of the made-up account, and never by a name or an address, as those are there to be changed.

import { openPeople } from '../account/people'
import { openAi } from '../ai/state'
import { TEAM_AI_TASKS } from '../ai/team/tries'
import { AI_TASKS } from '../ai/tries'
import { openAt, openSettings } from '../features/jobs'
import { isPlain } from '../model/library'
import { today } from '../model/ops'
import { papersOf, quoteStep } from '../model/papers'
import { toTest } from '../model/patround'
import { type UI, useStore } from '../model/store'
import type { Certificate, ID, Project } from '../model/types'
import type { Row, Table, Tables } from '../tour/server'
import { COPIES, FIRMS, JOBS, WHO } from './people'
import type { PersonId } from './state'
import { TEAM_TASKS } from './team/tasks'

export interface Task {
  /** `who/what`. */
  id: string
  who: PersonId
  /** What it is about, to put it with the others of its kind. */
  part: string
  name: string
  /** What to do, and what should come of it. */
  say: string
  /** A task of somebody else's that comes first: there is nothing to do here until that has been done. */
  after?: string
  /** Whoever could not go on afterwards. When all of it is gone through, what they have to do comes first. */
  ends?: PersonId
  /** To where it is done. They are already whoever it is for. What it gives back is waited for. */
  go?: () => unknown
  /** Whether it went through, by what is in the lists of the made-up account since they went in: nothing, or what is still missing. */
  worked?: (now: Tables, was: Tables) => string | undefined
  /** The same done without the page, by what the buttons on it call. */
  run?: () => Promise<void>
}

// ───────────────────────── what has come to be different ─────────────────────────

type Who = keyof typeof WHO
const { carter: CARTER, marsh: MARSH, reed: REED, spark: SPARK } = FIRMS

/** Nothing, once all of these are so. Until then, the words for the first that is not. */
const all = (...steps: [so: unknown, not: string][]): string | undefined => steps.find(([so]) => !so)?.[1]
const by = (rows: Row[], id: unknown): Row | undefined => rows.find((r) => r.id === id)
/** Two things that say the same. */
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
/** A payment for the AI that went through, and was not there at first. */
const aiPaid = (now: Tables, was: Tables, whose: (x: Row) => unknown): boolean => added(now, was, 'ai_payments').some((x) => x.status === 'paid' && whose(x))
/** What is in a list that was not in it at first. A job is told from another by whose it is as well. */
const added = (now: Tables, was: Tables, list: Table): Row[] => now[list].filter((r) => !was[list].some((x) => x.id === r.id && x.firm_id === r.firm_id))
/** They have asked for this, and it was not refused. */
const did = (now: Tables, who: Who, what: string, is: (x: Row) => unknown = () => true): boolean => !!now.did?.some((x) => x.by === WHO[who] && x.did === what && !x.no && is(x))
/** They went to pay, and came back without. */
const didNotPay = (now: Tables, who: Who, what: string): boolean => !!now.did?.some((x) => x.by === WHO[who] && x.did === what && x.no === 'Nothing has been paid.')
const them = (t: Tables, who: Who): Row => by(t.profiles, WHO[who])!
const jobs = (t: Tables, firm: ID): Row[] => t.jobs.filter((j) => j.firm_id === firm && !j.deleted_at)
const job = (t: Tables, firm: ID, id: ID): Project => jobs(t, firm).find((j) => j.id === id)!.data
/** A company's jobs that somebody has changed, with each as it was at first, if it was there. */
const changed = (now: Tables, was: Tables, firm: ID, who: Who): { p: Project; had?: Project }[] =>
  jobs(now, firm).flatMap((j) => {
    const had = was.jobs.find((x) => x.firm_id === firm && x.id === j.id)
    return j.saved_by === WHO[who] && j.updated !== had?.updated ? [{ p: j.data as Project, had: had?.data as Project | undefined }] : []
  })
/** The certificates that are like this on a company's jobs, and were not at first. */
const certs = (now: Tables, was: Tables, firm: ID, is: (c: Certificate) => unknown): Certificate[] => {
  const of = (t: Tables) => jobs(t, firm).flatMap((j) => (j.data as Project).certificates.filter(is))
  const had = new Set(of(was).map((c) => c.id))
  return of(now).filter((c) => !had.has(c.id))
}
/** Something that they have asked for, of this kind. */
const asked = (now: Tables, was: Tables, who: Who, is: (r: Row) => unknown): Row | undefined => added(now, was, 'requests').find((r) => r.customer_id === WHO[who] && is(r))
/** The one that was there from the start. */
const request = (now: Tables, was: Tables, who: Who, kind: string): Row | undefined => by(now.requests, was.requests.find((r) => r.customer_id === WHO[who] && r.kind === kind)?.id)
/** Whatever was sent to them at first, where it still is, or what has come since. */
const papers = (now: Tables, who: Who, kind: 'quote' | 'invoice'): Row[] => now.papers.filter((x) => x.customer_email === them(now, who).email && x.kind === kind)
const paying = (t: Tables, x: { firm?: ID; who?: Who }): Row | undefined => t.memberships.find((m) => (x.firm ? m.firm_id === x.firm : m.customer_id === WHO[x.who!]))
const NOT_PAID = 'You have not been to the page to pay and back again.'
/** Something they said themselves on something they wrote, or that was said to them. */
const said = (now: Tables, was: Tables, of: Who, by_: 'creator' | 'them'): boolean =>
  now.feedback.some((f) => f.user_id === WHO[of] && (f.talk as Row[]).filter((x) => x.by === by_).length > ((by(was.feedback, f.id)?.talk ?? []) as Row[]).filter((x) => x.by === by_).length)

// ───────────────────────── where it is done ─────────────────────────

const st = () => useStore.getState()
const to = (ui: Partial<UI>) => () => st().jump(ui)
const at = (id: ID, ui: Partial<UI> = {}) => () => openAt(id, ui)
/** Somebody's own card on the People page. An electrician is there by the company. */
const card = (id: ID, view: 'engineers' | 'customers' = 'customers') => () => {
  openPeople(view)
  st().setUi({ person: id })
}
const HOME = to({ screen: 'home' })
const ACCOUNT = to({ screen: 'account' })
const REQUESTS = to({ screen: 'requests' })
const PAPERS = to({ screen: 'papers' })
const FEEDBACK = to({ screen: 'feedback' })
/** On their own house, with something in hand to put where they would like it, or with the first scene of a job to show. */
const show = (explain?: true) => () =>
  openAt(COPIES.home, { tab: 'model', mode: '3d' })
    .then(() => import('../account/proposing'))
    .then((m) => m.propose(COPIES.home, { explain }))
/** The AI, beside a job. */
const ai = (id: ID) => () => openAt(id, { tab: 'model' }).then(openAi)

type Said = Omit<Task, 'who' | 'run'> & { /** It has to be pressed: there is nothing to it but what is on the page. */ press?: true }
const as = (who: PersonId, list: Said[]): Task[] =>
  list.map(({ press, ...t }) => {
    const id = `${who}/${t.id}`
    return { ...t, id, who, ...(press ? {} : { run: () => import('./does').then((d) => d.does(id)) }) }
  })

// ───────────────────────── the creator ─────────────────────────

const BOSS = as('boss', [
  {
    id: 'invite', part: 'People', name: 'Add somebody new, then change their details', go: () => openPeople('customers'),
    say: 'Press Add someone, say whether they are a customer or an engineer, put in any name and email, and press Make their link. Here the link goes nowhere. Then open their card, press Change details, and put in a phone number.',
    worked: (now, was) => all([added(now, was, 'profiles').length, 'Nobody new is in the list.'], [added(now, was, 'invites').some((x) => x.invited_by === WHO.boss), 'They are in the list, but have not been asked to join.'], [did(now, 'boss', 'people/change'), 'Their details are as they were first put in.']),
  },
  {
    id: 'free', part: 'People', name: 'Have a company pay, let it in free, and shut it out', go: card(MARSH, 'engineers'),
    say: 'On Jo Marsh’s card press Pays, and say yes: Jo would be asked to pay from then on. Press Free, to put it back. Then press Remove: nobody there can open the app, until you press Let back in. Be Jo in between, to see what that looks like.',
    worked: (now) =>
      all(
        [did(now, 'boss', 'people/free', (x) => x.firm === MARSH && !x.free), 'The company has not been asked to pay.'],
        [by(now.firms, MARSH)?.free, 'It is still to be let in free again.'],
        [did(now, 'boss', 'people/remove', (x) => x.firm === MARSH), 'It has not been removed.'],
        [them(now, 'free').status === 'active', 'It is still to be let back in.'],
      ),
  },
  {
    id: 'access', part: 'People', name: 'Take the app away from somebody, and give it back', go: () => openPeople('access'),
    say: 'Find Morgan Price. Switch EProject off, then on again. While it is off Morgan is turned away at the door: be Morgan in between, to see it.',
    worked: (now) => all([did(now, 'boss', 'people/access', (x) => x.id === WHO['let-in'] && x.eproject === false), 'It has not been switched off.'], [them(now, 'let-in').status === 'active', 'It is still to be switched back on.']),
  },
  {
    id: 'prices', part: 'People', name: 'Change what a customer pays, and who can use the AI', go: () => openPeople('prices'),
    say: 'Put in another price for a customer and press Save prices. It is what the next one to join is asked for: be Una Field to see it. Then, under The AI, switch on Customers and save that. They have it from then on, and pay for what they use.',
    worked: (now, was) => all([now.prices[0].customer !== was.prices[0].customer, 'The price is as it was.'], [now.ai_settings[0].customers !== was.ai_settings[0].customers, 'Customers have the AI, or not, as before.']),
  },
  {
    id: 'ai-person', part: 'People', name: 'Say what the AI does for one person', go: () => openPeople('access'),
    say: 'Find Lee Novak and press What the AI does. Switch something off, such as Certificates, then under Which Claude press Their own and take one of them off. It is so within a few seconds: be Lee, and it is gone from what there is to choose, and the AI says that it cannot do the other.',
    worked: (now, was) => all([now.ai_people.some((x) => !same(x, by(was.ai_people, x.id)) && x.off.length), 'Nothing has been switched off for anybody.'], [now.ai_people.some((x) => x.open && !same(x, by(was.ai_people, x.id))), 'Nobody has a list of their own of which Claude it is.']),
  },
  {
    id: 'ai-models', part: 'People', name: 'Lock a Claude, or how hard it can think, for everybody', go: () => openPeople('prices'),
    say: 'Under The AI open Which Claude, and how hard it can think. Switch one of them off, or take High off it, and press Save. Nobody but you can choose that from then on, unless you have said otherwise for them by name.',
    worked: (now, was) => all([!same(now.ai_settings[0].open, was.ai_settings[0].open), 'It is as it was for everybody.']),
  },
  {
    id: 'ai-spent', part: 'People', name: 'See what the AI has cost you, and what others paid', go: to({ screen: 'home' }), press: true,
    say: 'The AI this week is on the front page, with a column for each day. Press it: on the Account page it goes back twelve weeks, with who it was. What other companies used is shown by itself, with what they were charged. There is no limit on yours, and nothing on top.',
  },
  {
    id: 'credit', part: 'People', name: 'Put in AI credit for a company', go: () => openPeople('prices'),
    say: 'Under Those who pay for it press Give some credit, choose Marsh & Co, and an amount. Jo Marsh has none and has given no card, and cannot ask the AI anything until then.',
    worked: (now, was) => all([added(now, was, 'ai_credit').some((x) => x.firm_id === MARSH && x.pence > 0), 'No credit has been put in for Marsh & Co.']),
  },
  {
    id: 'theirs', part: 'People', name: 'Open another company’s build, and change it', go: () => openPeople('jobs'),
    say: 'Open 12 Weir Road, which is Reed Electrical’s, and change anything on it. The change is saved to them, not to you.',
    worked: (now, was) => all([changed(now, was, REED, 'boss').length, 'None of Reed Electrical’s builds has been changed by you.']),
  },
  {
    id: 'package', part: 'Packages', name: 'Offer a customer a package', go: card(WHO.customer),
    say: 'On Dee Walsh’s card press Offer one, choose what is in it and what it costs a month, and press Offer it to them. Then be Dee.',
    worked: (now, was) => all([added(now, was, 'packages').some((x) => x.customer_email === them(now, 'customer').email && x.status !== 'ended'), 'Dee has not been offered one.']),
  },
  {
    id: 'tested', part: 'Packages', name: 'Say that a place has been tested', go: card(WHO.package),
    say: 'Ali Khan’s test is due in a few weeks, so it is on your Home page. On Ali’s card press It has been tested. The day of the next one moves on by itself, for you and for Ali.',
    worked: (now, was) => {
      const pack = was.packages.find((x) => x.customer_email === them(was, 'package').email)!
      return all([by(now.packages, pack.id)?.next_test !== pack.next_test, 'The next test is due on the same day as before.'])
    },
  },
  {
    id: 'end', part: 'Packages', name: 'Change a package, then end it', ends: 'package', go: card(WHO.package),
    say: 'On Ali Khan’s card press Change it, put in what else it covers, and save it. Then press Change it again, and End it. The membership was part of it, so from then on Ali is asked for the usual price before anything opens: try what Ali has to try first.',
    worked: (now, was) => {
      const { id } = was.packages.find((x) => x.customer_email === them(was, 'package').email)!
      return all([did(now, 'boss', 'people/edit-package', (x) => x.id === id), 'What it covers is as it was.'], [by(now.packages, id)?.status === 'ended', 'It is still going on.'])
    },
  },
  {
    id: 'days', part: 'Requests', name: 'Offer somebody a choice of days', go: REQUESTS,
    say: 'Dee Walsh’s kitchen lights flicker. Press Set a day, then Offer a choice, and give two or three. Then be Dee.',
    worked: (now, was) => all([did(now, 'boss', 'move_request', (x) => x.request === request(now, was, 'customer', 'fault')?.id && x.what.offers?.length), 'No days have been offered for the kitchen lights.']),
  },
  {
    id: 'yes', part: 'Requests', name: 'Say yes to a day somebody asked for', go: REQUESTS,
    say: 'Pat Lowe would like a socket and a light outside, and gave two days. Press Show it in 3D to see where, then, back here, the day that suits you. Pat is told, and it is in your days on Home. Open the job is there from then on: it is one of the jobs on that build, to be worked from and ticked off.',
    worked: (now, was) => {
      const r = request(now, was, 'home', 'work')
      return all([r?.status === 'accepted' && r.day, 'Pat has not been given a day.'])
    },
  },
  {
    id: 'quote', part: 'Requests', name: 'Price what somebody asked for, and send it', go: REQUESTS,
    say: 'On what Pat Lowe asked for press Make a quote. What they showed in 3D is on it already. Look it over, press Send the quote, then Send it to Pat. Then be Pat.',
    worked: (now, was) => all([added(now, was, 'papers').some((x) => x.kind === 'quote' && x.customer_email === them(now, 'home').email && x.ready), 'There is no new quote in Pat’s account.']),
  },
  {
    id: 'visit', part: 'Requests', name: 'Answer for somebody else’s work', after: 'customer/by-others', go: REQUESTS,
    say: 'Dee asked for work by another firm to be put on the build, and has not paid the fee. It is at the bottom, under Finished with. Press Let them off, and it goes to the top. Then press Needs a visit there, and say what one costs.',
    worked: (now, was) => {
      const r = asked(now, was, 'customer', (x) => x.kind === 'add')
      return all([r?.fee_pence === 0 && r.status !== 'draft', 'She has not been let off the fee.'], [r?.status === 'visit' && r.visit_pence !== null, 'It has not been said that it needs a visit, and what that costs.'])
    },
  },
  {
    id: 'new-job', part: 'Builds, jobs and notes', name: 'Make a job on a build, scene by scene', go: at(JOBS.half, { tab: 'model', mode: '2d' }),
    say: 'Press New job, then what it is about, and write what needs doing there. Press New scene for the next part, and turn to 3D or Walk for it if you like. Press Finish. Say who it is for and when it is wanted, and Go through it to see it as they will. Share sends it.',
    worked: (now, was) => all([changed(now, was, CARTER, 'boss').some(({ p, had }) => p.explains?.some((e) => e.steps.length > 1 && !had?.explains?.some((x) => x.id === e.id))), 'There is no new job with more than one scene to it.']),
  },
  {
    id: 'take', part: 'Builds, jobs and notes', name: 'Add a build that another company sent you', go: HOME,
    say: 'Jo Marsh has sent Flat 6, Mill Court. Press Add to my builds. It is yours from then on, and Jo keeps one as well.',
    worked: (now, was) => {
      const h = was.handed.find((x) => x.to_email === them(was, 'boss').email)!
      return all([by(now.handed, h.id)?.status === 'taken', 'It is still waiting for an answer.'], [jobs(now, CARTER).some((j) => j.id === h.id), 'It was answered, but it is not among your builds.'])
    },
  },
  {
    id: 'share', part: 'Builds, jobs and notes', name: 'Share a build with a customer', go: at(JOBS.cafe, { tab: 'more', moreView: 'share' }),
    say: 'Choose Ali Khan, say what goes with it, and share it. Then be Ali.',
    worked: (now, was) => all([added(now, was, 'copies').some((x) => x.job_id === JOBS.cafe && x.customer_email === them(now, 'package').email), 'The café is not in Ali’s account.']),
  },
  {
    id: 'notes', part: 'Builds, jobs and notes', name: 'Read a note shared with you, then everybody’s', go: to({ screen: 'shared' }),
    say: 'Under With you is one from Jo Marsh. Press Show it on the plan. Back here, the cross beside it takes it off your list. Under Everybody’s is every note there is: only the creator has those.',
    // it may be off the list again by the time that this is asked
    worked: (now, was) => all([did(now, 'boss', 'see_shown', (x) => x.item === was.shown.find((y) => y.to_email === them(was, 'boss').email)?.id), 'The note from Jo has not been opened.'], [did(now, 'boss', 'every_note'), 'Everybody’s notes have not been looked at.']),
  },
  {
    id: 'own', part: 'Library and lessons', name: 'Say yes or no to something for everybody', after: 'staff/own', go: to({ screen: 'things', thingId: undefined }),
    say: 'Lee Novak has made something, and would like everybody to have it. Press To look at, at the top of the Library, and open it. Press Yes, everybody, or No, with a few words to go with it. What you say yes to is in everybody’s Library, with nobody’s name on it.',
    worked: (now, was) => all([now.library.some((x) => x.firm_id === REED && ['taken', 'no'].includes(x.state) && by(was.library, x.id)?.state !== x.state), 'He has not been answered.']),
  },
  {
    id: 'lesson', part: 'Library and lessons', name: 'Say yes or no to a lesson', go: to({ screen: 'learning', lesson: undefined, slide: undefined }),
    say: 'One of those that come with the app waits for you. Open it and go through it, as whoever learns from it would. Then press Say yes or no: nobody else sees it before you have said yes. One that you have said yes to can be taken away from them again.',
    worked: (now, was) => all([added(now, was, 'lessons').some((x) => x.ready), 'It is still waiting for you.']),
  },
  {
    id: 'feedback', part: 'Feedback and films', name: 'Answer what somebody wrote, and say where it has got to', go: FEEDBACK,
    say: 'Jo Marsh would like bigger names on the plan. Press Answer and write back. The cross beside what you said takes it back, for it to be said again. Then choose how far it has got, and be Jo.',
    worked: (now, was) => {
      const f = was.feedback.find((x) => x.user_id === WHO.free)!
      return all([said(now, was, 'free', 'creator'), 'Jo has not been answered.'], [by(now.feedback, f.id)?.status !== f.status, 'It still says that nobody has looked at it.'])
    },
  },
  {
    id: 'key', part: 'Feedback and films', name: 'Let Claude read the feedback, then stop it', go: FEEDBACK,
    say: 'Switch on Let Claude read and mark the feedback, then switch it off again. The key that is shown opens nothing.',
    worked: (now) => all([did(now, 'boss', 'make_feedback_key'), 'No key has been made.'], [did(now, 'boss', 'stop_feedback_key'), 'It is still to be switched off.']),
  },
  {
    id: 'films', part: 'Feedback and films', name: 'Play a film, and change what is under it', go: to({ screen: 'films' }),
    say: 'Play one, and press Send it to see the ways to send it. Then switch off Show it under the films: whoever is sent one no longer sees how to reach you.',
    worked: (now, was) => all([now.film_card[0].shown !== was.film_card[0].shown, 'What is under the films is as it was.']),
  },
])

// ───────────────────────── electricians ─────────────────────────

const OWNER = as('owner', [
  {
    id: 'job', part: 'Builds', name: 'Start a build', go: to({ screen: 'jobs' }),
    say: 'Press New build, which is the plus on a phone. Say who it is for and where it is, and press Create. Draw a room on it. Then be Lee, who has it as well.',
    worked: (now, was) => all([added(now, was, 'jobs').some((j) => j.firm_id === REED), 'There is no new build.']),
  },
  {
    id: 'photo', part: 'Builds', name: 'Put a photo on a build', go: at(JOBS.weir, { tab: 'more', moreView: 'photos' }),
    say: 'Press Add photo and choose any picture, then say what it shows.',
    worked: (now, was) => all([changed(now, was, REED, 'owner').some(({ p, had }) => (p.photos?.length ?? 0) > (had?.photos?.length ?? 0)), 'There is no new photo on a build.']),
  },
  {
    id: 'share', part: 'Builds', name: 'Share a build with somebody who has not joined', go: at(JOBS.weir, { tab: 'more', moreView: 'share' }),
    say: 'Choose Kim Weir, whose house it is. An email would go to ask Kim to join, and another if you press Ask again. None does here.',
    worked: (now, was) => all([added(now, was, 'copies').some((x) => x.firm_id === REED), 'The build is not in anybody’s account.'], [added(now, was, 'invites').some((x) => x.invited_by === WHO.owner && x.role === 'customer'), 'It was shared, but nobody has been asked to join.']),
  },
  {
    id: 'hand', part: 'Builds', name: 'Send a build to another company', go: at(JOBS.weir, { tab: 'more', moreView: 'share' }),
    say: 'Press Somebody who is not here, choose An engineer, and put in jo@marsh.example. It waits for Jo to press Add to my builds. Then be Jo.',
    worked: (now, was) => all([added(now, was, 'handed').some((x) => x.from_firm === REED && x.to_email === them(now, 'free').email && x.ready), 'Nothing is waiting for Jo Marsh from you.']),
  },
  {
    id: 'cert', part: 'Certificates', name: 'Write a certificate, and issue it', go: at(JOBS.weir, { tab: 'certs' }),
    say: 'Press Start a certificate and choose one. It comes filled in from the build. Go through it, sign it and issue it. Then look at the PDF, and at the ways there are to send it.',
    worked: (now, was) => all([certs(now, was, REED, (c) => c.status === 'issued').length, 'No certificate has been issued.']),
  },
  {
    id: 'again', part: 'Certificates', name: 'Put right one that has been issued', after: 'owner/cert', go: at(JOBS.weir, { tab: 'certs' }),
    say: 'Open the one that you issued and press Amend. What was issued stays as it is, and a new version of it is begun, with a letter after its number.',
    worked: (now, was) => all([certs(now, was, REED, (c) => c.replaces).length, 'No new version of a certificate has been begun.']),
  },
  {
    id: 'board', part: 'Certificates', name: 'Fill in a board from a photo', after: 'owner/again', go: at(JOBS.weir, { tab: 'certs' }),
    say: 'Open the new version. Under Schedule of circuit details and test results press Fill in from a photo, choose any picture and press Read it. Whatever it is of, the same made-up board is read, and nothing is sent. Then put the ways on the certificate.',
    worked: (now) => {
      const mine = now.board_reads.filter((x) => x.owner_id === WHO.owner)
      return all([mine.length, 'No board has been read.'], [mine.some((x) => x.status === 'done'), 'It has not finished reading it.'], [mine.some((x) => x.taken_at), 'What was read has not been put on a certificate, or put away.'])
    },
  },
  {
    id: 'pdf', part: 'Certificates', name: 'Bring in a certificate from a PDF', go: at(JOBS.weir, { tab: 'certs' }), press: true,
    say: 'Begin a new certificate. Where it asks if it was done already in another app, add any that you have as a PDF. What can be read on it is filled in, and the PDF is kept with it. It goes no further than this device, and is gone when you stop.',
  },
  {
    id: 'add', part: 'Team', name: 'Add another engineer', go: ACCOUNT,
    say: 'Beside Engineers at Reed Electrical press Add, and put in any name and email. What you pay goes up from the next payment on, and the page says so first.',
    worked: (now, was) => all([added(now, was, 'profiles').some((x) => x.firm_id === REED), 'There is nobody new in the team.'], [paying(now, { firm: REED })!.seats > paying(was, { firm: REED })!.seats || did(now, 'owner', 'card', (x) => x.do === 'stopped'), 'They are in the team, but what you pay has not gone up.']),
  },
  {
    id: 'off', part: 'Team', name: 'Take an engineer off, and let them back in', go: ACCOUNT,
    say: 'Beside Lee Novak press Take off, then Let back in. In between, Lee is turned away at the door, and it costs you less.',
    worked: (now) => all([did(now, 'owner', 'billing/engineer', (x) => x.id === WHO.staff && !x.on), 'Lee has not been taken off.'], [them(now, 'staff').status === 'active', 'Lee is still to be let back in.']),
  },
  {
    id: 'card', part: 'Paying', name: 'Stop paying, then carry on after all', go: ACCOUNT,
    say: 'Press Receipts, and stopping. On the page that opens press They stop it. The Account page says when it ends. Press Receipts, then They carry on after all.',
    worked: (now) => all([did(now, 'owner', 'card', (x) => x.do === 'stop'), 'It has not been stopped.'], [!paying(now, { firm: REED })?.ending, 'It is still going to end.']),
  },
  {
    id: 'change', part: 'Paying', name: 'Pay with another card', go: ACCOUNT,
    say: 'Beside the card press Change it, and choose the one that ends 4444. It is the one that pays from then on, for the membership and for the AI.',
    worked: (now) => all([did(now, 'owner', 'new card'), 'It is the same card as before.']),
  },
  {
    id: 'refused', part: 'Paying', name: 'See what comes of a payment that is refused', go: ACCOUNT,
    say: 'Press Receipts, and stopping, then The next payment is refused. The app says so, and goes on working. Then press Change it, beside the card, and give another.',
    worked: (now) => all([did(now, 'owner', 'card', (x) => x.do === 'refused'), 'No payment has been refused.'], [paying(now, { firm: REED })?.status === 'active', 'It is still to be paid with another card.']),
  },
  {
    id: 'ai-paid', part: 'Paying', name: 'Use the AI, and see £10 taken for it', go: ai(JOBS.weir),
    say: 'Ask it anything. Reed Electrical has used £9.98 since the last time, so that makes it £10: the chat says that it has been taken from the card. It is on the Account page as well, under What has been taken.',
    worked: (now, was) => all([aiPaid(now, was, (x) => x.firm_id === REED), 'Nothing has been taken for it yet.']),
  },
  {
    id: 'ai-week', part: 'Paying', name: 'Set the most that can be used of the AI in a week', go: ACCOUNT,
    say: 'Under The AI put less in the box than has been used this week, such as £1, and press Save. It stops at once for Sam and for Lee, and says when it starts again. Then put more in, and it carries on.',
    worked: (now) => all([now.did?.some((x) => x.by === WHO.owner && x.did === 'set_ai_week'), 'The most for a week is as it was.']),
  },
  {
    id: 'details', part: 'Account', name: 'Change your phone number', go: ACCOUNT,
    say: 'Put in another number. It is kept as you leave the box.',
    worked: (now, was) => all([them(now, 'owner').phone !== them(was, 'owner').phone, 'Your number is as it was.']),
  },
  {
    id: 'company', part: 'Account', name: 'Change what is printed for your company', go: () => openSettings('company'),
    say: 'Change the address or the phone number. It is on every certificate and quote from then on, and Lee’s are the same.',
    worked: (now, was) => all([JSON.stringify(by(now.firms, REED)?.company) !== JSON.stringify(by(was.firms, REED)?.company), 'Your company’s details are as they were.']),
  },
  {
    id: 'email', part: 'Account', name: 'Change the email you sign in with, and the password', go: ACCOUNT,
    say: 'Press Change email, put in any other, and press Change it. A link would go to it first, to show that it is yours. Here it is taken to have been pressed. Then press Change password, and put in a made-up one.',
    worked: (now, was) => all([them(now, 'owner').email !== them(was, 'owner').email, 'Your email is as it was.'], [did(now, 'owner', 'password'), 'The password is as it was.']),
  },
  {
    id: 'leave', part: 'Account', name: 'Sign out', go: ACCOUNT, press: true,
    say: 'Press Sign out. You are yourself again, on your own page, with everything of yours as you left it.',
  },
])

const STAFF = as('staff', [
  {
    id: 'theirs', part: 'The company’s builds', name: 'Go on with the build that Sam started', after: 'owner/job', go: to({ screen: 'jobs' }),
    say: 'It is in your list as it is in Sam’s. Open it, and put something on it. Sam has what you did at once.',
    worked: (now, was) => all([changed(now, was, REED, 'staff').some(({ had }) => !had), 'The new build is as Sam left it.']),
  },
  {
    id: 'assets', part: 'The company’s builds', name: 'Put something on the register', go: at(JOBS.park, { tab: 'assets' }),
    say: 'On Mill Lane Business Park press the plus at the top, choose what it is, and press the plan where it is. Or open one that is there and press Add test: the day it is due again moves on.',
    worked: (now, was) => all([changed(now, was, REED, 'staff').some(({ p, had }) => p.id === JOBS.park && JSON.stringify(p.assets) !== JSON.stringify(had?.assets ?? [])), 'The register is as it was.']),
  },
  {
    id: 'progress', part: 'The company’s builds', name: 'Write up a day', go: at(JOBS.weir, { tab: 'progress' }),
    say: 'Open Keep track of how far on it is, and press what kind of work it is. Then press End of day, and say who was there, for how long, and how far it has got.',
    worked: (now, was) => all([changed(now, was, REED, 'staff').some(({ p, had }) => (p.progress?.days.length ?? 0) > (had?.progress?.days.length ?? 0)), 'No day has been written up.']),
  },
  {
    id: 'furnish', part: 'Furniture and buildings', name: 'Furnish a house', go: at(JOBS.weir, { tab: 'model', mode: '3d' }),
    say: 'Press Furniture under the drawing, then Furnish it all: every room has what is usual in one like it. Press a bed or a table to move it, turn it or give it another colour. Anything else in the list goes in with a press on the drawing.',
    worked: (now, was) => {
      const n = (p?: Project) => p?.assets.filter(isPlain).length ?? 0
      return all([changed(now, was, REED, 'staff').some(({ p, had }) => n(p) > n(had)), 'There is no more furniture on it than there was.'])
    },
  },
  {
    id: 'glass', part: 'Furniture and buildings', name: 'Put a conservatory on a house', go: at(JOBS.weir, { tab: 'model', mode: '2d' }),
    say: 'Press Build, then Conservatory, and press the outside wall that it goes against. Press it to have it another size or shape, or with another roof. Beside it are Garage door, and Ready-made, which has porches, bays and more to put on in the same way.',
    worked: (now, was) => {
      const n = (p?: Project) => p?.buildings.flatMap((b) => b.levels.flatMap((l) => l.rooms)).filter((r) => r.make?.glass).length ?? 0
      return all([changed(now, was, REED, 'staff').some(({ p, had }) => n(p) > n(had)), 'There is no conservatory on it yet.'])
    },
  },
  {
    id: 'own', part: 'Furniture and buildings', name: 'Make one of your own, and offer it to everybody', go: to({ screen: 'things', thingId: undefined }),
    say: 'Open anything in the Library and press Make one like it. Give it another name, size or colour, and press Keep it. It is under Mine from then on, for Sam as well, and goes on a build like any other. Then press Offer it to everybody: Alex Carter looks at it first.',
    worked: (now, was) => {
      const own = added(now, was, 'library').filter((x) => x.firm_id === REED)
      return all([own.length, 'There is nothing new in the company’s library.'], [own.some((x) => x.state !== 'mine'), 'It has not been offered to everybody.'])
    },
  },
  {
    id: 'pat', part: 'PAT testing', name: 'Test what plugs in, one after another', after: 'staff/furnish', go: at(JOBS.weir, { tab: 'assets', pat: 'round' }),
    say: 'Press Start, and what plugs in comes up in turn, room by room. Say how it looks, put in what the tester reads, and press Pass or Fail: then the next one is there. Not tested asks why not. Certificate, at the end, has them all on the PAT register.',
    worked: (now, was) => {
      const tests = (p?: Project) => p?.assets.filter(toTest).reduce((n, a) => n + a.pat.length, 0) ?? 0
      return all([changed(now, was, REED, 'staff').some(({ p, had }) => p.id === JOBS.weir && tests(p) > tests(had)), 'Nothing that plugs in has been tested.'])
    },
  },
  {
    id: 'quick', part: 'Certificates', name: 'Fill in a certificate one thing at a time', go: at(JOBS.weir, { tab: 'certs' }),
    say: 'Press Start a certificate, choose Minor Works and the circuit that it is for, and press Start it, with One thing at a time chosen under it. It asks for one thing after another, and offers what is usual. The last step says what is missing, and is where you sign it and issue it.',
    worked: (now, was) => all([certs(now, was, REED, (c) => c.formId === 'meiwc').length, 'There is no new certificate for minor works.'], [certs(now, was, REED, (c) => c.formId === 'meiwc' && c.status === 'issued').length, 'It has not been issued.']),
  },
  {
    id: 'note', part: 'Notes', name: 'Share a note with somebody in another company', go: at(JOBS.weir, { tab: 'notes' }),
    say: 'Write one in the box at the top, and press the plus. Then press the sign for sharing on it, and Somebody who is not here, and put in Alex Carter’s email: alex@carter.example.',
    worked: (now, was) => all([added(now, was, 'shown').some((x) => x.from_firm === REED && x.ready), 'No note has been shared.']),
  },
  {
    id: 'no-pay', part: 'Account', name: 'See that there is nothing to pay', go: ACCOUNT,
    say: 'The page says whose company you are with, and that whoever set it up pays. There is no team to see to, and no card.',
  },
  {
    id: 'feedback', part: 'Account', name: 'Tell whoever runs the app about something', go: FEEDBACK,
    say: 'Press Say something, choose what kind of thing it is, write it, and send it. Alex Carter has it straight away.',
    worked: (now, was) => all([added(now, was, 'feedback').some((x) => x.user_id === WHO.staff), 'Nothing has been sent.']),
  },
])

const FREE = as('free', [
  {
    id: 'no', part: 'Builds from others', name: 'Turn down a build that was sent to you', go: HOME,
    say: 'Alex Carter has sent Workshop, Low Farm. Press the cross, and say that you do not want it. Alex is told.',
    worked: (now, was) => all([by(now.handed, was.handed.find((x) => x.to_email === them(was, 'free').email)!.id)?.status === 'declined', 'It has not been turned down.']),
  },
  {
    id: 'take', part: 'Builds from others', name: 'Add the build that Sam sent you', after: 'owner/hand', go: HOME,
    say: 'Press Add to my builds. It is all there, but for Sam’s prices.',
    worked: (now, was) => {
      const h = added(now, was, 'handed').find((x) => x.from_firm === REED && x.to_email === them(now, 'free').email)
      return all([h?.status === 'taken', 'It has not been added.'], [jobs(now, MARSH).some((j) => j.id === h?.id), 'It was answered, but it is not among your builds.'])
    },
  },
  {
    id: 'hand-back', part: 'Builds from others', name: 'Send a build to Alex, then take it back', go: at(JOBS.walk, { tab: 'more', moreView: 'share' }),
    say: 'Choose Alex Carter, and send it. While it waits for an answer it can be taken back: press Take it back.',
    worked: (now) => all([did(now, 'free', 'handed', (x) => x.do === 'add'), 'It has not been sent.'], [did(now, 'free', 'handed', (x) => x.do === 'take away'), 'It is still to be taken back.']),
  },
  {
    id: 'note', part: 'Notes', name: 'Share a note with Alex, then stop sharing it', go: at(JOBS.walk, { tab: 'notes' }),
    say: 'Write one in the box at the top, and press the plus. Then press the sign for sharing on it, and choose Alex Carter. Alex is then under Who has it: press the cross there, and it is gone from Alex’s list.',
    worked: (now) => all([did(now, 'free', 'shown', (x) => x.do === 'add'), 'No note has been shared.'], [did(now, 'free', 'shown', (x) => x.do === 'take away'), 'Alex still has it.']),
  },
  {
    id: 'steps', part: 'Jobs', name: 'Go through a job that Robin has shared', after: 'trade/steps', go: to({ screen: 'shared' }),
    say: 'It is on your front page, and at the top of this list. Press Go through it. Each scene is looked at where it is on the build, with what is meant in red, and says what is to be done there. Press Next for the one after.',
    worked: (now) => all([now.shown.some((x) => x.kind === 'steps' && x.to_email === them(now, 'free').email && x.seen_at), 'It has not been opened.']),
  },
  {
    id: 'customer', part: 'Customers', name: 'Ask a customer to join', go: at(JOBS.walk, { tab: 'more', moreView: 'share' }),
    say: 'Choose Jan Moss, whose house it is, and share it. An email would go, to ask Jan to join. None does here.',
    worked: (now, was) => all([added(now, was, 'invites').some((x) => x.invited_by === WHO.free && x.role === 'customer'), 'Nobody has been asked to join.']),
  },
  {
    id: 'ask', part: 'The AI', name: 'Ask the AI something', after: 'boss/credit', go: ai(JOBS.walk),
    say: 'Ask it what is still to be done on this build. It is made up here, and knows only a few things, but what it does to a build is really done.',
    worked: (now) => all([answered(now, 'free'), 'It has not said anything yet.']),
  },
  {
    id: 'answer', part: 'Feedback', name: 'Read what Alex said, and answer', after: 'boss/feedback', go: FEEDBACK,
    say: 'What Alex wrote is under what you wrote. Press Add to it, and answer.',
    worked: (now, was) => all([said(now, was, 'free', 'them'), 'You have not answered.']),
  },
])
/** The AI has said something to them. */
function answered(now: Tables, who: Who): boolean {
  return now.ai_said.some((x) => x.who === 'ai' && now.ai_chats.some((c) => c.id === x.chat_id && c.owner_id === WHO[who]))
}

const UNPAID = as('unpaid', [
  {
    id: 'look', part: 'Before paying', name: 'Look at a build, and try to change it', go: at(JOBS.nina, { tab: 'model' }),
    say: 'Everything opens and prints, and nothing can be changed or made. The bar along the top says why, and where to put that right.',
  },
  {
    id: 'back', part: 'Before paying', name: 'Go to pay, and come back without paying', go: ACCOUNT,
    say: 'Press Start your membership, then Go back without paying. Nothing has changed, and the page says so.',
    worked: (now) => all([didNotPay(now, 'unpaid', 'billing/start'), NOT_PAID]),
  },
  {
    id: 'pay', part: 'Paying', name: 'Start the membership', go: ACCOUNT,
    say: 'Press Start your membership, and pay on the page that opens. The bar along the top is gone.',
    worked: (now) => all([did(now, 'unpaid', 'billing/start') && paying(now, { firm: SPARK }), 'The membership has not been started.']),
  },
  {
    id: 'ai', part: 'Paying', name: 'Start the AI, paid by the same card', after: 'unpaid/pay', go: ACCOUNT,
    say: 'Under The AI press Start, paid by Visa ending 4242. There is nothing to pay now: £10 is taken each time that £10 of it has been used.',
    worked: (now) => all([now.ai_tabs.some((x) => x.firm_id === SPARK && x.agreed_at) || did(now, 'unpaid', 'billing/ai-yes'), 'The AI has not been started.']),
  },
  {
    id: 'job', part: 'Paying', name: 'Start a build now', after: 'unpaid/pay', go: to({ screen: 'jobs' }),
    say: 'Press New build. It is made, and kept in the account.',
    worked: (now, was) => all([added(now, was, 'jobs').some((j) => j.firm_id === SPARK), 'There is no new build.']),
  },
  {
    id: 'stopped', part: 'Paying', name: 'Stop, and see the app shut again', after: 'unpaid/job', go: ACCOUNT,
    say: 'Press Receipts, and stopping, then The day has come, and it has stopped. The builds are all there to look at, and none of them can be changed.',
    worked: (now) => all([did(now, 'unpaid', 'card', (x) => x.do === 'stopped'), 'It has not stopped.'], [paying(now, { firm: SPARK })?.status === 'canceled', 'It was stopped, and has been started again.']),
  },
])

// ───────────────────────── customers ─────────────────────────

const CUSTOMER = as('customer', [
  {
    id: 'day', part: 'Requests', name: 'Choose one of the days you are offered', after: 'boss/days', go: REQUESTS,
    say: 'Under the kitchen lights press the day that suits you, then Yes, that suits me. Alex is told, and it is in the calendar there.',
    worked: (now, was) => all([did(now, 'customer', 'choose_day', (x) => x.request === request(now, was, 'customer', 'fault')?.id), 'No day has been chosen.']),
  },
  {
    id: 'other-days', part: 'Requests', name: 'Ask for another day after all', after: 'customer/day', go: REQUESTS,
    say: 'On the same one press Ask for another day, say when would suit you, and send it. The day you had stands until you are answered. Then be Robin.',
    worked: (now, was) => all([did(now, 'customer', 'other_days', (x) => x.request === request(now, was, 'customer', 'fault')?.id), 'No other day has been asked for.']),
  },
  {
    id: 'ask', part: 'Requests', name: 'Ask for some work, with a photo', go: REQUESTS,
    say: 'Press Request a job, then Show a job, scene by scene or New work. Put a photo with it and days that suit you, and send it.',
    worked: (now, was) => {
      const r = asked(now, was, 'customer', (x) => x.kind !== 'add' && x.status !== 'draft')
      return all([r, 'Nothing new has been sent.'], [r?.files.length || r?.explain, 'It has been sent, but with no photo.'])
    },
  },
  {
    id: 'by-others', part: 'Requests', name: 'Ask for work by another firm to go on your build', go: REQUESTS,
    say: 'Press Request a job, then Work by somebody else. Say what it is, press Pay £5 and send, and on the page that opens Go back without paying. It is kept, to be finished later. Then be Alex.',
    worked: (now, was) => all([asked(now, was, 'customer', (x) => x.kind === 'add'), 'Nothing of the kind has been asked for.'], [didNotPay(now, 'customer', 'billing/request') || asked(now, was, 'customer', (x) => x.kind === 'add' && x.status !== 'draft'), NOT_PAID]),
  },
  {
    id: 'take-back', part: 'Requests', name: 'Change something you asked for, then take it back', go: REQUESTS,
    say: 'On the light in the porch press Change it, put in something else, and save it. Alex has it as it is now. Then press Take it back, and it is gone for both of you.',
    worked: (now, was) => {
      const { id } = was.requests.find((r) => r.customer_id === WHO.customer && r.kind === 'work')!
      return all([did(now, 'customer', 'requests', (x) => x.do === 'change' && x.ids.includes(id)), 'It is as you first asked for it.'], [!by(now.requests, id), 'It is still in the list.'])
    },
  },
  {
    id: 'invoice', part: 'Quotes and invoices', name: 'Open an invoice', go: PAPERS,
    say: 'Press Look at it. It opens as it would be printed, and Alex can see that you have.',
    worked: (now) => all([papers(now, 'customer', 'invoice').some((x) => x.seen_at), 'The invoice has not been opened.']),
  },
  {
    id: 'package', part: 'Account', name: 'Take the package you are offered', after: 'boss/package', go: ACCOUNT,
    say: 'Press Take the package. What you pay changes from the next payment on.',
    worked: (now) => all([now.packages.some((x) => x.customer_email === them(now, 'customer').email && x.status === 'active'), 'The package has not been taken.']),
  },
  {
    id: 'details', part: 'Account', name: 'Change your phone number', go: ACCOUNT,
    say: 'Put in another number. It is kept as you leave the box, and Alex rings that one from now on.',
    worked: (now, was) => all([them(now, 'customer').phone !== them(was, 'customer').phone, 'Your number is as it was.']),
  },
  {
    id: 'feedback', part: 'Account', name: 'Say what you think of the app, then change it', go: FEEDBACK,
    say: 'Press Say something, write it and send it. Until Alex has looked at it, Change it lets you put it another way. What Alex said to the last one is there as well: once you have read it, press Take it away.',
    worked: (now, was) => all([added(now, was, 'feedback').some((x) => x.user_id === WHO.customer), 'Nothing has been sent.'], [did(now, 'customer', 'feedback', (x) => x.do === 'change'), 'It is as you first sent it.']),
  },
  {
    id: 'stop', part: 'Account', name: 'Stop paying', go: ACCOUNT,
    say: 'Press Receipts, and stopping, then They stop it. Everything is there until the day it is paid up to, and the page says which that is.',
    worked: (now) => all([did(now, 'customer', 'card', (x) => x.do === 'stop' || x.do === 'stopped'), 'It has not been stopped.']),
  },
  {
    id: 'leave', part: 'Account', name: 'Sign out', go: ACCOUNT, press: true,
    say: 'Press Sign out. You are yourself again, on your own page.',
  },
])

const PACKAGE = as('package', [
  {
    id: 'see', part: 'Your place', name: 'Look round the café', after: 'boss/share', go: HOME,
    say: 'It is there as soon as Alex has shared it. Open it, look round, and press a certificate to read it.',
  },
  {
    id: 'test', part: 'Requests', name: 'Ask for a test', go: HOME,
    say: 'Press Request a job, then A test. Say what it is for and which days would suit, and send it.',
    worked: (now, was) => all([asked(now, was, 'package', (x) => x.kind === 'test' && x.status !== 'draft'), 'No test has been asked for.']),
  },
  {
    id: 'what', part: 'Your package', name: 'See what your package covers', go: ACCOUNT, press: true,
    say: 'What is in it, what it costs a month, and when the next test is due are all on the page. The membership is in it, so there is nothing more to pay.',
  },
  {
    id: 'date', part: 'Your package', name: 'See when the next test is, now that this one is done', after: 'boss/tested', go: ACCOUNT,
    say: 'The day has moved on to the next one.',
  },
  {
    id: 'still', part: 'Quotes', name: 'Ask whether an old quote still stands', go: PAPERS,
    say: 'At the foot of your first page, under Quotes and invoices, the one for the lights in the yard has run out. Press Ask if it still stands, and send it. Alex has it with whatever else has been asked for.',
    worked: (now, was) => all([asked(now, was, 'package', (x) => x.kind === 'work' && x.status !== 'draft'), 'Nothing has been asked.']),
  },
])

const LET_IN = as('let-in', [
  {
    id: 'quote', part: 'Quotes', name: 'Open a quote', go: PAPERS,
    say: 'Press Look at it. It opens as it would be printed, and Alex can see that you have.',
    worked: (now) => all([papers(now, 'let-in', 'quote').some((x) => x.seen_at), 'The quote has not been opened.']),
  },
  {
    id: 'no', part: 'Quotes', name: 'Say no, then change your mind', go: PAPERS,
    say: 'Press No thanks. Then press Change my answer: it is there to be answered again.',
    worked: (now) => all([did(now, 'let-in', 'answer_paper', (x) => x.said === 'no'), 'You have not said no to it.'], [did(now, 'let-in', 'answer_paper', (x) => x.said !== 'no'), 'The answer has not been changed.']),
  },
  {
    id: 'accept', part: 'Quotes', name: 'Accept it', go: PAPERS,
    say: 'Press Accept it. Then be Robin, who has your answer on the build.',
    worked: (now) => all([papers(now, 'let-in', 'quote').some((x) => x.answer === 'yes'), 'The quote has not been accepted.']),
  },
])

const NOT_PAID_YET = as('not-paid', [
  {
    id: 'waiting', part: 'Before paying', name: 'See what is waiting for you', go: HOME,
    say: 'Two builds are named, and cannot be opened yet. A quote and a package are there too, and so is whoever sent them.',
  },
  {
    id: 'quote', part: 'Before paying', name: 'Open your quote', go: HOME,
    say: 'Press Look at it. A quote costs nothing to see, whether or not you ever pay for the app.',
    worked: (now) => all([papers(now, 'not-paid', 'quote').some((x) => x.seen_at), 'The quote has not been opened.']),
  },
  {
    id: 'answer', part: 'Before paying', name: 'Answer it', go: HOME,
    say: 'Press Accept it, or No thanks. Alex is told either way.',
    worked: (now) => all([papers(now, 'not-paid', 'quote').some((x) => x.answer), 'The quote has not been answered.']),
  },
  {
    id: 'ask', part: 'Before paying', name: 'Ask for some work', go: HOME,
    say: 'Under your electrician press Request a job, and send it. That costs nothing either.',
    worked: (now, was) => all([asked(now, was, 'not-paid', (x) => x.status !== 'draft'), 'Nothing has been asked for.']),
  },
  {
    id: 'back', part: 'Before paying', name: 'Go to pay, and come back without paying', go: HOME,
    say: 'Press Start, then Go back without paying. The page is as it was, and says that nothing has been paid.',
    worked: (now) => all([didNotPay(now, 'not-paid', 'billing/start') || didNotPay(now, 'not-paid', 'billing/package'), NOT_PAID]),
  },
  {
    id: 'pay', part: 'Paying', name: 'Start the membership', go: HOME,
    say: 'Press Start, and pay on the page that opens. The app opens by itself.',
    worked: (now) => all([paying(now, { who: 'not-paid' })?.status === 'active', 'The membership has not been started.']),
  },
  {
    id: 'build', part: 'Paying', name: 'Look round your house', after: 'not-paid/pay', go: HOME,
    say: 'Both builds are there now. Open 14 Orchard Close and look round it in 3D.',
  },
  {
    id: 'package', part: 'Paying', name: 'Take the package as well', after: 'not-paid/pay', go: ACCOUNT,
    say: 'Press Take the package. It has the membership in it, so you pay the one price for both.',
    worked: (now) => all([now.packages.some((x) => x.customer_email === them(now, 'not-paid').email && x.status === 'active'), 'The package has not been taken.']),
  },
])

const ASKED = as('asked', [
  {
    id: 'join', part: 'Joining', name: 'Join', go: HOME,
    say: 'This is what is there once the link in the email has been pressed. Put in your name and a password of 8 letters or more, tick that you agree, and press Start.',
    worked: (now) => all([them(now, 'asked').agreed_at, 'You have not joined yet.']),
  },
  {
    id: 'quote', part: 'Your quote', name: 'Open the quote that is waiting', after: 'asked/join', go: PAPERS,
    say: 'It was sent before you joined, and is there all the same. Press Look at it.',
    worked: (now) => all([papers(now, 'asked', 'quote').some((x) => x.seen_at), 'The quote has not been opened.']),
  },
  {
    id: 'answer', part: 'Your quote', name: 'Answer it', after: 'asked/join', go: PAPERS,
    say: 'Press Accept it, or No thanks.',
    worked: (now) => all([papers(now, 'asked', 'quote').some((x) => x.answer), 'The quote has not been answered.']),
  },
])

// ───────────────────────── the clients from the films ─────────────────────────

const HOME_CLIENT = as('home', [
  {
    id: 'look', part: 'Your house', name: 'Look round it', go: at(COPIES.home, { tab: 'model', mode: '3d' }),
    say: 'Turn it with a finger or the mouse, then press Walk and go in at the front door. Open a door, and go up the stairs.',
  },
  {
    id: 'switch', part: 'Your house', name: 'Turn a light on and off', go: at(COPIES.home, { tab: 'model', mode: 'walk', operate: true }), press: true,
    say: 'Walk up to a switch and press it. The light it works comes on. In your own house this shows which switch is which.',
  },
  {
    id: 'fuse', part: 'Your house', name: 'Find what a fuse is for', go: at(COPIES.home, { tab: 'circuits' }), press: true,
    say: 'Press one on the fuse board, then Show me where. Everything on it is lit up in the house.',
  },
  {
    id: 'cert', part: 'Your house', name: 'Read a certificate', go: at(COPIES.home, { tab: 'certs' }),
    say: 'Three have been issued. Open one, and look at its PDF. It can be saved or sent on from there.',
  },
  {
    id: 'photos', part: 'Your house', name: 'See the photos, the notes and the readings', go: at(COPIES.home, { tab: 'more', moreView: 'photos' }),
    say: 'Each photo says what it is of, and takes you to it. Under Notes is what was written down for you, and under Readings what each circuit came to when it was tested.',
  },
  {
    id: 'want', part: 'Asking for work', name: 'Show where you would like something', go: show(),
    say: 'Choose something, a socket say, and press the wall where you would like it. Then press Send, choose the days that suit you, and send it.',
    worked: (now, was) => all([asked(now, was, 'home', (x) => x.wants?.length && x.status !== 'draft'), 'Nothing that you showed has been sent.']),
  },
  {
    id: 'explain', part: 'Asking for work', name: 'Show a job, scene by scene', go: show(true),
    say: 'Press what it is about, and say what you would like done there. Press New scene if there is more to it, on the plan or walking round. Then press Finish, and Send. You can make as many jobs as you like, and send each by itself.',
    worked: (now, was) => all([asked(now, was, 'home', (x) => x.explain?.steps?.length && x.status !== 'draft'), 'Nothing that you showed scene by scene has been sent.']),
  },
  {
    id: 'accept', part: 'From your electrician', name: 'Accept the quote for what you asked for', after: 'boss/quote', go: PAPERS,
    say: 'Press See it in 3D to look at where each thing goes, then Accept it.',
    worked: (now, was) => all([added(now, was, 'papers').some((x) => x.customer_email === them(now, 'home').email && x.answer === 'yes'), 'The new quote has not been accepted.']),
  },
  {
    id: 'booked', part: 'From your electrician', name: 'See the day that is booked', after: 'boss/yes', go: REQUESTS,
    say: 'The day is with what you asked for, and on your first page as well. Press Put it in my calendar.',
  },
])

const TRADE = as('trade', [
  {
    id: 'wire', part: '8 Orchard Road, half way through', name: 'Put something in, and see it wired', go: at(JOBS.half, { tab: 'model', mode: '2d' }),
    say: 'Choose a socket or a light under Electrics, and press where it goes. It is put on the right circuit, with its cable, by itself.',
    worked: (now, was) => {
      const had = new Set(job(was, CARTER, JOBS.half).points.map((x) => x.id))
      const fresh = job(now, CARTER, JOBS.half).points.filter((x) => !had.has(x.id))
      return all([fresh.length, 'Nothing new is on the drawing.'], [fresh.some((x) => x.circuitId), 'It is on the drawing, but on no circuit.'])
    },
  },
  {
    id: 'test', part: '8 Orchard Road, half way through', name: 'Test a circuit', go: at(JOBS.half, { tab: 'test' }),
    say: 'The shower and the garage are still to be tested. Press Carry on testing. It asks for one reading at a time and says what each should be: put one in, and press Next.',
    worked: (now, was) => {
      const readings = (t: Tables) => job(t, CARTER, JOBS.half).circuits.reduce((n, c) => n + Object.values(c.test).filter((v) => v !== undefined).length, 0)
      return all([readings(now) > readings(was), 'No reading has been put in.'])
    },
  },
  {
    id: 'fault', part: '8 Orchard Road, half way through', name: 'Write down something that is wrong', go: at(JOBS.half, { tab: 'notes' }),
    say: 'Press Observation. Say what is wrong and where, and choose its code. It goes on the report.',
    worked: (now, was) => all([job(now, CARTER, JOBS.half).observations.some((o) => o.text && !job(was, CARTER, JOBS.half).observations.some((x) => x.id === o.id)), 'Nothing new has been written down.']),
  },
  {
    id: 'fine', part: '8 Orchard Road, half way through', name: 'Say that something is right as it is', go: at(JOBS.half, { tab: 'notes' }),
    say: 'What does not look right on the build is in its Notes. Press one to see where it is, and then It is fine. For what is to be put right it asks why, and that is kept with your name and the day. It is under Checked from then on, and can be put back in the list.',
    worked: (now, was) => {
      const said = (t: Tables) => [job(t, CARTER, JOBS.half), ...job(t, CARTER, JOBS.half).certificates].reduce((n, x) => n + Object.keys(x.checked ?? {}).length, 0)
      return all([said(now) > said(was), 'Nothing has been said to be fine.'])
    },
  },
  {
    id: 'progress', part: '8 Orchard Road, half way through', name: 'Write up today', go: at(JOBS.half, { tab: 'progress' }),
    say: 'Press End of day. Say how long you were there, what you did and how far it has got. It works out when the work will be finished.',
    worked: (now, was) => {
      const days = (t: Tables) => JSON.stringify(job(t, CARTER, JOBS.half).progress?.days.filter((d) => d.date === today()) ?? [])
      return all([days(now) !== days(was), 'Nothing is down for today.'])
    },
  },
  {
    id: 'cert', part: '8 Orchard Road, half way through', name: 'Finish its certificate, and issue it', go: at(JOBS.half, { tab: 'certs' }),
    say: 'It has been begun. Open it, press Check and issue, and put right what is missing: each line takes you to it. Sign it, then issue it.',
    worked: (now, was) => all([certs(now, was, CARTER, (c) => c.status === 'issued').length, 'No certificate has been issued.']),
  },
  {
    id: 'ask', part: 'The AI', name: 'Have the AI put something in', go: ai(JOBS.half),
    say: 'Ask it to put a double socket in the study. It is made up here, and knows only a few things, but what it does to the build is really done, and can be undone.',
    worked: (now) => all([answered(now, 'trade'), 'It has not said anything yet.'], [now.ai_said.some((x) => x.who === 'did' && !x.more?.wrong && !x.more?.dropped && by(now.ai_chats, x.chat_id)?.owner_id === WHO.trade), 'It has answered, but has not done anything.']),
  },
  {
    id: 'quote', part: 'Quotes and invoices', name: 'Write a quote for somebody new', go: PAPERS,
    say: 'Press Quote, then Straight to a client. Say what it is for, and who, with any email, and press Start the quote. Add a line with a price, press Send the quote, then I have sent it another way.',
    worked: (now, was) => {
      // one for somebody new is on a job that was not there: what Alex sends Pat is not it
      const fresh = jobs(now, CARTER).filter((j) => !was.jobs.some((x) => x.firm_id === CARTER && x.id === j.id))
      return all([fresh.some((j) => papersOf(j.data).some((q) => quoteStep(q) !== 'draft')), 'No other quote has been sent.'])
    },
  },
  {
    id: 'again', part: 'Quotes and invoices', name: 'Send it again at another price, then take it back', after: 'trade/quote', go: PAPERS,
    say: 'Open the quote that you wrote. Press Send it again, then Send it to their account. Change its price, press Send it again, then Bring theirs up to date: they have the one, as it is now. Then press Take it back, on the line that says whose account it is in. No email goes from here.',
    worked: (now) => {
      const those = (how: string): ID[] => (now.did ?? []).flatMap((x) => (x.by === WHO.trade && x.did === 'papers' && x.do === how && !x.no ? x.ids : []))
      // it is put there, said to be ready, and then the same again
      const again = those('add').filter((id) => those('change').filter((x) => x === id).length > 1)
      return all([those('add').length, 'It is in nobody’s account yet.'], [again.length, 'It has not been sent again.'], [again.some((id) => !by(now.papers, id)), 'It is still in their account.'])
    },
  },
  {
    id: 'answer', part: 'Quotes and invoices', name: 'See that Morgan said yes', after: 'let-in/accept', go: PAPERS,
    say: 'The quote for the lights in the loft room says that it was accepted, without anybody touching it.',
    worked: (now) => all([loft(now) === 'accepted', 'It does not say so on the build yet.']),
  },
  {
    id: 'invoice', part: 'Quotes and invoices', name: 'Make the invoice from it, and have it paid', after: 'trade/answer', go: PAPERS,
    say: 'On the same one press Make the invoice. Send it, or say that you have. Then press Paid, under Where it has got to.',
    worked: (now, was) => {
      const paid = (t: Tables) => jobs(t, CARTER).flatMap((j) => papersOf(j.data).filter((q) => q.invoice?.paid)).length
      return all([papersOf(job(now, CARTER, JOBS.church)).some((q) => q.invoice), 'There is no invoice for it.'], [paid(now) > paid(was), 'It has not been paid.'])
    },
  },
  {
    id: 'job', part: 'Requests', name: 'Start a build for what somebody asked for', go: REQUESTS,
    say: 'Dee Walsh’s kitchen lights are on no build yet. Press Start a build for it, then Create: Dee’s name and number are on it already. What Dee asked for is the first of the jobs on it, and the two are joined from then on.',
    worked: (now, was) => {
      const r = request(now, was, 'customer', 'fault')
      return all([r?.job_id && jobs(now, CARTER).some((j) => j.id === r.job_id), 'There is no build for the kitchen lights.'])
    },
  },
  {
    id: 'by-others', part: 'Requests', name: 'Accept work by another firm, with its certificate', after: 'work/by-others', go: REQUESTS,
    say: 'Erin Cole has had a heater put in by another firm. Press Accept, then Put the certificate on the build, if one came with it. Back here, press Bring their copy up to date: it is on Erin’s build from then on.',
    worked: (now, was) => {
      const r = asked(now, was, 'work', (x) => x.kind === 'add')
      const n = (t: Tables) => job(t, CARTER, JOBS.work).certificates.length
      return all([r?.status === 'accepted', 'It has not been accepted.'], [!r?.files.length || n(now) > n(was), 'Its certificate is not on the build.'], [r?.done_at, 'Erin’s build is as it was.'])
    },
  },
  {
    id: 'done', part: 'Requests', name: 'Say that something is done', go: REQUESTS,
    say: 'The test of the café is booked for today. Press It is done: Ali Khan can see that at once. It is then under Finished with, where Make an invoice begins the invoice for it, and Not done after all takes back what you said.',
    worked: (now, was) => all([request(now, was, 'package', 'test')?.done_at, 'It is still to be done.']),
  },
  {
    id: 'keep', part: 'Requests', name: 'Keep a day as it is', after: 'customer/other-days', go: REQUESTS,
    say: 'Dee Walsh would like another day for the kitchen lights. Press Keep it as it is. She is told.',
    worked: (now, was) => {
      const r = request(now, was, 'customer', 'fault')
      const about = (now.did ?? []).filter((x) => x.request === r?.id && !x.no)
      const askedAt = about.map((x) => x.by === WHO.customer && x.did === 'other_days').lastIndexOf(true)
      // to put it on a job, or only to look at it, is no answer
      const told = about.slice(askedAt + 1).some((x) => x.by === WHO.trade && (x.did === 'answer_request' || x.what?.stay || x.what?.day || x.what?.offers))
      return all([askedAt >= 0, 'She has not asked for another day yet.'], [told && !r?.move_at, 'She is still waiting for an answer.'])
    },
  },
  {
    id: 'no', part: 'Requests', name: 'Say no to something, then take that back', go: REQUESTS,
    say: 'On one that is waiting for an answer press Say no, and say why. They are told, and it is then under Finished with. Press Take my answer back there, and it waits to be answered again.',
    worked: (now) => {
      const no = (now.did ?? []).filter((x) => x.by === WHO.trade && x.did === 'answer_request' && x.outcome === 'declined' && !x.no)
      return all([no.length, 'Nobody has been told no.'], [no.some((x) => by(now.requests, x.request)?.status !== 'declined'), 'Your answer is still to be taken back.'])
    },
  },
  {
    id: 'lesson', part: 'Learning', name: 'Go through a lesson, and answer what it asks', go: to({ screen: 'learning', lesson: undefined, slide: undefined }),
    say: 'Press any of them. What each slide speaks of is there beside the words, on one of the app’s own builds, to turn and go round. Where there is a question, press what you think: it says whether that is right, and why. Press Done at the end, and it is ticked off.',
    worked: (now, was) => all([now.lessons_done.some((x) => x.who === WHO.trade && !was.lessons_done.some((y) => y.who === x.who && y.lesson === x.lesson)), 'No lesson has been gone through to the end.']),
  },
  {
    id: 'steps', part: 'Sharing', name: 'Share a job with another engineer', go: at(JOBS.half, { tab: 'jobs' }),
    say: 'Open Two sockets to move, press Share, and choose Jo Marsh. Jo has the drawing with it, the name of the build and where it is, and nothing else of it. To make one of your own, press New job. Then be Jo.',
    // sent once more to somebody who has it, with something new in it, is sent as well
    worked: (now, was) => all([now.shown.some((x) => x.kind === 'steps' && x.from_firm === CARTER && x.ready && x.sent_at !== by(was.shown, x.id)?.sent_at), 'It has not been shared with anybody.']),
  },
  {
    id: 'stop', part: 'Sharing', name: 'Change what a customer sees, then stop sharing', go: at(JOBS.workshop, { tab: 'more', moreView: 'share' }),
    say: 'Pat Lowe has the workshop. Press What they see, open What they will see, leave something out and press Bring theirs up to date. Then press Stop: it is gone from Pat’s list.',
    worked: (now, was) => {
      const x = was.copies.find((c) => c.job_id === JOBS.workshop)!
      return all([did(now, 'trade', 'copies', (y) => y.do === 'change' && y.ids.includes(x.id)), 'What Pat sees is as it was.'], [!by(now.copies, x.id), 'Pat still has it.'])
    },
  },
])
/** How far the quote that Morgan has to answer has got, on the job itself. */
function loft(t: Tables): string | undefined {
  const row = t.papers.find((x) => x.job_id === JOBS.church && x.customer_email === them(t, 'let-in').email && x.kind === 'quote')
  const q = papersOf(job(t, CARTER, JOBS.church)).find((x) => (x.id ?? 'first') === row?.paper_id)
  return q && quoteStep(q)
}

const SITE = as('site', [
  {
    id: 'plots', part: 'Orchard Rise', name: 'Look round the site', go: at(COPIES.site, { tab: 'model', mode: '3d' }),
    say: 'Turn it round, then press Walk and go up the road. Go into plot 1, the show home.',
  },
  {
    id: 'cert', part: 'Orchard Rise', name: 'Find the certificate for a plot', go: at(COPIES.site, { tab: 'certs' }),
    say: 'There is one for each plot and one for the road. Open one, and look at its PDF.',
  },
  {
    id: 'due', part: 'Orchard Rise', name: 'See what is on the site, and when it is due', go: at(COPIES.site, { tab: 'assets' }),
    say: 'Every post, pillar and board has a line, with its make and the day it is to be looked at. Press one, then Show it on the plan.',
  },
  {
    id: 'progress', part: 'Orchard Rise', name: 'See how far on the site is', go: at(COPIES.site, { tab: 'progress' }),
    say: 'Every plot has a line, with how far on it is. Under them is each day: who was there, for how long, and what they did. While a job is going on, it says when it will be finished.',
  },
  {
    id: 'ask', part: 'Asking for work', name: 'Ask for something on a plot', go: REQUESTS,
    say: 'Press Request a job, say what is wanted and on which plot, choose the days that suit, and send it.',
    worked: (now, was) => all([asked(now, was, 'site', (x) => x.status !== 'draft'), 'Nothing has been asked for.']),
  },
  {
    id: 'ai-refused', part: 'Paying', name: 'See £10 for the AI refused, and put it right', go: ai(COPIES.site),
    say: 'Ask it anything, such as what a fuse is for. Rowan has used £9.98 since the last time, so that makes it £10, and the card will not pay. The chat says so, and the AI stops. On the Account page press Use another card, and give one that pays: the £10 is taken, and it carries on.',
    worked: (now, was) => all([now.ai_payments.some((x) => x.customer_id === WHO.site && x.status === 'refused'), 'Nothing has been refused.'], [aiPaid(now, was, (x) => x.customer_id === WHO.site), 'It is still to be paid with another card.']),
  },
])

const WORK = as('work', [
  {
    id: 'find', part: 'Your places', name: 'Find one of twelve places', go: HOME,
    say: 'Put a word of it in the box above the list: Quay, or High Street. Open it from there.',
  },
  {
    id: 'due', part: 'Your places', name: 'See what is due next', go: HOME, press: true,
    say: 'Each place says when it is to be tested again. Where that is soon, there is a button beside it: Ask for a test.',
  },
  {
    id: 'cert', part: 'Your places', name: 'Read the report on a building', go: at(COPIES.work, { tab: 'certs' }),
    say: 'Harbour House has a report on its wiring, and more for the fire alarm, the emergency lights, the fire extinguishers, what plugs in and a charger. Open one, and look at its PDF.',
  },
  {
    id: 'test', part: 'Asking for work', name: 'Ask for a test at one of them', go: REQUESTS,
    say: 'Press Request a job, then A test. Choose which place, say what it is for and which days would suit, and send it.',
    worked: (now, was) => all([asked(now, was, 'work', (x) => x.kind === 'test' && x.status !== 'draft'), 'No test has been asked for.']),
  },
  {
    id: 'by-others', part: 'Asking for work', name: 'Have work by another firm put on a build', go: REQUESTS,
    say: 'Press Request a job, then Work by somebody else. Say who did it, and put the certificate with it if there is one. Press Pay £5 and send, and pay on the page that opens.',
    worked: (now, was) => all([asked(now, was, 'work', (x) => x.kind === 'add'), 'Nothing of the kind has been asked for.'], [asked(now, was, 'work', (x) => x.kind === 'add' && x.paid_at), 'It has not been paid for, so it has not gone.']),
  },
])

export const TASKS: Task[] = [...BOSS, ...OWNER, ...STAFF, ...FREE, ...UNPAID, ...CUSTOMER, ...PACKAGE, ...LET_IN, ...NOT_PAID_YET, ...ASKED, ...HOME_CLIENT, ...TRADE, ...SITE, ...WORK, ...AI_TASKS, ...TEAM_TASKS, ...TEAM_AI_TASKS]
