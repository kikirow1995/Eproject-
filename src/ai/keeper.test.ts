import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { loadShelf, type LibThing } from '../model/library'
import { keepMine, madeBy, useMade } from '../model/made'
import { readThing } from '../model/readthing'
import { defaultSettings, useStore } from '../model/store'
import { asItWas, keeper, wasBefore } from './keeper'

/** A stool of theirs, in some colour. */
const stool = (id: string, v: number, tone: string, name = 'Stool'): LibThing => readThing({ id, v, kind: 'item', group: 'Seating', name, made: 'you', spec: { code: 'STL', parts: [{ s: 'box', size: [0.4, 0.05, 0.4], at: [0, 0.45, 0], tone }] } }).thing!
const NONE = useMade.getState()
const tone = (id: string) => (madeBy(id)?.spec as { parts: { tone: string }[] } | undefined)?.parts[0].tone

describe('one of theirs that the AI has changed', () => {
  beforeAll(loadShelf)
  beforeEach(() => {
    useStore.setState({ settings: defaultSettings(), locked: false })
    useMade.setState(NONE, true)
  })

  it('can be had as it was before that, however many goes there were at it', () => {
    keepMine(stool('a', 1, '#112233'))
    keeper.keep(stool('a', 2, '#aa0000'))
    keeper.keep(stool('a', 3, '#bb0000', 'Red stool'))
    asItWas(madeBy('a')!)
    expect([madeBy('a')?.name, tone('a'), madeBy('a')?.v]).toEqual(['Stool', '#112233', 4])
    // that is all there is to go back to
    expect(wasBefore(madeBy('a')!)).toBeUndefined()
    // and it was no mistake after all
    useStore.getState().said?.more?.run()
    expect([madeBy('a')?.name, tone('a')]).toEqual(['Red stool', '#bb0000'])
  })

  it('is theirs again once they have changed it themselves, and it is that which there is a way back to', () => {
    keepMine(stool('b', 1, '#112233'))
    keeper.keep(stool('b', 2, '#aa0000'))
    keepMine(stool('b', 3, '#00aa00'))
    expect(wasBefore(madeBy('b')!)).toBeUndefined()
    keeper.keep(stool('b', 4, '#0000aa'))
    asItWas(madeBy('b')!)
    expect(tone('b')).toBe('#00aa00')
  })

  it('is one that was there before: what the AI made itself, and then put right, is only what it is now', () => {
    keeper.keep(stool('c', 1, '#112233'))
    keeper.keep(stool('c', 2, '#aa0000'))
    expect(wasBefore(madeBy('c')!)).toBeUndefined()
    // but what they have made of it since is theirs
    keepMine(stool('c', 3, '#00aa00'))
    keeper.keep(stool('c', 4, '#0000aa'))
    expect(wasBefore(madeBy('c')!)).toMatchObject({ v: 3 })
  })
})
