// Small things kept on this device by name, as words: how a list was left, where a window was put, whose phone it is.
// While a demo is on they are kept in the page only, so that it neither starts from somebody's own ways nor changes them.

let made: Map<string, string> | undefined

export function readSmall(key: string): string | undefined {
  if (made) return made.get(key)
  try {
    return localStorage.getItem(key) ?? undefined
  } catch {
    // nothing can be kept here
    return undefined
  }
}

/** With nothing given it is forgotten. */
export function keepSmall(key: string, words: string | undefined): void {
  if (made) {
    if (words === undefined) made.delete(key)
    else made.set(key, words)
    return
  }
  try {
    if (words === undefined) localStorage.removeItem(key)
    else localStorage.setItem(key, words)
  } catch {
    // not kept for next time, and no harm done
  }
}

/** Several of them under one name. */
export function readSome<T>(key: string): Record<string, T | undefined> {
  try {
    return (JSON.parse(readSmall(key) ?? '{}') as Record<string, T>) ?? {}
  } catch {
    return {}
  }
}

/** From now on none of it is read from the device or written to it, and there is nothing there yet. Or, with `false`, it is again. */
export const pretendSmall = (on: boolean): void => void (made = on ? new Map() : undefined)
