// What the account knows of that wants seeing to, on lines of their own in Home's list of what there is to do, before the
// ones that the jobs themselves give rise to.

import { CalendarCheck, CloudOff, HandHelping, Inbox, Link as LinkIcon, MessageSquareWarning, ShieldCheck, ThumbsDown, TriangleAlert } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { openPaper } from '../features/papers'
import { run } from '../features/jobs'
import { putLineAway, SeeLine, SomeLines, useToSee } from '../features/Today'
import { dayWord } from '../model/dates'
import { money } from '../model/quote'
import { localToday } from '../model/progress'
import { useStore } from '../model/store'
import { confirmDialog, fmtDate } from '../ui/kit'
import { tryTo } from './Account'
import { NewPerson } from './LetIn'
import { lookForDue, nextTest, tested, useDue } from './packs'
import { usePapers } from './papers'
import { usePeople } from './people'
import { inOrder, KIND, lookForRequests, toAnswer, useRequests } from './requests'
import { answerOffer, takeOffer } from './share'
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
  const { me, asks, told, offers, stuck, offline } = useAccount()
  const putBy = useStore((s) => s.settings.putBy)
  const index = useStore((s) => s.index)
  const requests = useRequests()
  const papers = usePapers((s) => s.list)
  const { tests, noWayIn } = useDue()
  const [busy, setBusy] = useState('')
  const [adding, setAdding] = useState<{ email: string; name: string }>()
  const { setUi, openProject, toastWith } = useStore.getState()
  const today = localToday()

  // looked at again whenever the number of them has changed, and once a visit
  useEffect(() => void lookForRequests(), [asks])
  useEffect(() => void lookForDue(), [])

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
  const { answer, coming } = inOrder(ours)
  const waiting = answer.filter((r) => !putBy?.includes(`ask:${r.id}:${r.status}`))
  const more = waiting.length > EACH + 1 ? waiting.slice(EACH) : []
  if (more.length) lines.push({ key: 'asks', at: 1.5, line: <SeeLine key="asks" kind="asks" icon={<HandHelping size={17} />} tone="warn" name={`${more.length} more requests to answer`} onClick={toRequests} acts={go('Open', toRequests)} /> })
  for (const r of [...waiting, ...coming]) {
    if (more.includes(r)) continue
    const who = requests.people[r.customer_id]?.name || requests.people[r.customer_id]?.email || 'A customer'
    if (toAnswer(r)) add(`ask:${r.id}:${r.status}`, 1, { kind: 'ask', icon: r.kind === 'fault' ? <TriangleAlert size={17} /> : <HandHelping size={17} />, tone: r.kind === 'fault' ? 'bad' : 'warn', name: r.title, say: [`${who} is asking`, KIND[r.kind], r.job_name || r.place].filter(Boolean).join(' · '), onClick: toRequests, acts: go(r.status === 'visit' ? 'Open' : 'Answer', toRequests) })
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
  if (told) add(`told:${today}:${told}`, 4, { kind: 'told', icon: <MessageSquareWarning size={17} />, name: me?.role === 'creator' ? `${told} new ${told === 1 ? 'thing' : 'things'} said about the app` : 'Your feedback has been answered', onClick: () => setUi({ screen: 'feedback' }), acts: go('Read', () => setUi({ screen: 'feedback' })) })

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
