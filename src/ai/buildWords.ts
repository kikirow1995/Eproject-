// What is asked for on the "Build a property" sheet, put as they would have said it: it goes in the chat for them to read, and
// anything can be added to it or changed afterwards in the same way.

export interface BuildWish {
  what: 'wired' | 'items' | 'none'
  roof: boolean
  outside: boolean
  register: boolean
  /** Nothing that they have not shown or said. */
  only: boolean
  scale: boolean
  sizes: string
  more: string
}
export const firstWish = (): BuildWish => ({ what: 'wired', roof: true, outside: false, register: false, only: false, scale: true, sizes: '', more: '' })

const WHAT: Record<BuildWish['what'], string> = {
  wired: 'Put in every socket, light, switch and appliance, and wire it all.',
  items: 'Put every socket, light, switch and appliance in its place, but do not wire it.',
  none: 'Just the building, with nothing electrical in it.',
}

/** `pics`: how many pictures go with it. `more`: there is something drawn on the job already. */
export function buildWords(w: BuildWish, o: { pics: number; more?: boolean }): string {
  const out = [`${o.more ? 'Add this property to what is on this build' : 'Build this property for me'}${o.pics ? ' from the pictures' : ''}.`]
  const list = [
    w.scale ? 'Draw it to scale.' : 'It does not have to be to scale. Near enough will do.',
    WHAT[w.what],
    w.only ? 'Only put in what is in the pictures or what I have told you.' : w.what !== 'none' && 'Where I have not shown you a room, put in what is usual.',
    !w.roof && 'Leave the roof off.',
    w.outside && 'Do the garden and what is outside as well.',
    w.register && 'Put the equipment on the register too, with the makes, models and serial numbers that can be read.',
  ].filter((x): x is string => !!x)
  out.push(list.map((x) => `- ${x}`).join('\n'))
  if (w.sizes.trim()) out.push(`Sizes I know: ${w.sizes.trim()}`)
  if (w.more.trim()) out.push(w.more.trim())
  return out.join('\n\n')
}
