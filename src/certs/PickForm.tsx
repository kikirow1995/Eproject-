// The choice of a form: for a new certificate, and for one that was started on the wrong one. On a phone it is one page of
// tiles, with a page behind each kind of work. Where there is room the kinds stand down the side, and what is in one is beside
// them. Whatever is typed is looked for in all of them, wherever somebody has got to.

import { ArrowLeft, CircleHelp, CornerDownLeft, History, LayoutTemplate, Zap } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useStore } from '../model/store'
import type { CertTemplate } from '../model/types'
import { FindBox } from '../ui/Arrange'
import { KindMark } from '../ui/Kind'
import { useScreen } from '../ui/kit'
import './certs.css'
import { pickId, pickName, pickOf } from './forms'
import { kindOfForm } from './kinds'
import { useDown, WIDE, type Down, type Looking } from './pickAt'
import { findPicks, NEEDS, pageName, picksIn, USUAL, usedLately, whatFor, WORK, workOf, type Hit, type PageId, type Work } from './picking'
import './picking.css'
import type { FormDef } from './schema'
import { saysTemplate } from './templates'

const WHICH = 'Which one do I need?'
/** How many stand above the kinds of work, one tap away. */
const FEW = 4
/** There is a keyboard in front of whoever has a mouse. On a phone, one that comes up by itself hides half of what there is to press. */
const typing = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches

const WorkMark = ({ w, size = 20 }: { w: Work; size?: number }) => (w.mark ? <KindMark kind={w.mark} size={size} /> : <Zap size={size} className="fk fk-build" />)

const pageTitle = (page: NonNullable<Looking['page']>) => (page === 'which' ? WHICH : pageName(page))
/** What the window is called: by the page it is on, with the way back beside it, unless it has something to ask on every page. Where the kinds stand down the side, that is all the way back there needs to be. */
export function PickTitle({ at, go, asks, children }: { at: Looking; go: (to: Looking) => void; asks?: boolean; children: string }) {
  const wide = useScreen(WIDE)
  if (wide || at.q.trim() || !at.page) return <span className="two-lines">{children}</span>
  return (
    <span className="pk-title">
      <button type="button" className="icon-btn" onClick={() => go({ q: '' })} aria-label="Back to every kind">
        <ArrowLeft size={19} />
      </button>
      <span className="two-lines">{asks ? children : pageTitle(at.page)}</span>
    </span>
  )
}

/** A heading with a certificate's number in it, which is not parted at its dash where the heading runs on to a second line. */
export const Named = ({ children }: { children: string }) => <span className="two-lines">{children.split(/(\S*-\d\S*)/).map((x, i) => (i % 2 ? <span key={i} className="nowrap">{x}</span> : x))}</span>

export function Row({ icon, title, small, onClick, tip, on, tag }: { icon: ReactNode; title: string; small: string; onClick: () => void; tip?: string; /** The one that Enter starts, or the one it is already. */ on?: boolean; tag?: ReactNode }) {
  return (
    <button type="button" className={`cx-form ${on ? 'on' : ''}`} aria-current={on || undefined} onClick={onClick} title={tip}>
      {icon}
      <span>
        <b>{title}</b>
        <small className="two-lines">{small}</small>
      </span>
      {tag}
    </button>
  )
}

export function PickForm({ at, go, down, onPick, now, say, children }: {
  at: Looking
  go: (to: Looking) => void
  /** Where there is a next step that can be gone back from. */
  down?: Down
  onPick: (f: FormDef, t?: CertTemplate) => void
  /** The form it is on already, where it is to be another, and what becomes of what is on it. */
  now?: FormDef
  say?: string
  /** What else there is to begin from, under the kinds on the first page. */
  children?: ReactNode
}) {
  const wide = useScreen(WIDE)
  const index = useStore((s) => s.index)
  const templates = useStore((s) => s.settings.templates)
  const [keys] = useState(typing)
  const top = useRef<HTMLDivElement>(null)
  const used = useMemo(() => usedLately(index, FEW), [index])
  // until there are enough of them they are made up with what most of the work is
  const first = [...used, ...USUAL.filter((f) => !used.includes(f))].slice(0, FEW)
  const looking = !!at.q.trim()
  const hits = useMemo(() => findPicks(at.q, now ? [] : templates, used), [at.q, now, templates, used])
  // which of them Enter starts: the first, until the arrows have moved it, and the first again for other words
  const [mark, setMark] = useState({ q: '', n: 0 })
  const on = mark.q === at.q ? mark.n : 0

  const own = useDown()
  const was = down ?? own
  const page = looking ? 'found' : (at.page ?? 'first')
  useEffect(() => {
    const body = top.current?.closest('.modal-body')
    if (!body) return
    // each page of it starts at the top, but for the one that is gone back to from the next step
    body.scrollTo(0, was.of(page))
    const keep = () => was.keep(page, body.scrollTop)
    keep()
    body.addEventListener('scroll', keep, { passive: true })
    return () => body.removeEventListener('scroll', keep)
  }, [page, was])

  const small = (f: FormDef) => (now && pickId(f) === pickId(now) ? 'What it is now' : whatFor(f))
  const row = (f: FormDef) => <Row key={pickId(f)} icon={<KindMark kind={kindOfForm(f.id)} size={20} />} title={pickName(f)} small={small(f)} tip={f.title} on={!!now && pickId(f) === pickId(now)} onClick={() => onPick(f)} />
  const take = (h: Hit) => onPick(h.f, h.t)
  const onKey = (e: KeyboardEvent) => {
    if (!looking || !hits.length) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      setMark({ q: at.q, n: Math.max(0, Math.min(hits.length - 1, on + (e.key === 'ArrowDown' ? 1 : -1))) })
      requestAnimationFrame(() => top.current?.querySelector('.cx-form.on')?.scrollIntoView({ block: 'nearest' }))
    } else if (e.key === 'Enter' && e.target instanceof HTMLInputElement) take(hits[on] ?? hits[0])
    else return
    e.preventDefault()
  }

  const enter = keys && (
    <span className="pk-enter" aria-hidden>
      <CornerDownLeft size={14} />
    </span>
  )
  const found = () => hits.length ? (
    <div className="cx-forms pk-found">
      {hits.map((h, i) => {
        const tag = i === on ? enter : undefined
        if (!h.t) return <Row key={pickId(h.f)} icon={<KindMark kind={kindOfForm(h.f.id)} size={20} />} title={pickName(h.f)} small={small(h.f)} tip={h.f.title} on={i === on} tag={tag} onClick={() => take(h)} />
        return <Row key={h.t.id} icon={<LayoutTemplate size={20} />} title={h.t.name || 'No name'} small={`Your template · ${pickName(h.f)} · ${saysTemplate(h.f, h.t.data)}`} on={i === on} tag={tag} onClick={() => take(h)} />
      })}
    </div>
  ) : (
    <div className="col gap8">
      <p className="small muted">No form goes by that. Try a word for the work, such as socket or smoke alarm.</p>
      {!now && !wide && (
        <button type="button" className="btn cx-self" onClick={() => go({ q: '', page: 'which' })}>
          <CircleHelp size={16} /> {WHICH}
        </button>
      )}
    </div>
  )

  // each of these is worked out only where it is looked at, and none of them while somebody types
  const which = () => WORK.map((w) => {
    const list = NEEDS.flatMap((n) => {
      const f = pickOf(n.pick)
      return f && workOf(f) === w ? [{ n, f }] : []
    })
    return (
      <section key={w.id}>
        <div className="section-title">{w.name}</div>
        <div className="cx-forms">
          {list.map(({ n, f }) => (
            <Row key={n.pick} icon={<KindMark kind={kindOfForm(f.id)} size={20} />} title={n.say} small={[pickName(f), n.also].filter(Boolean).join('. ')} tip={f.title} onClick={() => onPick(f)} />
          ))}
        </div>
      </section>
    )
  })

  const inPage = (id: PageId) => {
    const list = picksIn(id)
    const note = list.length ? workOf(list[0])?.note : undefined
    return (
      <>
        {note && <p className="small muted">{note}</p>}
        <section>
          {now && !wide && <div className="section-title">{pageName(id)}</div>}
          <div className="cx-forms">{list.map(row)}</div>
        </section>
      </>
    )
  }

  const latelyIs = used.length < FEW ? 'The usual ones' : 'Used lately'
  const lately = () => wide ? (
    <div className="cx-forms">{first.map(row)}</div>
  ) : (
    <section>
      <div className="section-title">{latelyIs}</div>
      <div className="pk-tiles pk-few">
        {first.map((f) => (
          <button key={pickId(f)} type="button" className="pk-tile" title={f.title} onClick={() => onPick(f)}>
            <KindMark kind={kindOfForm(f.id)} size={19} />
            <span>
              <b>{pickName(f)}</b>
            </span>
          </button>
        ))}
      </div>
    </section>
  )

  const begin = () => (
    <>
      {!now && lately()}
      {!wide && (
        <section>
          <div className="section-title">By the kind of work</div>
          <div className="pk-tiles">
            {WORK.map((w) => {
              // where there is only one of them there is nothing to choose behind it
              const only = picksIn(w.id)
              return (
                <button key={w.id} type="button" className="pk-tile" onClick={() => (only.length === 1 && !now ? onPick(only[0]) : go({ q: '', page: w.id }))}>
                  <WorkMark w={w} />
                  <span>
                    <b>{w.name}</b>
                    <small>{w.say}</small>
                  </span>
                </button>
              )
            })}
            <button type="button" className="pk-tile" onClick={() => go({ q: '', page: 'which' })}>
              <CircleHelp size={20} />
              <span>
                <b>{WHICH}</b>
              </span>
            </button>
          </div>
        </section>
      )}
      {children}
    </>
  )

  const body = (
    <>
      {say && !looking && <p className="small muted">{say}</p>}
      {looking ? found() : at.page === 'which' ? which() : at.page ? inPage(at.page) : begin()}
    </>
  )
  const box = <FindBox value={at.q} onChange={(q) => go({ ...at, q })} placeholder={wide ? 'Find a form: its name, a standard, or what it is for' : 'Find a form'} label="Find a form" autoFocus={keys} go />
  if (!wide)
    return (
      <div className="cx-root pk col gap12" ref={top} onKeyDown={onKey}>
        {box}
        {body}
      </div>
    )

  /** What is open in the drawer it was asked for from is in one of the kinds. */
  const open = at.page && at.page !== 'which' ? workOf(picksIn(at.page)[0])?.id : at.page
  const side = (id: Looking['page'], icon: ReactNode, name: string) => (
    <button key={id ?? 'first'} type="button" className={!looking && open === id ? 'on' : ''} aria-current={!looking && open === id ? 'page' : undefined} onClick={() => go({ q: '', page: id })}>
      {icon}
      <span>{name}</span>
    </button>
  )
  return (
    <div className="cx-root pk pk-wide" ref={top} onKeyDown={onKey}>
      <nav className="pk-side" aria-label="Kinds of work">
        {!now && side(undefined, <History size={18} />, latelyIs)}
        {WORK.map((w) => side(w.id, <WorkMark w={w} size={18} />, w.name))}
        {side('which', <CircleHelp size={18} />, WHICH)}
      </nav>
      <div className="pk-main col gap12">
        {box}
        {body}
      </div>
    </div>
  )
}
