// A job that was made on a build in EProject, shown here scene by scene: a picture of each, what is to be done there, and a tick. They are made and changed on
// the build. The ticks are the same on both sides.

import { Camera, CheckCheck, DraftingCompass, ImageOff, Images } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useFile } from '../data/files'
import { set, theHost, useCp, useHas, useMe, useRow } from '../data/store'
import { isPutAway } from '../model/archive'
import { isLive } from '../model/jobs'
import { thereAt, VIEW, type Work, worksOf } from '../model/scenes'
import type { ID, Job, Scene, ScenePic } from '../model/types'
import { dayOf, saying } from '../model/when'
import { openWrap } from '../pages/later'
import { Btn, Card, cls, Name, Note, Tick, useSome } from './kit'
import { useDrawn } from './linked'
import { open } from './nav'
import { Nearer, NotHere, Over, Photo } from './photos'
import { openThere } from './ways'

/** What a job here is made of, by the jobs on the build. Nothing in an account that has no place for it yet. */
export function useWorks(job: ID): Work[] {
  const scenes = useCp((s) => s.all.scenes)
  const has = useHas('scenes')
  return useMemo(() => (has ? worksOf(Object.values(scenes), job) : []), [scenes, job, has])
}
/** Ticked off, or not after all. */
export const tickScene = (s: Scene, on: boolean) => set('scenes', s.id, { done_at: on ? new Date().toISOString() : null })

/** How often one that has not come yet is asked for again, and for how long: it can be a little behind what is said of it, as it comes from the device it was taken on. */
const AGAIN = 15_000
const TIMES = 20
/** The address of a picture of theirs, with what was drawn on it by hand. `null`: it could not be had. */
function usePic(p: ScenePic | undefined, view: string, turn = 0): string | null | undefined {
  const [times, setTimes] = useState(0)
  const url = useFile(p && thereAt(p.path), turn * (TIMES + 1) + times)
  const online = useCp((s) => s.online)
  useEffect(() => {
    if (url !== null || !online || times >= TIMES) return
    const t = setTimeout(() => setTimes(times + 1), AGAIN)
    return () => clearTimeout(t)
  }, [url, online, times])
  const mark = p?.marks.length ? theHost().marked : undefined
  const [got, setGot] = useState<{ of: string; url: string }>()
  const of = url && p && mark ? `${url} ${JSON.stringify(p.marks)}` : undefined
  useEffect(() => {
    if (!of || !url || !p || !mark) return
    let on = true
    // without them it is better than nothing
    mark(url, { w: p.w, h: p.h, marks: p.marks, view }).then((to) => on && setGot({ of, url: to }), () => on && setGot({ of, url }))
    return () => void (on = false)
  }, [of])
  return of ? (got?.of === of ? got.url : undefined) : url
}
const own = (s: Scene): ScenePic | undefined => (s.pic ? { path: s.pic, w: s.w, h: s.h, marks: s.marks } : undefined)
/** All there is to see of one: its own picture first. */
const seen = (s: Scene): ScenePic[] => [...[own(s)].filter((x) => !!x), ...s.photos]

/** A small one. */
function Small({ p, view, name }: { p: ScenePic; view: string; name: string }) {
  const url = usePic(p, view)
  return url ? <img src={url} alt={name} loading="lazy" draggable={false} /> : url === null ? <ImageOff size={18} aria-label="Not available" /> : null
}

export function Scenes({ job }: { job: Job }) {
  const works = useWorks(job.id)
  return works.map((w) => <One key={w.key} w={w} job={job} />)
}
function One({ w, job }: { w: Work; job: Job }) {
  const me = useMe()
  const locked = !me.boss && isPutAway(job)
  const there = useDrawn().some((d) => d.id === w.eproject)
  const [shown, more] = useSome(w.scenes, 12)
  const look = (i: number) => open(<SceneLook job={job.id} of={w.key} at={i} />)
  const mine = me.boss || job.staff.includes(me.id)
  const all = w.closed || w.done === w.scenes.length
  // what is said of the job as a whole is what its description began as
  const say = w.say.trim() && !job.about.includes(w.say.trim()) ? w.say.trim() : ''
  return (
    <Card title={w.called && w.called !== job.title ? w.called : 'Scenes'} more={<span className="cp-2 cp-sm cp-num">{w.done} of {w.scenes.length} completed</span>}>
      {say && <p className="cp-words" style={{ marginBottom: 12 }}>{say}</p>}
      <ol className="cp-scenes">
        {shown.map((s, i) => (
          <li key={s.id} className={cls('cp-scene', !!s.done_at && 'done')}>
            <Tick className="cp-scene-tick" on={!!s.done_at} disabled={locked} set={(on) => tickScene(s, on)}><span className="cp-hide">Scene {i + 1} completed</span></Tick>
            <button type="button" className="cp-scene-in" onClick={() => look(i)}>
              {own(s) ? <span className="cp-scene-pic"><Small p={own(s)!} view={s.view} name="" /></span> : null}
              <span className="cp-grow">
                <span className="cp-3 cp-sm">Scene {i + 1}</span>
                <span className="cp-b" style={{ display: 'block' }}>{s.name || VIEW[s.view] || ''}</span>
                {s.words && <span className="cp-scene-words">{s.words}</span>}
                {(s.photos.length > 0 || s.done_at) && (
                  <span className="cp-scene-more cp-2 cp-sm">
                    {s.photos.length > 0 && <span><Camera size={14} /> {s.photos.length} {s.photos.length === 1 ? 'photo' : 'photos'}</span>}
                    {s.done_at && <span>Completed {s.done_by && <>by <Name who={s.done_by} first me={false} />, </>}{saying(dayOf(s.done_at))}</span>}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {more}
      {all && mine && isLive(job) && !locked && (
        <div style={{ marginTop: 12 }}><Note as="good" more={<Btn small onClick={() => openWrap(job, 'finished')}><CheckCheck size={16} />Complete job</Btn>}>All scenes are completed.</Note></div>
      )}
      <div className="cp-btns" style={{ marginTop: 12 }}>
        <Btn onClick={() => look(Math.max(0, w.scenes.findIndex((s) => !s.done_at)))}><Images size={16} />View scenes</Btn>
        {there && <Btn onClick={() => openThere(w.eproject, { job: w.explain })}><DraftingCompass size={16} />Open in EProject</Btn>}
      </div>
    </Card>
  )
}

/** One at a time, as big as it will go, with what is to be done beside it or under it: back and forth from one to the next. */
export function SceneLook({ job: id, of, at }: { job: ID; of: string; at: number }) {
  const me = useMe()
  const job = useRow('jobs', id)
  const w = useWorks(id).find((x) => x.key === of)
  const there = useDrawn().some((d) => d.id === w?.eproject)
  const [i, setI] = useState(at)
  // which of its pictures, the first being its own
  const [n, setN] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [turn, setTurn] = useState(0)
  const [bad, setBad] = useState<string>()
  // one may be taken off the build while it is looked at
  const on = Math.min(i, (w?.scenes.length ?? 1) - 1)
  const s = w?.scenes[on]
  const pics = s ? seen(s) : []
  const p = pics[Math.min(n, pics.length - 1)] as ScenePic | undefined
  // the photos that go with a scene are what they are, whatever it is looked at from
  const url = usePic(p, p && p.path === s?.pic ? s.view : 'photo', turn)
  const way = (by: number) => {
    const to = Math.min((w?.scenes.length ?? 1) - 1, Math.max(0, on + by))
    if (to === on) return
    setI(to)
    setN(0)
    setZoom(1)
  }
  const name = s ? s.name || VIEW[s.view] || '' : ''
  return (
    <Over
      className="cp-scene-look"
      name={w ? `Scene ${on + 1} of ${w.scenes.length}` : 'Scenes'}
      title={w ? <>Scene {on + 1} <span style={{ opacity: 0.7 }}>of {w.scenes.length}</span></> : 'Scenes'}
      under={w?.called}
      way={way}
      from={w && [on, w.scenes.length]}
      acts={url && url !== bad && <Nearer zoom={zoom} setZoom={setZoom} />}
      foot={
        s && job && (
          <footer className="cp-scene-foot">
            <div className="cp-scene-say">
              {name && <b className="cp-b">{name}</b>}
              {s.words && <p className="cp-words">{s.words}</p>}
              {!s.words && !name && <p>Nothing has been written for this scene.</p>}
            </div>
            {pics.length > 1 && (
              <div className="cp-scene-pics" role="group" aria-label="Pictures of this scene">
                {pics.map((x, k) => (
                  <button key={`${x.path} ${k}`} type="button" className="cp-scene-pic" aria-pressed={x === p} aria-label={x.path === s.pic ? 'The scene' : `Photo ${k + (s.pic ? 0 : 1)}`} onClick={() => (setN(k), setZoom(1))}>
                    <Small p={x} view={x.path === s.pic ? s.view : 'photo'} name="" />
                  </button>
                ))}
              </div>
            )}
            <div className="cp-scene-does">
              <Tick on={!!s.done_at} disabled={!me.boss && isPutAway(job)} set={(yes) => tickScene(s, yes)}>
                {s.done_at ? <>Completed {s.done_by && <>by <Name who={s.done_by} first me={false} />, </>}{saying(dayOf(s.done_at))}</> : 'Mark as completed'}
              </Tick>
              {there && <Btn small onClick={() => openThere(s.eproject, { job: s.explain, scene: s.step })}><DraftingCompass size={16} />Open in EProject</Btn>}
            </div>
          </footer>
        )
      }
    >
      {!s ? (
        <p>This scene has been removed in EProject.</p>
      ) : !p ? (
        <p className="cp-3">No picture with this scene.</p>
      ) : url && url !== bad ? (
        <Photo key={`${s.id} ${p.path}`} src={url} name={name} zoom={zoom} setZoom={setZoom} bad={() => setBad(url)} />
      ) : url ? (
        <p>This image is damaged.</p>
      ) : url === null ? (
        <NotHere what="image" again={() => setTurn(turn + 1)} />
      ) : (
        <p>Loading…</p>
      )}
    </Over>
  )
}
