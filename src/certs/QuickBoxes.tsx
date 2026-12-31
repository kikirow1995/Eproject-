// The steps of the quick way that are boxes: who it is for and where, the parts of the form a few boxes at a time, how it
// came out, what the check has to say, and signing it.

import { Check, PenLine, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Area } from './Area'
import { lookOver, needOf, quickFixes } from './check'
import { CheckAll, CheckRest, CheckRows } from './CheckRows'
import { CompanyBlock } from './CompanyBlock'
import { CertPhotos, NewerForm } from './Ends'
import { issuer } from './life'
import { Box, BoxList, Known, More, several, told, useQuick } from './QuickBits'
import { CertPhoto, NoneTable } from './QuickLists'
import { byThen, circuitFirst, mayBeNa, together } from './quickOffers'
import { inWords, nameOn, shortTitle, takeOutUsual, TESTERS, type Asked, type Step } from './quickSteps'
import { inOneLine } from '../model/address'
import { blank, counted, dateText, hasSigned, mayBeUnsigned, rolesOn, str, type FieldDef } from './schema'
import { Signatures } from './Signing'
import { startsCount, startsSay, startsWith } from './startsWith'

const says = (f: FieldDef, v: unknown): string => (f.type === 'check' ? 'Yes' : /address/i.test(f.id) ? inOneLine(str(v)) : dateText(str(v)))

// ───────── Who and where ─────────

/** Boxes in words, each to be pressed and changed: what is known already, and what may well be left empty. */
function InWords({ list }: { list: readonly Asked[] }) {
  const { form, data, open } = useQuick()
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())
  if (!list.length) return null
  return (
    <div className="qk-card">
      {list.map((b) =>
        opened.has(b.f.id) || b.f.id === open ? (
          <BoxList key={b.f.id} fields={[b.f]} />
        ) : (
          <Known key={b.f.id} label={nameOn(form, b.f)} says={says(b.f, data[b.f.id]) || <span className="qk-togo">Add it</span>} strong={/name$/i.test(b.f.id)} onClick={() => setOpened(new Set(opened).add(b.f.id))} />
        ),
      )}
    </div>
  )
}
/** What is in the boxes of a step that asks nothing: it is there to be read. */
const saidIn = (step: Step): Asked[] => step.boxes.filter((b) => !b.f.auto && !b.empty)
/** Every box of a part, or only what is asked of it. Where nothing is asked, and nothing has been said, there is only the one way to see it. */
function EveryBox({ step, all, hidden, onAll }: { step: Step; all: boolean; hidden: number; onAll: (on: boolean) => void }) {
  if (all ? !step.boxes.some((b) => b.asked || !b.empty) : hidden <= 0) return null
  return (
    <button type="button" className="btn ghost" onClick={() => onAll(!all)}>
      {all ? 'Only what is asked' : `Every box of this part (${step.boxes.filter((b) => !b.f.auto).length})`}
    </button>
  )
}

export function WhoStep({ step }: { step: Step }) {
  const { form, cert, p, s, setCert, open } = useQuick()
  const co = issuer(cert, p, s)
  // asked once, where nobody has filled them in yet. They stay while they are being filled in
  const [bare] = useState(() => blank(co.name) || blank(co.address))
  const [shut, setShut] = useState(false)
  // what is known already is said in words, and what may well be left empty is a line at the end. Each stays where it is when it is opened
  const [lines] = useState(() => new Map(step.boxes.filter((b) => !b.f.auto && !b.f.quiet && (b.empty ? b.free : !b.asked)).map((b) => [b.f.id, b.empty])))
  const [known, free] = [step.boxes.filter((b) => lines.get(b.f.id) === false), step.boxes.filter((b) => lines.get(b.f.id))]
  const ask = step.boxes.filter((b) => (b.asked || b.f.id === open) && !lines.has(b.f.id))
  return (
    <>
      <NewerForm cert={cert} />
      {!!cert.rev && (
        <div className="qk-box" data-box="rev-reason">
          <div className="field">
            <label htmlFor="qk-reason">Why is it being changed?</label>
            <Area id="qk-reason" value={cert.reason ?? ''} rows={2} placeholder="e.g. Circuit 4 retested after the cooker switch was replaced" onChange={(v) => setCert((c) => void (c.reason = v), 'reason')} />
          </div>
        </div>
      )}
      <InWords list={known} />
      {ask.length > 0 && <BoxList fields={ask.map((b) => b.f)} />}
      <InWords list={free} />
      {(bare || open === 'company') && <CompanyBlock co={co} locked={false} viewer={false} open={!shut} onOpen={() => setShut(!shut)} />}
      <StartsWith key={form.id} />
    </>
  )
}

/** How many of its boxes were filled in before anybody typed a word, and from what: to read, and to change. */
function StartsWith() {
  const { form, cert, p, s, steps, go, open, setCert } = useQuick()
  const lots = useMemo(() => startsWith(form, cert, p, s), [form, cert, p, s])
  const n = startsCount(lots)
  if (!n) return null
  const to = (section: string, box?: string) => {
    if (section === 'company') return go('who', 'company')
    const at = steps.find((x) => (box ? x.boxes.some((b) => b.f.id === box) : x.parts.includes(section))) ?? steps.find((x) => x.parts.includes(section))
    if (at) go(at.id, box ?? '')
  }
  return (
    <More say={`Filled in already, from ${startsSay(lots)}`} n={n} start={open === 'starts'} mark="starts">
      {lots.map((x) => (
        <div key={x.from} className="qk-lot">
          <div className="row">
            <h3 className="grow">{x.title}</h3>
            {x.from === 'usual' && (
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  setCert((c) => takeOutUsual(form, c))
                  told('The usual answers have been taken out')
                }}
              >
                Take these out
              </button>
            )}
          </div>
          <div className="qk-card">
            {x.list.map((y) => (
              <Known key={y.key} label={y.label} says={y.says} onClick={() => to(y.section, y.box)} />
            ))}
          </div>
        </div>
      ))}
    </More>
  )
}

/** On the step it opens at, once: that a good deal is there already, and where to see it. */
export function StartsLine() {
  const { form, cert, p, s, go } = useQuick()
  const lots = useMemo(() => startsWith(form, cert, p, s), [form, cert, p, s])
  const n = startsCount(lots)
  if (n < 3) return null
  return (
    <button type="button" className="qk-line qk-fine small" onClick={() => go('who', 'starts')}>
      <Check size={15} />
      <span className="cx-grow">
        {several(n, 'thing')} filled in already, from {startsSay(lots)}
      </span>
      <b>See them</b>
    </button>
  )
}

// ───────── The parts of the form ─────────

export function BoxesStep({ step }: { step: Step }) {
  const { form, data, p, set, open } = useQuick()
  // where none of it is asked, and there is nothing in it to be read either, whoever comes here has come for the boxes
  const [all, setAll] = useState(() => !step.tables.length && step.boxes.every((b) => !b.asked && b.empty))
  const [each, setEach] = useState(false)
  const one = step.boxes.some((b) => b.f.id === 'instMft')
  /** One tester does everything, more often than not. */
  const apart = (b: Asked) => one && b.f.id !== 'instMft' && TESTERS.includes(b.f.id) && b.f.id !== open && !each && !all
  const here = step.boxes.filter((b) => all || b.asked || b.f.id === open)
  const shown = here.filter((b) => !apart(b))
  const groups = step.parts.flatMap((id) => {
    const sec = form.sections.find((x) => x.id === id)
    const boxes = shown.filter((b) => b.sec === id)
    const none = sec?.kind === 'table' && step.tables.includes(id)
    return sec && (boxes.length || none) ? [{ sec, boxes }] : []
  })
  const left = shown.filter((b) => b.asked && b.empty && mayBeNa(b.f, form))
  const hidden = step.boxes.filter((b) => !b.f.auto).length - (groups.length ? shown.length : saidIn(step).length)
  return (
    <>
      {groups.map(({ sec, boxes }) => {
        const fields = circuitFirst(boxes.map((b) => b.f), form, p)
        return (
          <section key={sec.id} className="qk-group">
            {shortTitle(sec) !== step.title && <h3>{shortTitle(sec)}</h3>}
            {sec.screenNote && !OF_THE_FORM.test(sec.screenNote) && <p className="small muted">{sec.screenNote}</p>}
            {sec.kind === 'table' ? (
              <NoneTable sec={sec} />
            ) : (
              <>
                <BoxList fields={fields} head={shortTitle(sec)} groups={together(fields, step.boxes.filter((b) => b.sec === sec.id).map((b) => b.f), data)} />
                {sec.id === 'danger' && <CertPhoto />}
                {sec.key && (
                  <More say="What these mean">
                    <p className="small muted">{sec.key}</p>
                  </More>
                )}
              </>
            )}
          </section>
        )
      })}
      {!groups.length && <InWords list={saidIn(step)} />}
      <div className="qk-foot-of">
        {left.length > 1 && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              set((d) => void left.forEach((b) => (d[b.f.id] = 'N/A')))
              told(`${several(left.length, 'box', 'boxes')} marked N/A`)
            }}
          >
            N/A for the {left.length === shown.filter((b) => b.asked).length ? '' : 'other '}
            {left.length} left
          </button>
        )}
        {here.length > shown.length && (
          <button type="button" className="btn ghost" onClick={() => setEach(true)}>
            A separate tester for some tests
          </button>
        )}
        <EveryBox step={step} all={all} hidden={hidden} onAll={setAll} />
      </div>
    </>
  )
}

/** What speaks of a button that is only on the whole form. */
const OF_THE_FORM = /“Bring in from the job”/

// ───────── How it came out ─────────

export function ResultStep({ step }: { step: Step }) {
  const { form, data, set, open, today } = useQuick()
  const [all, setAll] = useState(() => step.boxes.every((b) => !b.asked && b.empty))
  const recorded = form.assess?.(data)
  const shown = step.boxes.filter((b) => all || b.asked || b.f.id === open)
  const first = shown.filter((b) => b.f.id === 'overall')
  const judged = recorded && (recorded.level === 'ok' || recorded.level === 'bad')
  const agrees = data.overall === recorded?.label
  const hidden = step.boxes.filter((b) => !b.f.auto).length - (shown.length ? shown.filter((b) => !b.f.auto).length : saidIn(step).length)
  const left = shown.filter((b) => b.asked && b.empty && mayBeNa(b.f, form) && !needOf(form, b.f))
  /** What it adds up for itself. */
  const own = step.boxes.flatMap((b) => (b.f.auto && counted(b.f.id, data) ? [{ f: b.f, says: counted(b.f.id, data)! }] : []))
  const sums = own.filter((x) => /^\d+$/.test(x.says)).map((x) => [x.says, x.says === '1' ? inWords(x.f.label).replace(/^items\b/, 'item') : inWords(x.f.label)])
  return (
    <>
      {sums.length > 0 && (
        <p className="qk-sums">
          {sums.map(([n, what]) => (
            <span key={what}>
              <b>{n}</b> {what}
            </span>
          ))}
        </p>
      )}
      {/* and what it says in words, such as which of them failed */}
      {own.filter((x) => !/^(\d+|None)$/.test(x.says)).map((x) => (
        <Box key={x.f.id} f={x.f} />
      ))}
      {recorded && first.length > 0 && (
        <div className={`cx-banner ${recorded.level === 'bad' ? 'cx-bad' : recorded.level === 'ok' ? 'cx-ok' : recorded.level === 'warn' ? 'cx-warn' : ''}`}>
          <span className="cx-grow">
            {recorded.level !== 'none' && <b>From what is recorded: {recorded.label}. </b>}
            {recorded.text}
          </span>
          {judged && !agrees && (
            <button type="button" className="btn sm primary" onClick={() => set((d) => void (d.overall = recorded.label))}>
              Use it
            </button>
          )}
        </div>
      )}
      {!shown.length && <InWords list={saidIn(step)} />}
      <BoxList fields={shown.map((b) => b.f)} under={(f) => (f.id === 'nextInterval' && !shown.some((b) => b.f.id === 'nextVisit') && byThen(data, today) ? <span className="tiny faint">That is {byThen(data, today)}</span> : undefined)} />
      <div className="qk-foot-of">
        {left.length > 1 && (
          <button type="button" className="btn" onClick={() => (set((d) => void left.forEach((b) => (d[b.f.id] = 'N/A'))), told(`${several(left.length, 'box', 'boxes')} marked N/A`))}>
            N/A for the {left.length} left
          </button>
        )}
        <EveryBox step={step} all={all} hidden={hidden} onAll={setAll} />
      </div>
    </>
  )
}

// ───────── Does it look right? ─────────

export function LookStep() {
  const { form, cert, p, s, setCert, look } = useQuick()
  const signs = useMemo(() => form.sections.flatMap((x) => (x.kind === 'signatures' ? [x.id] : [])), [form])
  // the day beside a name is the day they sign, so it waits until they do
  const quick = useMemo(() => quickFixes(form, cert, p, undefined, signs).done, [form, cert, p, signs])
  // nobody types here, so what is pressed goes from the list at once. What has been looked at already, and what is only good to know, is folded away underneath
  const { open, know, fine } = useMemo(() => lookOver(form, cert, p, undefined, s.company), [form, cert, p, s.company])
  const list = open.filter((r) => !signs.includes(r.section))
  return (
    <>
      {list.length ? (
        <>
          <CheckAll list={[]} cert={cert} quick={quick} onQuick={() => (setCert((c) => void (c.data = quickFixes(form, c, p, undefined, signs).data)), told('Quick fixes done'))} />
          <CheckRows list={list} cert={cert} setCert={setCert} onGo={look} />
          {/* that all of them are fine is said once they have been read, and not before */}
          <CheckAll list={list} cert={cert} quick={[]} onQuick={() => {}} />
        </>
      ) : (
        <div className="cx-banner cx-ok">
          <Check size={18} />
          <b className="cx-grow">{fine.length ? 'Everything has been looked at.' : 'Nothing missing, and nothing out of place.'}</b>
        </div>
      )}
      <CheckRest know={know} fine={fine.filter((r) => !signs.includes(r.section))} cert={cert} setCert={setCert} onGo={look} />
    </>
  )
}

// ───────── Sign and issue ─────────

export function SignStep({ step }: { step: Step }) {
  const { form, cert, data, p, s, set, found, look, go, issue, open } = useQuick()
  const co = issuer(cert, p, s)
  const parts = form.sections.flatMap((x) => (x.kind === 'signatures' && step.parts.includes(x.id) ? [x] : []))
  const signs = new Set(step.parts)
  const stops = found.filter((r) => r.level === 'error' && !signs.has(r.section))
  const others = found.filter((r) => r.level === 'warn' && !signs.has(r.section)).length
  // it was asked to go out as it is: where to sign is said here, and the other way to do it
  const bare = parts.flatMap((x) => rolesOn(x, data)).some((r) => !mayBeUnsigned(r) && !hasSigned(r, data))
  // what the check says is a moment behind the signature
  const waits = open === 'unsigned' ? found.filter((r) => r.level === 'warn' && signs.has(r.section) && (bare || r.code !== 'unsigned')) : []
  return (
    <>
      {waits.length > 0 && (
        <div className="cx-banner cx-warn" data-f="unsigned">
          <PenLine size={18} />
          <span className="cx-grow">
            {bare ? (
              <>
                <b>It is not signed yet.</b> Sign it below, or on the printed copy.
              </>
            ) : (
              waits[0].text
            )}
          </span>
          <button type="button" className="btn" onClick={() => issue(true)}>
            {bare ? 'Issue it, to sign on paper' : 'Issue it as it is'}
          </button>
        </div>
      )}
      {stops.length > 0 && (
        <button type="button" className="cx-banner cx-bad qk-stop" onClick={() => (stops[0].can ? go('look') : look({ row: stops[0], i: 0 }))}>
          <TriangleAlert size={18} />
          <span className="cx-grow">
            <b>It cannot go out yet.</b> {stops[0].text}
            {stops.length > 1 ? ` And ${stops.length - 1} more.` : ''}
          </span>
          <b className="qk-togo">Go to it</b>
        </button>
      )}
      {!stops.length && others > 0 && (
        <button type="button" className="qk-line small" onClick={() => go('look')}>
          <TriangleAlert size={15} />
          <span className="cx-grow">{several(others, 'thing was', 'things were')} left as {others === 1 ? 'it is' : 'they are'}</span>
          <b>See {others === 1 ? 'it' : 'them'}</b>
        </button>
      )}
      {!stops.length && !others && (
        <div className="qk-line small qk-still">
          <Check size={15} />
          <span className="cx-grow">Nothing missing, and nothing out of place</span>
        </div>
      )}
      {parts.map((x) => (
        <Signatures key={x.id} sec={x} data={data} set={set} locked={false} company={co.name} />
      ))}
      <More say="Photos for the end of it">
        <CertPhotos cert={cert} closed={false} />
      </More>
    </>
  )
}
