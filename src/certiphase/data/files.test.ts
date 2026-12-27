import { describe, expect, it } from 'vitest'
import { known, PDF, ready } from './files'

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
})
