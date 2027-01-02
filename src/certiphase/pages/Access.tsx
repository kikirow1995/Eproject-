// Who can use which of the two apps, and the AI in each. The creator gives and takes away each on its own, and nobody else can.

import { Building2, HardHat, SlidersHorizontal, Sparkles, UserPlus, UserRound } from 'lucide-react'
import { type ReactNode, Suspense, useState } from 'react'
import type { Account } from '../data/backend'
import { accounts, set, sync, theHost, useCp, useHas, useRow } from '../data/store'
import { type App, APPS, askAbout, called, saidOf, whoIs } from '../model/access'
import { ago } from '../model/when'
import { Btn, Card, Empty, Face, Head, Note, Pill, Search, Sheet, sure, Toggle, useAsked, useSome } from '../ui/kit'
import { close, go, oops, open, say } from '../ui/nav'
import { AddPerson } from './Team'

/** What is the app's own in one of the section's sheets. It is fetched once it is wanted, and only the sheet waits for it. */
const Theirs = ({ children }: { children: ReactNode }) => <Suspense fallback={<p className="cp-2">Loading…</p>}>{children}</Suspense>
/** What the AI does for one of them: all of it is the app's own, and is so as soon as it is switched. */
export function WhatItDoes({ a, done }: { a: Account; done: () => void }) {
  const { For } = theHost().ai!.people!
  return (
    <Sheet title={`The AI for ${called(a)}`} wide loses={false} foot={<Btn as="lead" onClick={close}>Done</Btn>}>
      <Theirs>
        <For a={a} changed={done} />
      </Theirs>
    </Sheet>
  )
}
export function ForEverybody({ done }: { done: () => void }) {
  const { All } = theHost().ai!.people!
  return (
    <Sheet title="The AI for everybody" wide loses={false} foot={<Btn as="lead" onClick={close}>Done</Btn>}>
      <Theirs>
        <All changed={done} />
      </Theirs>
    </Sheet>
  )
}

/** The switches for one of them: each of the two apps, which is asked about first in the words for what it will do, and the AI in it. */
export function Switches({ a, done }: { a: Account; done: () => void }) {
  const [busy, setBusy] = useState(false)
  /** What has just been switched, until the list has it as well. */
  const [now, setNow] = useState<Partial<Record<App, boolean>>>({})
  const ai = theHost().ai?.people
  const s = useRow('staff', a.id)
  const numbers = useHas('numbers')
  const change = async (app: App, on: boolean) => {
    setBusy(true)
    try {
      await theHost().backend.give(a.id, { [app]: on })
      await sync()
      say(saidOf(a, app, on))
    } catch (e) {
      oops(e)
    }
    done()
    setBusy(false)
  }
  // nothing is lost by this one, and it can be put back as quickly, so nobody is asked
  const changeAi = async (app: App, on: boolean) => {
    setNow((x) => ({ ...x, [app]: on }))
    try {
      await ai!.give(a, app, on)
      say(`The AI in ${APPS[app]} is ${on ? 'on' : 'off'} for ${called(a)}`)
    } catch (e) {
      setNow((x) => ({ ...x, [app]: undefined }))
      oops(e)
    }
    done()
  }
  return (
    <div className="cp-switches" role="group" aria-label={`Access for ${called(a)}`} aria-busy={busy}>
      {(['certiphase', 'eproject'] as const).map((app) => (
        <div key={app} className="cp-switch" role="group" aria-label={APPS[app]}>
          <Toggle
            on={a[app]}
            set={(on) => {
              if (busy) return
              const { title, words, yes } = askAbout(a, app, on)
              sure({ title, children: words, yes, as: on ? 'lead' : 'stop', act: () => void change(app, on) })
            }}
          >
            {APPS[app]}
          </Toggle>
          {ai && a[app] && a[`ai_${app}`] !== undefined && (
            <Toggle on={now[app] ?? !!a[`ai_${app}`]} set={(on) => void changeAi(app, on)}>
              The AI
            </Toggle>
          )}
        </div>
      ))}
      {numbers && s && !s.boss && a.certiphase && a.eproject && a.ours && (
        <div className="cp-switch one" role="group" aria-label="Quotes and invoices">
          <Toggle on={s.papers !== false} set={(papers) => (set('staff', s.id, { papers }), say(`${called(a)} ${papers ? 'can' : 'can no longer'} make quotes and invoices in Certiphase`))}>Quotes and invoices</Toggle>
        </div>
      )}
      {ai && (a.certiphase || a.eproject) && a.ai_own !== undefined && (
        <Btn small onClick={() => open(<WhatItDoes a={a} done={done} />)}>
          <SlidersHorizontal size={15} />
          What the AI does
        </Btn>
      )}
    </div>
  )
}

const GROUPS: { name: string; under: string; has: (a: Account) => boolean }[] = [
  { name: 'Certiphase employees', under: 'These people can open Certiphase. EProject is switched on separately for each of them.', has: (a) => a.certiphase },
  { name: 'EProject only', under: 'These people cannot open or see anything in Certiphase.', has: (a) => !a.certiphase && a.eproject },
  { name: 'No access', under: 'These people cannot sign in to either app. Their records are kept.', has: (a) => !a.certiphase && !a.eproject },
]

export function AccessPage() {
  const { got, wrong, again } = useAsked(accounts, [])
  const [q, setQ] = useState('')
  const words = q.trim().toLowerCase().split(/\s+/)
  // one from before this could be asked of it knows only the staff, and can change nothing here
  const old = got?.some((a) => a.old)
  const ai = !!theHost().ai?.people && !!got?.some((a) => a.ai_own !== undefined)
  const list = (old ? [] : (got ?? [])).filter((a) => words.every((w) => `${a.name} ${a.email} ${a.company}`.toLowerCase().includes(w)))
  return (
    <div className="cp-page cp-narrow">
      <Head title="App access" under={`Certiphase${ai ? ', EProject and the AI in each' : ' and EProject'} are switched on separately for each person. Only you can change this.`}>
        {ai && (
          <Btn onClick={() => open(<ForEverybody done={again} />)}>
            <Sparkles size={17} />
            AI settings
          </Btn>
        )}
        <Btn as="lead" onClick={() => open(<AddPerson />)}>
          <UserPlus size={17} />
          Add employee
        </Btn>
      </Head>
      {wrong && <Note as="bad" more={<Btn small onClick={again}>Try again</Btn>}>{got ? 'This list could not be updated. It shows access as it was last received.' : wrong}</Note>}
      {old && <Note>Your account system needs one update before access can be changed here. In GitHub, open the EProject repository, go to Actions, choose “Set up accounts” and select “Run workflow”.</Note>}
      {!got && !wrong && <p className="cp-2">Loading…</p>}
      {got && !old && got.length > 6 && <Search value={q} set={setQ} placeholder="Search by name, email or company" />}
      {got?.length === 0 && (
        <Card>
          <Empty icon={<UserPlus />} title="No other users">When you add an employee here or a user in EProject, they are listed here with the access they have.</Empty>
        </Card>
      )}
      {GROUPS.map((g) => <Some key={g.name} g={g} list={list.filter(g.has)} q={q} again={again} />)}
      {q.trim() && got && !old && !list.length && <p className="cp-2">No users match “{q.trim()}”.</p>}
    </div>
  )
}

function Some({ g, list, q, again }: { g: (typeof GROUPS)[number]; list: Account[]; q: string; again: () => void }) {
  const [some, more] = useSome(list, 25, q)
  if (!list.length) return null
  return (
    <Card className="none" title={g.name} more={<span className="cp-3 cp-sm cp-num">{list.length}</span>}>
      <p className="cp-hint cp-under">{g.under}</p>
      <div className="cp-list">
        {some.map((a) => <OnePerson key={a.id} a={a} again={again} />)}
      </div>
      {more}
    </Card>
  )
}

function OnePerson({ a, again }: { a: Account; again: () => void }) {
  const known = useCp((s) => !!s.all.staff[a.id])
  const Icon = a.kind === 'customer' ? UserRound : a.ours ? HardHat : Building2
  const name = <span className="cp-b" style={{ display: 'block' }}>{called(a)}</span>
  return (
    <div className="cp-item cp-has">
      {known ? <Face who={a.id} /> : <span className="cp-face plain"><Icon size={16} /></span>}
      <span className="cp-grow">
        {known ? <button type="button" className="cp-link" onClick={() => go('person', { id: a.id, tab: 'details' })}>{name}</button> : name}
        <span className="cp-2 cp-sm cp-words" style={{ display: 'block' }}>{[whoIs(a), a.name && a.email].filter(Boolean).join(' · ')}</span>
        <span className="cp-3 cp-sm" style={{ display: 'block' }}>{a.joined ? (a.seen_at ? `Last signed in ${ago(a.seen_at)}` : 'Has not signed in') : <Pill look="warn">Invitation pending</Pill>}</span>
      </span>
      <Switches a={a} done={again} />
    </div>
  )
}
