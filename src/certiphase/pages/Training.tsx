// Training: the lessons there are, with what whoever is looking has completed of them, and for the creator what everybody has. A lesson is
// shown by the app around the section, over the page. It is approved there as well: here it only says how many are waiting for that.

import { Circle, CircleCheck, CloudOff, GraduationCap } from 'lucide-react'
import { Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { theHost, useRows } from '../data/store'
import { matches } from '../model/jobs'
import { byTopic, type Completed, type Lesson, type Trained, trainedOf } from '../model/training'
import type { Moment } from '../model/types'
import { dated, dayOf } from '../model/when'
import { Btn, Card, Empty, Face, Head, initials, Item, Note, oneOf, Search, Seg, Sheet, useAsked } from '../ui/kit'
import { leaveFor, oops, open, say, turn, useNav, useShut } from '../ui/nav'
import { useTraining } from '../ui/training'

const TABS = ['lessons', 'employees'] as const
/** With more of them than this, there is a box to find one by. */
const MANY = 12

const on = (at: Moment) => dated(dayOf(at))
const Loading = () => <div className="cp-coming" role="status">Loading…</div>

export function TrainingPage() {
  const from = theHost().training
  const { list, state, waits } = useTraining()
  const tab = oneOf(useNav((s) => s.at.tab), TABS)
  useEffect(() => {
    if (from) void from.look()
    // come to by an old link, in an app that has none
    else turn({ page: 'home', tab: undefined })
  }, [from])
  if (!from) return null
  const did = list.filter((x) => x.done).length
  const { approve, completed } = from
  return (
    <div className="cp-page">
      <Head title="Training" under={did ? `${did} of ${list.length} ${list.length === 1 ? 'lesson' : 'lessons'} completed` : undefined} />
      {completed && list.length > 0 && <Seg full label="Training sections" value={tab} set={(t) => turn({ tab: t })} options={[['lessons', 'Lessons'], ['employees', 'Employee records']]} />}
      {tab === 'employees' && completed && list.length ? (
        <Records list={list} ask={completed} />
      ) : (
        <>
          {approve && waits > 0 && (
            <Note as="info" more={<Btn small onClick={() => void leaveFor(approve, true).catch(oops)}>Review</Btn>}>
              {waits === 1 ? '1 lesson is' : `${waits} lessons are`} waiting for your approval. Employees can see a lesson once it has been approved.
            </Note>
          )}
          {list.length ? (
            <Lessons list={list} />
          ) : state === 'wait' ? (
            <Loading />
          ) : (
            <Card className="none">
              {state === 'here' ? (
                <Empty icon={<GraduationCap />} title={approve ? 'No lessons approved yet' : 'No lessons available yet'} />
              ) : (
                <Empty icon={<CloudOff />} title="Lessons could not be loaded" more={<Btn onClick={() => void from.look()}>Try again</Btn>}>
                  They have to be downloaded once before they can be used offline.
                </Empty>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  )
}

// ── the lessons ──

function Lessons({ list }: { list: Lesson[] }) {
  const [find, setFind] = useState('')
  const found = list.filter((x) => matches(find, x.title, x.about, x.topic))
  return (
    <>
      {list.length > MANY && <Search value={find} set={setFind} placeholder="Search lessons" />}
      {byTopic(found).map(([topic, some]) => (
        <Card key={topic} className="none" title={topic}>
          <div className="cp-list">
            {some.map((x) => (
              <Row key={x.id} x={x} />
            ))}
          </div>
        </Card>
      ))}
      {!found.length && <Card className="none"><Empty title="No results">Try another word.</Empty></Card>}
    </>
  )
}
const Row = ({ x }: { x: Lesson }) => (
  <Item press={() => open(<Taking x={x} />)}>
    {x.done ? <CircleCheck size={20} style={{ color: 'var(--good)' }} /> : <Circle size={20} />}
    <span className="cp-spread">
      <span className="cp-grow cp-col none">
        <span className="cp-b">{x.title}</span>
        <span className="cp-2 cp-sm">{x.about}</span>
        <span className="cp-3 cp-sm">{x.slides} slides, about {x.minutes === 1 ? '1 minute' : `${x.minutes} minutes`}</span>
      </span>
      {x.done && <span className="cp-2 cp-sm">Completed {on(x.done)}{x.changed && ', updated since'}</span>}
    </span>
  </Item>
)

/** A lesson, for as long as somebody is on it. It stays as it was when they opened it, whatever is done to it in the meantime. */
function Taking({ x }: { x: Lesson }) {
  const shut = useShut()
  const [it] = useState(() => {
    const { show, complete } = theHost().training!
    return show(x.id, shut, () => {
      shut()
      void complete(x.id)
        .then((back) => say(`“${x.title}” completed`, { name: 'Undo', act: () => void back().catch(oops) }))
        .catch(oops)
    })
  })
  useEffect(() => {
    if (it) return
    shut()
    say('This lesson is no longer available.', undefined, true)
  }, [it])
  // back to the row that was pressed, once the page under it takes notice of anything again
  useLayoutEffect(() => {
    const was = document.activeElement as HTMLElement | null
    return () => void setTimeout(() => was?.isConnected && was.focus({ preventScroll: true }))
  }, [])
  return <Suspense fallback={<div className="cp-over cp-coming" role="status" onClick={shut}>Loading…</div>}>{it}</Suspense>
}

// ── for the creator: what everybody has completed ──

function Records({ list, ask }: { list: Lesson[]; ask: () => Promise<Completed[]> }) {
  const { got, wrong, again } = useAsked(ask, [list])
  const staff = useRows('staff')
  if (!got) return wrong ? <Card className="none"><Empty icon={<CloudOff />} title="Records could not be loaded" more={<Btn onClick={again}>Try again</Btn>}>{wrong}</Empty></Card> : <Loading />
  const all = trainedOf(list, got, staff)
  return (
    <Card className="none">
      {all.length ? (
        <div className="cp-list">
          {all.map((w) => (
            <Item key={w.id} press={() => open(<Record w={w} list={list} />)}>
              {staff.some((s) => s.id === w.id) ? <Face who={w.id} /> : <span className="cp-face"><span aria-hidden="true">{initials(w.name)}</span></span>}
              <span className="cp-grow cp-col none">
                <span className="cp-b">{w.name}</span>
                <span className="cp-2 cp-sm">{w.last ? `Last completed ${on(w.last)}` : 'None completed'}</span>
              </span>
              <span className="cp-num cp-2">{w.did.size} of {list.length}</span>
            </Item>
          ))}
        </div>
      ) : (
        <Empty title="No employees" />
      )}
    </Card>
  )
}
/** What they have completed is first: that is what is looked for, and there may be a good many that they have not. */
function Record({ w, list }: { w: Trained; list: Lesson[] }) {
  const title = new Map(list.map((x) => [x.id, x.title]))
  const rest = list.filter((x) => !w.did.has(x.id))
  return (
    <Sheet mid title={w.name}>
      {w.did.size > 0 && <h3 className="cp-part">Completed</h3>}
      {w.did.size > 0 && (
        <div className="cp-col tight">
          {[...w.did].map(([id, at]) => (
            <div className="cp-row" key={id}>
              <span className="cp-grow">{title.get(id)}</span>
              <span className="cp-2 cp-sm">{on(at)}</span>
            </div>
          ))}
        </div>
      )}
      {rest.length > 0 && <h3 className="cp-part">Not completed</h3>}
      {rest.length > 0 && (
        <div className="cp-col tight">
          {rest.map((x) => (
            <div className="cp-row" key={x.id}>{x.title}</div>
          ))}
        </div>
      )}
    </Sheet>
  )
}
