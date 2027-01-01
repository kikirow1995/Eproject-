// A job is on this device and in the account, and either may have moved on since they were last the
// same. What to do about it is worked out here, on its own, so that every case can be gone through.

export interface Here {
  updated: string
  /** When somebody last did something to it, where what has happened since was only heard from elsewhere (workOf in the model). */
  work?: string
}
/** How they stood when they were last the same. */
export interface Base {
  /** None for one that is not known to be there yet. */
  rev: number
  updated: string
  work?: string
  /** What has been sent from here since, by when each was changed. It may have got there with nothing heard back. */
  sent?: string[]
}
export interface There {
  rev: number
  updated: string
  work?: string
  deleted: boolean
}

export type Step =
  | 'nothing'
  /** Put it in the account for the first time. */
  | 'add'
  /** Save what was changed here on top of the version it was made from. */
  | 'push'
  /** Fetch what was changed on another device. */
  | 'pull'
  /** Changed in both places: keep both. */
  | 'both'
  /** The same already: only write down that it is. */
  | 'note'
  /** Deleted on another device, and not touched here since. */
  | 'drop'
  /** Deleted here. */
  | 'delete'
  /** Gone from both. */
  | 'forget'

const workIn = (x: Here): string => x.work ?? x.updated
/** Nobody has done anything to it since: all that has happened was heard from elsewhere, and it says so itself. */
const onlyHeard = (x: Here, base: Base | undefined): boolean => !!base && x.work !== undefined && x.work === workIn(base)
/** How one stands, to be kept. */
export const standsAt = (rev: number, x: Here): Base => ({ rev, updated: x.updated, ...(workIn(x) === x.updated ? {} : { work: x.work }) })

export function decide(here: Here | undefined, base: Base | undefined, there: There | undefined): Step {
  if (!here) {
    if (!there || there.deleted) return base ? 'forget' : 'nothing'
    if (!base) return 'pull'
    // deleted here; but somebody has worked on it since, and work is never thrown away
    return there.rev === base.rev || onlyHeard(there, base) ? 'delete' : 'pull'
  }
  if (!there) return 'add'
  const mine = !base || here.updated !== base.updated
  const theirs = !base || there.rev !== base.rev
  if (there.deleted) return mine && !onlyHeard(here, base) ? 'push' : 'drop'
  if (!mine && !theirs) return 'nothing'
  // saved, but the answer never came back
  if (here.updated === there.updated && workIn(here) === workIn(there)) return 'note'
  if (!theirs) return 'push'
  // what was heard on one of them is heard again on the other, where it is not there yet. Only what somebody has done has to be kept
  if (!mine || onlyHeard(here, base)) return 'pull'
  return onlyHeard(there, base) ? 'push' : 'both'
}

/**
 * What is there was sent from here, and only the answer never came back, as when a phone is put away just then: that is how
 * the two stand now. Without this, the next thing done here would be taken for work on a second device.
 */
export const landed = (base: Base | undefined, there: Omit<There, 'deleted'> | undefined): Base | undefined => (there && base?.sent?.includes(there.updated) ? standsAt(there.rev, there) : base)

/**
 * When a job was last changed, once a customer's answer has been put on it. Every device that hears of the answer
 * puts it on for itself, and works this out the same, so that they are then in step and not each with a version of its own.
 */
export const stampOf = (updated: string, when: string): string => new Date(Math.max(Date.parse(updated) || 0, Date.parse(when) || 0) + 1).toISOString()

/** All that has been done to the one in the account since they were the same is that an answer was put on it, by an app from before a build said so itself. */
export function onlyAnswered(base: Base, there: There, answers: readonly string[]): boolean {
  let at = [base.updated, ...(base.sent ?? [])]
  // there may be more than one quote on it, each with an answer
  for (let n = 0; n < answers.length && n < 8 && !there.deleted; n++) {
    at = [...new Set(at.flatMap((was) => answers.map((when) => stampOf(was, when))))]
    if (at.includes(there.updated)) return true
  }
  return false
}

/** Did it fail for want of a signal, and not for some reason of its own? */
export const noSignal = (e: unknown): boolean => /failed to fetch|fetch failed|load failed|network ?error|network request|network connection|needs a signal|did not download/i.test(e instanceof Error ? e.message : String((e as { message?: string } | null)?.message ?? e))

const ODD = /[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]|\u0000/g
/** Without the few characters that the account's database will not take: they come in with words read from a PDF, or an emoji cut in half. */
export function clean<T>(x: T): T {
  const text = JSON.stringify(x)
  if (!text || !/\\u0000|\\ud[89a-f]/i.test(text)) return x
  const go = (y: unknown): unknown =>
    typeof y === 'string'
      ? y.replace(ODD, (m) => (m.length === 2 ? m : m === '\0' ? '' : '\ufffd'))
      : Array.isArray(y)
        ? y.map(go)
        : y && typeof y === 'object'
          ? Object.fromEntries(Object.entries(y).map(([k, v]) => [go(k), go(v)]))
          : y
  return go(x) as T
}
