// Takes of the app for the films: signed in or not, a finger or an arrow moved about as somebody would, every frame kept.
import { launch } from './cdp.mjs'
import { mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs'
const S = process.env.FILMS
export const CLIPS = `${S}/clips`
const W = JSON.parse(readFileSync(`${S}/people.json`, 'utf8'))
const TOOLS = `(() => {
    // the smallest thing on the page that says this, or that this selector finds; what lies on top comes first
    window.__find = (what, n = 0) => {
      let list
      if (what.startsWith('=')) {
        const t = what.slice(1); const has = (e) => (e.innerText ?? '').trim() === t || e.getAttribute('aria-label') === t
        list = [...document.querySelectorAll('button,a,label,[role=button],[role=tab],[role=radio],h1,h2,h3,h4,span,div,p,strong,b')].filter(has)
        const act = list.filter((e) => e.matches('button,a,label,[role=button],[role=tab],[role=radio]')); if (act.length) list = act
      } else if (what.startsWith('~')) {
        const t = what.slice(1); list = [...document.querySelectorAll('button,a,label,[role=button],[role=tab],[role=radio]')].filter((e) => (e.innerText ?? '').includes(t) || (e.getAttribute('aria-label') ?? '').includes(t))
      } else list = [...document.querySelectorAll(what)]
      list = list.filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' })
      return n < 0 ? list.at(n) : list[n]
    }
    window.__where = (what, n) => { const e = window.__find(what, n); if (!e) return null; let r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) { e.scrollIntoView({ block: 'center' }); r = e.getBoundingClientRect() } return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height, r.left, r.top] }
  })()`
export const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (6 * u - 15) + 10))
export const quick = (u) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3)
export const mix = (a, b, k) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * k) : a + (b - a) * k)
/** A smooth way through keys [[t, [..values]], …]. */
export function way(keys, t) {
  if (t <= keys[0][0]) return keys[0][1]
  const n = keys.length; if (t >= keys[n - 1][0]) return keys[n - 1][1]
  let i = 0; while (keys[i + 1][0] <= t) i++
  const [t1, p1] = keys[i], [t2, p2] = keys[i + 1], span = t2 - t1, u = (t - t1) / span
  const p0 = i ? keys[i - 1] : null, p3 = i + 2 < n ? keys[i + 2] : null
  return p1.map((_, k) => {
    const m1 = p0 ? ((p2[k] - p0[1][k]) / (t2 - p0[0])) * span : 0, m2 = p3 ? ((p3[1][k] - p1[k]) / (p3[0] - t1)) * span : 0
    return (2 * u ** 3 - 3 * u ** 2 + 1) * p1[k] + (u ** 3 - 2 * u ** 2 + u) * m1 + (-2 * u ** 3 + 3 * u ** 2) * p2[k] + (u ** 3 - u ** 2) * m2
  })
}
export async function start({ w, h, scale = 3, touch = w < 1000, who, film = 'house', bars = false }) {
  const t0 = Date.now(), p = await launch({ width: w, height: h, scale, touch })
  const url = `http://127.0.0.1:${who ? 5197 : 5194}/`
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: TOOLS })
  // room for the clock at the top of a phone and the line at the bottom, as when the app is installed on one
  if (bars) await p.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 22, left: 0, right: 0, topMax: 47, bottomMax: 22 } })
  await p.goto(url); await p.eval((f) => localStorage.setItem('film', f), film); await p.goto(url)
  p.S = (fn, a) => p.wait(async (body, a) => { const { useStore } = await import('/src/model/store.ts'); return new Function('S', 'a', `return (${body})(S, a)`)(useStore, a ?? null) }, String(fn), a ?? null)
  p.ui = (patch) => p.S((S, a) => void S.getState().setUi(a), patch)
  const say = (m) => process.env.SAY && console.log(m, ((Date.now() - t0) / 1000).toFixed(1)); say('open')
  await p.until(() => !!document.querySelector('.nav, .front')); say('front')
  if (who) {
    await p.eval((e) => { const put = (el, v) => { const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'); d.set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }; const [a, b] = document.querySelectorAll('.front input'); put(a, e); put(b, 'a long password 1') }, W[who] ?? who)
    await p.run(200); await p.eval(() => document.querySelector('[data-tour=sign-in]').click())
    await p.until(() => !!document.querySelector('.nav')); await p.run(1500, 100); say('in')
  }
  await p.S((S) => S.setState((s) => ({ settings: { ...s.settings, welcomed: true } }))); await p.run(400, 100)
  for (let i = 0; i < 3; i++) { const on = await p.eval(() => { const b = document.querySelector('.scrim .modal [aria-label="Close"], .tour-own [aria-label="Close"]'); b?.click(); return !!b }); await p.run(300, 100); if (!on) break }
  p.loading = false
  // the page's own movements (a sheet sliding up, a button lighting) are moved on by hand, a frame at a time: left to themselves they stand still while the 3D view is up
  const step = p.step.bind(p)
  p.step = async (ms, shot) => { await p.eval((m) => { for (const a of document.getAnimations()) { if (a.__t === undefined) { a.__t = 0; a.pause() } const end = a.effect.getComputedTiming().endTime; a.__t += m; if (a.__t >= end) a.finish(); else a.currentTime = a.__t } }, ms).catch(() => {}); return step(ms, shot) }
  /** A picture given to a "choose a file" button. */
  p.file = async (sel, path) => { const { root } = await p.send('DOM.getDocument', {}), { nodeId } = await p.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel }); await p.send('DOM.setFileInputFiles', { files: [path], nodeId }) }
  /** Something picked from a list. */
  p.pick = (sel, words) => p.eval((sel, words) => { const s = document.querySelector(sel), o = [...s.options].find((o) => o.textContent.includes(words)); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value); s.dispatchEvent(new Event('change', { bubbles: true })) }, sel, words)
  /** Time for something being fetched, with the page kept going. */
  p.some = async (n = 30) => { for (let i = 0; i < n; i++) { await p.step(33); await new Promise((y) => setTimeout(y, 25)) } }
  p.css = (id, css) => p.eval((id, css) => { let e = document.getElementById(id); if (!e) { e = document.createElement('style'); e.id = id; document.head.append(e) } e.textContent = css }, id, css)
  p.layers = (l, ui = {}) => p.S((S, o) => { const s = S.getState(); s.setUi({ ...o.ui, layers: { ...s.ui.layers, ...o.l } }) }, { l, ui })
  /** Time for what is being fetched to come, the page kept going meanwhile. */
  p.come = async (fn, ...a) => { for (let i = 0; i < 600; i++) { if (await p.eval(fn, ...a)) return; await p.step(33); await new Promise((y) => setTimeout(y, 20)) } throw new Error('never came: ' + String(fn)) }
  p.where = async (what, n = 0) => { for (let i = 0; i < 40; i++) { const r = await p.eval((a, n) => window.__where(a, n), what, n); if (r) return r; await p.step(50) } throw new Error('nothing says ' + what) }
  p.click = async (what, n = 0) => { const [x, y] = await p.where(what, n); await p.mouse('mouseMoved', x, y); await p.mouse('mousePressed', x, y); await p.mouse('mouseReleased', x, y); await p.run(250, 50) }
  p.look = async (name, q = 85) => { const b = await p.step(33, { format: 'jpeg', quality: q }); mkdirSync(`${S}/looks`, { recursive: true }); writeFileSync(`${S}/looks/${name}.jpg`, b) }
  p.sharp3d = () => p.eval((n) => { const v = window.__viewer; if (v) { v.full = () => n; v.resize(); v.orbit.enableDamping = false; v.dirty = true } }, scale)
  /** The camera of the 3D view, exactly: from and to in the app's own metres (x, up, down the plan). */
  p.cam = (from, to, lens) => p.eval((f, t, lens) => { const v = window.__viewer; v.tween = null; v.orbit.enableDamping = false; if (lens) { v.camera.fov = lens; v.camera.updateProjectionMatrix() } v.camera.position.set(...f); v.orbit.target.set(...t); v.orbit.update(); v.dirty = true }, from, to, lens ?? 0)
  /** Where somebody walking stands and looks: x, z on the plan, y of the floor, then which way and how far up, in radians. */
  p.eye = (x, z, y, yaw, pitch, lens) => p.eval((x, z, y, yaw, pitch, lens) => { const v = window.__viewer; v.tween = null; if (lens) { v.camera.fov = lens; v.camera.updateProjectionMatrix() } v.floorY = y; v.pos.set(x, y + 1.6, z); v.yaw = yaw; v.pitch = pitch; v.dirty = true }, x, z, y, yaw, pitch, lens ?? 0)
  /** The view inside a phone held up in the film: what the film's own camera would see through that very part of the frame. f is one frame of a path. */
  p.pane = (f, F = 1280, W = 1920, H = 1080, floor = 0) => p.eval((f, F, W, H, floor) => {
    const v = window.__viewer, c = v.camera, r = document.querySelector('.workspace canvas').getBoundingClientRect(), s = f.wide / innerWidth, bar = innerHeight === 797 ? 47 : 0; v.tween = null
    v.floorY = floor; v.pos.set(f.x, floor + 1.6, f.z); v.yaw = f.yaw; v.pitch = f.pitch; if (v.joy) { v.joy.x = 0; v.joy.y = 0 }
    c.fov = (2 * Math.atan(H / 2 / F) * 180) / Math.PI; c.aspect = W / H
    c.setViewOffset(W / s, H / s, f.cx / s + (r.left - innerWidth / 2), f.cy / s + (r.top + bar - (innerHeight + bar) / 2), r.width, r.height); v.dirty = true
  }, f, F, W, H, floor)
  /** The 3D from the film's own camera: the phone's screen lies over the frame with its middle at cx, cy and is so many of the film's dots wide. */
  p.orb = (f, wide = 1920, cx = 960, cy = 540, W = 1920, H = 1080) => p.eval((f, wide, cx, cy, W, H) => {
    const v = window.__viewer, c = v.camera, r = document.querySelector('.workspace canvas').getBoundingClientRect(), s = wide / innerWidth, bar = innerHeight === 797 ? 47 : 0; v.tween = null; v.orbit.enableDamping = false
    c.position.set(...f.at); v.orbit.target.set(...f.to); v.orbit.update(); c.fov = (2 * Math.atan(H / 2 / f.F) * 180) / Math.PI; c.aspect = W / H
    c.setViewOffset(W / s, H / s, cx / s + (r.left - innerWidth / 2), cy / s + (r.top + bar - (innerHeight + bar) / 2), r.width, r.height); v.dirty = true
  }, f, wide, cx, cy, W, H)
  return p
}
const BARE = '.tourbar,.tour-hand,.tour-ring,[class^="tour"]:not(html):not(body){visibility:hidden!important} html.touring{--tour-h:0px!important}'
/** The made-up world of one of the app's own demos, stood still at one of its steps, to be used by hand. */
export async function show(p, id, i) {
  await p.wait(async (id, i) => { const st = await import('/src/tour/state.tsx'), t = await import('/src/tour/tour.ts'); window.__st = st; window.__tour = t; if (!st.useTour.getState().on) await st.openTour(id); await t.startAt(id, i); t.pauseTour() }, id, i)
  await p.until(() => { const s = window.__st.useTour.getState(); return !s.busy && !s.setting })
  await p.eval((css) => { if (!document.getElementById('bare')) { const e = document.createElement('style'); e.id = 'bare'; e.textContent = css; document.head.append(e) } }, BARE)
  await p.run(900, 50)
}
/** The made-up world stood still at the step with this name. */
export async function showAt(p, id, title) {
  // signed in, their own jobs have to have finished saving before a demo will open
  for (let i = 0; i < 60; i++) {
    if (await p.wait(async (id) => { const st = await import('/src/tour/state.tsx'), t = await import('/src/tour/tour.ts'); window.__st = st; window.__tour = t; if (!st.useTour.getState().on) await st.openTour(id); return st.useTour.getState().on }, id)) break
    await new Promise((y) => setTimeout(y, 700)); await p.run(200, 50)
  }
  await p.until(() => { const s = window.__st.useTour.getState(); return !!window.__tour.current() && !s.busy && !s.setting })
  const i = await p.eval((title) => { window.__tour.pauseTour(); const s = window.__tour.current(); return (s.steps ?? s.sections.flatMap((x) => x.steps)).findIndex((x) => x.title === title) }, title)
  if (i < 0) throw new Error('no step called ' + title)
  await show(p, id, i); return i
}
/** Where a path is at a frame of it, part-frames too: straight from one to the next. */
export const part = (J, i) => { const k = Math.max(0, Math.min(i, J.length - 1)), n = Math.floor(k), b = J[Math.min(n + 1, J.length - 1)]; return Object.fromEntries(Object.entries(J[n]).map(([q, v]) => [q, typeof v === 'number' || Array.isArray(v) ? mix(v, b[q], k - n) : v])) }
/** A take. It is counted in thirtieths of a second, and everything in it falls on a whole one; but it is filmed at just the moments
 *  that the film shows, which are written down in want/<name>.json (make/through.py works them out). Without that, at every one. */
export function take(p, name) {
  const dir = `${CLIPS}/${name}`; if (existsSync(dir)) rmSync(dir, { recursive: true }); mkdirSync(dir, { recursive: true })
  const log = { w: p.width, h: p.height, scale: p.scale, fps: 30, points: [], taps: [], marks: {}, at: [], file: [] }
  const every = +(process.env.EVERY ?? 1), list = `${S}/want/${name}.json`, want = !process.env.EVERY && existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : null // for a quick look, only one in so many
  let n = 0, x = p.width * 0.7, y = p.height * 0.8, down = 0, on = 0, next = 0, last = null
  const whole = (s) => Math.round(s * 30)
  const r = {
    get n() { return n }, log, each: null, also: null, finger: false, // a finger lights nothing up on its way, as a mouse does
    /** On by so many frames. move(u, q): puts things where they are part of the way there, at frame q. each(q) is called as well, also() after every picture. */
    async on(d, move) {
      const from = n, end = n + d - 1, stops = []; let was = n - 1
      if (want) while (next < want.length && want[next] <= end + 1e-6) stops.push([want[next++], true])
      for (let q = Math.ceil(from - 1e-6); q <= end + 1e-6; q++) if (!stops.some(([s]) => Math.abs(s - q) < 1e-3)) stops.push([q, !want && q % every === 0])
      if (!stops.some(([s]) => Math.abs(s - end) < 1e-3)) stops.push([end, false])
      for (const [q, keep] of stops.sort((a, b) => a[0] - b[0])) {
        if (move) await move(Math.min(1, (q - from + 1) / d), q)
        if (r.each) await r.each(q)
        const b = await p.step((Math.max(0.01, q - was) * 1000) / 30, keep ? { format: 'jpeg', quality: 94 } : undefined); was = q
        if (!keep) continue
        if (!last?.equals(b)) { writeFileSync(`${dir}/${String(log.at.length).padStart(5, '0')}.jpg`, b); last = b; log.file.push(log.at.length) } else log.file.push(log.file.at(-1))
        log.at.push(+q.toFixed(3)); log.points.push([+x.toFixed(1), +y.toFixed(1), down, on]); if (r.also) await r.also()
      }
      n = from + d
    },
    frame: () => r.on(1),
    hold: async (sec) => { if (whole(sec)) await r.on(whole(sec)) },
    run: async (sec, fn) => { const N = whole(sec); await r.on(N, (u) => fn(u, (u * N) / 30)) },
    mark(k) { log.marks[k] = n },
    set(px, py) { x = px; y = py },
    show(v = 1) { on = v },
    async to(px, py, sec = 0.45) { on = 1; const a = [x, y], bow = Math.min(24, Math.hypot(px - x, py - y) * 0.06); await r.on(Math.max(1, whole(sec)), async (u) => { const k = ease(u), b = Math.sin(Math.PI * k) * bow; x = mix(a[0], px, k) + b * 0.6; y = mix(a[1], py, k) - b; if (down || !r.finger) await p.mouse('mouseMoved', x, y, down ? { button: 'left', buttons: 1 } : {}) }) },
    async tap(what, o = {}) {
      const at = Array.isArray(what) ? what : await p.where(what, o.n ?? 0)
      const [px, py] = [at[0] + (o.dx ?? 0), at[1] + (o.dy ?? 0)]
      if (o.sec !== 0) await r.to(px, py, o.sec ?? 0.45); else { x = px; y = py }
      down = 1; log.taps.push([n, +px.toFixed(1), +py.toFixed(1)]); if (r.finger) await p.mouse('mouseMoved', px, py); await p.mouse('mousePressed', px, py); await r.on(o.press ?? 3)
      down = 0; await p.mouse('mouseReleased', px, py); await r.hold(o.after ?? 0.3)
    },
    async drag(a, b, sec) { await r.to(a[0], a[1], 0.4); down = 1; log.taps.push([n, a[0], a[1]]); await p.mouse('mousePressed', a[0], a[1]); await r.on(1); await r.to(b[0], b[1], sec); down = 0; await p.mouse('mouseReleased', b[0], b[1]); await r.hold(0.2) },
    /** Letter by letter, each at its own moment. */
    async type(text, cps = 18) { const from = n, all = [...text], N = Math.floor((all.length * 30) / cps + 1e-6); for (let i = 0; i < all.length; i++) { await p.send('Input.insertText', { text: all[i] }); const d = from + (i === all.length - 1 ? N : Math.min(N, ((i + 1) * 30) / cps)) - n; if (d > 1e-6) await r.on(d) } n = from + N },
    /** By so much, or as far as it goes: it comes to rest at the end, and does not run into it. */
    async scroll(sel, by, sec) { const [top, most] = await p.eval((s) => { const e = s ? window.__find(s) : document.scrollingElement; return [e.scrollTop, e.scrollHeight - e.clientHeight] }, sel); by = Math.min(most, Math.max(0, top + by)) - top; await r.run(sec, (u) => p.eval((s, y) => { (s ? window.__find(s) : document.scrollingElement).scrollTop = y }, sel, top + by * ease(u))) },
    /** Slid along sideways, by a finger. */
    async slide(sel, by, sec, px, py) { const e = await p.where(sel), left = await p.eval((s) => window.__find(s).scrollLeft, sel); px ??= e[0]; py ??= e[1]; await r.to(px, py, 0.25); down = 1; log.taps.push([n, px, py]); await r.run(sec, async (u) => { x = px - by * ease(u) * 0.55; await p.eval((s, x) => { window.__find(s).scrollLeft = x }, sel, left + by * ease(u)) }); down = 0 },
    hide() { on = 0 },
    end() { log.n = log.at.length; writeFileSync(`${dir}/clip.json`, JSON.stringify(log)); if (want && next < want.length) console.log('NOT FILMED:', want.length - next, 'after', n); console.log(name, n, 'frames', (n / 30).toFixed(2) + 's', log.n, 'pictures', JSON.stringify(log.marks), p.errors.length ? p.errors.slice(0, 2) : ''); return n },
  }
  return r
}
