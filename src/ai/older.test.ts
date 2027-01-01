// The app may be left open on a phone for days, and the server moves on meanwhile. What an older copy is given is what it can do, by the
// names that it has for it, and nothing is said to Claude of what it cannot.
import { describe, expect, it } from 'vitest'
import { forOlder, isOlder, OLDER } from '../../supabase/functions/_shared/older'

interface Tool {
  name: string
  description: string
  input_schema: { properties: Record<string, { description?: string; enum?: string[] }> }
}
// @ts-expect-error it is for the server, and has no types
const { TRADE, CUSTOMER } = (await import('../../supabase/ai/tools.mjs')) as { TRADE: Tool[]; CUSTOMER: Tool[] }

describe('a copy of the app from before jobs could be made', () => {
  it('is one that says nothing of what it can do, or less than there is', () => {
    expect([undefined, null, 1, 'x', 2, '2', 3].map(isOlder)).toEqual([true, true, true, true, false, false, false])
  })
  it('has the tools that it had, by the names it has for them', () => {
    expect(forOlder(TRADE).map((t) => t.name)).toEqual(['read_job', 'build', 'change', 'make', 'look', 'show', 'find', 'how', 'work_out', 'note', 'undo', 'certificate', 'quote', 'job', 'open_page', 'feedback', 'lesson'])
    expect(forOlder(CUSTOMER).map((t) => t.name)).toEqual(['read_job', 'look', 'show', 'find', 'how', 'suggest', 'ask_for_job', 'job', 'open_page', 'feedback'])
  })
  it('is told of nothing that it does not have', () => {
    for (const all of [TRADE, CUSTOMER]) {
      const was = JSON.stringify(all)
      const text = JSON.stringify(forOlder(all))
      for (const x of ['read_build', '"builds"', '"jobs"', 'jobs:', 'For jobs', 'Or \\"build\\" for']) {
        // each of them is there in what a newer one is given, or there would be nothing to take out of it
        if (all === TRADE) expect(was, x).toContain(x)
        expect(text, x).not.toContain(x)
      }
      const show = forOlder(all).find((t) => t.name === 'show')!
      expect(Object.keys(show.input_schema.properties)).toEqual(['id', 'building', 'floor', 'view'])
      // and what it is made from is as it was: the next one who asks may have the newest
      expect(JSON.stringify(all)).toBe(was)
    }
    expect(JSON.stringify(forOlder(TRADE))).toContain('Or \\"job\\" for the details of the build')
  })
  it('says how to come by the new one', () => {
    expect(OLDER).toMatch(/close the app and open it again/)
    for (const t of ['read_build', 'read_job', 'builds']) expect(OLDER).toContain(t)
  })
})
