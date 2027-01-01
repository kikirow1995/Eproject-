import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'

// where there is no screen the stores give what they had to begin with. Here they give what is in them
vi.mock('zustand', async (real) => {
  const z = await real<typeof import('zustand')>()
  const made = (init: StateCreator<unknown>) => {
    const store = z.createStore(init)
    return Object.assign((pick: (s: unknown) => unknown = (s) => s) => pick(store.getState()), store)
  }
  return { ...z, create: (init?: StateCreator<unknown>) => (init ? made(init) : made) }
})

import { buildDemo } from '../model/demo'
import { metaOf, useStore } from '../model/store'
import ExampleBar from './ExampleBar'

const css = readFileSync('src/features/example.css', 'utf8')
/** What is hidden in it until there is room. */
const hidden = /((?:\.[\w-]+,?\s*)+)\{\s*display: none;/.exec(css)![1].match(/[\w-]+/g)!
/** All that the strip says, and what is left of it on a phone. */
const said = () => {
  const html = renderToStaticMarkup(createElement(ExampleBar))
  const words = (x: string) => x.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
  const short = hidden.reduce((x, c) => x.replace(new RegExp(`<span class="${c}">[^<]*</span>`, 'g'), ''), html)
  return { all: words(html), short: words(short) }
}

describe('the strip over an example', () => {
  const was = useStore.getState()
  beforeEach(() => useStore.setState({ project: { ...buildDemo(), example: 'home' }, index: [] }))
  afterEach(() => useStore.setState(was, true))

  it('says that it is one, with the way to see it as they do, to keep a copy and to close it', () => {
    expect(said()).toEqual({ all: 'An example. Everybody in it is made up, and nothing is savedAs they see it Keep a copy Close', short: 'An exampleAs they see it Keep a copy Close' })
  })

  it('takes one line over a copy that was kept, on a phone as well: the rest is said where there is room for it', () => {
    useStore.setState((s) => ({ index: [metaOf(s.project!)] }))
    expect(said()).toEqual({ all: 'A copy of an example. It stays on this device, and nothing on it counts as yoursStart a build from it', short: 'A copy of an exampleStart a build' })
    expect(css).not.toMatch(/flex-wrap/)
  })
})
