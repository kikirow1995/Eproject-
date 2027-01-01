// The boxes of a test of something that plugs in: what it is, the look over it, what was read, and what the figures come to. The
// round has them and so has its record, so that one put right afterwards is put right in the same boxes.

import { Check, TriangleAlert, X } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import { FLEX, judgePat, patLimits } from '../elec/pat'
import { readOff } from '../model/assets'
import { FAILED_SO, PUT_RIGHT, type PatDraft } from '../model/patround'
import { useStore } from '../model/store'
import type { Elec } from '../model/types'
import { carries, testersToPick } from '../certs/testers'
import { fmtDate, Field, Fold, Num, NumInput, Seg, Select, Text } from '../ui/kit'
import { quickFor, ReadingInput } from './Reading'
import './pat.css'

/** What is known of it from its plate, as it is being put right beside its test. */
interface Plate {
  plate: Elec | undefined
  setPlate: (x: Elec) => void
}
const FUSES = ['3', '5', '10', '13']
const YEARS: Record<number, string> = { 0: 'Leave the date as it is', 3: '3 months', 6: '6 months', 12: '1 year', 24: '2 years', 48: '4 years' }

/** Seen to be right, seen to be wrong, or nothing said: a press for each. */
function Look({ label, v, set }: { label: string; v: boolean | undefined; set: (v: boolean | undefined) => void }) {
  const say = v === undefined ? 'not said' : v ? 'right' : 'wrong'
  return (
    <button type="button" className={`pat-tick ${v === undefined ? '' : v ? 'ok' : 'bad'}`} aria-label={`${label}: ${say}`} title={`${label}: ${say}`} onClick={() => set(v === undefined ? true : v ? false : undefined)}>
      <i>{v === undefined ? null : v ? <Check size={18} /> : <X size={18} />}</i>
      {label}
    </button>
  )
}

/** Its length and the size of its cores: what a high earth reading on a long lead turns on. What is usual for one is there to be put right, or said to be right. */
function LeadBoxes({ plate, setPlate }: Plate) {
  const lead = plate?.lead ?? {}
  const put = (x: typeof lead) => setPlate(readOff(plate, { lead: { ...lead, ...x } }))
  return (
    <div className="pat-lead">
      <NumInput className="input" title="How long its lead is, metres" placeholder="m" value={lead.m} min={0} onChange={(m) => put({ m: m || undefined })} />
      <span className="small muted">m of</span>
      <select className="input" aria-label="The size of its cores" value={lead.csa ?? ''} onChange={(e) => put({ csa: Number(e.target.value) || undefined })}>
        <option value="">Size?</option>
        {Object.keys(FLEX)
          .map(Number)
          .sort((x, y) => x - y)
          .map((n) => (
            <option key={n} value={n}>
              {n} mm²
            </option>
          ))}
      </select>
      {!!lead.m && !!lead.csa && !plate?.read?.lead && (
        <button type="button" className="btn sm" onClick={() => put({})}>
          That is right
        </button>
      )}
    </div>
  )
}

/** A reading. The box is empty until there is one, and until then what a tester says off the end of its scale is a press away in it. */
function Read({ kind, name, label, unit, v, set, how, most }: { kind: 'ohm' | 'ir'; name: string; label: string; unit: string; v: number | undefined; set: (v: number | undefined) => void; how: string; most: string }) {
  const [quick] = quickFor(kind, false)
  return (
    <label>
      <span>{name}</span>
      <div className={`guide-box ${v === undefined ? '' : how}`}>
        {v === undefined && (
          // the box keeps the cursor, and a phone its keyboard
          <button type="button" className="pat-quick" title={quick.say} tabIndex={-1} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => set(quick.value as number)}>
            {quick.label}
          </button>
        )}
        <ReadingInput kind={kind} label={label} value={v} marks={false} plain onChange={(x) => set(typeof x === 'number' ? x : undefined)} />
        <span className="unit">{unit}</span>
      </div>
      <small className="muted">{most}</small>
    </label>
  )
}

export function PatBoxes({ rec, set, plate, setPlate, onEnter }: Plate & { rec: PatDraft; set: (x: Partial<PatDraft>) => void; /** Enter in the last of the readings. */ onEnter?: () => void }) {
  const most = patLimits(rec.cls, plate)
  const { says, why, ask, look, marks } = judgePat(rec, plate)
  const isLead = plate?.sort === 'lead'
  const plug = plate?.plug !== false && rec.cls !== 'III'
  const looks: ['visual' | 'plug' | 'lead' | 'polarity' | 'works', string][] = [
    ['visual', 'Case'],
    ...(plug ? [['plug', 'Plug'] as ['plug', string]] : []),
    ['lead', 'Lead'],
    // a lead has a way round to be wired, and nothing to be switched on
    isLead ? ['polarity', 'Polarity'] : ['works', 'Works'],
  ]
  const all = looks.every(([k]) => rec[k] === true)
  const ohm = (n: number) => `${Number(n.toFixed(2))} Ω`
  /** The first time, what nobody has seen yet of this one. */
  const usual = [rec.usual?.cls && 'class', rec.usual?.fuse && 'fuse'].filter(Boolean)
  const first = !usual.length ? 'With no figures, it passes or fails by the look of it' : plate ? `Its ${usual.join(' and ')} ${usual.length > 1 ? 'are' : 'is'} what is usual for one of these. Check its plate` : 'Its class is not known yet. Check its plate'
  const said = why.length ? `${why.join('. ')}.` : (ask ?? (says === 'pass' ? 'The figures pass' : look ? '' : first))
  /** Enter goes on to the box after this one, and out of the last of them. */
  const on = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    const boxes = [...e.currentTarget.querySelectorAll('input')]
    const next = boxes[boxes.indexOf(e.target) + 1]
    if (next) next.focus()
    else onEnter?.()
  }
  return (
    <div className="pat-boxes">
      <div className="col gap8 pat-set">
        <div className="pat-pick">
          <span>Class</span>
          <Seg value={rec.cls} onChange={(cls) => set({ cls, usual: { fuse: !!rec.usual?.fuse, cls: false } })} options={(['I', 'II', 'III'] as const).map((v) => ({ value: v, label: <span title={{ I: 'Earthed', II: 'Double insulated', III: 'Extra-low voltage' }[v]}>{v}</span> }))} />
          <small className="muted">{{ I: 'earthed', II: 'double insulated', III: 'extra-low voltage' }[rec.cls]}</small>
        </div>
        {plug && (
          <div className="pat-pick">
            <span>Fuse</span>
            <Seg value={rec.fuse ?? ''} onChange={(fuse) => set({ fuse, usual: { cls: !!rec.usual?.cls, fuse: false } })} options={[...FUSES, ...(rec.fuse && rec.fuse !== 'N/A' && !FUSES.includes(rec.fuse) ? [rec.fuse] : []), 'N/A'].map((v) => ({ value: v, label: v === 'N/A' ? 'None' : v }))} />
            <small className="muted">A</small>
          </div>
        )}
      </div>
      <div className="pat-looks" role="group" aria-label="Visual inspection">
        {looks.map(([k, label]) => (
          <Look key={k} label={label} v={rec[k]} set={(v) => set({ [k]: v })} />
        ))}
        {!all && (
          <button type="button" className="btn sm" onClick={() => set(Object.fromEntries(looks.map(([k]) => [k, true])))}>
            All in order
          </button>
        )}
      </div>
      <div className="pat-read" onKeyDown={on}>
        {rec.cls === 'I' && (
          <Read kind="ohm" name="Earth" label="Earth continuity" unit="Ω" v={rec.earthOhm} set={(earthOhm) => set({ earthOhm })} how={marks.earth ?? 'ok'} most={most.lead ? `${ohm(most.earth!)} at most, ${ohm(most.lead)} of it for its lead` : '0.1 Ω plus its lead at most'} />
        )}
        <Read kind="ir" name="Insulation" label="Insulation resistance" unit="MΩ" v={rec.irMOhm} set={(irMOhm) => set({ irMOhm })} how={marks.ir ?? 'ok'} most={`${most.ir} MΩ at least`} />
      </div>
      <div className={`pat-says ${says ?? ''}`} aria-live="polite">
        {why.length > 0 && <TriangleAlert size={16} />}
        {says === 'pass' && <Check size={16} />}
        {said && <span>{said}</span>}
        {marks.earth === 'warn' && <LeadBoxes plate={plate} setPlate={setPlate} />}
        {look && <span className="look">{look}.</span>}
        {marks.fuse && (
          <div className="row wrap" style={{ gap: 6 }}>
            {look && (
              <button type="button" className="btn sm" onClick={() => setPlate(readOff(plate, { fuse: Number(rec.fuse) }))}>
                Its plate says {rec.fuse} A
              </button>
            )}
            <button type="button" className="btn sm" onClick={() => set({ fuse: String(plate!.fuse), did: 'Fuse changed' })}>
              Changed it for {plate!.fuse} A
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/** The rest of what can be put down about a test, folded away with how it stands said on it. */
export function PatMore({ rec, set, plate, setPlate, again, setAgain, start }: Plate & { rec: PatDraft; set: (x: Partial<PatDraft>) => void; again: number; setAgain: (n: number) => void; start?: boolean }) {
  const settings = useStore((s) => s.settings)
  // appliances have a tester of their own, and the next round starts with the one that is picked here
  const testers = [...(rec.with ? [rec.with] : []), ...testersToPick(settings, rec.with, true)]
  const several = testers.length > (rec.with ? 1 : 0)
  const pick = (x: string) => {
    set({ with: x || undefined })
    if (x) carries(x, true)
  }
  const say = [fmtDate(rec.date), rec.by, again ? `again in ${YEARS[again] ?? `${again} months`}` : '', rec.did?.toLowerCase(), rec.label && `label ${rec.label}`, rec.leakMa !== undefined && `${rec.leakMa} mA`, rec.note].filter(Boolean).join(' · ')
  return (
    <Fold title="More about this test" say={say} start={start}>
      <div className="grid c2">
        <Text label="Date" type="date" value={rec.date} onChange={(date) => set({ date })} />
        <Text label="Tested by" value={rec.by} onChange={(by) => set({ by })} />
        <Select label="Test again in" value={again} onChange={setAgain} options={[...new Set([...Object.keys(YEARS).map(Number), again])].map((n) => ({ value: n, label: YEARS[n] ?? `${n} months` }))} />
        <Select label={rec.result === 'fail' ? 'What became of it' : 'Put right first'} value={rec.did ?? ''} onChange={(did) => set({ did: did || undefined })} options={[{ value: '', label: 'Nothing' }, ...(rec.result === 'fail' ? FAILED_SO : PUT_RIGHT).map((x) => ({ value: x as string, label: x as string }))]} />
        <Num label="Leakage or touch current" unit="mA" value={rec.leakMa} min={0} onChange={(leakMa) => set({ leakMa })} />
        <Field label="Insulation tested at">
          <Seg value={String(rec.irV ?? '')} onChange={(v) => set({ irV: Number(v) })} options={['500', '250'].map((v) => ({ value: v, label: `${v} V` }))} />
        </Field>
        <Field label="Its lead" className="span2">
          <LeadBoxes plate={plate} setPlate={setPlate} />
        </Field>
        <Text label="Number on its label, if not its own" value={rec.label} onChange={(label) => set({ label })} />
        {several && <Select label="Tester" value={rec.with ?? ''} onChange={pick} options={[{ value: '', label: 'Not noted' }, ...testers.map((x) => ({ value: x, label: x }))]} />}
        <Text label="Note" className={several ? 'span2' : ''} value={rec.note} onChange={(note) => set({ note })} />
      </div>
    </Fold>
  )
}
