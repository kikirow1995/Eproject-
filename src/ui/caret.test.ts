/// <reference types="node" />
// A box of more than one line that takes the cursor by itself has to have it after the words that are in it. A browser puts it before them,
// so somebody who came back to half a message and went on typing had the second half in front of the first.
import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const pages = (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx')).map((f) => [f.split('\\').join('/'), readFileSync(`src/${f}`, 'utf8')] as const)

/** What is said of a box, from its name to the end of the tag: what is in braces can have a > of its own. */
function tag(page: string, from: number): string {
  let deep = 0
  for (let i = from; i < page.length; i++) {
    if (page[i] === '{') deep++
    else if (page[i] === '}') deep--
    else if (page[i] === '>' && !deep) return page.slice(from, i)
  }
  return page.slice(from)
}

it('has the cursor after what is in a box already, wherever it goes there by itself', () => {
  const boxes = pages.flatMap(([f, page]) => [...page.matchAll(/<textarea\b/g)].map((m) => [f, tag(page, m.index)] as const))
  expect(boxes.length).toBeGreaterThan(15)
  // one that only takes it while there is nothing in it has nowhere else to put it
  const taken = boxes.filter(([, t]) => /\bautoFocus\b/.test(t) && !/\bautoFocus=\{!/.test(t))
  expect(taken.length).toBeGreaterThan(1)
  expect(taken.filter(([, t]) => !t.includes('afterIt')).map(([f]) => f)).toEqual([])
})
it('and wherever it is put there', () => {
  // a box that is known by name, and one that is looked for among others, which may be one of more than one line. (In ui/kit.tsx only the Tab
  // key is passed on, from the last thing in a window to the first, and where that leaves the cursor is for the browser to say.)
  const put = pages.filter(([, page]) => [...page.matchAll(/const (\w+) = useRef<HTMLTextAreaElement>/g)].some(([, box]) => page.includes(`${box}.current?.focus(`) || page.includes(`typeOn(${box}.current`)))
  const looked = pages.filter(([f, page]) => f !== 'ui/kit.tsx' && (page.includes('.focus(') || page.includes('typeOn('))).filter(([, page]) => /(querySelector|querySelectorAll|matches)(<\w+>)?\('[^'\n]*\btextarea\b/.test(page))
  expect(put.length).toBeGreaterThan(3)
  expect(looked.length).toBeGreaterThan(4)
  for (const [f, page] of [...put, ...looked]) expect([f, /\b(afterIt|typeOn)\(/.test(page)]).toEqual([f, true])
  expect(put.filter(([, page]) => [...page.matchAll(/const (\w+) = useRef<HTMLTextAreaElement>/g)].some(([, box]) => page.includes(`${box}.current?.focus(`))).map(([f]) => f)).toEqual([])
})
