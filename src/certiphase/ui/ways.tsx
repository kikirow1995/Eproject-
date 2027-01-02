// Where everything is: the pages there are for the creator, and for everybody else.

import { Archive, AppWindow, BriefcaseBusiness, CalendarDays, CalendarOff, ChartColumn, Clock, FileBadge, FileText, FolderOpen, GraduationCap, IdCard, LayoutDashboard, ListTodo, type LucideIcon, Megaphone, MessageSquareText, Package, ReceiptText, Settings, Sparkles, Target, Truck, UserRound, Users, Wallet } from 'lucide-react'
import { useWaiting } from '../data/feedback'
import { makesNow, stop, theHost, useCp } from '../data/store'
import { naming, toGo } from '../data/waiting'
import type { AtScene } from '../host'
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
  /** What else it is looked for by. */
  also?: string
}
export interface Group {
  name: string
  ways: Way[]
}
const DOCS = 'quotes quotations invoices estimates certificates reports drawings job number new document save to files'
const BOSS: Group[] = [
  {
    name: 'Work',
    ways: [
      { page: 'home', name: 'Dashboard', icon: LayoutDashboard },
      { page: 'calendar', name: 'Calendar', icon: CalendarDays },
      { page: 'jobs', name: 'Jobs', icon: BriefcaseBusiness, has: ['job'], count: 'jobs' },
      { page: 'tasks', name: 'Tasks', icon: ListTodo, count: 'tasks' },
      { page: 'materials', name: 'Materials', icon: Package, also: 'parts stock buy order required shopping list wholesaler' },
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
      { page: 'ai', name: 'AI for employees', icon: Sparkles, also: 'artificial intelligence claude assistant switch on off' },
      { page: 'times', name: 'Timesheets', icon: Clock, count: 'times' },
      { page: 'leave', name: 'Leave', icon: CalendarOff, count: 'leave' },
      { page: 'bonus', name: 'Bonuses', icon: Target, count: 'bonus' },
      { page: 'training', name: 'Training', icon: GraduationCap, count: 'training', also: 'lessons courses learning' },
    ],
  },
  {
    name: 'Finance',
    ways: [
      { page: 'documents', name: 'Documents', icon: FileText, also: DOCS },
      { page: 'bills', name: 'Supplier invoices', icon: ReceiptText, count: 'bills' },
      { page: 'costs', name: 'Expenses', icon: Wallet, count: 'costs' },
      { page: 'reports', name: 'Reports', icon: ChartColumn },
    ],
  },
  {
    name: 'Company',
    ways: [
      { page: 'board', name: 'Announcements', icon: Megaphone },
      { page: 'papers', name: 'Company documents', icon: FolderOpen, also: 'policies risk assessments insurance handbook' },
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
      { page: 'documents', name: 'Documents', icon: FileText, also: DOCS },
      { page: 'materials', name: 'Materials', icon: Package, also: 'parts stock buy order required shopping list wholesaler' },
      { page: 'times', name: 'Timesheet', icon: Clock, count: 'times' },
      { page: 'certs', name: 'Certificates', icon: FileBadge },
      { page: 'training', name: 'Training', icon: GraduationCap, also: 'lessons courses learning' },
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
/** Where the app around the section has no lessons, or no AI, there is no page for it, and it is named nowhere. Nor is the one for quotes and invoices to whoever does not make them. The same list each time. */
const made = new Map<string, Group[]>()
export function waysFor(boss: boolean): Group[] {
  const host = theHost() as ReturnType<typeof theHost> | undefined
  const not = [!host?.training && 'training', !host?.ai?.people && 'ai', !boss && !makesNow() && 'documents']
  const key = `${boss} ${not.join()}`
  const had = made.get(key)
  if (had) return had
  const is = (boss ? BOSS : REST).map((g) => ({ ...g, ways: g.ways.filter((w) => !not.includes(w.page)) }))
  made.set(key, is)
  return is
}
/** Along the bottom of a phone, with the button for adding things in the middle. */
export const phoneWays = (boss: boolean): (Way | null)[] => {
  const w = waysFor(boss)[0].ways
  return [w[0], w[1], null, w[2]]
}
const TITLES: Partial<Record<Page, string>> = { job: 'Job', client: 'Client', person: 'Employee', more: 'Menu', alerts: 'Notifications', me: 'My profile' }
/** The top of a phone has no room for some of their names. */
const SHORT: Partial<Record<Page, string>> = { bills: 'Invoices', costs: 'Expenses', kit: 'Equipment' }
export const titleOf = (page: Page, boss: boolean): string => SHORT[page] ?? waysFor(boss).flatMap((g) => g.ways).find((w) => w.page === page)?.name ?? TITLES[page] ?? BOSS.flatMap((g) => g.ways).find((w) => w.page === page)?.name ?? ''

/** Out of the section and back to the rest of the app. */
export const toEProject = () => void leaveFor(() => theHost().back?.())
/** To a job there, with this page to come back to. 'faults': to what looks out of place on it. Or to one of the scenes that it is shown in. */
export const openThere = (id: string, at?: 'faults' | AtScene) => void leaveFor(() => theHost().eproject?.open(id, at), true).catch(oops)

/** To what has been said about EProject, which is kept there. */
export const toItsFeedback = () => void leaveFor(() => theHost().feedback?.(), true)

/** Out, once everything that was done has gone. */
export function signOut(): void {
  const { queue, notAdded } = useCp.getState()
  const w = toGo(queue)
  const said = useWaiting.getState().list.length + notAdded.length
  const n = w.n + said
  const out = () => void stop().then(() => theHost().signOut())
  if (!n) return out()
  sure({ title: 'Not uploaded yet', children: `${naming({ ...w, changes: w.changes + said })} made on this device ${n === 1 ? 'has' : 'have'} not been uploaded yet, and will be lost if you sign out now.`, yes: 'Sign out anyway', no: 'Stay signed in', as: 'stop', act: out })
}

