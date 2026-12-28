// What is said to Claude along with the photos of a board, and what is looked for in what comes back. Nothing in here asks anybody
// anything, so that it can be tested by itself.

type Row = Record<string, unknown>

/** What the app says about the pictures it has sent (`about` in the table board_reads). */
export interface About {
  /** How big each photo is, in pixels, as it was sent. */
  photos: { w: number; h: number }[]
  /** The closer looks, which come after the photos: which photo each is of, counting from 0, and what part of it in its pixels. */
  parts: { of: number; x: number; y: number; w: number; h: number }[]
  /** What whoever took them said about it. */
  words: string
}

const size = (x: unknown): number | undefined => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 20000 ? x : undefined)
const list = (x: unknown): Row[] => (Array.isArray(x) ? x.filter((y): y is Row => !!y && typeof y === 'object') : [])

/** Taken apart and put together again from numbers, so that nothing can be slipped in with it. Undefined: it does not go with the pictures. */
export function aboutOf(raw: unknown, pics: number): About | undefined {
  const x = (raw && typeof raw === 'object' ? raw : {}) as Row
  const photos = list(x.photos).map((p) => ({ w: size(p.w) ?? 0, h: size(p.h) ?? 0 }))
  const parts = list(x.parts).map((p) => ({ of: size(p.of) ?? -1, x: size(p.x) ?? 0, y: size(p.y) ?? 0, w: size(p.w) ?? 0, h: size(p.h) ?? 0 }))
  if (!photos.length || photos.length + parts.length !== pics || photos.some((p) => !p.w || !p.h) || parts.some((p) => !photos[p.of] || !p.w || !p.h)) return undefined
  return { photos, parts, words: typeof x.words === 'string' ? x.words.trim().slice(0, 1000) : '' }
}

export type Block = { type: 'text'; text: string } | { type: 'image'; source: { type: 'base64'; media_type: 'image/jpeg'; data: string } }

/** The photos, each with the closer looks at it straight after, and what is wanted. `pics` are in the order they were sent: the photos, then the closer looks. */
export function askedOf(a: About, pics: readonly string[]): Block[] {
  const out: Block[] = []
  const show = (n: number) => out.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: pics[n] } })
  const say = (text: string) => out.push({ type: 'text', text })
  a.photos.forEach((p, i) => {
    say(`Photo ${i + 1}, the whole of it: ${p.w} pixels across and ${p.h} down.`)
    show(i)
    a.parts.forEach((c, n) => {
      if (c.of !== i) return
      say(`A closer look at photo ${i + 1}, from ${c.x} to ${c.x + c.w} across and from ${c.y} to ${c.y + c.h} down.`)
      show(a.photos.length + n)
    })
  })
  say(`${a.photos.length > 1 ? 'These are all of the same board. ' : ''}Read it, and put down all of it.${a.words ? `\n\nWhat the electrician says about it: ${JSON.stringify(a.words)}` : ''}`)
  return out
}

const number = (x: unknown, most: number): boolean => x === null || x === undefined || (typeof x === 'number' && x > 0 && x <= most)

/** What is wrong with what was put down, in words for Claude to put it right by. Nothing: it can be used. */
export function wrongWith(raw: unknown, a: About): string[] {
  const x = (raw && typeof raw === 'object' ? raw : {}) as Row
  if (typeof x.readable !== 'boolean') return ['"readable" has to be true or false.']
  if (!x.readable) return typeof x.say === 'string' && x.say.trim() ? [] : ['Say in "say" what would make a better photo.']
  const out: string[] = []
  if (!Array.isArray(x.circuits)) return ['"circuits" has to be a list of every way.']
  const circuits = list(x.circuits)
  if (!circuits.length) out.push('There are no circuits in it. If none can be made out, "readable" is false.')
  if (circuits.length > 200) out.push('There are more than 200 circuits in it.')
  if (!x.board || typeof x.board !== 'object') out.push('"board" is missing.')
  const seen = new Set<string>()
  circuits.forEach((c, i) => {
    const no = typeof c.no === 'string' ? c.no.trim() : ''
    const called = no ? `Circuit ${no}` : `The circuit in place ${i + 1}`
    if (!no) out.push(`${called} has no number.`)
    else if (seen.has(no.toLowerCase())) out.push(`There are two circuits with the number ${no}.`)
    seen.add(no.toLowerCase())
    if (!number(c.rating, 6300)) out.push(`${called}: the rating has to be in amps.`)
    if (!number(c.ka, 200)) out.push(`${called}: the breaking capacity has to be in kA.`)
    if (!number(c.live, 1000) || !number(c.cpc, 1000)) out.push(`${called}: the cable sizes have to be in mm².`)
    const rcd = c.rcd as Row | null | undefined
    if (rcd && !number(rcd.ma, 5000)) out.push(`${called}: what the RCD works at has to be in mA.`)
    for (const s of list(c.seen)) {
      const p = a.photos[Number(s.photo) - 1]
      const [l, t, r, b] = [s.left, s.top, s.right, s.bottom].map(Number)
      if (!p) out.push(`${called}: there is no photo ${String(s.photo)}.`)
      else if (!(l < r && t < b && l >= -20 && t >= -20 && r <= p.w + 20 && b <= p.h + 20)) out.push(`${called}: where it is in photo ${String(s.photo)} is not within ${p.w} by ${p.h} pixels.`)
    }
  })
  return out.slice(0, 12)
}
