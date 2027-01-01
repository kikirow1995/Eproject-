import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice, openApp } from '../platform/fakeDevice'
import { buildDemo } from './demo'
import { takesAWhile } from './opening'
import type { Project } from './types'

/** As much of a page as this needs: what has been put on it, and what had been by each time that it was drawn. */
let page: { textContent: string }[]
let drawn: string[]
let frame: (() => void)[]
let device: ReturnType<typeof fakeDevice>
beforeEach(() => {
  device = fakeDevice()
  page = []
  drawn = []
  frame = []
  const createElement = () => {
    const el = { textContent: '', className: '', style: {}, setAttribute: () => undefined, remove: () => void (page = page.filter((x) => x !== el)) }
    return el
  }
  vi.stubGlobal('document', { ...document, hidden: false, createElement, body: { append: (el: { textContent: string }) => void page.push(el) } })
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
    frame.push(fn)
    setTimeout(() => {
      drawn.push(page.map((x) => x.textContent).join())
      fn()
    })
  })
})
afterEach(() => void vi.unstubAllGlobals())
const big = (name: string): Project => {
  const p = buildDemo()
  p.name = name
  // twice as much in it as there is in the example
  p.points.push(...structuredClone(p.points).map((x) => ({ ...x, id: `${x.id}-2` })))
  return p
}

describe('a job on its way on to the screen', () => {
  it('is named on the page before the work on it begins, and no longer once it is there', async () => {
    const app = await openApp()
    const p = big('Mill Lane')
    expect(takesAWhile(p.points.length)).toBe(true)
    await app.getState().importProject(p)
    expect(drawn).toEqual(['Opening Mill Lane…'])
    expect(page).toEqual([])
    await app.getState().closeProject()
    let there: string | undefined
    const stop = app.subscribe((s, was) => {
      if (s.project && !was.project) there = page.map((x) => x.textContent).join()
    })
    await app.getState().openProject(p.id)
    stop()
    expect(app.getState().project?.name).toBe('Mill Lane')
    expect(drawn).toEqual(['Opening Mill Lane…', 'Opening Mill Lane…'])
    // it is there right up to when the job takes its place
    expect(there).toBe('Opening Mill Lane…')
    expect(page).toEqual([])
    await app.getState().lookAt({ ...p, id: 'theirs', name: '' })
    expect(drawn.at(-1)).toBe('Opening…')
    expect(page).toEqual([])
  })

  it('is not kept back for a picture when it is a small one, or when nobody can see the page', async () => {
    const app = await openApp()
    await app.getState().createProject('Small')
    expect(app.getState().project?.name).toBe('Small')
    expect(frame).toEqual([])
    ;(document as unknown as { hidden: boolean }).hidden = true
    await app.getState().importProject(big('Out of sight'))
    expect(app.getState().project?.name).toBe('Out of sight')
    expect(frame).toEqual([])
    expect(page).toEqual([])
  })

  /** With two jobs on the device, Mill Lane which takes a while and Small which does not, and Small open. */
  const two = async () => {
    const app = await openApp()
    const p = big('Mill Lane')
    await app.getState().importProject(p)
    await app.getState().createProject('Small')
    frame = []
    return { app, p, small: app.getState().project!.id, kept: (id: string) => device.kept.get(`project:${id}`) as Project }
  }

  it('comes in the order that was asked for: what was pressed last is what is left on the screen', async () => {
    const { app, p, small } = await two()
    const { openProject, closeProject, lookAt } = app.getState()
    await Promise.all([openProject(p.id), openProject(small)])
    expect(frame).toHaveLength(1)
    expect(app.getState().project?.name).toBe('Small')
    expect(device.kept.get('last')).toBe(small)
    await Promise.all([openProject(p.id), closeProject()])
    expect(app.getState().project).toBeNull()
    expect(app.getState().ui.screen).toBe('home')
    expect(device.kept.has('last')).toBe(false)
    await Promise.all([lookAt({ ...p, id: 'theirs', name: 'Theirs' }), openProject(small)])
    expect(app.getState().project?.name).toBe('Small')
    expect(app.getState().ui.from).toBeUndefined()
    // one that cannot be opened does not stand in the way of the next
    await Promise.allSettled([app.getState().importProject({ ...big('Broken'), buildings: [null] } as unknown as Project), openProject('nowhere'), openProject(p.id)])
    expect(app.getState().project?.name).toBe('Mill Lane')
    expect(page).toEqual([])
  })

  it('loses nothing that is done to the one on the screen before it has taken its place', async () => {
    const { app, p, small, kept } = await two()
    const whileDrawn = (fn: () => void) => vi.stubGlobal('requestAnimationFrame', (go: () => void) => void setTimeout(() => (fn(), go())))
    whileDrawn(() => app.getState().mutate((d) => void (d.ref = 'typed at the last moment')))
    await app.getState().openProject(p.id)
    expect(app.getState().project?.name).toBe('Mill Lane')
    expect(kept(small).ref).toBe('typed at the last moment')
    // the same one opened again: what was done to it is on it
    await app.getState().openProject(p.id)
    expect(app.getState().project?.ref).toBe('typed at the last moment')
    whileDrawn(() => undefined)
    // and while the next is being read off the device
    const going = app.getState().openProject(small)
    setTimeout(() => app.getState().mutate((d) => void (d.ref = 'later still')))
    await going
    expect(app.getState().project?.name).toBe('Small')
    expect(kept(p.id).ref).toBe('later still')
  })

  it('is read once the page has been drawn, so that what came in from the account meanwhile is what is shown', async () => {
    const { app, p } = await two()
    const { takeFromAccount } = await import('./store')
    let came: Promise<boolean> | undefined
    vi.stubGlobal('requestAnimationFrame', (go: () => void) => {
      came = takeFromAccount({ ...p, name: 'Mill Lane, rewired', updated: '2100-01-01T00:00:00.000Z' })
      void came.then(() => setTimeout(go))
    })
    await app.getState().openProject(p.id)
    expect(await came).toBe(true)
    expect(app.getState().project?.name).toBe('Mill Lane, rewired')
  })

  it('is not left named there when it cannot be opened', async () => {
    const app = await openApp()
    await app.getState().openProject('nowhere')
    expect(app.getState().said?.text).toBe('That build could not be loaded.')
    expect(page).toEqual([])
    await expect(app.getState().importProject({ ...big('Broken'), buildings: [null] } as unknown as Project)).rejects.toThrow()
    expect(page).toEqual([])
  })

  it('gives way to anything else that is said, and is not left standing whatever happens', async () => {
    const app = await openApp()
    // the one that the app itself has hold of
    const { opened, opening } = await import('./opening')
    opening('Mill Lane')
    app.getState().toast('There is no room left on this device.')
    expect(page).toEqual([])
    vi.useFakeTimers()
    opening('Mill Lane')
    vi.advanceTimersByTime(19_000)
    expect(page).toHaveLength(1)
    vi.advanceTimersByTime(2_000)
    expect(page).toEqual([])
    // and is said again the next time
    opening('Mill Lane')
    expect(page).toHaveLength(1)
    vi.useRealTimers()
    opened()
  })
})
