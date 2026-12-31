// What is typed is never more than the tables in the account take: they would refuse all of it.

import { describe, expect, it } from 'vitest'
import { fitted, MORE_PAGES, ROOM } from './room'

const { readdirSync, readFileSync } = (await import('node:fs' as string)) as { readdirSync(at: URL): string[]; readFileSync(file: URL, how: 'utf8'): string }
const AT = new URL('../../../supabase/migrations/', import.meta.url)
const sql = readdirSync(AT).filter((f) => f.includes('certiphase')).sort().map((f) => readFileSync(new URL(f, AT), 'utf8')).join('\n')

/** These are made by the app and typed by nobody: cut short, they would be something else. */
const MADE = ['eproject', 'path', 'thumb', 'photo', 'type', 'icon']

describe('how much the account takes', () => {
  it('is what its tables say, for everything that somebody types', () => {
    const said: Record<string, Record<string, number>> = {}
    let table = ''
    for (const line of sql.split('\n')) {
      table = /^\s*(?:create|alter) table (?:if not exists )?public\.cp_(\w+)/.exec(line)?.[1] ?? table
      const [, name, most] = /\b\w+ text\b.*?check \(length\((\w+)\) (?:<=|between \d+ and) (\d+)\)/.exec(line) ?? []
      if (name && !MADE.includes(name)) (said[table] ??= {})[name] = Number(most)
    }
    expect(Object.keys(said).length).toBeGreaterThan(25)
    expect(ROOM).toEqual(said)
    expect(sql.match(/pages uuid\[\][^\n]*cardinality\(pages\) <= (\d+)/g)).toHaveLength(2)
    expect([...sql.matchAll(/pages uuid\[\][^\n]*cardinality\(pages\) <= (\d+)/g)].map(([, n]) => Number(n))).toEqual([MORE_PAGES, MORE_PAGES])
  })
})

describe('what is being saved', () => {
  it('has the end left off where it is too long, and says so', () => {
    expect(fitted('jobs', { title: 'Rewire', postcode: 'LS22 6LT, the key is with the neighbour' })).toEqual({ row: { title: 'Rewire', postcode: 'LS22 6LT, the key is' }, cut: true })
    expect(fitted('jobs', { about: 'x'.repeat(12000) }).row.about).toHaveLength(10000)
  })
  it('is left alone where there is room for it', () => {
    const row = { title: 'Rewire', postcode: 'LS22 6LT', staff: ['a'], hours: 4, client_id: null, eproject: 'p'.repeat(400) }
    expect(fitted('jobs', row)).toEqual({ row, cut: false })
    expect(fitted('jobs', row).row).toBe(row)
  })
  it('counts a picture among the letters as one, never leaves half of one, and leaves out what no table can keep', () => {
    const face = '\u{1F600}'
    expect(fitted('materials', { unit: face.repeat(20) })).toEqual({ row: { unit: face.repeat(20) }, cut: false })
    expect(fitted('materials', { unit: face.repeat(21) })).toEqual({ row: { unit: face.repeat(20) }, cut: true })
    expect(fitted('notes', { text: `one\0two${face[0]}` })).toEqual({ row: { text: 'onetwo' }, cut: false })
  })
})
