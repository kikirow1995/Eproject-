// The steps of the quick way that are lists of things to look at, tables with a line for each thing, and what was found.
// The rest is put down at one press, and what is different is found by a word and written up: never the other way round.

import { BookCopy, BookOpen, Camera, Check, CheckCheck, ChevronDown, DatabaseZap, ListPlus, PenLine, Plus, Search, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKey, type ReactNode } from 'react'
import { AddPhoto, PhotosOn } from '../features/Photos'
import { today } from '../model/ops'
import { photosOn } from '../model/photos'
import { useStore } from '../model/store'
import { fmtDate } from '../ui/kit'
import { mayBeAbsent } from './absent'
import { isFact, mayBeToday, toneOf } from './answers'
import { Area } from './Area'
import { Checklist } from './Checklist'
import { Observations } from './EditorParts'
import { earlierOn, photosWith, samePlace } from './life'
import { addItem, asksLeft, chosen, fineFor, inParts, isCrossed, itemsOf, leftIn, notGiven, outcomesOf, record, recordRest, restOf, type List } from './lists'
import { itemHere } from './itemhere'
import { bringIn, newObservations } from './merge'
import { isSheet } from './names'
import { certNo } from './numbering'
import { CODE_TEXT, circuitsOn, DangerNotice, isDanger, ObsLibrary } from './ObsFields'
import { saysNone } from './parts'
import { colKey, libraryText, OBS_KEY, OBS_LIBRARY, phraseKey, remember, saved, searchLibrary } from './phrases'
import { Presses } from './Presses'
import { Big, FINE, finish, isTyping, More, Places, PressRow, ReadBox, several, startIn, told, useFoot, useQuick, type Press } from './QuickBits'
import { againstPass } from './looks'
import { alikeOn, another, asBefore, asksOn, downs, fillDown, isBare, isFigure, isOfAll, isStart, isWhere, likeThat, lineCame, linesOf, lineWords, mayBeFine, more as moreOf, nextBy, nextOnes, nextWith, isApart, overRange, putAlike, putDown, putLines, titleOf, unitIn } from './quickLines'
import { besideItem, notThere, onALine, roomNames } from './quickOffers'
import { gapsOn, goodIn, plainTitle, type Step } from './quickSteps'
import { askKey, blank, chkKey, codedSchedule, extraItems, isCode, itemLabel, keepCode, notHere, observations, remKey, rows as rowsIn, rowsOf, str, tblKey, type CheckItem, type ColumnDef, type ObsRow, type Row, type SectionDef } from './schema'
import { KEPT_COLS, tidy } from './quick'
import { boxesOf, isNumber, isResult, newLine, offers, outcomeOf, tableOn, type Table } from './tables'

const labelOf = (it: CheckItem) => it.as ?? itemLabel(it.no)

/** Where things are: the rooms of the job, and the places written on this certificate already. */
function usePlaces(): string[] {
  const { form, p, data } = useQuick()
  return useMemo(() => {
    const own = [...observations(data).map((o) => o.where), ...Object.keys(data).flatMap((k) => (k.startsWith('tbl:') ? rowsIn(data, k.slice(4)).map((r) => r.location ?? r.where ?? '') : []))]
    return [...new Set([...own, ...roomNames(p, form, str(data.premises))].map((x) => x.trim()).filter((x) => x && x.length <= 32))].slice(0, 30)
  }, [form, p, data])
}

// ───────── A list of things to look at ─────────

type ListView = 'list' | 'find' | { no: string }

export function ListStep({ step }: { step: Step }) {
  const { form, data, open, nth } = useQuick()
  const sec = form.sections.find((x): x is List => x.kind === 'checklist' && step.parts.includes(x.id))!
  const hasObs = form.sections.some((x) => x.kind === 'observations')
  const named = /^(?:chk|rem|say|ask):[^:]+:(.+)$/.exec(open)?.[1]
  const [view, setView] = useState<ListView>('list')
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set())
  // sent here to one of them: it is opened under its heading, or by itself where something was wrong with it
  useEffect(() => {
    if (!named) return
    const v = str(data[chkKey(sec.id, named)])
    if (isCode(v) || isCrossed(v)) setView({ no: named })
    else {
      setView('list')
      setSeen((x) => new Set(x).add(partOf(sec, data, named)))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each time somebody is sent here
  }, [named, nth])
  const it = typeof view === 'object' ? itemsOf(sec, data).find((x) => x.no === view.no) : undefined
  if (sec.pick) return <PickList sec={sec} />
  if (view === 'find') return <Finder sec={sec} hasObs={hasObs} onBack={() => setView('list')} onPick={(no) => setView({ no })} />
  if (it) return <Wrong key={it.no} sec={sec} it={it} hasObs={hasObs} onBack={() => setView('list')} onFind={() => setView('find')} />
  return <WholeList step={step} sec={sec} hasObs={hasObs} seen={seen} setSeen={setSeen} onFind={() => setView('find')} onItem={(no) => setView({ no })} />
}

/** What applies is pressed, a whole line at a time. */
function PickList({ sec }: { sec: List }) {
  const { form, data, set } = useQuick()
  const [n, open] = [chosen(sec, data).length, notGiven(sec, data)]
  return (
    <>
      <p className="muted small">{n ? `${n} ticked.` : 'Tick what applies.'}</p>
      {open.length > 1 && (
        <button type="button" className="btn qk-self" onClick={() => (set((d) => open.forEach((it) => (d[chkKey(sec.id, it.no)] = sec.outcomes[0]))), told(`${open.length} ticked`))}>
          <CheckCheck size={17} /> {n ? `The other ${open.length} as well` : `All ${open.length} of them`}
        </button>
      )}
      <Checklist form={form} sec={sec} data={data} set={set} hasObs={false} locked={false} bare />
    </>
  )
}

/** Which heading of a list an item is under. */
function partOf(sec: List, data: Record<string, unknown>, no: string): string {
  const parts = inParts(allOf(sec, data))
  const at = parts.findIndex((x) => x.items.some((it) => it.no === no))
  return String(at)
}
/** The list as the form has it, with the ones that have been added after them. */
const allOf = (sec: List, data: Record<string, unknown>): CheckItem[] => [...sec.items, ...extraItems(data, sec.id)]

function WholeList({ step, sec, hasObs, seen, setSeen, onFind, onItem }: { step: Step; sec: List; hasObs: boolean; seen: ReadonlySet<string>; setSeen: (fn: (x: ReadonlySet<string>) => ReadonlySet<string>) => void; onFind: () => void; onItem: (no: string) => void }) {
  const { form, data, p, s, set } = useQuick()
  const items = itemsOf(sec, data)
  const left = leftIn(sec, data, items)
  const absent = [...mayBeAbsent(form, sec, data, p), ...notThere(form, sec, data)]
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set(absent.filter((x) => x.sure).map((x) => x.what)))
  const away = left.filter((it) => absent.some((x) => gone.has(x.what) && x.items.includes(it.no)))
  const fine = left.filter((it) => !away.includes(it))
  // how many of each it comes to, with what is not here among the N/A
  const counts = new Map(fine.length ? restOf(sec, fine) : [])
  if (away.length) counts.set('N/A', (counts.get('N/A') ?? 0) + away.length)
  const says = [...counts].map(([o, n]) => `${n} ${o}`).join(', ')
  const allFine = () =>
    set((d) => {
      recordRest(d, sec, away, 'N/A')
      recordRest(d, sec, fine)
    })
  // and what all of them have come to, once there is nothing left
  const down = new Map<string, number>()
  for (const v of left.length ? [] : items.map((it) => str(data[chkKey(sec.id, it.no)]))) if (v) down.set(v, (down.get(v) ?? 0) + 1)
  // what is to be written in stays on the screen once it is
  const asked = useRef(new Set<string>())
  const bare = asksLeft(sec, data)
  for (const x of bare) asked.current.add(x.no)
  const writes = items.filter((x) => x.asks && asked.current.has(x.no))
  const odd = items.filter((it) => {
    const v = str(data[chkKey(sec.id, it.no)])
    return v && v !== fineFor(sec, it) && !notHere(v) && v !== sec.outcomes[0]
  })
  const extra = extraItems(data, sec.id)
  /** Some lists are of what was done, and nothing on them can be wrong. */
  const wrong = sec.outcomes.some((x) => isCrossed(x) || isCode(x))
  const parts = inParts(sec.items)
  const flat = parts.length < 2
  // from one that was not right it comes back to how all of them stand
  const top = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => void top.current?.closest('.qk-room')?.scrollTo({ top: 0 }), [])
  return (
    <>
      <span ref={top} hidden />
      {absent.length > 0 && (
        <div className="qk-card">
          <p className="qk-cardhead">
            <b>Not here</b> <span className="small muted">These are marked N/A</span>
          </p>
          {absent.map((x) => {
            const on = gone.has(x.what)
            return (
              <button
                key={x.what}
                type="button"
                role="checkbox"
                aria-checked={on}
                className={`qk-tick ${on ? 'qk-on' : ''}`}
                onClick={() =>
                  setGone((g) => {
                    const n = new Set(g)
                    if (!n.delete(x.what)) n.add(x.what)
                    return n
                  })
                }
              >
                <span className="qk-box-tick">{on ? '✓' : ''}</span>
                <span className="cx-grow">
                  No {x.what}
                  {!x.sure && <span className="small muted"> · the build does not say</span>}
                </span>
                <span className="small muted">{several(x.items.length, 'item')}</span>
              </button>
            )
          })}
        </div>
      )}
      {left.length > 0 && <Big main icon={<CheckCheck size={20} />} title={wrong ? (left.length === items.length ? 'All fine' : 'The rest are fine') : left.length === items.length ? 'All done' : 'The rest were done'} say={says} onClick={allFine} />}
      {!left.length && (
        <div className="cx-banner cx-ok">
          <Check size={18} />
          <b className="cx-grow">{odd.length ? `All ${items.length} looked at, and ${odd.length === 1 ? 'one is not as it' : `${odd.length} are not as they`} should be` : `All ${items.length} looked at`}</b>
          <span className="small">{[...down].map(([o, n]) => `${n} ${o}`).join(', ')}</span>
        </div>
      )}
      {wrong && <Big icon={<TriangleAlert size={20} />} title={odd.length ? 'Something else was not right' : 'Something was not right'} say={sec.outcomes.includes('C1') ? 'Find it by a word or its heading, and give it its code' : 'Find it by a word, cross it and say what was wrong'} onClick={onFind} />}
      {odd.length > 0 && (
        <div className="qk-card">
          {odd.map((it) => {
            const v = str(data[chkKey(sec.id, it.no)])
            const o = observations(data).find((x) => x.item === it.no)
            const words = (hasObs && isCode(v) && o && o.text.trim() !== it.text.trim() && o.text) || str(data[remKey(sec.id, it.no)])
            return (
              <button key={it.no} type="button" className="qk-cir" onClick={() => onItem(it.no)}>
                <Mark v={v} />
                <span className="cx-grow">
                  <span className="qk-what">{words || it.text}</span>
                  <span className="small muted">
                    {labelOf(it)}
                    {words ? ` · ${it.text}` : isCode(v) || isCrossed(v) ? ' · say what was wrong' : ''}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}
      {writes.length > 0 && (
        <section className="qk-group">
          <h3>To be written in</h3>
          <div className="qk-card qk-reads">
            {writes.map((it) => (
              <ReadBox
                key={it.no}
                wide={!it.unit}
                number={!!it.unit}
                label={
                  <>
                    {it.asks}
                    <span className="small muted"> · {it.text}</span>
                  </>
                }
                unit={it.unit}
                mark={askKey(sec.id, it.no)}
                value={str(data[askKey(sec.id, it.no)])}
                onChange={(v) => set((d) => void (d[askKey(sec.id, it.no)] = v), `ask${it.no}`)}
                presses={besideItem(it.asks!, [s.company.name, str(data.clientName)]).map((x) => ({ says: x, v: x }))}
              />
            ))}
          </div>
        </section>
      )}
      <section className="qk-group">
        {flat ? (
          <More say="One at a time" n={`${items.length - left.length} of ${items.length}`} start={items.length <= 12 || seen.size > 0}>
            <Part sec={sec} hasObs={hasObs} items={sec.items} whole onItem={onItem} />
          </More>
        ) : (
          <div className="qk-parts">
            {parts.map((x, i) => {
              const own = x.items
              const n = leftIn(sec, data, own).length
              const on = seen.has(String(i))
              return (
                <div key={i} className={`qk-more ${on ? 'qk-open' : ''}`}>
                  <button
                    type="button"
                    className="qk-morebtn"
                    aria-expanded={on}
                    onClick={() =>
                      setSeen((g) => {
                        const s = new Set(g)
                        if (!s.delete(String(i))) s.add(String(i))
                        return s
                      })
                    }
                  >
                    <span className="cx-grow">
                      {x.head ? x.head.text : own[0].text}
                      {!x.head && own.length > 1 && <span className="small muted"> and {own.length - 1} more</span>}
                    </span>
                    <span className={`small ${n ? 'muted' : 'qk-say-ok'}`}>{n ? `${own.length - n} of ${own.length}` : `✓ ${own.length}`}</span>
                  </button>
                  {on && (
                    <div className="qk-inside">
                      <Part sec={sec} hasObs={hasObs} items={x.items} onItem={onItem} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {extra.length > 0 && <Part sec={sec} hasObs={hasObs} items={[]} added onItem={onItem} />}
        <button type="button" className="btn ghost qk-self" onClick={() => set((d) => addItem(d, sec))}>
          <Plus size={16} /> An item of your own
        </button>
      </section>
      <NoneTables step={step} />
    </>
  )
}
const Mark = ({ v }: { v: string }) => <span className={`qk-mark ${isCode(v) ? `cx-code cx-${v.toLowerCase()}` : isCrossed(v) ? 'qk-cross' : ''}`}>{v}</span>

/** Some of a list, one at a time, as on the whole form. `added`: the ones that were put there by hand, which stand at the end of all of them. */
function Part({ sec, hasObs, items, added, whole, onItem }: { sec: List; hasObs: boolean; items: CheckItem[]; added?: boolean; /** It is all of the list, and what is over it says how many are left and does the rest of them. */ whole?: boolean; onItem: (no: string) => void }) {
  const { form, data, set } = useQuick()
  const mine = useMemo(() => ({ ...sec, items, cols: undefined }) as List, [sec, items])
  const shown = useMemo(() => (added ? data : { ...data, [`extra:${sec.id}`]: undefined }), [added, data, sec.id])
  return (
    <div className={`qk-part ${whole ? 'qk-all' : ''}`}>
      <Checklist form={form} sec={mine} data={shown} set={set} hasObs={hasObs} locked={false} bare onSee={(i) => onItem(observations(data)[i]?.item)} />
    </div>
  )
}

/** Words of the trade for what the schedules call something else. */
const ALSO: Record<string, string> = { rod: 'electrode', fusebox: 'consumer unit', fuseboard: 'consumer unit', board: 'consumer unit|distribution', cu: 'consumer unit', db: 'distribution', bathroom: 'bath|shower', label: 'label|notice|warning|identif', sticker: 'label|notice|warning', cpc: 'cpc|protective conductor', earth: 'earth', bond: 'bond', switch: 'switch|isolat', ip: 'ip|enclosure', melted: 'thermal|heat', burnt: 'thermal|heat', hot: 'thermal|heat', loose: 'connection|termination|secure', broken: 'condition|damage', cracked: 'condition|damage', battery: 'batter', solar: 'photovoltaic|solar|generat', pv: 'photovoltaic|solar|generat' }
const wordsIn = (q: string): RegExp[] =>
  q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const one = w.length > 3 ? w.replace(/(?<=[^s])s$/, '') : w
      const plain = one.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(ALSO[one] ? `${plain}|${ALSO[one]}` : plain, 'i')
    })

/** What was not right, found by a word or under its heading. */
function Finder({ sec, hasObs, onBack, onPick }: { sec: List; hasObs: boolean; onBack: () => void; onPick: (no: string) => void }) {
  const { data, set } = useQuick()
  const [q, setQ] = useState('')
  const [head, setHead] = useState<number>()
  const box = useRef<HTMLDivElement>(null)
  useFoot({ back: onBack })
  useLayoutEffect(() => {
    startIn(box.current, false)
    box.current?.closest('.qk-room')?.scrollTo({ top: 0 })
  }, [])
  const parts = inParts(allOf(sec, data))
  const find = wordsIn(q)
  const all = parts.flatMap((x) => x.items.map((it) => ({ it, words: `${labelOf(it)} ${it.text} ${it.ref ?? ''} ${it.covers ?? ''} ${x.head?.text ?? ''}` })))
  const has = new Set(all.map((x) => x.it.no))
  const hits = find.length ? all.filter((x) => find.every((w) => w.test(x.words))) : []
  const coded = hasObs && sec.outcomes.includes('C1')
  const ready = coded && find.length ? [...new Set([...searchLibrary(q), ...OBS_LIBRARY.filter((o) => find.every((w) => w.test(o.text)))])].filter((o) => o.item && has.has(o.item)).slice(0, 8) : []
  // to what was found, and not on to the next step: a phone's keyboard goes from over it, and at a desk the first of them is come to
  const toFound = (e: ReactKey<HTMLInputElement>) => {
    if (e.key !== 'Enter' && e.key !== 'ArrowDown') return
    e.preventDefault()
    if (window.matchMedia(FINE).matches) box.current?.parentElement?.querySelector<HTMLElement>('.qk-cir, .qk-morebtn')?.focus()
    else e.currentTarget.blur()
  }
  const line = (it: CheckItem) => (
    <button key={it.no} type="button" className="qk-cir" onClick={() => onPick(it.no)}>
      {!!labelOf(it) && <b className="qk-no">{labelOf(it)}</b>}
      <span className="cx-grow qk-item">{it.text}</span>
      {!!str(data[chkKey(sec.id, it.no)]) && <Mark v={str(data[chkKey(sec.id, it.no)])} />}
    </button>
  )
  return (
    <>
      <div ref={box} className="qk-find">
        <Search size={17} />
        <input className="input" type="search" enterKeyHint="search" placeholder={coded ? 'What was wrong: bonding, RCD, damaged…' : 'A word of it'} aria-label="Find what was not right" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={toFound} />
      </div>
      {ready.length > 0 && (
        <div className="qk-card">
          {ready.map((o) => (
            <button
              key={o.text}
              type="button"
              className="qk-cir"
              onClick={() => {
                set((d) => writeUp(d, sec, all.find((x) => x.it.no === o.item)!.it, o.code, libraryText(o)))
                onPick(o.item!)
              }}
            >
              <Mark v={o.code} />
              <span className="cx-grow qk-item">{o.text}</span>
            </button>
          ))}
        </div>
      )}
      {find.length > 0 && hits.length > 0 && <div className="qk-card">{hits.slice(0, 30).map((x) => line(x.it))}</div>}
      {find.length > 0 && !hits.length && !ready.length && <p className="muted">Nothing on this list has that in it. Try another word, or look under its heading.</p>}
      {(!find.length || (!hits.length && !ready.length)) &&
        (parts.length < 2 ? (
          <div className="qk-card">{parts.flatMap((x) => x.items).map(line)}</div>
        ) : (
          <div className="qk-parts">
            {parts.map((x, i) =>
              x.head ? (
                <div key={i} className={`qk-more ${head === i ? 'qk-open' : ''}`}>
                  <button type="button" className="qk-morebtn" aria-expanded={head === i} onClick={() => setHead(head === i ? undefined : i)}>
                    <span className="cx-grow">{x.head.text}</span>
                    <span className="small muted">{x.items.length}</span>
                  </button>
                  {head === i && <div className="qk-under">{x.items.map(line)}</div>}
                </div>
              ) : (
                <div key={i} className="qk-card">
                  {x.items.map(line)}
                </div>
              ),
            )}
          </div>
        ))}
    </>
  )
}

/** An item with its code, and its observation in these words. */
function writeUp(d: Record<string, unknown>, sec: List, it: CheckItem, code: string, text: string): void {
  record(d, sec, it, code, true)
  const i = obsOf(d, it.no)
  if (i >= 0) d.obs = observations(d).map((o, n) => (n === i ? { ...o, text } : o))
}
/** The observation an item has, the last of them where there are several. */
const obsOf = (d: Record<string, unknown>, no: string): number => observations(d).findLastIndex((o) => o.item === no)

/** One that was not right: how bad it is, what was found, where, and a photo. */
function Wrong({ sec, it, hasObs, onBack, onFind }: { sec: List; it: CheckItem; hasObs: boolean; onBack: () => void; onFind: () => void }) {
  const { form, data, p, set } = useQuick()
  const places = usePlaces()
  const v = str(data[chkKey(sec.id, it.no)])
  const coded = hasObs && sec.outcomes.includes('C1')
  const i = coded && isCode(v) ? obsOf(data, it.no) : -1
  const o = i >= 0 ? observations(data)[i] : undefined
  const common = coded ? OBS_LIBRARY.filter((x) => x.item === it.no) : []
  const circuits = useMemo(() => (coded ? circuitsOn(p, data) : []), [coded, p, data])
  const own = form.sections.find((x) => x.kind === 'observations')
  useFoot({ says: 'Next: the rest of the list', next: onBack, back: onBack })
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    box.current?.closest('.qk-room')?.scrollTo({ top: 0 })
  }, [])
  const put = (to: Partial<ObsRow>, key?: string) =>
    set((d) => {
      d.obs = observations(d).map((x, n) => (n === i ? { ...x, ...to } : x))
      if (to.code !== undefined) keepCode(d, it.no)
    }, key && `obs${key}${i}`)
  // at a desk the answers are come to as it opens, and the words as soon as there is one: a cross and then "No charge" would give the letter N to the answers, and N/A in place of the cross
  const was = useRef<string>(undefined)
  useLayoutEffect(() => {
    if (was.current !== v) startIn(box.current, false, was.current !== undefined)
    was.current = v
  }, [v])
  const outcomes = outcomesOf(sec, it)
  const pick = (to: string) => set((d) => record(d, sec, it, v === to ? '' : to, hasObs))
  const text = o && o.text.trim() !== it.text.trim() ? o.text : ''
  return (
    <div ref={box} className="qk-boxes">
      <div className="qk-itemhead">
        {!!labelOf(it) && <b className="qk-no">{labelOf(it)}</b>}
        <span className="cx-grow">
          <b>{it.text}</b>
          {it.covers && <span className="small muted">{it.covers}</span>}
        </span>
      </div>
      {common.length > 0 && (
        <div className="qk-card">
          {common.map((x) => (
            <button key={x.text} type="button" className={`qk-cir ${o?.text === libraryText(x) ? 'qk-on' : ''}`} onClick={() => set((d) => writeUp(d, sec, it, x.code, libraryText(x)))}>
              <Mark v={x.code} />
              <span className="cx-grow qk-item">{x.text}</span>
            </button>
          ))}
        </div>
      )}
      <div className="qk-codes">
        <Presses className="cx-answers" options={outcomes} on={v} label={it.text} tone={toneOf} onPick={pick} />
        {isCode(v) && <span className="small muted">{CODE_TEXT[v]}</span>}
      </div>
      {o && (
        <>
          <div className="field qk-box">
            <label htmlFor="qk-found">What was found</label>
            <Area id="qk-found" rows={2} value={text} phrase={OBS_KEY} placeholder="As it is to read on the report" onChange={(to) => put({ text: to.trim() ? to : it.text }, 'text')} />
          </div>
          <div className="field qk-box">
            <label htmlFor="qk-where">Where</label>
            <input id="qk-where" className="input" value={o.where} onChange={(e) => put({ where: e.target.value }, 'where')} />
            <Places on={o.where} list={places} onPick={(to) => put({ where: to })} />
          </div>
          {circuits.length > 0 && (
            <div className="field qk-box">
              <label htmlFor="qk-circuit">Circuit</label>
              <select id="qk-circuit" className="input" value={o.circuit ?? ''} onChange={(e) => put({ circuit: e.target.value })}>
                <option value="">None, or not on a circuit</option>
                {o.circuit && !circuits.some((c) => c.value === o.circuit) && <option value={o.circuit}>{o.circuit}</option>}
                {circuits.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          {o.oid && p.observations.some((x) => x.id === o.oid) ? <PhotosOn on={{ t: 'obs', id: o.oid }} title={false} /> : <CertPhoto />}
          {o.oid && isDanger(o) && p.observations.some((x) => x.id === o.oid) && <DangerNotice of={o.oid} />}
        </>
      )}
      {!coded && !!v && v !== fineFor(sec, it) && (
        <>
          <div className="field qk-box">
            <label htmlFor="qk-remark">{isCrossed(v) ? 'What was wrong' : 'Why'}</label>
            <Area id="qk-remark" rows={2} value={str(data[remKey(sec.id, it.no)])} phrase={phraseKey(form.id, 'remarks')} onChange={(to) => set((d) => void (d[remKey(sec.id, it.no)] = to), `rem${it.no}`)} />
          </div>
          <CertPhoto />
          {own?.kind === 'observations' && isCrossed(v) && <AlsoFound text={str(data[remKey(sec.id, it.no)]) || it.text} />}
        </>
      )}
      <button type="button" className="btn qk-self" onClick={onFind}>
        <Search size={16} /> Something else was not right
      </button>
    </div>
  )
}
/** What was crossed is often wanted among the observations as well, in the same words. */
function AlsoFound({ text }: { text: string }) {
  const { data, set, steps, go } = useQuick()
  const at = observations(data).findIndex((o) => o.text.trim() === text.trim())
  const to = steps.find((x) => x.kind === 'found')
  if (!to) return null
  return (
    <button
      type="button"
      className="btn qk-self"
      onClick={() => {
        const n = at >= 0 ? at : observations(data).length
        if (at < 0) set((d) => bringIn(d, [{ code: 'C3', text, where: '', item: '' }]))
        go(to.id, `obs:${n}`)
      }}
    >
      <PenLine size={16} /> {at >= 0 ? 'See its observation' : 'Make it an observation too'}
    </button>
  )
}
/** A photo that goes with the certificate. */
export function CertPhoto() {
  const { cert, p } = useQuick()
  const n = photosWith(p, cert).length
  return (
    <div className="qk-presses">
      <AddPhoto on={{ t: 'cert', id: cert.id }} label="Photo" />
      {n > 0 && (
        <span className="small muted qk-mid">
          <Camera size={14} /> {several(n, 'photo')} for the end of it
        </span>
      )}
    </div>
  )
}

// ───────── A table, with a line for each thing ─────────

const spotOf = (open: string, id: string): number | undefined => {
  const m = /^t-(.+?):r(\d+)(?::|$)/.exec(open)
  return m && m[1] === id ? Number(m[2]) : undefined
}
/** What somebody writes in a column that is worth offering again on the next job. */
const keepWords = (c: ColumnDef, v: string) => {
  if (KEPT_COLS.has(c.id) && v.trim()) useStore.getState().setSettings((s) => void remember(s, colKey(c.id), v.trim(), 1))
}

/** What the first of them may be numbered. The others go on from there. */
const FIRST = ['1', '001', 'A001']
/** What there is to press for a box is over in one row or two. More than that is only shown while it is being chosen from. */
const FEW = 6
/** What is as long as this is read in one line once it has been pressed, and not under the box a second time. */
const LONG = 60

/** What the heading of a line says, which is then not said again under it: `on` once it is to be changed. */
interface Titled {
  of: string
  on: boolean
  set: (on: boolean) => void
}
/** One box of a line. */
function Cell({ t, c, r, i, mark, titled }: { t: Table; c: ColumnDef; r: Row; i: number; mark: string; titled?: Titled }) {
  const { data, s, p, set, open } = useQuick()
  const places = usePlaces()
  const rows = rowsOf(t, data)
  const v = r[c.id] ?? ''
  const at = `${mark}:r${i}:${c.id}`
  const figure = isFigure(c)
  // words that are there already are read as they stand, and are a press away from being changed
  const [shut, setShut] = useState(() => !!v.trim() && open !== at)
  const [was] = useState(v.trim())
  // in the order they came up in: a place that is pressed stays under the finger, and is not moved to the front of the row
  const [first] = useState(places)
  // and what was kept until now, as what is written here is kept while something else is being pressed
  const [kept] = useState(() => saved(s, colKey(c.id)))
  // one like the last is somewhere else more often than not, and that is one press. Where it has been said of this one it is read as it stands
  const [asLast] = useState(() => !!was && was === (rows[i - 1]?.[c.id] ?? '').trim())
  const [name, unit] = unitIn(c.label)
  const put = (to: string, key?: string) => set((d) => putLines(d, t, (list) => list.map((x, k) => (k === i ? { ...x, [c.id]: to } : x))), key)
  // a limit is only offered where the certificate says what it stands for
  if (c.type === 'tick') return <PressRow label={name} mark={at} options={['✓', '✗', 'N/A', ...(v === 'LIM' || /\bLIM\b/.test(t.key ?? '') ? ['LIM'] : [])]} value={v} onChange={(to) => put(to)} />
  const list = (c.type === 'select' ? c.options! : (c.options ?? [])).filter(Boolean)
  // what a thing is, out of many, is read in one line once it has been said: what was done to it stays to be pressed
  const many = c.type === 'select' && list.length > 4 && !isResult(c)
  if (many && shut && v.trim()) return <SaidLine label={name} says={v} mark={at} onClick={() => setShut(false)} />
  const pick = (to: string) => {
    put(to)
    if (many && to && !window.matchMedia(FINE).matches) setShut(true)
  }
  if (c.type === 'select' && list.length <= 10) return <PressRow label={name} mark={at} fact={isFact({ label: c.label, fact: c.fact }) || !isResult(c)} options={v && !list.includes(v) ? [...list, v] : list} value={v} onChange={pick} />
  // the first of a long list are the likeliest, and are pressed, as is whatever another line has
  const likely = c.type === 'select' ? [...new Set([...list.slice(0, FEW), ...rows.flatMap((x) => (list.includes(x[c.id] ?? '') ? [x[c.id] ?? ''] : []))])] : []
  if (c.type === 'select')
    return (
      <div className="qk-read qk-wide" data-box={at}>
        <label htmlFor={at}>{name}</label>
        <select id={at} className="input" value={v} onChange={(e) => put(e.target.value)}>
          <option value="">—</option>
          {v && !list.includes(v) && <option value={v}>{v}</option>}
          {list.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        <span className="qk-side-of">
          {likely.map((o) => (
            <button key={o} type="button" className={`cx-chip ${v === o ? 'cx-on' : ''}`} aria-pressed={v === o} onClick={() => pick(v === o ? '' : o)}>
              {o}
            </button>
          ))}
        </span>
      </div>
    )
  if (c.type === 'date') return <ReadBox label={name} date number={false} mark={at} value={v} onChange={(to) => put(to, at)} presses={[...(mayBeToday(c) ? [{ says: 'Today', v: today() }] : []), { says: 'N/A', v: 'N/A' }]} />
  const place = isWhere(c)
  if (shut && place && asLast && v.trim())
    return (
      <div className="qk-read qk-at" data-box={at}>
        <span className="qk-lab">{name}</span>
        <Places on={v} list={[...new Set([was, ...first, ...places])].filter(Boolean)} onPick={(to) => put(to)} onWrite={() => setShut(false)} />
      </div>
    )
  if (shut && !figure && v.trim() && !titled?.on) return titled?.of === c.id ? null : <SaidLine label={name} says={v} mark={at} onClick={() => setShut(false)} />
  // what is on this certificate already comes first, and then what is common
  const over = overRange(c, rows.filter((x) => x !== r))
  const usual = place || isNumber(c) ? [] : [...offers(c, isApart(t) ? [] : rows, kept, r), ...onALine(t.id, c.id, r, data, p)]
  const offered = isNumber(c) ? (rows.some((x) => x !== r && !blank(x[c.id])) ? [] : FIRST) : [...new Set([...over, ...usual.filter((x) => !over.length || !x.startsWith('>'))])]
  const against = figure ? againstPass(t, r).find((x) => x.col === c.id)?.why : undefined
  const typed = v.trim().toLowerCase()
  const near = offered.length > FEW && typed && !offered.includes(v) ? offered.filter((x) => x.toLowerCase().includes(typed)) : offered
  const presses: Press[] = near.map((x) => ({ says: x, v: x }))
  return (
    <ReadBox
      label={name}
      unit={unit}
      number={figure}
      wide={!figure}
      long={AT_LENGTH.has(c.id)}
      mark={at}
      value={v}
      onChange={(to) => put(to, at)}
      onPress={(to) => {
        set((d) => putLines(d, t, (all) => all.map((x, k) => (k === i ? likeThat(t, all, x, c, to) : x))))
        if (to && (offered.length > FEW || to.length > LONG)) setShut(true)
        if (to) titled?.set(false)
      }}
      leave={(to) => {
        const clean = tidy(c, to)
        if (clean !== to) put(clean, at)
        keepWords(c, clean)
      }}
      presses={presses}
      tone={against ? 'bad' : undefined}
      say={
        against ? (
          against[0].toUpperCase() + against.slice(1)
        ) : place ? (
          <Places
            on={v}
            list={places}
            onPick={(to) => {
              put(to)
              if (to) setShut(true)
            }}
          />
        ) : undefined
      }
    />
  )
}
/** The columns that are for a sentence or two, and not for a name. */
const AT_LENGTH = new Set(['detail', 'what', 'notes', 'fault', 'how', 'comments', 'safeguard', 'rectify'])
/** Something on a line that has been said, in one row with its name. */
function SaidLine({ label, says, mark, onClick, good }: { label: ReactNode; says: ReactNode; mark?: string; onClick: () => void; good?: boolean }) {
  return (
    <button type="button" className={`qk-read qk-said ${good ? 'qk-good' : ''}`} data-box={mark} onClick={onClick}>
      <span className="qk-lab">{label}</span>
      <span className="qk-says">{says}</span>
      <PenLine size={14} />
    </button>
  )
}

/** The boxes of one line: what is asked of it, everything that was fine at one press, and the rest of its boxes for whoever has them to fill in. */
function LineBoxes({ t, r, i, rest: showRest, setRest, number, titled }: { t: Table; r: Row; i: number; rest: boolean; setRest: (on: boolean) => void; /** Its number is to be changed. */ number?: boolean; titled?: Titled }) {
  const { data, set, open } = useQuick()
  const mark = `t-${t.id}`
  const { ask, rest } = asksOn(t, linesOf(t, data).map((x) => x.r), r)
  const before = asBefore(t, rowsOf(t, data), i)
  const goes = (c: ColumnDef) => goodIn(c) ?? before[c.id]
  // with something against it, what it came to is for whoever tested it to say, and does not go in with the rest
  const [fine, came] = [mayBeFine(t, r), outcomeOf(t.columns)]
  const good = ask.filter((c) => !!goes(c) && (fine || c !== came))
  const [left, wrong] = [good.filter((c) => blank(r[c.id])), good.filter((c) => !blank(r[c.id]) && r[c.id] !== goes(c))]
  // each by itself, where not all of them were right
  const [each, setEach] = useState(false)
  const apart = each || wrong.length > 0 || good.length < 2 || good.some((c) => open === `${mark}:r${i}:${c.id}`)
  const words = [...new Set((left.length ? left : good).map((c) => goes(c)))].join(' and ')
  // "All ✓ and Pass", and "Basic service and Pass": the work that was done is not all of anything
  const howMany = left.some((c) => !goodIn(c)) ? '' : left.length === good.length ? 'All ' : 'The rest '
  const draw = (c: ColumnDef) => <Cell key={c.id} t={t} c={c} r={r} i={i} mark={mark} titled={titled?.of === c.id ? titled : undefined} />
  const box = useRef<HTMLDivElement>(null)
  const putAll = () => {
    set((d) => putLines(d, t, (list) => list.map((x, k) => (k === i ? putDown(t, x, good.map((c) => c.id), before) : x))))
    // all that is left is to be typed: it is ready to be, for whoever has been typing it on the ones before
    const next = ask.find((c) => isFigure(c) && blank(r[c.id]))
    if (next && rowsOf(t, data).some((x) => x !== r && !x.rid && !blank(x[next.id]))) box.current?.querySelector<HTMLElement>(`[data-box="${CSS.escape(`${mark}:r${i}:${next.id}`)}"] input`)?.focus()
  }
  const at = good.length ? ask.indexOf(good[0]) : ask.length
  // its number is in the head of it, to be pressed there
  const no = boxesOf(t).find((c) => isNumber(c))
  const others = rest.filter((c) => c !== no)
  return (
    <div ref={box} className="qk-reads">
      {number && no && !ask.includes(no) && <ReadBox label={no.label} number={false} wide mark={`${mark}:r${i}:${no.id}`} value={r[no.id] ?? ''} onChange={(to) => set((d) => putLines(d, t, (list) => list.map((x, k) => (k === i ? { ...x, [no.id]: to } : x))), `${mark}:r${i}:${no.id}`)} />}
      {ask.slice(0, at).map(draw)}
      {!apart && !left.length && <SaidLine good label={<Check size={17} />} says={good.map((c) => `${c.short ?? c.label} ${goes(c)}`).join(' · ')} onClick={() => setEach(true)} />}
      {left.length > (apart ? 1 : 0) && good.length > 1 && (
        <div className="qk-presses">
          <button type="button" className={`btn ${apart ? '' : 'primary'}`} onPointerDown={(e) => e.preventDefault()} onClick={putAll}>
            <CheckCheck size={17} /> {howMany}
            {words}
          </button>
          {!apart && (
            <button type="button" className="btn" onClick={() => setEach(true)}>
              Not all of them
            </button>
          )}
        </div>
      )}
      {apart && good.map(draw)}
      {ask
        .slice(at)
        .filter((c) => !good.includes(c))
        .map(draw)}
      {others.length > 0 && (
        <div className={`qk-more qk-inline ${showRest ? 'qk-open' : ''}`}>
          <button type="button" className="qk-morebtn" aria-expanded={showRest} onClick={() => setRest(!showRest)}>
            <span className="cx-grow">{showRest ? 'Everything else about it' : restSays(others, r)}</span>
            <ChevronDown size={16} />
          </button>
          {showRest && <div className="qk-reads">{others.map(draw)}</div>}
        </div>
      )}
    </div>
  )
}
/** What the boxes that are not asked for are, so that nobody has to open them to know. */
const restSays = (rest: readonly ColumnDef[], r: Row): string => {
  const names = rest.map((c) => unitIn(c.label)[0]).map((x, i) => (i && !/^(?:[A-Z]{2}|(?:Voc|Isc)\b)/.test(x) ? x[0].toLowerCase() + x.slice(1) : x))
  const filled = rest.filter((c) => !blank(r[c.id])).length
  return `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}${filled ? ` · ${filled} filled in` : ''}`
}

/** How many more like the last. */
const TIMES = [2, 3, 5, 10]

const begunKey = (t: Table) => `line:${t.id}`
const OBS_BEGUN = 'obs:begun'
/** What was begun, and left with nothing on it, goes as if it had never been: whoever presses Undo then has what they did before it back, and not a line with nothing on it. */
function unbegin(cert: string, begun: string, drop: () => void): void {
  const st = useStore.getState()
  const key = `cert${cert}${begun}`
  if (st.coalesceKey === key) st.takeBack(key)
  else drop()
}
/** Done once this goes from the screen, whichever way it goes: by the list of the steps, or by the way out. */
function useLeaving(fn: () => void): void {
  const now = useRef(fn)
  now.current = fn
  useEffect(() => () => now.current(), [])
}

export function TableStep({ step }: { step: Step }) {
  const { form, cert, data, p, s, set, open, nth } = useQuick()
  const places = usePlaces()
  const t = tableOn(form.sections.find((x): x is Table => x.kind === 'table' && x.id === step.id.slice(2)) ?? form.sections.find((x): x is Table => x.kind === 'table' && step.parts.includes(x.id))!, data)
  const rows = rowsOf(t, data)
  const lines = linesOf(t, data)
  const [at, setAt] = useState<number | undefined>(() => spotOf(open, t.id))
  /** What a line that has just been put there began with, for as long as more of them are being added. */
  const [fresh, setFresh] = useState<{ start: Row; same: boolean }>()
  const [rest, setRest] = useState(false)
  const [number, setNumber] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const typing = useRef(false)
  useEffect(() => {
    const to = spotOf(open, t.id)
    if (to !== undefined) setAt(to)
  }, [open, nth, t.id])
  const r = at === undefined ? undefined : rows[at]
  const bare = !!fresh && !fresh.same && isBare(t, r, fresh.start)
  const alike = !isApart(t)
  const by = alike ? nextBy(t) : undefined
  // one that nothing was put on is not a line
  const unbare = () => {
    if (bare && at !== undefined) unbegin(cert.id, begunKey(t), () => set((d) => putLines(d, t, (list) => (!isBare(t, list[at], fresh.start) ? list : t.starts?.[at] ? list.map((x, k) => (k === at ? t.starts![at] : x)) : list.filter((_, k) => k !== at)))))
  }
  useLeaving(unbare)
  const to = (n: number | undefined, how?: { start: Row; same: boolean }) => {
    typing.current = isTyping()
    finish()
    if (n !== at) unbare()
    setFresh(how)
    setAt(n)
    setNumber(false)
    setRenaming(false)
  }
  /** `as`: what is already known of it, where that was pressed to begin it. */
  const begin = (same: boolean, as?: string) => {
    const got = (list: Row[]) => (same ? moreOf(t, list, 1) : undefined) ?? another(t, list)
    const now = got(rows)
    typing.current = isTyping()
    finish()
    setNumber(false)
    setRenaming(false)
    set((d) => putLines(d, t, (list) => (by && as ? nextWith(t, list, by, as) : got(list)).rows), same || as ? undefined : begunKey(t))
    setFresh({ start: now.rows[now.at], same })
    setAt(now.at)
  }
  // and the ones that the form has there to begin with, one after another, for as long as there is nothing on them
  const next = r && !fresh ? lines.find((x) => x.i > at! && (gapsOn(t, x.r).length > 0 || (!t.fixed && isStart(t, x)))) : undefined
  const words = (x: { r: Row; i: number }) => {
    const w = lineWords(t, x.r, x.i)
    return [w.no, w.title].filter(Boolean).join(' ') || `line ${x.i + 1}`
  }
  useFoot(
    r
      ? fresh && !t.fixed
        ? { says: bare ? (lines.length > 1 ? 'That is all of them' : 'Nothing to add') : 'Next: one more', next: bare ? () => to(undefined) : () => begin(false), back: () => to(undefined), backSays: bare ? undefined : 'Done' }
        : { says: next ? `Next: ${words(next)}` : 'Done', next: () => to(next?.i), back: () => to(undefined) }
      : undefined,
  )
  const card = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    card.current?.closest('.qk-room')?.scrollTo({ top: 0 })
    if (at !== undefined && spotOf(open, t.id) !== at) startIn(card.current, typing.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each time another line is come to
  }, [at])
  // what it is called is in the head of it: a press there opens the box for it
  const title = r && !t.fixed && !bare ? titleOf(t, r) : undefined
  const named = title && !title.type && !isWhere(title) ? title.id : undefined
  useEffect(() => {
    if (renaming) card.current?.querySelector<HTMLElement>(`[data-box="${CSS.escape(`t-${t.id}:r${at}:${named}`)}"] input`)?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once it has been asked for
  }, [renaming])

  if (r && at !== undefined) {
    const w = lineWords(t, r, at)
    const head = (
      <span className="cx-grow">
        <b>{(!bare && w.title) || (fresh && !fresh.same ? (lines.some((x) => x.i !== at) ? 'The next one' : 'The first one') : 'Nothing on it yet')}</b>
        {(t.fixed || lines.length > 1) && <span className="small muted">{t.fixed ? w.more : `${lines.findIndex((x) => x.i === at) + 1 || lines.length} of ${lines.length}`}</span>}
      </span>
    )
    const nexts = fresh && !bare && by ? nextOnes(by, r, by.same ? [...roomNames(p, form, str(data.premises)), ...places] : [...offers(by.col, rows, saved(s, colKey(by.col.id)), r), ...onALine(t.id, by.col.id, r)]) : []
    return (
      <>
        <div ref={card} key={at} className="qk-card qk-cirread">
          <header>
            {w.no &&
              (t.numbered ? (
                <b className="qk-no">{w.no}</b>
              ) : (
                <button type="button" className={`qk-no ${w.no.length > 6 ? 'qk-long' : ''}`} aria-label={`Number ${w.no}. Change it`} onClick={() => setNumber(!number)}>
                  {w.no}
                </button>
              ))}
            {w.code && <Mark v={w.code} />}
            {named ? (
              <button type="button" className="cx-grow qk-called" aria-label={`${w.title}. Change what it is called`} aria-expanded={renaming} onClick={() => setRenaming(!renaming)}>
                {head}
                <PenLine size={14} />
              </button>
            ) : (
              head
            )}
            {!t.fixed && !bare && (
              <button
                type="button"
                className="icon-btn"
                aria-label="Take this line off"
                onClick={() => {
                  setFresh(undefined)
                  setAt(undefined)
                  set((d) => putLines(d, t, (list) => list.filter((_, k) => k !== at)))
                  told('Line taken off')
                }}
              >
                <Trash2 size={17} />
              </button>
            )}
          </header>
          <LineBoxes t={t} r={r} i={at} rest={rest} setRest={setRest} number={number} titled={named ? { of: named, on: renaming, set: setRenaming } : undefined} />
        </div>
        {by && nexts.length > 0 && (
          <div className="qk-read qk-at">
            <span className="qk-lab">{by.same ? 'The same again in' : 'The next one is'}</span>
            <Places on="" label={by.same ? 'The same again in' : 'The next one is'} list={nexts} onPick={(v) => begin(by.same, v)} />
          </div>
        )}
        {!t.fixed && !bare && alike && (
          <button type="button" className="btn qk-self" onPointerDown={(e) => e.preventDefault()} onClick={() => begin(true)}>
            <Plus size={16} /> Another the same{nextNo(t, rows) ? `, ${nextNo(t, rows)}` : ''}
          </button>
        )}
      </>
    )
  }
  const fills = downs(t, lines.filter((x) => isOfAll(t, x)).map((x) => x.r))
  const each = fills.filter((x) => x.id !== 'all')
  const whole = fills.find((x) => x.id === 'all') ?? (each.length === 1 ? each[0] : undefined)
  // the same words as over a list of things that were looked at. A column of what has been done is not one of what is fine
  const fine = whole?.cols.length === 1 && /^done$/i.test(boxesOf(t).find((c) => c.id === whole.cols[0])!.label) ? 'done' : 'fine'
  const areFine = !whole ? '' : whole.n < lines.length ? (whole.n === 1 ? `The other one is ${fine}` : `The rest are ${fine}`) : whole.n === 1 ? `It is ${fine}` : `All ${fine}`
  // where the lines are always the same ones and there is one thing to be said of each, it is said where they stand
  const only = t.fixed ? boxesOf(t).filter((c) => !!goodIn(c)) : []
  const said = only.length === 1 && only[0].type === 'select' ? only[0] : undefined
  const fill = (cols: readonly string[], saying: string) => {
    set((d) => putLines(d, t, (list) => fillDown(t, list, cols)))
    told(saying)
  }
  const alikes = alikeOn(t, lines.map((x) => x.r))
  /** The ones that are not fine with the rest of them, and have nothing said yet of what they came to. */
  const others = lines.filter((x) => !mayBeFine(t, x.r) && gapsOn(t, x.r).length > 0)
  // what an earlier one gives this list: the lights of a building are on more than one kind of certificate
  const given = (c: typeof cert) => (samePlace(c, form)[tblKey(t.id)] as Row[] | undefined) ?? []
  const last = !lines.length ? earlierOn(p, form.id).filter((c) => c.id !== cert.id && given(c).length)[0] : undefined
  if (!lines.length)
    return (
      <>
        <Big main icon={<ListPlus size={20} />} title={(t.addLabel ?? 'Add a line').replace(/^Add another /, 'Add a ')} say={!alike ? 'One at a time' : `One at a time. The next can be the same as the last${boxesOf(t).some(isNumber) ? ', with the next number' : ''}`} onClick={() => begin(false)} />
        {last && (
          <Big
            icon={<BookCopy size={20} />}
            title="As on the last one here"
            say={`${several(given(last).length, 'line')} from ${certNo(last)}${last.issued ? `, ${fmtDate(last.issued)}` : ''}. None of its results`}
            onClick={() => {
              const from = given(last)
              set((d) => void (d[tblKey(t.id)] = from))
              told(`${several(from.length, 'line')} brought in from ${certNo(last)}`)
            }}
          />
        )}
        <NoneTables step={step} />
      </>
    )
  return (
    <>
      {whole && <Big main icon={<CheckCheck size={20} />} title={areFine} say={`${each.map((x) => (x.n < whole.n ? `${x.says} on ${x.n}` : x.says)).join(' · ')}${lines.length > 1 ? `, on ${whole.n === lines.length ? `all ${whole.n}` : whole.n}` : ''}`} onClick={() => fill(whole.cols, `${whole.says}: ${several(whole.n, 'line')}`)} />}
      {whole && others.length > 0 && <p className="small muted">{others.length === 1 ? `${words(others[0])} is left for you: something on it would not pass.` : `${others.length} of them are left for you: something on each would not pass.`}</p>}
      {each.length > 1 && (
        <More say="Or one column at a time">
          <div className="qk-presses">
            {each.map((x) => (
              <button key={x.id} type="button" className="btn sm" onClick={() => fill(x.cols, `${x.says}: ${several(x.n, 'line')}`)}>
                {x.says} <span className="qk-n">{x.n}</span>
              </button>
            ))}
          </div>
        </More>
      )}
      {alikes.length > 0 && (
        <div className="qk-card">
          <div className="qk-reads">
            {alikes.map(({ c, options, n }) => (
              <PressRow
                key={c.id}
                fact
                label={`${c.label}, ${n === lines.length ? `all ${n}` : `the other ${n}`}`}
                mark={`t-${t.id}:all:${c.id}`}
                options={options}
                value=""
                onChange={(to) => {
                  set((d) => putLines(d, t, (list) => putAlike(t, list, c, to, today())))
                  told(`${c.type === 'date' ? `${c.label} ` : ''}${to}: ${several(n, 'line')}`)
                }}
              />
            ))}
          </div>
        </div>
      )}
      {said && lines.some((x) => blank(x.r[said.id])) && <p className="small muted">Press the name of one to say anything else about it.</p>}
      <div className="qk-card">
        {lines.map((x) => {
          const w = lineWords(t, x.r, x.i)
          const came = t.starts && isStart(t, x) ? { says: '', tone: '' as const } : lineCame(t, x.r)
          const short = w.no.length <= 6
          if (said && w.title && blank(x.r[said.id]))
            return (
              <div key={x.i} className="qk-cir qk-inrow" data-box={`t-${t.id}:r${x.i}`}>
                <button type="button" className="qk-what cx-grow" onClick={() => to(x.i)}>
                  {w.title}
                </button>
                {[goodIn(said)!, ...(said.options?.includes('N/A') ? ['N/A'] : [])].map((v) => (
                  <button key={v} type="button" className="btn sm" aria-label={`${w.title}: ${v}`} onClick={() => set((d) => putLines(d, t, (list) => list.map((y, k) => (k === x.i ? { ...y, [said.id]: v } : y))))}>
                    {v}
                  </button>
                ))}
              </div>
            )
          return (
            <button key={x.i} type="button" className="qk-cir" data-box={`t-${t.id}:r${x.i}`} onClick={() => to(x.i)}>
              {w.no && short && <b className="qk-no">{w.no}</b>}
              {w.code && <Mark v={w.code} />}
              <span className="cx-grow">
                <span className={`qk-what ${w.title ? '' : 'faint'}`}>{w.title || 'Nothing on it yet'}</span>
                {(w.more || !short) && <span className="small muted">{[short ? '' : w.no, w.more].filter(Boolean).join(' · ')}</span>}
              </span>
              {came.says && <span className={`chip ${came.tone}`}>{came.says}</span>}
            </button>
          )
        })}
      </div>
      {!t.fixed && (
        <div className="qk-presses">
          <button type="button" className="btn" onClick={() => begin(false)}>
            <Plus size={16} /> Another
          </button>
          {alike && (
            <span className="qk-of">
              <span className="small">Like the last</span>
              {[1, ...TIMES].map((n) => (
                <button
                  key={n}
                  type="button"
                  className="btn sm"
                  aria-label={`${n} more like the last`}
                  onClick={() => {
                    if (n === 1) return begin(true)
                    set((d) => putLines(d, t, (list) => moreOf(t, list, n)?.rows ?? list))
                    told(`${n} more like the last`)
                  }}
                >
                  +{n}
                </button>
              ))}
            </span>
          )}
        </div>
      )}
      <NoneTables step={step} />
    </>
  )
}
/** The number the next one has. */
function nextNo(t: Table, rows: readonly Row[]): string {
  if (t.numbered) return ''
  const got = moreOf(t, rows, 1)
  return got ? lineWords(t, got.rows[got.at], got.at).no : ''
}

// ───────── A table that says "none" by being empty ─────────

/** The ones that go with this step, each under its name. */
function NoneTables({ step }: { step: Step }) {
  const { form } = useQuick()
  const list = step.tables.flatMap((id) => form.sections.filter((x): x is Table => x.kind === 'table' && x.id === id))
  if (!list.length) return null
  return (
    <>
      {list.map((t) => (
        <section key={t.id} className="qk-group">
          <h3>{plainTitle(t.title)}</h3>
          <NoneTable sec={t} />
        </section>
      ))}
    </>
  )
}

export function NoneTable({ sec: t }: { sec: Table }) {
  const { form, cert, data, set } = useQuick()
  // more room for them is only wanted where there are some
  const more = isSheet(form.id)
  const lines = rowsOf(t, data).map((r, i) => ({ r, i }))
  // the next cable is the same as the last but for what is read on it
  const alike = boxesOf(t).some((c) => !!unitIn(c.label)[1])
  const [rest, setRest] = useState(false)
  // one that nothing was put on is not a line
  useLeaving(() => {
    if (lines.some((x) => isEmpty(x.r))) unbegin(cert.id, begunKey(t), () => set((d) => putLines(d, t, (list) => list.filter((r) => !isEmpty(r)))))
  })
  return (
    <>
      {lines.map(({ r, i }) => (
        <div key={i} className="qk-card qk-cirread">
          <header>
            <span className="cx-grow">
              <b>{lineWords(t, r, i).title || `No. ${i + 1}`}</b>
            </span>
            <button type="button" className="icon-btn" aria-label="Take this line off" onClick={() => (set((d) => putLines(d, t, (list) => list.filter((_, k) => k !== i))), told('Line taken off'))}>
              <Trash2 size={17} />
            </button>
          </header>
          <LineBoxes t={t} r={r} i={i} rest={rest} setRest={setRest} />
        </div>
      ))}
      <div className="qk-presses">
        {!lines.length && !more && <span className="muted qk-mid">{t.none}</span>}
        <button type="button" className="btn" onClick={() => set((d) => putLines(d, t, (list) => (list.some(isEmpty) ? list : ((alike && moreOf(t, list, 1)?.rows) || [...list, newLine(t)]))), begunKey(t))}>
          <Plus size={16} /> {lines.length ? 'Another' : more || !/^(No|None)\b/.test(t.none ?? '') ? t.addLabel : 'There is one'}
        </button>
      </div>
    </>
  )
}
const isEmpty = (r: Row) => Object.values(r).every(blank)

// ───────── What was found ─────────

export function FoundStep({ step }: { step: Step }) {
  const { form, cert, data, p, set, open, nth, onward, whence } = useQuick()
  const sec = form.sections.find((x): x is Extract<SectionDef, { kind: 'observations' }> => x.kind === 'observations' && step.parts.includes(x.id))!
  const list = observations(data)
  const [at, setAt] = useState<number | undefined>()
  const [lib, setLib] = useState(false)
  const places = usePlaces()
  useEffect(() => {
    const m = /^obs:(\d+)/.exec(open)
    if (m) setAt(Number(m[1]))
  }, [open, nth])
  // the ones that come with the app go by the Wiring Regulations
  const common = !sec.own || /\b7671\b/.test(form.standard)
  const waiting = sec.own ? [] : newObservations(p, data)
  // whoever is going to say it in their own words begins with the words
  const words = useRef(false)
  const card = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (words.current && at !== undefined) startIn(card.current, true, true)
    words.current = false
  }, [at])
  /** The one that has just been begun, to be written in somebody's own words. */
  const [begun, setBegun] = useState<number>()
  const add = (o: Partial<ObsRow>) => {
    words.current = !o.text
    setAt(list.length)
    setBegun(o.text ? undefined : list.length)
    set((d) => bringIn(d, [{ code: 'C3', text: '', where: '', ...o, item: itemHere(form, d, p.certificates, o.item) }]), o.text ? undefined : OBS_BEGUN)
  }
  const o = at === undefined ? undefined : list[at]
  // one that nothing was put on is not one
  const bare = !!o && at === begun && o.code === 'C3' && [o.text, o.where, o.item, o.circuit].every(blank) && !(o.oid && photosOn(p, { t: 'obs', id: o.oid }).length)
  const unbare = () => {
    if (bare) unbegin(cert.id, OBS_BEGUN, () => set((d) => void (d.obs = observations(d).filter((x, n) => n !== at || !blank(x.text)))))
  }
  useLeaving(unbare)
  // whoever was sent here from an item of a list, or from the check, goes back there once it is written up: the rest of that is still to be done
  const [sent] = useState(() => /^obs:/.test(open))
  const leave = () => {
    if (sent && whence) return whence()
    unbare()
    setBegun(undefined)
    setAt(undefined)
  }
  useFoot(o ? { says: 'Done', next: leave, back: leave } : undefined)
  const library = lib && (
    <ObsLibrary
      onClose={() => setLib(false)}
      onPick={(x) => {
        add(x)
        setLib(false)
      }}
    />
  )
  if (o && at !== undefined)
    return (
      <div ref={card} className="qk-boxes">
        <Observations key={at} form={form} sec={sec} cert={cert} set={set} only={at} />
        {places.length > 0 && (
          <div className="field qk-box">
            <span className="small muted">Where it is</span>
            <Places on={o.where} list={places} onPick={(where) => set((d) => void (d.obs = observations(d).map((x, n) => (n === at ? { ...x, where } : x))))} />
          </div>
        )}
        {sec.own && <CertPhoto />}
      </div>
    )
  const ways: ReactNode = (
    <>
      {waiting.length > 0 && <Big main icon={<DatabaseZap size={20} />} title={`${several(waiting.length, 'one')} from the build`} say={waiting.map((x) => x.text).join(' · ').slice(0, 120)} onClick={() => set((d) => bringIn(d, newObservations(p, d)))} />}
      {common && <Big main={!list.length && isSheet(form.id)} icon={<BookOpen size={20} />} title="From the common ones" say="With its code and its regulation" onClick={() => setLib(true)} />}
      <Big icon={<PenLine size={20} />} title="In your own words" onClick={() => add({})} />
    </>
  )
  if (!list.length)
    return (
      <>
        {/* an extra sheet is only begun by somebody who has found something */}
        {!isSheet(form.id) && <Big main={!waiting.length} icon={<Check size={20} />} title="Nothing was found" say={`It says: ${saysNone(form, sec, cert).replace(/\.$/, '')}`} onClick={onward} />}
        {ways}
        {library}
      </>
    )
  return (
    <>
      <div className="qk-card">
        {list.map((x, i) => (
          <button key={x.oid ?? i} type="button" className="qk-cir" onClick={() => setAt(i)} data-box={`obs:${i}`}>
            <Mark v={x.code} />
            <span className="cx-grow">
              <span className={`qk-what ${blank(x.text) ? 'faint' : ''}`}>{x.text || 'Say what was found'}</span>
              <span className="small muted">{[x.where, x.circuit, x.item && `item ${itemLabel(x.item, codedSchedule(form)?.items)}`].filter(Boolean).join(' · ') || 'Say where it is'}</span>
            </span>
          </button>
        ))}
      </div>
      {ways}
      {library}
    </>
  )
}
