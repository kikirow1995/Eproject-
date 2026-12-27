// What goes round the boxes of a certificate in the editor: the heading of each part, which folds it away; the one bar to get
// about by where there is no room for a list beside it; what is seldom needed, all in one place; and the bar that goes
// through what the check found, one thing at a time.

import { ArrowLeftRight, Check, ChevronDown, CircleCheck, Copy, DatabaseZap, Download, FolderInput, LayoutTemplate, List, ListTree, Repeat2, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Certificate, Project, Settings } from '../model/types'
import { Do, DoPick } from '../ui/Arrange'
import '../ui/arrange.css'
import { fmtDate, Modal } from '../ui/kit'
import './certs.css'
import { checkCertificate, type CheckRow } from './check'
import { nameAndNo } from './names'
import { nextOf, whereNow, type At } from './parts'
import type { FormDef } from './schema'

const NOTHING: CheckRow[] = []

/** What the check has to say, worked out again once whoever is typing has stopped for a moment: on a big report it takes longer than a key does. */
export function useCheck(form: FormDef, cert: Certificate, p: Project, company: Settings['company'], on: boolean): CheckRow[] {
  const [list, setList] = useState(() => (on ? checkCertificate(form, cert, p, undefined, company) : NOTHING))
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const t = window.setTimeout(() => setList(on ? checkCertificate(form, cert, p, undefined, company) : NOTHING), 400)
    return () => window.clearTimeout(t)
  }, [form, cert, p, company, on])
  return list
}

/** The heading of a part. A tap folds the part away or opens it out, and while it is away it says what is in it. */
export function PartHead({ title, open, onOpen, finished, say, extra }: { title: string; open: boolean; onOpen: () => void; finished?: boolean; say?: ReactNode; extra?: ReactNode }) {
  return (
    <div className="cx-part">
      <h2>
        <button type="button" aria-expanded={open} onClick={onOpen}>
          {finished && <Check size={16} className="cx-done" aria-label="Filled in" />}
          <span className="cx-grow">
            {title}
            {!open && say && <small>{say}</small>}
          </span>
          {extra}
          <ChevronDown size={18} />
        </button>
      </h2>
    </div>
  )
}

/** A part of the form, for a list of them. */
export interface PartLine {
  id: string
  title: string
  /** How far it has got. Left out of a certificate that can only be read: there is nothing more to put in it. */
  state?: 'done' | 'begun' | 'none'
  /** How many things the check found in it, once it has been asked for. */
  left?: { n: number; bad: boolean }
}

export const PartDot = ({ state }: { state: PartLine['state'] }) => state && <span className="dot" style={{ background: state === 'done' ? 'var(--ok)' : state === 'begun' ? 'var(--warn)' : 'var(--line-2)' }} />
export const PartLeft = ({ left }: { left: NonNullable<PartLine['left']> }) => (
  <span className={`cx-count ${left.bad ? 'cx-bad' : ''}`} title={`${left.n} to look at`}>
    {left.n}
  </span>
)

/** The bar that stays at the top: which part this is, and a tap away, all of them. */
export function PartsBar({ parts, onGo }: { parts: readonly PartLine[]; onGo: (id: string) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState('')
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const main = ref.current?.closest('.cert-main')
    if (!main) return
    let due = 0
    const look = () => {
      due = 0
      const line = main.getBoundingClientRect().top + 90
      let now = ''
      for (const el of main.querySelectorAll('.cert-section[id]')) {
        if (el.getBoundingClientRect().top > line) break
        now = el.id.slice(4)
      }
      setAt(now)
    }
    const on = () => void (due ||= requestAnimationFrame(look))
    look()
    main.addEventListener('scroll', on, { passive: true })
    return () => {
      main.removeEventListener('scroll', on)
      cancelAnimationFrame(due)
    }
  }, [])
  const now = parts.find((x) => x.id === at)
  return (
    <>
      <button ref={ref} type="button" className="cx-jump" onClick={() => setOpen(true)} aria-label={`Go to another part${now ? `. This is ${now.title}` : ''}`} data-tour="cert-parts">
        <List size={17} />
        <span className="cx-grow ellipsis">{now?.title ?? 'Go to a part'}</span>
        {now?.left && <PartLeft left={now.left} />}
        <ChevronDown size={17} />
      </button>
      {open && (
        <Modal title="Go to" onClose={() => setOpen(false)}>
          <div className="cx-root cx-parts" style={{ '--half': Math.ceil(parts.length / 2) } as CSSProperties}>
            {parts.map((x) => (
              <button
                key={x.id}
                type="button"
                ref={x.id === at ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                className={x.id === at ? 'cx-on' : ''}
                aria-current={x.id === at || undefined}
                onClick={() => {
                  setOpen(false)
                  onGo(x.id)
                }}
              >
                <PartDot state={x.state} />
                <span className="cx-grow">{x.title}</span>
                {x.left && <PartLeft left={x.left} />}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  )
}

export type MoreGo = 'form' | 'move' | 'pull' | 'from' | 'across' | 'template' | 'keep'

/** Everything that can be done with the certificate itself, and is not wanted often. */
export function MoreSheet(props: {
  cert: Certificate
  /** Its number, where there is no room for that anywhere else. */
  number?: ReactNode
  /** Which of these there is any use for. */
  can: { pull: boolean; across: boolean; template: boolean }
  folds: boolean
  onFolds: (v: boolean) => void
  onGo: (s: MoreGo) => void
  onStatus: (v: Certificate['status']) => void
  onFile: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const { cert, can } = props
  const issued = cert.status === 'issued'
  return (
    <Modal title={nameAndNo(cert)} onClose={props.onClose}>
      <div className="cx-root col gap12">
        {props.number}
        <div className="do-list">
          {!issued && (
            <DoPick
              icon={<CircleCheck size={18} />}
              label="Mark it as"
              value={cert.status === 'complete' ? 'complete' : 'draft'}
              onChange={props.onStatus}
              options={[
                { value: 'draft', label: 'Draft' },
                { value: 'complete', label: 'Complete' },
              ]}
            />
          )}
          {can.pull && (
            <Do icon={<DatabaseZap size={18} />} small="What it has nothing for yet, and what is different" onClick={() => props.onGo('pull')}>
              Bring in from the job
            </Do>
          )}
          {can.across && (
            <Do icon={<ArrowLeftRight size={18} />} small="Its results go in with the test results" onClick={() => props.onGo('across')}>
              Put these readings on the job
            </Do>
          )}
          <Do icon={<Copy size={18} />} small="Another that starts with what is on this one" onClick={() => props.onGo('from')}>
            New one from this
          </Do>
          {can.template && (
            <Do icon={<LayoutTemplate size={18} />} small="Fills in what is empty" onClick={() => props.onGo('template')} tour="cert-use-template">
              Use a template
            </Do>
          )}
          <Do icon={<LayoutTemplate size={18} />} small="To start others from" onClick={() => props.onGo('keep')} tour="cert-save-template">
            Save as a template
          </Do>
          <Do icon={<Download size={18} />} small="To keep, or for somebody else to carry on with in EProject" onClick={props.onFile}>
            Save as a file
          </Do>
          {!issued && !cert.rev && (
            <Do icon={<Repeat2 size={18} />} small="Change it, and keep what is filled in" onClick={() => props.onGo('form')} tour="cert-form">
              Wrong form?
            </Do>
          )}
          {(!issued || cert.from) && !cert.rev && (
            <>
              <Do icon={<FolderInput size={18} />} small="Move it to the right one" onClick={() => props.onGo('move')}>
                Wrong job?
              </Do>
            </>
          )}
          <Do icon={<ListTree size={18} />} small="Next time one is opened" on={props.folds} onClick={() => props.onFolds(!props.folds)}>
            Fold the parts that are filled in
          </Do>
          <Do icon={<Trash2 size={18} />} bad onClick={props.onDelete}>
            Delete this certificate
          </Do>
        </div>
        <div className="tiny faint">Started {fmtDate(cert.created)}</div>
      </div>
    </Modal>
  )
}

/**
 * Going through what the check found, one thing at a time: what it says about this one, the next, and the whole list. It is
 * there once something in the list has been gone to, and goes when it is put away.
 */
export function CheckBar({ list, at, onGo, onList, onClose }: { list: readonly CheckRow[]; at: At; onGo: (to: At) => void; onList: () => void; onClose: () => void }) {
  const now = whereNow(list, at)
  const next = nextOf(list, at)
  return (
    <div className="cx-root cx-walk" role="status">
      <span className="cx-grow">
        {!list.length ? (
          <b>There is nothing left to look at.</b>
        ) : now < 0 ? (
          <>
            <b>Put right.</b> {list.length === 1 ? 'There is one more.' : `There are ${list.length} more.`}
          </>
        ) : (
          <>
            <b>
              {now + 1} of {list.length}
            </b>{' '}
            {list[now].text}
          </>
        )}
      </span>
      {next && (list.length > 1 || now < 0) && (
        <button type="button" className="btn sm primary" onClick={() => onGo(next)}>
          Next
        </button>
      )}
      <button type="button" className={`btn sm ${list.length ? '' : 'primary'}`} onClick={onList}>
        {list.length ? 'List' : 'Issue'}
      </button>
      <button type="button" className="icon-btn sm" aria-label="Put this away" onClick={onClose}>
        <X size={16} />
      </button>
    </div>
  )
}
