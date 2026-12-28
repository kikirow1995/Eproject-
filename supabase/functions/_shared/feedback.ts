// Reading what has been said about the app with a key, and not as anybody: for whoever helps the creator put it
// right, such as Claude. The key is switched on and off on the Feedback page. All it can change is how far one has
// got: not what was said, and it cannot answer or delete. What it gives has nobody's name or email address in it: only
// whether it came from a customer, an engineer or an employee.

import { Fail, fingerprint, isId, type Kit, type Row } from './kit.ts'

const STEPS = ['new', 'looking', 'done', 'no']

/** Addresses go from the words as well, where somebody has typed one or it was in an error. */
const bare = (x: unknown): unknown => (typeof x === 'string' ? x.replace(/[^\s@,;:<>"'()]+@[^\s@,;:<>"'()]+\.[a-z]{2,}/gi, '(an email address)') : x)

/** There are two apps on the one account, and which of them something is about is at the front of the page it names. */
const about = (place: string) => ({ app: /^Certiphase(:|$)/.test(place) ? 'Certiphase' : 'EProject', place: place.replace(/^Certiphase(: |$)/, '') })

/**
 * With nothing asked for, what is still to be dealt with, the newest first. `all`: the rest of it too. `picture` and
 * `n`: one of the pictures that came with it. `mark` and `step`: how far that one has got.
 */
export async function readFeedback(k: Kit, req: Request): Promise<unknown> {
  const code = req.headers.get('x-feedback-key')?.trim() ?? ''
  const known = /^fb_[0-9a-f]{64}$/.test(code) && (await k.db(`feedback_key?code_hash=eq.${await fingerprint(code)}`, { method: 'PATCH', body: { used_at: new Date().toISOString() } })).length
  if (!known) throw new Fail('That key does not open this.', 401)
  const body = ((await req.json().catch(() => undefined)) ?? {}) as Row
  if (body.picture !== undefined) {
    const n = Number(body.n ?? 1)
    const got = isId(body.picture) && Number.isInteger(n) && n > 0 && n < 7 ? await k.file(`feedback/${body.picture}/${n}.jpg`) : undefined
    if (!got) throw new Fail('There is no such picture.', 404)
    return got
  }
  if (body.mark !== undefined) {
    const step = String(body.step)
    if (!STEPS.includes(step)) throw new Fail('There is no such step.')
    const was = isId(body.mark) ? (await k.db<{ status: string; by: { role: string } | null }[]>(`feedback?id=eq.${body.mark}&select=status,by:profiles(role)`))[0] : undefined
    if (!was) throw new Fail('There is no such feedback.', 404)
    // whoever sent it is told, as they are when the creator says it. One that the creator has not seen yet is still new to them
    if (was.status !== step) await k.db(`feedback?id=eq.${body.mark}`, { method: 'PATCH', body: { status: step, ...(step !== 'new' && was.by?.role !== 'creator' ? { new_to_them: true } : {}) } })
    return { id: body.mark, was: was.status, status: step }
  }
  const rows = await k.db<(Row & { place: string; by: { role: string } | null; talk: { words: string }[] })[]>(
    `feedback?select=id,kind,words,place,device,trouble,pictures,status,talk,made_at,sent_at,by:profiles(role)${body.all === true ? '' : '&status=in.(new,looking)'}&order=sent_at.desc&limit=500`,
  )
  return { feedback: rows.map((x) => ({ ...x, ...about(x.place), by: x.by?.role ?? '', words: bare(x.words), trouble: bare(x.trouble), talk: x.talk.map((t) => ({ ...t, words: bare(t.words) })) })) }
}
