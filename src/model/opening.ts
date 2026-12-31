// "Opening Mill Lane…", said from the moment a job is asked for until it is on the screen, whatever page it was asked for from. Working out
// a big one takes a phone a second or two, and nothing the app draws can change in that time: this is put on the page before that begins,
// and the browser brings it in by itself, only once there has been long enough to wonder. One that opens at once is opened without a word.

/** How long a job may take before anything is said, milliseconds. */
const PATIENCE = 400
/** Whatever goes wrong, it is not left standing. */
const MOST = 20_000

let up: HTMLElement | undefined

/** Whether a job with so many points in it takes long enough to work out for the page to be drawn before that is begun. */
export const takesAWhile = (points = 0): boolean => points > 120

/** Say that a job is being opened. Said again, it goes on as it was. */
export function opening(name = ''): void {
  if (typeof document === 'undefined' || !document.body) return
  const text = name.trim() ? `Opening ${name.trim()}…` : 'Opening…'
  if (up?.textContent === text) return
  opened()
  const el = document.createElement('div')
  up = el
  el.className = 'toast'
  el.setAttribute('role', 'status')
  el.textContent = text
  // the only one on it: a browser goes on with an animation while the page is busy as long as no other has hold of the same thing
  el.style.animation = 'none'
  el.animate?.([{ opacity: 0 }, { opacity: 1 }], { delay: PATIENCE, duration: 180, fill: 'both' })
  document.body.append(el)
  setTimeout(() => up === el && opened(), MOST)
}

/** It is on the screen, or is not going to be. */
export function opened(): void {
  up?.remove()
  up = undefined
}

/** Let the page be drawn as it stands, before work that holds everything up. One that is out of sight is not drawn at all, and is not waited for. */
export const drawnFirst = (): Promise<void> =>
  new Promise((done) => {
    if (typeof requestAnimationFrame === 'undefined' || document.hidden) return done()
    const t = setTimeout(done, 200)
    requestAnimationFrame(() =>
      setTimeout(() => {
        clearTimeout(t)
        done()
      }),
    )
  })
