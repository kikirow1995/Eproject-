// What somebody who has a copy only to look at is shown of a build.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { addConservatory, USUAL } from '../model/conservatory'
import { addRoom, newProject } from '../model/ops'
import { useStore } from '../model/store'
import type { Project } from '../model/types'
import { flatInk } from '../plan/ink'
import { Grip } from '../plan/Handles'
import { InfoBody } from './InfoCard'

// with no page to be on, what is drawn goes by the state that the store began with
const began = useStore.getInitialState()
const was = { ...began }
afterEach(() => void Object.assign(began, was))
const looking = (project: Project) => Object.assign(began, { project, ui: { ...was.ui, buildingId: project.buildings[0].id, levelId: project.buildings[0].levels[0].id } })
const words = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

function house() {
  const p = newProject('t')
  const b = p.buildings[0]
  const l = b.levels[0]
  const living = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(8, 6)), 'living')!
  b.roof = { kind: 'gable', pitch: 35, overhang: 0.3 }
  const r = addConservatory(p, { buildingId: b.id, levelId: l.id, at: v(4, 6.2) }, { ...USUAL, style: 'gable' })
  if (typeof r === 'string') throw new Error(r)
  return { p, living, r }
}

describe('a room pressed in a copy to look at', () => {
  it('has a ceiling so high, and a conservatory so much height under its glass', () => {
    const { p, living, r } = house()
    const said = (id: string) => {
      looking(p)
      return words(renderToStaticMarkup(createElement(InfoBody, { sel: { t: 'room', id } })))
    }
    expect(said(living.id)).toContain('Ceiling height 2.40 m')
    expect(said(r.id)).not.toContain('Ceiling height')
    expect(said(r.id)).toMatch(/Walls Glass .*Height 3\.0\d m at the most, under the glass/)
  })
})

describe('the handles on what is selected', () => {
  it('are there for whoever can change the build, and not for whoever only looks at it', () => {
    const { p } = house()
    const grip = () => renderToStaticMarkup(createElement(Grip, { ink: flatInk(50), q: v(1, 1), hit: 'edge:a:0', children: () => createElement('rect') }))
    looking(p)
    expect(grip()).toContain('data-hit="edge:a:0"')
    looking({ ...p, shared: { on: '2026-12-31', by: { name: 'Carter Electrical' } } as unknown as Project['shared'] })
    expect(grip()).toBe('')
  })
})
