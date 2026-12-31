// What stands in the rooms of the example builds: what it is, where its middle is on the plan, and which wall it has its back to.
// The rooms are furnished as they are in the films. Each thing goes by its id in the library (shelf/), and `furnish` (finish.ts)
// puts it in from there, as big as it is and as high as it hangs. That it all fits is seen to by examples.test.ts.

/** Which wall is behind a thing: the one along the top of the plan, along the bottom, on the left or on the right. As an angle it is the way its front looks. */
export const TOP = Math.PI / 2
export const BOTTOM = -Math.PI / 2
export const LEFT = 0
export const RIGHT = Math.PI

/** A thing, the place of its middle in metres on the plan of its building, the wall at its back, how high its foot is where that is neither what it stands on nor how high it hangs in most rooms, and how wide it is where it was cut to fit. */
export type Stands = readonly [id: string, x: number, y: number, back: number, h?: number, w?: number]

/** So many of a thing, each so much further on. */
const row = (n: number, [id, x, y, back]: Stands, dx: number, dy = 0): Stands[] => Array.from({ length: n }, (_, i) => [id, x + dx * i, y + dy * i, back])

// ───────────────────────── the house ─────────────────────────

/** What a new house comes with, by storey: its kitchen and its bathrooms. */
export const FITTED: { ground: Stands[]; first: Stands[] } = {
  ground: [
    // the kitchen, along the wall to the living room, with the cooker by its switch
    ['kitchen-base-600', 1.1, 4.4, TOP],
    ['sink-unit', 1.9, 4.4, TOP],
    ['dishwasher', 2.7, 4.4, TOP],
    ['worktop-1', 2.725, 4.4, TOP, undefined, 0.65],
    ['kitchen-base-600', 3.35, 4.4, TOP],
    ['kitchen-base-oven', 4.02, 4.41, TOP],
    ['oven', 4.02, 4.41, TOP],
    ['hob-induction', 4.02, 4.41, TOP],
    ['kitchen-base-600', 4.65, 4.4, TOP],
    ...row(4, ['kitchen-wall-600', 1.1, 4.23, TOP], 0.6),
    ['kitchen-wall-600', 4.65, 4.23, TOP],
    // the utility room
    ['sink-unit', 8.58, 5.45, RIGHT],
    // the cloakroom
    ['wc', 7.05, 3.6, BOTTOM],
    ['basin-cloakroom', 8.35, 3.78, BOTTOM],
  ],
  first: [
    // the shower is over the end of the bath
    ['bath', 5.38, 6.5, BOTTOM],
    ['wc', 5.85, 4.6, TOP],
    ['basin-pedestal', 4.18, 5.35, LEFT],
    ['radiator-towel', 6.2, 5.55, RIGHT],
  ],
}

/** What people bring with them. */
export const LIVED_IN: { ground: Stands[]; first: Stands[]; garage: Stands[]; garden: Stands[] } = {
  ground: [
    ['sofa-3', 2.15, 3.42, BOTTOM],
    ['armchair', 0.66, 1.55, LEFT],
    ['rug-medium', 2.2, 1.9, TOP],
    ['coffee-table-round', 2.15, 1.9, TOP],
    ['tv-unit-low', 4.2, 2.1, RIGHT],
    ['tv-55', 4.22, 2.1, RIGHT],
    ['floor-lamp', 0.42, 3.55, LEFT],
    ['plant-yucca', 4.05, 3.62, BOTTOM],
    ['curtains-1800', 2.2, 0.17, TOP],
    ['curtains-1200', 0.17, 2, LEFT],
    ['picture-large', 2.15, 3.92, BOTTOM],
    ['shoe-cupboard', 6.14, 2.22, RIGHT],
    ['mirror-round', 6.22, 2.22, RIGHT],
    ['mirror-round', 8.35, 3.92, BOTTOM],
    ['mat-door', 5.75, 0.42, TOP],
    ['desk-1200', 7.7, 0.46, TOP],
    ['office-chair', 7.7, 1.15, BOTTOM],
    ['monitor', 7.7, 0.3, TOP],
    ['desk-lamp', 8.15, 0.38, TOP],
    ['bookcase-tall', 7.0, 2.2, BOTTOM],
    ['bookcase-tall', 7.8, 2.2, BOTTOM],
    ['fridge-freezer', 0.45, 4.43, TOP],
    ['kettle', 1.1, 4.4, TOP],
    ['toaster-2', 3.35, 4.35, TOP],
    ['microwave', 4.65, 4.33, TOP],
    ['dining-table', 1.12, 5.75, TOP],
    ...row(2, ['dining-chair', 0.78, 5.04, TOP], 0.68),
    ...row(2, ['dining-chair', 0.78, 6.46, BOTTOM], 0.68),
    ['plant-snake', 5.95, 6.65, BOTTOM],
    ['linen-basket', 6.62, 6.7, BOTTOM],
  ],
  first: [
    ['bed-double', 1.15, 1.7, LEFT],
    ['bedside-table', 0.33, 0.74, LEFT],
    ['bedside-table', 0.33, 2.66, LEFT],
    ['bedside-lamp', 0.33, 0.74, LEFT],
    ['bedside-lamp', 0.33, 2.66, LEFT],
    ['wardrobe-3', 4.12, 0.92, RIGHT],
    ['chest-3', 2.62, 2.9, BOTTOM],
    ['curtains-1800', 2.2, 0.17, TOP],
    ['picture-small', 3.3, 4.12, BOTTOM],
    ['mirror-cabinet', 4.03, 5.35, LEFT],
    ['plant-snake', 4.8, 0.35, TOP],
    ['bed-single', 8.4, 2.32, BOTTOM],
    ['desk-1200', 7.5, 0.44, TOP],
    ['office-chair', 7.5, 1.14, BOTTOM],
    ['laptop', 7.5, 0.44, TOP],
    ['chest-3', 6.95, 3.1, BOTTOM],
    ['bed-single', 7.88, 6.4, RIGHT],
    ['wardrobe-2', 8.2, 3.78, TOP],
    ['chest-3', 6.6, 5.15, LEFT],
    ['bed-double', 1.0, 5.85, BOTTOM],
    ['bedside-table', 1.98, 6.7, BOTTOM],
    ['bedside-lamp', 1.98, 6.7, BOTTOM],
    ['wardrobe-2', 0.72, 3.58, TOP],
    ['desk-1200', 3.42, 5.9, RIGHT],
    ['office-chair', 2.72, 5.9, LEFT],
    ['laptop', 3.42, 5.9, RIGHT],
  ],
  garage: [
    ['car-small-electric', 1.85, 3.6, BOTTOM],
    ['workbench-vice', 2.65, 0.45, TOP],
    ['freezer-chest', 3.25, 1.4, RIGHT],
    ['step-ladder-4', 0.42, 0.44, TOP],
  ],
  // in the garden by the plan of the garden, whose corner is that of the house
  garden: [
    ['garden-table-chairs', 6.6, 8.6, TOP],
    ['barbecue-gas', 0.9, 8.5, LEFT],
    ['garden-bench', 8.4, 14.5, RIGHT],
    ...row(3, ['wheelie-bin', 9.6, 1.0, LEFT], 0, 0.7),
  ],
}

// ───────────────────────── the offices ─────────────────────────

/** A desk with its screen and its chair: how far along, and how far down. Two rows of them stand with their screens back to back. */
const desk = (x: number, y: number, back: number): Stands[] => {
  const out = back === TOP ? 1 : -1
  return [
    ['desk-1600', x, y, back],
    ['monitor', x, y - out * 0.24, back],
    ['office-chair', x, y + out * 0.72, -back],
  ]
}
/** Desks along the windows and along the way through, in pairs that face one another, with a gap to walk through every so many, and room between the two chairs in the middle that stand back to back. */
const desks = (xs: readonly number[]): Stands[] => xs.flatMap((x) => [...desk(x, 1.65, BOTTOM), ...desk(x, 2.47, TOP), ...desk(x, 5.15, BOTTOM), ...desk(x, 5.97, TOP)])

/** A table to meet at, a wide screen on the wall at its head, and a board to write on. */
const meeting = (x0: number): Stands[] => [
  ['meeting-table-8', x0 + 2.5, 10.5, TOP],
  ...row(3, ['meeting-chair', x0 + 1.7, 9.65, TOP], 0.8),
  ...row(3, ['meeting-chair', x0 + 1.7, 11.35, BOTTOM], 0.8),
  ['tv-wall-65', x0 + 4.9, 10.5, RIGHT],
  // beside the door: across from the screen there is a window in some of them
  ['whiteboard', x0 + 1.05, 8.1, TOP],
]
/** A room for one, with a place for two to sit across from them. */
const single = (x0: number, x1: number): Stands[] => {
  const mid = (x0 + x1) / 2
  return [
    ['desk-1600', mid, 11.2, BOTTOM],
    ['monitor', mid, 11.45, BOTTOM],
    ['office-chair', mid, 11.95, BOTTOM],
    ['visitor-chair', mid - 0.45, 10.35, TOP],
    ['visitor-chair', mid + 0.45, 10.35, TOP],
    // against the walls at the sides: there are sockets either side of the window
    ['filing-cabinet-4', x0 + 0.45, 9.1, LEFT],
    ['bookcase-tall', x1 - 0.28, 9.1, RIGHT],
  ]
}
/** Three WCs, each in a cubicle of its own, and two basins across from them. */
const toilets: Stands[] = [
  ['cubicles-three', 15.25, 12.2, BOTTOM],
  ...row(3, ['wc', 14.35, 12.58, BOTTOM], 0.9),
  ...row(2, ['basin-pedestal', 16.68, 9.3, RIGHT], 0, 0.8),
  ...row(2, ['mirror-round', 16.9, 9.3, RIGHT], 0, 0.8),
  ['paper-towels', 13.6, 10.3, LEFT],
]

export const OFFICES: { ground: Stands[]; first: Stands[]; second: Stands[] } = {
  ground: [
    ...row(2, ['reception-desk', 3.2, 5.9, BOTTOM], 2.4),
    ...row(2, ['office-chair', 3.2, 6.75, BOTTOM], 2.4),
    ['sofa-3', 2.4, 2.9, LEFT],
    ['sofa-3', 5.4, 2.9, RIGHT],
    ['coffee-table', 3.9, 2.9, LEFT],
    ['plant-yucca', 0.5, 0.5, TOP],
    ['plant-yucca', 8.5, 6.6, RIGHT],
    ['coat-stand', 0.45, 6.6, LEFT],
    ['bench-padded', 9.4, 6.3, LEFT],
    ['plant-yucca', 9.5, 7.5, BOTTOM],
    ['plant-yucca', 14.3, 7.5, BOTTOM],
    ['fire-extinguisher', 14.8, 6.2, RIGHT],
    ...row(3, ['shop-counter', 17.6, 6.7, BOTTOM], 2.2),
    ['espresso-2', 18, 6.7, BOTTOM],
    ['heated-display', 20, 6.7, BOTTOM],
    ['till', 22.2, 6.7, BOTTOM],
    ['bottle-cooler-2', 23.5, 7.2, RIGHT],
    ...[16.9, 18.9, 20.9, 22.8].flatMap((x) =>
      [1.5, 3.9].flatMap((y): Stands[] => [
        ['cafe-table', x, y, TOP],
        ['dining-chair-spindle', x - 0.6, y, LEFT],
        ['dining-chair-spindle', x + 0.6, y, RIGHT],
      ]),
    ),
    ...meeting(0),
    ...meeting(5),
    ...toilets,
    ...row(2, ['shelving-boltless-full', 20.82, 11.2, LEFT], 0, 0.95),
    ['shelving-boltless-full', 23.65, 9.0, RIGHT],
    // across the plant room from the main panel, clear of the other board and of the extinguisher by the door
    ['office-cupboard-low', 20.2, 10.3, RIGHT],
  ],
  first: [
    ...desks([2.1, 3.75, 5.4, 8.1, 9.75, 11.4, 14.1, 15.75, 17.4, 20.1, 21.75]),
    ['plant-yucca', 0.6, 7.4, LEFT],
    ['plant-yucca', 23.4, 7.4, RIGHT],
    ['recycling-station', 13.95, 7.65, BOTTOM],
    ['photocopier', 20.45, 7.5, BOTTOM],
    ...meeting(0),
    // the kitchen
    ['fridge-freezer', 5.5, 12.6, BOTTOM],
    ['kitchen-base-600', 6.15, 12.6, BOTTOM],
    ['sink-unit', 6.95, 12.6, BOTTOM],
    ['dishwasher', 7.75, 12.6, BOTTOM],
    ['worktop-1', 7.75, 12.6, BOTTOM, undefined, 0.6],
    ['kitchen-base-600', 8.35, 12.6, BOTTOM],
    ['kitchen-base-600', 8.95, 12.6, BOTTOM],
    ['kettle', 6.15, 12.6, BOTTOM],
    ['toaster-2', 8.35, 12.7, BOTTOM],
    ['microwave', 8.95, 12.7, BOTTOM],
    ...[6.5, 8.5].flatMap((x): Stands[] => [
      ['cafe-table', x, 10.3, TOP],
      ['dining-chair-spindle', x - 0.6, 10.3, LEFT],
      ['dining-chair-spindle', x + 0.6, 10.3, RIGHT],
    ]),
    ...toilets,
    // the comms room and the print room
    ['desk-1200', 19.5, 12.6, BOTTOM],
    ['laptop', 19.5, 12.6, BOTTOM],
    ['photocopier', 21.2, 12.5, BOTTOM],
    ['shredder-large', 22.0, 12.65, BOTTOM],
    ['office-cupboard-tall', 23.65, 9.05, RIGHT],
    ['desk-1200', 23.6, 11.4, RIGHT],
    ['printer-laser', 23.6, 11.4, RIGHT],
  ],
  second: [
    ...desks([2.1, 3.75, 5.4, 8.1, 9.75, 12.45, 14.1]),
    ['plant-yucca', 0.6, 7.4, LEFT],
    ['recycling-station', 13.95, 7.65, BOTTOM],
    ['water-cooler-plumbed', 15.7, 7.2, RIGHT],
    // the screen is on the wall at the end of the table, between the doors: the other walls are nearly all window
    ['meeting-table-12', 20.2, 3.9, LEFT],
    ...row(5, ['meeting-chair', 19.2, 2.3, LEFT], 0, 0.8),
    ...row(5, ['meeting-chair', 21.2, 2.3, RIGHT], 0, 0.8),
    ['tv-wall-65', 20.2, 7.9, BOTTOM, 1.1],
    ['office-cupboard-low', 20.2, 7.65, BOTTOM],
    ['plant-yucca', 16.6, 7.4, BOTTOM],
    ...single(0, 5),
    ...single(5, 10),
    ...single(20.5, 24),
    ...toilets,
  ],
}

// ───────────────────────── the business park ─────────────────────────

/** Its two units and its gatehouse. */
export const MILL: { unitA: Stands[]; unitB: Stands[]; gatehouse: Stands[] } = {
  unitA: [
    // the workshop
    ...row(2, ['workbench-vice', 1.6, 0.45, TOP], 1.7),
    ['tool-chest', 4.75, 0.36, TOP],
    ['shelving-boltless-full', 6.0, 0.37, TOP],
    ['office-cupboard-tall', 0.37, 7.2, LEFT],
    ['fire-extinguisher', 7.4, 7.85, BOTTOM],
    // the office
    ['desk-1600', 11, 0.55, TOP],
    ['monitor', 11, 0.35, TOP],
    ['office-chair', 11, 1.3, BOTTOM],
    ['filing-cabinet-4', 12.62, 3.55, BOTTOM],
    ['coat-stand', 9.4, 3.6, LEFT],
    // the intake room, with nothing before the switchboard
    ['shelving-boltless-full', 10.2, 4.37, TOP],
    ['step-ladder-4', 9.42, 7.56, BOTTOM],
  ],
  unitB: [
    ...row(2, ['shelving-boltless-full', 1.0, 0.37, TOP], 1.4),
    ...row(2, ['shelving-boltless-full', 5.4, 0.37, TOP], 1.4),
    ['workbench-vice', 9.6, 4, RIGHT],
    ['tool-chest', 9.7, 5.2, RIGHT],
    ['office-cupboard-tall', 0.37, 2.2, LEFT],
    ['fire-extinguisher', 7.6, 7.85, BOTTOM],
  ],
  gatehouse: [
    ['desk-1200', 1.5, 2.6, BOTTOM],
    ['laptop', 1.5, 2.6, BOTTOM],
    ['office-chair', 1.5, 1.88, TOP],
    ['coat-stand', 0.4, 0.4, TOP],
  ],
}
