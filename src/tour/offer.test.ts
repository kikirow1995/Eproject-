// The demos are offered to somebody who has never been here, and to nobody who has something to be getting on with.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useStore } from '../model/store'
import { offerDemos } from './state'

const shown = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('./Tour', () => ({ Tour: () => null }))
vi.mock('./tour', () => ({ showMenu: shown }))

describe('offering the demos on a first visit', () => {
  beforeEach(() => {
    shown.mockClear()
    useStore.setState((s) => ({ settings: { ...s.settings, welcomed: false }, ui: { ...s.ui, screen: 'home', explorer: false } }))
  })
  it('is done where nothing has been pressed yet', async () => {
    await offerDemos(() => false)
    expect(shown).toHaveBeenCalledTimes(1)
  })
  it('is not, over an example that has just been asked for and is still on its way', async () => {
    let pressed = false
    const offered = offerDemos(() => pressed)
    pressed = true
    await offered
    expect(shown).not.toHaveBeenCalled()
  })
  it('is not done twice, nor on another page', async () => {
    useStore.setState((s) => ({ ui: { ...s.ui, screen: 'settings' } }))
    await offerDemos(() => false)
    useStore.setState((s) => ({ settings: { ...s.settings, welcomed: true }, ui: { ...s.ui, screen: 'home' } }))
    await offerDemos(() => false)
    expect(shown).not.toHaveBeenCalled()
  })
})
