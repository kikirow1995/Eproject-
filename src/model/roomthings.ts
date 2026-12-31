// What goes in each kind of room, by what it is called on the shelf, the likeliest first. The menu shows it before anything else when it
// is opened for a room; what is not here is where it always is, under its own group.

import type { ID, RoomType } from './types'

const list = (s: string): ID[] => s.trim().split(/\s+/)

const BEDROOM = 'bed-double bed-king bed-single bedside-table bedside-lamp wardrobe-2 wardrobe-3 chest-3 chest-5 wardrobe-sliding dressing-table stool mirror-standing curtains-1800 rug-medium desk-1200 bunk-bed ottoman-bed-double cot tv-32 blanket-box picture-medium clock-radio table-lamp'
const SHOWER = 'shower-square shower-quadrant shower-walk-in wc basin-pedestal vanity-1 wc-wall-hung basin-cloakroom basin-wall bathroom-mirror mirror-cabinet radiator-towel towel-ring toilet-roll toilet-brush mat-bath blind-roller-600 toothbrush shaver'

const FOR: Record<RoomType, ID[]> = {
  living: list('sofa-3 sofa-2 armchair corner-sofa-left coffee-table tv-unit-low tv-55 tv-wall-55 side-table floor-lamp table-lamp rug-large curtains-2400 bookcase-tall sideboard nest-of-tables footstool plant-tall picture-large mirror-round media-wall wood-burner fire-surround sound-bar'),
  kitchen: list('kitchen-base-600 kitchen-drawers-600 sink-unit kitchen-base-corner kitchen-wall-600 kitchen-wall-corner worktop-2 kitchen-tall-oven oven kitchen-base-oven hob-gas hob-induction kitchen-tall kitchen-island cooker-gas range-cooker fridge-freezer dishwasher washing-machine microwave kettle toaster-2 breakfast-bar bar-stool dining-table dining-chair swing-bin fruit-bowl'),
  dining: list('dining-table dining-chair dining-set-6 dining-table-round dining-table-extending dining-chair-covered dining-bench sideboard dresser glass-cabinet rug-large curtains-1800 drinks-trolley wine-rack picture-large mirror-round plant-tall vase-flowers candles high-chair'),
  conservatory: list('sofa-2 armchair coffee-table cafe-set-2 dining-set-round side-table plant-tall plant-yucca plant-cheese floor-lamp blind-roman rug-round rocking-chair day-bed fan-stand heater-panel tree-palm pot-large'),
  bedroom: list(BEDROOM),
  bathroom: list('bath bath-shower wc basin-pedestal vanity-1 shower-square shower-quadrant shower-walk-in wc-wall-hung basin-wall bath-corner bath-free-standing shower-screen curtain-shower bathroom-mirror mirror-cabinet radiator-towel towel-bar toilet-roll toilet-brush mat-bath linen-basket grab-rail blind-roller-600'),
  ensuite: list(SHOWER),
  wc: list('wc wc-back-to-wall wc-wall-hung basin-cloakroom basin-wall vanity-1 toilet-roll toilet-brush mirror-round towel-ring soap-dispenser paper-towels radiator-600 wc-accessible rail-drop-down grab-rail urinal cubicle'),
  hall: list('console-table coat-stand coat-hooks coats-on-hooks shoe-rack shoe-cupboard hall-seat umbrella-stand mirror-long rug-runner mat-door radiator-800 table-lamp picture-medium grandfather-clock settle plant-tall broadband-router'),
  porch: list('mat-door coat-hooks shoe-rack umbrella-stand hall-seat bench-padded plant-small box-ball-pot pot-medium hanging-basket'),
  landing: list('console-table bookcase-low rug-runner picture-medium pictures-three mirror-long table-lamp blanket-box plant-tall radiator-600 linen-basket corner-shelf grandfather-clock'),
  utility: list('washing-machine tumble-dryer washer-dryer dryer-heat-pump sink-unit kitchen-base-600 kitchen-wall-600 worktop-1 freezer-tall freezer-chest fridge-tall tall-cupboard ironing-board iron clothes-airer linen-basket coat-hooks shoe-rack vacuum-upright water-softener swing-bin'),
  cupboard: list('wall-shelf coat-hooks storage-box packing-boxes suitcases vacuum-upright ironing-board hot-water-cylinder shoe-rack broadband-router tall-cupboard step-ladder-4 clothes-airer shelving-boltless'),
  garage: list('car-hatchback car-suv car-estate motorbike bicycle workbench-wood tool-chest tool-board tool-box shelving-boltless storage-box step-ladder-6 freezer-chest tumble-dryer mower wheelie-bin cupboard-steel compressor-small tool-battery-charger ladder-extension'),
  office: list('desk-1600 office-chair desk-pedestal monitor computer-small laptop-monitor desk-corner-left desk-bench-4 desk-sit-stand filing-cabinet-4 office-cupboard-tall office-cupboard-low desk-phone desk-lamp-flat photocopier printer-laser meeting-table-6 meeting-chair whiteboard desk-screen waste-bin office-planter water-cooler-bottle coat-stand'),
  plant: list('hot-water-cylinder expansion-vessel manifold cold-water-tank header-tank water-softener gas-cylinders fire-extinguisher cupboard-steel workbench step-ladder-6 tool-box shelving-boltless wet-floor-sign'),
  store: list('shelving-boltless shelving-boltless-full shelving-long-span cupboard-steel racking-2250-first racking-2250-next pallet-boxes packing-boxes archive-boxes storage-box platform-trolley sack-truck step-ladder-6 picker-steps ladder-extension'),
  corridor: list('fire-extinguisher fire-point notice-board exit-sign lockers-three-2 beam-seat-3 rug-runner picture-medium radiator-1200 coat-hooks office-planter litter-bin first-aid-box hand-gel-stand water-cooler-bottle vending-cold'),
  stairs: list('picture-medium pictures-three mirror-long radiator-600 exit-sign fire-extinguisher evacuation-chair console-table plant-tall'),
  loft: list('storage-box packing-boxes suitcases cold-water-tank header-tank christmas-tree blanket-box shelving-boltless clothes-rail bed-double desk-1200 office-chair chest-3 bookcase-low step-ladder-4'),
  commercial: list('till-counter shop-counter shop-bay-wall shop-bay-middle shop-bay-end glass-counter reception-desk reception-sofa cafe-table stacking-chair bar-counter bar-stool coffee-counter desk-1600 office-chair meeting-table-8 display-fridge shop-rail racking-2700-first racking-2700-next pallet-boxes workbench photocopier fire-extinguisher'),
  outdoor: list('garden-table-chairs garden-bench garden-sofa-set sun-lounger parasol barbecue-gas shed-8x6 greenhouse hot-tub trampoline tree-round tree-small shrub hedge-1m flower-bed pot-large raised-bed garden-pond wheelie-bin water-butt rotary-line swing patio-heater bin-store'),
  other: list('desk-1600 office-chair dining-table dining-chair sofa-3 armchair bookcase-tall sideboard bed-double rug-medium floor-lamp plant-tall picture-medium waste-bin fire-extinguisher'),
}
/** Where people are paid to work. A kitchen there is a caterer's as often as it is for making the tea. */
const AT_WORK: Partial<Record<RoomType, ID[]>> = {
  kitchen: list('steel-bench-1500 steel-sink gas-range extraction-canopy combination-oven fryer-catering fridge-catering-2 fridge-counter-3 dishwasher-catering hot-cupboard hand-basin-steel steel-wall-shelf'),
  wc: list('cubicle cubicles-three wc urinal-3 basin-wall wc-accessible paper-towels soap-dispenser sanitary-bin'),
  dining: list('canteen-table stacking-chair cafe-table cafe-set-4 pub-table coffee-counter vending-cold'),
}

/** What goes in a room of a kind. `home`: it is where somebody lives. */
export const forRoom = (type: RoomType, home: boolean): ID[] => [...new Set([...(home ? [] : (AT_WORK[type] ?? [])), ...(FOR[type] ?? FOR.other)])]

const LIVED_IN = ['living', 'kitchen', 'dining', 'conservatory', 'bedroom', 'bathroom', 'ensuite', 'wc', 'hall', 'porch', 'utility', 'garage', 'outdoor'] as const
const WORKED_IN = ['office', 'commercial', 'kitchen', 'wc', 'dining', 'store', 'corridor', 'plant', 'outdoor'] as const
/** How far down it is on the lists above: what is wanted most where people live, or where they work, stands first in each of the groups. */
export function howUsual(home: boolean): ReadonlyMap<ID, number> {
  const all = new Map<ID, number>()
  for (const type of home ? LIVED_IN : WORKED_IN) for (const [i, id] of forRoom(type, home).entries()) all.set(id, Math.min(i, all.get(id) ?? i))
  return all
}

/** Which groups come first, for where somebody is. Those that are not said come after, as the shelf has them. */
const HOME = ['Seating', 'Tables and desks', 'Beds', 'Storage', 'Kitchen', 'Kitchen appliances', 'Laundry and cleaning', 'Bathroom', 'Rugs and curtains', 'Lamps', 'Screens', 'Decoration', 'Plants and trees', 'Garden', 'Sound and games', 'Play and music', 'Computers and office machines', 'Heating and water', 'Heating and cooling', 'Personal care', 'Garden tools', 'Tools', 'Leads and chargers', 'Vehicles', 'Health and fitness']
const WORK = ['Office', 'Tables and desks', 'Seating', 'Storage', 'Computers and office machines', 'Screens', 'Shop', 'Café and bar', 'Catering', 'Kitchen', 'Kitchen appliances', 'Bathroom', 'School', 'Health and beauty', 'Health and fitness', 'Warehouse', 'Workshop', 'Plants and trees', 'Decoration', 'Lamps', 'Leads and chargers']
const WORKS = ['Warehouse', 'Workshop', 'Tools', 'Storage', 'Building site', 'Vehicles', 'Office', 'Tables and desks', 'Seating', 'Computers and office machines', 'Leads and chargers', 'Heating and water', 'Heating and cooling', 'Bathroom', 'Kitchen', 'Kitchen appliances', 'Catering']
const OUT = ['Garden', 'Plants and trees', 'Vehicles', 'Garden tools', 'Play and music', 'Building site', 'Lamps', 'Leads and chargers', 'Tools']
export const groupsFirst = (where: 'out' | 'domestic' | 'commercial' | 'industrial' | 'other'): readonly string[] => ({ out: [...OUT, ...HOME], domestic: HOME, commercial: WORK, industrial: WORKS, other: WORK })[where]
