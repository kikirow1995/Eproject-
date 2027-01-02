// The documents that were made in Certiphase, as Find has what it finds: by the number of the job, by their own, or by who and where they are for. The
// ones that were made here are found on the builds that they are on (model/search.ts).

import { FileText } from 'lucide-react'
import { type Listed, nameOf } from '../certiphase/model/doc'
import { fmtDate } from '../model/progress'
import { money } from '../model/quote'
import { entered, type Found } from '../model/search'
import { run } from './jobs'

export const docsFound = (docs: readonly Listed[]): Found[] =>
  docs.flatMap((d) =>
    d.from !== 'certiphase'
      ? []
      : entered({
          type: d.kind === 'quote' || d.kind === 'invoice' ? d.kind : d.kind === 'certificate' ? 'cert' : 'page',
          group: d.kind === 'certificate' ? 'certs' : 'papers',
          id: d.key,
          icon: FileText,
          title: d.title,
          sub: [nameOf(d), d.pence !== undefined && money(d.pence / 100), d.is?.name.toLowerCase()].filter(Boolean).join(' · '),
          where: [d.job_no && `Job ${d.job_no}`, d.who, d.on && fmtDate(d.on), 'Made in Certiphase'].filter(Boolean).join(' · '),
          code: d.number || undefined,
          words: `${d.says} ${d.job_no} document certiphase`,
          run: () => run(import('./Documents').then((m) => m.openListed(d))),
        }),
  )
