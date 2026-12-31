// What a room is used for, as far as that can be told: from what it is called, and from its kind where its name says nothing. One that
// neither says anything of is left empty when a building is furnished: nobody can tell what a "Unit 4" is for, and it is quicker to name a
// room than to clear it. It is here by itself, for the panel of a room to go by before anything of the furniture has been fetched.

import type { Building, Project, Room, RoomType } from './types'

export type Work = 'desks' | 'meeting' | 'reception' | 'waiting' | 'classroom' | 'shop' | 'clothes' | 'cafe' | 'bar' | 'canteen' | 'tea' | 'caterer' | 'warehouse' | 'stores' | 'workshop' | 'motor' | 'gym' | 'salon' | 'clinic' | 'dentist' | 'toilets' | 'lockers' | 'seats' | 'church'

/** The first that fits: "Workshop office" is an office, and "Shop store" a store. */
const CALLED: [Work, RegExp][] = [
  ['toilets', /\btoilets?\b|\bwcs?\b|wash ?room|\bladies\b|\bgents\b|restroom/i],
  ['meeting', /meeting|board ?room|conference|interview/i],
  ['lockers', /locker|changing room/i],
  ['stores', /\bstores?\b|stock ?room|storage|archive/i],
  ['desks', /\boffices?\b|\bdesks\b|open[- ]plan|call centre|studio office/i],
  ['reception', /reception|lobby|foyer|front desk/i],
  ['waiting', /waiting/i],
  ['classroom', /class ?room|teaching|training room|seminar|\blab\b|laborator/i],
  ['church', /church|chapel|nave|sanctuary/i],
  ['seats', /function room|village hall|main hall|assembly hall|theatre|auditorium|lecture|cinema|events? (room|space)/i],
  ['dentist', /dent(al|ist)|hygienist/i],
  ['clinic', /clinic|treatment|consult|surgery|exam(ination)? room|doctor|nurse|physio|first aid|medical/i],
  ['salon', /salon|hairdress|barber|beauty|\bnails?\b/i],
  ['gym', /\bgym\b|fitness|weights/i],
  ['motor', /\bmot\b|motor|car (repair|service|bay)|service bay|vehicle|tyre|body ?shop/i],
  ['workshop', /workshop|fabrication|joinery|machine (shop|room)|assembly|production|factory|maintenance/i],
  ['caterer', /(main|restaurant|commercial|catering|production|café|cafe|bar|pub|hotel|school) kitchen|galley/i],
  ['canteen', /canteen|staff ?room|break|mess ?room|refectory|dining hall|rest room|common room/i],
  ['tea', /tea ?(point|kitchen|station)|kitchenette/i],
  ['cafe', /\bcaf[eé]|coffee|tea ?room|restaurant|bistro|diner|takeaway/i],
  ['bar', /\bbar\b|\bpub\b|tap ?room|\blounge bar|\bsnug\b/i],
  ['warehouse', /warehouse|racking|goods|loading|despatch|dispatch|distribution|picking|packing/i],
  ['clothes', /cloth(es|ing)|fashion|boutique|\bwear\b|shoes?\b/i],
  ['shop', /\bshop\b|sales|retail|\btills?\b|show ?room|supermarket|grocer|newsagent|\bstore front|pharmacy|chemist/i],
]
/** At home there are few of them, and a "Reception room" is a living room. */
const HOME_TOO = new Set<Work>(['gym', 'workshop', 'bar', 'stores', 'salon'])
const NO_KIND = new Set<RoomType>(['other', 'commercial', 'store', 'plant', 'cupboard', 'loft'])

/** What a room is for, where that is not one of the rooms that people live in. */
export function kindOfWork(r: Pick<Room, 'name' | 'type'>, home: boolean): Work | undefined {
  const said = CALLED.find(([, is]) => is.test(r.name))?.[0]
  if (home) return NO_KIND.has(r.type) ? (said && HOME_TOO.has(said) ? said : r.type === 'store' ? 'stores' : undefined) : undefined
  if (r.type === 'corridor' || r.type === 'stairs' || r.type === 'outdoor') return undefined
  // a kitchen is one whatever it is called after, and so are the toilets of a bar
  if (r.type === 'kitchen') return said === 'caterer' || said === 'cafe' || said === 'bar' ? 'caterer' : 'tea'
  if (r.type === 'wc' || r.type === 'bathroom' || r.type === 'ensuite') return undefined
  if (said) return said
  const usual: Partial<Record<RoomType, Work>> = { office: 'desks', dining: 'canteen', store: 'stores', garage: 'workshop' }
  return usual[r.type]
}

/** The rooms that there is something usual for wherever they are. The others, a corridor or a plant room, are left clear. */
const USUAL = new Set<RoomType>(['living', 'dining', 'kitchen', 'utility', 'bedroom', 'bathroom', 'ensuite', 'wc', 'hall', 'porch', 'landing', 'garage', 'conservatory', 'office', 'outdoor'])

/** Whether people live in a building: a flat over a shop is one that they do. A job is of a home until somebody says otherwise, and what is plainly a shop or some offices is no home for all that. */
export function isHome(p: Pick<Project, 'premises'>, b: Building): boolean {
  if (p.premises !== 'domestic') return b.levels.some((l) => l.rooms.some((r) => r.type === 'bedroom' && !/hotel|ward|dorm/i.test(r.name)) && l.rooms.some((x) => x.type === 'kitchen' || x.type === 'living'))
  // "Reception" is what a living room is called on some plans, and by itself it says neither the one nor the other
  const rooms = b.levels.flatMap((l) => l.rooms.filter((r) => r.type !== 'living' || !/^reception$/i.test(r.name.trim())))
  const work = rooms.flatMap((r) => CALLED.find(([, is]) => is.test(r.name))?.[0] ?? []).filter((k) => k !== 'toilets' && !HOME_TOO.has(k))
  return rooms.some((r) => r.type === 'bedroom' || r.type === 'living') || (work.length < 2 && work.every((k) => k === 'desks'))
}

/** Whether there is anything that is usual in a room, to furnish it with. */
export const canFurnish = (p: Pick<Project, 'premises'>, b: Building, r: Room): boolean => r.poly.length >= 3 && (!!kindOfWork(r, isHome(p, b)) || USUAL.has(r.type))
