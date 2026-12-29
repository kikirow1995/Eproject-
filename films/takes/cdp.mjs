// A browser that only moves on when it is told to: one frame at a time, each exactly as far on as the last. So a take of
// the app is as smooth as can be, however long each frame takes to draw.
import { spawn } from 'node:child_process'
import { mkdtempSync, existsSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const root = '/opt/pw-browsers'
const shell = readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell')).map((d) => join(root, d)).flatMap((d) => ['chrome-linux/headless_shell', 'chrome-headless-shell-linux64/chrome-headless-shell'].map((x) => join(d, x))).find(existsSync)
export async function launch({ width, height, scale = 2, touch = false, args = [] }) {
  const dir = mkdtempSync(join(tmpdir(), 'film-'))
  const c = spawn(shell, ['--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-sandbox', '--lang=en-GB', '--accept-lang=en-GB,en', '--enable-begin-frame-control', '--run-all-compositor-stages-before-draw', '--disable-new-content-rendering-timeout', '--disable-threaded-animation', '--disable-threaded-scrolling', '--disable-checker-imaging', '--disable-image-animation-resync', '--deterministic-mode', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text', `--force-device-scale-factor=${scale}`, ...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, LANG: 'en_GB.UTF-8', LANGUAGE: 'en_GB', LC_ALL: 'en_GB.UTF-8' } })
  const url = await new Promise((yes, no) => { let s = ''; c.stderr.on('data', (d) => { s += d; const m = s.match(/ws:\/\/[^\s]+/); if (m) yes(m[0]) }); c.on('exit', () => no(new Error('browser ended: ' + s.slice(-500)))) })
  const ws = new WebSocket(url); await new Promise((y) => (ws.onopen = y))
  let id = 0; const wait = new Map(), on = new Map()
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.no(new Error(`${w.what}: ${m.error.message}`)) : w.yes(m.result) } else for (const f of on.get(m.method) ?? []) f(m.params, m.sessionId) }
  const raw = (method, params = {}, sessionId) => new Promise((yes, no) => { wait.set(++id, { yes, no, what: method }); ws.send(JSON.stringify({ id, method, params, sessionId })) })
  const { targetId } = await raw('Target.createTarget', { url: 'about:blank', width, height, enableBeginFrameControl: true })
  const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true })
  const send = (m, p) => raw(m, p, sessionId)
  const listen = (m, f) => { const l = on.get(m) ?? []; l.push(f); on.set(m, l) }
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable')
  const errors = []; listen('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails.exception?.description?.slice(0, 200) ?? p.exceptionDetails.text))
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: touch, screenWidth: width, screenHeight: height })
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  let ticks = 1000, dt = 1000 / 30, n = 0
  const p = {
    send, listen, errors, width, height, scale,
    // run the page for so long, drawing at each step; the picture of the last of them if it is wanted
    async step(ms = dt, shot) {
      const over = new Promise((y) => { const f = () => y(); on.set('Emulation.virtualTimeBudgetExpired', [f]) })
      await send('Emulation.setVirtualTimePolicy', { policy: p.loading ? 'pauseIfNetworkFetchesPending' : 'advance', budget: ms, maxVirtualTimeTaskStarvationCount: 1000 }); await over
      ticks += ms; n++
      const r = await send('HeadlessExperimental.beginFrame', { frameTimeTicks: ticks, interval: ms, noDisplayUpdates: false, ...(shot ? { screenshot: shot } : {}) })
      return r.screenshotData ? Buffer.from(r.screenshotData, 'base64') : null
    },
    async run(ms, each = 50) { for (let t = 0; t < ms; t += each) await p.step(each) },
    async goto(u) { p.loading = true; await send('Page.navigate', { url: u }); await p.run(1500, 100) },
    async eval(fn, ...args) { const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: false, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value },
    // something that takes its time: the page is kept going until it is done
    async wait(fn, ...args) { const k = `__w${n}_${Math.random().toString(36).slice(2, 7)}`; await send('Runtime.evaluate', { expression: `window.${k}={};Promise.resolve((${fn})(...${JSON.stringify(args)})).then((v)=>{window.${k}={done:1,v}},(e)=>{window.${k}={done:1,err:String(e&&e.stack||e)}})` , userGesture: true }); for (let i = 0; i < 600; i++) { await p.step(50); const r = await p.eval((k) => window[k], k); if (r?.done) { if (r.err) throw new Error(r.err); return r.v } await new Promise((y) => setTimeout(y, 4)) } throw new Error('never done: ' + String(fn).slice(0, 120)) },
    async until(fn, ...args) { for (let i = 0; i < 400; i++) { if (await p.eval(fn, ...args)) return true; await p.step(50); await new Promise((y) => setTimeout(y, 5)) } throw new Error('never came: ' + String(fn).slice(0, 160)) },
    // not waited for: the page answers it with the next frame
    async mouse(type, x, y, extra = {}) { p.due = send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, ...extra }).catch(() => {}) },
    /** It may be gone before it has said that it is going. */
    async close() { await Promise.race([raw('Browser.close').catch(() => {}), new Promise((f) => c.once('exit', f))]); c.kill() },
  }
  return p
}
