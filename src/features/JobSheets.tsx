// The sheets about a job that can be asked for from any page: what can be done with it, or with several at once; the day it is
// booked in for, a copy of it, and word that a test is due; and everything there is for one client. Only this is there from the
// start: each of them is fetched once there is nothing else to do, or when it is asked for.

import { useStore } from '../model/store'
import { PopUp } from '../ui/ErrorBoundary'
import { sheet } from '../ui/lazy'
import { shutClient, shutJobMenu, shutJobSheet, useClientPage, useJobMenu, useJobSheet, worksHere } from './jobs'

const JobMenu = sheet(() => import('./JobMenu').then((m) => m.JobMenu), worksHere, shutJobMenu)
const JobSheet = sheet(() => import('./Booking').then((m) => m.JobSheetHost), worksHere, shutJobSheet)
const Client = sheet(() => import('./Client').then((m) => m.ClientHost), worksHere, shutClient)

/** One of each for the whole app (see jobs.ts for how they are asked for). */
export function JobSheets() {
  const { of, step } = useJobMenu()
  const client = useClientPage((s) => !!s.name)
  const about = useJobSheet((s) => !!s.up)
  const index = useStore((s) => s.index)
  const list = (of ?? []).flatMap((id) => index.find((m) => m.id === id) ?? [])
  return (
    <>
      {client && (
        <PopUp onGone={shutClient}>
          <Client />
        </PopUp>
      )}
      {about && (
        <PopUp onGone={shutJobSheet}>
          <JobSheet />
        </PopUp>
      )}
      {list.length > 0 && (
        <PopUp onGone={shutJobMenu}>
          <JobMenu key={of!.join()} list={list} first={step} />
        </PopUp>
      )}
    </>
  )
}
