// What is on already, by the day, for whoever is saying which days they could do: the jobs that are booked in, what has
// been agreed with customers, and for the creator what is in the Certiphase calendar.

import { useEffect, useMemo, useState } from 'react'
import { today } from '../model/ops'
import { useStore } from '../model/store'
import { db } from './api'
import { type Request, type Visit, whatIsOn } from './asks'
import { useRequests } from './requests'
import { useAccount } from './state'

export function useBusy(not?: Pick<Request, 'id' | 'title' | 'job_id'>): Map<string, string[]> {
  const index = useStore((s) => s.index)
  const list = useRequests((s) => s.list)
  const me = useAccount((s) => s.me)
  const [visits, setVisits] = useState<Visit[]>([])
  const creator = me?.role === 'creator' && !me.madeUp
  useEffect(() => {
    if (!creator) return
    const from = new Date(`${today()}T00:00:00`).toISOString()
    void db
      .from('cp_visits')
      .select('starts,ends,title,cp_jobs(title,eproject)')
      .gte('ends', from)
      .order('starts')
      .limit(500)
      .then(({ data, error }) => {
        // not set up, or no signal: the rest is still worth showing
        if (!error) setVisits(data as unknown as Visit[])
      })
  }, [creator])
  return useMemo(() => whatIsOn(index, (list ?? []).filter((r) => r.firm_id === me?.firm?.id), visits, not), [index, list, visits, me?.firm?.id, not])
}
