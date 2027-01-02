// Everything on the app's own shelf: the furniture, the equipment and the finishes that come with it, a file to each family.
//
// To add a family, write a file of it beside this one, as seating.ts is, and put a line for it at the foot of this one. In that file:
// - An `id` is a plain name of its own ('office-chair'), and is for ever. Jobs and customers' copies go by it: it is never changed, never
//   used again for something else, and never taken out. One that is to look different keeps its id, and its `v` goes up by one.
// - `w`, `d` and `ht` are what its shapes come to. shelf.test.ts measures them, and says what they ought to be.
// - Its letters are one to four capitals that no other family has. All that plugs in is numbered under APP.
// - `solid` is for what nobody would step over or push past: a wardrobe, racking, a bed, a van. A chair is not, or a furnished room
//   could not be walked through. `top` is for what other things are stood on.
// - Then look at it: `picture` and `above` in look3.ts show it from the front and from above.
//
// Only lines.ts brings this file in, and writes down every list of things that it finds here. The built app has what is written there, and
// nothing of this: whoever wants a thing has it from library.ts (`shelfNow`, `libOf`).

export { SEATING } from './seating'
export { TABLES } from './tables'
export { SCREENS } from './screens'
export { LOUNGE } from './lounge'
export { DINING } from './dining'
export { BEDROOM } from './bedroom'
export { STORAGE } from './storage'
export { KITCHEN } from './kitchen'
export { BATHROOM } from './bathroom'
export { SERVICES } from './services'
export { DECOR } from './decor'
export { OFFICE } from './office'
export { SHOP } from './shop'
export { BAR } from './bar'
export { SCHOOL } from './school'
export { HEALTH } from './health'
export { WAREHOUSE } from './warehouse'
export { WORKSHOP } from './workshop'
export { GARDEN } from './garden'
export { PLANTING } from './planting'
export { VEHICLES } from './vehicles'
export { COOKING } from './cooking'
export { LAUNDRY } from './laundry'
export { CLIMATE } from './climate'
export { CARE } from './care'
export { SOUND } from './sound'
export { COMPUTERS } from './computers'
export { LAMPS } from './lamps'
export { TOOLS } from './tools'
export { CATERING } from './catering'
export { CLINIC } from './clinic'
export { GARDENTOOLS } from './gardentools'
export { LEADS } from './leads'
export { STRUCTURE } from './structure'
export { SURFACES } from '../surfaceList'
export { BUILDING } from './parts'
