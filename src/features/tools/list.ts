// The calculators there are, what each is for, and the other words somebody may look for it by. A link straight to one is
// `setUi({ screen: 'tools', calc: 'zs' })`.

import { ArrowLeftRight, BatteryCharging, Cable, CircleDashed, Cylinder, Fan, Gauge, LampCeiling, RulerDimensionLine, Shield, Sigma, Sprout, TrendingDown, Zap, type LucideIcon } from 'lucide-react'
import type { Own, Place } from './figures'

export type CalcId = 'cable' | 'drop' | 'ring' | 'r' | 'zs' | 'fault' | 'earth' | 'power' | 'demand' | 'motor' | 'electrode' | 'fill' | 'led' | 'battery'

export interface CalcInfo {
  id: CalcId
  group: string
  label: string
  say: string
  also: string
  icon: LucideIcon
  /** The boxes that are cleared along with it, besides the ones about the circuit and its supply. */
  own: readonly (keyof (Place & Own))[]
  /** It goes by the circuit and the supply that the others go by. */
  shared?: boolean
}

export const CALCS: readonly CalcInfo[] = [
  { id: 'cable', group: 'Cables', label: 'Cable size', say: 'The smallest that will do, with its volt drop and Zs', also: 'csa mm2 current carrying capacity iz it rating factor grouping insulation ambient method twin and earth swa sub-main breaker', icon: Cable, own: [], shared: true },
  { id: 'drop', group: 'Cables', label: 'Volt drop and longest run', say: 'How far each size can go', also: 'voltage maximum length distance metres mv/a/m far', icon: TrendingDown, own: [], shared: true },
  { id: 'ring', group: 'Cables', label: 'Ring main', say: 'r1, rn and r2, and what each socket should read', also: 'ring final continuity end to end cross connected joined figure of eight spur sockets', icon: CircleDashed, own: ['r1', 'rn', 'r2'], shared: true },
  { id: 'r', group: 'Cables', label: 'R1+R2 and length', say: 'What a run should read, or how long it is from a reading', also: 'continuity resistance ohms wander lead temperature metres copper', icon: RulerDimensionLine, own: ['reads'], shared: true },
  { id: 'zs', group: 'Protection', label: 'Highest Zs', say: 'For any breaker or fuse, and by an RCD', also: 'maximum max earth fault loop impedance disconnection time 0.4 5 seconds 80 % measured mcb rcbo bs 88 3036 1362 60898', icon: Gauge, own: ['slow', 'zsAt'], shared: true },
  { id: 'fault', group: 'Protection', label: 'Fault current', say: 'At the far end of a cable', also: 'ipf pfc pscc pefc prospective short circuit ka breaking capacity', icon: Zap, own: [], shared: true },
  { id: 'earth', group: 'Protection', label: 'Earth size', say: 'The smallest cpc for a fault', also: 'adiabatic protective conductor k let-through i2t armour 543', icon: Shield, own: ['zsAt', 'secs', 'k'], shared: true },
  { id: 'power', group: 'Load', label: 'kW and amps', say: 'Either way round, one phase or three', also: 'kilowatts watts power current convert kva power factor ohms law', icon: ArrowLeftRight, own: [], shared: true },
  { id: 'demand', group: 'Load', label: 'Maximum demand', say: 'What a whole board comes to, with diversity', also: 'after diversity main supply fuse load total amps consumer unit', icon: Sigma, own: ['shop', 'loads', 'fuse'] },
  { id: 'motor', group: 'Load', label: 'Motor', say: 'Full-load and starting current, and the breaker to hold it', also: 'direct on line dol star delta soft start type c d inrush pump fan compressor', icon: Fan, own: ['motorKw', 'motorA', 'eff', 'motorPf', 'start', 'times', 'three', 'u0'] },
  { id: 'electrode', group: 'Earthing', label: 'Earth electrode', say: 'What a rod should come to, and three test readings', also: 'rod spike tt ra resistance soil ground 200 ohms fall of potential', icon: Sprout, own: ['readRod', 'soil', 'rod', 'thick', 'rods', 'apart', 'ra1', 'ra2', 'ra3', 'idnRod'] },
  { id: 'fill', group: 'Containment', label: 'Conduit and trunking', say: 'The size that takes your cables', also: 'fill capacity space factor 45 % 20 mm 25 mm bends singles', icon: Cylinder, own: ['trunk', 'hot', 'wires', 'between', 'bends'] },
  { id: 'led', group: 'Lighting', label: 'LED drivers', say: 'What goes on a driver, and how many on a breaker', also: 'inrush tape strip constant voltage transformer panel fittings trip lights', icon: LampCeiling, own: ['starts', 'ledW', 'ledN', 'ledShare', 'b16', 'ledA', 'ledCurve', 'ledRating'] },
  { id: 'battery', group: 'Lighting', label: 'Emergency-light battery', say: 'The amp-hours for three hours, or how long it lasts', also: 'ah backup standby autonomy duration', icon: BatteryCharging, own: ['lasts', 'emW', 'emV', 'emH', 'emEff', 'emSpare', 'emAh'] },
]
export const CALC = Object.fromEntries(CALCS.map((c) => [c.id, c])) as Record<CalcId, CalcInfo>
export const isCalc = (id: string | undefined): id is CalcId => CALCS.some((c) => c.id === id)
export const CALC_GROUPS: readonly string[] = [...new Set(CALCS.map((c) => c.group))]

const plain = (s: string) => s.toLowerCase().replace(/²/g, '2').replace(/voltage/g, 'volt')

/** The ones with every word that was typed somewhere in what they are called or are for, the ones called that first. */
export function findCalcs(typed: string): CalcInfo[] {
  const words = plain(typed).split(/\s+/).filter(Boolean)
  const called = (c: CalcInfo) => words.every((w) => plain(c.label).includes(w))
  const got = CALCS.filter((c) => words.every((w) => plain(`${c.label} ${c.say} ${c.also} ${c.group}`).includes(w)))
  return [...got.filter(called), ...got.filter((c) => !called(c))]
}
