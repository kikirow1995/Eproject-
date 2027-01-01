// What a certificate from outside goes by in the lists: the same boxes while it is being brought in and afterwards.

import { Fragment, type ReactNode } from 'react'
import { standing } from './answers'
import type { Details } from './bring'
import { pickId } from './forms'
import type { Grouped } from './groups'
import { OTHER } from './names'
import { picksIn, WORK } from './picking'

/** A set of boxes to fill in, as many side by side as there is room for where they are. `locked`: to read, not to change. */
export function Boxes({ children, locked }: { children: ReactNode; locked?: boolean }) {
  return (
    <div className="cert-room">
      {locked === undefined ? (
        <div className="cert-fields">{children}</div>
      ) : (
        <fieldset className="cx-lock cert-fields" disabled={locked}>
          {children}
        </fieldset>
      )}
    </div>
  )
}

/** The boxes of a part, with those that belong together in a frame of their own under the name of their group, as they are on paper. Each is drawn by what is between the tags, which is told how it stands. */
export function Sets({ list, children, locked, more }: { list: readonly Grouped[]; children: (b: Grouped['boxes'][number], how: string) => ReactNode; locked?: boolean; /** What comes after them. */ more?: ReactNode }) {
  const drawn = (boxes: Grouped['boxes']) => {
    const how = standing(boxes)
    return <Boxes locked={locked}>{boxes.map((b, i) => children(b, how[i]))}</Boxes>
  }
  return (
    <div className="cx-sets">
      {list.map(({ name, boxes }, i) =>
        name ? (
          <div key={name} className="cx-set" role="group" aria-label={name}>
            <h3>{name}</h3>
            {drawn(boxes)}
          </div>
        ) : (
          <Fragment key={`loose ${list.slice(0, i).filter((g) => !g.name).length}`}>{drawn(boxes)}</Fragment>
        ),
      )}
      {more}
    </div>
  )
}

/** `few`: the rest of it is on the certificate itself, and is put right there. */
export function DetailBoxes({ d, set, id, few }: { d: Details; set: (d: Details, key?: string) => void; id: string; few?: boolean }) {
  const on = (k: keyof Details) => ({ id: `in-${k}-${id}`, value: d[k], onChange: (e: { target: { value: string } }) => set({ ...d, [k]: e.target.value }, k) })
  const other = d.formId === OTHER || !d.formId
  if (few)
    return (
      <Boxes>
        <div className="w6 field">
          <label htmlFor={`in-number-${id}`}>Its number</label>
          <input {...on('number')} autoComplete="off" />
        </div>
        <div className="w6 field">
          <label htmlFor={`in-issued-${id}`}>Date on it</label>
          <input type="date" {...on('issued')} />
        </div>
        <div className="w6 field">
          <label htmlFor={`in-client-${id}`}>Client</label>
          <input {...on('client')} autoComplete="off" />
        </div>
        <div className="w6 field">
          <label htmlFor={`in-address-${id}`}>Address</label>
          <textarea {...on('address')} rows={2} />
        </div>
      </Boxes>
    )
  return (
    <Boxes>
      <div className={`${other ? 'w6' : 'w12'} field`}>
        <label htmlFor={`in-formId-${id}`}>What it is</label>
        <select {...on('formId')} value={d.formId || OTHER}>
          {/* one from outside keeps the look it came with, so which cut of a form it would be here is not asked */}
          {WORK.map((w) => (
            <optgroup key={w.id} label={w.name}>
              {picksIn(w.id)
                .filter((f) => pickId(f) === f.id)
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.short}
                  </option>
                ))}
            </optgroup>
          ))}
          <option value={OTHER}>Something else</option>
        </select>
      </div>
      {other && (
        <div className="w6 field">
          <label htmlFor={`in-kind-${id}`}>Name for it</label>
          <input {...on('kind')} placeholder="e.g. Gas safety record" autoComplete="off" />
        </div>
      )}
      <div className="w3 field">
        <label htmlFor={`in-number-${id}`}>Its number</label>
        <input {...on('number')} autoComplete="off" />
      </div>
      <div className="w3 field">
        <label htmlFor={`in-issued-${id}`}>Date on it</label>
        <input type="date" {...on('issued')} />
      </div>
      <div className="w3 field">
        <label htmlFor={`in-due-${id}`}>Next one due</label>
        <input type="date" {...on('due')} />
      </div>
      <div className="w3 field">
        <label htmlFor={`in-result-${id}`}>Result</label>
        <select {...on('result')}>
          <option value="">Not said</option>
          <option value="ok">Satisfactory</option>
          <option value="bad">Unsatisfactory</option>
        </select>
      </div>
      <div className="w6 field">
        <label htmlFor={`in-client-${id}`}>Client</label>
        <input {...on('client')} autoComplete="off" />
      </div>
      <div className="w6 field">
        <label htmlFor={`in-by-${id}`}>Who issued it</label>
        <input {...on('by')} autoComplete="off" />
      </div>
      <div className="w12 field">
        <label htmlFor={`in-address-${id}`}>Address it is for</label>
        <textarea rows={3} {...on('address')} />
      </div>
    </Boxes>
  )
}
