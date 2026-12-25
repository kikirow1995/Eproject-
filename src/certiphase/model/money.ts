// Money, always kept in whole pence.

/** £1,240 or £12.50: pence only when there are some. */
export const pounds = (pence: number | null | undefined): string => {
  const p = Math.round(Number(pence) || 0)
  const n = Math.abs(p) / 100
  return `${p < 0 ? '−' : ''}£${p % 100 ? n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : n.toLocaleString('en-GB', { maximumFractionDigits: 0 })}`
}
/** £12,400 as £12.4k, for a small space. */
export const poundsShort = (pence: number): string => {
  const n = pence / 100
  return Math.abs(n) < 10000 ? `£${Math.round(n).toLocaleString('en-GB')}` : `£${(n / 1000).toFixed(n < 100000 ? 1 : 0).replace(/\.0$/, '')}k`
}
/** What somebody has typed, as pence. Undefined: it is not an amount. */
export function penceOf(typed: string): number | null | undefined {
  const s = typed.replace(/[£,\s]/g, '')
  if (!s) return null
  return /^-?\d+(\.\d{0,2})?$|^-?\.\d{1,2}$/.test(s) ? Math.round(Number(s) * 100) : undefined
}
export const typed = (pence: number | null | undefined): string => (pence === null || pence === undefined ? '' : pence % 100 ? (pence / 100).toFixed(2) : String(pence / 100))
