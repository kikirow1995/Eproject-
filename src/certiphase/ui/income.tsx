// What is still to come in from customers, on the dashboard: how much, and how far along it is.

import { useMemo } from 'react'
import { useCp } from '../data/store'
import { ratesThere } from '../data/usual'
import { comingIn, type Step, STEPS } from '../model/charge'
import { pounds } from '../model/money'
import type { ID } from '../model/types'
import { type Unpaid, unpaidJobs } from '../model/unpaid'
import { IncomeSheet } from '../pages/later'
import { useDay } from './kit'
import { open } from './nav'
import { useOverdue, usePaying } from './owing'

/** The steps in words, from the first to the last. */
export const STEP: Record<Step, string> = { agreed: 'Not started', going: 'In progress', ready: 'Ready to invoice', owed: 'Invoiced, unpaid' }
const round = (pence: number) => `£${Math.round(pence / 100).toLocaleString('en-GB')}`
export const jobsSaid = (n: number): string => `${n} ${n === 1 ? 'job' : 'jobs'}`
/** The VAT that an agreed price is expected to have on it once it is invoiced: what the creator has set for that in EProject, if they have. */
export function usualVat(): number | null {
  const rates = ratesThere()
  return rates?.own && rates.vat_rate ? rates.vat_rate : null
}
export function useComing() {
  const all = useCp((s) => s.all)
  const vat = usualVat()
  return useMemo(() => comingIn(all, vat), [all, vat])
}

/** Every job that money is still to come for, by the job, in the order that it is to be asked for. */
export function useUnpaid(): ReadonlyMap<ID, Unpaid> {
  const all = useCp((s) => s.all)
  const vat = usualVat()
  const { days } = usePaying()
  const on = useDay()
  const is = useComing()
  return useMemo(() => new Map(unpaidJobs(all, vat, days, on, is).map((x) => [x.job, x])), [all, vat, days, on, is])
}

export function Income() {
  const is = useComing()
  const jobs = new Set(STEPS.flatMap((s) => is.at[s].map((x) => x.job))).size
  const late = useOverdue().reduce((s, x) => s + x.left, 0)
  return (
    <section className="cp-income" aria-label="Expected income">
      <button type="button" className="cp-figure" onClick={() => open(<IncomeSheet />)}>
        <span className="cp-label">Expected income</span>
        <span className="cp-big cp-num">{round(is.all.pence)}</span>
        <span className="cp-sm cp-2">{jobs ? `${jobsSaid(jobs)}${is.all.vat ? `, including ${round(is.all.vat)} VAT` : ''}` : 'Nothing is due from a customer yet'}</span>
      </button>
      {is.all.pence > 0 && (
        <div className="cp-steps-bar" role="img" aria-label={STEPS.map((s) => `${STEP[s]} ${pounds(is.sum[s].pence)}`).join(', ')}>
          {STEPS.map((s) => is.sum[s].pence > 0 && <i key={s} className={s} style={{ flexGrow: is.sum[s].pence / is.all.pence }} title={`${STEP[s]}: ${pounds(is.sum[s].pence)}`} />)}
        </div>
      )}
      <div className="cp-steps-key">
        {STEPS.map((s) => (
          <button key={s} type="button" onClick={() => open(<IncomeSheet step={s} />)}>
            <span className="cp-sm cp-2"><i className={s} />{STEP[s]}</span>
            <b className="cp-b cp-num">{round(is.sum[s].pence)}</b>
            <span className="cp-sm cp-3">{jobsSaid(is.at[s].length)}{s === 'owed' && late > 0 && <span className="cp-late">, {round(late)} overdue</span>}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
