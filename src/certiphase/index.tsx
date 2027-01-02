// The Certiphase section: jobs, calendar, timesheets, leave and bonuses for the creator and the people who work
// for the company. It is given everything it needs from outside by `host` (see host.ts), so it is the same
// inside EProject as it is on its own.

import './certiphase.css'
import { CloudOff, LogOut, RotateCw } from 'lucide-react'
import { useEffect, useLayoutEffect } from 'react'
import { getReady as read, makesNow, start, useCp, used, wake } from './data/store'
import { letGo } from './data/files'
import type { Host } from './host'
import { Shell } from './Shell'
import { Logo } from './ui/brand'
import { Door } from './ui/Door'
import { startLook, useNight } from './ui/look'
import { Btn } from './ui/kit'
import { leaveFor, startNav } from './ui/nav'
import { fetchPieces } from './ui/pieces'

export type { Host, Linked, Rates } from './host'
export { freshen, putAway, useCp, used, wake } from './data/store'
export { arriveAt, leaveFor } from './ui/nav'

/** Which of its pages whoever is here can open. */
const opens = (host: Host) => host.me.boss || (makesNow() && 'makes')

/** Nobody has opened it yet, but they may: what is kept on the device is read, and the rest of its pages are fetched. `on`: and the account is asked from now on what has changed, as it is once it has been opened. */
export const getReady = (host: Host, on = false): Promise<void> => read(host, on).then(() => fetchPieces(opens(host)))

export function Certiphase({ host }: { host: Host }) {
  const [night, flip] = useNight()
  const phase = useCp((s) => s.phase)
  const whose = useCp((s) => s.me.id)
  useLayoutEffect(() => startLook(host), [host])
  useEffect(() => {
    void start(host)
    const stopNav = startNav(host.me.id)
    const again = () => {
      if (document.visibilityState !== 'visible') return
      wake()
      // those that there was no signal for the last time
      if (useCp.getState().phase === 'ready') void fetchPieces(opens(host))
    }
    // not each time it is tapped after an app beside it: it has been in sight all along, and has kept looking by itself
    const events = ['online', 'pageshow'] as const
    events.forEach((e) => addEventListener(e, again))
    document.addEventListener('visibilitychange', again)
    const hands = ['pointerdown', 'keydown'] as const
    hands.forEach((e) => addEventListener(e, used, { capture: true, passive: true }))
    return () => {
      stopNav()
      letGo()
      events.forEach((e) => removeEventListener(e, again))
      document.removeEventListener('visibilitychange', again)
      hands.forEach((e) => removeEventListener(e, used, { capture: true }))
    }
    // the same person, however often the app around it draws itself again
  }, [host.me.id])
  // what is on the screen is never the last person's
  const now = whose === host.me.id ? phase : 'loading'
  // the page first
  useEffect(() => void (now === 'ready' && fetchPieces(opens(host))), [now, host.me.boss])
  return (
    <div className="cp" data-look={night ? 'night' : 'day'}>
      {now === 'ready' ? <Shell night={night} flip={flip} /> : now === 'loading' ? <Loading /> : <Shut phase={now} host={host} />}
    </div>
  )
}

const Loading = () => (
  <div className="cp-loading" role="status">
    <Logo />
    <i aria-hidden="true" />
    <span className="cp-hide">Loading…</span>
  </div>
)

/** Why there is nothing to show, and what to do about it. */
function Shut({ phase, host }: { phase: 'first' | 'setup' | 'closed'; host: Host }) {
  const busy = useCp((s) => s.busy)
  const out = () => void leaveFor(() => (host.back ?? host.signOut)())
  const words = {
    first: { title: 'No connection', under: 'The app needs to download your data once before it can be used offline. It will try again automatically when you have a connection.' },
    setup: host.me.boss
      ? { title: 'Setup required', under: 'The Certiphase section needs to be set up once in your account system. In GitHub, open the EProject repository, go to Actions, choose “Set up accounts” and select “Run workflow”. It takes a couple of minutes and does not change any existing data. Then select Try again.' }
      : { title: 'Setup in progress', under: 'The Certiphase section is still being set up. Try again later.' },
    closed: { title: 'Access not available', under: 'This section is restricted to Certiphase employees. If you need access, ask your manager to add you.' },
  }[phase]
  return (
    <Door
      {...words}
      foot={
        <div className="cp-btns">
          {phase !== 'closed' && (
            <Btn as="lead" big busy={busy} onClick={wake}>
              {phase === 'first' ? <CloudOff size={19} /> : <RotateCw size={19} />}
              Try again
            </Btn>
          )}
          <Btn big onClick={out}>
            <LogOut size={18} />
            {host.back ? 'Go to EProject' : 'Sign out'}
          </Btn>
        </div>
      }
    />
  )
}
