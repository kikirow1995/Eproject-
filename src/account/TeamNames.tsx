// In Settings, beside the engineers whose names and signatures go on certificates: whoever else is with the company and is not
// in that list yet, to be put in it with one press.

import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from '../model/store'
import { signs } from './Account'
import { db } from './api'
import { useAccount } from './state'

export default function TeamNames() {
  const firm = useAccount((s) => s.me?.firm?.id)
  const engineers = useStore((s) => s.settings.engineers)
  const [names, setNames] = useState<string[]>([])
  useEffect(() => {
    if (!firm) return
    let live = true
    void db
      .from('profiles')
      .select('name')
      .eq('firm_id', firm)
      .eq('status', 'active')
      .then(({ data }) => live && setNames(((data as { name: string }[] | null) ?? []).map((x) => x.name.trim()).filter(Boolean)))
    return () => {
      live = false
    }
  }, [firm])
  const missing = names.filter((n) => !engineers.some((e) => e.name.trim().toLowerCase() === n.toLowerCase()))
  if (!missing.length) return null
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      <span className="small muted">Also with your company:</span>
      {missing.map((n) => (
        <button key={n} className="btn sm" onClick={() => signs(n)}>
          <Plus size={14} /> {n}
        </button>
      ))}
    </div>
  )
}
