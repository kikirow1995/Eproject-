import { describe, expect, it, vi } from 'vitest'
import { needed, NeedsSignal, openPdf } from './pdf'

// what opens these is not on the device, and there is no signal
vi.mock('pdfjs-dist/wasm/jbig2.wasm?url&inline', () => {
  throw new TypeError('Failed to fetch dynamically imported module')
})

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
const picture = (filter: string) => `%PDF-1.7\n7 0 obj\n<< /Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray ${filter} /Length 4 >>\nstream\n\u00ff/J\u0000\nendstream`

describe('what a PDF needs that is not on every device', () => {
  it('is nothing, for one with ordinary pictures in it or none', () => {
    expect(needed(bytes(picture('/Filter /DCTDecode')))).toEqual([])
    expect(needed(bytes(picture('/Filter [/ASCII85Decode /FlateDecode]')))).toEqual([])
    expect(needed(bytes('%PDF-1.4\n/Contents 4 0 R /CropBox'))).toEqual([])
    expect(needed(new Uint8Array())).toEqual([])
  })

  it('goes by how its pictures are packed, however that is written', () => {
    expect(needed(bytes(picture('/Filter /JPXDecode')))).toEqual(['openjpeg.wasm'])
    expect(needed(bytes(picture('/Filter[/FlateDecode/JBIG2Decode]')))).toEqual(['jbig2.wasm'])
    expect(needed(bytes(picture('/Filter /CCITTFaxDecode /DecodeParms << /K -1 >>')))).toEqual(['jbig2.wasm'])
    expect(needed(bytes(picture('/Filter /JPXDecode') + picture('/Filter /JBIG2Decode') + picture('/Filter /JPXDecode')))).toEqual(['openjpeg.wasm', 'jbig2.wasm'])
  })

  it('is said when it cannot be had, rather than a page shown with a hole in it', async () => {
    const scan = new Blob([bytes(picture('/Filter /CCITTFaxDecode'))])
    await expect(openPdf(scan)).rejects.toThrow(NeedsSignal)
    await expect(openPdf(scan)).rejects.toThrow('needs a signal the first time')
  })
})
