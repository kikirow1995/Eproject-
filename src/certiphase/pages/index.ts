// Every page there is, by the name it goes by in ui/nav.ts.

import { createElement, type ComponentType } from 'react'
import { useMakes, useMe } from '../data/store'
import type { Page } from '../ui/nav'
import { BossHome } from './BossHome'
import { FeedbackPage } from './Feedback'
import { AccessPage, ArchivePage, Bills, Board, BonusPage, Calendar, Certs, ClientPage, Clients, CompanyPapers, Costs, DocumentsPage, JobPage, Jobs, KitPage, LeavePage, MaterialsPage, MyFile, PersonPage, Reports, SettingsPage, StaffAi, Team, TimesPage, TrainingPage } from './later'
import { More } from './More'
import { TasksPage } from './Tasks'
import { Today } from './Today'

const Home = () => createElement(useMe().boss ? BossHome : Today)
/** These are only the creator's. Anybody else who gets to one, by an old link say, is shown their own first page. */
const boss = (Page: ComponentType) => () => createElement(useMe().boss ? Page : Today)
/** And these are for whoever makes quotes and invoices as well. */
const makes = (Page: ComponentType) => () => createElement(useMakes() ? Page : Today)

export const PAGES: Record<Page, ComponentType> = {
  home: Home, calendar: Calendar, jobs: Jobs, job: JobPage, archive: boss(ArchivePage), documents: makes(DocumentsPage), clients: boss(Clients), client: boss(ClientPage), team: Team, access: boss(AccessPage), ai: boss(StaffAi), feedback: FeedbackPage, tasks: TasksPage, materials: MaterialsPage, person: boss(PersonPage), times: TimesPage, leave: LeavePage, bonus: BonusPage,
  bills: Bills, costs: Costs, papers: CompanyPapers, board: Board, kit: KitPage, certs: Certs, reports: boss(Reports), settings: SettingsPage, training: TrainingPage, me: MyFile, more: More, alerts: Home,
}
