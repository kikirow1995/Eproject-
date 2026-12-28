// What is on the screen of the plan, or of a wall seen square-on, as a picture. The drawing there is made of lines and letters
// that take their colours from the page they are on, so it is copied with every colour written into it, and that is drawn as a
// picture as sharp as a photo. Nothing that floats over the drawing — the tools, the trays, the bars — is part of it.

const KEPT = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'paint-order', 'visibility', 'color', 'stop-color', 'stop-opacity', 'mix-blend-mode', 'clip-path', 'mask', 'filter'] as const
/** What a thing has with nothing said about it, so that there is no need to say it. */
const PLAIN: Partial<Record<(typeof KEPT)[number], string>> = { 'fill-opacity': '1', 'fill-rule': 'nonzero', 'stroke-opacity': '1', 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'stroke-miterlimit': '4', opacity: '1', 'letter-spacing': 'normal', 'mix-blend-mode': 'normal', 'clip-path': 'none', mask: 'none', filter: 'none' }

/** Longest side of the picture, and how many times over the screen's own size it is drawn at the most. */
const LONG = 1600
const TIMES = 3

/** What is behind the drawing: the first thing under it that is not clear. */
function ground(el: Element | null): string {
  for (let x = el; x; x = x.parentElement) {
    const c = getComputedStyle(x).backgroundColor
    if (c && c !== 'transparent' && !/^rgba\(.*, 0\)$/.test(c)) return c
  }
  return '#ffffff'
}

/** A place in the page that one thing is drawn by, such as a pattern, said as it is inside the picture. */
const within = (s: string) => s.replace(/url\((["']?)[^"')]*#([^"')]+)\1\)/g, 'url(#$2)')

export function snapPlan(svg: SVGSVGElement): Blob | null {
  const { clientWidth: w, clientHeight: h } = svg
  if (!w || !h) return null
  const copy = svg.cloneNode(true) as SVGSVGElement
  const [from, to] = [svg.querySelectorAll('*'), copy.querySelectorAll('*')]
  const gone = new Set<Element>()
  for (let i = 0; i < from.length; i++) {
    const [a, b] = [from[i], to[i]]
    if (b.parentElement && gone.has(b.parentElement)) {
      gone.add(b)
      continue
    }
    const cs = getComputedStyle(a)
    if (cs.display === 'none') {
      gone.add(b)
      continue
    }
    let said = ''
    for (const k of KEPT) {
      const is = cs.getPropertyValue(k)
      if (is && is !== PLAIN[k]) said += `${k}:${is.includes('url(') ? within(is) : is};`
    }
    if (cs.stroke !== 'none') {
      // a line that stays as thick on the screen however far in the drawing is zoomed is given the thickness that comes to
      const m = cs.vectorEffect === 'non-scaling-stroke' ? (a as SVGGraphicsElement).getCTM?.() : null
      const k = (m && Math.sqrt(Math.abs(m.a * m.d - m.b * m.c))) || 1
      said += `stroke-width:${parseFloat(cs.strokeWidth) / k};vector-effect:none;`
      if (cs.strokeDasharray !== 'none') said += `stroke-dasharray:${cs.strokeDasharray.split(/[ ,]+/).map((x) => parseFloat(x) / k).join(' ')};`
    }
    b.setAttribute('style', said)
    b.removeAttribute('class')
  }
  for (const b of gone) b.remove()
  const times = Math.max(1, Math.min(TIMES, LONG / Math.max(w, h)))
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  copy.setAttribute('viewBox', `0 0 ${w} ${h}`)
  copy.setAttribute('width', String(Math.round(w * times)))
  copy.setAttribute('height', String(Math.round(h * times)))
  copy.removeAttribute('class')
  copy.removeAttribute('style')
  const back = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
  for (const [k, x] of Object.entries({ width: w, height: h, fill: ground(svg) })) back.setAttribute(k, String(x))
  copy.insertBefore(back, copy.firstChild)
  return new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' })
}
