// A circuit of the job as a line of a schedule, the way it goes on to its certificate: so what looks out of place in one does in the
// other, by the same figures, and a certificate can see whether the job still reads what is on it.

import { INVERTERS, isCharger, oncePer, pointsOf, r1r2Read, type CircuitResult } from '../elec/calc'
import type { Line } from '../elec/odd'
import type { Project } from '../model/types'
import { circuitRow, ipfAt, zeAt } from './gives'
import { lineOf } from './looks'
import { reading } from './schema'

export const lineOn = oncePer((p: Project, r: CircuitResult): Line => {
  const c = r.circuit
  const x = lineOf(circuitRow(p, c), { c, p, zdb: reading(zeAt(p, r.board)), ipf: r.board && reading(ipfAt(p, r.board)), tt: p.supply.earthing === 'TT', boardIdn: r.board?.mainType === 'rcd' ? r.board.mainIdn : undefined })
  const pts = pointsOf(p, c.id)
  return { ...x, dc: pts.length ? x.dc || pts.some((q) => isCharger(q.kind) || INVERTERS.has(q.kind)) : x.dc, ...(r.lengthSource === 'model' && !r.loose ? { drawn: r1r2Read(r) } : {}) }
})
