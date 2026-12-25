// The way in: the company beside whatever there is to fill in. Used for signing in, for joining the first time,
// and for anything that has to be said before the rest can be shown.

import type { ReactNode } from 'react'
import { Logo } from './brand'

export const Door = ({ title, under, children, foot }: { title: string; under?: ReactNode; children?: ReactNode; foot?: ReactNode }) => (
  <div className="cp-door">
    <div className="cp-door-side">
      <Logo />
      <div>
        <b>Certiphase Electrical</b>
        Jobs, schedules, timesheets and certificates for the Certiphase team.
      </div>
    </div>
    <main className="cp-door-in">
      <div>
        <h1 className="cp-title always">{title}</h1>
        {under && <p className="cp-2">{under}</p>}
        {children}
        {foot && <footer>{foot}</footer>}
      </div>
    </main>
  </div>
)
