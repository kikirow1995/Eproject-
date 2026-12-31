import { describe, expect, it } from 'vitest'
import { MOST_FILES, tidyResults, tidySent } from '../../supabase/functions/_shared/chatSay'

const thumb = (letters: number) => `data:image/jpeg;base64,${'A'.repeat(letters)}`

describe('what came of what the app was asked to do', () => {
  const made = (x: unknown) => tidyResults([{ id: 'use_1', text: 'Kept.', did: 'Made it', made: x }])[0]
  it('says which one in the library it was about', () => {
    expect(made('0b9c7e52-64f1-4c7a-9d8e-2f1a3b4c5d6e').made).toBe('0b9c7e52-64f1-4c7a-9d8e-2f1a3b4c5d6e')
    expect(made('chair_1').made).toBe('chair_1')
  })
  it('and nothing that is not the number of one', () => {
    for (const x of ['', 'a b', '<img src=x>', '../../x', 'a'.repeat(61), 4, null, ['chair'], { id: 'chair' }]) expect(made(x), JSON.stringify(x)).not.toHaveProperty('made')
  })
})

describe('what somebody sends with it', () => {
  const pages = (n: number, read: number, small: number) => Array.from({ length: n }, (_, i) => ({ id: `file_${i}`, name: `Page ${i}`, label: 'Ground floor', kind: 'page', read: 'é"\n'.repeat(read / 3), thumb: thumb(small) }))
  it('keeps the small ones to show in the chat, where there is room for them', () => {
    const { files } = tidySent({ words: 'Build this', files: pages(MOST_FILES, 300, 9000) })
    expect(files).toHaveLength(MOST_FILES)
    expect(files.every((f) => f.thumb)).toBe(true)
  })
  it('fits on the line that is kept of it with a great deal read off every page: Claude is told all of that, and the last of the small ones go', () => {
    const { files } = tidySent({ words: 'Build this', files: pages(MOST_FILES, 6000, 15000) })
    // what the line may hold, in letters: the database puts a space or two in as well
    expect(JSON.stringify({ files }).length).toBeLessThan(590000)
    expect(files.map((f) => f.read.length)).toEqual(Array(MOST_FILES).fill(5999))
    expect(files[0].thumb).not.toBe('')
    expect(files.at(-1)!.thumb).toBe('')
  })
})
