// A job is on this device and in the account, and either may have moved on since they were last the
// same. What to do about it is worked out here, on its own, so that every case can be gone through.

export interface Here {
  updated: string
}
/** How they stood when they were last the same. */
export interface Base {
  rev: number
  updated: string
}
export interface There {
  rev: number
  updated: string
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

export function decide(here: Here | undefined, base: Base | undefined, there: There | undefined): Step {
  if (!here) {
    if (!there || there.deleted) return base ? 'forget' : 'nothing'
    if (!base) return 'pull'
    // deleted here; but somebody has worked on it since, and work is never thrown away
    return there.rev === base.rev ? 'delete' : 'pull'
  }
  if (!there) return 'add'
  const mine = !base || here.updated !== base.updated
  const theirs = !base || there.rev !== base.rev
  if (there.deleted) return mine ? 'push' : 'drop'
  if (!mine && !theirs) return 'nothing'
  // saved, but the answer never came back
  if (here.updated === there.updated) return 'note'
  if (!theirs) return 'push'
  return mine ? 'both' : 'pull'
}
