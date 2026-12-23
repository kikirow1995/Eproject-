// Whose work it is: the company's logo and name, at the head of its pages. On a copy
// handed to a client it is the company that made the copy, not whoever is looking.

import { ImagePlus } from 'lucide-react'
import { useStore } from '../model/store'
import './company.css'

const none = { name: '', address: '', postcode: '', phone: '', email: '', website: '', logo: '' }

export function useCompany() {
  const shown = useStore((s) => (s.ui.screen === 'project' ? s.project : null))
  const own = useStore((s) => s.settings.company)
  if (shown?.shared) return shown.shared.by
  return shown?.from?.company ? { ...none, ...shown.from.company } : own
}

/** The logo on white, which is what nearly all of them are drawn for. */
export function Logo({ src, name, className = '' }: { src: string; name: string; className?: string }) {
  return (
    <span className={`co-logo ${className}`}>
      <img src={src} alt={name ? `${name} logo` : 'Company logo'} />
    </span>
  )
}

/**
 * The strip across the top of a page. `phone`: only where there is no side bar, which shows the
 * same all the time. `ask`: while there is nothing to show, offer to fill it in.
 */
export function CompanyStrip({ phone, ask }: { phone?: boolean; ask?: boolean }) {
  const c = useCompany()
  // a client's copy says whose it is in the bar over every page
  const theirs = useStore((s) => s.ui.screen === 'project' && !!s.project?.shared)
  const name = c.name.trim()
  if (theirs) return null
  if (!name && !c.logo)
    return ask ? (
      <button className="btn ghost sm co-ask" onClick={() => useStore.getState().setUi({ screen: 'settings' })}>
        <ImagePlus size={16} /> Add your company name and logo
      </button>
    ) : null
  const more = [c.phone, c.email, c.website].map((x) => x.trim()).filter(Boolean)
  return (
    <div className={`co-strip ${phone ? 'phone-only' : ''}`} data-tour="company">
      {c.logo && <Logo src={c.logo} name={name} />}
      {name && (
        <div className="grow">
          <div className="co-name">{name}</div>
          {more.length > 0 && <div className="tiny muted ellipsis">{more.slice(0, 2).join(' · ')}</div>}
        </div>
      )}
    </div>
  )
}
