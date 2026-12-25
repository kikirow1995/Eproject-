// Whether somebody has signed in on this device before. On its own, so that it can be asked before anything else is here.

/** Where the last answer about who they are and how they stand is kept, for when there is no signal. */
export const STANDING = 'eproject-standing'

export const been = (): boolean => {
  try {
    return !!localStorage.getItem(STANDING)
  } catch {
    return false
  }
}
