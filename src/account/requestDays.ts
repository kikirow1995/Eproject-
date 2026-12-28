// A day that has been agreed with a customer is the day the job is booked in for as well, whoever agreed it and wherever:
// the customer may have chosen it themselves, or it may have been moved in the Certiphase calendar.

import { setBooked } from '../features/jobs'
import { today } from '../model/ops'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { keep, kept } from '../platform/kept'
import { jobOf, useRequests } from './requests'
import { useAccount } from './state'

let going = false

/**
 * Book each job in for the day that was agreed, once for each day that it is, and take the day off again where it is no
 * longer agreed. A job that has been booked in for a day of its own since is left alone, and so is one whose day has gone.
 */
export async function followDays(): Promise<void> {
  const me = useAccount.getState().me
  if (going || !me?.firm || me.role === 'customer' || !me.may) return
  going = true
  try {
    const key = `request-days:${me.id}`
    const was = kept<Record<ID, string>>(key) ?? {}
    const now: Record<ID, string> = {}
    for (const r of useRequests.getState().list ?? []) {
      if (r.firm_id !== me.firm.id || r.done_at) continue
      const had = was[r.id]
      if (r.day) now[r.id] = r.day
      if (had === (r.day ?? undefined) || (r.day && r.day < today())) continue
      const job = jobOf(r, useStore.getState().index, me.firm.id)
      if (!job || job.from || job.booked?.day === r.day || (job.booked && job.booked.day !== had)) continue
      if (r.day) await setBooked(job, { ...job.booked, day: r.day })
      else if (job.booked) await setBooked(job, undefined)
    }
    if (JSON.stringify(was) !== JSON.stringify(now)) keep(key, now)
  } finally {
    going = false
  }
}
