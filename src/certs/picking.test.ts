import { describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { defaultSettings } from '../model/store'
import type { CertLine, CertTemplate } from '../model/types'
import { newCertificate } from './autofill'
import { FORM_CATEGORIES, pickId, pickName, pickOf, PICKS } from './forms'
import { CERT_KINDS } from './kinds'
import { isSheet } from './names'
import { asLast, findPicks, givenBy, NEEDS, pageName, picksIn, USUAL, usedLately, whatFor, WORK, workOf, type PageId } from './picking'

const line = (formId: string, updated: string, more: Partial<CertLine> = {}): CertLine => ({ id: `${formId}-${updated}`, formId, no: '', status: 'issued', updated, ...more })
const template = (name: string, formId: string, variant?: string): CertTemplate => ({ id: name, name, formId, data: variant ? { variant } : {}, created: '', updated: '' })
const first = (typed: string, ...rest: [(readonly CertTemplate[])?, (readonly NonNullable<ReturnType<typeof pickOf>>[])?]) => {
  const hit = findPicks(typed, ...rest)[0]
  return hit?.t ? hit.t.name : hit && pickId(hit.f)
}
const all = (typed: string) => findPicks(typed).map((h) => pickId(h.f))

describe('one that starts from the one before', () => {
  const said = (pick: string, data: Record<string, unknown>) => {
    const c = newCertificate(pick, newProject('Mill Lane'), defaultSettings())
    Object.assign(c.data, data)
    return givenBy(c, pickOf(pick)!)
  }
  const lines = (n: number) => Array.from({ length: n }, (_, i) => ({ tag: String(i + 1), desc: 'Kettle' }))

  it('says how many things are listed: those that are looked at, and not the limits they are held to', () => {
    const limits = pickOf('pat')!.sections.flatMap((s) => (s.kind === 'table' && s.id === 'passLimits' ? s.starts! : []))
    expect(limits.length).toBeGreaterThan(0)
    expect(said('pat', { 'tbl:items': lines(60), 'tbl:passLimits': limits.map((r) => ({ ...r, classI: '3.5 mA' })) })).toBe('Its details, with the 60 items listed. No readings or results.')
    expect(said('pat', { 'tbl:items': lines(1) })).toBe('Its details, with the 1 item listed. No readings or results.')
    expect(said('pat', { 'tbl:passLimits': limits })).toBe('Its details. No readings or results.')
  })

  it('says how many boards and circuits there are, and nothing of what there is none of', () => {
    const circuits = [{ no: '1', desc: 'Lights' }, { no: '2', desc: 'Sockets' }]
    expect(said('eicr:rented', { boards: [{ id: 'a', f: { name: 'DB1' }, circuits }] })).toBe('Its details, with 1 board and 2 circuits. No readings or results.')
    expect(said('fire-service', { clientName: 'Sam Carter' })).toBe('Its details. No readings or results.')
  })
})

describe('the kinds of work they are chosen by', () => {
  it('has every category of the forms in one of them, and no category that there is not', () => {
    const of = WORK.flatMap((w) => w.of)
    expect(new Set(of).size).toBe(of.length)
    expect([...of].sort()).toEqual([...FORM_CATEGORIES].sort())
  })

  it('has every one that can be started in one of them, with the cuts of a form together and the one there is most of first', () => {
    expect(WORK.flatMap((w) => picksIn(w.id)).map(pickId).sort()).toEqual(PICKS.map(pickId).sort())
    expect(picksIn('wiring').slice(0, 7).map(pickName)).toEqual(['EIC, one signature', 'EIC', 'Minor Works', 'Minor Works, several', 'EICR', 'EICR, private rented', 'EICR, any installation'])
    // what most of the visits are for is at the top, however late in the life of a system it comes
    expect(picksIn('fire').slice(0, 3).map(pickId)).toEqual(['fire-service', 'fire-domestic', 'fire-domestic-service'])
    expect(picksIn('emergency')[0].id).toBe('el-monthly')
    expect(WORK.every((w) => picksIn(w.id).length > 0)).toBe(true)
  })

  it('can be asked for what goes in one drawer of the library', () => {
    expect(picksIn('drawer-eicr').map(pickId)).toEqual(['eicr', 'eicr:rented', 'eicr:full', 'visual'])
    expect(pageName('drawer-minor')).toBe('Minor Works')
    const drawers = CERT_KINDS.flatMap((k) => picksIn(`drawer-${k.id}` as PageId))
    expect(drawers.map(pickId).sort()).toEqual(PICKS.map(pickId).sort())
  })

  it('has names that stand two to a line on a phone, with a line under each', () => {
    for (const w of WORK) expect([w.name, w.name.length <= 16, w.say.length <= 20]).toEqual([w.name, true, true])
  })

  it('says of the extra sheets what they are for', () => {
    expect(picksIn('sheets').every((f) => isSheet(f.id))).toBe(true)
    expect(WORK.find((w) => w.id === 'sheets')?.note).toMatch(/on paper, or from another app/)
  })
})

describe('which one it should be, by what has been done', () => {
  it('goes to something that can be started, each time', () => {
    for (const n of NEEDS) expect([n.say, !!pickOf(n.pick)]).toEqual([n.say, true])
    expect(new Set(NEEDS.map((n) => n.pick)).size).toBe(NEEDS.length)
    expect(new Set(NEEDS.map((n) => n.say)).size).toBe(NEEDS.length)
  })

  it('reaches every category', () => {
    expect([...new Set(NEEDS.map((n) => pickOf(n.pick)!.category))].sort()).toEqual([...FORM_CATEGORIES].sort())
  })

  it('stands in the order of the kinds of work', () => {
    const at = NEEDS.map((n) => WORK.indexOf(workOf(pickOf(n.pick)!)!))
    expect(at).toEqual([...at].sort((a, b) => a - b))
  })

  it('sends each piece of work to the right one', () => {
    const to = Object.fromEntries(NEEDS.map((n) => [n.say, n.pick]))
    expect(to).toMatchObject({
      'Put in a new circuit or a new board': 'eic:one',
      'Added to a circuit that was there, or changed it': 'meiwc',
      'Tested the wiring of a rented home': 'eicr:rented',
      'Tested plugs and appliances': 'pat',
      'Monthly press of the emergency lights': 'el-monthly',
      'Six-monthly visit to a fire alarm': 'fire-service',
      'Found something dangerous': 'danger',
    })
  })

  it('says what each is for in words of its own, and in the form’s where it has none', () => {
    expect(whatFor(pickOf('eic:one')!)).toBe('Put in a new circuit or a new board. Where one person did all of it')
    expect(whatFor(pickOf('fire-design')!)).toBe('Designed a fire alarm. What it is for, its category and the areas it covers')
    expect(whatFor({ ...pickOf('eic')!, id: 'not-here-yet', description: 'For something new.' })).toBe('For something new')
    for (const f of PICKS) expect([pickId(f), whatFor(f) === f.description.replace(/\.$/, ''), whatFor(f).length > 10, /[!:;.]$|\.\./.test(whatFor(f))]).toEqual([pickId(f), false, true, false])
  })

  it('says it in no more than three lines beside another on a phone on its side, where the rest would be cut off', () => {
    for (const f of PICKS) expect([pickId(f), whatFor(f).length <= 95]).toEqual([pickId(f), true])
  })
})

describe('what was used lately', () => {
  it('has the last ones first, each once, every kind of them, and each cut as itself', () => {
    const index = [
      { certs: [line('eicr', '2026-12-01', { variant: 'rented' }), line('eicr', '2026-12-04'), line('eic', '2026-11-01', { variant: 'one' })] },
      { certs: [line('pat', '2026-12-09'), line('eicr', '2026-12-08', { variant: 'rented' })] },
    ]
    expect(usedLately(index, 4).map(pickId)).toEqual(['pat', 'eicr:rented', 'eicr', 'eic:one'])
    expect(usedLately(index, 2).map(pickId)).toEqual(['pat', 'eicr:rented'])
  })

  it('leaves out extra sheets, what was brought in from outside, and other people’s jobs', () => {
    const index = [
      { certs: [line('sheet-board', '2026-12-09'), line('eic', '2026-12-08', { file: true }), line('eicr', '2026-12-07', { from: true }), line('other', '2026-12-06', { file: 'Gas safety record' })] },
      { sharedBy: 'someone', certs: [line('meiwc', '2026-12-09')] },
      {},
    ] as Parameters<typeof usedLately>[0]
    expect(usedLately(index, 4)).toEqual([])
    expect(USUAL.map(pickId)).toEqual(['eicr', 'eicr:rented', 'eic:one', 'meiwc'])
  })

  it('says which cut one is to be in that is asked for only as a kind of certificate', () => {
    const index = [{ certs: [line('eic', '2026-12-01'), line('eic', '2026-11-01', { variant: 'one' }), line('eicr', '2026-12-04', { variant: 'full' })] }]
    expect([asLast('eic', index), asLast('eicr', index)]).toEqual(['eic', 'eicr:full'])
    expect([asLast('eic', []), asLast('eicr', []), asLast('ev', [])]).toEqual(['eic:one', 'eicr', 'ev'])
  })
})

describe('finding one by what is typed', () => {
  it('finds each by the name it goes by', () => {
    for (const f of PICKS) expect([pickName(f), first(pickName(f))]).toEqual([pickName(f), pickId(f)])
  })

  it('finds each by its title', () => {
    for (const f of PICKS) expect([f.title, findPicks(f.title)[0]?.f.title]).toEqual([f.title, f.title])
  })

  it.each([
    ['pat test', 'pat'],
    ['pat testing', 'pat'],
    ['fire alarm service', 'fire-service'],
    ['landlord', 'eicr:rented'],
    ['rented', 'eicr:rented'],
    ['G98', 'sseg'],
    ['g83', 'sseg'],
    ['dno', 'sseg'],
    ['danger', 'danger'],
    ['minor works', 'meiwc'],
    ['minor works certificate', 'meiwc'],
    ['eic', 'eic'],
    ['eicr', 'eicr'],
    ['condition report', 'eicr'],
    ['new circuit', 'eic:one'],
    ['consumer unit', 'eic:one'],
    ['fuse board', 'eic:one'],
    ['rewire', 'eic:one'],
    ['extra socket', 'meiwc'],
    ['spur', 'meiwc'],
    ['smoke alarm', 'fire-domestic'],
    ['extinguisher', 'extinguishers'],
    ['car charger', 'ev'],
    ['solar', 'pv'],
    ['risk', 'risk'],
    ['rams', 'risk'],
    ['isolation', 'isolation'],
    ['lock off', 'isolation'],
    ['job sheet', 'handover'],
    ['remedial', 'remedial'],
    ['factory', 'eicr:full'],
    ['monthly', 'el-monthly'],
    ['appliances', 'pat'],
    ['periodic', 'eicr'],
    ['inspection', 'eicr'],
    ['installation certificate', 'eic:one'],
    ['board', 'eic:one'],
    ['new db', 'eic:one'],
    ['extra board', 'sheet-board'],
    ['yearly', 'el-periodic'],
    ['car', 'ev'],
    ['commissioning', 'fire-commission'],
    ['handover', 'handover'],
    ['battery', 'sseg'],
    ['observations', 'sheet-observations'],
    ['cu', 'eic:one'],
    ['part p', 'eic:one'],
    ['new kitchen', 'eic:one'],
    ['loft conversion', 'eic:one'],
    ['spd', 'meiwc'],
    ['earth rod', 'meiwc'],
    ['bathroom fan', 'meiwc'],
    ['house', 'eicr'],
    ['house sale', 'eicr'],
    ['student house', 'eicr:rented'],
    ['pub', 'eicr:full'],
    ['three signatures', 'eic'],
    ['laptop', 'pat'],
    ['extension lead', 'pat'],
    ['notice', 'danger'],
    ['hard wired smoke alarms', 'fire-domestic'],
    // by what its numbers begin with
    ['mw', 'meiwc'],
    ['fas', 'fire-service'],
    // the small words that tell two of them apart
    ['eic one', 'eic:one'],
    ['eicr any', 'eicr:full'],
    // and what the trade calls things
    ['distribution board', 'eic:one'],
    ['dis board', 'eic:one'],
    ['board upgrade', 'eic:one'],
    ['radial', 'eic:one'],
    ['outhouse', 'eic:one'],
    ['extension', 'eic:one'],
    ['electric shower', 'eic:one'],
    ['second fix', 'eic:one'],
    ['18th edition', 'eic:one'],
    ['new light', 'meiwc'],
    ['garden light', 'meiwc'],
    ['new socket', 'meiwc'],
    ['fused spur', 'meiwc'],
    ['rcbo', 'meiwc'],
    ['breaker', 'meiwc'],
    ['boiler', 'meiwc'],
    ['towel rail', 'meiwc'],
    ['meter tails', 'meiwc'],
    ['test', 'eicr'],
    ['test certificate', 'eicr'],
    ['condition', 'eicr'],
    ['landlord safety certificate', 'eicr:rented'],
    ['office', 'eicr:full'],
    ['office equipment', 'pat'],
    ['test and tag', 'pat'],
    ['phone charger', 'pat'],
    ['charger', 'ev'],
    ['6 monthly', 'fire-service'],
    ['5839-1', 'fire-service'],
    ['bs 5839 6', 'fire-domestic'],
    ['annual', 'el-periodic'],
    ['3hr', 'el-periodic'],
    ['solar and battery', 'pv'],
    ['electric shock', 'danger'],
    ['tripping', 'handover'],
    ['fault', 'handover'],
    ['no power', 'handover'],
    ['fix', 'remedial'],
    ['paper', 'sheet-board'],
  ])('%s goes to %s', (typed, id) => expect(first(typed)).toBe(id))

  it.each([
    ['p.a.t', 'pat'],
    ['P A T test', 'pat'],
    ['E I C R', 'eicr'],
    ['hand over', 'handover'],
    ['day work', 'handover'],
    ['time sheet', 'handover'],
    ['sub main', 'submain'],
    ['re-wire', 'rewire'],
    ['wall box', 'wallbox'],
    ['fuseboard', 'fuse board'],
  ])('%s is the same as %s, with a space too many or one too few', (typed, right) => expect(first(typed)).toBe(first(right)))

  it('forgives a slip of the finger', () => {
    expect(all('emergancy').every((id) => id.startsWith('el-') || id === 'sheet-deviations')).toBe(true)
    expect(first('emergancy lighting mothly')).toBe('el-monthly')
    expect(first('lanlord')).toBe('eicr:rented')
    expect(first('fire alram servise')).toBe('fire-service')
    expect(first('extingushers')).toBe('extinguishers')
    expect(first('isolaton')).toBe('isolation')
    expect(first('pta')).toBe('pat')
    expect(first('mionr works')).toBe('meiwc')
    expect(first('fier alrm')).toBe('fire-service')
    expect(first('fuesboard')).toBe('eic:one')
    expect(first('vechile')).toBe('ev')
    // the same word with another ending is not a slip of a different one
    expect(first('continued')).toBe('sheet-board')
    // a short word is near to too many others to be taken for one of them
    expect(all('loft')).not.toContain('isolation')
    expect(all('shed')).not.toContain('sheet-board')
  })

  it.each([
    ['landlod', 'landlord'],
    ['emergancy', 'emergency'],
    ['instalation', 'installation'],
    ['electic', 'electric'],
    ['handver', 'handover'],
    ['certficate', 'certificate'],
    ['minor works certficate', 'minor works'],
  ])('%s finds what %s does', (slip, right) => expect(all(slip)).toEqual(all(right)))

  it('has those of one name in the order there are most of them, and an extra sheet after the certificates', () => {
    expect(all('eic').slice(0, 5)).toEqual(['eic', 'eic:one', 'eicr', 'eicr:rented', 'eicr:full'])
    expect(all('eicr').slice(0, 3)).toEqual(['eicr', 'eicr:rented', 'eicr:full'])
    expect(all('board').indexOf('sheet-board')).toBeGreaterThan(all('board').indexOf('eic:one'))
  })

  it('takes a standard with or without the space', () => {
    const fire = all('BS5839')
    expect(fire).toEqual(expect.arrayContaining(['fire-design', 'fire-service', 'fire-domestic']))
    expect(fire).not.toContain('eicr')
    expect(all('bs 5839')).toEqual(fire)
    expect(first('5839-6')).toMatch(/^fire-domestic/)
    expect(first('5266')).toMatch(/^el-/)
    // a figure is never taken for another
    expect(all('5838')).toEqual([])
  })

  it('has the ones with every word before anything else, and does the best it can where there is none', () => {
    expect(all('fire alarm service')).not.toContain('fire-design')
    expect(first('socket in the kitchen')).toBe('meiwc')
    expect(all('xyzzy')).toEqual([])
    expect(all('   ')).toEqual([])
  })

  it('puts what somebody uses before the others that are as good', () => {
    const [rented, one] = [pickOf('eicr:rented')!, pickOf('eic:one')!]
    expect(first('eicr', [], [rented])).toBe('eicr:rented')
    expect(first('eic', [], [one])).toBe('eic:one')
    // but it does not push in where it has little to do with what was typed
    expect(first('danger', [], [rented, one])).toBe('danger')
    expect(first('fire alarm service', [], [pickOf('fire-domestic-service')!])).toBe('fire-service')
  })

  it('finds the person’s own templates as well, for the form and the cut they are for', () => {
    const mine = [template('Shops and cafés', 'eicr', 'full'), template('Flats over shops', 'eicr', 'rented'), template('Old one', 'not-a-form')]
    const hit = findPicks('cafes', mine)[0]
    expect([hit.t?.name, pickId(hit.f)]).toEqual(['Shops and cafés', 'eicr:full'])
    expect(first('shops', mine)).toBe('Shops and cafés')
    expect(first('eicr', mine)).toBe('eicr')
    expect(findPicks('old one', mine).some((h) => h.t?.name === 'Old one')).toBe(false)
  })
})
