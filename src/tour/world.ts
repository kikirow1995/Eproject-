// What a demo is played in: a made-up company with its customers and its jobs, and, where people sign in, a made-up account
// for it as well. Everything a page asks for in a demo comes from here, and nothing of the person's own is touched.

import type { StoreApi } from 'zustand'
import { accountsOn } from '../account/config'
import { type Prices, type Standing, useAccount } from '../account/state'
import { useTested } from '../account/tested'
import { useImporting } from '../certs/importing'
import { useAsking } from '../certs/looked'
import { useSendingCert } from '../certs/sending'
import { useScene } from '../features/scene'
import { useShot } from '../features/shot'
import { useFine } from '../features/faultList'
import { useTelling } from '../features/feedback'
import { useClientPage, useJobMenu, useJobSheet, useLogging, useSettingsAt, useSought } from '../features/jobs'
import { useSending } from '../features/papers'
import { useWhichJob } from '../features/putItIn'
import { useShareNote } from '../features/shareNote'
import { useMenu } from '../features/things'
import { useToSee } from '../features/Today'
import { useJustPut } from '../model/putting'
import { addQuietly, useStore } from '../model/store'
import { useListed } from '../model/testerlist'
import type { ID } from '../model/types'
import { useConfirm } from '../ui/kit'
import { usePdf } from '../ui/pdf'
import { madeFirm } from './firm'
import type { Files, Tables, Ways } from './server'
import type { As } from './step'

export interface World {
  /** What was built in it can go in with the person's own jobs. */
  canKeep: boolean
  /** Waits for anything still on its way to the account. */
  settled?: () => Promise<void>
  /** Everything as it is at the start of a demo. `as`: whoever it is seen as; `bare`: with no jobs yet, to build one from nothing. */
  reset(as: As | undefined, bare: boolean): Promise<void>
  /** Whatever has come up over the pages, put away. */
  away(): void
  /** The person's own account back. Before their jobs are, while nothing on the screen is theirs yet. */
  gone(): void
}

/** What somebody is here as, for which demos there are and who is signed in while they play. */
export const hereAs = (me: Standing | undefined): As | undefined => (me?.role === 'engineer' && me.firm && !me.firm.owner ? 'staff' : me?.role)

type AnyStore = StoreApi<any>
/** What comes up over a page, or is on its way to one. */
const OVER: AnyStore[] = [useSending, useSendingCert, useShareNote, useImporting, useTelling, useJobMenu, useClientPage, useJobSheet, useSettingsAt, useLogging, useSought, usePdf, useConfirm, useToSee, useShot, useAsking, useMenu, useJustPut, useFine, useWhichJob, useScene]
const afresh = (of: AnyStore[]) => of.forEach((s) => s.setState(s.getInitialState(), true))
/** Whatever has come up over the pages, put away. */
export const nothingOver = () => afresh(OVER)

/** The jobs and the settings of the made-up company, on the device. */
async function jobsOut(): Promise<void> {
  const { settings, jobs } = madeFirm()
  // their own way of looking at the app is kept: light or dark, and whether it gives hints
  useStore.setState((s) => ({ settings: { ...settings, theme: s.settings.theme } }))
  // the one worked on last is at the top
  for (const p of Object.values(jobs).reverse()) await addQuietly(p)
}

/** What a demo of the accounts needs. Only where people sign in: a copy without accounts has none of it (the tests are of both kinds). */
const accountParts = () =>
  __ACCOUNTS__ || import.meta.env.MODE === 'test'
    ? Promise.all([
        import('./account'),
        import('./server'),
        import('../account/api'),
        import('../account/sync'),
        import('../account/papers'),
        import('../account/requests'),
        import('../account/people'),
        import('../account/packs'),
        import('../account/feedback'),
        import('../account/lessons'),
        import('../account/shown'),
        import('../account/boardPhoto'),
        import('../account/library'),
        import('../features/things/making'),
        import('../account/theirs'),
        import('../ai/state'),
        import('../ai/team/state'),
        import('../platform/me'),
        import('../platform/who'),
        import('../ai/spend'),
      ])
    : undefined

/** Somebody made up in the place of whoever is signed in: for a demo of the accounts, and for trying everything out (src/try). */
export interface Stand {
  /** Waits for whatever of the person's own is on its way to their account, and has nothing more asked of it from then on. */
  settled(): Promise<void>
  /** This is who is signed in, in these lists. `more`: where everything is tried out. */
  signIn(tables: Tables, files: Files, id: ID, more?: Ways): Promise<Standing>
  /** What is fetched and counted for them as they come in. After their jobs are there. */
  look(): Promise<void>
  /** Nobody there to be asked. What was still going on for somebody finds that out, and ends. */
  shut(): void
  /** The person's own account back, and what was known of it. Before their jobs are, while nothing on the screen is theirs yet. */
  gone(): void
}

export async function makeStand(): Promise<Stand | undefined> {
  const parts = accountsOn && accountParts()
  if (!parts) return undefined
  const [, { openServer, shutServer }, api, sync, papers, requests, people, packs, feedback, lessons, shown, boardPhoto, library, { useMaking }, { useTheirs }, { useAi }, { useTeamAi }, { signedInAs }, { setWho, who }, { useSpend }] = await parts
  /** All that is known of the account of whoever is signed in. One that is not here would show them their own things in a demo. */
  const theirs: AnyStore[] = [useAccount, useListed, useTested, papers.usePapers, requests.useRequests, requests.useElectricians, people.usePeople, packs.useDue, feedback.useFeedback, lessons.useLessons, shown.useShown, boardPhoto.useBoards, library.useLibrary, useMaking, useAi, useTeamAi, useSpend]
  const asItIs = () => ({ of: theirs.map((s) => s.getState()), who: who(), name: useAccount.getState().me?.name })
  let had = asItIs()
  /** Somebody else has been put in their place. */
  let away = false
  const shut = () => {
    away = true
    api.pretend(shutServer())
  }
  return {
    async settled() {
      if (useAi.getState().busy) throw new Error('Your AI is at work on a build. Wait for it to finish, or stop it, then try again.')
      if (useTeamAi.getState().busy) throw new Error('Your AI is at work in Certiphase. Wait for it to finish, or stop it, then try again.')
      if (boardPhoto.sending()) throw new Error('Your photos are still being sent to be read. Try again in a moment.')
      // not for ever: with a poor signal it may be a long time
      const until = Date.now() + 8000
      const late = () => new Error('Your work is still being saved to your account. Try again in a moment.')
      await Promise.race([sync.syncDone(), new Promise<void>((_, no) => setTimeout(() => no(late()), 8000))])
      // the last of what is done by itself goes on after that. It has their customers in hand, and is to be over before there are any others here
      for (; useTheirs.getState().at.busy; await new Promise((r) => setTimeout(r, 50))) if (Date.now() > until) throw late()
      if (!(await api.quiet())) throw late()
      // as it is now, with whatever has come in meanwhile
      had = asItIs()
      shut()
    },
    async signIn(tables, files, id, more) {
      away = true
      api.pretend(openServer(tables, files, id, more))
      const { data, error } = await api.db.rpc('standing')
      if (error) throw new Error(error.message)
      const me = data as Standing
      setWho(id)
      signedInAs(me.name)
      afresh(theirs)
      useAccount.setState({ phase: me.status === 'removed' ? 'closed' : me.agreed ? 'in' : 'new', me, prices: tables.prices[0] as Prices, synced: Date.now() })
      return me
    },
    async look() {
      if (useAccount.getState().me?.role === 'customer') await sync.syncCopies()
      await Promise.all([sync.countAsks(), sync.lookForOffers(), papers.lookForPapers(), feedback.countFeedback(), sync.countShown(), library.lookForLibrary()])
    },
    shut,
    gone() {
      nothingOver()
      if (!away) return
      away = false
      api.pretend()
      setWho(had.who)
      signedInAs(had.name)
      theirs.forEach((s, i) => s.setState(had.of[i], true))
      // one of theirs may still be being read
      boardPhoto.follow()
    },
  }
}

export async function makeWorld(): Promise<World> {
  const stand = await makeStand()
  if (!stand)
    return {
      canKeep: true,
      async reset(_as, bare) {
        nothingOver()
        if (!bare) await jobsOut()
      },
      away: nothingOver,
      gone: nothingOver,
    }

  const { madeAccount, sentIn } = await import('./account')
  const { me } = useAccount.getState()
  return {
    canKeep: me?.role !== 'customer' && !!me?.may,
    away: nothingOver,
    settled: stand.settled,
    async reset(as = hereAs(me) ?? 'engineer', bare) {
      const { me: id, tables, files } = madeAccount(as)
      if (as === 'creator') tables.library.push(sentIn())
      nothingOver()
      await stand.signIn(tables, files, id)
      if (as !== 'customer' && !bare) await jobsOut()
      await stand.look()
    },
    gone: stand.gone,
  }
}
