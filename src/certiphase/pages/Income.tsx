// Expected income, job by job.

import { useCp } from '../data/store'
import { isHourly, STEPS, type Step, worthOf } from '../model/charge'
import { called, clientOf, isLive } from '../model/jobs'
import { pounds } from '../model/money'
import type { ID } from '../model/types'
import { Card, Empty, Item, Sheet } from '../ui/kit'
import { jobsSaid, STEP, useComing } from '../ui/income'
import { Dotted } from '../ui/jobbits'
import { close, go } from '../ui/nav'
import { Late, useDues } from '../ui/owing'

/** What each of them is, under its name. */
const WHAT: Record<Step, string> = {
  agreed: 'Agreed prices for work that has not begun.',
  going: 'Agreed prices for work under way and, for jobs charged by the hour, the time and materials recorded so far.',
  ready: 'Completed and not yet invoiced.',
  owed: 'Invoiced and not yet paid.',
}
/** The list on the Jobs page that has the same ones in it. */
const LIST: Partial<Record<Step, string>> = { going: 'owed', ready: 'owed', owed: 'owed' }

export function IncomeSheet({ step }: { step?: Step }) {
  const all = useCp((s) => s.all)
  const is = useComing()
  const dues = useDues()
  const bare = Object.values(all.jobs).filter((j) => (isLive(j) || j.status === 'finished') && !isHourly(all.money[j.id]) && worthOf(all, j.id) === null).sort((a, b) => (a.number < b.number ? 1 : -1))
  const to = (id: ID) => (close(), go('job', { id, tab: 'money' }))
  const line = (id: ID) => {
    const j = all.jobs[id]
    const c = clientOf(j, all.clients)
    return (
      <span className="cp-grow">
        <span className="cp-b cp-cut2">{called(j, c)}</span>
        <span className="cp-2 cp-sm" style={{ display: 'block' }}><Dotted of={[j.number, c?.name]} /></span>
      </span>
    )
  }
  return (
    <Sheet title="Expected income" wide>
      <div>
        <div className="cp-big cp-num">{pounds(is.all.pence)}</div>
        <p className="cp-2">{is.all.vat > 0 && `Including ${pounds(is.all.vat)} VAT. `}Payments already received have been taken off.</p>
      </div>
      {STEPS.map((s) => is.at[s].length > 0 && (
        <div key={s} ref={(el) => void (s === step && el && !el.dataset.seen && ((el.dataset.seen = '1'), el.scrollIntoView({ block: 'start' })))} className="cp-steps-part">
          <Card className="none" title={<span className="cp-steps-name"><i className={s} />{STEP[s]}</span>} more={<b className="cp-b cp-num">{pounds(is.sum[s].pence)}</b>}>
            <p className="cp-2 cp-sm cp-steps-what">{WHAT[s]}{LIST[s] && <> <button type="button" className="cp-link" onClick={() => (close(), go('jobs', { tab: LIST[s] }))}>View on the Jobs page</button></>}</p>
            <div className="cp-list">
              {is.at[s].map((x) => (
                <Item key={x.job} press={() => to(x.job)}>
                  {line(x.job)}
                  <span style={{ textAlign: 'right' }}>
                    <b className="cp-b cp-num">{pounds(x.pence)}</b>
                    {x.vat > 0 && <span className="cp-3 cp-sm cp-num" style={{ display: 'block' }}>{pounds(x.pence - x.vat)} before VAT</span>}
                    {s === 'owed' && dues.has(x.job) && <span style={{ display: 'block' }}><Late late={dues.get(x.job)!.late} /></span>}
                  </span>
                </Item>
              ))}
            </div>
          </Card>
        </div>
      ))}
      {!is.all.pence && !bare.length && <Empty title="Nothing is due yet">Jobs with an agreed price or an hourly rate are added up here until they have been paid.</Empty>}
      {bare.length > 0 && (
        <Card className="none" title="Not included">
          <p className="cp-2 cp-sm cp-steps-what">{jobsSaid(bare.length)} with no price entered.</p>
          <div className="cp-list">{bare.map((j) => <Item key={j.id} press={() => to(j.id)}>{line(j.id)}</Item>)}</div>
        </Card>
      )}
    </Sheet>
  )
}
