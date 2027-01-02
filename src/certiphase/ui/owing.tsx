// What is still to be paid, as it is shown: how an invoice is to be paid, which there are, and how late each one is.

import { useMemo } from 'react'
import { useChoices, useCp } from '../data/store'
import { payingThere } from '../data/usual'
import { type Invoice, invoicesAt, lateSaid, type Owing, owing, payOf } from '../model/invoice'
import type { ID, Paying } from '../model/types'
import { daysBetween } from '../model/when'
import { Pill, useDay } from './kit'

/** How an invoice is to be paid, as it stands now. */
export const usePaying = (): Paying => {
  const choices = useChoices()
  return payOf(choices, payingThere(choices))
}
/** Every invoice that has not been paid, the one that has been due for the longest first. */
export function useOwing(): Owing[] {
  const { days } = usePaying()
  const on = useDay()
  return owing(useCp((s) => s.all), days, on)
}
export function useOverdue(): Owing[] {
  const list = useOwing()
  return useMemo(() => list.filter((x) => x.late > 0), [list])
}
/** On each job with something still to be paid, the invoice that has been due for the longest. */
export function useDues(): ReadonlyMap<ID, Owing> {
  const list = useOwing()
  return useMemo(() => new Map([...list].reverse().map((x) => [x.job, x])), [list])
}
/** All of a job's, the first of them first. */
export function useInvoices(job: ID | undefined): Invoice[] {
  const { days } = usePaying()
  const all = useCp((s) => s.all)
  return job ? invoicesAt(all, job, days) : []
}
/** How late one is, in red, or how long there is yet. */
export const Late = ({ late }: { late: number }) => (late > 0 ? <Pill look="bad">{lateSaid(late)}</Pill> : <span className="cp-3 cp-sm cp-one">{lateSaid(late)}</span>)
export function LateFor({ invoice }: { invoice: Pick<Invoice, 'due'> }) {
  return <Late late={daysBetween(invoice.due, useDay())} />
}
