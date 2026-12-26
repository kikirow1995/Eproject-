// What there is of the Certiphase section in the rest of the app: the way in to it on the sign-in page, and what is
// shown while it is fetched. (Between the two there is a bar: Sides.tsx.) The section itself is in src/certiphase.

import { ChevronRight } from 'lucide-react'
import logo from '../certiphase/ui/logo.svg'
import { setSide } from './side'
import { lookNow } from './skin'
import './team.css'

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
