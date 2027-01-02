// What the Certiphase section is given of the AI by the app around it: whether it is there for whoever is signed in, whether it is up,
// and the chat itself, which is only fetched once it is opened. It goes in what the section has for its host (../../certiphase/host.ts),
// both for the real company and for the made-up one that can be tried out.

import { lazy } from 'react'
import { useAccount } from '../../account/state'
import type { Host } from '../../certiphase/host'
import type { Account } from '../../certiphase/data/backend'
import type { App } from '../../certiphase/model/access'
import { useStore } from '../../model/store'
import { useTry } from '../../try/state'
import { twice } from '../../ui/lazy'
import { besidePage } from '../state'
import { canAskTeam, openTeamAi, putTeamAway, useTeamAi } from './state'

type Ai = NonNullable<Host['ai']>
let last: { of: string; is: ReturnType<Ai['now']> } = { of: '', is: undefined }

const people = () => twice(() => import('./People'))
const theirs: Ai = {
  now() {
    const { up, busy, news } = useTeamAi.getState()
    const there = canAskTeam()
    const of = there ? [up, !!busy, !!news].join() : ''
    if (of !== last.of) last = { of, is: there ? { up, busy: !!busy, news: !!news } : undefined }
    return last.is
  },
  watch(told) {
    const stop = [useTeamAi.subscribe(told), useAccount.subscribe(told), useStore.subscribe((s, was) => void (s.settings !== was.settings && told())), useTry.subscribe(told)]
    return () => stop.forEach((off) => off())
  },
  open: openTeamAi,
  away: putTeamAway,
  aside: () => void (besidePage() || putTeamAway()),
  Chat: lazy(() => twice(() => import('./TeamChat'))),
}
const bosses: Ai = {
  ...theirs,
  // it is one card among others on their dashboard: where it cannot be fetched, the rest is as it is without it
  Spent: lazy(() => twice(() => import('./Spent')).catch(() => ({ default: () => null }))),
  people: {
    give: async (a: Account, app: App, on: boolean) => (await people()).give(a, app, on),
    giveAll: async (list: readonly Account[], on: boolean) => (await people()).giveAll(list, on),
    For: lazy(() => people().then((m) => ({ default: m.For }))),
    All: lazy(() => people().then((m) => ({ default: m.All }))),
  },
}
/** What of it goes in the section for whoever is there. */
export const teamAi = (boss: boolean): Ai => (boss ? bosses : theirs)
