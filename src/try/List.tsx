// The lists that go with trying the app out: what there is to try as one of the made-up people, with what has worked ticked, and
// everybody there is to be. They are on the creator's own page, and over any other from the strip along the top.

import { ArrowRight, Circle, CircleAlert, CircleCheck, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Modal, Text } from '../ui/kit'
import { PEOPLE, somebody } from './people'
import { type PersonId, say, useTry } from './state'
import type { Task } from './tasks'
import { be, firstFor, look, nextFor, takeMe, tasksOf, useHere, worked } from './ways'

const first = (id: PersonId) => somebody(id).name.split(' ')[0]

/** How much of somebody's has been tried and worked: in words, and as a line that fills up. */
export function HowMuch({ who }: { who: PersonId }) {
  const n = useTry((s) => worked(who, s.done))
  const all = tasksOf(who).length
  if (!all) return null
  return (
    <span className="try-much">
      <span className="bar">
        <i style={{ width: `${(100 * n) / all}%` }} />
      </span>
      {n === all ? `All ${all} worked` : `${n} of ${all} worked`}
    </span>
  )
}

/** What there is to try as one of them, in the order that somebody would do it. */
export function Tasks({ who }: { who: PersonId }) {
  const all = tasksOf(who)
  const parts = [...new Set(all.map((t) => t.part))]
  if (!all.length) return <p className="muted">There is nothing on the list for {first(who)} yet. Have a look round all the same.</p>
  return (
    <div className="try-parts">
      {parts.map((part) => (
        <section key={part}>
          <h4 className="section-title">{part}</h4>
          <ul className="try-tasks">
            {all
              .filter((t) => t.part === part)
              .map((t) => (
                <Row key={t.id} t={t} />
              ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** Something that is done before this or after it, mostly by somebody else, and a way straight to it. */
function Theirs({ words, t }: { words: string; t: Task }) {
  const theirs = useTry((s) => s.on === t.who)
  return (
    <div className="try-theirs">
      <span className="grow small">
        {words}
        {!theirs && (
          <>
            , as <b>{somebody(t.who).name}</b>
          </>
        )}
        : {t.name}
      </span>
      <button type="button" className="btn sm" onClick={() => void takeMe(t)}>
        {theirs ? 'Do that first' : `Be ${first(t.who)}`} <ArrowRight size={14} />
      </button>
    </div>
  )
}

function Row({ t }: { t: Task }) {
  const how = useTry((s) => s.done[t.id])
  const came = useHere((s) => s.came[t.id])
  const at = useHere((s) => s.at === t.id)
  const before = useTry((s) => firstFor(t, s.done))
  const [writing, setWriting] = useState(false)
  const row = useRef<HTMLLIElement>(null)
  // the list opens at whatever they were in the middle of
  useEffect(() => {
    if (at) row.current?.scrollIntoView({ block: 'center' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only as it opens: being taken there closes it
  }, [])
  return (
    <li ref={row} className={`try-task ${at ? 'at' : ''}`} data-task={t.id}>
      <button
        type="button"
        className={`try-tick ${how === true ? 'ok' : how ? 'bad' : ''}`}
        role="checkbox"
        aria-checked={how === true}
        aria-label={`It worked: ${t.name}`}
        title={how === true ? 'It worked. Press to take the tick off' : 'Press to tick it: it worked'}
        onClick={() => say(t.id, how === true ? undefined : true)}
      >
        {how === true ? <CircleCheck size={21} /> : how ? <CircleAlert size={21} /> : <Circle size={21} />}
      </button>
      <div className="try-what">
        <b>{t.name}</b>
        <p className="small muted">{t.say}</p>
      </div>
      <div className="try-acts">
        <button type="button" className={`btn sm ${at ? 'primary' : ''}`} onClick={() => void takeMe(t)}>
          Take me there
        </button>
        {!writing && how !== true && (
          <button type="button" className="btn sm ghost" onClick={() => setWriting(true)}>
            {how ? 'Change it' : 'It does not work'}
          </button>
        )}
      </div>
      {before && <Theirs words="First" t={before} />}
      {how === true && nextFor(t).map((x) => <NextOne key={x.id} t={x} />)}
      {typeof how === 'string' && !writing && (
        <div className="issue fail try-wide">
          <span className="grow">{how}</span>
          <button type="button" className="as-link" onClick={() => say(t.id)}>
            Take it off
          </button>
        </div>
      )}
      {writing && <Write t={t} was={typeof how === 'string' ? how : ''} onDone={() => setWriting(false)} />}
      {came !== undefined && <div className={`try-came ${came === true ? 'ok' : 'bad'}`}>{came === true ? 'Went through when they were all checked' : `Did not go through when they were all checked: ${came}`}</div>}
    </li>
  )
}

/** What this has made ready for somebody else, until they have done it. */
function NextOne({ t }: { t: Task }) {
  const did = useTry((s) => s.done[t.id] === true)
  return did ? null : <Theirs words="Now" t={t} />
}

function Write({ t, was, onDone }: { t: Task; was: string; onDone: () => void }) {
  const [words, setWords] = useState(was)
  return (
    <div className="col gap8 try-wide">
      <Text label="What happened, and what should have?" area rows={3} value={words} onChange={(v) => setWords(v.slice(0, 1000))} />
      <div className="row wrap">
        <button
          type="button"
          className="btn sm primary"
          disabled={!words.trim()}
          onClick={() => {
            say(t.id, words.trim())
            onDone()
          }}
        >
          Write it down
        </button>
        <button type="button" className="btn sm" onClick={onDone}>
          Cancel
        </button>
      </div>
      <p className="tiny faint">It is kept with the list. When you have stopped, you can send all of them as feedback.</p>
    </div>
  )
}

/** Over whatever page they are on. */
export function WhatToTry({ who, onElse, onClose }: { who: PersonId; onElse: () => void; onClose: () => void }) {
  // what they have just done is ticked as they come to look
  useEffect(look, [])
  const p = somebody(who)
  return (
    <Modal
      title={`What to try as ${p.name}`}
      wide
      className="try-own try-list"
      onClose={onClose}
      footer={
        <>
          <span className="grow">
            <HowMuch who={who} />
          </span>
          <button type="button" className="btn" onClick={onElse}>
            <UserRound size={16} /> Be somebody else
          </button>
        </>
      }
    >
      <div className="col gap12">
        <p className="small muted">{p.say} A tick comes by itself where it can be seen that something went through. Press the ring for the rest.</p>
        <Tasks who={who} />
      </div>
    </Modal>
  )
}

const GROUPS = [...new Set(PEOPLE.map((p) => p.group))]

/** Everybody there is to be. */
export function WhoToBe({ who, onClose }: { who?: PersonId; onClose: () => void }) {
  return (
    <Modal title="Be somebody else" className="try-own" onClose={onClose}>
      <p className="small muted">What each of them has done stays done, so what you send as one of them is there for the next.</p>
      {GROUPS.map((g) => (
        <section key={g}>
          <h4 className="section-title try-group">{g}</h4>
          <div className="list">
            {PEOPLE.filter((p) => p.group === g).map((p) => (
              <button
                key={p.id}
                type="button"
                className={`list-item ${p.id === who ? 'on' : ''}`}
                aria-current={p.id === who || undefined}
                onClick={() => {
                  onClose()
                  if (p.id !== who) void be(p.id)
                }}
              >
                <span className="grow">
                  <b>{p.name}</b>
                  <span className="small muted try-is">{p.is}</span>
                </span>
                {p.id === who ? <span className="chip accent">You now</span> : <HowMuch who={p.id} />}
              </button>
            ))}
          </div>
        </section>
      ))}
    </Modal>
  )
}

/** What could not be done, on whatever page that was. */
export function Wrong() {
  const wrong = useHere((s) => s.wrong)
  if (!wrong) return null
  const done = () => useHere.setState({ wrong: undefined })
  return (
    <Modal
      title="That could not be done"
      className="try-own"
      onClose={done}
      footer={
        <button type="button" className="btn primary" onClick={done}>
          Close
        </button>
      }
    >
      <p>{wrong}</p>
    </Modal>
  )
}
