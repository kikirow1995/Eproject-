/// <reference types="node" />
import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { called, filmFile, FILMS, howLong } from './films'
import { filmPage, saidIn } from './page'

const at = (f: (typeof FILMS)[number], file: Parameters<typeof filmFile>[1]) => `public/${filmFile(f.id, file)}`

/** Every box of an mp4 that is not inside another, with where it starts and how much there is of it. */
function boxes(b: Buffer, from = 0, to = b.length) {
  const all: { name: string; at: number; end: number }[] = []
  for (let i = from; i + 8 <= to; ) {
    const long = b.readUInt32BE(i)
    const n = long === 1 ? Number(b.readBigUInt64BE(i + 8)) : long || to - i
    all.push({ name: b.toString('latin1', i + 4, i + 8), at: i + (long === 1 ? 16 : 8), end: i + n })
    i += n
  }
  return all
}
/** How big a JPEG is, out of its own header. */
function size(b: Buffer): [number, number] {
  for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
  return [0, 0]
}

describe.each(FILMS.map((f) => [called(f), f] as const))('the film “%s”', (_, f) => {
  const words = saidIn(readFileSync(at(f, 'captions.vtt'), 'utf8'))
  const page = filmPage(f, words, { url: 'https://made-up.example', key: 'public' })

  it('is small enough to play in a message', () => {
    // what WhatsApp plays in a chat, on any phone
    expect(statSync(at(f, 'film.mp4')).size).toBeLessThan(16e6)
  })

  it.each(['best.mp4', 'film.mp4'] as const)('starts at once and is as long as it says: %s', (file) => {
    const film = readFileSync(at(f, file))
    const all = boxes(film)
    const moov = all.find((x) => x.name === 'moov')!
    // what is in it comes before the pictures, so that it need not all be fetched first
    expect(moov.at).toBeLessThan(all.find((x) => x.name === 'mdat')!.at)
    const mvhd = boxes(film, moov.at, moov.end).find((x) => x.name === 'mvhd')!.at
    expect(Math.abs(film.readUInt32BE(mvhd + 16) / film.readUInt32BE(mvhd + 12) - f.long)).toBeLessThan(0.6)
    // with sound as well as pictures
    expect(boxes(film, moov.at, moov.end).filter((x) => x.name === 'trak')).toHaveLength(2)
  })

  it('has every picture that goes with it, in the right size', () => {
    expect(size(readFileSync(at(f, 'poster.jpg')))).toEqual([1600, 900])
    expect(size(readFileSync(at(f, 'card.jpg')))).toEqual([1200, 630])
    // a message shows no picture that is bigger than this
    expect(statSync(at(f, 'card.jpg')).size).toBeLessThan(300_000)
    for (const x of f.points) expect(size(readFileSync(at(f, `${x.still}.jpg`)))).toEqual([960, 600])
  })

  it('has what is said in it written down, in order', () => {
    expect(words.length).toBeGreaterThan(10)
    const times = [...readFileSync(at(f, 'captions.vtt'), 'utf8').matchAll(/(\d+):(\d+):([\d.]+) --> (\d+):(\d+):([\d.]+)/g)].map((m) => [+m[1] * 3600 + +m[2] * 60 + +m[3], +m[4] * 3600 + +m[5] * 60 + +m[6]])
    for (const [i, [a, b]] of times.entries()) {
      expect(b).toBeGreaterThan(a)
      expect(a).toBeGreaterThanOrEqual(times[i - 1]?.[1] ?? 0)
      expect(b).toBeLessThanOrEqual(f.long + 0.6)
    }
  })

  it('is told of in a few plain words', () => {
    expect(f.about.length).toBeLessThan(150)
    expect(f.words.length).toBeLessThan(230)
    expect(f.points).toHaveLength(3)
    // whoever is sent one has no reason to know the name of the company behind the app, or of the other half of it
    expect(`${JSON.stringify(f)}${words.join(' ')}${page}`).not.toMatch(/certiphase/i)
  })

  it('has a page of its own, which anybody can open', () => {
    expect(page).toContain(`<title>${called(f)} · EProject</title>`)
    expect(page).toContain(`content="https://{{.Host}}/films/${f.id}/card.jpg"`)
    // the web server reads these as something for it to fill in: there is nothing else for it to stumble on
    expect(page.match(/\{\{[^]{0,8}/g)!.every((x) => x === '{{.Host}}/')).toBe(true)
    expect(page).toContain(howLong(f))
    for (const x of words) expect(page).toContain(x.replaceAll('&', '&amp;'))
    // nothing of it is left out, or left for the browser to guess at
    expect(page.split('<script>')[0]).not.toMatch(/undefined|\[object|NaN/)
    for (const tag of ['html', 'head', 'body', 'main', 'section', 'article', 'details', 'button', 'script', 'style']) expect([tag, page.match(new RegExp(`<${tag}[ >]`, 'g'))?.length]).toEqual([tag, page.match(new RegExp(`</${tag}>`, 'g'))?.length])
    // where nobody signs in there is nobody to ask, and no web server to fill anything in
    const plain = filmPage(f, words)
    expect(plain).not.toContain('{{')
    expect(plain).toContain('(null, ')
  })
})

it('words that look like part of a page are only words', () => {
  const page = filmPage({ ...FILMS[0], title: 'A <b>big</b> *one* & "all"', about: '</style><script>', points: [{ still: 'one', title: '<i>', say: '&' }] }, ['</script>'], { url: 'https://made-up.example/</script>', key: 'k' })
  expect(page).toContain('A &lt;b&gt;big&lt;/b&gt; <em>one</em> &amp; &quot;all&quot;')
  expect(page.match(/<\/script>/g)).toHaveLength(1)
})
