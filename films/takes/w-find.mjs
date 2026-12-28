// "Type what you're looking for... and you're standing in front of it": Find on a phone, then the very view of the board that the film's own camera has.
import { readFileSync } from 'node:fs'
import { named, office, quick, take } from './work.mjs'
const J = JSON.parse(readFileSync(`${process.env.FILMS}/paths/riser.json`)).frames, FLOOR = 6.8
const p = await office('phone', { tab: 'model', mode: 'walk' }); const pane = (i) => p.pane(J[Math.max(0, Math.min(i, J.length - 1))], 1280, 1920, 1080, FLOOR)
await p.css('film2', '.walk-hint,.share-bar,.read-only-bar,.offer-bar,[data-tour="offer-bar"]{display:none!important}')
// everything once first, so that nothing is waited for in the take
await p.click('=Find'); await p.run(500, 50); await p.send('Input.insertText', { text: 'DB-2' }); await p.run(400, 50); await p.click('.find-row'); await p.run(1500, 50); await pane(0); await p.run(300, 50)
await p.S((S) => { const { ui } = S.getState(), p = S.getState().project; S.getState().setUi({ selection: null, buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id }) }); await p.run(400, 50)
await p.click('=Find'); await p.run(600, 50)
const r = take(p, named('work-find')); r.set(330, 640); r.show(0); await r.hold(0.35); r.mark('type'); await r.type('DB-2', 5.2); r.mark('typed'); await r.hold(0.25); if (quick) await p.look('wf-0')
r.show(1); await r.tap('.find-row', { sec: 0.4, press: 3, after: 0 }); r.hide(); await p.run(2300, 50); r.mark('there'); let k = 0; await pane(0); await p.run(100, 50); r.each = async () => { await pane(k++) }; if (quick) { await pane(0); await p.run(200, 50); await p.look('wf-1') }
await r.hold(4.2); if (quick) await p.look('wf-2'); console.log(JSON.stringify(r.log.marks), p.errors.slice(0, 3)); r.end(); await p.close()
