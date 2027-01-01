import { describe, expect, it } from 'vitest'
import { type All, type Filed, type Job, nothing, type Scene, type Staff, type Visit } from '../model/types'
import { dayNumber, staying } from './keep'

const NOW = Date.parse('2026-12-29T09:00:00Z')
const ago = (days: number) => new Date(NOW - days * 86400000).toISOString()
const job = (id: string, status: Job['status']) => ({ id, status }) as Job
/** One of a job's papers, and its small copy where it is a picture. */
const paper = (id: string, job_id: string | null, added: number, more: Partial<Filed> = {}) => ({ id, job_id, staff_id: null, path: `jobs/${job_id}/${id}.pdf`, thumb: null, size: 4_000_000, created_at: ago(added), ...more }) as Filed
const by = <T extends { id: string }>(...rows: T[]) => Object.fromEntries(rows.map((r) => [r.id, r]))
const all = (more: Partial<All>): All => ({ ...nothing(), ...more })

describe('what stays on a phone of the photos and papers', () => {
  it('goes by when it was last opened, and not by when it was added', () => {
    const a = all({ jobs: by(job('old', 'closed')), files: by(paper('read', 'old', 400), paper('left', 'old', 400), paper('new', 'old', 3)) })
    const stay = staying(a, [], { 'jobs/old/read.pdf': dayNumber(NOW) - 20, 'jobs/old/left.pdf': dayNumber(NOW) - 45 }, false, NOW)
    expect([...stay].sort()).toEqual(['jobs/old/new.pdf', 'jobs/old/read.pdf'])
  })
  it('keeps everything for a job that is not finished, however long ago it was opened', () => {
    const a = all({ jobs: by(job('a', 'new'), job('b', 'booked'), job('c', 'going'), job('d', 'unfinished'), job('e', 'finished'), job('f', 'cancelled')), files: by(...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => paper(id, id, 90))) })
    expect([...staying(a, [], {}, false, NOW)].map((p) => p.split('/')[1]).sort()).toEqual(['a', 'b', 'c', 'd'])
  })
  it('keeps what is wanted for a visit in the next fortnight, though the job was finished', () => {
    const visit = (id: string, job_id: string, days: number) => ({ id, job_id, starts: ago(-days), ends: new Date(Date.parse(ago(-days)) + 3600000).toISOString() }) as Visit
    const a = all({
      jobs: by(job('today', 'finished'), job('soon', 'closed'), job('later', 'finished'), job('been', 'finished')),
      visits: by(visit('v1', 'today', 0.2), visit('v2', 'soon', 13), visit('v3', 'later', 20), visit('v4', 'been', -9)),
      files: by(...['today', 'soon', 'later', 'been'].map((id) => paper(id, id, 90))),
    })
    expect([...staying(a, [], {}, false, NOW)].sort()).toEqual(['jobs/soon/soon.pdf', 'jobs/today/today.pdf'])
  })
  it('keeps small copies for longer, but not the PDF that one of the company’s own certificates came from', () => {
    const a = all({
      jobs: by(job('old', 'finished')),
      files: by(paper('photo', 'old', 100, { path: 'jobs/old/photo.jpg', thumb: 'jobs/old/small.jpg' }), paper('cert', 'old', 100, { path: 'boss/certs/own-x.pdf', thumb: 'jobs/old/original.pdf' })),
    })
    expect([...staying(a, [], {}, false, NOW)]).toEqual(['jobs/old/small.jpg'])
  })
  it('never lets go of what has not been uploaded, nor of anybody’s face, nor holds on to what is no longer in the account', () => {
    const a = all({ staff: by({ id: 's', photo: 'staff/s/face.jpg' } as Staff, { id: 't', photo: null } as Staff) })
    expect([...staying(a, ['jobs/x/waiting.jpg'], { 'jobs/x/deleted.pdf': dayNumber(NOW) }, false, NOW)]).toEqual(['jobs/x/waiting.jpg', 'staff/s/face.jpg'])
  })
  it('lets go of the ones opened longest ago first when there is a great deal of it, and never of a job’s that is open', () => {
    const big = Array.from({ length: 40 }, (_, i) => paper(`p${i}`, 'old', 100, { size: 20 * 1024 * 1024 }))
    const a = all({ jobs: by(job('old', 'finished'), job('open', 'going')), files: by(...big, paper('mine', 'open', 100, { size: 24 * 1024 * 1024 })) })
    const stay = staying(a, [], Object.fromEntries(big.map((f, i) => [f.path, dayNumber(NOW) - (i % 20)])), false, NOW)
    expect(stay.size).toBe(26)
    expect(stay.has('jobs/open/mine.pdf')).toBe(true)
    expect([stay.has('jobs/old/p0.pdf'), stay.has('jobs/old/p20.pdf'), stay.has('jobs/old/p19.pdf')]).toEqual([true, true, false])
  })
  it('keeps the pictures of what is to be done on a build for as long as there is something to do', () => {
    const scene = (id: string, job_id: string) => ({ id, job_id, pic: `jobs/firm/${id}`, photos: [{ path: `jobs/firm/${id}-photo` }], created_at: ago(90) }) as unknown as Scene
    const a = all({ jobs: by(job('open', 'going'), job('old', 'finished')), scenes: by(scene('s1', 'open'), scene('s2', 'old')) })
    expect([...staying(a, [], {}, false, NOW)]).toEqual(['eproject:jobs/firm/s1', 'eproject:jobs/firm/s1-photo'])
  })
  it('keeps only what is wanted for a job when there is no room for something new', () => {
    const a = all({ jobs: by(job('old', 'finished'), job('open', 'going')), files: by(paper('old', 'old', 1), paper('open', 'open', 90)) })
    expect([...staying(a, ['jobs/open/waiting.jpg'], { 'jobs/old/old.pdf': dayNumber(NOW) }, true, NOW)]).toEqual(['jobs/open/waiting.jpg', 'jobs/open/open.pdf'])
  })
})
