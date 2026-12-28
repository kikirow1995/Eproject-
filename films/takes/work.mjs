// Commercial customers: signed in as the made-up business, in its offices.
import { start, show, take } from './film.mjs'
export const DEV = { laptop: { w: 1200, h: 750, scale: 2, touch: false }, tablet: { w: 1194, h: 834, scale: 1.9, touch: true }, phone: { w: 390, h: 797, scale: 3, bars: true } }
export const quick = process.argv.includes('look')
const HUSH = '.toast,.toasts,[class*=toast]{visibility:hidden!important}'
/** Their first page, stood still. */
export async function biz(dev, o = {}) { const p = await start({ ...DEV[dev], ...(quick ? { scale: dev === 'phone' ? 2 : 1 } : {}), who: 'pat', film: 'office', ...o }); await show(p, 'customer', 0); await p.some(20); return p }
/** One of their buildings, open: the page of it that is asked for. */
export async function office(dev, ui = {}, o = {}) {
  const p = await biz(dev, o); await p.S((S, i) => S.getState().openProject(i), 'film-office').catch(() => {}); await p.wait(async () => { const { useStore: S } = await import('/src/model/store.ts'); await S.getState().openProject(S.getState().index.find((m) => m.name === 'Harbour House').id) })
  await p.css('film', HUSH); await p.ui({ screen: 'project', panel: 'none', explorer: false, tool: 'select', selection: null, round: false, ...ui }); await p.run(900, 50)
  if (ui.tab === 'model') { await p.come(() => !!window.__viewer); await p.run(900, 50); await p.sharp3d() }
  return p
}
export const named = (n) => (quick ? 'x-' + n : n)
export { take }
