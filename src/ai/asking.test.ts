import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAccount } from '../account/state'
import { buildDemo } from '../model/demo'
import { useStore } from '../model/store'
import { buildWords, firstWish } from './buildWords'

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
const { pageWords } = await import('./attach')
const { namesFor } = await import('./names')
const { appSays, pickedOut } = await import('./say')

describe('a property that is asked for', () => {
  it('is put as they would have said it', () => {
    expect(buildWords(firstWish(), { pics: 3 })).toBe(
      'Build this property for me from the pictures.\n\n- Draw it to scale.\n- Put in every socket, light, switch and appliance, and wire it all.\n- Where I have not shown you a room, put in what is usual.',
    )
  })
  it('leaves out what they say to leave out', () => {
    const w = { ...firstWish(), what: 'items' as const, scale: false, roof: false, only: true, register: true, outside: true, sizes: ' The hall is 1.2 m wide ', more: 'Leave the garage out' }
    const said = buildWords(w, { pics: 0, more: true })
    expect(said).toContain('Add this property to what is on this build.')
    expect(said).toContain('It does not have to be to scale.')
    expect(said).toContain('but do not wire it')
    expect(said).toContain('Only put in what is in the pictures or what I have told you.')
    expect(said).toContain('Leave the roof off.')
    expect(said).toContain('- Do the garden and what is outside as well.')
    expect(said).toContain('- Put the equipment on the register too')
    expect(said).toContain('Sizes I know: The hall is 1.2 m wide\n\nLeave the garage out')
    expect(said).not.toContain('what is usual')
    // with nothing electrical in it, there is nothing usual to put in
    expect(buildWords({ ...firstWish(), what: 'none' }, { pics: 1 })).not.toContain('what is usual')
  })
})

describe('what a picture is of', () => {
  it('is most likely what others have been called, then what is drawn, then the usual rooms, each once', () => {
    const got = namesFor('photo', ['Snug'], ['kitchen', 'Boot room'])
    expect(got.slice(0, 4)).toEqual(['Snug', 'kitchen', 'Boot room', 'Front of the house'])
    expect(got.filter((x) => x.toLowerCase() === 'kitchen')).toHaveLength(1)
  })
  it('is a floor where it is a plan', () => expect(namesFor('plan', [], ['Kitchen'])[0]).toBe('Ground floor'))
  it('has the words on a page of a PDF go with it, and where each is', () => {
    expect(pageWords([{ s: ' 4.2 m ', x: 50, y: 25 }, { s: '  ', x: 0, y: 0 }], 200, 100)).toBe('4.2 m (25% across, 25% down)')
    // a page of small print does not crowd out everything else
    expect(pageWords(Array.from({ length: 2000 }, () => ({ s: 'NOTES', x: 1, y: 1 })), 100, 100).length).toBeLessThan(6000)
  })
})

describe('what the app says along with it', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { setTimeout: () => 0, matchMedia: () => ({ matches: false }), innerWidth: 1366, innerHeight: 768 })
    useStore.setState({ project: buildDemo(), own: null, past: [], future: [], index: [] })
    const p = useStore.getState().project!
    useStore.setState((s) => ({ ui: { ...s.ui, screen: 'project', tab: 'model', buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, selection: { t: 'point', id: p.points[0].id } } }))
    useAccount.setState({ me: { id: 'e1', email: 'jo@example.com', name: 'Jo Marsh', role: 'engineer', may: true } as never })
  })
  it('is what is picked out, by its reference and where it is', () => {
    const p = useStore.getState().project!
    const said = pickedOut(p, { t: 'point', id: p.points[0].id })!
    expect(said).toMatch(/^i:[a-z0-9]+ /)
    expect(said).toMatch(/, in .+, .+(, on .+|, not wired)$/)
    expect(pickedOut(p, { t: 'point', id: 'gone' })).toBeUndefined()
    expect(pickedOut(p, undefined as never)).toBeUndefined()
  })
  it('is the job and what is in front of them, and not who they are or who it is for', () => {
    const p = useStore.getState().project!
    Object.assign(p, { client: 'Mrs Example', address: '1 Example Street' })
    const said = appSays(new Date('2026-12-28T10:00:00Z'))
    expect(said).toContain('an engineer: an electrician')
    expect(said).toContain('Picked out on the drawing')
    expect(said).toContain(p.buildings[0].levels[0].name)
    for (const x of ['Jo Marsh', 'jo@example.com', 'Mrs Example', '1 Example Street']) expect(said).not.toContain(x)
  })
})
