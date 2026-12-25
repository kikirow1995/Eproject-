// The pages of an Excel file, as rows of boxes. An .xlsx is a zip of small files, and only the words and the figures are wanted.

const MARKS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const plain = (x: string): string => x.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex: string, dec: string, name: string) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : (MARKS[name] ?? all)))
/** The words in a box, which may be in several pieces where some of them are in bold. */
const wordsIn = (x: string): string => [...x.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((m) => plain(m[1] ?? '')).join('')

/** The files in a zip that are wanted, as text. */
async function unzip(data: ArrayBuffer, want: RegExp): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const v = new DataView(data)
  // what is in it is listed at the end
  let end = data.byteLength - 22
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) return out
  let at = v.getUint32(end + 16, true)
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    const [size, name, extra, note, from] = [v.getUint32(at + 20, true), v.getUint16(at + 28, true), v.getUint16(at + 30, true), v.getUint16(at + 32, true), v.getUint32(at + 42, true)]
    const called = new TextDecoder().decode(new Uint8Array(data, at + 46, name))
    if (want.test(called)) {
      const start = from + 30 + v.getUint16(from + 26, true) + v.getUint16(from + 28, true)
      const raw = new Blob([new Uint8Array(data, start, size)])
      const packed = v.getUint16(at + 10, true) !== 0
      // without the prefix that some programs put before every name
      out.set(called, (await (packed ? new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : raw.text())).replace(/(<\/?)\w+:/g, '$1'))
    }
    at += 46 + name + extra + note
  }
  return out
}

export const isXlsx = (data: ArrayBuffer): boolean => data.byteLength > 22 && new DataView(data).getUint16(0) === 0x504b

export async function pagesOf(data: ArrayBuffer): Promise<string[][][]> {
  const files = await unzip(data, /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/)
  const shared = [...(files.get('xl/sharedStrings.xml') ?? '').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => wordsIn((m[1] ?? '').replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')))
  const pages = [...files.keys()].filter((k) => k.includes('/worksheets/')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  return pages.map((k) =>
    [...files.get(k)!.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map((row) => {
      const out: string[] = []
      for (const [, about, within = ''] of (row[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        // empty boxes are left out of the file, so each says which column it is in
        const col = /\br="([A-Z]+)/.exec(about)?.[1]
        const to = col ? [...col].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1 : out.length
        const kind = /\bt="(\w+)"/.exec(about)?.[1]
        const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(within)?.[1] ?? ''
        out[to] = (kind === 's' ? (shared[Number(v)] ?? '') : kind === 'inlineStr' ? wordsIn(within) : plain(v)).trim()
      }
      return Array.from(out, (x) => x ?? '')
    }),
  )
}
