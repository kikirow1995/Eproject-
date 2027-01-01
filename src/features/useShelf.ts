import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { loadShelf, onShelf, shelfNow, thingsIn, usesOf, type LibThing } from '../model/library'
import { useEverybodys } from '../model/made'
import type { ID, Project } from '../model/types'

/** The app's own furniture, equipment and finishes, fetched if they are not here yet: whatever shows them is drawn again when they come. `wanted`: false where there is nothing of theirs to show, so that they are not fetched for nothing. */
export function useOwnShelf(wanted = true): ReadonlyMap<ID, LibThing> {
  useEffect(() => {
    if (wanted) void loadShelf()
  }, [wanted])
  return useSyncExternalStore(onShelf, shelfNow)
}

/** All that anybody can choose from: the app's own, and with them what everybody has been given. What somebody has made of their own is apart from these: see useMine. To put the two together every one of them is read, which whoever only shows what is on a job is not to wait for: that is `useOwnShelf`, and `libOf`. */
export function useShelf(wanted = true): ReadonlyMap<ID, LibThing> {
  const app = useOwnShelf(wanted)
  const more = useEverybodys()
  return useMemo(() => (more.length ? new Map([...thingsIn(more).map((t) => [t.id, t] as const), ...app]) : app), [app, more])
}

/** The same for a view of a job: they are fetched once there is anything of theirs on it. It is asked again with every change, and so goes no further than the first it comes to. */
export function useShelfFor({ assets, points, buildings, roads, ground }: Pick<Project, 'assets' | 'points' | 'buildings' | 'roads' | 'ground'>): ReadonlyMap<ID, LibThing> {
  const built = useMemo(() => usesOf({ buildings, roads, ground }).size > 0, [buildings, roads, ground])
  return useOwnShelf(built || assets.some((x) => x.lib) || points.some((x) => x.lib))
}
