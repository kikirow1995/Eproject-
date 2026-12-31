/// <reference types="node" />
// What everybody waits for before the first page is up. Whatever a file brings in with a plain `import` comes along with it, so one line
// in a small file can put a big one in front of everybody, every time they open the app. What is asked for with import() comes later.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = resolve('src')

const find = (from: string, to: string) => {
  const at = resolve(dirname(from), to.replace(/\?.*$/, ''))
  return ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((x) => at + x).find((x) => existsSync(x) && statSync(x).isFile())
}
/** Only types are brought in by it, and those are gone once the app is built. */
const onlyTypes = (names: string) => {
  const inside = /\{([^}]*)\}/.exec(names)?.[1]
  return inside !== undefined && !/^\s*[\w*]/.test(names.replace(/\{[^}]*\}/, '').replace(/from\s*$/, '').replace(/,/g, '')) && inside.split(',').every((x) => !x.trim() || x.trim().startsWith('type '))
}

/** Every file that comes with these, each with the one that brought it, and every package. */
function comesWith(start: string[]) {
  const files = new Map<string, string>()
  const packages = new Map<string, string>()
  const go = (file: string, by: string) => {
    if (files.has(file)) return
    files.set(file, by)
    if (!/\.tsx?$/.test(file)) return
    for (const [, names = '', from] of readFileSync(file, 'utf8').matchAll(/^\s*(?:import|export)\s+(?!type\b)([^'"()]*?from\s+)?['"]([^'"]+)['"]/gm)) {
      if (onlyTypes(names)) continue
      const next = from.startsWith('.') ? find(file, from) : undefined
      if (next) go(next, file)
      else if (!from.startsWith('.') && !packages.has(from)) packages.set(from, file)
    }
  }
  for (const s of start) go(resolve(SRC, s), '')
  return { files, packages }
}

const { files, packages } = comesWith(['main.tsx', 'account/Gate.tsx', 'App.tsx'])
const code = [...files.keys()].filter((f) => /\.tsx?$/.test(f))
const named = (f: string) => relative(SRC, f)
/** The way it got there, to say which line to look at. */
const way = (f: string): string => (files.get(f) ? `${named(f)} < ${way(files.get(f)!)}` : named(f))

describe('the first page', () => {
  it('does not wait for anything that is only wanted later', () => {
    // each of these is big, or grows with every round of work, and has a page of its own that fetches it
    const later = /^(three|print|films|certiphase|model\/shelf|model\/examples|lessons)\/|^(platform\/pdf|certs\/(forms|pdf|check|autofill|convert|easycert|equipment|faults)|elec\/(faults|odd|looks\/\w+)|model\/(demo|surfaces|look3|search)|tour\/(script|firm|Tour)|ai\/Chat|features\/(Lab|Inspector|ModelTab|TestTab|CircuitsTab|MoreTab|Find|ProgressTab|Photos|Materials|Jobs|JobMenu|Booking|Client|NewJob|Papers|Who|OnThisDevice|Faults|answer|Round|WhySheet))\.tsx?$/
    expect(code.filter((f) => later.test(named(f))).map(way)).toEqual([])
    expect([...packages].filter(([p]) => /^(three|jspdf|pdfjs|dejavu)/.test(p)).map(([p, by]) => `${p} < ${way(by)}`)).toEqual([])
  })

  it('has no more in front of it than it had', () => {
    // as written, with its comments: about a quarter of it is what is sent
    expect(Math.round(code.reduce((n, f) => n + statSync(f).size, 0) / 1024)).toBeLessThan(1600)
  })
})
