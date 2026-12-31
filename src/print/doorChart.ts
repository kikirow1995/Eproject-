// The chart for the door of a board, made and shown from wherever it is asked for. What draws it is only fetched then.

import { safeName } from '../model/actions'
import { settingsOn } from '../model/company'
import { useStore } from '../model/store'
import type { Project, Settings } from '../model/types'
import { twice } from '../ui/lazy'
import { showPdfSoon } from '../ui/pdf'
import { defaultChartOpts, type ChartOpts } from './sheets'

/** Whose name goes on what is printed: the company the job is for or, on a copy that was handed over, whoever drew it. */
export const printAs = (p: Project, own: Settings): Settings => (p.shared ? { ...own, company: { ...own.company, address: '', postcode: '', ...p.shared.by } } : settingsOn(p, own))

export async function showDoorChart(o: Partial<ChartOpts> = {}) {
  const { project: p, settings, toast } = useStore.getState()
  if (!p) return
  const show = showPdfSoon()
  try {
    const { buildChartPdf } = await twice(() => import('./chartPdf'))
    const doc = await buildChartPdf(p, printAs(p, settings), { ...defaultChartOpts(), ...o })
    show({ blob: doc.output('blob'), name: `${safeName(p.name)}-circuit-chart.pdf`, title: `Circuit chart — ${p.name}` })
  } catch {
    toast('The PDF could not be made. Please try again.')
  }
}
