// The made-up site for the developers' film: Orchard Rise, eight plots, part-way through or handed over.
import { start } from './film.mjs'
import { COMPANY } from './trade.mjs'
/** Puts the made-up company, a believable log, the register and the certificates on the site that is open. */
export async function fit(p, { done = false } = {}) {
  await p.S((S, c) => S.setState((s) => ({ settings: { ...s.settings, company: { ...s.settings.company, ...c } } })), COMPANY)
  return p.wait(async (done) => {
    const { useStore } = await import('/src/model/store.ts'), S = useStore, { newCertificate } = await import('/src/certs/autofill.ts'), { measuredAll, quickFixes } = await import('/src/certs/check.ts'), { FORM } = await import('/src/certs/forms.ts'), { issueCert } = await import('/src/certs/life.ts'), { allItems, OPTIONAL_ROLES, sigKey, chkKey } = await import('/src/certs/schema.ts'), { fillReadings } = await import('/src/model/demo.ts'), firm = await import('/src/tour/firm.ts')
    const iso = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
    S.getState().mutate((d) => {
      const pr = d.progress, days = []; const now = pr.days[0]
      // worked at since the middle of October, five days a week, so many men
      let n = 70, k = 0; const all = pr.stages.reduce((a, s) => a + s.weight, 0), end = pr.stages.reduce((a, s) => a + s.weight * s.done, 0) / all
      const list = []; for (; n >= 1; n--) { const w = new Date(iso(-n)).getDay(); if (w && w < 6) list.push(iso(-n)) }
      list.forEach((date, i) => days.push({ ...now, id: 'log' + i, date, engineer: i % 3 ? 'Alex Carter' : 'Robin Shaw', hours: 16, people: 2, notes: '', holdUps: '', overall: Math.round(end * ((i + 1) / list.length) ** 0.92 * 10) / 10, gain: Math.round((end * ((i + 1) / list.length) ** 0.92 - end * (i / list.length) ** 0.92) * 10) / 10 }))
      pr.start = list[0]; pr.days = now ? days.reverse() : []; pr.due = iso(49)
      if (done) for (const s of pr.stages) s.done = 100
    })
    S.getState().mutate((d) => { for (const b of d.buildings) if (b.name === 'Garden') b.name = 'Site grounds' })
    if (!done) return Object.keys(S.getState().project.progress.days[0] ?? {})
    S.getState().mutate((d) => { fillReadings(d) })
    const st = S.getState(), p = structuredClone(st.project), form = FORM.eic, signed = (firm.madeFirm().jobs.orchard.certificates[0].data), sig = Object.entries(signed).find(([k, v]) => typeof v === 'string' && v.startsWith('data:image'))[1], out = []
    p.buildings.filter((b) => b.name.startsWith('Plot')).forEach((b, i) => {
      const boards = p.boards.filter((x) => x.buildingId === b.id).map((x) => x.id), ids = p.circuits.filter((c) => boards.includes(c.boardId)).map((c) => c.id), on = iso(-30 + i * 3), c = newCertificate('eic', p, st.settings, { scope: ids }), D = c.data
      Object.assign(D, measuredAll(D), { polaritySupply: 'Yes', bondWater: true, bondGas: true, clientName: p.client.name, clientAddress: `${p.client.address}\n${p.client.postcode}`, siteAddress: `${b.name}, Orchard Rise\nWestbury\nBA13 4XY`, workType: 'New installation', extent: `New installation at ${b.name}`, nextInspection: '10 years' })
      for (const sec of form.sections) { if (sec.kind === 'checklist') for (const q of allItems(sec, D)) D[chkKey(sec.id, q.no)] ??= '✓'; if (sec.kind === 'signatures') for (const r of sec.roles) if (!OPTIONAL_ROLES.has(r.id)) Object.assign(D, { [sigKey(r.id, 'name')]: 'Alex Carter', [sigKey(r.id, 'position')]: 'Electrician', [sigKey(r.id, 'date')]: on, [sigKey(r.id, 'signature')]: sig }) }
      Object.assign(D, quickFixes(form, c, p, on).data); p.certificates.push(c); issueCert(p, c.id, st.settings, form, [], on); out.push([b.name, ids.length, c.status ?? '', c.number ?? D.certNumber ?? ''])
    })
    S.getState().mutate((d) => { d.certificates = p.certificates; })
    return out
  }, done)
}
export async function site(o = {}, how = {}) {
  const p = await start({ w: 1200, h: 750, scale: 2, touch: false, film: 'site', ...o })
  await p.S(async (S) => { await S.getState().createProject('Orchard Rise', 'site') }); await p.run(700, 50)
  p.made = await fit(p, how); await p.run(300, 50)
  if (how.done) {
    // everything on the drawing that is looked after, put on the register with the app's own button
    await p.ui({ screen: 'project', tab: 'assets', panel: 'none', explorer: false }); await p.run(500, 50); await p.click('~Put all'); await p.run(600, 50)
    await p.S((S) => S.getState().mutate((d) => { const iso = (n) => { const x = new Date(); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10) }
      for (const a of d.assets) { const plot = d.buildings.findIndex((b) => b.id === a.buildingId), on = -36 + plot * 3; const yrs = /alarm/i.test(a.name) ? 1 : /charger/i.test(a.name) ? 1 : /column/i.test(a.name) ? 5 : 10; Object.assign(a, { installed: iso(on), nextDue: iso(on + Math.round(yrs * 365.25)), condition: 'good', lastTest: iso(on), tag: a.tag.replace(/^B0?1-/, 'P1-'), make: 'Oakfield', model: /consumer/i.test(a.name) ? '14-way metal board' : /heat/i.test(a.name) ? 'mains heat alarm, linked' : /alarm/i.test(a.name) ? 'mains smoke alarm, linked' : /charge/i.test(a.name) ? '7 kW charge point' : /column|lamp|post/i.test(a.name) ? 'LED column, 6 m' : 'steel pillar, 100 A' }) } }))
    await p.run(300, 50)
  }
  await p.S((S) => S.getState().setUi({ viewAs: true, screen: 'project', panel: 'none', explorer: false })); await p.run(400, 50)
  return p
}
