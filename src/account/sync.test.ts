import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project, Settings } from '../model/types'
import { settle } from '../platform/fakeDevice'
import { A, addPicture, B, type Device, newDevice, type Page, page, signIn } from './devices'
import { browser, fakeServer, person } from './fakeServer'

let s: ReturnType<typeof fakeServer>
let d: Device
beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
  vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  s = fakeServer()
  d = newDevice()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})
const jobsOf = (firm: string) =>
  [...s.jobs.values()]
    .filter((r) => r.firm_id === firm && !r.deleted_at)
    .map((r) => r.data.name as string)
    .sort()
const engineer = (id: string, name: string) => ({ id, name, position: '', signature: `sig-${id}` }) as unknown as Settings['engineers'][number]
const names = (x: { engineers: { name: string }[] }) => x.engineers.map((e) => e.name).sort()

describe('two people on one device', () => {
  it('has nothing of the first one’s go to the second, who signs in in another tab', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    const b = person(s, B, 'engineer', 'Bob', { agreed: false })
    signIn(s, A, d)
    const one = await page()
    await one.st().createProject('12 High Street')
    one.st().setSettings((x) => void x.engineers.push(engineer('e1', 'Alan')))
    await one.sync.syncNow()
    expect(jobsOf(a.firm)).toEqual(['12 High Street'])

    // Bob's link is opened in a second tab, and he chooses a password
    s.links.set('code', { id: B, type: 'invite' })
    browser('#join=code')
    const two = await page()
    expect((await two.api.whoseLink()).instead).toBe('alan@example.com')
    await two.api.followLink()
    const loc = browser()
    s.users.get(B)!.agreed = true
    // a minute goes by on the first
    await one.sync.syncNow()
    expect(loc.reload).toHaveBeenCalled()
    expect(one.who().me?.name).toBe('Alan')
    expect(jobsOf(b.firm)).toEqual([])
    expect(s.settings.has(B)).toBe(false)
  })

  it('has none of an electrician’s jobs cleared away when a customer signs in', async () => {
    person(s, A, 'creator', 'Alan')
    person(s, B, 'customer', 'Carol')
    signIn(s, A, d)
    const one = await page()
    await one.st().createProject('Made in a cellar')
    await one.st().closeProject()
    signIn(s, B, d)
    const loc = browser()
    await one.sync.syncNow()
    expect(loc.reload).toHaveBeenCalled()
    expect(one.st().index.map((m) => m.name)).toEqual(['Made in a cellar'])
    signIn(s, A, d)
    const again = await page()
    expect(again.st().index.map((m) => m.name)).toEqual(['Made in a cellar'])
  })
})

describe('a clock that is slow', () => {
  it('gets a new pass for one that has run out, and does not say that the account is closed', async () => {
    person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    s.stale.add(s.token(A))
    const one = await page()
    expect(one.who()).toMatchObject({ phase: 'in', offline: false, me: { name: 'Alan' } })
  })
})

describe('settings on two devices', () => {
  const two = async () => {
    person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const laptop = await page()
    laptop.st().setSettings((x) => {
      x.engineers.push(engineer('e1', 'Alan'))
      x.company.name = 'Alan Ltd'
    })
    await laptop.sync.syncNow()
    signIn(s, A, newDevice())
    const phone = await page()
    await phone.sync.syncNow()
    expect(names(phone.st().settings)).toEqual(['Alan'])
    return { laptop, phone }
  }

  it('keeps what was changed on both', async () => {
    const { laptop, phone } = await two()
    // the phone, with no signal: a certificate is started, and somebody is taken on
    phone.st().setSettings((x) => {
      x.certSeq = 9
      x.engineers.push(engineer('e3', 'Cat'))
    })
    laptop.st().setSettings((x) => {
      x.engineers.push(engineer('e2', 'Beth'))
      x.engineers[0].position = 'Owner'
      x.company.phone = '0113 000 0000'
      x.theme = 'light'
    })
    await laptop.sync.syncNow()
    await phone.sync.syncNow()
    await laptop.sync.syncNow()
    for (const x of [laptop.st().settings, phone.st().settings, s.settings.get(A)!.data as Settings]) {
      expect(names(x)).toEqual(['Alan', 'Beth', 'Cat'])
      expect(x).toMatchObject({ certSeq: 9, theme: 'light', company: { name: 'Alan Ltd', phone: '0113 000 0000' } })
      expect(x.engineers.find((e) => e.id === 'e1')?.position).toBe('Owner')
    }
  })

  it('loses nothing when both are sent at the same moment', async () => {
    const { laptop, phone } = await two()
    phone.st().setSettings((x) => void x.engineers.push(engineer('e3', 'Cat')))
    laptop.st().setSettings((x) => void x.engineers.push(engineer('e2', 'Beth')))
    // the laptop gets its in after the phone has looked, and before the phone has sent
    let done = false
    s.refuse = (m, p, _q, _b, who) => {
      if (done || m !== 'PATCH' || p !== '/rest/v1/settings' || who !== A) return undefined
      done = true
      const row = s.settings.get(A)!
      s.settings.set(A, { ...row, data: { ...row.data, engineers: [...row.data.engineers, engineer('e2', 'Beth')] }, updated_at: s.stamp() })
      return undefined
    }
    await phone.sync.syncNow()
    expect(done).toBe(true)
    expect(names(s.settings.get(A)!.data)).toEqual(['Alan', 'Beth', 'Cat'])
  })

  it('keeps a change that could not be sent, and sends it next time', async () => {
    const { laptop } = await two()
    laptop.st().setSettings((x) => void x.engineers.push(engineer('e2', 'Beth')))
    for (const how of ['drop', { status: 500, body: { code: '57014', message: 'canceling statement due to statement timeout' } }] as const) {
      s.refuse = (m, p) => (m === 'PATCH' && p === '/rest/v1/settings' ? how : undefined)
      await laptop.sync.syncNow()
      expect(laptop.who().sync).toBe('waiting')
      expect(names(laptop.st().settings)).toEqual(['Alan', 'Beth'])
    }
    s.refuse = undefined
    await laptop.sync.syncNow()
    expect(laptop.who().sync).toBe('idle')
    expect(names(s.settings.get(A)!.data)).toEqual(['Alan', 'Beth'])
  })

  it('does not write a new phone’s blank ones over the account’s when those cannot be read', async () => {
    await two()
    signIn(s, A, newDevice())
    const phone = await page()
    s.refuse = (m, p) => (m === 'GET' && p === '/rest/v1/settings' ? { status: 500, body: { code: '57014', message: 'canceling statement due to statement timeout' } } : undefined)
    await phone.sync.syncNow()
    expect(names(s.settings.get(A)!.data)).toEqual(['Alan'])
    expect(phone.who()).toMatchObject({ sync: 'waiting', stuck: ['your settings'] })
  })

  it('takes up company details that the creator has put right, and leaves out what has been cleared here', async () => {
    const { laptop } = await two()
    const firm = [...s.firms.values()][0]
    expect(firm.company).toMatchObject({ name: 'Alan Ltd' })
    firm.company = { ...firm.company, name: 'Alan Limited' }
    laptop.st().setSettings((x) => void (x.company.phone = '0113 111 1111'))
    await laptop.sync.syncNow()
    expect(laptop.st().settings.company).toMatchObject({ name: 'Alan Limited', phone: '0113 111 1111' })
    expect(firm.company).toMatchObject({ name: 'Alan Limited', phone: '0113 111 1111' })
    laptop.st().setSettings((x) => void (x.company.name = ''))
    await laptop.sync.syncNow()
    expect([laptop.st().settings.company.name, firm.company.name]).toEqual(['', ''])
  })
})

describe('stopping for a moment', () => {
  const two = async () => {
    const a = person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const laptop = await page()
    await laptop.st().createProject('Shop')
    await laptop.st().createProject('House')
    await laptop.sync.syncNow()
    signIn(s, A, newDevice())
    const phone = await page()
    await phone.sync.syncNow()
    return { a, laptop, phone }
  }
  const notes = (name: string) => [...s.jobs.values()].find((r) => r.data.name === name)?.data.notes

  it('sends the job that was changed, and asks about nothing else', async () => {
    const { laptop } = await two()
    laptop.st().mutate((p) => void (p.notes = 'Key under the mat'))
    s.log.length = 0
    await laptop.sync.syncNow(true)
    expect(notes('House')).toBe('Key under the mat')
    expect(s.log.length).toBe(1)
    expect(laptop.who().sync).toBe('idle')
    expect(await laptop.sync.unsentIds()).toEqual([])
    // and with nothing changed, it asks for nothing at all
    s.log.length = 0
    await laptop.sync.syncNow(true)
    expect(s.log).toEqual([])
  })

  it('looks at everything where a job is new, has been deleted, or was changed on another device', async () => {
    const { a, laptop, phone } = await two()
    await laptop.st().createProject('Barn')
    await laptop.sync.syncNow(true)
    expect(jobsOf(a.firm)).toEqual(['Barn', 'House', 'Shop'])
    await laptop.st().binProject(laptop.st().index.find((m) => m.name === 'Shop')!.id)
    await laptop.sync.syncNow(true)
    expect(jobsOf(a.firm)).toEqual(['Barn', 'House'])

    const house = laptop.st().index.find((m) => m.name === 'House')!.id
    await laptop.st().openProject(house)
    await phone.st().openProject(house)
    phone.st().mutate((p) => void (p.notes = 'From the phone'))
    await phone.sync.syncNow(true)
    laptop.st().mutate((p) => void (p.notes = 'From the laptop'))
    await laptop.sync.syncNow(true)
    // nobody's work is thrown away
    expect(jobsOf(a.firm)).toEqual(['Barn', 'House', 'House (second version)'])
    expect([notes('House'), notes('House (second version)')].sort()).toEqual(['From the laptop', 'From the phone'])
  })
})

describe('how much there is to look at on a job', () => {
  it('is what it came to where the job was last worked on, on every device', async () => {
    person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const laptop = await page()
    await laptop.st().createProject('House')
    const id = laptop.st().project!.id
    await laptop.store.setLooks(id, 8)
    await laptop.sync.syncNow()
    await laptop.st().closeProject()
    signIn(s, A, newDevice())
    const phone = await page()
    await phone.sync.syncNow()
    const on = (p: Page) => p.st().index.map((m) => m.look)
    // never opened on this one
    expect(on(phone)).toEqual([8])
    await phone.st().openProject(id)
    for (const n of [1, 0]) {
      phone.st().mutate((p) => void (p.notes = `${n} to go`))
      await phone.store.setLooks(id, n)
      await phone.sync.syncNow()
      await laptop.sync.syncNow()
      expect(on(laptop)).toEqual([n || undefined])
    }
  })
})

describe('work that got there, with nothing heard back', () => {
  /** The next job that is sent is taken by the account, and nothing is heard of it. `gone`: nor does anything after it get through, as when the phone has been put away. */
  const cutOff = (gone: boolean) => {
    const real = fetch
    let once = false
    vi.stubGlobal('fetch', async (...x: Parameters<typeof fetch>) => {
      const answer = await real(...x)
      if (once || !/rest\/v1\/jobs/.test(String(x[0])) || !/POST|PATCH/.test(x[1]?.method ?? '')) return answer
      once = true
      if (gone) s.refuse = () => 'drop'
      throw new TypeError('Failed to fetch')
    })
    return () => {
      vi.stubGlobal('fetch', real)
      s.refuse = undefined
    }
  }
  const only = () => [...s.jobs.values()].filter((r) => !r.deleted_at).map((r) => r.data.name + ': ' + r.data.notes)

  it('is known for its own when it is worked on again, and not taken for another device’s', async () => {
    person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const one = await page()
    await one.st().createProject('House')
    await one.sync.syncNow()
    for (const [first, then] of [
      ['Key under the mat', 'Key with the neighbour'],
      ['Ring first', 'Dog in the garden'],
    ]) {
      const back = cutOff(true)
      one.st().mutate((p) => void (p.notes = first))
      await one.sync.syncNow(true)
      expect(only()).toEqual([`House: ${first}`])
      // what is tried in the meantime does not get there at all
      one.st().mutate((p) => void (p.notes = `${first}, or not`))
      await one.sync.syncNow(true)
      back()
      one.st().mutate((p) => void (p.notes = then))
      await one.sync.syncNow(true)
      expect(only()).toEqual([`House: ${then}`])
      expect(one.st().index.map((m) => m.name)).toEqual(['House'])
      expect(await one.sync.unsentIds()).toEqual([])
    }
  })

  it('is one job, where it was a new one', async () => {
    person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const one = await page()
    await one.sync.syncNow()
    const back = cutOff(false)
    await one.st().createProject('Barn')
    await one.sync.syncNow()
    expect(one.who().sync).toBe('waiting')
    back()
    one.st().mutate((p) => void (p.notes = 'No supply yet'))
    await one.sync.syncNow()
    expect(only()).toEqual(['Barn: No supply yet'])
    expect(one.st().index.map((m) => m.name)).toEqual(['Barn'])
  })

  it('is still not written over what another device has done since', async () => {
    person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const one = await page()
    await one.st().createProject('House')
    await one.sync.syncNow()
    const back = cutOff(true)
    one.st().mutate((p) => void (p.notes = 'From the phone'))
    await one.sync.syncNow(true)
    back()
    const row = [...s.jobs.values()][0]
    s.jobs.set([...s.jobs.keys()][0], { ...row, data: { ...row.data, notes: 'From the laptop' }, updated: '2030-01-01T00:00:00.000Z', rev: row.rev + 1 })
    one.st().mutate((p) => void (p.notes = 'From the phone again'))
    await one.sync.syncNow(true)
    expect(only().sort()).toEqual(['House (second version): From the phone again', 'House: From the laptop'])
  })
})

describe('how soon a change is sent', () => {
  afterEach(() => void vi.useRealTimers())
  /** Somebody at work on a job with so many letters in it, and what the browser is told when the app is put aside. */
  const at = async (letters: number) => {
    person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const one = await page()
    await one.st().createProject('Eight plots')
    one.st().mutate((p) => void (p.notes = 'x'.repeat(letters)))
    // what a round needs is fetched the first time there is one, which no clock of the test's can hurry
    await one.sync.syncNow()
    const told: Record<string, () => void> = {}
    const doc = document as unknown as Record<string, unknown>
    doc.visibilityState = 'visible'
    doc.addEventListener = (what: string, fn: () => void) => void (told[what] = fn)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    one.sync.startSync()
    await vi.advanceTimersByTimeAsync(5000)
    s.log.length = 0
    return {
      one,
      sent: () => s.log.filter((x) => x.includes('PATCH /rest/v1/jobs')).length,
      change: (to: string) => one.st().mutate((p) => void (p.name = to)),
      putAside: () => {
        doc.visibilityState = 'hidden'
        // what the page does of itself as it goes: anything not saved yet is
        void one.st().save(true)
        told.visibilitychange()
      },
      comeBack: async () => {
        doc.visibilityState = 'visible'
        told.visibilitychange()
        await vi.advanceTimersByTimeAsync(1000)
      },
    }
  }

  it('is a few seconds after work stops', async () => {
    const x = await at(100)
    x.change('Plot 1')
    await vi.advanceTimersByTimeAsync(2500)
    expect(x.sent()).toBe(0)
    await vi.advanceTimersByTimeAsync(1500)
    expect(x.sent()).toBe(1)
    expect([...s.jobs.values()][0].data.name).toBe('Plot 1')
  })

  it('is a longer pause with a big job, as all of it goes each time', async () => {
    const x = await at(200_000)
    // somebody drawing, who stops for a few seconds at a time
    for (const name of ['Plot 1', 'Plot 2', 'Plot 3']) {
      x.change(name)
      await vi.advanceTimersByTimeAsync(5000)
    }
    expect(x.sent()).toBe(0)
    await vi.advanceTimersByTimeAsync(9000)
    expect(x.sent()).toBe(1)
    expect([...s.jobs.values()][0].data.name).toBe('Plot 3')
  })

  it('is at once when the app is put aside, and nothing goes when there is nothing to send', async () => {
    const x = await at(200_000)
    x.putAside()
    await vi.advanceTimersByTimeAsync(500)
    expect(s.log).toEqual([])
    await x.comeBack()
    // one that is saved, and waiting its turn
    x.change('Plot 1')
    await vi.advanceTimersByTimeAsync(2000)
    expect(x.sent()).toBe(0)
    x.putAside()
    await vi.advanceTimersByTimeAsync(500)
    expect(x.sent()).toBe(1)
    // and one that is only saved as the page goes
    x.change('Plot 2')
    x.putAside()
    await vi.advanceTimersByTimeAsync(500)
    expect(x.sent()).toBe(2)
    expect([...s.jobs.values()][0].data.name).toBe('Plot 2')
    // neither goes a second time when its own time comes
    await vi.advanceTimersByTimeAsync(20_000)
    expect(x.sent()).toBe(2)
  })
})

describe('a great many jobs', () => {
  it('are put in order once for each look at the account, and not once for each of them', async () => {
    person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const one = await page()
    for (let i = 0; i < 12; i++) await one.st().createProject(`House ${i}`)
    await one.st().closeProject()
    await one.sync.syncNow()
    expect(jobsOf(one.who().me!.firm!.id)).toHaveLength(12)
    // nothing has changed since: how often is the whole of the list gone through to find that out?
    const index = [...one.st().index]
    let n = 0
    Object.defineProperty(index, 'filter', { value: (...a: Parameters<(typeof index)['filter']>) => (n++, Array.prototype.filter.apply(index, a)) })
    one.useStore.setState({ index })
    await one.sync.syncNow()
    expect(n).toBeGreaterThan(0)
    expect(n).toBeLessThan(6)
    expect(await one.sync.unsentIds()).toEqual([])
    // one that is changed afterwards still goes, as it is by then
    await one.st().openProject(one.st().index[3].id)
    one.st().mutate((p) => void (p.notes = 'Key under the mat'))
    await one.sync.syncNow()
    expect([...s.jobs.values()].filter((r) => r.data.notes === 'Key under the mat')).toHaveLength(1)
  })
})

describe('a new phone', () => {
  it('has the jobs worked on last first', async () => {
    person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const laptop = await page()
    for (const name of ['Old', 'Latest', 'Middle']) await laptop.st().createProject(name)
    await laptop.sync.syncNow()
    const on: Record<string, string> = { Old: '2025-03-01T09:00:00.000Z', Latest: '2026-12-24T09:00:00.000Z', Middle: '2026-06-01T09:00:00.000Z' }
    for (const r of s.jobs.values()) r.updated = r.data.updated = on[r.data.name]
    signIn(s, A, newDevice())
    const phone = await page()
    s.log.length = 0
    const came: string[] = []
    s.refuse = (_m, p, q) => {
      const one = p === '/rest/v1/jobs' && q.get('id')?.startsWith('eq.') && [...s.jobs.values()].find((r) => r.id === q.get('id')!.slice(3))
      if (one) came.push(one.data.name)
      return undefined
    }
    await phone.sync.syncNow()
    expect(came).toEqual(['Latest', 'Middle', 'Old'])
    expect(phone.st().index.map((m) => m.name).sort()).toEqual(['Latest', 'Middle', 'Old'])
  })
})

describe('what the account will not take', () => {
  it('holds nothing else up, and is named', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const one = await page()
    for (const name of ['First', 'Bad', 'Last']) {
      await one.st().createProject(name)
      await addPicture(one, `pic-${name}`)
      await one.st().closeProject()
    }
    s.refuse = (m, p, _q, body) =>
      m === 'POST' && p === '/rest/v1/jobs' && body.data.name === 'Bad' ? { status: 400, body: { code: '22P02', message: 'invalid input syntax for type json' } } : p.endsWith('/pic-First') ? { status: 413, body: { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' } } : undefined
    await one.sync.syncNow()
    expect(jobsOf(a.firm)).toEqual(['First', 'Last'])
    expect([...s.files.keys()].sort()).toEqual([`jobs/${a.firm}/pic-Bad`, `jobs/${a.firm}/pic-Last`])
    expect(one.who()).toMatchObject({ sync: 'waiting', stuck: ['Bad', 'First'] })
    // the rest was still looked for
    expect(s.log.some((x) => x.includes('/rest/v1/papers'))).toBe(true)
    s.refuse = undefined
    await one.sync.syncNow()
    expect(jobsOf(a.firm)).toEqual(['Bad', 'First', 'Last'])
    expect(one.who()).toMatchObject({ sync: 'idle', stuck: undefined })
  })

  it('is sent without the characters its database cannot keep', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const one = await page()
    await one.st().createProject('Odd')
    one.st().mutate((p) => void (p.notes = 'From a PDF\0, half an emoji \ud83d, a whole one 😀'))
    await one.sync.syncNow()
    expect(one.who().sync).toBe('idle')
    expect([...s.jobs.values()].find((r) => r.firm_id === a.firm)!.data.notes).toBe('From a PDF, half an emoji \ufffd, a whole one 😀')
  })
})

describe('another company’s job, opened by the creator', () => {
  /** Once it has begun, a page goes on sending by itself: on a busy computer, into the middle of the test after. */
  const begun: Page[] = []
  afterEach(async () => {
    for (const p of begun.splice(0)) {
      await p.sync.syncDone()
      await p.store.stepAside()
    }
  })
  /** Bob has a job in the account, and Alan, who runs the app, is signed in on this device. */
  const theirs = async () => {
    const b = person(s, B, 'engineer', 'Bob')
    signIn(s, B, newDevice())
    const bob = await page()
    await bob.st().createProject('Bob’s job')
    await addPicture(bob, 'pic-bob')
    const id = bob.st().project!.id
    await bob.sync.syncNow()
    const a = person(s, A, 'creator', 'Alan')
    d = newDevice()
    signIn(s, A, d)
    const alan = await page()
    await alan.sync.syncNow()
    alan.sync.startSync()
    begun.push(alan)
    const open = () => alan.sync.openTheirs({ id: b.firm, name: 'Bob Ltd' }, id)
    return { a, b, bob, alan, id, open }
  }

  it('gets a photo that was added to it, before it is cleared from here', async () => {
    const { b, alan, id, open } = await theirs()
    await open()
    expect(alan.st().project?.name).toBe('Bob’s job')
    await addPicture(alan, 'pic-alan')
    await alan.st().closeProject()
    // no room for it the first time: the job is not cleared away without it
    s.refuse = (_m, p) => (p.endsWith('/pic-alan') ? { status: 500, body: { message: 'no' } } : undefined)
    await alan.sync.syncNow()
    expect(alan.st().index).toHaveLength(1)
    s.refuse = undefined
    await alan.sync.syncNow()
    expect(s.jobs.get(`${b.firm}/${id}`)!.data.photos.map((x: { id: string }) => x.id)).toEqual(['pic-bob', 'pic-alan'])
    expect([...s.files.keys()].sort()).toEqual([`jobs/${b.firm}/pic-alan`, `jobs/${b.firm}/pic-bob`])
    expect(alan.st().index).toEqual([])
  })

  it('is left alone by a second window while it is open in the first', async () => {
    const { b, alan, open } = await theirs()
    const second = await page()
    await open()
    await settle()
    await second.sync.syncNow()
    await settle()
    expect(alan.st().project?.name).toBe('Bob’s job')
    expect(second.st().index).toHaveLength(1)
    await alan.st().closeProject()
    await second.sync.syncNow()
    expect(second.st().index).toEqual([])
    expect(jobsOf(b.firm)).toEqual(['Bob’s job'])
  })

  it('keeps its photos in a copy that is made of it', async () => {
    const { a, alan, open } = await theirs()
    await open()
    await alan.st().duplicateProject(alan.st().project!.id)
    await alan.st().closeProject()
    await alan.sync.syncNow()
    await alan.sync.syncNow()
    expect(jobsOf(a.firm)).toEqual(['Bob’s job (copy)'])
    expect(s.files.has(`jobs/${a.firm}/pic-bob`)).toBe(true)
    const { getPicture } = await import('../platform/pictures')
    expect(await getPicture('pic-bob')).toMatch(/^data:image/)
  })

  it('is not in a backup of one’s own, comes out of a file as one’s own, and uses up none of one’s numbers', async () => {
    const { a, bob, alan, open } = await theirs()
    const { tradeOf, newQuote } = await import('../model/quote')
    bob.st().mutate((p) => void (p.quote = { ...newQuote(tradeOf(bob.st().settings)), number: 'Q0070' }))
    await bob.sync.syncNow()
    await alan.st().createProject('Alan’s job')
    await open()
    expect(tradeOf(alan.st().settings).quoteSeq).toBeLessThan(70)
    const { backupFile } = await import('../model/backup')
    const kept = JSON.parse(await (await backupFile()).blob.text()) as { projects: Project[] }
    expect(kept.projects.map((p) => p.name)).toEqual(['Alan’s job'])
    // one saved on its own, by an earlier version, still says whose it was
    const file = Object.freeze({ ...alan.st().project!, id: 'another' })
    expect(file.from).toBeDefined()
    await alan.st().importProject(file)
    expect(alan.st().project!.from).toBeUndefined()
    await alan.st().restoreBackup([{ ...file, id: 'a-third' }])
    await alan.sync.syncNow()
    expect(jobsOf(a.firm)).toEqual(['Alan’s job', 'Bob’s job', 'Bob’s job'])
  })

  it('that has been deleted is not taken for the one that is open', async () => {
    const { b, alan, id, open } = await theirs()
    await alan.st().createProject('Alan’s job')
    s.jobs.get(`${b.firm}/${id}`)!.deleted_at = s.stamp()
    await expect(open()).rejects.toThrow(/could not be found/)
    await expect(alan.sync.openTheirs({ id: alan.who().me!.firm!.id, name: '' }, 'gone')).rejects.toThrow(/could not be found/)
    expect(alan.st().project?.name).toBe('Alan’s job')
  })
})

describe('a job sent by another engineer', () => {
  it('comes with its photos, even where there is no room on the device', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const one = await page()
    await one.st().createProject('Sent')
    const { from: _f, ...job } = one.st().project!
    s.handed.push({ id: 'cccccccc-0000-4000-8000-00000000000c', to_email: 'alan@example.com', status: 'waiting', ready: true, data: { ...job, id: 'x', name: 'From Bob', updated: '2026-01-05T09:00:00.000Z', photos: [{ id: 'pic', w: 1, h: 1, on: { t: 'job' } }] }, sent_at: s.stamp() })
    s.files.set('handed/cccccccc-0000-4000-8000-00000000000c/pic', 'kept')
    const { takeOffer } = await import('./share')
    d.room = 0
    await takeOffer({ id: 'cccccccc-0000-4000-8000-00000000000c' })
    d.room = Infinity
    expect([...s.files.keys()]).toEqual([`jobs/${a.firm}/pic`])
    expect(one.st().index.map((m) => m.name)).toContain('From Bob')
    // new to him today, so it is not somewhere down the list
    expect(one.st().index.find((m) => m.name === 'From Bob')!.updated > one.st().index.find((m) => m.name === 'Sent')!.updated).toBe(true)
  })
})

describe('a customer’s answer to a quote', () => {
  /** A quote sent from the phone, and the laptop in step with it. Each is opened again to be used: `on` brings one up, in step. */
  const sent = async () => {
    const a = person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const phone = await page()
    await phone.st().createProject('Rewire, 12 High Street')
    const { newQuote, tradeOf } = await import('../model/quote')
    phone.st().mutate((p) => void (p.quote = { ...newQuote(tradeOf(phone.st().settings)), id: 'q1', number: 'Q0041', sent: { at: '2026-12-20', total: 0 } }))
    const id = phone.st().project!.id
    await phone.st().closeProject()
    await phone.sync.syncNow()
    const on = async (x: Device) => {
      x.pick()
      const app = await page()
      await app.sync.syncNow()
      return app
    }
    const other = newDevice()
    signIn(s, A, other)
    const laptop = await on(other)
    // a number given out on one is not given out again on the other
    expect(tradeOf(laptop.st().settings).quoteSeq).toBe(42)
    const yes = () => s.papers.push({ id: 'pp', firm_id: a.firm, job_id: id, paper_id: 'q1', kind: 'quote', number: 'Q0041', title: '', total_pence: 0, until: null, paid: false, customer_email: 'mrs@example.com', by_name: '', ready: true, sent_at: s.stamp(), seen_at: s.stamp(), answer: 'yes', answered_at: s.stamp() })
    return { a, id, on, phone: d, laptop: other, yes }
  }
  const inAccount = (id: string) => [...s.jobs.values()].find((r) => r.id === id)!.data as Project

  it('is taken in by every device, and the job stays one job', async () => {
    const { a, id, on, phone, laptop, yes } = await sent()
    yes()
    // each has taken it in before the other has sent it on
    for (const x of [laptop, phone]) expect((await on(x)).st().said?.text).toMatch(/has accepted quote Q0041/)
    for (const x of [laptop, phone, laptop, phone]) expect((await on(x)).st().index.map((m) => [m.name, m.status])).toEqual([['Rewire, 12 High Street', 'booked']])
    expect(jobsOf(a.firm)).toEqual(['Rewire, 12 High Street'])
    expect(inAccount(id)).toMatchObject({ status: 'booked', quote: { accepted: expect.any(String) } })
    // and taken back
    Object.assign(s.papers[0], { answer: null, answered_at: null })
    for (const x of [laptop, phone, laptop, phone]) await on(x)
    expect(jobsOf(a.firm)).toEqual(['Rewire, 12 High Street'])
    expect(inAccount(id).quote).not.toHaveProperty('accepted')
  })

  it('goes with work that had not been sent yet, and is not taken out again by Undo', async () => {
    const { a, id, on, phone, laptop, yes } = await sent()
    const cellar = await on(phone)
    await cellar.st().openProject(id)
    cellar.st().mutate((p) => void (p.notes = 'Typed in a cellar'))
    await cellar.st().closeProject()
    yes()
    // the laptop, left on at home, takes it in first and sends it
    await on(laptop)
    await on(laptop)
    expect(inAccount(id).status).toBe('booked')
    await on(phone)
    const app = await on(phone)
    expect(jobsOf(a.firm)).toEqual(['Rewire, 12 High Street'])
    expect(inAccount(id)).toMatchObject({ status: 'booked', notes: 'Typed in a cellar' })
    Object.assign(s.papers[0], { answer: 'no', answered_at: s.stamp() })
    await app.st().openProject(id)
    app.st().mutate((p) => void (p.notes = 'One more thing'))
    await app.sync.syncNow()
    expect(app.st().project).toMatchObject({ quote: { declined: expect.any(String) }, notes: 'One more thing' })
    app.st().undo()
    expect(app.st().project).toMatchObject({ quote: { declined: expect.any(String) }, notes: 'Typed in a cellar' })
  })

  it('makes no second job where the phone has taken it in and the laptop is being worked on', async () => {
    const { a, id, on, phone, laptop, yes } = await sent()
    yes()
    // the phone hears of it, and the account cannot be written to
    s.refuse = (method, path) => (method === 'PATCH' && path.endsWith('/jobs') ? 'drop' : undefined)
    expect((await on(phone)).st().index.map((m) => m.status)).toEqual(['booked'])
    expect(inAccount(id).status).not.toBe('booked')
    s.refuse = undefined
    // meanwhile something is done on the laptop, where nothing has been heard
    laptop.pick()
    const busy = await page()
    await busy.st().openProject(id)
    busy.st().mutate((p) => void (p.notes = 'Typed on the laptop'))
    await busy.st().closeProject()
    for (const x of [laptop, phone, laptop, phone, laptop]) await on(x)
    expect(jobsOf(a.firm)).toEqual(['Rewire, 12 High Street'])
    expect(inAccount(id)).toMatchObject({ status: 'booked', notes: 'Typed on the laptop', quote: { accepted: expect.any(String) } })
  })
})

describe('what whoever is doing the work has ticked off elsewhere', () => {
  it('is put on by every device, and the build stays one build with all that has been done to it', async () => {
    const a = person(s, A, 'engineer', 'Alan')
    signIn(s, A, d)
    const first = await page()
    await first.st().createProject('12 High Street')
    const id = first.st().project!.id
    await first.st().closeProject()
    await first.sync.syncNow()
    const other = newDevice()
    signIn(s, A, other)
    const on = async (x: Device) => {
      x.pick()
      return page()
    }
    const inStep = async (x: Device) => (await on(x)).sync.syncNow()
    await inStep(other)
    const { stampOf } = await import('./decide')
    const heard = async (x: Device, words: string, when: string) => {
      const app = await on(x)
      const { putIn } = await import('../model/store')
      await putIn(id, (p) => void (p.occupier = words), (was) => stampOf(was, when), true)
      return app
    }
    const row = () => s.jobs.get([...s.jobs.keys()].find((k) => k.includes(id))!)!
    // on the one, which sends it, while the other is worked on and has not heard
    await heard(d, 'one', '2099-01-01T10:00:00.000Z').then((app) => app.sync.syncNow())
    expect(row().meta).toMatchObject({ updated: '2099-01-01T10:00:00.001Z', work: expect.any(String) })
    const busy = await on(other)
    await busy.st().openProject(id)
    busy.st().mutate((p) => void (p.notes = 'Done here'))
    await busy.st().closeProject()
    for (const x of [other, d, other, d]) await inStep(x)
    expect(jobsOf(a.firm)).toEqual(['12 High Street'])
    expect(row().data).toMatchObject({ notes: 'Done here' })
    expect(row().meta.work).toBeUndefined()
    // heard on both, which then are the same
    for (const x of [d, other]) await heard(x, 'two', '2099-01-01T11:00:00.000Z')
    for (const x of [other, d, other]) await inStep(x)
    expect(jobsOf(a.firm)).toEqual(['12 High Street'])
    expect(row().data).toMatchObject({ notes: 'Done here', occupier: 'two' })
    // work on both is still kept as two
    for (const [x, words] of [[d, 'On the phone'], [other, 'On the laptop']] as const) {
      const app = await on(x)
      await app.st().openProject(id)
      app.st().mutate((p) => void (p.notes = words))
      await app.st().closeProject()
    }
    for (const x of [d, other, other, d]) await inStep(x)
    expect(jobsOf(a.firm)).toEqual(['12 High Street', '12 High Street (second version)'])
  })
})
