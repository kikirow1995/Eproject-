import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStore } from '../model/store'
import { opensQuick, openThisWay } from './way'

const S = () => useStore.getState()

describe('which way a new certificate opens', () => {
  beforeEach(() => {
    const device = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => device.get(k) ?? null, setItem: (k: string, v: string) => void device.set(k, v) })
  })
  afterEach(() => void vi.unstubAllGlobals())
  it('is one thing at a time, until the whole form has been chosen on this device', () => {
    expect(opensQuick()).toBe(true)
    openThisWay(false)
    expect(opensQuick()).toBe(false)
    openThisWay(true)
    expect(opensQuick()).toBe(true)
  })
})

describe('which way the one that is open is being gone through', () => {
  beforeEach(() => S().setUi({ certId: 'a', certQuick: true }))

  it('stays with it while another page is looked at', () => {
    S().setUi({ tab: 'circuits' })
    S().setUi({ tab: 'certs' })
    expect(S().ui.certQuick).toBe(true)
    S().jump({ tab: 'certs', certId: 'a' })
    expect(S().ui.certQuick).toBe(true)
  })
  it('is not said of the next one that is opened, from wherever that is', () => {
    S().setUi({ certId: 'b' })
    expect(S().ui.certQuick).toBeUndefined()
    S().setUi({ certQuick: false })
    // the phone's own Back, to the list
    S().setUi({ certId: undefined })
    expect(S().ui.certQuick).toBeUndefined()
  })
  it('is what is said of it as it is opened', () => {
    S().setUi({ certId: 'b', certQuick: false })
    expect(S().ui.certQuick).toBe(false)
  })
})
