// What there is of the Certiphase section in the rest of the app: the ways in to it, and what is shown while it
// is fetched. The section itself is in src/certiphase.

import { ChevronRight } from 'lucide-react'
import logo from '../certiphase/ui/logo.svg'
import { useStore } from '../model/store'
import { setSide } from './side'
import { lookNow } from './skin'
import { useAccount } from './state'
import './team.css'

/** On the front page, for whoever may go in. */
export function TeamCard() {
  const boss = useAccount((s) => s.me?.role === 'creator')
  const news = useAccount((s) => s.news)
  return (
    <button className="team-card" onClick={() => useStore.getState().setUi({ screen: 'certiphase' })} data-tour="home-certiphase">
      <img src={logo} alt="" />
      <span>
        <b>Certiphase Electrical</b>
        <span>{boss ? 'Jobs, scheduling, timesheets, leave and bonuses for your employees' : 'Your jobs, calendar, timesheet, leave and bonus'}</span>
      </span>
      {!!news && <em>{news} unread</em>}
      <ChevronRight size={18} />
    </button>
  )
}

/** On EProject's own sign-in page. */
export const TeamWay = () => (
  <button type="button" className="team-way" onClick={() => setSide('certiphase')}>
    <img src={logo} alt="" />
    <span>
      <b>Certiphase employee sign-in</b>
      <span>For Certiphase management and employees</span>
    </span>
    <ChevronRight size={18} />
  </button>
)

/** While it is on its way. */
export const Waiting = () => (
  <div className="team-wait" data-look={lookNow()} role="status">
    <img src={logo} alt="Certiphase Electrical" />
    <span>Loading…</span>
  </div>
)
