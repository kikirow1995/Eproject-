// Lists saved as a spreadsheet, for the accountant or for whoever does the wages.

import { today } from '../model/when'
import { handOver } from './files'

const cell = (x: string | number | null | undefined): string => {
  let s = x === null || x === undefined ? '' : String(x)
  // a spreadsheet would take one of these at the beginning as a sum to work out, unless it is only a number, or one to ring
  if (typeof x === 'string' && /^[=+\-@\t]/.test(s) && !/^-?[\d.,]+$/.test(s) && !/^\+?[\d ]+$/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const csvOf = (head: string[], rows: (string | number | null | undefined)[][]): string => [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
export const csv = (name: string, head: string[], rows: (string | number | null | undefined)[][]): void =>
  // the mark at the front is so that Excel reads £ and names with accents as they are
  void handOver(new Blob([`\ufeff${csvOf(head, rows)}`], { type: 'text/csv' }), /\d{4}-\d\d-\d\d/.test(name) ? `${name}.csv` : `${name} ${today()}.csv`)
