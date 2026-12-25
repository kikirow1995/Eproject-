// What the supply comes in on, held to the tables: the tails to the main fuse, the earthing conductor to the tails, and the
// main bonding to both. Only what somebody has put in is looked at, never what a new job starts with.

import { saidOf } from '../model/supply'
import type { Supply } from '../model/types'
import { CABLE_TYPE, table547, tabulatedIt } from './bs7671'
import type { Issue } from './calc'

const TAILS = 'singles70'
/** The next size up that is made. */
const made = (csa: number) => CABLE_TYPE[TAILS].sizes.find((s) => s >= csa - 1e-6) ?? csa

/** Table 54.8 — the least main bonding on a PME supply, by the size of its neutral, mm² of copper. */
export const table548 = (neutral: number): number => (neutral <= 35 ? 10 : neutral <= 50 ? 16 : neutral <= 95 ? 25 : neutral <= 150 ? 35 : 50)

export function intakeIssues(s: Supply): Issue[] {
  const out: Issue[] = []
  const has = (k: Parameters<typeof saidOf>[1]) => saidOf(s, k)
  const tails = has('tailsCsa') ? s.tailsCsa : undefined
  const pme = s.earthing === 'TN-C-S (PME)'
  // an earth of the supplier's. On an electrode the sizes go by what the RCD lets by, and the other two are for whoever designed them
  const theirs = pme || s.earthing === 'TN-S' || s.earthing === 'TN-C-S (PNB)'

  if (tails && has('fuse')) {
    const carries = (csa: number) => tabulatedIt(TAILS, 'C', csa, s.phases)
    const it = carries(tails)
    if (it !== undefined && it < s.fuseRating) {
      const will = CABLE_TYPE[TAILS].sizes.find((x) => (carries(x) ?? 0) >= s.fuseRating)
      out.push({ code: 'tails', level: 'warn', text: `${tails} mm² tails carry about ${Math.round(it)} A clipped to the wall, and the main fuse is ${s.fuseRating} A.${will ? ` ${will} mm² would do.` : ''}`, reg: '433.1.1' })
    }
  }
  if (!has('earthing')) return out

  const earth = tails && theirs ? made(table547(tails)) : undefined
  if (earth && has('earthCsa') && s.earthCsa < earth)
    out.push({ code: 'earth', level: 'warn', text: `The earthing conductor is ${s.earthCsa} mm². With ${tails} mm² tails Table 54.7 asks for ${earth} mm², unless a smaller one has been worked out.`, reg: '543.1.1' })

  if (has('bondCsa') && (theirs || s.earthing === 'TT')) {
    const least = pme ? table548(tails ?? 0) : Math.min(25, Math.max(6, made((earth ?? 0) / 2)))
    if (s.bondCsa < least)
      out.push({
        code: 'bond',
        level: 'warn',
        text: pme
          ? `The main bonding is ${s.bondCsa} mm². On a PME supply Table 54.8 asks for at least ${least} mm², and the distributor may want more.`
          : `The main bonding is ${s.bondCsa} mm². It has to be ${earth && least > 6 ? `half of the ${earth} mm² earthing conductor or more: ${least} mm²` : `at least ${least} mm²`}.`,
        reg: '544.1.1',
      })
  }
  return out
}
