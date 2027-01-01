// What is worked out while somebody types on a certificate. The page is drawn anew at every key, so what goes through the whole
// job, over every appliance and light there is, is not to be done each time.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { addLevel, addPoint, newProject } from '../model/ops'
import { defaultSettings, useStore } from '../model/store'
import { newCertificate } from './autofill'
import { CertsTab } from './CertsTab'
import * as register from './register'

vi.mock('./register', { spy: true })

it('says that the job has moved on by what the check found, which waits, and leaves the list behind it until that is shown', () => {
  const s = defaultSettings()
  const p = newProject('3 Mill Lane')
  const b = p.buildings[0]
  const level = b.levels[0] ?? addLevel(p, b.id)
  const light = () => addPoint(p, 'emergency-light', { buildingId: b.id, levelId: level.id, x: 1, y: 1, h: 2.4, angle: 0 })
  light()
  p.certificates = [newCertificate('el-periodic', p, s), newCertificate('el-monthly', p, s)]
  light()
  const store = useStore.getInitialState()
  const says = (certId?: string) => {
    vi.clearAllMocks()
    // what is drawn into a string is drawn from what the store began with
    Object.assign(store, { project: p, ui: { ...store.ui, certId } })
    return renderToStaticMarkup(createElement(CertsTab)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  }
  const { isStale, attention, registerRow } = vi.mocked(register)
  expect(says(p.certificates[0].id)).toMatch(/The build has moved on\. .*Bring it up to date/)
  expect([isStale, attention, registerRow].map((f) => f.mock.calls.length)).toEqual([0, 0, 0])
  // the list says it of both of them, once it is the list that is looked at
  expect(says()).toContain('Needs attention')
  expect([attention, registerRow].map((f) => f.mock.calls.length)).toEqual([2, 2])
})
