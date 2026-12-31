/// <reference types="node" />
// A stylesheet that comes with a page stays for good once that page has been fetched, and pages are fetched ahead of being opened. So what
// one of them says of a name holds for everything of that name all over the app: a lesson's 3D was once called what a stage on Progress is
// called, and Progress lay in a heap for everybody who had lessons.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const sheets = (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.css')).map((f) => f.split('\\').join('/')).sort()

/** The parts of a list of selectors, not split inside brackets. */
function apart(list: string) {
  const out = ['']
  let deep = 0
  for (const ch of list) {
    if (ch === '(') deep++
    if (ch === ')') deep--
    if (ch === ',' && !deep) out.push('')
    else out[out.length - 1] += ch
  }
  return out.map((s) => s.trim())
}

/** The names a sheet gives a look by themselves, wherever they stand. */
function byThemselves(css: string) {
  const names = new Set<string>()
  for (const [, list] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^{}]*\}/g)) for (const s of apart(list)) {
    const one = /^\.([\w-]+)(?::[\w-]+(?:\([^)]*\))?)*$/.exec(s)
    if (one) names.add(one[1])
  }
  return names
}

/** Everything that a sheet says of whatever these words are in the name of, with the names that it is said of. */
const about = (css: string, name: RegExp) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, list, says]) => ({ list: list.trim(), says })).filter((x) => name.test(x.list))

it('keeps what the app says clear of the strip along the top, whichever of the two is there', () => {
  // the sheets of the two themselves each speak of their own
  const lost = sheets.filter((f) => !/^(tour|try)\//.test(f)).flatMap((f) => about(readFileSync(join('src', f), 'utf8'), /\.toast(?![\w-])/).filter(({ says }) => /--tour-h/.test(says) !== /--try-h/.test(says)).map(({ list }) => `${f}: ${list}`))
  expect(lost).toEqual([])
  // and where Quick fill has it at the top, and where a phone lies on its side, it asks after them
  const asks = ['certs/quickcert.css', 'styles.css'].map((f) => about(readFileSync(join('src', f), 'utf8'), /\.toast$/).filter(({ says }) => /--try-h/.test(says)).length)
  expect(asks).toEqual([4, 1])
})

it('gives no name a look in two stylesheets, but for those that add to the one thing there is of it', () => {
  const where = new Map<string, string[]>()
  for (const f of sheets) for (const n of byThemselves(readFileSync(join('src', f), 'utf8'))) where.set(n, [...(where.get(n) ?? []), f])
  expect(where.size).toBeGreaterThan(1000)
  // each of these is one and the same thing in all of its sheets
  const one = ['app', 'cert-main', 'cx-quick', 'cx-word-btn', 'fault', 'hud-actions', 'hud-top', 'joystick', 'modal', 'modal-foot', 'workspace']
  expect([...where].filter(([n, at]) => at.length > 1 && !one.includes(n)).map(([n, at]) => `${n}: ${at.join(', ')}`)).toEqual([])
})
