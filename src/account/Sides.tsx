// The two sides of the app, by name, along the top of every page of both of them: EProject and Certiphase. It is the
// same bar in the same place whichever is on the screen, and either is left as it was, to come back to. Only for whoever
// has both: it comes as soon as the creator gives them the other one, and goes as soon as that is taken away.

import { ArrowRight, Zap } from 'lucide-react'
import type { ReactNode } from 'react'
import logo from '../certiphase/ui/logo.svg'
import { useStore, type UI } from '../model/store'
import type { ID } from '../model/types'
import { NewerLine } from '../ui/NewerLine'
import { useAccount } from './state'
import './team.css'
import { jobsOf, useTheirs } from './theirs'

/** The page of EProject that was left, to be put back on it, whichever way it was left. */
let left: UI['screen'] = 'home'
useStore.subscribe((s, was) => {
  if (s.ui.screen === 'certiphase' && was.ui.screen !== 'certiphase') left = was.ui.screen
})
/** How the Certiphase part is gone out of, while it is on the screen: it has steps of its own for Back, that are taken off first. */
let out: ((then: () => void) => void) | undefined
export const goOutBy = (how: typeof out): void => void (out = how)

export function toCertiphase(): void {
  const { ui, setUi } = useStore.getState()
  if (ui.screen !== 'certiphase') setUi({ screen: 'certiphase' })
}
/** Back to the page that was left, or to the front page if there is nothing on it any more. */
export function toEProject(): void {
  const { ui, project, setUi } = useStore.getState()
  if (ui.screen !== 'certiphase') return
  setUi({ screen: left === 'project' && !project ? 'home' : left })
}
const openThere = (page: 'client' | 'job' | 'documents') => async (id: string): Promise<void> => {
  const { arriveAt } = await import('../certiphase')
  arriveAt({ page, id })
  toCertiphase()
}
/** To a customer's page there, or to a job's. */
export const openCustomer = openThere('client')
export const openJobThere = openThere('job')
/** To one of the documents there, by its key. */
export const openDocThere = openThere('documents')

/** On the page of a build: the job there that it is, how that stands, and the way to it. Nothing, for whoever has not got the company's jobs on both sides. One that is for a single job on the build is on the sheet of that one (InCertiphase.tsx). */
export function JobThere({ id }: { id: ID }) {
  useTheirs((s) => s.jobs)
  useAccount((s) => s.me)
  return jobsOf(id).flatMap((j) => j.explain ? [] : (
    <div key={j.id} className="note-line soft">
      <span>
        Certiphase job {j.number} · {j.says}
      </span>
      <button type="button" className="btn sm" onClick={() => void openJobThere(j.id)}>
        Open in Certiphase
      </button>
    </div>
  ))
}
/** Out of the Certiphase part, where it is on the screen, by the way that minds its own steps. */
export const leave = (): void => (out ? out(toEProject) : toEProject())

/** `both`: whether there is a bar. The page under it is the same one either way, so that nothing half done on it is lost as the bar comes or goes. */
export function Sides({ both, children }: { both: boolean; children: ReactNode }) {
  const there = useStore((s) => s.ui.screen === 'certiphase') && both
  return (
    <div className={both ? 'sides' : 'sides one'}>
      {both && <Bar there={there} />}
      {/* the pages of EProject have it under their own menu */}
      {there && <NewerLine />}
      <div className="side-page">{children}</div>
    </div>
  )
}
function Bar({ there }: { there: boolean }) {
  const news = useAccount((s) => s.news)
  const asks = useAccount((s) => s.asks)
  return (
    <nav className="side-bar" aria-label="Switch app">
      <button type="button" aria-current={there ? undefined : 'page'} onClick={leave}>
        <Zap size={15} />
        EProject
        {there && !!asks && <span title={`${asks} waiting for an answer`}>{asks}</span>}
        {there && <ArrowRight className="go" size={15} />}
      </button>
      <button type="button" aria-current={there ? 'page' : undefined} onClick={toCertiphase}>
        <img src={logo} alt="" />
        Certiphase
        {!there && !!news && <span title={`${news} unread`}>{news}</span>}
        {!there && <ArrowRight className="go" size={15} />}
      </button>
    </nav>
  )
}
/** For whoever has only the Certiphase part: there is no bar, and they are told of a newer version all the same. */
export function OneSide({ children }: { children: ReactNode }) {
  return (
    <div className="sides one">
      <NewerLine />
      <div className="side-page">{children}</div>
    </div>
  )
}
