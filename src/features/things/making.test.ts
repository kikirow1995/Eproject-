// Beginning one of their own: whose it is, and when it is not begun at all.

import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { useAccount, type Standing } from '../../account/state'
import { loadShelf, shelfNow, type LibThing } from '../../model/library'
import { MOST, useMade } from '../../model/made'
import { defaultSettings, STOPPED, useStore } from '../../model/store'
import { begin, change, MAKING, put, useMaking } from './making'

const S = () => useStore.getState()
const chair = (): LibThing => shelfNow().get('office-chair')!
const said = () => S().said?.text
const NONE = useMade.getState()
beforeAll(() => loadShelf())
beforeEach(() => {
  put()
  useStore.setState({ settings: defaultSettings(), locked: false, said: undefined })
  useMade.setState(NONE, true)
  S().setUi({ screen: 'things', thingId: 'office-chair' })
})

describe('making one like it', () => {
  it('opens what is to be filled in, and goes back to it as it was left', async () => {
    await begin(chair())
    expect([S().ui.thingId, useMaking.getState().now?.name]).toEqual([MAKING, 'Office chair (2)'])
    change('name', () => ({ name: 'Tall chair' }))
    S().setUi({ thingId: 'office-chair' })
    await begin(chair())
    expect([S().ui.thingId, useMaking.getState().now?.name]).toEqual([MAKING, 'Tall chair'])
  })

  it('is not begun with a membership that is not running, and neither is changing one: that is said there and then', async () => {
    useStore.setState({ locked: true })
    for (const same of [undefined, true] as const) {
      useStore.setState({ said: undefined })
      await begin(chair(), same)
      expect([said(), S().ui.thingId, useMaking.getState().now]).toEqual([STOPPED, 'office-chair', undefined])
    }
  })

  it('is not begun in a library that is full, where what is there can still be changed', async () => {
    S().setSettings((s) => void (s.myThings = Array.from({ length: MOST }, (_, i) => ({ ...chair(), id: `m${i}`, name: `Chair ${i}` }))))
    await begin(chair())
    expect([said(), useMaking.getState().now]).toEqual([`Your library is full: ${MOST} is the most. Take out what you do not use.`, undefined])
    await begin(S().settings.myThings![0], true)
    expect(useMaking.getState().now?.name).toBe('Chair 0')
  })

  it('is nothing to whoever comes after them at the same device', async () => {
    const me = (id: string) => ({ phase: 'in', me: { id, role: 'engineer', may: true } as Standing }) as const
    useAccount.setState(me('one'))
    await begin(chair())
    useAccount.setState(me('one'))
    expect(useMaking.getState().now).toBeDefined()
    useAccount.setState(me('two'))
    expect(useMaking.getState().now).toBeUndefined()
    useAccount.setState({ phase: 'out', me: undefined })
  })
})
