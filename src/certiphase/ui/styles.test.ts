// The styles, read as they are written, for what a build would spoil without saying so.

import { describe, expect, it } from 'vitest'

// (asked for in a glob, as other files are, a style sheet comes to a test empty)
const { readFileSync } = (await import('node:fs' as string)) as { readFileSync(f: URL, as: 'utf8'): string }
const css = readFileSync(new URL('../certiphase.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, who, what]) => [who.trim(), what] as const)

describe('styles', () => {
  it('never set the width of the letters beside the whole font', () => {
    expect(rules.length).toBeGreaterThan(500)
    // the two are put into one as it is built, which no browser will take, and the lettering is lost
    expect(rules.filter(([, x]) => /(^|[;\s])font\s*:/.test(x) && /font-stretch\s*:/.test(x)).map(([who]) => who)).toEqual([])
  })
  it('begin no class twice, where the second would change whatever the first is on', () => {
    // those that only hold on some screens are not the beginning of one
    const plain = css.replace(/@(media|container|supports|keyframes)[^{]*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '')
    const begun = [...plain.matchAll(/([^{}]+)\{[^{}]*\}/g)].map(([, who]) => who.trim()).filter((who) => /^\.cp-[\w-]+$/.test(who))
    expect(begun.length).toBeGreaterThan(200)
    expect(begun.filter((who, i) => begun.indexOf(who) !== i)).toEqual([])
  })
  it('go by what can be seen of a phone’s screen, never by vh, which is taller than it', () => {
    expect(rules.filter(([, x]) => /\d(\.\d+)?l?vh\b/.test(x)).map(([who]) => who)).toEqual([])
  })
})
