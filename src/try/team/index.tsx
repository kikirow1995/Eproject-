// The company's own side of the app, as one of its two made-up people. The pages are the ones that the real company has: only what is
// behind them is made up.

import { useEffect, useMemo } from 'react'
import { lookForTeamAi } from '../../ai/team/ask'
import { Certiphase } from '../../certiphase'
import { team } from './now'
import { hostOf, watch, type Who } from './visit'

export default function TeamTry({ who }: { who: Who }) {
  const host = useMemo(() => hostOf(who), [who])
  // from now on they are taken to where something is done by the section's own way about
  useEffect(() => {
    watch()
    void lookForTeamAi()
    team.shown = Date.now()
    return () => void (team.shown = undefined)
  }, [host])
  return <Certiphase host={host} />
}
