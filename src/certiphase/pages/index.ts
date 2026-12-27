// Every page there is, by the name it goes by in ui/nav.ts.

import { createElement, type ComponentType } from 'react'
import { useMe } from '../data/store'
import type { Page } from '../ui/nav'
import { AccessPage } from './Access'
import { ArchivePage } from './Archive'
import { BonusPage } from './Bonus'
import { BossHome } from './BossHome'
import { Calendar } from './Calendar'
import { Certs } from './Certs'
import { ClientPage, Clients } from './Clients'
import { Board, CompanyPapers } from './Company'
import { JobPage } from './JobPage'
import { FeedbackPage } from './Feedback'
import { Jobs } from './Jobs'
import { KitPage } from './KitPage'
import { LeavePage } from './Leave'
import { Bills, Costs } from './Money'
import { More } from './More'
import { MyFile, PersonPage } from './Person'
import { Reports } from './Reports'
import { TasksPage } from './Tasks'
import { SettingsPage } from './Settings'
import { Team } from './Team'
import { TimesPage } from './Times'
import { Today } from './Today'

const Home = () => createElement(useMe().boss ? BossHome : Today)
/** These are only the creator's. Anybody else who gets to one, by an old link say, is shown their own first page. */
const boss = (Page: ComponentType) => () => createElement(useMe().boss ? Page : Today)

export const PAGES: Record<Page, ComponentType> = {
  home: Home, calendar: Calendar, jobs: Jobs, job: JobPage, archive: boss(ArchivePage), clients: boss(Clients), client: boss(ClientPage), team: Team, access: boss(AccessPage), feedback: FeedbackPage, tasks: TasksPage, person: boss(PersonPage), times: TimesPage, leave: LeavePage, bonus: BonusPage,
  bills: Bills, costs: Costs, papers: CompanyPapers, board: Board, kit: KitPage, certs: Certs, reports: boss(Reports), settings: SettingsPage, me: MyFile, more: More, alerts: Home,
}
