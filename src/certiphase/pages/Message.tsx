// A message to a customer, with the words ready: which one it is, what it says, and the ways to send it.

import { useState } from 'react'
import { change, useChoices, useHas, useMe, useRow, useRows } from '../data/store'
import { remindedOf } from '../data/doing'
import { certName, nextVisit } from '../model/jobs'
import { goesTo, IN_MINUTES, MESSAGE, type Message, messagesFor, peopleOf, type Person, TIMED, timeIn, wordsFor } from '../model/message'
import type { Cert, ID } from '../model/types'
import { today } from '../model/when'
import { Tag } from '../ui/brand'
import { useClientOf } from '../ui/jobbits'
import { Area, Btn, Chip, Empty, Named, Note, Seg, Sheet } from '../ui/kit'
import { open, say } from '../ui/nav'
import { useInvoices, usePaying } from '../ui/owing'
import { SendBy } from '../ui/send'
import { ClientForm } from './later'

const numbers = (p: Person) => [p.phone, p.email].filter(Boolean).join(', ')

/** `client`: for what is not on a job. `as`: the one that it was opened for. `charge`: which invoice, where there are several. */
export function MessageSheet({ job: id, client, as, charge, cert }: { job?: ID; client?: ID; as?: Message; charge?: ID; cert?: Cert }) {
  const me = useMe()
  const job = useRow('jobs', id)
  const theirs = useClientOf(job)
  const named = useRow('clients', client)
  const c = theirs ?? named
  const { company } = useChoices()
  const pay = usePaying()
  const has = useHas('invoices')
  const visits = useRows('visits')
  const payments = useRows('payments')
  const all = useInvoices(me.boss ? id : undefined)
  // the one that should have been paid the longest ago, and for a payment the last that any of it went to
  const owing = charge ? all.find((x) => x.charge === charge) : (all.filter((x) => x.left > 0).sort((a, b) => (a.due < b.due ? -1 : 1))[0] ?? all.at(-1))
  const last = [...all].reverse().find((x) => x.paid > 0)
  const paid = payments.filter((p) => p.job_id === id).sort((a, b) => (`${a.on_day} ${a.created_at}` < `${b.on_day} ${b.created_at}` ? 1 : -1))[0]?.pence
  const visit = job && nextVisit(visits, job.id)
  const list = [...new Set<Message>([...(as ? [as] : []), ...(job && !cert ? messagesFor({ boss: me.boss, job, visit, invoice: owing, paid: !!last }) : ['own' as const])])]
  const [which, setWhich] = useState<Message>(list[0])
  const invoice = which === 'paid' ? last : owing
  const [when, setWhen] = useState(() => ({ mins: 20, now: Date.now() }))
  const [who, setWho] = useState<Person['who']>()
  const [typed, setTyped] = useState<string>()
  const people = peopleOf(job, c)
  const to = people.find((p) => p.who === who) ?? goesTo(which, people)
  const { subject, words } = wordsFor(which, { company, me: me.name, to, job, client: c, visit, ...when, invoice, paid, pay, cert })
  const pick = (m: Message) => {
    setWhich(m)
    setTyped(undefined)
  }
  // what has been changed by hand is kept, with the other time or the other name in it
  const soon = (mins: number) => {
    const now = Date.now()
    setTyped((t) => t?.replace(timeIn(when.mins, when.now), timeIn(mins, now)))
    setWhen({ mins, now })
  }
  const turn = (w: Person['who']) => {
    const hello = (p: Person | undefined) => `Hello${p?.hello ? ` ${p.hello}` : ''},`
    setTyped((t) => t?.replace(hello(to), hello(people.find((p) => p.who === w))))
    setWho(w)
  }
  const sent = () => {
    if (!has || !me.boss) return
    if (which === 'retest' && cert && cert.asked_on !== today()) return say('Noted on the certificate', { name: 'Undo', act: change('certs', cert.id, { asked_on: today() }) })
    if (which !== 'remind' || !invoice) return
    const undo = remindedOf(invoice)
    if (undo) say('Reminder noted on the invoice', { name: 'Undo', act: undo })
  }
  if (!job && !c) return <Sheet mid title="Message"><Empty title="There is nobody to write to">Assign a client to this job first.</Empty></Sheet>
  return (
    <Sheet
      title="Message to customer"
      more={cert ? <Tag>{certName(cert)}</Tag> : job && <Tag>{job.number}</Tag>}
      loses={false}
      foot={<div className="cp-send"><SendBy to={to} subject={subject} words={typed ?? words} sent={sent} /></div>}
    >
      {list.length > 1 && (
        <Named label="What it is about">
          <div className="cp-chips" role="group" aria-label="What it is about">{list.map((m) => <Chip key={m} on={m === which} press={() => pick(m)}>{MESSAGE[m]}</Chip>)}</div>
        </Named>
      )}
      {people.length > 1 && (
        <Named label="Send to"><Seg full label="Send to" value={to!.who} set={turn} options={people.map((p) => [p.who, p.name || 'Site contact'])} /></Named>
      )}
      {TIMED.includes(which) && (
        <Named label="There in">
          <div className="cp-chips" role="group" aria-label="There in">{IN_MINUTES.map((n) => <Chip key={n} on={n === when.mins} press={() => soon(n)}>{n === 60 ? '1 hour' : `${n} min`}</Chip>)}</div>
        </Named>
      )}
      <Area label={to ? `To ${to.name || 'the site contact'}` : 'Message'} rows={6} value={typed ?? words} set={setTyped} hint={to && numbers(to) ? numbers(to) : undefined} />
      {(!to || !numbers(to)) && (
        <Note more={me.boss && c && <Btn small onClick={() => open(<ClientForm was={c} />)}>Add</Btn>}>
          {to ? `No phone number or email address has been recorded for ${to.name || 'the site contact'}.` : 'No client has been assigned to this job.'} You can copy the message and send it another way.
        </Note>
      )}
    </Sheet>
  )
}
