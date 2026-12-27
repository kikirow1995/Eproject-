import { describe, expect, it } from 'vitest'

// Everything there is goes inside the wrapper that has the two sides of the app along the top. A name of it that is used
// for something else as well — the switch between builds and certificates once had it — says how that is to look on every
// page of whoever has both: the bar over the 3D view ran off the edge of a folded phone, and only for the creator.
describe('what the whole app is wrapped in', () => {
  const css = import.meta.glob('../**/*.css', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  it('is styled in one place and nowhere else', () => {
    const uses = Object.entries(css).filter(([, text]) => /\.(sides|side-bar|side-page)(?![\w-])/.test(text.replace(/\/\*[\s\S]*?\*\//g, '')))
    expect(uses.map(([f]) => f)).toEqual(['./team.css'])
  })
})
