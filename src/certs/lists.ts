// What is done to a list of items on a certificate: putting down what one of them came to, with the observation that goes
// with it, putting down the rest of them at one press, and adding one of your own. No screen code, so that the whole form
// and the quick way through do the same thing.

import { allItems, askKey, blank, chkKey, codeFor, extraItems, isAdded, isCode, isItemKey, keepCode, notHere, observations, str, type CheckItem, type SectionDef } from './schema'

type Data = Record<string, unknown>
export type List = Extract<SectionDef, { kind: 'checklist' }>

const CROSS = '✗'
/** What an item can come to: what its list has, and a cross as well where it says so. */
export const outcomesOf = (sec: List, it: CheckItem): readonly string[] => (it.cross && !sec.outcomes.includes(CROSS) ? [...sec.outcomes, CROSS] : sec.outcomes)
/** What it comes to where there is nothing to be said against it. */
export const fineFor = (sec: List, it: CheckItem): string => it.usual ?? sec.outcomes[0]
/** It was looked at and was not right, on a list that has no codes to say how bad it is. */
export const isCrossed = (v: unknown): boolean => v === CROSS || v === 'Fail' || v === 'No'

/** One that was added, and says nothing yet. */
const unwritten = (it: CheckItem) => isAdded(it.no) && !it.text.trim()
/** The items that something is recorded against. */
export const itemsOf = (sec: List, data: Data): CheckItem[] => allItems(sec, data).filter((it) => !it.head && !unwritten(it))
/** The ones with nothing recorded against them yet. What is not ticked on a list of what applies does not apply, so none of those is waiting for anything. */
export const leftIn = (sec: List, data: Data, items: readonly CheckItem[] = itemsOf(sec, data)): CheckItem[] => (sec.pick ? [] : items.filter((it) => !it.head && !unwritten(it) && !str(data[chkKey(sec.id, it.no)])))
/** What has been ticked on a list of what applies. */
export const chosen = (sec: List, data: Data): CheckItem[] => itemsOf(sec, data).filter((it) => str(data[chkKey(sec.id, it.no)]))
/** What has no tick yet on a list of what was handed over: a pack is given whole, and one press can say so. What applies to a place is for whoever has been there to say, each by itself. */
export const notGiven = (sec: List, data: Data): CheckItem[] => (sec.pick && sec.ticked === 'Given' ? itemsOf(sec, data).filter((it) => !str(data[chkKey(sec.id, it.no)])) : [])

/** What an item that was answered is still to have written beside it. One that is not there, or was not right, has nothing to say. */
export const asksLeft = (sec: List, data: Data): CheckItem[] =>
  itemsOf(sec, data).filter((it) => {
    const v = data[chkKey(sec.id, it.no)]
    return !!it.asks && !blank(v) && !notHere(v) && !isCrossed(v) && blank(data[askKey(sec.id, it.no)])
  })

/** A heading with what comes under it. What stands before the first heading, and a part that is one item and no more, have none. */
export interface ListPart {
  head?: CheckItem
  items: CheckItem[]
}
/** The number it is shown with. */
const shownNo = (x: CheckItem): string => x.as ?? x.no
/** Whether an item is one of those that a heading is over. One with a letter of its own, like D4, is over D4a and D4b, and D5 is the next thing on the list. */
const isUnder = (head: CheckItem | undefined, it: CheckItem): boolean => {
  const no = head ? shownNo(head) : ''
  return !/^[A-Z]+\d+$/.test(no) || shownNo(it).startsWith(no)
}
export function inParts(items: readonly CheckItem[]): ListPart[] {
  const out: ListPart[] = []
  const within = (it: CheckItem, head: CheckItem | undefined) => !!head && shownNo(it).startsWith(`${shownNo(head).replace(/\.0$/, '')}.`)
  let top: ListPart | undefined
  for (const it of items) {
    if (it.note) continue
    const last = out.at(-1)
    if (it.head) {
      const part: ListPart = { head: it, items: [] }
      out.push(part)
      if (!within(it, top?.head)) top = part
    } else if (!last || it.as?.endsWith('.0') || !isUnder(last.head, it)) out.push({ items: [it] })
    // one that comes after the few under a heading of their own, and is not one of those, is of the part itself again
    else (top && within(it, top.head) && !within(it, last.head) ? top : last).items.push(it)
  }
  return out.filter((x) => x.items.length)
}

/**
 * What an item came to: '' takes it off again. Where the form has observations and its list is coded, an item with a code
 * has an observation of its own, and the two say the same.
 */
export function record(d: Data, sec: List, it: CheckItem, to: string, hasObs: boolean): void {
  d[chkKey(sec.id, it.no)] = to
  if (!hasObs || !sec.outcomes.includes('C1')) return
  const list = [...observations(d)]
  // the one that gives the item its code now, where there are several against it
  const was = codeFor(list, it.no)
  const at = list.findIndex((x) => x.item === it.no && x.code === was)
  if (isCode(to)) {
    if (at >= 0) list[at] = { ...list[at], code: to }
    else list.push({ code: to, text: it.text, where: '', item: it.no })
  } else if (at >= 0 && (list[at].text.trim() === it.text.trim() || !list[at].text.trim())) list.splice(at, 1)
  d.obs = list
  if (isCode(to)) keepCode(d, it.no)
}

/** Each of these that has nothing recorded gets what it nearly always comes to, or `to` where that is given. */
export function recordRest(d: Data, sec: List, items: readonly CheckItem[], to?: string): void {
  for (const it of leftIn(sec, d, items)) d[chkKey(sec.id, it.no)] = to ?? fineFor(sec, it)
}

/** What each of these would be put down as, and how many of each: the usual one of the list first. */
export function restOf(sec: List, items: readonly CheckItem[]): [outcome: string, n: number][] {
  const n = new Map<string, number>([[sec.outcomes[0], 0]])
  for (const it of items) n.set(fineFor(sec, it), (n.get(fineFor(sec, it)) ?? 0) + 1)
  return [...n].filter(([, many]) => many)
}
/** The same in words, for the button that does it: "Rest ✓, 3 of them N/A". `short`: where there is little room for it. */
export function restSays(sec: List, items: readonly CheckItem[], short?: boolean): string {
  const [first, ...others] = restOf(sec, items)
  if (!first) return `Rest ${sec.outcomes[0]}`
  return `Rest ${first[0]}${others.length ? `, ${others.map(([o, n], i) => `${n}${short || i ? '' : ' of them'} ${o}`).join(' and ')}` : ''}`
}
/** What has been done, said once it has: "12 items marked ✓, 3 N/A". */
export function restDone(sec: List, items: readonly CheckItem[], to?: string): string {
  const [first, ...others] = to ? ([[to, items.length]] as [string, number][]) : restOf(sec, items)
  return first ? `${first[1]} item${first[1] === 1 ? '' : 's'} marked ${first[0]}${others.map(([o, n]) => `, ${n} ${o}`).join('')}` : ''
}

/** Put an item of your own at the end of a list, to be described in words of your own. Which one it is comes back. */
export function addItem(d: Data, sec: List): string {
  const extra = extraItems(d, sec.id)
  const no = `X${extra.reduce((n, x) => Math.max(n, Number(x.no.slice(1)) || 0), 0) + 1}`
  d[`extra:${sec.id}`] = [...extra, { no, text: '' }]
  return no
}
export function describeItem(d: Data, sec: List, no: string, text: string): void {
  d[`extra:${sec.id}`] = extraItems(d, sec.id).map((x) => (x.no === no ? { ...x, text } : x))
}
/** Its observation goes with it, unless that has been written up in words of its own. */
export function removeItem(d: Data, sec: List, it: CheckItem, hasObs: boolean): void {
  d[`extra:${sec.id}`] = extraItems(d, sec.id).filter((x) => x.no !== it.no)
  for (const k of Object.keys(d)) if (isItemKey(k) && k.slice(4) === `${sec.id}:${it.no}`) delete d[k]
  if (hasObs && sec.outcomes.includes('C1'))
    d.obs = observations(d)
      .filter((o) => !(o.item === it.no && (o.text.trim() === it.text.trim() || !o.text.trim())))
      .map((o) => (o.item === it.no ? { ...o, item: '' } : o))
}

/** Tick what applies, or take the tick off. */
export const choose = (d: Data, sec: List, no: string, on: boolean): void => void (d[chkKey(sec.id, no)] = on ? sec.outcomes[0] : '')

/** A list as two beside each other, as equal as they can be with no heading parted from what is under it. */
export function halves(items: readonly CheckItem[]): [CheckItem[], CheckItem[]] {
  const whole = (i: number) => !items[i - 1]?.head
  const mid = Math.ceil(items.length / 2)
  for (let by = 0; by < mid; by++) for (const i of [mid + by, mid - by]) if (i > 0 && i < items.length && whole(i)) return [items.slice(0, i), items.slice(i)]
  return [[...items], []]
}

const KEYS: [keys: string, stands: readonly string[]][] = [
  ['1', ['C1', '✓', 'Yes', 'Pass']],
  ['2', ['C2']],
  ['3', ['C3']],
  ['y/', ['✓', 'Yes', 'Pass']],
  ['x', ['✗', 'No', 'Fail']],
  ['n', ['N/A']],
  ['l', ['LIM']],
  ['v', ['N/V']],
  ['f', ['FI', 'Fail']],
]
/** What a key stands for in a list with these outcomes, as in the boxes of a schedule. '' takes off what is there. */
export function outcomeKey(key: string, outcomes: readonly string[]): string | undefined {
  if (key === 'Backspace' || key === 'Delete') return ''
  const k = key.toLowerCase()
  return k.length === 1 ? KEYS.find(([keys]) => keys.includes(k))?.[1].find((o) => outcomes.includes(o)) : undefined
}
