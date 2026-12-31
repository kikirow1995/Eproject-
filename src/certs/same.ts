import { useRef } from 'react'

/** What it was before, for as long as it says the same: what is drawn from a list that is worked out afresh each time is then drawn once. */
export function useSame<T>(v: T): T {
  const had = useRef(v)
  if (had.current !== v && JSON.stringify(had.current) !== JSON.stringify(v)) had.current = v
  return had.current
}
