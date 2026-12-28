// What a demo is played in: a made-up company with its customers and its jobs, and, where people sign in, a made-up account
// for it as well. Everything a page asks for in a demo comes from here, and nothing of the person's own is touched.

import type { StoreApi } from 'zustand'
import { accountsOn } from '../account/config'
import { type Standing, useAccount } from '../account/state'
import { useImporting } from '../certs/importing'
import { useSendingCert } from '../certs/sending'
import { useTelling } from '../features/feedback'
import { useClientPage, useJobMenu, useJobSheet, useLogging, useSettingsAt, useSought } from '../features/jobs'
import { useSending } from '../features/papers'
import { useShareNote } from '../features/shareNote'
import { useToSee } from '../features/Today'
import { addQuietly, useStore } from '../model/store'
import { useConfirm } from '../ui/kit'
import { usePdf } from '../ui/pdf'
import { madeFirm } from './firm'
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
const OVER: AnyStore[] = [useSending, useSendingCert, useShareNote, useImporting, useTelling, useJobMenu, useClientPage, useJobSheet, useSettingsAt, useLogging, useSought, usePdf, useConfirm, useToSee]
const afresh = (of: AnyStore[]) => of.forEach((s) => s.setState(s.getInitialState(), true))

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
        import('../account/shown'),
        import('../account/boardPhoto'),
        import('../platform/me'),
        import('../platform/who'),
      ])
    : undefined

export async function makeWorld(): Promise<World> {
  const parts = accountsOn && accountParts()
  if (!parts)
    return {
      canKeep: true,
      async reset(_as, bare) {
        afresh(OVER)
        if (!bare) await jobsOut()
      },
      away: () => afresh(OVER),
      gone: () => afresh(OVER),
    }

  const [{ madeAccount }, { openServer }, api, sync, papers, requests, people, packs, feedback, shown, boardPhoto, { signedInAs }, { setWho, who }] = await parts
  const { me } = useAccount.getState()
  const theirs: AnyStore[] = [useAccount, papers.usePapers, requests.useRequests, requests.useElectricians, people.usePeople, packs.useDue, feedback.useFeedback, shown.useShown, boardPhoto.useBoards]
  const had = theirs.map((s) => s.getState())
  const whose = who()
  return {
    canKeep: me?.role !== 'customer' && !!me?.may,
    away: () => afresh(OVER),
    // not for ever: with a poor signal it may be a long time
    settled: () => Promise.race([sync.syncDone(), new Promise<void>((_, no) => setTimeout(() => no(new Error('Your jobs are still being saved to your account. Try again in a moment.')), 8000))]),
    async reset(as = hereAs(me) ?? 'engineer', bare) {
      const { me: id, tables, files } = madeAccount(as)
      afresh(OVER)
      api.pretend(openServer(tables, files, id))
      const { data } = await api.db.rpc('standing')
      const name = tables.profiles.find((p) => p.id === id)!.name as string
      setWho(id)
      signedInAs(name)
      const { prices } = useAccount.getState()
      afresh(theirs)
      useAccount.setState({ phase: 'in', me: data, prices: tables.prices[0] as typeof prices, synced: Date.now() })
      if (as === 'customer') await sync.syncCopies()
      else if (!bare) await jobsOut()
      await Promise.all([sync.countAsks(), sync.lookForOffers(), papers.lookForPapers(), feedback.countFeedback()])
    },
    gone() {
      afresh(OVER)
      api.pretend()
      setWho(whose)
      signedInAs(me?.name)
      theirs.forEach((s, i) => s.setState(had[i], true))
    },
  }
}
