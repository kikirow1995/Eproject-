// Parts of the app that are fetched when they are wanted, so that what is on the screen first is there first.

import { createElement, useEffect, useState, type ComponentType } from 'react'
import { useLayer } from './kit'

/** Fetch a part of the app that loads on demand, trying once more if the first request fails. */
export const twice = <T>(load: () => Promise<T>): Promise<T> =>
  load().catch(
    () =>
      new Promise<T>((resolve, reject) => {
        setTimeout(() => load().then(resolve, reject), 900)
      }),
  )
/** What is said of a part that would not come the second time either. */
export const NOT_DOWNLOADED = 'That part of the app did not download. Check your signal, then load the app again.'
/** A part that is no page of its own, for whatever was pressed to wait for. One that cannot be fetched fails with those words. */
export const fetched = <T>(load: () => Promise<T>): Promise<T> =>
  twice(load).catch((e: unknown) => {
    console.error('Part of the app did not download:', e)
    throw new Error(NOT_DOWNLOADED)
  })

interface Part {
  get: () => Promise<unknown>
  here: () => boolean
  wanted?: () => boolean
}
/** The parts that are not here yet, in the order they were spoken of: the ones used most come first. What comes up over a page comes after all the pages. */
const pages: Part[] = []
const sheets: Part[] = []
const first: Part['get'][] = []
/** What is no page itself, and is wanted by nearly all of them: it is fetched ahead of them. */
export function fetchFirst(get: Part['get'], here: Part['here']): void {
  first.push(get)
  pages.unshift({ get, here })
}
/** A sheet that something is typed in does not come up before that is here: what was typed could come to nothing if it was fetched only then, and could not be. */
export const withFirst = <T>(coming: Promise<T>): Promise<T> => Promise.all([coming, ...first.map((get) => get())]).then(([c]) => c)

const Waiting = () => createElement('div', { className: 'page muted' }, 'Loading…')

/**
 * A sheet that has been asked for and is not here yet. Nothing is seen of it, but it counts as being up from the press on: what only offers itself to
 * somebody new does not come up in front of it, a key does nothing to the page behind it, and Escape or going back puts it off.
 */
export function OnItsWay({ onClose }: { onClose?: () => void }): null {
  useLayer()
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose?.()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [onClose])
  return null
}

/**
 * A page that is fetched when it is opened, or before that once there is nothing else to do. One that is here already
 * is there at once, and one that is not is there the moment it comes. (React's own way of waiting for a page keeps
 * "Loading…" up for a third of a second at the least, however soon the page is there.) `meanwhile`: what is shown until then.
 * `wanted`: whether it is for whoever is here at all. It is not fetched before it is opened for anybody else.
 */
export const soon = <P extends object = object>(load: () => Promise<ComponentType<P>>, meanwhile: ComponentType<P> = Waiting, wanted?: () => boolean): ComponentType<P> => part(pages, load, meanwhile, wanted)

/**
 * The same for a sheet that comes up over a page. Nothing is seen of it until it is here, and it is fetched ahead once the pages have been.
 * Put it in a `PopUp`, so that one which cannot be fetched leaves the page under it as it was. `shut`: what puts it away, for one that is not given an `onClose`.
 */
export const sheet = <P extends object = object>(load: () => Promise<ComponentType<P>>, wanted?: () => boolean, shut?: () => void): ComponentType<P> =>
  part(sheets, () => withFirst(load()), (props: P) => createElement(OnItsWay, { onClose: shut ?? (props as { onClose?: () => void }).onClose }), wanted)

function part<P extends object>(list: Part[], load: () => Promise<ComponentType<P>>, meanwhile: ComponentType<P>, wanted?: () => boolean): ComponentType<P> {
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
  list.push({ get, here: () => !!got, wanted })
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
    return createElement(Shown ?? meanwhile, props)
  }
}

const idle = () => new Promise<void>((done) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => done(), { timeout: 4000 }) : setTimeout(done, 200)))

let fetching = false
let again = false
/**
 * Once the first page is up and there is nothing else to do: the others, one at a time, so that each opens at once and all of them do with no signal.
 * It is asked for at the sign-in page, where it is not known yet who is there, and again once they are in: what was not for anybody then may be for them.
 */
export async function fetchTheRest(): Promise<void> {
  if (fetching) return void (again = true)
  fetching = true
  do {
    again = false
    for (const { get, here, wanted } of [...pages, ...sheets]) {
      if (here() || (wanted && !wanted())) continue
      await idle()
      await get().catch(() => undefined)
    }
  } while (again)
  fetching = false
}
