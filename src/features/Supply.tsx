// The supply to the installation: a card with what is known about it, and the sheet to put it in on. What nobody has put in yet
// is shown in grey, as what the sums go by for now, and no certificate gives it as a finding.

import { Check, Zap } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { zeOf } from '../elec/calc'
import { intakeIssues } from '../elec/intake'
import { reworkZs } from '../elec/readings'
import { setBoardPhases } from '../model/ops'
import { readOnly, useHints, useProject, useStore } from '../model/store'
import { isRead, saidOf, say, startOf, SUPPLY_BOXES, unsaid, unsay } from '../model/supply'
import type { Earthing, Project, Supply, SupplyBox } from '../model/types'
import { Heed } from '../ui/Heed'
import { fmtOhm, Modal, Num, Select, Text, Toggle } from '../ui/kit'
import './circuits.css'

const EARTHING: Earthing[] = ['TN-S', 'TN-C-S (PME)', 'TN-C-S (PNB)', 'TT', 'TN-C', 'IT']
const st = () => useStore.getState()

/** The supply at a glance, to press for the rest. */
export function SupplyCard({ p, onOpen }: { p: Project; onOpen: () => void }) {
  const s = p.supply
  const ze = zeOf(p)
  const known = (k: SupplyBox) => saidOf(s, k)
  const stat = (label: string, text: string, sure: boolean) => (
    <span className="stat" key={label}>
      <span className="tiny muted">{label}</span>
      <b style={{ fontSize: 15 }} className={sure ? undefined : 'faint'} title={sure ? undefined : 'Nobody has put this in yet: it is what the sums go by for now'}>
        {text}
      </b>
    </span>
  )
  return (
    <button type="button" className="card click row wrap" style={{ textAlign: 'left', gap: 18 }} onClick={onOpen} data-tour="supply">
      <span className="proj-ico">
        <Zap size={18} />
      </span>
      {stat('Earthing', s.earthing, known('earthing'))}
      {stat('Supply', s.phases === 3 ? '400/230 V 3-phase' : `${s.u0} V 1-phase`, known('phases'))}
      {stat(ze.from === 'electrode' ? 'RA (electrode)' : 'Ze', ze.from === 'none' ? 'not entered' : `${fmtOhm(ze.z)} Ω`, ze.from === 'electrode' || known('ze'))}
      {stat('Ipf', `${s.pfc} kA`, known('pfc'))}
      {stat('Main fuse', `${s.fuseRating} A`, known('fuse'))}
    </button>
  )
}

const set = (fn: (x: Supply) => void, key?: string) => st().mutate((d) => fn(d.supply), key)
/** Put something in one of the boxes that has a starting figure, or take it out again. */
const put = (k: SupplyBox, v: unknown, fn: (x: Supply) => void, key?: string) =>
  st().mutate((d) => {
    if (v === undefined || v === '') unsay(d.supply, k)
    else {
      fn(d.supply)
      say(d.supply, k)
    }
    if (k === 'ze') reworkZs(d)
  }, key)

/** A box for one figure of the supply, with what the sums go by until then in grey. */
function Figure({ k, at, label, unit, dp }: { k: SupplyBox; at: 'ze' | 'pfc' | 'fuseRating' | 'tailsCsa' | 'earthCsa' | 'bondCsa'; label: string; unit: string; dp?: number }) {
  const s = useProject().supply
  return <Num label={label} unit={unit} value={saidOf(s, k) ? s[at] : undefined} placeholder={String(startOf(at))} dp={dp} min={0} onChange={(v) => put(k, v, (x) => void (x[at] = v!), `s:${at}`)} />
}

/** What is read and looked at where the supply comes in, on the supply's own sheet and in guided testing. */
export function SupplyReadings() {
  const s = useProject().supply
  const rod = s.earthing === 'TT' || s.earthing === 'IT'
  const ze = saidOf(s, 'ze') ? s.ze : undefined
  // a loop tester on an electrode gives both at once: what is in the one box is offered for the other
  const both = s.earthing === 'TT' && (ze === undefined) !== (s.electrodeRa === undefined) ? (ze ?? s.electrodeRa!) : undefined
  return (
    <>
      <div className="grid c3 threes" style={{ alignItems: 'end' }}>
        <Figure k="ze" at="ze" label="External loop impedance Ze" unit="Ω" dp={2} />
        <Figure k="pfc" at="pfc" label="Prospective fault current Ipf" unit="kA" dp={2} />
        <Select
          label="Ze and Ipf obtained by"
          value={s.how ?? ''}
          onChange={(v) => set((x) => (v ? void (x.how = v as Supply['how']) : void delete x.how))}
          options={[{ value: '', label: 'Not said' }, 'Measurement', 'Enquiry', 'Calculation']}
        />
        {rod && <Num label="Electrode resistance RA" unit="Ω" value={s.electrodeRa} dp={1} min={0} onChange={(v) => st().mutate((d) => (void (d.supply.electrodeRa = v), reworkZs(d)), 'sra')} />}
      </div>
      {both !== undefined && (
        <button
          type="button"
          className="btn offer"
          data-edit
          onClick={() =>
            st().mutate((d) => {
              if (ze === undefined) {
                d.supply.ze = both
                say(d.supply, 'ze')
              } else d.supply.electrodeRa = both
              reworkZs(d)
            })
          }
        >
          <Check size={16} /> With a loop tester they are one reading: put {fmtOhm(both)} Ω in for {ze === undefined ? 'Ze' : 'RA'} too
        </button>
      )}
      <div className="ticked">
        <Toggle label="Supply polarity confirmed" checked={s.polarityConfirmed} onChange={(v) => set((x) => void (x.polarityConfirmed = v))} />
        <Toggle label="Earthing conductor connected and continuous" checked={!!s.earthChecked} onChange={(v) => set((x) => void (x.earthChecked = v || undefined))} />
        <Toggle label="Main bonding connected and continuous" checked={!!s.bondChecked} onChange={(v) => set((x) => void (x.bondChecked = v || undefined))} />
      </div>
    </>
  )
}

export function SupplyModal({ onClose }: { onClose: () => void }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const hints = useHints()
  const s = p.supply
  const left = unsaid(s)
  const sizes = useRef<HTMLDivElement>(null)
  // come to from something said about a size: that is what it opens at
  useEffect(() => {
    if (st().ui.supplySheet === 'sizes') sizes.current?.scrollIntoView({ block: 'start' })
  }, [])
  const words = (at: 'fuseBs' | 'fuseType', label: string) => (
    <Text label={label} value={saidOf(s, 'fuse') ? s[at] : ''} placeholder={startOf(at)} onChange={(v) => put('fuse', saidOf(s, 'fuse') ? 'yes' : v, (x) => void (x[at] = v), `s:${at}`)} />
  )
  /** The Ze there was on the supplier's earth, and on an electrode, for as long as this is open: changed over and back again, it is there still. */
  const was = useRef<{ rod?: number; theirs?: number }>({})
  const setEarthing = (v: Earthing | '') => {
    if (!v) return
    const now = s.earthing === 'TT' ? 'rod' : 'theirs'
    const next = v === 'TT' ? 'rod' : 'theirs'
    if (now === next) return put('earthing', v, (x) => void (x.earthing = v))
    const had = saidOf(s, 'ze') ? s.ze : undefined
    was.current[now] = had
    // one says nothing about the other: it is a different way back for a fault
    const ze = was.current[next]
    st().mutate((d) => {
      d.supply.earthing = v
      say(d.supply, 'earthing')
      if (ze === undefined) unsay(d.supply, 'ze')
      else {
        d.supply.ze = ze
        say(d.supply, 'ze')
      }
      reworkZs(d)
    })
    if (had !== undefined && had !== ze) st().toastUndo(`The Ze of ${fmtOhm(had)} Ω was for ${now === 'rod' ? 'your own electrode' : 'the supplier’s earth'}, so it has been ${ze === undefined ? 'taken off. Put in the one you measure' : `changed back to ${fmtOhm(ze)} Ω`}`)
  }
  const setPhases = (v: number) => {
    if (v !== 1 && v !== 3) return
    put('phases', v, (x) => void (x.phases = v))
    // the board it goes to is nearly always the same
    const other = p.boards.filter((b) => b.fedBy === 'origin' && b.phases !== v)
    if (other.length)
      st().toastWith(`${v === 3 ? 'Three-phase' : 'Single-phase'} supply. ${other.length === 1 ? `${other[0].name} is` : `${other.length} boards are`} still ${v === 3 ? 'single-phase' : 'three-phase'}.`, {
        label: v === 3 ? 'Make it three-phase' : 'Make it single-phase',
        run: () => {
          st().mutate((d) => other.forEach((b) => setBoardPhases(d, b.id, v)))
          st().toastUndo(`${other.length === 1 ? other[0].name : `${other.length} boards`} made ${v === 3 ? 'three-phase' : 'single-phase'}`)
        },
      })
  }
  const rod = s.earthing === 'TT' || s.earthing === 'IT'
  return (
    <Modal title="Supply and earthing" wide onClose={onClose}>
      <div className="col gap12">
        {left.length > 0 && !ro && (
          <div className="issue info lead-on">
            <div className="lead-say">What is in grey nobody has put in yet: the sums go by it for now, and it is left off certificates. Type over it, or:</div>
            <div className="lead-btns">
              <button
                type="button"
                className="btn sm"
                data-tour="supply-said"
                onClick={() => {
                  st().mutate((d) => say(d.supply, ...SUPPLY_BOXES))
                  st().toastUndo('The supply goes on certificates now')
                }}
              >
                <Check size={14} /> This is what is there
              </button>
            </div>
          </div>
        )}
        <div className="grid c3 threes">
          <Select
            label="Earthing arrangement"
            value={saidOf(s, 'earthing') ? s.earthing : ''}
            onChange={setEarthing}
            options={[...(saidOf(s, 'earthing') ? [] : [{ value: '' as const, label: `Not put in (${s.earthing} for now)` }]), ...EARTHING]}
          />
          <Select
            label="Phases"
            value={saidOf(s, 'phases') ? s.phases : 0}
            onChange={setPhases}
            options={[
              ...(saidOf(s, 'phases') ? [] : [{ value: 0, label: 'Not put in (single-phase for now)' }]),
              { value: 1, label: 'Single-phase, 2-wire' },
              { value: 3, label: 'Three-phase, 4-wire' },
            ]}
          />
          <Num label="Nominal voltage U0" unit="V" value={s.u0} min={1} required onChange={(v) => set((x) => void (x.u0 = v!), 'su0')} />
          {rod && (
            <>
              <Text label="Earth electrode" value={s.electrodeType} placeholder="e.g. Rod" onChange={(v) => set((x) => void (x.electrodeType = v), 'set')} />
              <Text label="Where it is" value={s.electrodeWhere} placeholder="e.g. Front garden, by the meter box" onChange={(v) => set((x) => void (x.electrodeWhere = v || undefined), 'sew')} />
            </>
          )}
        </div>
        {/* somebody with a copy to look at may not have been sent the readings: so many empty boxes and switches that are off would say that none of it had been done */}
        {(!ro || isRead(s)) && (
          <>
            <div className="section-title">Read where it comes in</div>
            <SupplyReadings />
          </>
        )}
        {s.earthing === 'TT' && (!ro || isRead(s)) && (
          <Heed k="s:tt" level={zeOf(p).from === 'none' || (s.electrodeRa ?? 0) > 200 ? 'warn' : 'info'} title="Supply" text="What the Zs figures on a TT supply rest on.">
            {zeOf(p).from === 'none'
              ? 'On a TT supply the earth is your own electrode. Enter RA, or a measured Ze: until then the Zs figures are not to be relied on.'
              : zeOf(p).from === 'electrode'
                ? 'RA is used as the loop impedance at the origin, until a measured Ze is entered.'
                : 'The Ze entered is used for every Zs.'}
            {(s.electrodeRa ?? 0) > 200 ? ' Over 200 Ω an electrode may not stay steady as the ground dries out: test it again, or add to it (411.5.3).' : ''}
          </Heed>
        )}
        <div className="section-title">Main fuse</div>
        <div className="grid c3 threes">
          {words('fuseBs', 'BS (EN)')}
          {words('fuseType', 'Type')}
          <Figure k="fuse" at="fuseRating" label="Rating" unit="A" />
        </div>
        <div className="section-title" ref={sizes}>
          Conductors and bonding
        </div>
        <div className="grid c3 threes">
          <Figure k="tailsCsa" at="tailsCsa" label="Meter tails" unit="mm²" />
          <Figure k="earthCsa" at="earthCsa" label="Earthing conductor" unit="mm²" />
          <Figure k="bondCsa" at="bondCsa" label="Main bonding" unit="mm²" />
        </div>
        {hints && intakeIssues(s).map((i) => <Heed key={i.code} k={`s:${i.code}`} kind={`s:${i.code}`} level={i.level} reg={i.reg} title="Supply" text={i.text} />)}
        <div className="ticked">
          <Toggle label="Water bonded" checked={s.bondWater} onChange={(v) => set((x) => void (x.bondWater = v))} />
          <Toggle label="Gas" checked={s.bondGas} onChange={(v) => set((x) => void (x.bondGas = v))} />
          <Toggle label="Oil" checked={s.bondOil} onChange={(v) => set((x) => void (x.bondOil = v))} />
          <Toggle label="Structural steel" checked={s.bondSteel} onChange={(v) => set((x) => void (x.bondSteel = v))} />
        </div>
        <Text label="Other bonded services" value={s.bondOther} onChange={(v) => set((x) => void (x.bondOther = v), 'sbo')} />
        <div className="section-title">The supplier</div>
        <div className="grid c3 threes">
          <Text label="Distributor" value={s.dno} onChange={(v) => set((x) => void (x.dno = v), 'sdno')} />
          <Text label="Supply number (MPAN)" value={s.mpan} onChange={(v) => set((x) => void (x.mpan = v), 'smpan')} />
          <Num label="Frequency" unit="Hz" value={s.frequency} min={1} required onChange={(v) => set((x) => void (x.frequency = v!), 'sf')} />
        </div>
        <p className="tiny faint">Ze and Ipf feed every Zs and fault-current check in the build, and all of this goes on certificates by itself.</p>
      </div>
    </Modal>
  )
}
