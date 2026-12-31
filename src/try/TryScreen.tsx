// The creator's own page for trying the app out: everybody there is to be, with what there is to try as each of them and how it has
// gone, a way to have all of it gone through at once, and what they wrote down about what does not work. Nobody else has it, and it
// is not there while they are being somebody: the strip along the top is then (Bar.tsx).

import { ChevronDown, CircleAlert, CircleCheck, CreditCard, ListChecks, MessageSquareWarning, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { isAside } from '../model/store'
import { Cover } from './Bar'
import { HowMuch, Tasks, Wrong } from './List'
import { PEOPLE, type Somebody, somebody } from './people'
import { useTry } from './state'
import { TASKS } from './tasks'
import './try.css'
import { be, before, BY_ITSELF, checkThem, READY, sendWrote, takeMe, tasksOf, useHere, wrote } from './ways'

const GROUPS = [...new Set(PEOPLE.map((p) => p.group))]

export default function TryScreen() {
  const coming = useHere((s) => s.coming)
  useEffect(() => {
    // in a demo there is nothing of theirs to be read
    if (!isAside()) before()
    // back at whoever they were, and not at the top, unless there is something up there for them to send
    const { last } = useHere.getState()
    if (last && !wrote(useTry.getState().done).length) document.querySelector(`[data-person="${last}"]`)?.scrollIntoView({ block: 'center' })
    useHere.setState({ last: undefined })
  }, [])
  return (
    <>
      <div className="topbar">
        <div className="title">Try it out</div>
      </div>
      <div className="page">
        <div className="page-inner col gap16">
          <p className="muted">Be anybody the app is for, and press everything through. They are all made up: nothing you do as one of them reaches a real person, a real job or any money, and what one of them sends is there for the next.</p>
          <Wrote />
          <CheckAll />
          <div className="col gap16" data-tour="try-people">
            {GROUPS.map((g) => (
              <section key={g}>
                <h3 className="section-title">{g}</h3>
                <div className="try-people">
                  {PEOPLE.filter((p) => p.group === g).map((p) => (
                    <Person key={p.id} p={p} />
                  ))}
                </div>
              </section>
            ))}
          </div>
          <p className="small muted">What goes through here shows that the app works. Real cards, real emails, signing in and the real accounts cannot be tried here: they are tested each time the app is changed.</p>
        </div>
      </div>
      {coming ? <Cover words={READY} /> : <Wrong />}
    </>
  )
}

function Person({ p }: { p: Somebody }) {
  const [open, setOpen] = useState(false)
  const n = tasksOf(p.id).length
  const list = `try-${p.id}`
  return (
    <article className={`card try-person ${open ? 'open' : ''}`} data-person={p.id}>
      <div>
        <h3>{p.name}</h3>
        <p className="try-is">{p.is}</p>
        <p className="small muted try-pays">
          <CreditCard size={14} aria-label="Pays" /> {p.pays}
        </p>
        <p className="small try-say">{p.say}</p>
      </div>
      <HowMuch who={p.id} />
      <div className="row wrap">
        <button type="button" className="btn primary" onClick={() => void be(p.id)}>
          <UserRound size={16} /> Be {p.name.split(' ')[0]}
        </button>
        {!!n && (
          <button type="button" className="btn" aria-expanded={open} aria-controls={open ? list : undefined} onClick={() => setOpen(!open)}>
            What there is to try <ChevronDown size={16} className="try-turn" />
          </button>
        )}
      </div>
      {open && (
        <div id={list}>
          <Tasks who={p.id} />
        </div>
      )}
    </article>
  )
}

/** All of it gone through at once, by what the buttons on the pages call, with what came out. */
function CheckAll() {
  const came = useHere((s) => s.came)
  const checking = useHere((s) => s.checking)
  // they stopped it themselves: that it did not get to the others is nothing wrong
  const enough = useHere((s) => s.enough)
  const all = BY_ITSELF
  if (!all.length) return null
  const did = all.filter((t) => came[t.id] !== undefined)
  const not = did.filter((t) => came[t.id] !== true)
  const press = TASKS.length - all.length
  const right = !not.length && (did.length === all.length || enough)
  return (
    <div className="card col gap12" data-tour="try-check">
      <div className="try-check">
        <div className="grow">
          <h3>Check them all</h3>
          <p className="small muted">Goes through {press ? `the ${all.length} that can be done` : 'all of them'} without pressing anything, as each person in turn, and says what went through. It can take a minute, and leaves your ticks as they are.</p>
        </div>
        <button type="button" className="btn" disabled={checking} onClick={() => void checkThem()}>
          <ListChecks size={16} /> {checking ? 'Checking…' : did.length ? 'Check them again' : 'Check them all'}
        </button>
      </div>
      {!!did.length && !checking && (
        <div className={`issue ${right ? 'ok' : 'fail'}`} role="status">
          {right ? <CircleCheck size={17} /> : <CircleAlert size={17} />}
          <span className="grow">
            {did.length < all.length && `${enough ? 'You stopped it' : 'It stopped'} after ${did.length} of ${all.length}. `}
            {not.length ? `${did.length - not.length} went through. ${not.length} did not:` : `All ${did.length} went through.`}
            {!!press && !not.length && did.length === all.length && ` The other ${press} have to be pressed.`}
          </span>
        </div>
      )}
      {!!not.length && !checking && (
        <ul className="try-not">
          {not.map((t) => (
            <li key={t.id}>
              <span className="grow">
                <b>{t.name}</b>
                <span className="small muted">
                  {somebody(t.who).name}: {came[t.id]}
                </span>
              </span>
              <button type="button" className="btn sm" onClick={() => void takeMe(t)}>
                Take me there
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** What they found that does not work: written down while they were somebody else, and sent as themselves. */
function Wrote() {
  const done = useTry((s) => s.done)
  const list = wrote(done)
  if (!list.length) return null
  return (
    <div className="card col gap12">
      <div className="try-check">
        <div className="grow">
          <h3>What does not work</h3>
          <p className="small muted">{list.length === 1 ? 'One thing that you wrote down.' : `${list.length} things that you wrote down.`} Send {list.length === 1 ? 'it' : 'them'} as feedback, and {list.length === 1 ? 'it is' : 'they are'} on your Feedback page.</p>
        </div>
        <button type="button" className="btn" onClick={sendWrote}>
          <MessageSquareWarning size={16} /> Send as feedback…
        </button>
      </div>
      <ul className="try-not">
        {list.map(({ t, words }) => (
          <li key={t.id}>
            <span className="grow">
              <b>{t.name}</b>
              <span className="small muted">
                {somebody(t.who).name}: {words}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
