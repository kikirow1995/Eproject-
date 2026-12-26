// Several files put into one, as a ZIP. They are put in as they are: photos and PDFs are as small as they go.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
export interface Packed {
  /** With the folders it is in: Photos/Before 1.jpg */
  name: string
  blob: Blob
  at?: Date
}
/** So many bytes, the smallest first, for each number given with how many it takes. */
function bytes(...parts: [value: number, size: 2 | 4][]): Uint8Array<ArrayBuffer> {
  const out = new DataView(new ArrayBuffer(parts.reduce((n, p) => n + p[1], 0)))
  let i = 0
  for (const [v, size] of parts) {
    if (size === 2) out.setUint16(i, v, true)
    else out.setUint32(i, v, true)
    i += size
  }
  return new Uint8Array(out.buffer)
}
export async function zip(files: Packed[]): Promise<Blob> {
  const body: BlobPart[] = []
  const list: BlobPart[] = []
  let at = 0
  let listed = 0
  for (const f of files) {
    const name = new TextEncoder().encode(f.name) as Uint8Array<ArrayBuffer>
    const crc = crc32(new Uint8Array(await f.blob.arrayBuffer()))
    const d = f.at ?? new Date()
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)
    const day = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
    // 0x800: the name is in UTF-8
    const same: [number, 2 | 4][] = [[20, 2], [0x800, 2], [0, 2], [time, 2], [day, 2], [crc, 4], [f.blob.size, 4], [f.blob.size, 4], [name.length, 2], [0, 2]]
    const head = bytes([0x04034b50, 4], ...same)
    body.push(head, name, f.blob)
    const line = bytes([0x02014b50, 4], [20, 2], ...same, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4])
    list.push(line, name)
    listed += line.length + name.length
    at += head.length + name.length + f.blob.size
  }
  return new Blob([...body, ...list, bytes([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [listed, 4], [at, 4], [0, 2])], { type: 'application/zip' })
}
/** A name that any computer will take for a file. */
export const fileName = (s: string, most = 90): string => {
  const name = s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim()
  return (name.length > most ? name.slice(0, most).trim() : name).replace(/[. ]+$/, '') || 'File'
}
/** No two the same: the second of a name is numbered. */
export function apart(names: Set<string>, name: string): string {
  const dot = name.lastIndexOf('.')
  const [front, end] = dot > name.lastIndexOf('/') ? [name.slice(0, dot), name.slice(dot)] : [name, '']
  let one = name
  for (let n = 2; names.has(one.toLowerCase()); n++) one = `${front} (${n})${end}`
  names.add(one.toLowerCase())
  return one
}
