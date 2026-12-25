// How each part of a working diagram is drawn. Everything is in grid squares
// about the middle of the part; the caller turns and places it.

import type { ReactNode } from 'react'
import type { Look } from './look'
import type { Part } from './types'

const stub = (x1: number, y1: number, x2: number, y2: number, k: string) => <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} className="sim-lead" />
const dot = (x: number, y: number, k: string) => <circle key={k} cx={x} cy={y} r={0.09} className="sim-contact" />

function Box({ w, h, on, children }: { w: number; h: number; on?: boolean; children?: ReactNode }) {
  return (
    <>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={0.14} className={`sim-box ${on ? 'on' : ''}`} />
      {children}
    </>
  )
}

/** Small upright lettering that stays readable whichever way the part is turned, or turned over. */
function Tag({ x = 0, y = 0, rot, flip, children, cls = '' }: { x?: number; y?: number; rot: number; flip?: boolean; children: ReactNode; cls?: string }) {
  return (
    <text transform={`translate(${x} ${y})${flip ? ' scale(-1 1)' : ''} rotate(${-rot * 90})`} className={`sim-tag ${cls}`} textAnchor="middle" dominantBaseline="central">
      {children}
    </text>
  )
}

export function PartSymbol({ p, look }: { p: Part; look: Look }) {
  const rot = p.rot ?? 0
  const { on, level, tripped, timing } = look
  switch (p.kind) {
    case 'supply':
      return (
        <>
          <Box w={1.4} h={3} on />
          {stub(0.7, -1, 1, -1, 'l')}
          {stub(0.7, 1, 1, 1, 'n')}
          <Tag x={0.3} y={-1} rot={rot} cls="strong">
            L
          </Tag>
          <Tag x={0.3} y={1} rot={rot} cls="strong">
            N
          </Tag>
          <Tag x={-0.1} y={0} rot={rot}>
            230 V
          </Tag>
        </>
      )
    case 'mcb':
      return (
        <>
          {stub(-1, 0, -0.45, 0, 'a')}
          {stub(0.45, 0, 1, 0, 'b')}
          {dot(-0.45, 0, 'c1')}
          {dot(0.45, 0, 'c2')}
          <line x1={-0.45} y1={0} x2={on ? 0.45 : 0.32} y2={on ? 0 : -0.5} className={`sim-blade ${tripped ? 'bad' : ''}`} />
          <path d="M 0.05 -0.2 l 0.2 0.2 m 0 -0.2 l -0.2 0.2" className={`sim-mark ${tripped ? 'bad' : ''}`} transform={on ? undefined : 'rotate(-28 -0.45 0)'} />
          <rect x={-0.7} y={-0.72} width={1.4} height={1.1} rx={0.12} className={`sim-frame ${tripped ? 'bad' : ''}`} />
        </>
      )
    case 'sw1':
      return (
        <>
          {stub(-1, 0, -0.45, 0, 'a')}
          {stub(0.45, 0, 1, 0, 'b')}
          {dot(-0.45, 0, 'c1')}
          {dot(0.45, 0, 'c2')}
          <line x1={-0.45} y1={0} x2={on ? 0.45 : 0.34} y2={on ? 0 : -0.5} className="sim-blade" />
        </>
      )
    case 'sw2':
      return (
        <>
          {stub(-1, 0, -0.4, 0, 'c')}
          {stub(0.4, -1, 1, -1, 'l1')}
          {stub(0.4, 1, 1, 1, 'l2')}
          {dot(-0.4, 0, 'd0')}
          {dot(0.4, -1, 'd1')}
          {dot(0.4, 1, 'd2')}
          <line x1={-0.4} y1={0} x2={0.4} y2={on ? 1 : -1} className="sim-blade" />
          {/* what is stamped beside each of its terminals */}
          <Tag x={0.72} y={-0.68} rot={rot} flip={p.flip} cls="term">
            L1
          </Tag>
          <Tag x={0.72} y={0.68} rot={rot} flip={p.flip} cls="term">
            L2
          </Tag>
          <Tag x={-0.62} y={0.34} rot={rot} flip={p.flip} cls="term">
            COM
          </Tag>
        </>
      )
    case 'swi':
      return (
        <>
          {stub(-1, -1, -0.4, -1, 'a1')}
          {stub(-1, 1, -0.4, 1, 'a2')}
          {stub(0.4, -1, 1, -1, 'b1')}
          {stub(0.4, 1, 1, 1, 'b2')}
          {dot(-0.4, -1, 'd1')}
          {dot(-0.4, 1, 'd2')}
          {dot(0.4, -1, 'd3')}
          {dot(0.4, 1, 'd4')}
          <line x1={-0.4} y1={-1} x2={0.4} y2={on ? 1 : -1} className="sim-blade" />
          <line x1={-0.4} y1={1} x2={0.4} y2={on ? -1 : 1} className="sim-blade" />
        </>
      )
    case 'pb':
    case 'pbnc':
    case 'estop': {
      // a bar that bridges the two contacts, with a stem and a cap to press
      const closed = p.kind === 'pb' ? on : !on
      const pressed = on
      const rest = p.kind === 'pb' ? -0.3 : 0
      const y = p.kind === 'pb' ? (pressed ? 0 : rest) : pressed ? 0.3 : 0
      return (
        <>
          {stub(-1, 0, -0.4, 0, 'a')}
          {stub(0.4, 0, 1, 0, 'b')}
          {dot(-0.4, 0, 'c1')}
          {dot(0.4, 0, 'c2')}
          <line x1={-0.48} y1={y} x2={0.48} y2={y} className={`sim-blade ${closed ? '' : 'open'}`} />
          <line x1={0} y1={y} x2={0} y2={-0.62} className="sim-stem" />
          {p.kind === 'estop' ? <path d="M -0.42 -0.62 a 0.42 0.3 0 0 1 0.84 0 z" className={`sim-cap stop ${pressed ? 'in' : ''}`} /> : <line x1={-0.28} y1={-0.62} x2={0.28} y2={-0.62} className={`sim-cap ${p.kind === 'pbnc' ? 'red' : 'green'}`} />}
        </>
      )
    }
    case 'lamp':
      return (
        <>
          {stub(-1, 0, -0.5, 0, 'a')}
          {stub(0.5, 0, 1, 0, 'b')}
          {level > 0.02 && <circle r={0.5 + 0.55 * Math.sqrt(level)} className="sim-glow" style={{ opacity: 0.18 + 0.5 * level }} />}
          <circle r={0.5} className="sim-lamp" style={level > 0.02 ? { fill: `color-mix(in srgb, #ffd54a ${Math.round(25 + 75 * Math.sqrt(level))}%, var(--bg-2))` } : undefined} />
          <path d="M -0.35 -0.35 L 0.35 0.35 M 0.35 -0.35 L -0.35 0.35" className="sim-cross" />
        </>
      )
    case 'load': {
      const letter = p.icon === 'heater' ? 'H' : p.icon === 'fan' ? 'F' : p.icon === 'boiler' ? 'B' : p.icon === 'pump' ? 'P' : p.icon === 'sounder' ? 'S' : p.icon === 'socket' ? '13A' : p.icon === 'other' ? '' : 'M'
      const turns = p.icon === undefined || p.icon === 'motor' || p.icon === 'fan' || p.icon === 'pump'
      return (
        <>
          {stub(-1, 0, -0.55, 0, 'a')}
          {stub(0.55, 0, 1, 0, 'b')}
          {turns ? <circle r={0.55} className={`sim-box ${on ? 'on' : ''}`} /> : <rect x={-0.55} y={-0.5} width={1.1} height={1} rx={0.12} className={`sim-box ${on ? 'on' : ''}`} />}
          {turns && on && <path d="M 0 -0.4 A 0.4 0.4 0 0 1 0.4 0" className="sim-spin" />}
          <Tag rot={rot} cls="strong">
            {letter}
          </Tag>
          {level > 0.02 && !on && (
            <Tag y={0.85} rot={rot} cls="warn">
              low volts
            </Tag>
          )}
        </>
      )
    }
    case 'coil':
      return (
        <>
          {stub(-1, 0, -0.5, 0, 'a')}
          {stub(0.5, 0, 1, 0, 'b')}
          <Box w={1} h={0.8} on={on} />
          <Tag rot={rot} cls="strong">
            {p.ref ?? 'K1'}
          </Tag>
        </>
      )
    case 'cno':
    case 'cnc':
      // the two plates of a ladder-diagram contact; a bar across them when it is made
      return (
        <>
          {stub(-1, 0, -0.18, 0, 'a')}
          {stub(0.18, 0, 1, 0, 'b')}
          <line x1={-0.18} y1={-0.4} x2={-0.18} y2={0.4} className={`sim-plate ${on ? 'on' : ''}`} />
          <line x1={0.18} y1={-0.4} x2={0.18} y2={0.4} className={`sim-plate ${on ? 'on' : ''}`} />
          {p.kind === 'cnc' && <line x1={-0.36} y1={0.42} x2={0.36} y2={-0.42} className={`sim-plate thin ${on ? 'on' : ''}`} />}
          {on && <line x1={-0.18} y1={0} x2={0.18} y2={0} className="sim-plate on" />}
          {/* named beside it already, as a rule: only a bare contact is marked with whose it is */}
          {!p.label && (
            <Tag y={-0.72} rot={rot}>
              {p.ref ?? 'K1'}
            </Tag>
          )}
        </>
      )
    case 'timer':
    case 'pir':
    case 'photo': {
      const made = p.kind === 'pir' ? timing : undefined
      return (
        <>
          {stub(-1, 0, -0.8, 0, 'l')}
          {stub(0.8, 0, 1, 0, 'o')}
          {stub(0, 0.8, 0, 1, 'n')}
          <Box w={1.6} h={1.6} on={on} />
          {p.kind === 'timer' && (
            <>
              <circle r={0.42} className="sim-glyph" />
              <path d="M 0 -0.26 V 0 L 0.2 0.12" className="sim-glyph" />
            </>
          )}
          {p.kind === 'pir' && <path d="M -0.4 0.25 A 0.45 0.45 0 0 1 0.4 0.25 M -0.24 0.3 A 0.27 0.27 0 0 1 0.24 0.3 M -0.42 -0.2 l 0.16 -0.2 M 0.42 -0.2 l -0.16 -0.2 M 0 -0.34 v -0.2" className={`sim-glyph ${made ? 'hot' : ''}`} />}
          {p.kind === 'photo' && <path d="M 0.18 -0.4 A 0.42 0.42 0 1 0 0.4 0.22 A 0.34 0.34 0 0 1 0.18 -0.4 Z" className="sim-glyph" />}
        </>
      )
    }
    case 'stat':
      return (
        <>
          {stub(-1, 0, -0.45, 0, 'a')}
          {stub(0.45, 0, 1, 0, 'b')}
          {dot(-0.45, 0, 'c1')}
          {dot(0.45, 0, 'c2')}
          <line x1={-0.45} y1={0} x2={on ? 0.45 : 0.34} y2={on ? 0 : -0.5} className="sim-blade" />
          <Tag y={0.5} rot={rot}>
            {on ? 'calling' : '°C'}
          </Tag>
        </>
      )
    case 'runon':
      return (
        <>
          {stub(-1, -1, -0.8, -1, 'l')}
          {stub(-1, 1, -0.8, 1, 's')}
          {stub(0.8, 0, 1, 0, 'o')}
          {stub(0, 1.3, 0, 2, 'n')}
          <Box w={1.6} h={2.6} on={on} />
          <Tag x={-0.42} y={-1} rot={rot}>
            L
          </Tag>
          <Tag x={-0.38} y={1} rot={rot}>
            SL
          </Tag>
          <circle cx={0.25} r={0.34} className="sim-glyph" />
          <path d="M 0.25 -0.2 V 0 L 0.4 0.1" className="sim-glyph" />
        </>
      )
    case 'valve':
      return (
        <>
          {stub(-1, -1, -0.8, -1, 'm')}
          {stub(-1, 1, -0.8, 1, 'n')}
          {stub(0.8, -1, 1, -1, 'c')}
          {stub(0.8, 1, 1, 1, 'o')}
          <Box w={1.6} h={2.6} on={on} />
          <path d="M -0.42 -0.3 L 0.42 0.3 V -0.3 L -0.42 0.3 Z" className={`sim-glyph ${on ? 'hot' : ''}`} />
          <Tag y={0.85} rot={rot}>
            {on ? 'open' : timing ? 'opening' : 'shut'}
          </Tag>
        </>
      )
    case 'node':
      return <circle r={0.15} className="sim-node" />
  }
  return null
}
