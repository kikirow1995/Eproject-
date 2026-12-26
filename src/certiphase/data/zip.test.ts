import { expect, it } from 'vitest'
import { apart, crc32, fileName, zip } from './zip'

it('adds up what is in a file as everybody else does', () => {
  expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
})
it('makes a ZIP with the names, the folders and the sizes in the right places', async () => {
  const made = await zip([
    { name: 'CP-27-0001 – Café/Job record.pdf', blob: new Blob(['one']), at: new Date(2027, 4, 12, 9, 30) },
    { name: 'CP-27-0001 – Café/Photos/Before 01.jpg', blob: new Blob([new Uint8Array([0, 255, 10, 13])]) },
  ])
  const all = new Uint8Array(await made.arrayBuffer())
  const v = new DataView(all.buffer)
  // read from the end, as anything that opens one does: the list, and from the list each of the files
  const end = all.length - 22
  expect(v.getUint32(end, true)).toBe(0x06054b50)
  expect(v.getUint16(end + 10, true)).toBe(2)
  let i = v.getUint32(end + 16, true)
  expect(i + v.getUint32(end + 12, true)).toBe(end)
  const got: [string, number[]][] = []
  for (let n = 0; n < 2; n++) {
    expect(v.getUint32(i, true)).toBe(0x02014b50)
    const [crc, size, long, at] = [v.getUint32(i + 16, true), v.getUint32(i + 24, true), v.getUint16(i + 28, true), v.getUint32(i + 42, true)]
    const name = new TextDecoder().decode(all.subarray(i + 46, i + 46 + long))
    expect(v.getUint32(at, true)).toBe(0x04034b50)
    const data = all.subarray(at + 30 + long, at + 30 + long + size)
    expect(crc32(data)).toBe(crc)
    got.push([name, [...data]])
    i += 46 + long
  }
  expect(got).toEqual([['CP-27-0001 – Café/Job record.pdf', [111, 110, 101]], ['CP-27-0001 – Café/Photos/Before 01.jpg', [0, 255, 10, 13]]])
})
it('gives files names that any computer takes, and no two the same', () => {
  expect(fileName('EICR 12/34: flat "B"?')).toBe('EICR 12 34 flat B')
  expect(fileName(' ... ')).toBe('File')
  const had = new Set<string>()
  expect(['a/x.pdf', 'a/X.pdf', 'b/x.pdf', 'a/x.pdf'].map((n) => apart(had, n))).toEqual(['a/x.pdf', 'a/X (2).pdf', 'b/x.pdf', 'a/x (3).pdf'])
})
