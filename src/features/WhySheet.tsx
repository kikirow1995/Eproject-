// Who says that something the app pointed out is fine, and why: the one sheet that asks, over whatever it was asked from. Nothing
// is asked that is known, and a reason is one press.

import { useId, useState } from 'react'
import { settingsOn } from '../model/company'
import { useProject, useStore } from '../model/store'
import { iAm } from '../platform/me'
import { Modal, Toggle } from '../ui/kit'
import { keepAnswer, leaveNameOut, reasonsFor, writing } from './answer'
import { askNoMore, useFine, type Asking } from './faultList'
import './faults.css'

export default function WhySheet() {
  const on = useFine((s) => s.on)
  // the job went, or was changed for another, with the question still up
  const job = useStore((s) => !!s.project && !s.project.shared && !s.own)
  return on && job ? <Why key={`${on.list[0]?.key} ${on.who}`} {...on} /> : null
}

function Why({ list, like, who, why, then }: Asking) {
  const p = useProject()
  const own = useStore((s) => s.settings)
  const [names, setNames] = useState(who)
  const [too, setToo] = useState(false)
  const [words, setWords] = useState('')
  const box = useId()
  const done = (reason?: string) => {
    askNoMore()
    keepAnswer(too ? [...list, ...like] : list, reason?.trim())
    then?.()
  }
  const on = () => (why ? setNames(false) : done())
  if (names)
    return (
      <Modal className="why-sheet" title="Who is this?" onClose={askNoMore}>
        <div className="col gap12">
          <div className="muted">Your name is kept beside what you say is fine. This is asked once, and remembered on this device.</div>
          <div className="whys">
            {settingsOn(p, own)
              .engineers.filter((e) => e.name.trim())
              .map((e) => (
                <button key={e.name} type="button" className="btn" onClick={() => (iAm(e), on())}>
                  {e.name}
                </button>
              ))}
          </div>
          <button type="button" className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => (leaveNameOut(), on())}>
            Leave my name out
          </button>
        </div>
      </Modal>
    )
  const by = writing()
  return (
    <Modal className="why-sheet" title={list.length > 1 ? 'Why are they fine?' : 'Why is it fine?'} onClose={askNoMore}>
      <div className="col gap12">
        <div className="muted">
          {list.length > 1 ? (
            `${list.length} things that were pointed out.`
          ) : (
            <>
              <b>{list[0].title}</b> {list[0].text}
            </>
          )}
        </div>
        {like.length > 0 && <Toggle label={like.length === 1 ? 'The same goes for the other one like it' : `The same goes for the other ${like.length} like it`} checked={too} onChange={setToo} />}
        <div className="whys">
          {reasonsFor(list).map((t) => (
            <button key={t} type="button" className="btn" onClick={() => done(t)}>
              {t}
            </button>
          ))}
        </div>
        <form
          className="why-own"
          onSubmit={(e) => {
            e.preventDefault()
            if (words.trim()) done(words)
          }}
        >
          <label className="small muted" htmlFor={box}>
            Or in your own words
          </label>
          <span>
            <input id={box} className="input" value={words} onChange={(e) => setWords(e.target.value)} enterKeyHint="done" autoComplete="off" />
            <button type="submit" className="btn primary" disabled={!words.trim()}>
              Keep it
            </button>
          </span>
        </form>
        <div className="tiny faint">{by ? `Kept with your name, ${by}, and today’s date` : 'Kept with today’s date'}, for you and your firm: it is not printed, and customers do not see it.</div>
      </div>
    </Modal>
  )
}
