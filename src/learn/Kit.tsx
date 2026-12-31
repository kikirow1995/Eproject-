// What is picked up, worn or put up for a job: a picture of each, with its name.

import { BookOpenText, Camera, ClipboardList, Construction, Drill, Flashlight, Glasses, HardHat, KeyRound, LockKeyhole, type LucideIcon, Pen, PocketKnife, RulerDimensionLine, Screwdriver, Smartphone, StickyNote, Tag, Torus, Wrench } from 'lucide-react'
import { type Show, type Thing, THINGS } from '../model/shows'
import { W, Words } from './draw'

/** The ones that there is no ready picture of, drawn as the rest are: a line of 1.6 on a square of 24. */
const OWN: Partial<Record<Thing, string>> = {
  tester: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z M7.5 6h9v4.5h-9z M12 13a3 3 0 1 0 .01 0Z M12 16l1.5-1.8',
  volts: 'M5.5 8h3a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2V9a1 1 0 0 1 1-1Z M7 8V3 M7 11.2h.01 M7 13.6h.01 M7 16h.01 M16 8h2a1 1 0 0 1 1 1v8a1.8 1.8 0 0 1-1.8 1.8h-.4A1.8 1.8 0 0 1 15 17V9a1 1 0 0 1 1-1Z M17 8V3 M7 19c0 3.4 10 3.4 10-.2',
  'proving-unit': 'M5 9h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Z M8.5 9V6 M15.5 9V6 M7 6h3 M14 6h3 M12.8 11.6l-2.4 3.2h3.2l-2.4 3.2',
  'lock-off': 'M7 11h10v10H7z M10.5 14h3v4h-3z M8.5 11V8h7v3 M10 8V5.4a2 2 0 0 1 4 0V8',
  leads: 'M6 2.5v4 M18 2.5v4 M4.8 6.5h2.4v6H4.8z M16.8 6.5h2.4v6h-2.4z M6 12.5c0 5 4 3.5 4 9 M18 12.5c0 5-4 3.5-4 9',
  multimeter: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z M8.5 5h7v4h-7z M12 11.6a2.9 2.9 0 1 0 .01 0Z M12 14.5l-1.4-1.7 M9.5 19.6h.01 M14.5 19.6h.01',
  clamp: 'M9.6 9.4a4.4 4.4 0 1 1 4.8 0 M8 9.6h8V20a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2Z M10 12.6h4v3h-4z M12 18.8h.01',
  pat: 'M4 7h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z M8 7V4h8v3 M6 10h6v3H6z M15 10h3.6v4H15z M16.8 11.2v.8 M6.5 16.6l1.3 1.3 2.6-2.8',
  'socket-tester': 'M7 4h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z M9 17v3.4 M15 17v3.4 M12 17v4.4 M9 9h.01 M12 9h.01 M15 9h.01 M8.6 12.6h6.8',
  'ring-lead': 'M7 9h10v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2Z M9.5 18v3.5 M14.5 18v3.5 M9.2 12.6h.01 M12 12.6h.01 M14.8 12.6h.01 M9.2 9C9.2 5 6 6 5 2.5 M14.8 9c0-4 3.2-3 4.2-6.5',
  link: 'M2.5 13h4l2-2 M2.5 16h4l2 2 M21.5 13h-4l-2-2 M21.5 16h-4l-2 2 M6.5 14.5c0-10 11-10 11 0',
  stakes: 'M2.5 14h19 M8 5v14.5 M6 5h4 M16 5v14.5 M14 5h4 M7 18l1 2 1-2 M15 18l1 2 1-2 M10 5c2 3 2 3 4 0',
  'smoke-can': 'M8 10h8v10a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 20Z M8.8 10a3.2 3.2 0 0 1 6.4 0 M11 6.8V4.5h2.2v2.3 M8 14h8 M16.5 4.5h.01 M19 3h.01 M19 6h.01 M21.5 4.5h.01',
  'heat-gun': 'M3 6h9.5a3.2 3.2 0 0 1 0 6.4H3Z M7.5 12.4L9 20.5h3.8l-1.5-8.1 M17.5 6.5c1.4 1.3-1.4 2 0 5 M20.5 6.5c1.4 1.3-1.4 2 0 5',
  gloves: 'M7 21.5V15l-2.6-3.6a1.4 1.4 0 0 1 2.3-1.7L8 11.5V5a1.25 1.25 0 0 1 2.5 0v5V3.7a1.25 1.25 0 0 1 2.5 0V10V4.7a1.25 1.25 0 0 1 2.5 0v5.8V7.2a1.25 1.25 0 0 1 2.5 0V14c0 2.2-1 3-1 5v2.5Z M7 18.2h10.1',
  mask: 'M5 9c3-2 4.5-3 7-3s4 1 7 3v4c0 3-3 6-7 6s-7-3-7-6Z M5 9.5L2.3 9 M19 9.5l2.7-.5 M5 13.5l-2.7 1.5 M19 13.5l2.7 1.5 M9 12h6 M9.5 15h5',
  boots: 'M6 3h6.5v8c2 2.2 7 1.8 8 5v3.5H6Z M6 16.5h14.5 M9.5 6h3 M9.5 8.8h3',
  ladder: 'M8.5 3h3.6L18.5 21 M8.5 3L4 21 M7.3 8h6.5 M6.2 12.5h9.2 M5 17h12',
  torque: 'M8 3h6v9a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2Z M11 14v7.5 M9.5 6h3 M9.5 8.5h3 M17.5 7a6 6 0 0 1 0 8 M17.5 15l.3-2.5 M17.5 15l2.3-.4',
  strippers: 'M7.5 2.5c-.5 3 1.5 5.5 4.5 8 M16.5 2.5c.5 3-1.5 5.5-4.5 8 M12 10.5c-4 2-5.5 5-5.5 11 M12 10.5c4 2 5.5 5 5.5 11 M9 5.5h1.5 M13.5 5.5H15 M12 10.5h.01',
  cutters: 'M9 3c-2.5 2.5-1 5.5 3 7.5 M15 3c2.5 2.5 1 5.5-3 7.5 M9 3l3 5 3-5 M12 10.5c-4 2-5.5 5-5.5 11 M12 10.5c4 2 5.5 5 5.5 11 M12 10.5h.01',
  crimper: 'M6.5 2.5h4.3v5H6.5z M13.2 2.5h4.3v5h-4.3z M8.5 7.5l3.5 3 3.5-3 M12 10.5c-4 2-5.5 5-5.5 11 M12 10.5c4 2 5.5 5 5.5 11',
  hacksaw: 'M3 9V5h14.5 M3 9h14.5v2.2l-1.2-1-1.2 1-1.2-1-1.2 1-1.2-1-1.2 1-1.2-1-1.2 1-1.2-1-1.2 1-1.2-1L3 11.2Z M17.5 5c3.5 0 4.5 2 3.5 5.5L19.5 16h-3.8l1.8-5',
  chisel: 'M3.5 20.5l3 .3L16 11.3 12.7 8 3.2 17.5Z M12.7 8L16 4.7a2.3 2.3 0 0 1 3.3 3.3L16 11.3',
  level: 'M2.5 9h19v6.5h-19z M9.5 9v6.5 M14.5 9v6.5 M11.3 12.2h1.4 M5 12.2h1.5 M17.5 12.2H19',
  detector: 'M8 3h8v9H8z M10 12v7a2 2 0 0 0 4 0v-7 M10.5 6h3 M10.5 8.5h3 M5 4c-1.3 2.3-1.3 5 0 7 M19 4c1.3 2.3 1.3 5 0 7',
  rods: 'M3 21L16.5 7.5 M16.5 7.5a2.3 2.3 0 1 1 1.7.7 M6.5 21L20 8.5 M3 17.5L13.5 7',
  gland: 'M9 2.5h6v3H9z M7.5 5.5h9L18 9v3l-1.5 3.5h-9L6 12V9Z M8 15.5h8v2H8z M9.5 17.5h5v4h-5z M6 10.5h12',
  clips: 'M4 19v-7a5 5 0 0 1 10 0v7 M4 19H2 M14 14h5v5h-5 M16.5 14V5.5 M14.5 5.5h4',
  sleeve: 'M3 9h18v6.5H3z M8 9l-3.5 6.5 M13 9l-3.5 6.5 M18 9l-3.5 6.5',
}
const READY: Partial<Record<Thing, LucideIcon>> = { book: BookOpenText, lock: LockKeyhole, tag: Tag, key: KeyRound, glasses: Glasses, hat: HardHat, torch: Flashlight, driver: Screwdriver, knife: PocketKnife, spanner: Wrench, drill: Drill, tape: RulerDimensionLine, grommet: Torus, label: StickyNote, camera: Camera, pen: Pen, phone: Smartphone, form: ClipboardList, barrier: Construction }

export function Kit({ s }: { s: Extract<Show, { t: 'kit' }> }) {
  const n = s.things.length
  const cols = n <= 4 ? n : Math.ceil(n / 2)
  const rows = n > 4 ? 2 : 1
  const wide = Math.min(116, W / cols)
  const tall = rows === 2 ? 98 : 130
  const icon = rows === 2 ? 42 : 58
  const left = (W - wide * cols) / 2
  return s.things.map((t, i) => {
    const row = Math.floor(i / cols)
    // a last row that is short is in the middle
    const short = row && n % cols ? ((cols - (n % cols)) * wide) / 2 : 0
    const [x, y] = [left + short + (i % cols) * wide + wide / 2, rows === 2 ? 2 + row * 100 : 35]
    const Ready = READY[t]
    return (
      <g key={t}>
        <rect x={x - wide / 2 + 3} y={y} width={wide - 6} height={tall - 4} rx={10} className="sh-back" />
        {Ready ? (
          <Ready x={x - icon / 2} y={y + 9} width={icon} height={icon} color="var(--accent-text)" strokeWidth={1.5} />
        ) : (
          <svg x={x - icon / 2} y={y + 9} width={icon} height={icon} viewBox="0 0 24 24" fill="none" stroke="var(--accent-text)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
            <path d={OWN[t]} />
          </svg>
        )}
        <Words x={x} y={y + (rows === 2 ? 71 : 96)} wide={wide - 12} size={rows === 2 ? 10.5 : 11.5} most={2}>
          {THINGS[t]}
        </Words>
      </g>
    )
  })
}
