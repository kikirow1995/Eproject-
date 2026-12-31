// What the account knows of that wants seeing to, on lines of their own in Home's list of what there is to do, before the
// ones that the jobs themselves give rise to.

import { Armchair, CalendarCheck, Camera, CloudOff, GraduationCap, HandHelping, Inbox, Link as LinkIcon, ListVideo, MessageSquareWarning, NotebookText, ShieldCheck, ThumbsDown, TriangleAlert } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { openPaper } from '../features/papers'
import { run } from '../features/jobs'
import { putLineAway, SeeLine, SomeLines, useToSee } from '../features/Today'
import { toLibrary, toThing } from '../features/things/shown'
import { dayWord } from '../model/dates'
import { useMade } from '../model/made'
import { money } from '../model/quote'
import { localToday } from '../model/progress'
import { certName } from '../model/today'
import { useStore } from '../model/store'
import { readSuits, stillToCome, suitsWord, suitWord } from '../model/suits'
import { confirmDialog, fmtDate } from '../ui/kit'
import { tryTo } from './Account'
import { openBoard, useBoards } from './boardPhoto'
import { NewPerson } from './LetIn'
import { useFeedback } from './feedback'
import { lookForDue, nextTest, tested, useDue } from './packs'
import { usePapers } from './papers'
import { usePeople } from './people'
import { inOrder, KIND, lookForRequests, type Request, toAnswer, useRequests } from './requests'
import { answerOffer, takeOffer } from './share'
import { fromWho, lookForShown, openShown, type ShownLine, useShown } from './shown'
import { type Offer, useAccount } from './state'
import { lookForOffers } from './sync'

interface Line {
  key: string
  /** What is on today comes first, then what somebody is waiting for. */
  at: number
  line: ReactNode
}
const dayBefore = (n: number) => new Date(Date.now() - n * 86400000).toISOString()

/** So many requests have a line each. The rest of them are one line between them, so that they do not hide everything else. */
const EACH = 2

export default function ToSee({ rest }: { rest: readonly ReactNode[] }) {
  const { me, asks, told, things, offers, stuck, offline, shown, written, lessons } = useAccount()
  const { asked, own, stands } = useMade()
  const passed = useShown((s) => s.mine)
  const putBy = useStore((s) => s.settings.putBy)
  const index = useStore((s) => s.index)
  const requests = useRequests()
  const papers = usePapers((s) => s.list)
  const about = useFeedback((s) => s.news) ?? 'the app'
  const { tests, noWayIn } = useDue()
  const reads = useBoards((s) => s.list)
  const [busy, setBusy] = useState('')
  const [adding, setAdding] = useState<{ email: string; name: string }>()
  const { setUi, openProject, toastWith } = useStore.getState()
  const today = localToday()

  // looked at again whenever the number of them has changed, and once a visit
  useEffect(() => void lookForRequests(), [asks])
  useEffect(() => void lookForDue(), [])
  useEffect(() => void (shown && lookForShown()), [shown])

  const lines: Line[] = []
  const add = (key: string, at: number, x: Omit<Parameters<typeof SeeLine>[0], 'onAway'>, onAway = () => putLineAway(key)) => {
    if (!putBy?.includes(key)) lines.push({ key, at, line: <SeeLine key={key} {...x} onAway={onAway} /> })
  }
  const go = (label: string, onClick: () => void, off = false) => (
    <button className="btn sm" disabled={off || !!busy} onClick={onClick}>
      {label}
    </button>
  )
  const toRequests = () => setUi({ screen: 'requests' })

  const ours = (requests.list ?? []).filter((r) => r.firm_id === me?.firm?.id)
  const { answer, choose, coming } = inOrder(ours)
  // put away, it is back when they ask for something else about it
  const askKey = (r: Request) => `ask:${r.id}:${r.status}${r.move_at ? `:${r.move_at}` : ''}`
  const waiting = answer.filter((r) => !putBy?.includes(askKey(r)))
  const more = waiting.length > EACH + 1 ? waiting.slice(EACH) : []
  if (more.length) lines.push({ key: 'asks', at: 1.5, line: <SeeLine key="asks" kind="asks" icon={<HandHelping size={17} />} tone="warn" name={`${more.length} more requests to answer`} onClick={toRequests} acts={go('Open', toRequests)} /> })
  for (const r of [...waiting, ...choose, ...coming]) {
    if (more.includes(r)) continue
    const who = requests.people[r.customer_id]?.name || requests.people[r.customer_id]?.email || 'A customer'
    const days = r.status === 'sent' || r.move_at ? suitsWord(stillToCome(readSuits(r.days), today), today) : ''
    if (toAnswer(r)) add(askKey(r), r.priority ? 0.5 : 1, { kind: 'ask', icon: r.kind === 'fault' ? <TriangleAlert size={17} /> : <HandHelping size={17} />, tone: r.kind === 'fault' || r.priority ? 'bad' : 'warn', name: r.title, say: [r.priority && 'Priority', r.move_at && r.day ? `${who} would like another day` : `${who} is asking`, days || KIND[r.kind], r.job_name || r.place].filter(Boolean).join(' · '), onClick: toRequests, acts: go(r.status === 'visit' ? 'Open' : 'Answer', toRequests) })
    else if (r.picked_at && r.day) add(`picked:${r.id}:${r.day}`, 1, { kind: 'picked', icon: <CalendarCheck size={17} />, tone: 'ok', name: r.title, say: `${who} has chosen ${suitWord({ day: r.day, half: r.half ?? '' }, today)}`, onClick: toRequests, acts: go('Open', toRequests) })
    // a job that is booked in for the day says so itself
    else if (r.day && r.day <= today && !index.some((m) => (m.from?.id ?? m.id) === r.job_id && m.booked)) add(`visit:${r.id}:${r.day}`, 0, { kind: 'visit', icon: <CalendarCheck size={17} />, tone: r.day < today ? 'warn' : 'ok', name: r.title, say: [r.day < today ? `Was for ${dayWord(r.day, today)}` : 'Booked in for today', who, r.place].filter(Boolean).join(' · '), onClick: toRequests, acts: go('Open', toRequests) })
  }
  for (const o of offers ?? []) {
    const from = [o.by_name, o.by_firm === o.by_name ? '' : o.by_firm].filter(Boolean).join(', ') || o.by_email
    const take = async (x: Offer) => {
      setBusy(x.id)
      if (await tryTo(() => takeOffer(x))) toastWith(`${x.name || 'It'} is now one of your jobs.`, { label: 'Open it', run: () => run(openProject(x.id)) })
      await lookForOffers()
      setBusy('')
    }
    const refuse = async (x: Offer) => {
      if (!(await confirmDialog(`Turn down ${x.name || 'this job'}?`, `${from} will see that you did not want it. They can send it again.`, 'Turn it down'))) return
      setBusy(x.id)
      await tryTo(() => answerOffer(x, false), 'Turned down.')
      await lookForOffers()
      setBusy('')
    }
    const add1 = () => void (me?.may ? take(o) : useStore.getState().toast('Start your membership on the Account page, then you can add it to your jobs.', 6000))
    lines.push({ key: `offer:${o.id}`, at: 1, line: <SeeLine key={o.id} kind="offer" icon={<Inbox size={17} />} tone="warn" name={o.name || 'A job'} say={`Sent to you by ${from}, ${fmtDate(o.sent_at)}`} onClick={add1} acts={go(busy === o.id ? 'One moment…' : 'Add to my jobs', add1, offline)} onAway={() => void refuse(o)} /> })
  }
  // boards that they have had read from photos, and not been through yet
  for (const x of reads ?? []) {
    const m = index.find((y) => y.id === x.job_id)
    const c = m?.certs?.find((y) => y.id === x.cert_id)
    if (!m || !c) continue
    const open = () => openBoard(x)
    const say = [m.name, certName(c)].filter(Boolean).join(' · ')
    if (x.status === 'reading') add(`board:${x.id}`, 2.5, { kind: 'board', icon: <Camera size={17} />, name: 'Reading a board from your photos', say, onClick: open, acts: go('See', open) })
    else if (x.status === 'done') add(`board:${x.id}:done`, 0.8, { kind: 'board', icon: <Camera size={17} />, tone: 'ok', name: 'Circuits read from your photos', say, onClick: open, acts: go('Check them', open) })
    else add(`board:${x.id}:no`, 1.8, { kind: 'board', icon: <Camera size={17} />, tone: 'warn', name: 'A board could not be read', say, onClick: open, acts: go('See why', open) })
  }
  // notes from other engineers, and jobs they have explained: straight to the place, or to the page of them where there are several
  const toShared = () => setUi({ screen: 'shared' })
  const told1 = (passed ?? []).filter((x) => !x.seen_at && !putBy?.includes(`shown:${x.id}:${x.sent_at}`))
  const look = (x: ShownLine) => void (setBusy(x.id), tryTo(() => openShown(x, false)).finally(() => setBusy('')))
  const few = told1.length > EACH + 1 ? told1.slice(0, EACH) : told1
  for (const x of few) add(`shown:${x.id}:${x.sent_at}`, 1.8, { kind: 'shown', icon: x.kind === 'steps' ? <ListVideo size={17} /> : <NotebookText size={17} />, look: 'blue', name: x.title.split('\n')[0] || 'A note', say: [`${x.kind === 'steps' ? 'Explained' : 'Shared'} by ${fromWho(x)}`, x.job_name, x.place].filter(Boolean).join(' · '), onClick: () => look(x), acts: go(busy === x.id ? 'One moment…' : 'Show me', () => look(x), offline) })
  if (told1.length > few.length) add(`shown:${today}:${told1.length}`, 1.8, { kind: 'shown', icon: <NotebookText size={17} />, look: 'blue', name: `${told1.length - few.length} more notes shared with you`, onClick: toShared, acts: go('Read', toShared) })
  if (written) add(`written:${today}:${written}`, 3.5, { kind: 'written', icon: <NotebookText size={17} />, name: `${written} new ${written === 1 ? 'note' : 'notes'} from your engineers`, onClick: toShared, acts: go('Read', toShared) })
  const toLearning = () => setUi({ screen: 'learning', lesson: undefined, slide: undefined })
  if (lessons) add(`lessons:${today}:${lessons}`, 3.6, { kind: 'lessons', icon: <GraduationCap size={17} />, name: me?.role === 'creator' ? `${lessons} ${lessons === 1 ? 'lesson' : 'lessons'} to approve` : lessons === 1 ? 'Your lesson has been looked over' : `${lessons} of your lessons have been looked over`, onClick: toLearning, acts: go(me?.role === 'creator' ? 'Look' : 'See', toLearning) })
  // an answer of yes is a job to be booked in, and is on that job's own line
  for (const x of papers ?? []) {
    const m = x.kind === 'quote' && x.answer === 'no' && (x.answered_at ?? '') > dayBefore(30) ? index.find((y) => (y.from?.id ?? y.id) === x.job_id && y.papers?.some((z) => z.id === x.paper_id)) : undefined
    const open = () => run(openPaper({ job: m!.id, paper: x.paper_id, kind: 'quote' }))
    if (m) add(`no:${x.id}:${x.answered_at}`, 2, { kind: 'no', icon: <ThumbsDown size={17} />, name: `${m.clientName || x.customer_email} said no`, say: [money(x.total_pence / 100), `Quote ${x.number}`, x.title].filter(Boolean).join(' · '), onClick: open, acts: go('Open it', open) })
  }
  for (const { pack, name, test } of tests) {
    const card = () => setUi({ screen: 'people', person: usePeople.getState().all?.people.find((p) => p.email === pack.customer_email)?.id })
    const write = async () => {
      setBusy(pack.id)
      await tryTo(() => tested(pack, nextTest(pack, test!.on, test!.due), name, () => lookForDue(true)))
      setBusy('')
    }
    if (test) add(`tested:${pack.id}:${test.on}`, 2, { kind: 'tested', icon: <ShieldCheck size={17} />, tone: 'ok', name: `${name} was tested on ${fmtDate(test.on)}`, say: `Their package has the next test down for ${fmtDate(pack.next_test ?? undefined)} still`, onClick: card, acts: go('Move it on', () => void write(), offline) })
    else add(`due:${pack.id}:${pack.next_test}`, 2, { kind: 'due', icon: <ShieldCheck size={17} />, tone: pack.next_test! < today ? 'bad' : 'warn', name: `${name}’s test ${pack.next_test! < today ? 'was due' : 'is due'} ${dayWord(pack.next_test!, today)}`, say: pack.name, onClick: card, acts: go('Open', card) })
  }
  for (const x of noWayIn) add(`link:${x.email}`, 3, { kind: 'link', icon: <LinkIcon size={17} />, name: `${x.name || x.email} is waiting for a link`, say: 'A job has been shared with them, and they have no account to see it with', onClick: () => setAdding(x), acts: go('Make it', () => setAdding(x), offline) })
  if (stuck?.length && !offline) add(`stuck:${today}`, 3, { kind: 'stuck', icon: <CloudOff size={17} />, tone: 'warn', name: 'Not everything has reached your account', say: `${stuck.slice(0, 3).join(', ')}${stuck.length > 3 ? ` and ${stuck.length - 3} more` : ''}. It is safe on this device`, onClick: () => setUi({ screen: 'account' }), acts: go('Look', () => setUi({ screen: 'account' })) })
  // what people have made for the library: for whoever runs the app to look at, and then what was said about theirs for whoever made it
  if (things && me?.role === 'creator') {
    const one = asked?.length === 1 ? asked[0] : undefined
    const see = () => (one ? toThing(one.thing.id) : toLibrary('asked'))
    add(`things:${today}:${things}`, 3.5, { kind: 'things', icon: <Armchair size={17} />, name: one ? one.thing.name : `${things} things made for the library`, say: one ? `${one.name || one.email || 'Somebody'} wants everybody to have it` : 'Whoever made them wants everybody to have them', onClick: see, acts: go('Look', see) })
  } else if (things) {
    const all = (own ?? []).filter((t) => stands.get(t.id)?.news)
    const [one] = all
    const x = one && stands.get(one.id)
    const see = () => (all.length === 1 ? toThing(one.id) : toLibrary('mine'))
    add(`things:${today}:${things}`, 3.5, { kind: 'things', icon: <Armchair size={17} />, tone: x && all.length === 1 && x.state !== 'no' ? 'ok' : undefined, name: all.length !== 1 || !x ? `${things} of yours in the library have an answer` : x.state === 'no' ? `Everybody is not having ${one.name}` : `Everybody has ${one.name} now`, say: (all.length === 1 && x?.answer) || 'You offered it to everybody', onClick: see, acts: go('See', see) })
  }
  if (told) add(`told:${today}:${told}`, 4, { kind: 'told', icon: <MessageSquareWarning size={17} />, name: me?.role === 'creator' ? `${told} new ${told === 1 ? 'thing' : 'things'} said about ${about}` : about === 'the app' ? 'Your feedback has been answered' : `Your feedback on ${about} has been answered`, onClick: () => setUi({ screen: 'feedback' }), acts: go('Read', () => setUi({ screen: 'feedback' })) })

  const n = lines.length
  useEffect(() => {
    useToSee.setState({ account: n })
    return () => useToSee.setState({ account: 0 })
  }, [n])
  return (
    <>
      <SomeLines rows={[...lines.sort((a, b) => a.at - b.at).map((x) => x.line), ...rest]} />
      {adding && <NewPerson start={{ role: 'customer', ...adding, fixed: true }} onClose={() => setAdding(undefined)} onMade={() => lookForDue(true)} />}
    </>
  )
}
