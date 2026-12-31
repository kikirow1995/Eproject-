// What stands in the houses that the demos build, once they have been furnished: which thing out of the library it is, where the middle of
// it is, which way round it is in degrees, how high its foot is where that is not on the floor, and its size where it is not the one that it
// comes in. "Furnish it all" worked these out for the same rooms. They are written down so that a demo has them at once, each time that it is
// gone back to.

export type Stands = [thing: string, x: number, y: number, turn: number, h?: number, size?: [w: number, d: number, ht: number]]

/** The table in the kitchen, and the chairs round it. */
export const TABLE: Stands[] = [
  ['dining-table', 1.75, 5.9, 0], ['dining-chair', 1.22, 5.35, 0], ['dining-chair', 1.75, 5.35, 0], ['dining-chair', 2.28, 5.35, 0], ['dining-chair', 2.65, 5.9, 90],
  ['dining-chair', 2.28, 6.45, 180], ['dining-chair', 1.75, 6.45, 180], ['dining-chair', 1.22, 6.45, 180], ['dining-chair', 0.85, 5.9, -90],
]

export const DOWNSTAIRS: Stands[] = [
  // the living room
  ['tv-unit-low', 2.15, 4.14, 180], ['tv-55', 2.15, 4.14, 180, 0.48], ['coffee-table', 2.16, 1.76, 0], ['rug-large', 2.16, 2.01, 0], ['side-table', 0.87, 0.32, 0],
  ['table-lamp', 0.87, 0.32, 0, 0.55], ['bookcase-tall', 4, 2.92, 90], ['plant-tall', 0.491, 3.175, -90], ['curtains-1200', 0.171, 2.2, -90, 0.02, [1.259, 0.122, 2.2]],
  ['picture-large', 3.165, 4.337, 180, 1.15], ['curtains-short-1800', 1.6, 0.171, 0, 0.85],
  // the hall
  ['mat-door', 5.6, 0.385, 0], ['shoe-cupboard', 6.13, 1.78, 90], ['mirror-round', 6.235, 1.78, 90, 1.47], ['coat-hooks', 6.205, 3.24, 90, 1.55],
  // the cloakroom
  ['wc', 8.64, 0.44, 0], ['basin-cloakroom', 6.6, 1.635, 180, 0.5], ['mirror-round', 6.6, 1.735, 180, 1.25, [0.45, 0.03, 0.45]], ['toilet-roll', 8.89, 0.881, 90, 0.65],
  ['blind-roller-600', 7.65, 0.14, 0, 1.898, [0.7, 0.06, 0.252]],
  // the utility room, with room left for the washing machine
  ['tumble-dryer', 8.65, 2.45, 90], ['kitchen-base-300', 8.65, 2, 90], ['kitchen-base-600', 8.65, 3.95, 90], ['sink-unit-butler', 6.65, 3.42, -90], ['worktop-1', 8.65, 2.45, 90, 0.868, [0.6, 0.6, 0.042]],
  ['kitchen-wall-600', 8.78, 3.95, 90, 1.4],
  // the kitchen, round the cooker
  ['kitchen-base-corner', 8.44, 7.04, 180], ['sink-unit', 6.49, 7.19, 180], ['dishwasher', 7.29, 7.19, 180], ['kitchen-base-400', 7.79, 7.19, 180],
  ['kitchen-base-600', 5.69, 7.19, 180], ['kitchen-drawers-600', 5.09, 7.19, 180], ['kitchen-base-400', 3.99, 7.19, 180], ['kitchen-base-300', 3.64, 7.19, 180],
  ['fridge-freezer', 8.615, 5.09, 90], ['kitchen-base-600', 8.59, 5.69, 90], ['kitchen-base-600', 8.59, 6.29, 90], ['worktop-1', 7.29, 7.19, 180, 0.868, [0.6, 0.6, 0.042]],
  ['kitchen-wall-400', 7.79, 7.32, 180, 1.4], ['kitchen-wall-300', 7.44, 7.32, 180, 1.4], ['kitchen-wall-500', 5.44, 7.32, 180, 1.4], ['kitchen-wall-400', 4.99, 7.32, 180, 1.4],
  ['kitchen-wall-400', 3.99, 7.32, 180, 1.4], ['kitchen-wall-300', 3.64, 7.32, 180, 1.4], ['kitchen-wall-400', 8.72, 5.59, 90, 1.4], ['kitchen-wall-300', 8.72, 5.94, 90, 1.4],
  ['kettle', 5.69, 7.26, 180, 0.91], ['toaster-2', 7.79, 7.26, 180, 0.91], ['microwave', 5.09, 7.26, 180, 0.91], ['bread-bin', 8.44, 7.15, 180, 0.91],
  ['kitchen-jars', 5.09, 7.01, 180, 0.91], ['swing-bin', 0.31, 4.61, 0], ['blind-roller-1200', 8.86, 6.6, 90, 1.646, [1, 0.06, 0.504]],
  ['blind-roller-1800', 6.5, 7.46, 180, 1.709, [1.58, 0.06, 0.441]], ['blind-roller-1200', 0.14, 6, -90, 1.646, [1.3, 0.06, 0.504]],
  // the garage
  ['workbench-wood', 11.5, 2.03, 90], ['shelving-boltless-full', 9.275, 1.73, -90], ['shelving-boltless-full', 9.275, 5.04, -90], ['tool-chest', 11.408, 4.883, 0],
]

export const UPSTAIRS: Stands[] = [
  // bedroom 1
  ['bed-double', 1.445, 5.45, 0], ['wardrobe-3', 3.33, 4.75, 0], ['bedside-table', 0.45, 4.65, 0], ['bedside-lamp', 0.45, 4.65, 0, 0.54], ['rug-medium', 1.445, 6, 0],
  ['chest-5', 4.74, 5.88, 90], ['photo-frames', 4.74, 5.88, 90, 1.1], ['dressing-table', 4.13, 7.152, 180], ['mirror-long', 4.935, 6.885, 90, 0.35],
  ['curtains-2400', 2.5, 7.429, 180, 0.02, [2.16, 0.122, 2.2]], ['curtains-1800', 0.171, 6, -90, 0.02, [1.6, 0.122, 2.2]], ['picture-large', 1.445, 4.463, 0, 1.37],
  // bedroom 2
  ['bed-king', 2.13, 3.3, 180], ['wardrobe-3', 3.85, 1.97, 90], ['bedside-table', 1.06, 4.15, 180], ['bedside-lamp', 1.06, 4.15, 180, 0.54], ['bedside-table', 3.2, 4.15, 180],
  ['bedside-lamp', 3.2, 4.15, 180, 0.54], ['rug-medium', 2.13, 2.75, 180], ['chest-5', 0.51, 0.32, 0], ['photo-frames', 0.51, 0.32, 0, 1.1], ['dressing-table', 3.812, 3.24, 90],
  ['mirror-long', 3.79, 4.335, 180, 0.35], ['curtains-2400', 2.1, 0.171, 0, 0.02, [2.2, 0.122, 2.2]], ['curtains-1800', 0.171, 2.2, -90, 0.02, [1.6, 0.122, 2.2]],
  ['picture-large', 2.13, 4.337, 180, 1.37],
  // bedroom 3
  ['bed-double', 7.62, 3.65, 0], ['wardrobe-3', 8.59, 6.55, 90], ['bedside-table', 8.615, 2.85, 0], ['bedside-lamp', 8.615, 2.85, 0, 0.54], ['bedside-table', 6.625, 2.85, 0],
  ['bedside-lamp', 6.625, 2.85, 0, 0.54], ['rug-medium', 7.62, 4.2, 0], ['chest-5', 5.82, 7.28, 180], ['photo-frames', 5.82, 7.28, 180, 1.1], ['dressing-table', 5.388, 5.92, -90],
  ['mirror-long', 6.365, 3.5, -90, 0.35], ['curtains-1200', 8.829, 5.2, 90, 0.02, [1.26, 0.122, 2.2]], ['curtains-1800', 7, 7.429, 180, 0.02, [1.56, 0.122, 2.2]],
  ['picture-large', 7.62, 2.663, 0, 1.37],
  // the landing
  ['bookcase-low', 6.1, 2.73, 90], ['picture-medium', 6.237, 2.93, 90, 1.15],
  // the bathroom
  ['bath', 8.04, 0.46, 0], ['shower-square', 8.44, 2.1, 90], ['wc', 6.86, 0.44, 0], ['basin-pedestal', 6.68, 2.32, 180], ['bathroom-mirror', 6.68, 2.539, 180, 1.15],
  ['toilet-roll', 6.41, 0.818, -90, 0.65], ['mat-bath', 8.04, 1.11, 0], ['towel-bar', 7.97, 0.151, 0, 0.65], ['blind-roller-1200', 7.65, 0.14, 0, 1.772, [1, 0.06, 0.378]],
]

/** The garden office of the quick demo. */
export const OFFICE: Stands[] = [
  ['desk-1400', 4.59, 2.89, 180], ['computer-set', 4.52, 2.93, 180, 0.73], ['desk-lamp', 5.18, 3.05, 180, 0.73], ['bookcase-tall', 0.51, 0.26, 0],
  ['filing-cabinet-2', 1.415, 0.421, 0], ['printer-small', 1.415, 0.421, 0, 0.712], ['armchair', 2.1, 0.56, 0], ['waste-bin', 1.8, 3.14, 180],
  ['curtains-short-1200', 5.229, 2.4, 90, 0.7, [0.89, 0.122, 1.52]], ['curtains-short-1200', 0.171, 1.1, -90, 0.55, [1.38, 0.122, 1.67]], ['picture-medium', 3.1, 0.123, 0, 1.15],
]
