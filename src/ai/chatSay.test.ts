import { describe, expect, it, vi } from 'vitest'
import { MOST_FILES, MOST_WORDS, tidyResults, tidySent, titleOf } from '../../supabase/functions/_shared/chatSay'
import { pageWords } from './attach'

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
// it is for the server, and is not made with the app. Nothing here gets as far as Claude: `test.alias` in vite.config.ts has something in its place
const at = '../../supabase/functions/_shared/chat.ts'
const server = (await import(at)) as { send: (kit: unknown, who: unknown, body: unknown) => Promise<Response> }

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

describe('letters that the database will not take', () => {
  it('are gone from all that is put down, wherever they came in, and an emoji is left whole', () => {
    const s = tidySent({ words: 'Build\u0000 this 🔥', app: 'On\u0000 the plan', files: [{ id: 'file_1', name: 'pl\u0000an.pdf', label: '\ud83d', note: '', read: '4.2\u0000 m', kind: 'plan' }], job: { id: 'j1', name: 'Mr\u0000 First' } })
    expect(s).toMatchObject({ words: 'Build this 🔥', app: 'On the plan', files: [{ name: 'plan.pdf', label: '\ufffd', read: '4.2 m' }], job: { name: 'Mr First' } })
    // and half of one that is left where the words are cut off
    expect(titleOf({ words: '🔥'.repeat(60), files: [] })).toMatch(/^(🔥){33}\ufffd…$/u)
    expect(tidyResults([{ id: 'use_1', text: 'Kept.', did: 'Made\u0000 it' }])[0].did).toBe('Made it')
  })
  it('are gone before that from what is read off a page of a PDF', () => {
    expect(pageWords([{ s: '\u0000', x: 0, y: 0 }, { s: '4.2\u0000 m', x: 1, y: 1 }], 100, 100)).toBe('4.2 m (1% across, 1% down)')
  })
})

describe('more than can be sent at once', () => {
  it('is said to have been more, so that it is not taken for the whole of it', () => {
    const { words } = tidySent({ words: 'a'.repeat(MOST_WORDS + 1) })
    expect(words).toMatch(/^a{20000}\n\(There was more than this\./)
    expect(tidySent({ words: 'a'.repeat(MOST_WORDS) }).words).toHaveLength(MOST_WORDS)
  })
})

describe('a chat that could not be begun', () => {
  /** The account's lists, and one of them that says no. */
  function lists(no: string) {
    const chats: Record<string, unknown>[] = []
    const db = async (path: string, init: { method?: string; body?: Record<string, unknown> } = {}) => {
      if (init.method && path.startsWith(no)) throw new Error('database: 500')
      if (path.startsWith('rpc/')) return { may: true, pays: true, room: 500, models: null, effort: 'high' }
      if (path.startsWith('ai_files')) return init.method ? [] : [{ id: 'file_1' }]
      if (!path.startsWith('ai_chats')) return init.method ? [{ id: 1, ...init.body }] : []
      const id = /[?&]id=eq\.([^&]+)/.exec(path)?.[1]
      const at = chats.findIndex((c) => c.id === id)
      if (init.method === 'POST') return [chats[chats.push({ id: '00000000-0000-4000-8000-000000000000', session: null, ...init.body }) - 1]]
      if (init.method === 'DELETE') return chats.splice(at, 1)
      if (init.method === 'PATCH') Object.assign(chats[at], init.body)
      return at < 0 ? [] : [{ ...chats[at] }]
    }
    return { chats, kit: { env: () => 'x', db } }
  }
  const files = [{ id: 'file_1', kind: 'plan', name: 'Plan' }]
  for (const no of ['ai_said', 'ai_files'])
    it(`holds no credit, is not left in the list, and does not shut one that was there (${no})`, async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { chats, kit } = lists(no)
      await expect(server.send(kit, { id: 'u1', role: 'engineer' }, { words: 'Build this', files })).rejects.toThrow('database: 500')
      expect(chats).toEqual([])
      const id = '11111111-1111-4111-8111-111111111111'
      chats.push({ id, title: 'Before', status: 'idle', held_cents: 0, session: null, last_at: new Date().toISOString() })
      await expect(server.send(kit, { id: 'u1', role: 'engineer' }, { chat: id, words: 'And this', files })).rejects.toThrow('database: 500')
      expect(chats).toMatchObject([{ id, status: 'idle', held_cents: 0 }])
      vi.restoreAllMocks()
    })
})
