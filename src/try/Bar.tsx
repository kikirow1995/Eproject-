// The strip along the top while the creator tries the app out as somebody made up: who they are, somebody else to be, what there is to
// try, starting again and stopping. It is on every page they can come to, before the app as well as in it, so that nobody can take
// what is under it for the real thing, or be left there without a way out. What goes over the page with it is drawn from here too.

import { Circle, CircleCheck, ListChecks, LoaderCircle, RotateCcw, Users, X } from 'lucide-react'
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Modal, useLayer } from '../ui/kit'
import { CardCompany, Giving, Paying } from './Card'
import { WhatToTry, WhoToBe, Wrong } from './List'
import { somebody } from './people'
import { type PersonId, useTry } from './state'
import './try.css'
import { again, BY_ITSELF, look, stop, stopChecking, taskCalled, tasksOf, useHere, worked } from './ways'

/** The app is moved down by as much as the strip takes, whatever that comes to on this screen. */
function useRoomFor(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const root = document.documentElement
    const tell = () => root.style.setProperty('--try-h', `${el.offsetHeight}px`)
    root.classList.add('trying')
    tell()
    const ro = new ResizeObserver(tell)
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.classList.remove('trying')
      root.style.removeProperty('--try-h')
    }
  }, [ref])
}

function Strip({ who }: { who: PersonId }) {
  const ref = useRef<HTMLElement>(null)
  const [up, setUp] = useState<'who' | 'again'>()
  const list = useTry((s) => s.list)
  const n = useTry((s) => worked(who, s.done))
  const at = useHere((s) => taskCalled(s.at))
  const did = useTry((s) => !!at && s.done[at.id] === true)
  const all = tasksOf(who).length
  const p = somebody(who)
  useRoomFor(ref)
  // a press on the page can be what a task was waiting for: its tick comes by itself, without going to look
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && look(), 1500)
    return () => clearInterval(t)
  }, [])
  const toList = () => useTry.setState({ list: true })
  return (
    <>
      <header ref={ref} className="trybar" aria-label="Trying the app out">
        <button type="button" className="try-who" onClick={toList} title={at ? `${at.name}: ${at.say}` : 'What to try'}>
          <span className="try-name">
            <i>Made up</i>
            <b className="ellipsis">
              <span className="try-wide-only">You are </span>
              {p.name}
            </b>
          </span>
          <span className={`try-now ${did ? 'ok' : ''}`} role="status">
            {/* the ring and the tick of the list: on a phone there is no room to say it in words as well */}
            {at && (did ? <CircleCheck size={13} aria-label="It worked" /> : <Circle size={13} aria-label="Now" />)}
            <span className="ellipsis">
              {at && <span className="try-wide-only">{did ? 'It worked: ' : 'Now: '}</span>}
              {at ? at.name : p.is}
            </span>
          </span>
        </button>
        <button type="button" className="btn" onClick={() => setUp('who')} aria-label="Be somebody else" title="Be somebody else">
          <Users size={18} /> <span>Somebody else</span>
        </button>
        <button type="button" className="btn" onClick={toList} aria-label={all ? `What to try: ${n} of ${all} worked` : 'What to try'} title="What to try">
          <ListChecks size={18} /> <span>What to try</span>
          {!!all && (
            <em>
              {n}/{all}
            </em>
          )}
        </button>
        <button type="button" className="btn" onClick={() => setUp('again')} aria-label="Start again" title="Start again">
          <RotateCcw size={17} /> <span>Start again</span>
        </button>
        <button type="button" className="btn try-stop" onClick={() => void stop()} aria-label="Stop trying it out" title="Stop, and go back to your own account">
          <X size={18} /> <span>Stop</span>
        </button>
      </header>
      {list && (
        <WhatToTry
          who={who}
          onElse={() => {
            useTry.setState({ list: false })
            setUp('who')
          }}
          onClose={() => useTry.setState({ list: false })}
        />
      )}
      {up === 'who' && <WhoToBe who={who} onClose={() => setUp(undefined)} />}
      {up === 'again' && (
        <Modal
          title="Start again?"
          className="try-own"
          onClose={() => setUp(undefined)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setUp(undefined)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  setUp(undefined)
                  void again()
                }}
              >
                Start again
              </button>
            </>
          }
        >
          <p className="muted">Everything that these made-up people have made, sent, answered and paid goes back to how it was at first. You are still {p.name}, and your ticks stay.</p>
        </Modal>
      )}
    </>
  )
}

/** Over all of the page while somebody is being got ready: nothing can be pressed, and nobody is seen half way to being somebody else. */
export function Cover({ words }: { words: string }) {
  const checking = useHere((s) => s.checking)
  const been = useHere((s) => s.been)
  return (
    <div className="try-cover">
      {/* the AI puts nothing on a drawing while there is a dialog open over it, and it has its turn as well when all of it is gone through */}
      {!checking && <AsDialog />}
      <LoaderCircle size={30} />
      <b role="status">{words}</b>
      {checking ? <HowFar /> : !been && <span className="muted">The first time takes a little longer</span>}
    </div>
  )
}

/** Neither a key nor the Back of the phone does anything to what is behind it. */
function AsDialog() {
  useLayer()
  return null
}

/** How far it has got with going through all of it, and a way out of that: on a phone it can be a while. */
function HowFar() {
  const n = useHere((s) => Object.keys(s.came).length)
  const enough = useHere((s) => s.enough)
  const on = useTry((s) => s.on)
  const all = BY_ITSELF.length
  return (
    <>
      <span className="bar" role="progressbar" aria-label="How far it has got" aria-valuemin={0} aria-valuemax={all} aria-valuenow={n}>
        <i style={{ width: `${(100 * n) / all}%` }} />
      </span>
      <span className="muted">
        {n} of {all}
        {on && `, as ${somebody(on).name}`}
      </span>
      <button type="button" className="btn" disabled={enough} onClick={stopChecking}>
        {enough ? 'Stopping…' : 'Stop'}
      </button>
    </>
  )
}

export default function Bar() {
  const { on, busy, pay, card, give } = useTry()
  return (
    <>
      {on && <Strip key={on} who={on} />}
      {pay && <Paying pay={pay} />}
      {card && <CardCompany page={card} />}
      {give && <Giving give={give} />}
      {busy ? <Cover words={busy} /> : <Wrong />}
    </>
  )
}
