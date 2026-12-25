// The calculators: a list of them, under what they are for, and the one that is open. On a big screen the two are side by side;
// on a phone the list is a page of its own.

import { ChevronLeft, Eraser } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from '../model/store'
import { FindBox } from '../ui/Arrange'
import { useScreen } from '../ui/kit'
import { CableSize, LongestRun, RingMain, RunOhms } from './tools/Cables'
import { anyTyped, anythingTyped, clearAll, clearFigures, openFigures, takeBack, useFigures, usedLast } from './tools/figures'
import { CALC, CALCS, CALC_GROUPS, findCalcs, isCalc, type CalcId, type CalcInfo } from './tools/list'
import { Demand, Motor, Power } from './tools/Loads'
import { Battery, Electrode, Fill, Led } from './tools/Others'
import { EarthSize, FaultCurrent, HighestZs } from './tools/Protection'
import { openCalc } from './tools/use'

const OPENS: Record<CalcId, ReactNode> = {
  cable: <CableSize />,
  drop: <LongestRun />,
  ring: <RingMain />,
  r: <RunOhms />,
  zs: <HighestZs />,
  fault: <FaultCurrent />,
  earth: <EarthSize />,
  power: <Power />,
  demand: <Demand />,
  motor: <Motor />,
  electrode: <Electrode />,
  fill: <Fill />,
  led: <Led />,
  battery: <Battery />,
}

/** `on`: the one that is open beside the list. Without one, the list is the page, and says what each is for. */
function List({ on }: { on?: CalcId }) {
  const [q, setQ] = useState('')
  // as it was when the page was opened: a list that changes places as it is used cannot be got used to
  const [last] = useState(() => useFigures.getState().last.filter(isCalc).slice(0, 3))
  // with a mouse, the whole list is on the screen beside the one that is open, and these would push the end of it off
  const helps = useScreen('(pointer: coarse), (min-height: 860px)') || !on
  const found = findCalcs(q)
  const box = useRef<HTMLDivElement>(null)
  // the list is longer than the screen, and a link may open one from the end of it
  useEffect(() => {
    box.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [on])
  const some = (title: string, list: readonly CalcInfo[]) =>
    list.length ? (
      <section key={title}>
        <div className="section-title">{title}</div>
        <div className="calc-list">
          {list.map((c) => (
            <button key={c.id} className={`do-item ${c.id === on ? 'on' : ''}`} aria-current={c.id === on || undefined} onClick={() => openCalc(c.id)}>
              <c.icon size={18} />
              <span>
                {c.label}
                <small>{c.say}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
    ) : null
  return (
    <div ref={box} className={`calc-side ${on ? 'calc-beside' : ''}`} onKeyDown={(e) => e.key === 'Enter' && e.target instanceof HTMLInputElement && found[0] && openCalc(found[0].id)}>
      <FindBox value={q} onChange={setQ} placeholder="Find a calculator" label="Find a calculator" />
      {q.trim() ? (
        found.length ? (
          some('Found', found)
        ) : (
          <div className="small muted">No calculator for that. Try what you want to know: volt drop, breaker, rod.</div>
        )
      ) : (
        <>
          {helps && last.length > 1 && some('Used last', last.map((id) => CALC[id]))}
          {CALC_GROUPS.map((g) => some(g, CALCS.filter((c) => c.group === g)))}
        </>
      )}
    </div>
  )
}

export function ToolsScreen() {
  openFigures()
  const wanted = useStore((s) => s.ui.calc)
  const wide = useScreen('(min-width: 1000px) and (min-height: 521px)')
  const figures = useFigures()
  const id = isCalc(wanted) ? wanted : wide ? (figures.last.find(isCalc) ?? 'cable') : undefined
  useEffect(() => void (isCalc(wanted) && usedLast(wanted)), [wanted])
  const some = id ? anyTyped(figures, CALC[id].own, !!CALC[id].shared) : anythingTyped(figures)
  const clear = () => {
    const back = takeBack()
    if (id) clearFigures(CALC[id].own, !!CALC[id].shared)
    else clearAll()
    useStore.getState().toastWith('Cleared, back to the usual figures', { label: 'Undo', run: back })
  }
  return (
    <>
      <div className="topbar">
        {id && !wide && (
          <button className="icon-btn" onClick={() => useStore.getState().setUi({ calc: undefined })} aria-label="All the calculators" title="All the calculators">
            <ChevronLeft size={20} />
          </button>
        )}
        <div className="title grow ellipsis">{id && !wide ? CALC[id].label : 'Calculators'}</div>
        {some && (
          <button className="btn sm" onClick={clear}>
            <Eraser size={15} /> {id ? 'Clear' : 'Clear all'}
          </button>
        )}
      </div>
      <div className={wide ? 'calc-wide' : 'calc-one'}>
        {(wide || !id) && <List on={wide ? id : undefined} />}
        {id && (
          <div className="page" key={id}>
            <div className="page-inner calc-page">
              {wide && (
                <div className="calc-head">
                  <h2>{CALC[id].label}</h2>
                  <span className="muted small">{CALC[id].say}</span>
                </div>
              )}
              {OPENS[id]}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
