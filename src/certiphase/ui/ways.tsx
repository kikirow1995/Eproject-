// Where everything is: the pages there are for the creator, and for everybody else.

import { Archive, AppWindow, BriefcaseBusiness, CalendarDays, CalendarOff, ChartColumn, Clock, CloudOff, FileBadge, FolderOpen, IdCard, LayoutDashboard, ListTodo, type LucideIcon, Megaphone, MessageSquareText, ReceiptText, Settings, Target, Truck, UserRound, Users, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { useWaiting } from '../data/feedback'
import { stop, theHost, useCp } from '../data/store'
import type { Counts } from './counts'
import { sure } from './kit'
import { leaveFor, oops, type Page } from './nav'

export { useNight } from './look'

export interface Way {
  page: Page
  name: string
  icon: LucideIcon
  count?: keyof Counts
  /** Pages that are part of this one. */
  has?: Page[]
}
export interface Group {
  name: string
  ways: Way[]
}
const BOSS: Group[] = [
  {
    name: 'Work',
    ways: [
      { page: 'home', name: 'Dashboard', icon: LayoutDashboard },
      { page: 'calendar', name: 'Calendar', icon: CalendarDays },
      { page: 'jobs', name: 'Jobs', icon: BriefcaseBusiness, has: ['job'], count: 'jobs' },
      { page: 'tasks', name: 'Tasks', icon: ListTodo, count: 'tasks' },
      { page: 'archive', name: 'Job archive', icon: Archive },
      { page: 'clients', name: 'Clients', icon: UserRound, has: ['client'] },
      { page: 'certs', name: 'Certificates', icon: FileBadge },
    ],
  },
  {
    name: 'People',
    ways: [
      { page: 'team', name: 'Employees', icon: Users, has: ['person'] },
      { page: 'access', name: 'App access', icon: AppWindow },
      { page: 'times', name: 'Timesheets', icon: Clock, count: 'times' },
      { page: 'leave', name: 'Leave', icon: CalendarOff, count: 'leave' },
      { page: 'bonus', name: 'Bonuses', icon: Target, count: 'bonus' },
    ],
  },
  {
    name: 'Finance',
    ways: [
      { page: 'bills', name: 'Supplier invoices', icon: ReceiptText, count: 'bills' },
      { page: 'costs', name: 'Expenses', icon: Wallet, count: 'costs' },
      { page: 'reports', name: 'Reports', icon: ChartColumn },
    ],
  },
  {
    name: 'Company',
    ways: [
      { page: 'board', name: 'Announcements', icon: Megaphone },
      { page: 'papers', name: 'Documents', icon: FolderOpen },
      { page: 'kit', name: 'Vehicles & equipment', icon: Truck, count: 'kit' },
      { page: 'feedback', name: 'App feedback', icon: MessageSquareText, count: 'feedback' },
      { page: 'settings', name: 'Settings', icon: Settings },
    ],
  },
]
const REST: Group[] = [
  {
    name: 'Work',
    ways: [
      { page: 'home', name: 'Dashboard', icon: LayoutDashboard },
      { page: 'calendar', name: 'Calendar', icon: CalendarDays },
      { page: 'jobs', name: 'Jobs', icon: BriefcaseBusiness, has: ['job'] },
      { page: 'tasks', name: 'Tasks', icon: ListTodo, count: 'tasks' },
      { page: 'times', name: 'Timesheet', icon: Clock, count: 'times' },
      { page: 'certs', name: 'Certificates', icon: FileBadge },
    ],
  },
  {
    name: 'My account',
    ways: [
      { page: 'bonus', name: 'Bonus', icon: Target, count: 'bonus' },
      { page: 'leave', name: 'Leave', icon: CalendarOff },
      { page: 'costs', name: 'Receipts & expenses', icon: Wallet },
      { page: 'me', name: 'My profile', icon: IdCard, count: 'papers' },
    ],
  },
  {
    name: 'Company',
    ways: [
      { page: 'board', name: 'Announcements', icon: Megaphone, count: 'board' },
      { page: 'team', name: 'Contacts', icon: Users, has: ['person'] },
      { page: 'kit', name: 'Vehicles & equipment', icon: Truck, count: 'kit' },
      { page: 'feedback', name: 'App feedback', icon: MessageSquareText, count: 'feedback' },
    ],
  },
]
export const waysFor = (boss: boolean): Group[] => (boss ? BOSS : REST)
/** Along the bottom of a phone, with the button for adding things in the middle. */
export const phoneWays = (boss: boolean): (Way | null)[] => {
  const w = waysFor(boss)[0].ways
  return [w[0], w[1], null, w[2]]
}
const TITLES: Partial<Record<Page, string>> = { job: 'Job', client: 'Client', person: 'Employee', more: 'Menu', alerts: 'Notifications', me: 'My profile' }
/** The top of a phone has no room for some of their names. */
const SHORT: Partial<Record<Page, string>> = { bills: 'Invoices', kit: 'Equipment' }
export const titleOf = (page: Page, boss: boolean): string => SHORT[page] ?? waysFor(boss).flatMap((g) => g.ways).find((w) => w.page === page)?.name ?? TITLES[page] ?? BOSS.flatMap((g) => g.ways).find((w) => w.page === page)?.name ?? ''

/** Out of the section and back to the rest of the app. */
export const toEProject = () => void leaveFor(() => theHost().back?.())
/** To a job there, with this page to come back to. */
export const openThere = (id: string) => void leaveFor(() => theHost().eproject?.open(id), true).catch(oops)

/** To what has been said about EProject, which is kept there. */
export const toItsFeedback = () => void leaveFor(() => theHost().feedback?.(), true)

/** Out, once everything that was done has gone. */
export function signOut(): void {
  const n = useCp.getState().queue.length + useWaiting.getState().list.length
  const out = () => void stop().then(() => theHost().signOut())
  if (!n) return out()
  sure({ title: 'Unsaved changes', children: `${n} ${n === 1 ? 'change' : 'changes'} made offline ${n === 1 ? 'has' : 'have'} not been uploaded yet and will be lost if you sign out now.`, yes: 'Sign out anyway', no: 'Stay signed in', as: 'stop', act: out })
}

export const Offline = ({ n }: { n: number }): ReactNode => (
  <div className="cp-row cp-sm" style={{ color: 'var(--rail-ink)', padding: '0 10px' }}>
    <CloudOff size={16} />
    {n ? `Offline: ${n} ${n === 1 ? 'change' : 'changes'} to upload` : 'Offline'}
  </div>
)

