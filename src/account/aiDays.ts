// What went into somebody's credit for the AI, and what was used of it, as it is read out to them.

export interface Entry {
  id: number
  at: string
  what: 'given' | 'paid' | 'bought' | 'used'
  pence: number
  said: string
}
const WHAT: Record<Entry['what'], string> = { given: 'Given to you', paid: 'Put in for you', bought: 'Put in by card', used: 'Used' }

export interface Row {
  key: string
  at: string
  words: string
  pence: number
}
/** The newest first, with what was used on one day put together. */
export function days(list: readonly Entry[]): Row[] {
  const out: Row[] = []
  let using: { day: string; row: Row } | undefined
  for (const x of list) {
    const pence = Number(x.pence)
    const day = new Date(x.at).toLocaleDateString('en-CA')
    if (x.what === 'used' && using?.day === day) {
      using.row.pence += pence
      continue
    }
    const words = x.what === 'given' && pence < 0 ? 'Taken back' : WHAT[x.what]
    const row = { key: String(x.id), at: x.at, words: x.what !== 'used' && x.said ? `${words}: ${x.said}` : words, pence }
    out.push(row)
    // what went in part way through a day has what was used before it and after it on lines of their own, in the order that it was
    using = x.what === 'used' ? { day, row } : undefined
  }
  return out.filter((x) => Math.abs(x.pence) >= 0.005)
}
