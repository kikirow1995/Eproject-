// Certificates made in another app, turned into ones here. What is in easycert.fixture.json is two of its forms as they are
// drawn, box for box, with a made-up company, client and job on them.

import { describe, expect, it } from 'vitest'
import { defaultSettings } from '../model/store'
import { newProject } from '../model/ops'
import { pictureIds } from '../model/photos'
import type { CertFrom, Certificate, Project } from '../model/types'
import { followCert } from './both'
import { cameAs, detailsIn, fillWith, onlyThePdf } from './convert'
import { nextDue } from './due'
import { copyEasyCert, dayOf, isAnother, isEasyCert, type Copied, type Sheet } from './easycert'
import kept from './easycert.fixture.json'
import { formOf } from './forms'
import { frontOf } from './front'
import { amendCert, copyCert, issuer } from './life'
import { certLines } from './lines'
import { duplicateNumbers, isDuplicate, nextNumber } from './numbering'
import { buildPdf } from './pdf'
import { allItems, boards, chkKey, numbered, observations, sigKey, type FormDef } from './schema'

type Raw = { w: number; h: number; words: (string | number)[][]; boxes: number[][]; pics: number[][] }[]
/** The pages as the PDF reader gives them. `change`: something else in them. */
const pages = (which: 'eicr' | 'eic', change: (s: string) => string = (s) => s): Sheet[] =>
  (structuredClone(kept[which]) as unknown as Raw).map((p, n) => ({
    w: p.w,
    h: p.h,
    words: p.words.map(([s, x, y, w, size, how = 0]) => ({ s: change(String(s)), x: +x, y: +y, w: +w, size: +size, ...(+how & 1 ? { tick: true as const } : {}), ...(+how & 2 ? { up: true as const } : {}) })),
    boxes: p.boxes.map(([x, y, w, h, blue, line]) => ({ x, y, w, h, fill: blue ? '#0080ff' : '#ffffff', ...(line ? { line: true as const } : {}) })) as Sheet['boxes'],
    // the same signature each time, and a photo
    pics: p.pics.map(([x, y, w, h]) => ({ x, y, w, h, get: async () => ({ data: h < 40 ? 'signature' : `photo ${n}` }) })),
  }))
const words = (s: Sheet[]) => s.map((p) => p.words)
const read = async (which: 'eicr' | 'eic', change?: (s: string) => string): Promise<Copied> => (await copyEasyCert(pages(which, change)))!

const PDF: CertFrom['pdf'] = { id: 'pdf-1', name: 'old one.pdf', pages: 10, size: 1000, mark: 'mark' }
const s = { ...defaultSettings(), company: { ...defaultSettings().company, name: 'As it is called now', logo: 'data:image/png;base64,AAAA' } }
/** One of them on a job, as it is once it has been brought in. */
function brought(x: Copied, change: Partial<ReturnType<typeof detailsIn>> = {}): { p: Project; c: Certificate } {
  const c = { id: 'c1', created: '2026-01-01T00:00:00Z', updated: '2026-01-01T00:00:00Z' } as Certificate
  fillWith(c, x, { ...detailsIn(x), ...change }, PDF, x.photos.map((q, i) => ({ id: `photo-${i}`, item: 0, caption: q.caption })), s)
  return { p: { ...newProject('Old work'), only: 'certs', certificates: [c] }, c }
}
const printed = async (c: Certificate, p: Project): Promise<string[]> => {
  // there is nothing here to draw a picture with
  c.snapshot!.company.logo = ''
  const doc = await buildPdf(c, formOf(c) as FormDef, p, s)
  return (doc.internal.pages as unknown as (string[] | undefined)[]).slice(1).map((x) => [...(x ?? []).join('\n').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\([()\\])/g, '$1')).join(' '))
}

describe('a certificate made in EasyCert', () => {
  it('is known for what it is, and nothing else is', () => {
    expect(isEasyCert(words(pages('eicr')))).toBe(true)
    expect(isEasyCert(words(pages('eic')))).toBe(true)
    expect(isEasyCert([[{ s: 'Electrical Installation Certificate' }, { s: 'Certificate Number:' }]])).toBe(false)
    expect(isEasyCert([[{ s: 'Tysoft EasyCert' }, { s: 'Minor Electrical Installation Works Certificate' }]])).toBe(false)
    expect(isEasyCert([])).toBe(false)
  })

  it('has every box of a condition report read', async () => {
    const x = await read('eicr')
    expect(x).toMatchObject({
      formId: 'eicr',
      number: '000100325001',
      issued: '2025-03-12',
      company: { name: 'Sample Electrics', address: '3 Trade Yard\nSampleton', postcode: 'ZZ99ZZ', phone: '01632 960101' },
      from: { app: 'Tysoft EasyCert', standard: 'BS 7671:2018 (IET Wiring Regulations) as amended to 2024', title: 'Electrical Installation Condition Report – up to 100 A supply' },
      photos: [{ caption: 'Camera Roll' }],
      see: ['The installation address was left empty on it, so the client’s is used.'],
      data: {
        clientName: 'Pat',
        siteAddress: '7 Example Terrace, Sampleton, ZZ12AB',
        reason: 'On request',
        inspDateFrom: '2025-03-12',
        wiringAge: '30+',
        alterations: 'Yes',
        alterationsAge: '10',
        recordsAvailable: 'N/A',
        agreedLimitations: 'Cables in walls, above ceilings, under floors not inspected. Accessories above 3m limited tests only. LN-E for IR only to protect circuits',
        overall: 'SATISFACTORY',
        nextInspectionDate: '5 Years',
        generalCondition: 'Good condition',
        earthing: 'TT',
        liveConductors: '1-phase, 2-wire',
        meansEarthing: 'Installation earth electrode',
        electrodeType: 'Earth Rod',
        electrodeLocation: 'Out front',
        electrodeRa: '21.40',
        ze: '21.40',
        ipf: '0.005',
        mainBs: '60947-3 Isolator',
        mainFuse: '',
        bondWater: true,
        bondOil: 'N/A',
        instMft: 'T000001',
        [sigKey('inspector', 'name')]: 'Sam Sample',
        [sigKey('inspector', 'date')]: '2025-03-12',
        // the schedule was signed on another day
        [sigKey('insp', 'date')]: '2025-03-11',
      },
    })
    expect(x.data.also).toBeUndefined()
    const [b, ...others] = boards(x.data)
    expect(others).toEqual([])
    expect(b.f).toMatchObject({ name: 'DB 1 (maker)', location: 'Front', suppliedFrom: 'Mains', polarity: 'Yes', phaseSeq: 'Yes', zdb: '21.40', spdType: 'N/A', spdStatus: 'N/A' })
    // over two pages, and in order
    expect(b.circuits.map((r) => r.no)).toEqual(Array.from({ length: 14 }, (_, i) => `${i + 1}`))
    expect(b.circuits[7]).toEqual({ no: '8', desc: 'Sockets - Up', wiring: 'A', method: 'C', points: '6', live: '2.5', cpc: '1.5', maxT: '0.4', bs: '60898', type: 'B', rating: '32', ka: '6', maxZs: '1.37', rcdBs: '61008', rcdType: 'AC', rcdIdn: '30', rcdRating: '80', r1: '0.17', rn: '0.17', r2: '0.28', r1r2: '0.17', r2only: 'N/A', irV: '500', irLL: 'LIM', irLE: '>999', pol: '✓', zs: '43.23', rcdMs: '27.9', rcdBtn: '✓', afdd: 'N/A' })
    expect(b.circuits[1]).toEqual({ no: '2', desc: 'Spare' })
  })

  it('has its inspection and its observations kept in its own order, under its own numbers', async () => {
    const { c } = brought(await read('eicr'))
    const form = formOf(c)!
    const list = form.sections.find((x) => x.kind === 'checklist')!
    const items = allItems(list as never, c.data)
    const said = (as: string) => items.filter((i) => !i.head && !i.note && (i.as ?? i.no) === as).map((i) => c.data[chkKey('insp', i.no)])
    expect(['1.1.1', '3.2', '4.4', '4.11', '5.12.3', '5.17.4', '6.8', '8.2'].map((n) => said(n))).toEqual([['✓'], ['C3'], ['C3'], ['N/A'], ['LIM'], ['✓'], ['✓'], ['N/A']])
    // nothing was left without an outcome
    expect(items.filter((i) => !i.head && !i.note && !c.data[chkKey('insp', i.no)])).toEqual([])
    expect(numbered(observations(c.data)).map((x) => [x.says, x.o.code, x.o.item, x.o.board])).toEqual([['6', 'C3', '3.2', undefined], ['7', 'C3', '4.4', undefined], ['1', 'NOTE', '', 'DB 1 (MAKER) - FRONT'], ['2', 'NOTE', '', 'DB 1 (MAKER) - FRONT']])
    expect(frontOf(c).codes).toEqual({ C1: 0, C2: 0, C3: 2, FI: 0 })
  })

  it('has every box of an installation certificate read', async () => {
    const x = await read('eic')
    expect(x).toMatchObject({
      formId: 'eic',
      number: '000200425001',
      issued: '2025-04-24',
      company: { name: 'Sample Electrics Ltd', registration: '100200300' },
      see: [],
      data: {
        clientName: 'Robin',
        siteAddress: 'Robin, 22 Example Road, Sampleton, ZZ34CD',
        workType: 'Addition and alteration to an existing installation',
        existingComments: '',
        departures: 'None',
        permittedExceptions: 'None',
        riskAssessment: 'N/A',
        nextInspection: '5 Years',
        maxDemand: '60',
        electrodeRa: '88.2',
        ...Object.fromEntries(['design', 'construction', 'inspection'].flatMap((r) => [[sigKey(r, 'name'), 'Sam Sample'], [sigKey(r, 'position'), 'Engineer'], [sigKey(r, 'date'), '2025-04-24']])),
      },
    })
    const [b] = boards(x.data)
    expect(b.f).toMatchObject({ name: 'DB-1 (fusebox) 6SP', ocpdBs: '1361 Fuse HBC', ocpdRating: '60', phases: '1', phaseSeq: 'N/A', spdType: 'T2', spdStatus: 'Operational' })
    expect(b.circuits.map((r) => r.no)).toEqual(Array.from({ length: 11 }, (_, i) => `${i + 1} L1`))
    expect(['1.0', '2.0', '13.0', '14.0'].map((n) => x.data[chkKey('insp', n)])).toEqual(['✓', 'N/A', 'N/A', 'N/A'])
  })

  it('goes by what is written and not by where: other answers are read as they are', async () => {
    const x = await read('eicr', (t) => ({ SATISFACTORY: 'UNSATISFACTORY', '5 Years': '12/03/2026', C3: 'C2', 'Good condition': '', '30+ ': '12' })[t] ?? t)
    expect(x.data).toMatchObject({ overall: 'UNSATISFACTORY', nextInspectionDate: '2026-03-12', generalCondition: '', wiringAge: '12' })
    expect(detailsIn(x)).toMatchObject({ result: 'bad', due: '2026-03-12' })
  })

  it('has every board read, each with its own circuits and whoever tested it', async () => {
    const all = pages('eic')
    const second = pages('eic', (t) => t.replace('DB-1 (fusebox) 6SP', 'DB-2 (garage)').replace('Sam Sample', 'Alex Other').replace('Cooker / Hob', 'Car charger'))[2]
    const x = (await copyEasyCert([...all.slice(0, 3), second]))!
    expect(boards(x.data).map((b) => [b.f.name, b.circuits.length, b.circuits[2].desc])).toEqual([['DB-1 (fusebox) 6SP', 11, 'Cooker / Hob'], ['DB-2 (garage)', 11, 'Car charger']])
    // only where it is not whoever signed the rest
    expect(boards(x.data).map((b) => b.f.byName)).toEqual([undefined, 'Alex Other'])
    const { p, c } = brought(x)
    const out = (await printed(c, p)).filter((t) => t.includes('TEST RESULTS'))
    expect(out.map((t) => [t.includes('Sam Sample'), t.includes('Alex Other')])).toEqual([[true, false], [false, true]])
  })

  it('is left alone where it is laid out in a way that is not known', async () => {
    // the columns of the circuits are somewhere else
    await expect(copyEasyCert(pages('eic', (t) => (/^Points served/i.test(t) ? 'Something else' : t)))).rejects.toThrow()
    // none of the headings are there
    const bare = pages('eic').map((p) => ({ ...p, boxes: p.boxes.filter((b) => b.fill !== '#0080ff') }))
    expect(await copyEasyCert(bare).catch(() => undefined)).toBeUndefined()
    expect(await copyEasyCert([])).toBeUndefined()
  })

  it('has its days read however they are written', () => {
    expect(['12/03/2025', '1/2/25', 'N/A', ''].map(dayOf)).toEqual(['2025-03-12', expect.any(String), 'N/A', ''])
  })
})

describe('once it is one of the certificates here', () => {
  it('is issued on the day it says, by who they were then, and is due when it says', async () => {
    const { p, c } = brought(await read('eicr'))
    expect(c).toMatchObject({ status: 'issued', issued: '2025-03-12', laid: 2, from: { app: 'Tysoft EasyCert', pdf: PDF } })
    expect(nextDue(c)).toBe('2030-03-12')
    expect(issuer(c, p, s)).toMatchObject({ name: 'Sample Electrics', phone: '01632 960101', logo: s.company.logo })
    expect(certLines(p)[0]).toMatchObject({ no: '000100325001', status: 'issued', due: '2030-03-12', result: 'ok', from: true })
    expect(formOf(c)).toMatchObject({ title: 'Electrical Installation Condition Report – up to 100 A supply', standard: 'BS 7671:2018 (IET Wiring Regulations) as amended to 2024' })
    // the original and the photos stay for as long as it does
    expect(pictureIds(p).sort()).toEqual(['pdf-1', 'photo-0'])
  })

  it('has what was put right on the way in, and nothing else changed', async () => {
    const x = await read('eic')
    const { c } = brought(x, { client: 'Robin Example', issued: '2025-04-25' })
    expect(c).toMatchObject({ issued: '2025-04-25', data: { clientName: 'Robin Example', siteAddress: x.data.siteAddress } })
    // the name in front of the address is not part of where it is
    expect(detailsIn(x).address).toBe('22 Example Road, Sampleton, ZZ34CD')
    expect(x.data.clientName).toBe('Robin')
  })

  it('has nothing to do with the numbers given out here, and takes nothing from the job', async () => {
    const { p, c } = brought(await read('eic'))
    expect(nextNumber('EIC', p.certificates, 1).number).toBe('EIC-0001')
    expect(isDuplicate(c, duplicateNumbers([...p.certificates, { ...c, id: 'c2' }]))).toBe(false)
    const was = structuredClone(p)
    expect(followCert(p, {}, c)).toBeFalsy()
    expect(p).toEqual(was)
  })

  it('prints what the original says, all of it, and no box that the original never had', async () => {
    for (const which of ['eicr', 'eic'] as const) {
      const x = await read(which)
      const { p, c } = brought(x)
      const all = (await printed(c, p)).join(' ').replace(/\s+/g, ' ')
      const says = (v: unknown) => expect(all).toContain(String(v).split('\n')[0].slice(0, 40).trim())
      for (const [k, v] of Object.entries(x.data)) if (typeof v === 'string' && v && !/^(chk|sig|say):|Date|^inspDate/.test(k)) says(v)
      for (const b of boards(x.data)) for (const r of b.circuits) for (const [k, v] of Object.entries(r)) if (k !== 'pol' && k !== 'rcdBtn') says(v)
      for (const o of observations(x.data)) says(o.text.slice(0, 30))
      expect(all).toContain('Appendix 6 of BS 7671:2018+A2:2022')
      expect(all).toContain('the certificate made in Tysoft EasyCert')
      // nothing newer than it is
      expect(all).not.toContain('A4:2026')
    }
    const { p, c } = brought(await read('eicr'))
    expect((await printed(c, p)).join(' ')).not.toContain('Maximum demand')
    c.from!.quiet = true
    expect((await printed(c, p)).join(' ')).not.toContain('EasyCert')
  })

  it('goes on as one of the forms here when it is amended or another is started from it', async () => {
    const { p, c } = brought(await read('eicr'))
    const next = amendCert(p, c.id)!
    expect(next).toMatchObject({ status: 'draft', rev: 1, replaces: c.id, data: { clientName: 'Pat', overall: 'SATISFACTORY' } })
    expect(next.from).toBeUndefined()
    expect(next.data['items:insp']).toBeUndefined()
    expect(observations(next.data).map((o) => [o.n, o.board, o.where])).toEqual([[undefined, undefined, ''], [undefined, undefined, ''], [undefined, undefined, 'DB 1 (MAKER) - FRONT'], [undefined, undefined, 'DB 1 (MAKER) - FRONT']])
    // the one it is of is as it was
    expect(c.data['items:insp']).toBeDefined()
    const another = copyCert(c, formOf(next)!, { details: true, schedule: true, results: false, obs: false }, p, s)
    expect(boards(another.data)[0].circuits[7]).toMatchObject({ desc: 'Sockets - Up', rating: '32', zs: '' })
    expect(another.data.nextInspectionDate).toBeUndefined()
    expect(another.data[sigKey('inspector', 'signature')]).toBeUndefined()
  })

  it('can go back to being the PDF', async () => {
    const { p, c } = brought(await read('eicr'))
    onlyThePdf(c)
    expect(c).toMatchObject({ formId: 'eicr', number: '000100325001', issued: '2025-03-12', file: { id: 'pdf-1', mark: 'mark', by: 'Sample Electrics', due: '2030-03-12', result: 'ok' }, data: { clientName: 'Pat', siteAddress: '7 Example Terrace, Sampleton, ZZ12AB' } })
    expect([c.from, c.snapshot, c.photos, c.laid]).toEqual([undefined, undefined, undefined, undefined])
    expect(certLines(p)[0]).toMatchObject({ file: true, by: 'Sample Electrics', due: '2030-03-12' })
    expect(cameAs({ ...c.file!, id: 'later', was: 'pdf-1' })).toEqual(PDF)
  })
})

describe('a PDF chosen by hand for one that has lost its own', () => {
  it('is of another certificate only where both have a number of theirs, and it is not the same one', () => {
    expect(isAnother('000200425001', '000200425002')).toBe(true)
    expect(isAnother(' 000200425001', '000200425001 ')).toBe(false)
    // called something else when it was filed, or nothing at all
    expect(isAnother('EIC-0012', '000200425002')).toBe(false)
    expect(isAnother('', '000200425002')).toBe(false)
  })
})
