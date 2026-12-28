// Which demos there are, and who each is for. The ones about accounts are only in the app where people sign in.

import { ClipboardList, House, ReceiptText, Rocket, Users, type LucideIcon } from 'lucide-react'
import { accountsOn } from '../account/config'
import { officeFor } from './office'
import { QUICK } from './quick'
import { JOB } from './script'
import type { As, Show, ShowId } from './step'

// said here as well, so that a copy without accounts has none of it (the tests are of both kinds)
const withAccounts = () => (__ACCOUNTS__ || import.meta.env.MODE === 'test' ? Promise.all([import('./boss'), import('./customer'), import('../account/boardPhoto')]) : undefined)

export const ICONS: Record<ShowId, LucideIcon> = { quick: Rocket, job: ClipboardList, office: ReceiptText, boss: Users, customer: House }

/** The ones for somebody, the one to start with first. */
export async function showsFor(role?: As): Promise<Show[]> {
  const more = accountsOn && (await withAccounts())
  if (!more) return [QUICK, JOB, officeFor(role)]
  const [{ BOSS }, { CUSTOMER, THEIRS }, { couldRead }] = more
  const can = couldRead()
  const daily = [QUICK, JOB, officeFor(role, role === 'creator' || (!!can?.on && can.may))]
  return role === 'customer' ? [CUSTOMER] : role === 'creator' ? [...daily, BOSS, THEIRS] : [...daily, THEIRS]
}
export async function findShow(id: ShowId, role?: As): Promise<Show> {
  const all = await showsFor(role)
  return all.find((s) => s.id === id) ?? all[0]
}
