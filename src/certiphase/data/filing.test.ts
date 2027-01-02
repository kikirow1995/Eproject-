// Saving the documents to Files: what goes in, what each is called and where, and what has been saved already.

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Listed } from '../model/documents'
import { buildsToFile, calledAs, docsToFile, keepFiled, loose, makeFiles, MARK, MOST, notFiled, packed, putIn, SHORTCUT, STEPS, TOP, type ToFile } from './filing'

const doc = (x: Partial<Listed>): Listed => ({ key: 'q:1', kind: 'quote', from: 'certiphase', number: 'CQ-27-0001', job_no: 'CP-27-0009', title: 'Garden lighting', who: 'Mrs A. Patel', on: '2027-01-05', says: '', id: '1', mark: 'a', ...x })
const pdf = async () => ({ blob: new Blob(['%PDF-'], { type: 'application/pdf' }), name: 'whatever.pdf' })
const file = (n: number, x: Partial<ToFile> = {}): ToFile => ({ key: `k${n}`, mark: 'a', folder: 'Quotes', name: `CP-27-000${n} Quote`, make: pdf, ...x })

beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
})

describe('what each is called', () => {
  it('begins with the job number, and says what it is and who for', () => {
    expect(calledAs(doc({}))).toBe('CP-27-0009 Quote CQ-27-0001 Mrs A Patel')
    expect(calledAs(doc({ kind: 'report', number: '', sort: 'Job report' }))).toBe('CP-27-0009 Job report 2027-01-05 Mrs A Patel')
    expect(calledAs(doc({ kind: 'drawing', number: '', sort: 'Drawing', title: 'Ground floor' }))).toBe('CP-27-0009 Drawing Ground floor')
  })
  it('does not say the number twice where an invoice has that of its job', () => {
    expect(calledAs(doc({ kind: 'invoice', number: 'CP-27-0009' }))).toBe('CP-27-0009 Invoice Mrs A Patel')
    expect(calledAs(doc({ kind: 'invoice', number: 'CP-27-0009-2' }))).toBe('CP-27-0009 Invoice CP-27-0009-2 Mrs A Patel')
  })
  it('has nothing in it that a folder or the shortcut would trip over', () => {
    expect(calledAs(doc({ who: 'Smith / Jones: a~b. Ltd.' }))).not.toMatch(/[/:~.\\]/)
  })
})

describe('what is saved', () => {
  it('is what has been finished, each in the folder of its section', () => {
    const list = docsToFile([doc({}), doc({ key: 'q:2', draft: true }), doc({ key: 'c:1', kind: 'certificate', number: '1', sort: 'EICR' })], pdf)
    expect(list.map((x) => [x.key, x.folder])).toEqual([['q:1', 'Quotes'], ['c:1', 'Certificates']])
    expect(buildsToFile([{ id: 'b', name: '12 Hill Road', ref: 'CP-27-0009', mark: '1' }], pdf)[0]).toMatchObject({ folder: 'Builds', name: 'CP-27-0009 12 Hill Road' })
  })
  it('is the one that the customer has, where it is in both halves', () => {
    const also = doc({ key: 'e:1', from: 'eproject', job_no: '', mark: 'z' })
    const [x] = docsToFile([doc({ copied: true, also })], pdf)
    expect([x.key, x.mark, x.name.startsWith('CP-27-0009')]).toEqual(['e:1', 'z', true])
  })
  it('is only what is new or has changed since, for whoever is here', () => {
    const list = [file(1), file(2)]
    keepFiled('me', [list[0]])
    expect(notFiled('me', list).map((x) => x.key)).toEqual(['k2'])
    expect(notFiled('me', [{ ...list[0], mark: 'b' }]).map((x) => x.key)).toEqual(['k1'])
    expect(notFiled('somebody else', list)).toHaveLength(2)
    keepFiled('me', [list[1]])
    expect(notFiled('me', list)).toEqual([])
  })
})

describe('making them', () => {
  it('leaves out what cannot be made, says why, and keeps two of the same name apart', async () => {
    const made = await makeFiles([file(1), file(1, { key: 'again' }), file(2, { make: () => Promise.reject(new Error('This document has been deleted.')) })], () => {})
    expect(made.files.map((f) => f.name)).toEqual(['Quotes/CP-27-0001 Quote.pdf', expect.stringMatching(/^Quotes\/CP-27-0001 Quote.+\.pdf$/)])
    expect(made.lost).toEqual([{ name: 'CP-27-0002 Quote', why: 'This document has been deleted.' }])
    expect(made.left).toBe(0)
  })
  it('makes as many at a time as a phone can hold, and says how many are left', async () => {
    const made = await makeFiles(Array.from({ length: MOST.files + 5 }, (_, i) => file(i)), () => {})
    expect([made.files.length, made.left]).toEqual([MOST.files, 5])
  })
  it('stops once whoever asked has gone', async () => {
    let n = 0
    expect((await makeFiles([file(1), file(2), file(3)], () => {}, () => n++ < 1)).files).toHaveLength(1)
  })
})

describe('handing them over', () => {
  const words = async (b: Blob) => new TextDecoder('latin1').decode(await b.arrayBuffer())
  it('puts them in folders in one ZIP file, and with the folder in the name for the shortcut', async () => {
    const made = await makeFiles([file(1)], () => {})
    expect(await words((await packed(made, 'zip', '2027-01-05')).blob)).toContain('certiphase/Quotes/CP-27-0001 Quote.pdf')
    const flat = await words((await packed(made, 'shortcut', '2027-01-05')).blob)
    expect(flat).toContain(`Quotes${MARK}CP-27-0001 Quote.pdf`)
    expect(flat).not.toContain('/')
    expect(loose(made).map((f) => [f.name, f.type])).toEqual([['CP-27-0001 Quote.pdf', 'application/pdf']])
  })
  it('puts them straight in a folder on a computer, making those that are not there', async () => {
    const put: string[] = []
    const dir = (name: string, path: string): never => ({
      name, getDirectoryHandle: async (n: string) => dir(n, `${path}/${n}`),
      getFileHandle: async (n: string) => ({ createWritable: async () => ({ write: async () => void put.push(`${path}/${n}`), close: async () => {} }) }),
    }) as never
    const made = await makeFiles([file(1), file(2, { folder: 'Invoices' })], () => {})
    await putIn(dir('Certiphase', 'here'), made)
    await putIn(dir('Documents', 'docs'), made)
    expect(put).toEqual(['here/Quotes/CP-27-0001 Quote.pdf', 'here/Invoices/CP-27-0002 Quote.pdf', 'docs/certiphase/Quotes/CP-27-0001 Quote.pdf', 'docs/certiphase/Invoices/CP-27-0002 Quote.pdf'])
  })
})

describe('the iPhone shortcut that is made by shortcut/make.mjs', () => {
  it('is called what the app calls it, takes the names apart where the app puts them together, and has the same steps', () => {
    const dir = mkdtempSync(join(tmpdir(), 'shortcut-'))
    try {
      execFileSync('node', ['shortcut/make.mjs', dir])
      const [name] = readdirSync(dir)
      expect(name).toBe(`${SHORTCUT}.unsigned.shortcut`)
      const made = readFileSync(join(dir, name), 'utf8')
      expect(/<key>WFReplaceTextFind<\/key>\s*<string>(.*?)<\/string>/.exec(made)?.[1]).toBe(MARK)
      expect(made).toContain(`Choose your ${TOP} folder`)
      const does = [...made.matchAll(/is\.workflow\.actions\.([\w.]+)/g)].map(([, id]) => id)
      expect(does).toEqual(['unzip', 'repeat.each', 'text.replace', 'documentpicker.save', 'repeat.each', 'notification'])
      // the steps that are written out for somebody who puts it together by hand, in the order that they come
      const said = STEPS.map(([step]) => step).join('|')
      const at = ['Extract Archive', 'Repeat with Each', 'Replace Text', 'Save File'].map((w) => said.indexOf(w))
      expect(at).toEqual([...at].sort((a, b) => a - b))
      expect(at).not.toContain(-1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
