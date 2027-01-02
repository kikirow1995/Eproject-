// The pictures that they have sent in the chat, when one of them is to be kept: on a job, with a receipt, or to show that something has
// been done. Until then they are only there to be looked at.

import { plain } from '../model/jobs'
import type { Doing, SentOne } from './doing'
import { many } from './lines'
import { no, textsOf } from './said'

const nth = (v: string) => Number(/^(?:the\s+)?(?:picture|photo|image|page|plan|sketch)?\s*#?(\d{1,3})$/i.exec(v.trim())?.[1]) || undefined
/** Those that were named, by their numbers in the last message that had any, or by what they are called. */
export async function pictures(d: Doing, v: unknown): Promise<{ blob: Blob; of: SentOne }[]> {
  const said = textsOf(v)
  if (!said.length) return []
  const all = await d.means.sent()
  const last = all[0]
  if (!last?.length) no('They have not sent any pictures lately: nothing was kept. Ask them to send it here.')
  const out: { blob: Blob; of: SentOne }[] = []
  const every = said.length === 1 && /^(all|all of them|both|every one|everything|these)$/i.test(said[0].trim())
  for (const s of every ? last.map((p) => String(p.n)) : said) {
    const n = nth(s)
    const of = (n && last.find((p) => p.n === n)) || all.flat().find((p) => [p.label, p.name].some((x) => x && plain(x) === plain(s)))
    if (!of) no(`There is no picture ${s} in the last message that had any: it had ${many(last.length, 'picture')}.`)
    if (out.some((x) => x.of.key === of!.key)) continue
    const blob = await d.means.file(of!.key)
    if (!blob) no(`Picture ${s} is not on this device any more: ask them to send it again.`)
    out.push({ blob: blob!, of: of! })
  }
  return out
}
