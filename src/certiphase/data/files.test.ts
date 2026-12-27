import { afterEach, describe, expect, it, vi } from 'vitest'
import { known, PDF, ready } from './files'
import { onDevice } from './kv'

const file = (start: string, name: string, type = '') => new File([Uint8Array.from(start, (c) => c.charCodeAt(0))], name, { type })

describe('files from other apps', () => {
  it('knows a PDF by what is in it, whatever the phone calls it', async () => {
    for (const f of [file('%PDF-1.7 a certificate', 'IC-20418'), file('%PDF-1.4', 'eicr.pdf', 'application/octet-stream'), file('Content-Type: application/pdf\r\n\r\n%PDF-1.5', 'from an email')]) {
      const got = await ready(f)
      expect([got.full.type, got.name, got.full.size]).toEqual([PDF, f.name, f.size])
    }
  })
  it('knows a photo and a Word file as well', async () => {
    expect((await known(file('\xff\xd8\xff\xe0', 'page'))).type).toBe('image/jpeg')
    expect((await known(file('\x89PNG\r\n', 'page'))).type).toBe('image/png')
    expect((await known(file('\0\0\0\x18ftypheic', 'page'))).type).toBe('image/heic')
    expect((await known(file('PK\x03\x04', 'policy.docx'))).type).toContain('wordprocessingml')
  })
  it('does not take anything else', async () => {
    await expect(ready(file('not a certificate', 'letter.txt', 'text/plain'))).rejects.toThrow('not supported')
    // called one, and with something else in it
    await expect(ready(file('PK\x03\x04', 'photos.zip', 'application/zip'))).rejects.toThrow('not supported')
  })
  it('has its own copy at once, for when the phone takes the file back before it is saved', async () => {
    const f = file('%PDF-1.7 a certificate', 'EICR.pdf', PDF)
    const got = await ready(f)
    const gone = () => Promise.reject(new DOMException('The object can not be found here.', 'NotFoundError'))
    Object.assign(f, { arrayBuffer: gone, text: gone })
    expect(got.full).not.toBe(f)
    expect(await got.full.text()).toBe('%PDF-1.7 a certificate')
    // and one that has gone already says what to do about it
    await expect(ready(f)).rejects.toThrow('download it to this device first')
  })
})

describe('keeping files on the device', () => {
  afterEach(() => vi.unstubAllGlobals())
  /** As much of a phone's own storage as is used here. `will` says what it will have. */
  const phone = (will: (v: unknown) => boolean) => {
    const m = new Map<string, unknown>()
    const later = (o: Record<string, unknown>, name: string) => void setTimeout(() => (o[name] as (() => void) | undefined)?.())
    const transaction = () => {
      const tx: Record<string, unknown> = {}
      const done = (result?: unknown) => (later(tx, 'oncomplete'), { result })
      tx.objectStore = () => ({
        get: (k: string) => done(m.get(k)),
        put: (v: unknown, k: string) => {
          if (will(v)) return m.set(k, v), done()
          tx.error = new Error('Error preparing Blob/File data to be stored in object store')
          later(tx, 'onabort')
          return {}
        },
      })
      return tx
    }
    vi.stubGlobal('indexedDB', { open: () => { const r: Record<string, unknown> = { result: { transaction } }; later(r, 'onsuccess'); return r } })
    return m
  }
  it('keeps what is in a file where it will not keep the file, as in a private window', async () => {
    const m = phone((v) => !(v instanceof Blob))
    const kept = onDevice('somebody')
    await kept.set('file:a.pdf', file('%PDF-1.7', 'a.pdf', PDF))
    expect(m.get('file:a.pdf')).not.toBeInstanceOf(Blob)
    const back = await kept.get<Blob>('file:a.pdf')
    expect([back?.type, await back?.text()]).toEqual([PDF, '%PDF-1.7'])
  })
  it('keeps the file itself where it can, and says so when there is no room at all', async () => {
    const m = phone(() => true)
    const f = file('%PDF-1.7', 'a.pdf', PDF)
    await onDevice('somebody').set('file:a.pdf', f)
    expect(m.get('file:a.pdf')).toBe(f)
    phone(() => false)
    await expect(onDevice('somebody else').set('file:a.pdf', f)).rejects.toThrow('object store')
  })
})
