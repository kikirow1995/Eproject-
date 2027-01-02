// What there is to try in the made-up company, as somebody who works for it and as whoever runs it. What has gone through is told by
// what has come to be different in it since it was made. Nearly all of it can be done without the page as well, by what the buttons on
// the page call: that is in does.ts, which is only fetched for it.

import type { ID, Table, Tables } from '../../certiphase/model/types'
import { addDays, monday, today } from '../../certiphase/model/when'
import type { Place } from '../../certiphase/ui/nav'
import type { Task } from '../tasks'
import { ALEX, JESS, SAM, TOM, team } from './now'

export { forget } from './now'

const rows = <T extends Table>(t: T): Tables[T][] => (team.world ? (Object.values(team.world.all[t]) as Tables[T][]) : [])
/** Whether there is something in a table that was not there at first, or that has been changed since, of which this is so. */
const any = <T extends Table>(t: T, is: (now: Tables[T], was?: Tables[T]) => unknown): boolean =>
  rows(t).some((r) => {
    const was = team.was?.all[t][r.id] as Tables[T] | undefined
    return r !== was && !!is(r, was)
  })
/** Somebody there has been told of it. */
const told = (who: ID, kind: string): boolean => any('alerts', (a) => a.to_id === who && a.kind === kind)
/** Nothing, once all of these are so. Until then, the words for the first that is not. */
const all = (...steps: [so: boolean, not: string][]): string | undefined => steps.find(([so]) => !so)?.[1]
const NOT_TOLD = 'It has been done, but nobody has been told of it.'

/** The job that Sam is on, or else the one in hand, or the next. */
const samsJob = (): ID | undefined => {
  const mine = rows('jobs').filter((j) => j.staff.includes(SAM))
  return rows('times').find((t) => t.staff_id === SAM && t.job_id && !t.ends)?.job_id ?? (mine.find((j) => j.status === 'going') ?? mine.find((j) => j.status === 'booked'))?.id
}
/** The next scene to be done of the job that was made on a build. */
const drawn = () => rows('scenes').filter((s) => !s.done_at).sort((a, b) => a.sort - b.sort)[0] ?? rows('scenes')[0]
const finished = () => rows('jobs').filter((j) => j.status === 'finished').sort((a, b) => ((a.finished_at ?? '') < (b.finished_at ?? '') ? 1 : -1))
/** The one that has been waiting the longest to be paid, at an agreed price. */
const unpaid = () => rows('money').filter((m) => m.invoiced_on && !m.paid_on && m.due_on).sort((a, b) => (a.due_on! < b.due_on! ? -1 : 1))[0]
/** Sent back since, for another visit, or waiting for one from the start. */
const sentBack = (job: ID | null): boolean => !!job && (team.was?.all.jobs[job]?.status === 'unfinished' || any('notes', (n, was) => !was && n.outcome === 'unfinished' && n.job_id === job))
/** It had no day: since the start, or since it was put in a while ago. One that was given its day as it was put in was never waiting. */
const waited = (v: Tables['visits']): boolean => {
  const j = v.job_id && team.world!.all.jobs[v.job_id]
  if (!j) return false
  const was = team.was?.all.jobs[j.id]
  return was ? was.status === 'new' : Date.parse(v.created_at) - Date.parse(j.created_at) > 1000
}
/** Another day, another time or other people. Of one that was not there at the start, what they were told is all there is to go by. */
const moved = (v: Tables['visits'], was?: Tables['visits']): boolean =>
  was ? v.starts !== was.starts || v.staff.join() !== was.staff.join() : any('alerts', (a) => a.kind === 'booked' && a.ref === v.id && / (rescheduled|removed from your calendar)$/.test(a.title))
const lastWeek = () => addDays(monday(today()), -7)
/** Put in afterwards, and not by clocking in as it began. */
const byHand = (t: Tables['times']) => Math.abs(Date.parse(t.created_at) - Date.parse(t.starts)) > 60_000

type Said = Omit<Task, 'who' | 'go' | 'run'> & { at: Place | (() => Place); /** It has to be pressed: there is nothing to it but what is on the page. */ press?: true }
const as =
  (who: Task['who']) =>
  ({ at, press, ...t }: Said): Task => ({
    ...t,
    id: `${who}/${t.id}`,
    who,
    go: () => void import('./visit').then((v) => v.goTo(typeof at === 'function' ? at() : at)),
    ...(press ? {} : { run: () => import('./does').then((d) => d.does(`${who}/${t.id}`)) }),
  })

const SAMS: Said[] = [
  {
    id: 'out', part: 'At work', name: 'Clock out, and put down a break', at: { page: 'home' },
    say: 'You are clocked in to a job. Press Clock out, choose Continuing later and say how long your breaks were.',
    worked: () => all([any('times', (t, was) => t.staff_id === SAM && t.ends && was && !was.ends), 'You are still clocked in.']),
  },
  {
    id: 'in', part: 'At work', name: 'Clock in to a job', at: { page: 'home' },
    say: 'Press Clock in. The time runs at the top of every page from then on.',
    worked: () => all([any('times', (t, was) => !was && t.staff_id === SAM && !byHand(t)), 'No new time has been started.']),
  },
  {
    id: 'switch', part: 'At work', name: 'Go over to something else', at: { page: 'home' },
    say: 'Press Switch job and choose Travel, or another job. The time stops on the first as it starts on the next.',
    worked: () => all([any('times', (t, was) => !was && t.staff_id === SAM && !t.job_id && !byHand(t)), 'No time has been started on travel.']),
  },
  {
    id: 'photo', part: 'At work', name: 'Put a photo on a job', at: () => ({ page: 'job', id: samsJob(), tab: 'photos' }),
    say: 'Press Add photos, and take one or choose one. Any picture will do.',
    worked: () => all([any('files', (f, was) => !was && f.by_id === SAM && f.job_id && f.type.startsWith('image/') && f.kind !== 'signature' && f.kind !== 'invoice'), 'There is no new photo on a job.'], [any('files', (f, was) => !was && f.by_id === SAM && !!f.job_id && !!team.world?.files.has(f.path)), 'The photo is down for the job, but has not arrived.']),
  },
  {
    id: 'note', part: 'At work', name: 'Write a note on a job', at: () => ({ page: 'job', id: samsJob(), tab: 'notes' }),
    say: 'Press Add note. Alex is told, and so is anybody else on the job.',
    worked: () => all([any('notes', (n, was) => !was && n.by_id === SAM && !n.outcome), 'There is no new note on a job.'], [told(ALEX, 'note'), NOT_TOLD]),
  },
  {
    id: 'materials', part: 'At work', name: 'Write down what was used', at: () => ({ page: 'job', id: samsJob(), tab: 'materials' }),
    say: 'Press Add material and say what it was and how many. It is in the cost of the job from then on.',
    worked: () => all([any('materials', (m, was) => !was && m.by_id === SAM), 'No new materials are down for a job.']),
  },
  {
    id: 'came', part: 'At work', name: 'Say that what was needed has come', at: { page: 'materials', tab: 'needed' },
    say: 'What is still to be bought for your jobs is here, the soonest first. Tick what you have picked up and press Mark as received.',
    worked: () => all([any('materials', (m, was) => m.state === 'got' && (was?.state === 'needed' || was?.state === 'ordered')), 'Nothing that was needed has been marked as received.']),
  },
  {
    id: 'coming', part: 'At work', name: 'Tell the customer that you are on the way', at: () => ({ page: 'job', id: samsJob() }), press: true,
    say: 'Press Message, choose On my way and say how long you will be. The words are written for you, and you choose whether they go as a text, on WhatsApp or by email. Here it is as well to press Copy, as nobody has that number.',
  },
  {
    id: 'list', part: 'At work', name: 'Tick something off the job’s checklist', at: () => ({ page: 'job', id: samsJob() }),
    say: 'Under Checklist, tick what has been done.',
    worked: () => all([any('tasks', (t, was) => t.done_at && !was?.done_at && t.done_by === SAM), 'Nothing on a job’s checklist has been ticked.']),
  },
  {
    id: 'scenes', part: 'At work', name: 'Go through a job that was drawn in EProject', at: () => ({ page: 'job', id: drawn()?.job_id }),
    say: 'Press View scenes and go from one to the next. Each has a picture and what needs doing. Press Mark as completed on one that has been done.',
    worked: () => all([any('scenes', (s, was) => s.done_at && !was?.done_at && s.done_by === SAM), 'No scene has been marked as completed.'], [any('scenes', (s) => s.to_hear), 'It is ticked here, but EProject has not been told.']),
  },
  {
    id: 'finish', part: 'At work', name: 'Finish a job', at: () => ({ page: 'job', id: samsJob() }),
    say: 'Press Update status, choose Completed and have the customer sign for it. The time stops, and Alex is told.',
    worked: () => all([any('jobs', (j, was) => j.status === 'finished' && was?.status !== 'finished' && j.finished_by === SAM), 'No job has been finished.'], [told(ALEX, 'finished'), NOT_TOLD]),
  },
  {
    id: 'back', part: 'At work', name: 'Say that a job needs another visit', at: () => ({ page: 'job', id: samsJob() }),
    say: 'Press Update status, choose Incomplete and say why. Alex is told, and gives it another day.',
    worked: () => all([any('jobs', (j, was) => was && was.status !== 'unfinished' && j.staff.includes(SAM) && sentBack(j.id)), 'No job has been left as incomplete.'], [told(ALEX, 'unfinished'), NOT_TOLD]),
  },
  {
    id: 'cert', part: 'Papers and money', name: 'Add a certificate', at: () => ({ page: 'job', id: samsJob(), tab: 'certs' }),
    say: 'Press Add certificate and choose a PDF, or a photo of one. What can be read of it is filled in for you.',
    worked: () => all([any('certs', (c, was) => !was && c.by_id === SAM), 'There is no new certificate.']),
  },
  {
    id: 'bill', part: 'Papers and money', name: 'Add a supplier’s invoice', at: () => ({ page: 'job', id: samsJob() }),
    say: 'Press Add receipt, choose Supplier account and put in what it came to. Alex has it to check.',
    worked: () => all([any('bills', (b, was) => !was && b.by_id === SAM), 'There is no new invoice from a supplier.'], [told(ALEX, 'bill'), NOT_TOLD]),
  },
  {
    id: 'receipt', part: 'Papers and money', name: 'Claim for something you paid for', at: { page: 'costs' },
    say: 'Press Add receipt, choose Own money and put in what it came to. Alex has it to approve.',
    worked: () => all([any('costs', (c, was) => !was && c.staff_id === SAM && c.kind !== 'mileage'), 'There is no new claim.'], [told(ALEX, 'cost'), NOT_TOLD]),
  },
  {
    id: 'miles', part: 'Papers and money', name: 'Claim for miles', at: { page: 'costs' },
    say: 'Press Claim expense and put in how far you went. What it comes to is worked out for you.',
    worked: () => all([any('costs', (c, was) => !was && c.staff_id === SAM && c.kind === 'mileage'), 'There is no new claim for miles.'], [any('costs', (c, was) => !was && c.kind === 'mileage' && c.pence > 0), 'The miles are there, but they come to nothing.']),
  },
  {
    id: 'hours', part: 'Hours and time off', name: 'Put in hours you forgot', at: () => ({ page: 'times', day: lastWeek() }),
    say: 'Press Add time, choose the day and what it was for.',
    worked: () => all([any('times', (t, was) => !was && t.staff_id === SAM && t.ends && byHand(t)), 'No time has been added by hand.']),
  },
  {
    id: 'week', part: 'Hours and time off', name: 'Send in last week’s hours', at: () => ({ page: 'times', day: lastWeek() }),
    say: 'Press Submit timesheet. Alex has it to approve.',
    worked: () => all([any('times', (t, was) => t.staff_id === SAM && was?.state === 'open' && t.state !== 'open'), 'Last week’s hours have not been sent in.'], [told(ALEX, 'times'), NOT_TOLD]),
  },
  {
    id: 'leave', part: 'Hours and time off', name: 'Ask for a day off', at: { page: 'leave' },
    say: 'Press Request leave and choose the days. Alex is told, and decides.',
    worked: () => all([any('leave', (l, was) => !was && l.staff_id === SAM && l.kind !== 'sick' && l.state !== 'cancelled'), 'No time off has been asked for.'], [told(ALEX, 'leave'), NOT_TOLD]),
  },
  {
    id: 'own', part: 'Hours and time off', name: 'Put something of your own in the calendar', at: { page: 'calendar' },
    say: 'Press Add entry, which is a plus on a phone, and say what it is and when. Alex sees that you are not free then.',
    worked: () => all([any('visits', (v, was) => !was && v.by_id === SAM && !v.job_id), 'There is nothing new of yours in the calendar.']),
  },
  {
    id: 'read', part: 'What you have been asked', name: 'Read what has to be read', at: { page: 'home' },
    say: 'Press Mark as read under the pinned announcement. Then press Read and acknowledge: Safe isolation procedure, and mark that as read too.',
    worked: () => all([any('seen', (s) => s.staff_id === SAM && team.world!.all.posts[s.what]), 'The announcement has not been marked as read.'], [any('seen', (s) => s.staff_id === SAM && team.world!.all.files[s.what]), 'The document has not been marked as read.']),
  },
  {
    id: 'van', part: 'What you have been asked', name: 'Do a task that wants a photo', at: { page: 'tasks' },
    say: 'Press Clean and restock the van, add a photo, choose Completed and send it. Alex has it to sign off.',
    worked: () => all([any('dones', (d, was) => !was && d.staff_id === SAM && d.said === 'done'), 'The task has not been sent as completed.'], [told(ALEX, 'task'), NOT_TOLD]),
  },
  {
    id: 'private', part: 'What you have been asked', name: 'Keep a task to yourself, then share it', at: { page: 'tasks' },
    say: 'Press New task and write one. Nobody else can see it, not even Alex. Open it, press Share and choose somebody: they can see it from then on, and do it for you. Stop sharing puts it back to being only yours.',
    worked: () => all([any('todos', (t) => t.private && t.by_id === SAM), 'There is no new private task.'], [any('todos', (t) => t.private && t.by_id === SAM && t.staff.length), 'It has not been shared with anybody.']),
  },
  {
    id: 'below', part: 'What you have been asked', name: 'Sign off a task you gave to somebody below you', at: { page: 'tasks' },
    say: 'Jess reports to Sam, so Sam can send her tasks. She says that the test leads are labelled: under To sign off, press it, read what she did and sign it off or return it.',
    worked: () => all([any('passes', (p) => p.by_id === SAM), 'Nothing has been signed off or returned.'], [told(JESS, 'task'), NOT_TOLD]),
  },
  {
    id: 'measure', part: 'What you have been asked', name: 'Mark part of a bonus as done', at: { page: 'bonus' },
    say: 'Under Van and site standards, press Tools tested and tagged and say that it is completed. It counts once Alex has signed it off.',
    worked: () => all([any('answers', (a, was) => a.staff_id === SAM && a.said === 'done' && was?.said !== 'done'), 'Nothing more has been marked as completed.'], [told(ALEX, 'measure'), NOT_TOLD]),
  },
  {
    id: 'sign', part: 'What you have been asked', name: 'Sign for your equipment', at: { page: 'kit' },
    say: 'A drill has been added to your list. Press Check and sign, and sign with a finger or the mouse.',
    worked: () => all([any('handovers', (h, was) => h.staff_id === SAM && h.signed_at && !was?.signed_at), 'The list has not been signed.'], [told(ALEX, 'handover'), NOT_TOLD]),
  },
  {
    id: 'fault', part: 'The rest', name: 'Report a fault on the van', at: { page: 'kit' },
    say: 'Press Transit Custom, then Report a fault, and say what is wrong with it.',
    worked: () => all([any('kit', (k, was) => k.fault && k.fault_by === SAM && k.fault !== was?.fault), 'No fault has been reported.'], [told(ALEX, 'kit'), NOT_TOLD]),
  },
  {
    id: 'details', part: 'The rest', name: 'Change your own details', at: { page: 'me', tab: 'about' },
    say: 'Change your address, a size or who to ring in an emergency. It is kept as soon as you leave the box.',
    worked: () => all([any('people', (p) => p.id === SAM) || any('staff', (s) => s.id === SAM), 'Nothing about you has been changed.']),
  },
  {
    id: 'card', part: 'The rest', name: 'Add a qualification', at: { page: 'me', tab: 'cards' },
    say: 'Press Add qualification, and put in what it is and when it runs out. You are both told before it does.',
    worked: () => all([any('quals', (q, was) => !was && q.staff_id === SAM), 'There is no new qualification.']),
  },
  {
    id: 'training', part: 'The rest', name: 'Complete a training lesson', at: { page: 'training' },
    say: 'Open one, press Next until the end, and then Done. It is ticked from then on, and Alex can see that you have completed it.',
    worked: () => all([!!team.world?.completed?.some((x) => x.who === SAM), 'No lesson has been completed.']),
  },
  {
    id: 'idea', part: 'The rest', name: 'Say something about the app', at: { page: 'feedback' },
    say: 'Press Give feedback and send an idea. It goes to Alex, and to nobody else.',
    worked: () => all([!!team.world?.feedback.some((x) => x.user_id === SAM && !team.was?.feedback.some((y) => y.id === x.id)), 'Nothing has been sent.'], [told(ALEX, 'feedback'), NOT_TOLD]),
  },
  { id: 'find', part: 'The rest', name: 'Find something', at: { page: 'home' }, press: true, say: 'Press Search and type part of a name, a number or a postcode. Only your own jobs are found.' },
]
/** What there is for Sam once Alex has done something about it. */
const SAMS_AFTER: Said[] = [
  {
    id: 'heard', part: 'What you have been asked', name: 'See what has come back', after: 'certiphase/leave', at: { page: 'home' },
    say: 'Press the bell. What Alex has approved, sent and given you is there: press one to go to it.',
    worked: () => all([any('alerts', (a, was) => !was && a.to_id === SAM && a.read_at), 'Nothing new from Alex has been looked at.']),
  },
]

/** What somebody can open: this side of the app, and the other. */
const opens = (w: { all: { staff: Record<ID, Tables['staff']> }; there: Map<ID, { open: boolean }> } | undefined, id: ID) => `${!!w?.all.staff[id]?.active} ${!!w?.there.get(id)?.open}`

/** What they could open at the start. Whoever has been taken on since then began with this side. */
const opened = (id: ID) => (team.was?.all.staff[id] || team.was?.there.has(id) ? opens(team.was, id) : 'true false')

const ALEXS: Said[] = [
  {
    id: 'job', part: 'Jobs', name: 'Take on a job for somebody new', at: { page: 'jobs' },
    say: 'Press New job, put in a new client and what is wanted, and give it to somebody. They are told.',
    worked: () => all([any('jobs', (_, was) => !was), 'There is no new job.'], [any('clients', (_, was) => !was), 'There is no new client.']),
  },
  {
    id: 'done', part: 'Jobs', name: 'Put in a job that is done already, and invoice it', at: { page: 'jobs' },
    say: 'Press Already completed, and say what was done, who it was for, the day, the hours, the materials and the price. It gets a job number and is completed from the start, with nothing in the calendar. Save and invoice goes straight on to the invoice.',
    worked: () => all([any('jobs', (j, was) => !was && j.status === 'finished'), 'No job has been put in as completed.'], [any('money', (m, was) => !was && m.invoiced_on && team.world!.all.jobs[m.id]?.status === 'finished'), 'It has not been invoiced.']),
  },
  {
    id: 'give', part: 'Jobs', name: 'Give a waiting job a day', at: { page: 'calendar' },
    say: 'Press Unscheduled to see the jobs that wait. Drag one on to a day, or press it and choose who and when. They are told, and it is in their calendar.',
    worked: () => all([any('visits', (v, was) => !was && waited(v)), 'No waiting job has been given a day.'], [any('visits', (v, was) => !was && v.job_id && any('alerts', (a) => a.kind === 'booked' && a.ref === v.id)), NOT_TOLD]),
  },
  {
    id: 'move', part: 'Jobs', name: 'Move a visit to another day', at: { page: 'calendar' },
    say: 'Drag a visit to another time, day or person, or press it and change the date. With a finger, hold it for a moment first. Whoever it is for is told.',
    worked: () => all([any('visits', moved), 'No visit has been moved.'], [any('visits', (v, was) => moved(v, was) && any('alerts', (a) => a.kind === 'booked' && a.ref === v.id)), NOT_TOLD]),
  },
  {
    id: 'again', part: 'Jobs', name: 'Give a job that came back another day', after: 'employee/back', at: () => ({ page: 'job', id: (rows('jobs').find((j) => j.status === 'unfinished' && j.staff.includes(SAM)) ?? rows('jobs').find((j) => j.status === 'unfinished'))?.id }),
    say: 'It says why another visit is needed. Press Schedule visit and choose who goes and when.',
    worked: () => all([any('visits', (v, was) => !was && sentBack(v.job_id)), 'No job that came back has been given a new day.']),
  },
  {
    id: 'renew', part: 'Jobs', name: 'Make a job of a test that is due', at: { page: 'certs', tab: 'due' },
    say: 'What is due again is here, the soonest first. Press Create job beside one: the client, the address and the date are filled in, and from then on it says which job it is. The client can be asked first, with the message beside it.',
    worked: () => all([any('jobs', (j, was) => !was && j.kind === 'Inspection and test'), 'No test that is due has been made a job.']),
  },
  {
    id: 'order', part: 'Jobs', name: 'Order what is needed for every job', at: { page: 'materials', tab: 'needed' },
    say: 'Everything still to be bought is here, by job or by item. Send list writes it out for the supplier. Tick what you have ordered and press Mark as ordered.',
    worked: () => all([any('materials', (m, was) => m.state === 'ordered' && was?.state === 'needed'), 'Nothing that is needed has been marked as ordered.']),
  },
  {
    id: 'tell', part: 'Jobs', name: 'Tell a customer when you are coming', at: () => ({ page: 'job', id: rows('jobs').filter((j) => j.status === 'booked').at(-1)?.id }), press: true,
    say: 'Press Message: the day, the time and the job number are in the words already. Another day, running late and work completed are there too. Here it is as well to press Copy, as nobody has that number.',
  },
  {
    id: 'archive', part: 'Jobs', name: 'Put a finished job away', at: () => ({ page: 'job', id: finished().at(-1)?.id }),
    say: 'Press Archive job. It says what is still missing from it, and it can be brought back.',
    worked: () => all([any('jobs', (j, was) => j.status === 'closed' && was?.status !== 'closed'), 'No job has been put away.']),
  },
  {
    id: 'file', part: 'Jobs', name: 'Save all of a job as one file', at: () => ({ page: 'job', id: rows('jobs').find((j) => j.status === 'closed')?.id }),
    say: 'Press Download job file. In it are a record of the job as a PDF, and every photo, certificate and invoice.',
  },
  {
    id: 'invoice', part: 'Money', name: 'Invoice a finished job, and be paid', at: () => ({ page: 'job', id: (finished().find((j) => !team.world?.all.money[j.id]?.invoiced_on) ?? finished()[0])?.id, tab: 'money' }),
    say: 'Press Mark as invoiced, then Mark as paid and put in what came. The job says what is still owed.',
    worked: () => all([any('money', (m, was) => m.invoiced_on && !was?.invoiced_on), 'No job has been invoiced.'], [any('payments', (_, was) => !was), 'No payment has been put down.']),
  },
  {
    id: 'quote', part: 'Money', name: 'Write a quote, and make a job of it', at: { page: 'documents' },
    say: 'Press New document, then Quote. Choose a client or put in a new one there, and say what it is for and what each part costs. Open makes the PDF and Send sends it. When the client says yes, press Accepted: create job. It becomes a job at that price.',
    worked: () => all([any('quotes', (_, was) => !was), 'There is no new quote.'], [any('quotes', (q) => q.state === 'accepted' && q.job_id), 'No quote has been accepted yet.']),
  },
  {
    id: 'send', part: 'Money', name: 'Make an invoice to send', at: () => ({ page: 'job', id: unpaid()?.id, tab: 'money' }), press: true,
    say: 'Press Send invoice. It is a PDF with the bank details and the day it is due, which you can look at, change and send from your phone. What is on every invoice is in Settings, under Company.',
  },
  {
    id: 'remind', part: 'Money', name: 'Remind somebody who is late paying', at: () => ({ page: 'job', id: unpaid()?.id, tab: 'money' }),
    say: 'Press Remind. The words say what is owed, since when and how to pay it. Press Copy, and the invoice says that they were reminded today. All that are overdue are on the dashboard.',
    worked: () => all([any('money', (m, was) => m.reminded_on && m.reminded_on !== was?.reminded_on) || any('charges', (c, was) => c.reminded_on && c.reminded_on !== was?.reminded_on), 'Nobody has been reminded.']),
  },
  {
    id: 'hourly', part: 'Money', name: 'Charge for a job by the hour', at: () => ({ page: 'job', id: rows('money').find((m) => m.basis === 'hourly')?.id, tab: 'money' }),
    say: 'The hours and the materials since the last invoice are added up for you. Press Record invoice.',
    worked: () => all([any('charges', (_, was) => !was), 'No new invoice has been recorded for the hours.']),
  },
  {
    id: 'right', part: 'Money', name: 'Put the hours of a finished job right', at: () => ({ page: 'job', id: finished().find((j) => rows('times').some((t) => t.job_id === j.id && t.ends))?.id }),
    say: 'Press Edit hours and costs, type how many it should have been and press Save changes. They take the place of the ones that were there, and what the job comes to goes by them.',
    worked: () => all([any('times', (t, was) => was?.ends && t.ends && t.job_id && Date.parse(t.ends) - Date.parse(t.starts) !== Date.parse(was.ends) - Date.parse(was.starts)), 'No hours that were there have been changed.']),
  },
  {
    id: 'kept', part: 'Money', name: 'Keep a receipt without adding it to the cost', at: () => ({ page: 'job', id: finished().find((j) => rows('bills').some((b) => b.job_id === j.id) && rows('materials').some((m) => m.job_id === j.id && m.pence))?.id, tab: 'materials' }),
    say: 'Under Cost of materials, press Keep receipts as a record only. The prices put to the materials are then what count, and the receipts stay with the job. A new receipt asks which of the two it is.',
    worked: () => all([any('bills', (b, was) => b.record_only && !was?.record_only), 'No receipt has been kept as a record only.']),
  },
  { id: 'income', part: 'Money', name: 'See what is still to come in', at: { page: 'home' }, press: true, say: 'Expected income is on the dashboard: what has been agreed, what is under way, what is ready to invoice and what has not been paid. Press any part of it for its jobs.' },
  {
    id: 'bill', part: 'Money', name: 'Check a supplier’s invoice', at: { page: 'bills', tab: 'new' },
    say: 'Press one, look at it beside what it says, change its status to Checked and save it.',
    worked: () => all([any('bills', (b, was) => (was ? was.state === 'new' : b.by_id !== ALEX) && b.state !== 'new'), 'No invoice has been checked.']),
  },
  {
    id: 'cost', part: 'Money', name: 'Approve what Sam paid for', after: 'employee/receipt', at: { page: 'costs', tab: 'asked' },
    say: 'Press what Sam sent in, then Approve. Sam is told.',
    worked: () => all([any('costs', (c, was) => c.staff_id === SAM && c.state !== 'asked' && was?.state !== c.state), 'Nothing of Sam’s has been approved.'], [told(SAM, 'cost'), NOT_TOLD]),
  },
  { id: 'reports', part: 'Money', name: 'See how the company is doing', at: { page: 'reports' }, press: true, say: 'Go from month to month. It is all added up from the jobs here, so what has just been finished and invoiced is in it.' },
  {
    id: 'hours', part: 'People', name: 'Approve Sam’s hours', after: 'employee/week', at: () => ({ page: 'times', day: lastWeek() }),
    say: 'Everybody’s last week is here. Press Approve beside Sam, or approve all of them at once.',
    worked: () => all([any('times', (t, was) => t.staff_id === SAM && t.state === 'agreed' && was?.state !== 'agreed'), 'Sam’s hours have not been approved.']),
  },
  { id: 'wages', part: 'People', name: 'Save the hours for the payroll', at: { page: 'times' }, press: true, say: 'Press Payroll export, choose the dates and press Export summary. It opens as a spreadsheet.' },
  {
    id: 'leave', part: 'People', name: 'Answer Sam’s day off', after: 'employee/leave', at: { page: 'leave' },
    say: 'It says who else is off and what is booked. Press Approve or Decline: Sam is told, and an approved one is in the calendar.',
    worked: () => all([any('leave', (l, was) => !was && l.staff_id === SAM && l.decided_at && l.decided_by === ALEX), 'Sam’s day off has not been answered.'], [told(SAM, 'leave'), NOT_TOLD]),
  },
  {
    id: 'person', part: 'People', name: 'Take somebody on', at: { page: 'team' },
    say: 'Press Add employee and put in a name and any address. You are given a link for them to join by: here it leads nowhere, and no email is sent.',
    worked: () => all([any('staff', (_, was) => !was), 'Nobody new has been added.']),
  },
  {
    id: 'access', part: 'People', name: 'Change which side of the app somebody has', at: { page: 'access' },
    say: 'Turn one of the two on or off for somebody. It says first what that will mean for them.',
    worked: () => all([[team.was, team.world].some((w) => w && [...Object.keys(w.all.staff), ...w.there.keys()].some((id) => opens(team.world, id) !== opened(id))), 'Nobody’s access has been changed.']),
  },
  {
    id: 'ranks', part: 'People', name: 'Say who reports to whom', at: { page: 'team' },
    say: 'Under Who reports to whom, press a name and choose who they report to. Whoever is above somebody can send them tasks, and sign those off.',
    worked: () => all([any('staff', (s, was) => was && s.above !== was.above), 'Nobody reports to anybody else than before.']),
  },
  {
    id: 'pay', part: 'People', name: 'Change what somebody is paid', at: { page: 'person', id: SAM, tab: 'details' },
    say: 'Under Pay, press New rate and choose the day that it is from. What was worked before that day stays at the old one.',
    worked: () => all([any('rates', (r, was) => (was ? r.from_on !== was.from_on || r.hour_pence !== was.hour_pence || r.cost_pence !== was.cost_pence : r.hour_pence + r.cost_pence > 0)), 'Nobody’s pay has been changed.']),
  },
  { id: 'training', part: 'People', name: 'See who has completed which lessons', at: { page: 'training', tab: 'employees' }, press: true, say: 'Press a name to see each lesson, and the day that they completed it. Under Lessons is how many are waiting for approval, and Review takes you to them.' },
  {
    id: 'task', part: 'Tasks and bonuses', name: 'Send somebody a task', at: { page: 'tasks' },
    say: 'Press New task, say what it is, who it is for and when. They are told, and it is on their dashboard.',
    worked: () => all([any('todos', (t, was) => !was && t.by_id === ALEX && !t.private), 'There is no new task.'], [any('todos', (t, was) => !was && t.by_id === ALEX && (t.staff.join() === ALEX || any('alerts', (a) => a.kind === 'task' && a.ref === t.id))), NOT_TOLD]),
  },
  {
    id: 'private', part: 'Tasks and bonuses', name: 'Keep a task private, or share it', at: { page: 'tasks' },
    say: 'Press New task, and under who it is for choose Private. Nobody else can see it. Share, on the task, lets in whoever you choose, and it can be changed or stopped later.',
    worked: () => all([any('todos', (t) => t.private && t.by_id === ALEX), 'There is no new private task.']),
  },
  {
    id: 'pass', part: 'Tasks and bonuses', name: 'Sign a task off', at: { page: 'tasks' },
    say: 'Tom has sent a photo of the van. Under To sign off, press it, look at the photo and sign it off or return it.',
    worked: () => all([any('passes', (p, was) => p.by_id === ALEX && (p.passed !== was?.passed || p.reply !== was?.reply)), 'Nothing has been signed off or returned.']),
  },
  {
    id: 'scheme', part: 'Tasks and bonuses', name: 'Set up a bonus', at: { page: 'bonus' },
    say: 'Press New bonus scheme and choose one to begin with. What everybody has earned is worked out from the jobs.',
    worked: () => all([any('bonuses', (_, was) => !was), 'There is no new bonus.']),
  },
  {
    id: 'measure', part: 'Tasks and bonuses', name: 'Sign off part of a bonus', at: { page: 'bonus' },
    say: 'Under Measures to sign off, look at what Sam sent and sign it off. Sam’s bonus goes up by it.',
    worked: () => all([any('ticks', (k, was) => k.passed !== was?.passed || k.reply !== was?.reply), 'No measure has been signed off.'], [any('alerts', (a) => a.kind === 'measure' && a.to_id !== ALEX), NOT_TOLD]),
  },
  {
    id: 'bonus', part: 'Tasks and bonuses', name: 'Give somebody a bonus', at: { page: 'bonus' },
    say: 'Press Award one-off bonus, and choose who, how much and what for. They are told.',
    worked: () => all([any('awards', (_, was) => !was), 'No bonus has been given.'], [any('awards', (a, was) => !was && any('alerts', (x) => x.kind === 'award' && x.to_id === a.staff_id)), NOT_TOLD]),
  },
  {
    id: 'review', part: 'Tasks and bonuses', name: 'Put down what a customer said', at: { page: 'bonus', tab: 'reviews' },
    say: 'Press Add review, choose the job and how many stars. It counts towards the bonus of whoever did the work, and they are told.',
    worked: () => all([any('reviews', (_, was) => !was), 'There is no new review.'], [any('reviews', (r, was) => !was && (!r.staff.length || any('alerts', (a) => a.kind === 'review' && a.ref === r.id))), NOT_TOLD]),
  },
  {
    id: 'post', part: 'For everybody', name: 'Post an announcement', at: { page: 'board' },
    say: 'Press New announcement and write one. Everybody is told, and you can see who has read it.',
    worked: () => all([any('posts', (_, was) => !was), 'There is no new announcement.'], [told(SAM, 'post') || told(TOM, 'post'), NOT_TOLD]),
  },
  {
    id: 'paper', part: 'For everybody', name: 'Put up a document', at: { page: 'papers' },
    say: 'Press Upload document and choose any PDF. If it has to be read, it is on everybody’s dashboard until they have.',
    worked: () => all([any('files', (f, was) => !was && f.by_id === ALEX && !f.job_id && !f.for_id && f.kind !== 'invoice'), 'There is no new document.']),
  },
  {
    id: 'kit', part: 'For everybody', name: 'Hand somebody a tool', at: { page: 'person', id: TOM, tab: 'kit' },
    say: 'Press Create equipment list, add something to it and save. Tom is asked to check it and sign.',
    worked: () => all([any('handovers', (h, was) => !h.signed_at && h.items.length > (was?.items.length ?? 0)), 'Nothing has been added to anybody’s list.'], [any('alerts', (a) => a.kind === 'handover' && a.to_id !== ALEX), NOT_TOLD]),
  },
  {
    id: 'feedback', part: 'The rest', name: 'Answer what was said about the app', at: { page: 'feedback' },
    say: 'Press what Jess asked for, and write back. Jess is told.',
    worked: () => all([!!team.world?.feedback.some((x) => x.talk.filter((y) => y.by === 'creator').length > (team.was?.feedback.find((y) => y.id === x.id)?.talk.length ?? 0)), 'Nothing has been answered.'], [any('alerts', (a) => a.kind === 'feedback' && a.to_id !== ALEX), NOT_TOLD]),
  },
  {
    id: 'settings', part: 'The rest', name: 'Change how the company works', at: { page: 'settings' },
    say: 'Change the company’s details, the job numbers, the working day or one of the lists. It is kept as soon as you leave the box.',
    worked: () => all([any('settings', (s, was) => was && (s.data !== was.data || s.job_prefix !== was.job_prefix || s.job_digits !== was.job_digits || s.job_year !== was.job_year)), 'No setting has been changed.']),
  },
  { id: 'find', part: 'The rest', name: 'Find something', at: { page: 'home' }, press: true, say: 'Press Search and type part of a name, a number, a postcode, or a word out of a note. The jobs that have been put away are looked through as well.' },
]

/** In the order that they can all be done in: what waits for somebody else comes after it. */
export const TEAM_TASKS: Task[] = [...SAMS.map(as('employee')), ...ALEXS.map(as('certiphase')), ...SAMS_AFTER.map(as('employee'))]
