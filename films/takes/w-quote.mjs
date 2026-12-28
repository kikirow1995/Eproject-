// "Planning a change? See it in place, see the price, and say yes": two more chargers in the car park, as they will stand; and yes, with one press.
import { biz, named, quick, take } from './work.mjs'
const p = await biz('laptop'), see = async (n) => { if (quick) await p.look(`wq-${n}`) }
await p.css('film', '.toast,.toasts,[class*=toast]{visibility:hidden!important}')
await p.click('=See it in 3D'); await p.come(() => !!window.__viewer); await p.run(3000, 50); await p.sharp3d(); await p.click('=Home'); await p.some(20)
const r = take(p, named('work-quote')); r.log.mouse = true; r.set(620, 380); r.show(1); await r.hold(0.5); await see(0)
r.mark('press'); await r.tap('=See it in 3D', { sec: 0.5, press: 3, after: 0 }); await p.come(() => !!window.__viewer && !!document.querySelector('.workspace canvas')); await p.sharp3d(); r.hide(); r.mark('3d')
const ez = (u) => u * u * (3 - 2 * u), A = [[24.9, 3.4, -9.6], [22.6, 1.1, -5.0]], B = [[31.6, 3.2, -14.3], [15.2, 3.4, -1.6]], mid = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
await p.run(1400, 50); await p.ui({ selection: null }); await p.cam(...A, 52); await p.run(100, 50); await r.run(3.6, async (u) => { const k = ez(u); await p.cam(mid(A[0], B[0], k), mid(A[1], B[1], k), 52 + 8 * k) }); await see(1)
r.mark('wide'); await r.run(1.0, async (u) => { await p.cam(mid(B[0], [32.2, 3.3, -14.9], u), B[1], 60) }); await see(2); r.end()
await p.click('=Home'); await p.some(20); await p.css('film', '')
const y = take(p, named('work-yes')); y.log.mouse = true; y.set(760, 420); y.show(1); await y.hold(0.5); await y.tap('=Accept it', { sec: 0.55, press: 4, after: 0.2 }); await y.to(860, 470, 0.5); y.hide(); await y.hold(2.2); await see(3); y.end()
console.log(p.errors.slice(0, 5)); await p.close()
