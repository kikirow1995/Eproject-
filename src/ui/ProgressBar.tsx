// How far on something is, as a bar. In a file of its own: every job in a list has one, and the page it is worked on is only fetched when it is opened.

export const tone = (n: number) => (n >= 99.5 ? 'done' : n > 0 ? 'on' : 'none')

/** The bar itself: what is done, and — lighter — what an entry being made would add. */
export function ProgressBar({ value, was, big, label }: { value: number; was?: number; big?: boolean; label?: string }) {
  const v = Math.max(0, Math.min(100, value))
  const w = was === undefined ? v : Math.max(0, Math.min(100, was))
  return (
    <div className={`pbar ${big ? 'big' : ''} ${tone(v)}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} aria-label={label ?? 'Progress'}>
      {v > w && <i className="gain" style={{ width: `${v}%` }} />}
      <i style={{ width: `${Math.min(v, w)}%` }} />
    </div>
  )
}
