// a building out of the app's own 3D: every mesh with its paint and storey, every cable's exact route, every fitting's place.
// Written as geo/<name>.json with a .bin beside it.   node buildings.mjs <house|site|office>
import { mkdirSync, writeFileSync } from 'node:fs'
import { start } from './film.mjs'
const [kind] = process.argv.slice(2), out = `${process.env.FILMS}/geo/${kind}`
mkdirSync(`${process.env.FILMS}/geo`, { recursive: true })
const p = await start({ w: 1440, h: 860, scale: 1, touch: false, film: kind })
await p.S(async (S, k) => { await (k === 'house' ? S.getState().createProject('x', true, 'house') : S.getState().createProject('x', 'site')) }, kind)
await p.ui({ tab: 'model', mode: '3d', panel: 'none', explorer: false, selection: null }); await p.layers({ allLevels: true, roof: true, labels: false, xray: false, obs: false, structure: false, ceilings: true })
await p.come(() => !!window.__viewer?.scenery); await p.run(6000, 100)
const got = await p.wait(async () => { try {
  const v = window.__viewer, sc = v.scenery, P = sc.paint
  const names = new Map()
  for (const [k, x] of Object.entries(P)) { if (x?.isMaterial) names.set(x, k); else if (x instanceof Map) for (const [n, m] of x) names.set(m, `floor.${n}`); else if (x && typeof x === 'object') for (const [n, m] of Object.entries(x)) if (m?.isMaterial) names.set(m, `${k}.${n}`) }
  const chunks = [], meshes = []; let at = 0
  const put = (arr) => { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); const r = [at, arr.length]; chunks.push(u); at += u.length; const pad = (4 - (at % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); at += pad } return r }
  const floats = (a, n) => { const f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) f[i * n + j] = a.getComponent(i, j); return f }
  const add = (o, tag) => o.traverse((m) => {
    if (!m.isMesh || !m.geometry?.attributes?.position) return
    const g = m.geometry, a = g.attributes, mat = [m.material].flat()[0]
    m.updateWorldMatrix(true, false)
    const each = m.isInstancedMesh ? m.count : 1
    for (let k = 0; k < Math.min(each, 4000); k++) {
      const M = m.matrixWorld.clone(); if (m.isInstancedMesh) { const q = m.matrixWorld.clone(); m.getMatrixAt(k, q); M.multiply(q) }
      const x = { ...tag, paint: names.get(mat) ?? mat.name ?? '?', type: mat.type, colour: mat.color?.getHexString(), opacity: mat.opacity, clear: mat.transparent, map: mat.map?.image ? [mat.map.image.width, mat.map.repeat.x, mat.map.repeat.y] : null, matrix: M.elements.slice() }
      if (k && x) Object.assign(x, { same: true, pos: meshes.at(-1).pos, uv: meshes.at(-1).uv, col: meshes.at(-1).col, glow: meshes.at(-1).glow, idx: meshes.at(-1).idx })
      else {
        x.pos = put(floats(a.position, 3)); if (a.uv) x.uv = put(floats(a.uv, 2)); if (a.color) x.col = put(floats(a.color, a.color.itemSize)); x.colN = a.color?.itemSize; if (a.glow) x.glow = put(floats(a.glow, 3))
        const n = g.index ? g.index.count : a.position.count, idx = new Uint32Array(n), r = g.drawRange; for (let i = 0; i < n; i++) idx[i] = g.index ? g.index.getX(i) : i
        x.idx = put(idx.slice(r.start, Math.min(n, r.start + (r.count === Infinity ? n : r.count))))
      }
      meshes.push(x)
    }
  })
  for (const s of sc.stands.values()) {
    const b = s.of.name
    s.built.storeys.forEach((l, i) => { const sets = { floor: l.floors, ceiling: l.ceiling, under: l.under, shade: l.shade, close: l.close }; const kindOf = (o) => { for (const [k, list] of Object.entries(sets)) for (const q of list) { let z = o; while (z) { if (z === q) return k; z = z.parent } } return 'shell' }
      l.group.traverse((m) => { if (m.isMesh) { const kids = m.children; m.children = []; add(m, { b, storey: i, part: kindOf(m) }); m.children = kids } }) })
    if (s.built.roof) add(s.built.roof, { b, storey: 99, part: 'roof' })
  }
  for (const [id, f] of sc.fits) { let b = '', st = 0; for (const s of sc.stands.values()) s.built.storeys.forEach((l, i) => { if (l.id === id) { b = s.of.name; st = i } }); add(f.fitted.group, { b, storey: st, part: 'things' }) }
  add(v.garden, { b: 'garden', storey: 0, part: 'garden' }); add(v.roads, { b: 'roads', storey: 0, part: 'roads' })
  const q = sc.p, circuits = new Map(q.circuits.map((c, i) => [c.id, [c, i]])), cables = []
  for (const c of q.cables) { const [ci, i] = circuits.get(c.circuitId) ?? []; if (!ci) continue; const path = sc.cableRun(c, ci, i); if (path) cables.push({ id: c.id, circuit: ci.name, way: ci.way, colour: ci.color, path: path.map((x) => x && [x.x, x.y, x.z]) }) }
  const spots = []
  for (const x of [...q.points.map((x) => ({ ...x, is: 'point' })), ...q.boards.map((x) => ({ ...x, is: 'board' })), ...q.assets.map((x) => ({ ...x, is: 'asset' }))]) { const b = q.buildings.find((y) => y.id === x.buildingId), l = b?.levels.find((y) => y.id === x.levelId); if (!l) continue; const c = Math.cos(b.rotation ?? 0), s = Math.sin(b.rotation ?? 0); spots.push({ id: x.id, is: x.is, kind: x.kind ?? x.type, name: x.name, circuit: circuits.get(x.circuitId)?.[0].name, b: b.name, storey: b.levels.indexOf(l), at: [b.origin.x + x.x * c - x.y * s, l.elevation + x.h, b.origin.y + x.x * s + x.y * c], angle: x.angle }) }
  const rooms = q.buildings.flatMap((b) => b.levels.flatMap((l, i) => (l.rooms ?? []).map((r) => ({ b: b.name, origin: [b.origin.x, b.origin.y], rot: b.rotation ?? 0, storey: i, up: l.elevation, high: l.height, name: r.name, type: r.type, poly: r.polygon ?? r.poly }))))
  const openings = q.buildings.flatMap((b) => b.levels.flatMap((l, i) => (l.openings ?? []).map((r) => ({ b: b.name, storey: i, up: l.elevation, ...r }))))
  const all = new Uint8Array(at); let n = 0; for (const u of chunks) { all.set(u, n); n += u.length }
  let s = ''; for (let i = 0; i < all.length; i += 32768) s += String.fromCharCode(...all.subarray(i, i + 32768))
  return { bin: btoa(s), json: { meshes, cables, spots, rooms, openings, buildings: q.buildings.map((b) => ({ name: b.name, origin: b.origin, rotation: b.rotation, finish: b.finish, levels: b.levels.map((l) => ({ name: l.name, elevation: l.elevation, height: l.height })) })), garden: q.garden ?? q.ground ?? null } }
} catch (e) { return { err: String(e.stack ?? e).slice(0, 900) } } })
if (got.err) console.log(got.err)
else {
  writeFileSync(out + '.bin', Buffer.from(got.bin, 'base64')); writeFileSync(out + '.json', JSON.stringify(got.json))
  const j = got.json, by = {}; for (const m of j.meshes) { const k = `${m.part}/${m.paint}`; by[k] = (by[k] ?? 0) + 1 }
  console.log(JSON.stringify(by)); console.log('cables', j.cables.length, 'spots', j.spots.length, 'rooms', j.rooms.length, 'openings', j.openings.length)
}
console.log(p.errors.slice(0, 4)); await p.close()
