// What the check found, line by line: each says what it is about and takes whoever taps it there, with whatever puts it right
// in one press beside it, and "It is fine" for whoever was there and knows. What has been looked at is folded underneath, with
// who, when and why. The same list stands in the check before issue and at the end of the quick way through.

import { AlertTriangle, Check, CheckCheck, CircleAlert, CircleCheck, Info, ListChecks, RotateCcw } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { settingsOn } from '../model/company'
import { writer } from '../model/notes'
import { useProject, useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { iAm } from '../platform/me'
import { Fold, Modal, Toggle } from '../ui/kit'
import { sayAll } from './both'
import type { SetCert } from './CertDialogs'
import type { CheckRow } from './check'
import './checkrows.css'
import { askNoMore, fineWords, itIsFine, keepAnswer, leaveNameOut, likeIt, lookAgain, pressFix, reasonsFor, sinceThen, unparted, useAsking, wantsWhy, whoWhen, type Asking } from './looked'
import type { At } from './parts'
import { useOnePress } from './pressed'
import { said } from './said'
import { formOf } from './forms'

const ICON = { error: <CircleAlert size={17} />, warn: <AlertTriangle size={17} />, info: <Info size={17} /> }
/** A number is one of the Wiring Regulations; anything else says for itself what it is. */
const From = ({ reg }: { reg?: string }) => (reg ? <span className="cx-reg"> {/^\d/.test(reg) ? `Reg. ${reg}` : reg}</span> : null)

function Line({ r, icon, last, onGo, children }: { r: CheckRow; icon?: ReactNode; last?: boolean; onGo: () => void; children?: ReactNode }) {
  return (
    <div className={`cx-check cx-${icon ? 'fine' : r.level} ${last ? 'cx-last' : ''}`}>
      <span className="cx-ico">{icon ?? ICON[r.level]}</span>
      <button type="button" className="cx-go" onClick={onGo}>
        {unparted(r.text)}
        <From reg={r.reg} />
        {r.was && <small>{icon ? `Checked by ${whoWhen(r.was)}${r.was.why ? `: ${r.was.why}` : ''}`.replace(/^Checked by (?=\d)/, 'Checked on ') : unparted(sinceThen(r))}</small>}
      </button>
      <span className="cx-do">{children}</span>
    </div>
  )
}

const FixIt = ({ r, cert, setCert }: { r: CheckRow; cert: Certificate; setCert: SetCert }) =>
  r.fix && (
    <button type="button" className="btn sm" onClick={() => pressFix(cert.id, r, setCert)}>
      {r.fix.label}
    </button>
  )

/** What the job has never been told: one press says so there, and fills the boxes here. */
export const SayIt = ({ say }: { say: NonNullable<CheckRow['say']> }) => (
  <button type="button" className="btn sm" onClick={() => (useStore.getState().mutate((d) => sayAll(d, say)), said('Put on the build, and on this certificate'))}>
    <Check size={14} /> This is what is there
  </button>
)

/** The lines, one under the other. What is pressed goes with its line: whoever works from the keyboard has it on the same button of the line that takes its place, and so goes down them all with one key. */
function Found({ children }: { children: ReactNode }) {
  useOnePress()
  const box = useRef<HTMLDivElement>(null)
  const from = useRef<{ line: Element; i: number; words: string | null }>(undefined)
  const lines = () => [...(box.current?.querySelectorAll('.cx-check') ?? [])]
  const pressed = (e: MouseEvent) => {
    const [line, button] = ['.cx-check', 'button'].map((x) => (e.target as Element).closest(x))
    from.current = line && button ? { line, i: lines().indexOf(line), words: button.textContent } : undefined
  }
  useLayoutEffect(() => {
    const was = from.current
    if (!was || was.line.isConnected) return
    from.current = undefined
    if (document.activeElement !== document.body) return
    const now = lines()
    const buttons = [...(now[Math.min(was.i, now.length - 1)]?.querySelectorAll('button') ?? [])]
    ;(buttons.find((b) => b.textContent === was.words) ?? buttons.at(-1) ?? box.current?.closest<HTMLElement>('[role="dialog"]'))?.focus({ preventScroll: true })
  })
  // a key that is held down is one press, however long it is held
  const held = (e: KeyboardEvent) => e.repeat && e.key === 'Enter' && e.preventDefault()
  return (
    <div className="cx-found" ref={box} onClickCapture={pressed} onKeyDown={held}>
      {children}
    </div>
  )
}

interface RowsProps {
  cert: Certificate
  setCert: SetCert
  onGo: (to: At) => void
}

/** What is still to be looked at. */
export function CheckRows({ list, cert, setCert, last, onGo }: RowsProps & { list: readonly CheckRow[]; /** The one gone to last. */ last?: number }) {
  return (
    <Found>
      {list.map((r, i) => (
        <Line key={r.key} r={r} last={i === last} onGo={() => onGo({ row: r, i })}>
          <FixIt r={r} cert={cert} setCert={setCert} />
          {r.say && <SayIt say={r.say} />}
          {r.can && (
            <button type="button" className="btn sm" onClick={() => itIsFine(cert.id, [r], { like: wantsWhy(r) ? likeIt(list, r) : [] })}>
              {fineWords(r)}
            </button>
          )}
        </Line>
      ))}
    </Found>
  )
}

/** What one press does for several of them: the quick fixes, and saying that the rest are fine. What is over its limit is answered for one by one, with a reason. */
export function CheckAll({ list, cert, quick, onQuick }: { list: readonly CheckRow[]; cert: Certificate; /** What the quick fixes would do. */ quick: readonly string[]; onQuick: () => void }) {
  const ones = list.filter((r) => r.can && !wantsWhy(r))
  const n = ones.length
  if (quick.length < 2 && n < 2) return null
  return (
    <div className="card tight col gap8 cx-atonce">
      <div className="row wrap" style={{ gap: 8 }}>
        {quick.length > 1 && (
          <button type="button" className="btn" onClick={onQuick}>
            <ListChecks size={16} /> Do all {quick.length} quick fixes
          </button>
        )}
        {n > 1 && (
          <button type="button" className="btn" onClick={() => itIsFine(cert.id, ones)}>
            <CheckCheck size={16} /> {n < list.length ? `The other ${n} are fine` : n === 2 ? 'Both are fine' : `All ${n} are fine`}
          </button>
        )}
      </div>
      {quick.length > 1 && <div className="small muted">{quick.join(' · ')}. What has to be measured or found out is left for you.</div>}
    </div>
  )
}

/** What nothing waits for: what is only good to know, and what has been looked at already. Both are folded away until they are asked for. */
export function CheckRest({ know, fine, cert, setCert, onGo }: RowsProps & { know: readonly CheckRow[]; fine: readonly CheckRow[] }) {
  if (!know.length && !fine.length) return null
  const again = (rows: readonly CheckRow[]) => {
    useStore.getState().mutate((d) => lookAgain(d, cert.id, rows))
    said(rows.length > 1 ? 'All of them are back in the list' : 'Back in the list')
  }
  return (
    <div className="cx-rests">
      {know.length > 0 && (
        <Fold title={`Good to know: ${know.length}`} say="Nothing has to be done about these">
          <Found>
            {know.map((r) => (
              <Line key={r.key} r={r} onGo={() => onGo({ row: r, i: -1 })}>
                <FixIt r={r} cert={cert} setCert={setCert} />
              </Line>
            ))}
          </Found>
        </Fold>
      )}
      {fine.length > 0 && (
        <Fold title={`Checked: ${fine.length}`} say="Looked at, and right as they are">
          <Found>
            {fine.map((r) => (
              <Line key={r.key} r={r} icon={<CircleCheck size={17} />} onGo={() => onGo({ row: r, i: -1 })}>
                <button type="button" className="btn sm" onClick={() => again([r])}>
                  Look again
                </button>
              </Line>
            ))}
            {fine.length > 2 && (
              <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start', marginTop: 6 }} onClick={() => again(fine)}>
                <RotateCcw size={14} /> Look again at all of them
              </button>
            )}
          </Found>
        </Fold>
      )}
    </div>
  )
}

// ───────── Who says so, and why ─────────

/** The one sheet that asks, over whatever it was asked from. Nothing is asked that is known, and a reason is one press. */
export function WhySheet() {
  const on = useAsking((s) => s.on)
  const cert = useStore((s) => s.project?.certificates.find((c) => c.id === on?.id))
  return on && cert ? <Why key={`${on.rows[0]?.key} ${on.who}`} {...on} cert={cert} /> : null
}

function Why({ id, rows, like, who, why, then, cert }: Asking & { cert: Certificate }) {
  useOnePress()
  const p = useProject()
  const own = useStore((s) => s.settings)
  const s = settingsOn(p, own)
  const [names, setNames] = useState(who)
  const [too, setToo] = useState(false)
  const [words, setWords] = useState('')
  const box = useId()
  const done = (reason?: string) => {
    askNoMore()
    keepAnswer(id, too ? [...rows, ...like] : rows, reason?.trim())
    then?.()
  }
  const on = () => (why ? setNames(false) : done())
  if (names)
    return (
      <Modal className="cx-asking" title="Who is this?" onClose={askNoMore}>
        <div className="cx-root col gap12">
          <p className="muted">Your name is kept beside what you say is fine. This is asked once, and remembered on this device.</p>
          <div className="cx-whys">
            {s.engineers.filter((e) => e.name.trim()).map((e) => (
              <button key={e.name} type="button" className="btn" onClick={() => (iAm(e), on())}>
                {e.name}
              </button>
            ))}
          </div>
          <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => (leaveNameOut(), on())}>
            Leave my name out
          </button>
        </div>
      </Modal>
    )
  const [r] = rows
  const by = writer(s)
  return (
    <Modal className="cx-asking" title={rows.length > 1 ? 'Why are they fine?' : 'Why is it fine?'} onClose={askNoMore} dirty={!!words.trim()}>
      <div className="cx-root col gap12">
        <p className="muted">{rows.length > 1 ? `${rows.length} things that were pointed out.` : unparted(r.text)}</p>
        {like.length > 0 && <Toggle label={like.length === 1 ? 'The same goes for the other one like it' : `The same goes for the other ${like.length} like it`} checked={too} onChange={setToo} />}
        <div className="cx-whys">
          {reasonsFor(rows, !!formOf(cert)?.sections.some((x) => x.kind === 'fields' && x.fields.some((f) => f.id === 'departures'))).map((t) => (
            <button key={t} type="button" className="btn" onClick={() => done(t)}>
              {t}
            </button>
          ))}
        </div>
        <form
          className="cx-own"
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
        <p className="tiny faint">{by ? `Kept with your name, ${by}, and today’s date.` : 'Kept with today’s date.'} It is for you and your firm to read: it is not printed, and customers do not see it.</p>
      </div>
    </Modal>
  )
}

/** On one that has been issued: what was looked at before it went out, and what was said to it. */
export function LookedAt({ cert }: { cert: Certificate }) {
  const n = cert.accepted?.length
  if (!n) return null
  return (
    <div className="cx-rests cx-before">
      <Fold title={`Looked at before it was issued: ${n}`} say="Not printed, and not on your customer’s copy">
        <ul className="cx-accepted">
          {cert.accepted!.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      </Fold>
    </div>
  )
}
