// What a calculator reads and does while it is on the screen.

import { useMemo } from 'react'
import { useStore } from '../../model/store'
import type { CircuitKind } from '../../model/types'
import { useFigures } from './figures'
import { workOut, type Sum } from './job'
import type { CalcId } from './list'

/** The sum for the figures as they stand. `as`: for that sort of circuit, whichever is being worked on. */
export function useSum(as?: CircuitKind): Sum {
  const k = useFigures()
  const job = useStore((s) => s.project)
  return useMemo(() => workOut(k, job, as), [k, job, as])
}

export const openCalc = (calc: CalcId): void => useStore.getState().setUi({ calc })
