// How much room there is over a drawing once the tools have had theirs. It is said on the element that holds the
// drawing, for everything else that lies over it to go by: where the tools end, how tall it is, and a mark for each
// thing there is not the room for (see styles.css).

import { PHONE } from './kit'

/** Left of what comes next to them, px: a gap, the buttons for the storeys, and the panel of details at the right. */
const GAP = 10
const STOREYS = 52
const DETAILS = 292
/** The least that the tray of electrical items can be used at. */
const TRAY = 184
/** The stick for walking with, and the buttons down the right-hand side: in one column, and in two where there is not the height for that. */
const STICK = 138
const BUTTONS = 78
const TWO = 128
/** How wide the switch along the top is (plan, ceiling, floor, wall), with its words and with only its pictures. */
const WORDS = 395
const PICTURES = 165
/** Less height than this, and the buttons down the right-hand side do not fit one over the other. */
const LOW = 272
/** And less than this over the tools, not even in two columns: they go in a row. */
const FLAT = 196
/** Next to nothing: the tools have it all, until their drawer is shut. */
const NONE = 60
/** Less than this between the tools and the edge, and what a tool can be set to goes under them instead of beside them, if there is the height for it there. */
const BESIDE = 200
const UNDER = 58
/** What the button that begins a job takes under the tools, with a gap over it and under it. */
const FOOT = 52
/** Less than this between the tools and the edge, with no height either, and what a tool is for does not fit in words. */
const THIN = 300
/** The same on foot, with the small map up there as well. */
const THIN_WALK = 440
/** On an upright phone, less than this and what is over the plan is set closer. */
const SHORT = 472
/** In 3D there, what is needed over the tools for the heading, the small map and the buttons: with those in one column, and in two. */
const COLUMN = 430
const MAP = 344
/** The wiring diagram and the small map one over the other: on an upright phone, with a heading over the map, and anywhere else. */
const BOTH = 600
const PAIR = 350

/** Say it again. `gone`: tools that are on their way off the screen, and are not to be counted. */
export function sayRoom(ws: HTMLElement, gone?: Element): void {
  const over = ([...ws.children] as HTMLElement[]).filter((e) => e !== gone)
  const dock = over.find((e) => e.classList.contains('dock'))
  /** The menu of furniture, wherever it has not been moved out of the way: beside the tools, or on a phone in place of them. */
  const menu = over.find((e) => e.classList.contains('things') && !e.hasAttribute('data-moved'))
  /** Along the bottom, on a phone; or down the side. */
  const bar = !!dock?.classList.contains('dk-bar')
  const put = (name: string, px?: number) => (px === undefined ? ws.style.removeProperty(name) : ws.style.setProperty(name, `${px}px`))
  const own = dock && !bar ? dock.offsetWidth + 2 * GAP : undefined
  let [across, down] = [own, dock && bar ? dock.offsetHeight + 8 : undefined]
  put('--dock-w', own)
  if (menu?.classList.contains('foot')) down = menu.offsetHeight + 4
  else if (menu?.classList.contains('side')) [across, down] = menu.classList.contains('shut') ? [GAP, menu.offsetHeight + 4] : [menu.offsetWidth + GAP, undefined]
  else if (menu) across = (own ?? GAP) + menu.offsetWidth + GAP
  put('--dock-l', across)
  put('--dock-b', down)
  put('--room-h', ws.clientHeight)
  const left = ws.clientWidth - (across ?? GAP)
  // the words of the switch; the switch itself beside the details of something; and even the storeys beside them
  ws.toggleAttribute('data-tight', left - STOREYS - GAP < WORDS)
  ws.toggleAttribute('data-cramped', left - STOREYS - DETAILS < PICTURES)
  ws.toggleAttribute('data-under', across !== undefined && left < BESIDE && ws.clientHeight - dock!.offsetTop - dock!.offsetHeight >= UNDER)
  ws.toggleAttribute('data-free', !!dock && !bar && ws.clientHeight - dock.offsetTop - dock.offsetHeight >= FOOT)
  ws.toggleAttribute('data-jammed', left - STOREYS - DETAILS < 0)
  // a small phone, or any with a strip over the page: the demo, or the way back to where somebody was. In 3D what there is of it is what is over the tools
  const upright = window.matchMedia(PHONE).matches
  const plan = ws.classList.contains('plan2d')
  const walking = ws.classList.contains('walking')
  const tall = ws.clientHeight - (down ?? 0)
  ws.toggleAttribute('data-short', plan ? ws.clientHeight < SHORT : tall < COLUMN)
  ws.toggleAttribute('data-snug', (plan ? ws.clientHeight : tall) < (upright ? BOTH : PAIR))
  const low = tall < (upright && !plan ? MAP : LOW)
  ws.toggleAttribute('data-low', low)
  ws.toggleAttribute('data-flat', upright && tall < FLAT)
  ws.toggleAttribute('data-full', upright && tall < NONE)
  ws.toggleAttribute('data-thin', walking ? left < (low ? THIN_WALK : THIN) : low && left < THIN)
  // on foot, the stick beside the details of something; and beside the tray
  const free = left - STICK - (low ? TWO : BUTTONS)
  ws.toggleAttribute('data-narrow', free < DETAILS)
  ws.toggleAttribute('data-tiny', free < TRAY)
}
