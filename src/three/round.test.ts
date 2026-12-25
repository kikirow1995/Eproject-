import { beforeEach, describe, expect, it } from 'vitest'
import { newProject } from '../model/ops'
import { defaultLayers, useStore } from '../model/store'
import { showRound } from './round'

const ui = () => useStore.getState().ui
const state = () => ({ round: !!ui().round, plain: !!ui().layers.plain })

describe('showing somebody round', () => {
  beforeEach(() => {
    showRound(false)
    useStore.setState({ project: newProject('Test') })
    useStore.getState().setUi({ mode: 'walk', round: undefined, layers: { ...defaultLayers } })
  })
  it('is done with the job as it will look, and puts back what was there', () => {
    showRound(true)
    expect(state()).toEqual({ round: true, plain: true })
    showRound(false)
    expect(state()).toEqual({ round: false, plain: false })
  })
  it('leaves it as it will look where it was shown that way before', () => {
    useStore.getState().setLayers({ plain: true })
    showRound(true)
    showRound(false)
    expect(state()).toEqual({ round: false, plain: true })
  })
  it('leaves the wiring on show where it was asked for on the way', () => {
    showRound(true)
    useStore.getState().setLayers({ plain: false })
    showRound(false)
    expect(state()).toEqual({ round: false, plain: false })
  })
  it('is over when the walk is left, whichever way that is', () => {
    showRound(true)
    useStore.getState().setUi({ mode: '2d' })
    expect(state()).toEqual({ round: false, plain: false })
    useStore.getState().setUi({ mode: 'walk' })
    showRound(true)
    useStore.setState({ project: newProject('Another') })
    expect(state()).toEqual({ round: false, plain: false })
  })
  it('that was begun from outside, on a page made for it, stays as it will look afterwards', () => {
    useStore.getState().setLayers({ plain: true })
    useStore.getState().setUi({ round: true })
    showRound(false)
    expect(state()).toEqual({ round: false, plain: true })
  })
})
