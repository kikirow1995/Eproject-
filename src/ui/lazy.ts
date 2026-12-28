// Parts of the app that are fetched when they are wanted, so that what is on the screen first is there first.

import { createElement, useEffect, useState, type ComponentType } from 'react'

/** Fetch a part of the app that loads on demand, trying once more if the first request fails. */
export const twice = <T>(load: () => Promise<T>): Promise<T> =>
  load().catch(
    () =>
      new Promise<T>((resolve, reject) => {
        setTimeout(() => load().then(resolve, reject), 900)
      }),
  )

/** The parts that are not here yet, in the order they were spoken of: the ones used most come first. */
const parts: { get: () => Promise<unknown>; wanted?: () => boolean }[] = []

const Waiting = () => createElement('div', { className: 'page muted' }, 'Loading…')

/**
 * A page that is fetched when it is opened, or before that once there is nothing else to do. One that is here already
 * is there at once, and one that is not is there the moment it comes. (React's own way of waiting for a page keeps
 * "Loading…" up for a third of a second at the least, however soon the page is there.) `meanwhile`: what is shown until then.
 * `wanted`: whether it is for whoever is here at all. It is not fetched before it is opened for anybody else.
 */
export function soon<P extends object = object>(load: () => Promise<ComponentType<P>>, meanwhile: ComponentType = Waiting, wanted?: () => boolean): ComponentType<P> {
  let got: ComponentType<P> | undefined
  let coming: Promise<ComponentType<P>> | undefined
  const get = () =>
    (coming ??= twice(load).then(
      (c) => (got = c),
      (e: unknown) => {
        // asked for afresh the next time it is opened: the signal may be back
        coming = undefined
        throw e
      },
    ))
  parts.push({ get, wanted })
  return function Soon(props: P) {
    const [Shown, show] = useState<ComponentType<P> | undefined>(() => got)
    const [wrong, setWrong] = useState<{ why: unknown }>()
    useEffect(() => {
      if (Shown) return
      let live = true
      get().then(
        (c) => live && show(() => c),
        (why: unknown) => live && setWrong({ why }),
      )
      return () => {
        live = false
      }
    }, [Shown])
    // whatever is round it says what happened, with a way to try again
    if (wrong) throw wrong.why
    return Shown ? createElement(Shown, props) : createElement(meanwhile)
  }
}

const idle = () => new Promise<void>((done) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => done(), { timeout: 4000 }) : setTimeout(done, 200)))

let fetching = false
/** Once the first page is up and there is nothing else to do: the others, one at a time, so that each opens at once and all of them do with no signal. */
export async function fetchTheRest(): Promise<void> {
  if (fetching) return
  fetching = true
  for (const { get, wanted } of parts) {
    if (wanted && !wanted()) continue
    await idle()
    await get().catch(() => undefined)
  }
}
