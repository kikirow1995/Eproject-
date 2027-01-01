// What the figures of a portable appliance test come to, by the limits of the 5th Edition of the IET Code of Practice for In-service
// Inspection and Testing of Electrical Equipment: the ones that are printed on the certificate. It says what the figures say, and no more.
// Whoever is holding the thing says whether it passes. What is only usual for such a thing is asked about, and nothing fails by it.

import type { Elec, PatRecord } from '../model/types'
import { isOpen, readingText } from './bs7671'

/** The earth wire of a flexible lead by its size, mΩ for each metre at 20 °C (BS EN 60228, class 5). */
export const FLEX: Record<number, number> = { 0.5: 39, 0.75: 26, 1: 19.5, 1.25: 15.6, 1.5: 13.3, 2.5: 7.98, 4: 4.95 }
/** An earth that no lead of an ordinary length accounts for, Ω. */
const FAR_OUT = 1
/** What heats or cooks at this many watts and over takes up damp in its elements, and is let off with this much insulation, MΩ. */
const HEATER = { watts: 3000, ir: 0.3 }

export interface PatLimits {
  /** The most that its earth may read, Ω: a tenth of an ohm, and the earth wire of its own lead where that is known. Nothing, where it has no earth. */
  earth?: number
  /** How much of that is its lead. */
  lead?: number
  /** The least that its insulation may read, MΩ. */
  ir: number
  /** The most that may leak, mA. */
  leak?: number
}

/** What it is held to. */
export function patLimits(cls: PatRecord['cls'], elec?: Pick<Elec, 'lead' | 'read'>): PatLimits {
  if (cls === 'III') return { ir: 0.25 }
  if (cls === 'II') return { ir: 2, leak: 5 }
  const { m, csa } = elec?.read?.lead ? (elec.lead ?? {}) : {}
  const lead = m && csa && FLEX[csa] ? (m * FLEX[csa]) / 1000 : undefined
  return { earth: 0.1 + (lead ?? 0), lead, ir: 1, leak: 5 }
}

export interface PatSays {
  /** Nothing: there is nothing to go by yet, or it turns on something that nobody has said. */
  says?: 'pass' | 'fail'
  /** What is against it, each in a few words. */
  why: string[]
  /** What would settle it, or is still to be read. */
  ask?: string
  /** What is worth a look, and is no reason to fail it. */
  look?: string
  /** Which of its figures are against it, and which are in question. */
  marks: Partial<Record<'earth' | 'ir' | 'fuse', 'bad' | 'warn'>>
}

const ohm = (n: number) => (isOpen(n) ? 'open' : `${Number(n.toFixed(2))} Ω`)

/** What the figures and the look over it come to. `elec`: what is known of it, and how much of that was read off its plate. */
export function judgePat(r: Partial<Omit<PatRecord, 'cls'>> & Pick<PatRecord, 'cls'>, elec?: Elec): PatSays {
  const most = patLimits(r.cls, elec)
  const why: string[] = []
  const ask: string[] = []
  const marks: PatSays['marks'] = {}
  let look: string | undefined
  if (r.visual === false) why.push('It did not look right')
  if (r.plug === false) why.push('The plug is not right')
  if (r.lead === false) why.push('The lead is not right')
  if (r.polarity === false) why.push('Its polarity is wrong')
  if (r.works === false) why.push('It does not work as it should')
  const fuse = Number(r.fuse)
  if (elec?.fuse && fuse > elec.fuse) {
    marks.fuse = elec.read?.fuse ? 'bad' : 'warn'
    if (elec.read?.fuse) why.push(`${fuse} A fuse, and it needs ${elec.fuse} A`)
    else look = `${fuse} A fuse: ${elec.fuse} A is usual for one of these. Check its plate`
  }
  if (most.earth !== undefined && r.earthOhm !== undefined && r.earthOhm > most.earth + 0.0049) {
    // a long lead may well account for it: how long it is settles that
    const long = most.lead === undefined && r.earthOhm <= FAR_OUT
    marks.earth = long ? 'warn' : 'bad'
    if (long) ask.push('How long is its lead, and what size?')
    else why.push(`Earth ${ohm(r.earthOhm)}, and ${ohm(most.earth)} is the most`)
  }
  if (r.irMOhm !== undefined && r.irMOhm < most.ir) {
    const damp = r.cls === 'I' && r.irMOhm >= HEATER.ir
    const heater = damp && (elec?.watts ?? 0) >= HEATER.watts
    marks.ir = heater ? 'warn' : 'bad'
    const has = `Insulation ${readingText('ir', r.irMOhm)} MΩ`
    if (heater) ask.push(`${has} is enough only for something that heats or cooks, at 3 kW or more`)
    else why.push(`${has}, and ${most.ir} MΩ is the least${damp && !elec?.read?.watts ? ' but for a heater of 3 kW' : ''}`)
  }
  if (most.leak !== undefined && r.leakMa !== undefined && r.leakMa > most.leak) why.push(`${r.leakMa} mA leaks, and ${most.leak} mA is the most`)
  if (why.length) return { says: 'fail', why, look, marks }
  if (ask.length) return { why, ask: ask.join('. '), look, marks }
  const read = r.earthOhm !== undefined || r.irMOhm !== undefined || r.leakMa !== undefined
  return { says: read ? 'pass' : undefined, why, ask: r.cls === 'I' && r.earthOhm === undefined && read ? 'It is class I, and has no earth reading yet' : undefined, look, marks }
}
