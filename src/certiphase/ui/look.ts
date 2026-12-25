// Whether it is shown in light or dark colours: one answer for every part of the section, and handed on to the
// app around it, so that the two are never different.

import { create } from 'zustand'
import type { Host } from '../host'

const useLook = create<{ night: boolean }>(() => ({ night: false }))
let theme: Host['theme']
export function startLook(host: Host): void {
  theme = host.theme
  useLook.setState({ night: theme?.now() === 'dark' })
}
export function useNight(): [boolean, () => void] {
  const night = useLook((s) => s.night)
  return [
    night,
    () => {
      theme?.set(night ? 'light' : 'dark')
      useLook.setState({ night: !night })
    },
  ]
}
