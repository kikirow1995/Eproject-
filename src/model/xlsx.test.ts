import { describe, expect, it } from 'vitest'
import { pricesInFile } from './pricelist'
import { isXlsx, pagesOf } from './xlsx'

/** A zip with these files in it, the way Excel makes one. */
async function zip(files: Record<string, string>): Promise<ArrayBuffer> {
  const body: Uint8Array[] = []
  const list: Uint8Array[] = []
  let at = 0
  for (const [name, text] of Object.entries(files)) {
    const called = new TextEncoder().encode(name)
    const packed = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())
    const head = new DataView(new ArrayBuffer(30))
    head.setUint32(0, 0x04034b50, true)
    head.setUint16(8, 8, true)
    head.setUint16(26, called.length, true)
    const line = new DataView(new ArrayBuffer(46))
    line.setUint32(0, 0x02014b50, true)
    line.setUint16(10, 8, true)
    line.setUint32(20, packed.length, true)
    line.setUint16(28, called.length, true)
    line.setUint32(42, at, true)
    body.push(new Uint8Array(head.buffer), called, packed)
    list.push(new Uint8Array(line.buffer), called)
    at += 30 + called.length + packed.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(10, Object.keys(files).length, true)
  end.setUint32(16, at, true)
  return new Blob([...body, ...list, new Uint8Array(end.buffer)] as BlobPart[]).arrayBuffer()
}

const book = () =>
  zip({
    '[Content_Types].xml': '<Types/>',
    'xl/sharedStrings.xml': '<sst><si><t>Description</t></si><si><t>Trade price</t></si><si><r><t>Down</t></r><r><rPr><b/></rPr><t>light</t></r></si><si><t xml:space="preserve">6 mm&#178; meter tails &amp; clips </t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Prices for January</t></is></c></row></sheetData></worksheet>',
    'xl/worksheets/sheet2.xml':
      '<x:worksheet><x:sheetData><x:row r="1"><x:c r="B1" t="s"><x:v>0</x:v></x:c><x:c r="D1" t="s"><x:v>1</x:v></x:c></x:row><x:row r="2"><x:c r="A2"/><x:c r="B2" t="s"><x:v>2</x:v></x:c><x:c r="D2"><x:f>1+1</x:f><x:v>7.4</x:v></x:c></x:row><x:row r="3"><x:c r="B3" t="s"><x:v>3</x:v></x:c><x:c r="D3"><x:v>12</x:v></x:c></x:row></x:sheetData></x:worksheet>',
  })

describe('an Excel file', () => {
  it('is read box by box, with the empty ones where they are', async () => {
    const data = await book()
    expect(isXlsx(data)).toBe(true)
    expect(await pagesOf(data)).toEqual([[['Prices for January']], [['', 'Description', '', 'Trade price'], ['', 'Downlight', '', '7.4'], ['', '6 mm² meter tails & clips', '', '12']]])
  })
  it('gives its prices from whichever page has them', async () => {
    const got = (await pricesInFile(await book()))!
    expect([got.known, got.own]).toEqual([1, 1])
    expect(Object.values(got.prices)).toEqual([{ cost: 7.4 }, { cost: 12 }])
  })
  it('is told from a file of plain words, whichever way that writes a pound', async () => {
    const old = new Uint8Array([...'Item,Cost each '].map((c) => c.charCodeAt(0)).concat([0xa3], [...'\nDownlight,'].map((c) => c.charCodeAt(0)), [0xa3], [...'7.40'].map((c) => c.charCodeAt(0))))
    expect(isXlsx(old.buffer)).toBe(false)
    expect(Object.values((await pricesInFile(old.buffer))!.prices)).toEqual([{ cost: 7.4 }])
    expect(await pricesInFile(new TextEncoder().encode('nothing much').buffer as ArrayBuffer)).toBeUndefined()
  })
})
