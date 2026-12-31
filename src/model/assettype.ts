// Making one piece of equipment into another: it is as big as what it is now, and its back stays against its wall. It is kept apart from the
// rest of the register (assets.ts), which the first page waits for, and which has no need of the walls.

import { libOf } from './library'
import { shiftItem } from './notes'
import { ASSET_TYPE, isAutoCode, nextAssetCode } from './site'
import { resized } from './stand'
import type { Asset, Project } from './types'

/**
 * Change what an asset is. A name the app gave it follows, and so does a code
 * the app made; what was typed in by hand is left alone. `p` is the job as it
 * was before the change, for the codes already taken.
 */
export function setAssetType(p: Project, a: Asset, typeId: string) {
  const t = ASSET_TYPE[typeId]
  if (!t) return
  const thing = libOf(p, a.lib)
  const named = !a.kind || a.name === ASSET_TYPE[a.kind]?.label || a.name === thing?.name || /^New .* asset$/.test(a.name)
  // it is as big as what it is now, unless somebody has said how big it is
  const own = !a.lib ? ASSET_TYPE[a.kind ?? ''] : thing?.spec.t === 'model' ? thing.spec : undefined
  if (own && own.w === a.w && own.d === a.d && own.ht === a.ht) {
    const l = p.buildings.find((b) => b.id === a.buildingId)?.levels.find((x) => x.id === a.levelId)
    if (l && !a.pointId && !a.boardId) shiftItem(p, 'asset', a, resized(l, a, t))
    Object.assign(a, { w: t.w, d: t.d, ht: t.ht })
  }
  if (a.lib) a.front = true
  // it is not what it was in the library any more, nor does it look like it
  for (const k of ['lib', 'plain', 'tints', 'elec'] as const) delete a[k]
  a.kind = t.id
  a.category = t.category
  if (named) a.name = t.label
  if (isAutoCode(a.tag)) a.tag = nextAssetCode(p, a.buildingId, t.code, a.id)
}
