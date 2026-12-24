// What a certificate from outside goes by in the lists: the same boxes while it is being brought in and afterwards.

import type { Details } from './bring'
import { FORM_CATEGORIES, FORMS } from './forms'
import { OTHER } from './names'

export function DetailBoxes({ d, set, id }: { d: Details; set: (d: Details, key?: string) => void; id: string }) {
  const on = (k: keyof Details) => ({ id: `in-${k}-${id}`, value: d[k], onChange: (e: { target: { value: string } }) => set({ ...d, [k]: e.target.value }, k) })
  const other = d.formId === OTHER || !d.formId
  return (
    <div className="cert-fields">
      <div className={`${other ? 'w6' : 'w12'} field`}>
        <label htmlFor={`in-formId-${id}`}>What it is</label>
        <select {...on('formId')} value={d.formId || OTHER}>
          {FORM_CATEGORIES.map((cat) => (
            <optgroup key={cat} label={cat}>
              {FORMS.filter((f) => f.category === cat).map((f) => (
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
    </div>
  )
}
