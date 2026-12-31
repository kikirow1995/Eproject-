// A lesson over a page of the creator's own company, for whoever has that part, and may have nothing else of the app. It is the player that the Learning page
// has, so there is one of it to keep right. There is no way out of it but back to where it was opened: the build in it is only looked at.

import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Settings } from '../model/types'
import './over.css'
import Player from './Player'
import type { One } from './shelf'

export default function Over({ lesson, theme, shut, done }: { lesson: One['lesson']; /** Light or dark, as the page under it is. */ theme: Settings['theme']; shut: () => void; done: () => void }) {
  const [at, go] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  // the colours are the app's own, and it may be the other way about from the page: whoever has only that page has never chosen any for the app
  useLayoutEffect(() => {
    const page = document.documentElement
    const was = page.dataset.theme
    page.dataset.theme = theme
    return () => {
      if (was) page.dataset.theme = was
      else delete page.dataset.theme
    }
  }, [theme])
  useLayoutEffect(() => box.current?.focus({ preventScroll: true }), [])
  return createPortal(
    <div className="lesson-over" ref={box} role="dialog" aria-modal="true" aria-label={lesson.title} tabIndex={-1}>
      <Player lesson={lesson} theme={theme} at={at} go={go} shut={shut} finish={done} />
    </div>,
    // outside what has styles of its own, and still under whatever is along the top of both parts of the app
    document.querySelector('.side-page') ?? document.body,
  )
}
