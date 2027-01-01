// What a customer has asked for, as it comes on to the build: always as a job, once, and with nothing said twice.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { explainName } from '../model/explain'
import { newProject } from '../model/ops'
import { buildDemo } from '../model/demo'
import { useStore } from '../model/store'
import type { Project } from '../model/types'
import type { Request } from './requests'

vi.mock('./config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
vi.mock('../platform/pictures', async (real) => ({ ...(await real<typeof import('../platform/pictures')>()), putPicture: async () => undefined, readPicture: async () => ({ data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }) }))
vi.mock('./api', () => ({ db: { storage: { from: () => ({ download: async () => ({ data: new Blob(['x'], { type: 'image/jpeg' }), error: null }) }) } } }))
const { lookAtIt, onTheJob } = await import('./arrived')

const asked = (more: Partial<Request> = {}): Request => ({ id: 'r1', kind: 'work', title: 'A light in the porch', details: '', place: '', day: null, wants: null, explain: null, files: [], status: 'accepted', done_at: null, done_by: '', done_on: null, visited_on: null, job_id: 'j', ...more }) as unknown as Request
const st = () => useStore.getState()
const open = (p: Project, more: Partial<Project> = {}) => {
  delete p.explains
  useStore.setState({ project: Object.assign(p, more), past: [], future: [], said: undefined, loading: false } as never)
  return p
}
const explain = { id: 'e1', name: '', created: '2026-01-05T09:00:00.000Z', steps: [{ id: 's1', pic: 'p1', w: 8, h: 6, view: 'photo', marks: [], words: 'This one flickers' }] }
beforeEach(() => void open(buildDemo()))

describe('what a customer asked for', () => {
  it('is a job on the build, with all that they said, and no note', async () => {
    const id = await onTheJob(asked({ details: 'One that comes on by itself.', day: '2026-03-04' }), 'Pat')
    const e = st().project!.explains![0]
    expect(e.id).toBe(id)
    expect(e).toMatchObject({ ask: 'r1', by: 'Pat', name: 'A light in the porch', due: '2026-03-04' })
    expect(e.steps[0].words).toBe('One that comes on by itself.')
    expect(st().project!.notebook ?? []).toHaveLength(buildDemo().notebook?.length ?? 0)
    expect(st().said?.text).toBe('“A light in the porch” is one of the jobs on this build now')
  })
  it('goes on once, however often the build is gone to from there', async () => {
    const one = await onTheJob(asked(), 'Pat')
    useStore.setState({ said: undefined })
    const two = await onTheJob(asked({ day: '2026-03-09' }), 'Pat')
    expect(two).toBe(one)
    expect(st().project!.explains).toHaveLength(1)
    expect(st().project!.explains![0].due).toBe('2026-03-09')
    expect(st().said).toBeUndefined()
  })
  it('says where only where the build does not say so itself', async () => {
    open(newProject('t'), { siteAddress: '3 Mill Lane\nWestbury', sitePostcode: 'BA13 4YY' })
    await onTheJob(asked({ place: '3 Mill Lane, Westbury, BA13 4YY', details: 'It started on Monday.' }), 'Pat')
    expect(st().project!.explains![0].steps[0].words).toBe('It started on Monday.')
    await onTheJob(asked({ id: 'r2', place: 'Porch', details: 'It started on Monday.' }), 'Pat')
    expect(st().project!.explains![0].steps[0].words).toBe('Where: Porch\nIt started on Monday.')
  })
  it('is what they showed, scene by scene, where they showed it', async () => {
    await onTheJob(asked({ explain: explain as never, details: 'Any day but Friday.' }), 'Pat')
    const e = st().project!.explains![0]
    expect(e).toMatchObject({ id: 'e1', say: 'Any day but Friday.', name: 'A light in the porch' })
    expect(e.steps.map((s) => s.words)).toEqual(['This one flickers'])
    // its photo is on the build as well
    expect(st().project!.photos?.some((x) => x.id === 'p1')).toBe(true)
  })
  it('has photos that were sent with it, in its first scene and on the build', async () => {
    await onTheJob(asked({ files: [{ path: 'a/1.jpg', name: 'one.jpg' }, { path: 'a/2.pdf', name: 'two.pdf' }] as never }), 'Pat')
    const [s] = st().project!.explains![0].steps
    expect(s.photos).toHaveLength(1)
    expect(st().project!.photos?.some((x) => x.id === s.photos![0].id)).toBe(true)
  })
  it('can be looked at on the build before it is said yes to, and nothing is said of it', async () => {
    await lookAtIt(asked({ status: 'sent', explain: explain as never }), 'Pat')
    expect(st().project!.explains!.map(explainName)).toEqual(['A light in the porch'])
    expect(st().said).toBeUndefined()
    // in words alone there is nothing to be looked at yet
    open(buildDemo())
    await lookAtIt(asked({ status: 'sent' }), 'Pat')
    expect(st().project!.explains).toBeUndefined()
  })
  it('stays a note where it was put on as one, before there were jobs', async () => {
    open(buildDemo(), { asked: ['r1'] })
    expect(await onTheJob(asked(), 'Pat')).toBeUndefined()
    expect(st().project!.explains).toBeUndefined()
  })
})
