// What customers have requested, as it is shown in the calendar and on the dashboard of the Certiphase part, and answering
// it from there. (What it looks like there is in src/certiphase/host.ts.) It is the same list as on the Requests page.

import type { Host, Requested } from '../certiphase/host'
import { useStore } from '../model/store'
import { requestedOf } from './asks'
import { answerIt, lookForRequests, moveIt, type Request, useRequests } from './requests'
import { useAccount } from './state'

let had: { list?: Request[]; people?: unknown; firm?: string; out: Requested[] } = { out: [] }
const one = (id: string): Request => {
  const r = useRequests.getState().list?.find((x) => x.id === id)
  if (!r) throw new Error('This request is no longer available. The customer may have withdrawn it.')
  return r
}

export const requested: NonNullable<Host['requests']> = {
  now() {
    const { list, people } = useRequests.getState()
    const firm = useAccount.getState().me?.firm?.id
    if (had.list !== list || had.people !== people || had.firm !== firm) had = { list, people, firm, out: requestedOf(list ?? [], people, firm) }
    return had.out
  },
  watch: (told) => useRequests.subscribe(told),
  look: () => void lookForRequests(),
  accept: (id, on) => moveIt(one(id), { day: on.day, half: on.half }),
  offer: (id, offers, words) => moveIt(one(id), { offers, words }),
  keep: (id) => moveIt(one(id), { stay: true }),
  decline: (id) => answerIt(one(id), 'declined'),
  open(id) {
    useStore.getState().setUi({ screen: 'requests', from: { label: 'Certiphase', ui: { screen: 'certiphase' } } })
    // the page has a moment to come up first
    setTimeout(() => document.querySelector(`[data-request="${id}"]`)?.scrollIntoView({ block: 'start' }), 400)
  },
}
