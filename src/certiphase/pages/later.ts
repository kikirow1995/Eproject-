// The pages that are fetched once the first one is up (ui/pieces.ts), and what opens out of them over any other. They are named in
// the order they are most likely to be wanted in, which is the order they are fetched in.
//
// Whatever is brought in straight from one of these files instead is in the first piece, with everything that it needs.

import { createElement } from 'react'
import { onNow } from '../data/acts'
import { listOf, useCp } from '../data/store'
import { leftOn } from '../model/hours'
import type { Job, Outcome } from '../model/types'
import { open } from '../ui/nav'
import { page, part, piece, sheet } from '../ui/pieces'

const jobs = piece(() => import('./Jobs'))
export const Jobs = page(jobs, (m) => m.Jobs)
const job = piece(() => import('./JobPage'))
export const JobPage = page(job, (m) => m.JobPage)
const calendar = piece(() => import('./Calendar'))
export const Calendar = page(calendar, (m) => m.Calendar)

const wrap = piece(() => import('./WrapUp'))
export const ClockOff = sheet(wrap, (m) => m.ClockOff)
export const ClockOnTo = sheet(wrap, (m) => m.ClockOnTo)
const WrapUp = sheet(wrap, (m) => m.WrapUp)
export const openWrap = (job: Job, as?: Outcome) => open(createElement(WrapUp, { job, as }))
/**
 * Asked before they are clocked in to anything else. Somebody who forgot to clock out the day before says when they finished first: what they were
 * on would stop only now, with the whole night on their timesheet. Whether there is that to do.
 */
export function leftOver(): boolean {
  const { all, me } = useCp.getState()
  const on = onNow(listOf(all, 'times'), me.id)
  if (!on || !leftOn(on.starts)) return false
  open(createElement(ClockOff))
  return true
}
const sheets = piece(() => import('./JobSheets'))
export const AddNote = sheet(sheets, (m) => m.AddNote)
export const MaterialForm = sheet(sheets, (m) => m.AddMaterial)
export const PhotosFor = sheet(sheets, (m) => m.PhotosFor)
const receipt = piece(() => import('./Receipt'))
export const ReceiptForm = sheet(receipt, (m) => m.ReceiptForm)
const message = piece(() => import('./Message'))
export const MessageSheet = sheet(message, (m) => m.MessageSheet)
const bookIn = piece(() => import('./BookIn'))
export const BookIn = sheet(bookIn, (m) => m.BookIn)
const form = piece(() => import('./JobForm'))
export const ClientForm = sheet(form, (m) => m.ClientForm)
export const NewJob = sheet(form, (m) => m.NewJob)

const times = piece(() => import('./Times'))
export const TimeForm = sheet(times, (m) => m.TimeForm)
export const TimesPage = page(times, (m) => m.TimesPage)
const leave = piece(() => import('./Leave'))
export const AskLeave = sheet(leave, (m) => m.AskLeave)
export const LeavePage = page(leave, (m) => m.LeavePage)
export const LeaveSheet = sheet(leave, (m) => m.LeaveSheet)
const materials = piece(() => import('./Materials'))
export const MaterialsPage = page(materials, (m) => m.MaterialsPage)
const money = piece(() => import('./Money'))
export const Bills = page(money, (m) => m.Bills)
export const CostForm = sheet(money, (m) => m.CostForm)
export const Costs = page(money, (m) => m.Costs)
const certs = piece(() => import('./Certs'))
export const Certs = page(certs, (m) => m.Certs)
const cert = piece(() => import('./CertForm'))
export const CertForm = sheet(cert, (m) => m.CertForm)
const person = piece(() => import('./Person'))
export const MyFile = page(person, (m) => m.MyFile)
export const PersonPage = page(person, (m) => m.PersonPage)
const kit = piece(() => import('./KitPage'))
export const KitPage = page(kit, (m) => m.KitPage)
export const KitSheet = sheet(kit, (m) => m.KitSheet)
const company = piece(() => import('./Company'))
export const Board = page(company, (m) => m.Board)
export const CompanyPapers = page(company, (m) => m.CompanyPapers)
export const PostForm = sheet(company, (m) => m.PostForm)
const team = piece(() => import('./Team'))
export const AddPerson = sheet(team, (m) => m.AddPerson)
export const Team = page(team, (m) => m.Team)
const bonus = piece(() => import('./Bonus'))
export const AddReview = sheet(bonus, (m) => m.AddReview)
export const BonusPage = page(bonus, (m) => m.BonusPage)
export const GiveAward = sheet(bonus, (m) => m.GiveAward)
const training = piece(() => import('./Training'))
export const TrainingPage = page(training, (m) => m.TrainingPage)

// ── only for the creator, and fetched for nobody else ──

const clients = piece(() => import('./Clients'), true)
export const ClientPage = page(clients, (m) => m.ClientPage)
export const Clients = page(clients, (m) => m.Clients)
const archive = piece(() => import('./Archive'), true)
export const ArchivePage = page(archive, (m) => m.ArchivePage)
const reports = piece(() => import('./Reports'), true)
export const Reports = page(reports, (m) => m.Reports)
const away = piece(() => import('./ArchiveSheet'), true)
export const AttachCerts = sheet(away, (m) => m.AttachCerts)
const invoice = piece(() => import('./InvoicePaper'), 'makes')
export const InvoicePaper = sheet(invoice, (m) => m.InvoicePaper)
const done = piece(() => import('./DoneJob'), 'makes')
export const DoneJob = sheet(done, (m) => m.DoneJob)
const report = piece(() => import('./ReportSheet'), 'makes')
export const ReportSheet = sheet(report, (m) => m.ReportSheet)
const documents = piece(() => import('./Documents'), 'makes')
export const DocumentsPage = page(documents, (m) => m.DocumentsPage)
export const DocsFor = part(documents, (m) => m.DocsFor)
export const QuotesFor = part(documents, (m) => m.QuotesFor)
export const DocsOn = part(documents, (m) => m.DocsOn)
export const InvoiceButton = part(documents, (m) => m.InvoiceButton)
export const NewDocument = sheet(documents, (m) => m.NewDocument)
const saving = piece(() => import('./SaveDocs'), 'makes')
export const SaveDocs = sheet(saving, (m) => m.SaveDocs)
const quote = piece(() => import('./Quote'), 'makes')
export const QuotePaper = sheet(quote, (m) => m.QuotePaper)
export const QuoteForm = sheet(quote, (m) => m.QuoteForm)
const income = piece(() => import('./Income'), true)
export const IncomeSheet = sheet(income, (m) => m.IncomeSheet)
const figures = piece(() => import('./JobFigures'), true)
export const JobFigures = sheet(figures, (m) => m.JobFigures)
const linked = piece(() => import('./Linked'), true)
export const StuckSheet = sheet(linked, (m) => m.StuckSheet)
const wages = piece(() => import('./Wages'), true)
export const Wages = sheet(wages, (m) => m.Wages)
const settings = piece(() => import('./Settings'), true)
export const SettingsPage = page(settings, (m) => m.SettingsPage)
const access = piece(() => import('./Access'), true)
export const AccessPage = page(access, (m) => m.AccessPage)
const staffAi = piece(() => import('./StaffAi'), true)
export const StaffAi = page(staffAi, (m) => m.StaffAi)
