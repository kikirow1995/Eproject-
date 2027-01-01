// What has been spent on the AI, on the front page of whoever has it. Nothing of it is fetched for anybody else, and where it cannot be, the page is as it is without.

import { accountsOn } from '../account/config'
import { PopUp } from '../ui/ErrorBoundary'
import { soon } from '../ui/lazy'
import { useAsk } from './state'

const nothing = (): null => null
const SpentCard = soon(() => import('./SpentCard').then((m) => m.default), nothing, () => false)

export function Spent() {
  const there = useAsk()
  if (!accountsOn || !there) return null
  return (
    <PopUp onGone={nothing}>
      <SpentCard />
    </PopUp>
  )
}
