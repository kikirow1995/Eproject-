// Design data used by the calculation engine.
//
// Values follow the tabulated data of BS 7671 (IET Wiring Regulations)
// Appendix 4 and Chapter 41, and conductor resistances as published in the IET
// On-Site Guide. They are provided as a design aid: the designer remains
// responsible for verifying every result against the current edition of the
// standard and manufacturers' data before relying on it.

import type { CableTypeId, Ocpd, RefMethod } from '../model/types'

export const STANDARD = 'BS 7671:2018+A4:2026'
export const STANDARD_LONG = 'BS 7671:2018+A4:2026 Requirements for Electrical Installations (IET Wiring Regulations, 18th Edition)'

export const SIZES = [1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300]

export interface RefMethodInfo {
  id: RefMethod
  label: string
  detail: string
}

export const REF_METHODS: RefMethodInfo[] = [
  { id: 'A', label: 'A — enclosed in conduit in an insulated wall', detail: 'Conduit or trunking in a thermally insulating wall, or cable directly in an insulated wall.' },
  { id: 'B', label: 'B — enclosed in conduit or trunking on a wall', detail: 'Surface or embedded conduit/trunking, cable ducting, building voids.' },
  { id: 'C', label: 'C — clipped direct', detail: 'Clipped direct to a surface, embedded directly in masonry or plaster.' },
  { id: 'D1', label: 'D1 — in ducts in the ground', detail: 'Cable drawn into a buried duct or conduit.' },
  { id: 'D2', label: 'D2 — direct in the ground', detail: 'Cable buried directly in the soil.' },
  { id: 'E', label: 'E — multicore in free air / on perforated tray', detail: 'Multicore cable in free air, on ladder, basket or perforated tray.' },
  { id: 'F', label: 'F — single-core touching in free air', detail: 'Single-core cables touching, in free air or on perforated tray/ladder.' },
  { id: 'G', label: 'G — single-core spaced in free air', detail: 'Single-core cables spaced at least one cable diameter apart in free air. Ratings are for the vertical arrangement, the lower of the two tabulated columns.' },
  { id: '100', label: '100 — above ceiling, insulation ≤ 100 mm', detail: 'Flat twin & earth above a plasterboard ceiling, covered by thermal insulation not exceeding 100 mm.' },
  { id: '101', label: '101 — above ceiling, insulation > 100 mm', detail: 'Flat twin & earth above a plasterboard ceiling, covered by thermal insulation exceeding 100 mm.' },
  { id: '102', label: '102 — in insulated stud wall, touching inner surface', detail: 'Flat twin & earth in a stud wall with thermal insulation, cable touching the inner wall surface.' },
  { id: '103', label: '103 — in insulated stud wall, not touching', detail: 'Flat twin & earth in a stud wall with thermal insulation, cable not touching the inner wall surface.' },
]
export const REF_METHOD = Object.fromEntries(REF_METHODS.map((m) => [m.id, m])) as Record<RefMethod, RefMethodInfo>

export interface CableType {
  id: CableTypeId
  label: string
  short: string
  spec: string
  table: string
  temp: 70 | 90
  /** k for a protective conductor incorporated in the cable (Table 54.3). */
  k: number
  methods: RefMethod[]
  sizes: number[]
  /** Standard cpc size for a given line conductor size, when fixed by the cable. */
  cpc?: Record<number, number>
  note?: string
}

const TE_CPC: Record<number, number> = { 1: 1, 1.5: 1, 2.5: 1.5, 4: 1.5, 6: 2.5, 10: 4, 16: 6 }

export const CABLE_TYPES: CableType[] = [
  {
    id: 'te',
    label: 'Flat twin & earth, 70 °C thermoplastic (6242Y)',
    short: 'T&E',
    spec: 'BS 6004',
    table: '4D5',
    temp: 70,
    k: 115,
    methods: ['C', '100', '101', '102', '103', 'A'],
    sizes: [1, 1.5, 2.5, 4, 6, 10, 16],
    cpc: TE_CPC,
  },
  {
    id: 'singles70',
    label: 'Single-core 70 °C thermoplastic (6491X) in conduit/trunking',
    short: 'Singles 70 °C',
    spec: 'BS EN 50525-2-31',
    table: '4D1A',
    temp: 70,
    k: 115,
    methods: ['A', 'B', 'C', 'F', 'G'],
    sizes: SIZES,
  },
  {
    id: 'singles90',
    label: 'Single-core 90 °C thermosetting LSZH (6491B)',
    short: 'Singles 90 °C',
    spec: 'BS EN 50525-3-41',
    table: '4E1A',
    temp: 90,
    k: 143,
    methods: ['A', 'B', 'C', 'F', 'G'],
    sizes: SIZES,
  },
  {
    id: 'multi70',
    label: 'Multicore 70 °C thermoplastic, non-armoured',
    short: 'Multicore 70 °C',
    spec: 'BS 6004 / BS EN 50525',
    table: '4D2A',
    temp: 70,
    k: 115,
    methods: ['A', 'B', 'C', 'E'],
    sizes: SIZES,
  },
  {
    id: 'multi90',
    label: 'Multicore 90 °C thermosetting, non-armoured',
    short: 'Multicore 90 °C',
    spec: 'BS 7211 / BS 5467',
    table: '4E2A',
    temp: 90,
    k: 143,
    methods: ['A', 'B', 'C', 'E'],
    sizes: SIZES,
  },
  {
    id: 'swa70',
    label: 'Armoured (SWA) 70 °C thermoplastic',
    short: 'SWA PVC',
    spec: 'BS 6346',
    table: '4D4A',
    temp: 70,
    k: 115,
    methods: ['C', 'E', 'D1', 'D2'],
    sizes: SIZES.slice(1),
  },
  {
    id: 'swa90',
    label: 'Armoured (SWA) 90 °C thermosetting XLPE',
    short: 'SWA XLPE',
    spec: 'BS 5467 / BS 6724',
    table: '4E4A',
    temp: 90,
    k: 143,
    methods: ['C', 'E', 'D1', 'D2'],
    sizes: SIZES.slice(1),
  },
  {
    id: 'fp',
    label: 'Fire-resistant screened cable (FP200-type)',
    short: 'FP',
    spec: 'BS 7629-1',
    table: '4D2A',
    temp: 70,
    k: 115,
    methods: ['C', 'B', 'E'],
    sizes: [1, 1.5, 2.5, 4],
    note: 'Rated as Table 4D2A; confirm against the manufacturer’s data.',
  },
  {
    id: 'flex',
    label: 'Flexible cord (3183Y, 3093Y heat-resistant)',
    short: 'Flex',
    spec: 'BS EN 50525',
    table: '4F3A',
    temp: 70,
    k: 115,
    methods: ['C', 'A', 'B', 'E'],
    sizes: [0.5, 0.75, 1, 1.5, 2.5, 4],
    note: 'Rated as Table 4F3A for a 60 °C cord.',
  },
]
export const CABLE_TYPE = Object.fromEntries(CABLE_TYPES.map((c) => [c.id, c])) as Record<CableTypeId, CableType>

type Col = number[]
const row = (sizes: number[], vals: Col) => Object.fromEntries(sizes.map((s, i) => [s, vals[i]])) as Record<number, number>

// Column keys: method + loaded conductors (2 = single-phase, 3 = three-phase).
const S = SIZES
const SA = SIZES.slice(1)
const S25 = SIZES.slice(7)
const TE = [1, 1.5, 2.5, 4, 6, 10, 16]

/** Tabulated current-carrying capacity It, amperes. */
export const CCC: Record<string, Record<string, Record<number, number>>> = {
  // Table 4D5 — flat twin & earth
  te: {
    '1002': row(TE, [13, 16, 21, 27, 34, 45, 57]),
    '1012': row(TE, [10.5, 13, 17, 22, 27, 36, 46]),
    '1022': row(TE, [13, 16, 21, 27, 35, 47, 63]),
    '1032': row(TE, [8, 10, 13.5, 17.5, 23.5, 32, 42.5]),
    C2: row(TE, [16, 20, 27, 37, 47, 64, 85]),
    A2: row(TE, [11.5, 14.5, 20, 26, 32, 44, 57]),
  },
  // Table 4D1A — single-core 70 °C
  singles70: {
    A2: row(S, [11, 14.5, 20, 26, 34, 46, 61, 80, 99, 119, 151, 182, 210, 240, 273, 321, 367]),
    A3: row(S, [10.5, 13.5, 18, 24, 31, 42, 56, 73, 89, 108, 136, 164, 188, 216, 245, 286, 328]),
    B2: row(S, [13.5, 17.5, 24, 32, 41, 57, 76, 101, 125, 151, 192, 232, 269, 300, 341, 400, 458]),
    B3: row(S, [12, 15.5, 21, 28, 36, 50, 68, 89, 110, 134, 171, 207, 239, 262, 296, 346, 394]),
    C2: row(S, [15.5, 20, 27, 37, 47, 65, 87, 114, 141, 182, 234, 284, 330, 381, 436, 515, 594]),
    C3: row(S, [14, 18, 25, 33, 43, 59, 79, 104, 129, 167, 214, 261, 303, 349, 400, 472, 545]),
    F2: row(S25, [126, 156, 191, 246, 300, 349, 404, 463, 549, 635]),
    F3: row(S25, [110, 137, 167, 216, 264, 308, 356, 409, 485, 561]),
    G2: row(S25, [130, 162, 197, 254, 311, 362, 419, 480, 569, 659]),
    G3: row(S25, [130, 162, 197, 254, 311, 362, 419, 480, 569, 659]),
  },
  // Table 4E1A — single-core 90 °C
  singles90: {
    A2: row(S, [14, 19, 26, 35, 45, 61, 81, 106, 131, 158, 200, 241, 278, 318, 362, 424, 486]),
    A3: row(S, [13, 17, 23, 31, 40, 54, 73, 95, 117, 141, 179, 216, 249, 285, 324, 380, 435]),
    B2: row(S, [17, 23, 31, 42, 54, 75, 100, 133, 164, 198, 253, 306, 354, 393, 449, 528, 603]),
    B3: row(S, [15, 20, 28, 37, 48, 66, 88, 117, 144, 175, 222, 269, 312, 342, 384, 450, 514]),
    C2: row(S, [19, 25, 34, 46, 59, 81, 109, 143, 176, 228, 293, 355, 413, 476, 545, 644, 743]),
    C3: row(S, [17.5, 23, 31, 41, 54, 74, 99, 130, 161, 209, 268, 326, 379, 436, 500, 590, 681]),
    F2: row(S25, [161, 200, 242, 310, 377, 437, 504, 575, 679, 783]),
    F3: row(S25, [135, 169, 207, 268, 328, 383, 444, 510, 607, 703]),
    G2: row(S25, [161, 201, 246, 318, 389, 454, 527, 605, 719, 833]),
    G3: row(S25, [161, 201, 246, 318, 389, 454, 527, 605, 719, 833]),
  },
  // Table 4D2A — multicore 70 °C
  multi70: {
    A2: row(S, [11, 14, 18.5, 25, 32, 43, 57, 75, 92, 110, 139, 167, 192, 219, 248, 291, 334]),
    A3: row(S, [10, 13, 17.5, 23, 29, 39, 52, 68, 83, 99, 125, 150, 172, 196, 223, 261, 298]),
    B2: row(S, [13, 16.5, 23, 30, 38, 52, 69, 90, 111, 133, 168, 201, 232, 258, 294, 344, 394]),
    B3: row(S, [11.5, 15, 20, 27, 34, 46, 62, 80, 99, 118, 149, 179, 206, 225, 255, 297, 339]),
    C2: row(S, [15, 19.5, 27, 36, 46, 63, 85, 112, 138, 168, 213, 258, 299, 344, 392, 461, 530]),
    C3: row(S, [13.5, 17.5, 24, 32, 41, 57, 76, 96, 119, 144, 184, 223, 259, 299, 341, 403, 464]),
    E2: row(S, [17, 22, 30, 40, 51, 70, 94, 119, 148, 180, 232, 282, 328, 379, 434, 514, 593]),
    E3: row(S, [14.5, 18.5, 25, 34, 43, 60, 80, 101, 126, 153, 196, 238, 276, 319, 364, 430, 497]),
  },
  // Table 4E2A — multicore 90 °C
  multi90: {
    A2: row(S, [14.5, 18.5, 25, 33, 42, 57, 76, 99, 121, 145, 183, 220, 253, 290, 329, 386, 442]),
    A3: row(S, [13, 16.5, 22, 30, 38, 51, 68, 89, 109, 130, 164, 197, 227, 259, 295, 346, 396]),
    B2: row(S, [17, 22, 30, 40, 51, 69, 91, 119, 146, 175, 221, 265, 305, 334, 384, 459, 532]),
    B3: row(S, [15, 19.5, 26, 35, 44, 60, 80, 105, 128, 154, 194, 233, 268, 300, 340, 398, 455]),
    C2: row(S, [19, 24, 33, 45, 58, 80, 107, 138, 171, 209, 269, 328, 382, 441, 506, 599, 693]),
    C3: row(S, [17, 22, 30, 40, 52, 71, 96, 119, 147, 179, 229, 278, 322, 371, 424, 500, 576]),
    E2: row(S, [21, 26, 36, 49, 63, 86, 115, 149, 185, 225, 289, 352, 410, 473, 542, 641, 741]),
    E3: row(S, [18, 23, 32, 42, 54, 75, 100, 127, 158, 192, 246, 298, 346, 399, 456, 538, 621]),
  },
  // Table 4D4A — armoured 70 °C
  swa70: {
    C2: row(SA, [21, 28, 38, 49, 67, 89, 118, 145, 175, 222, 269, 310, 356, 405, 476, 547]),
    C3: row(SA, [18, 25, 33, 42, 58, 77, 102, 125, 151, 192, 231, 267, 306, 348, 409, 469]),
    E2: row(SA, [22, 31, 41, 53, 72, 97, 128, 157, 190, 241, 291, 336, 386, 439, 516, 592]),
    E3: row(SA, [19, 26, 35, 45, 62, 83, 110, 135, 163, 207, 251, 290, 332, 378, 445, 510]),
    D12: row(SA, [22, 29, 37, 46, 60, 78, 99, 119, 140, 173, 204, 231, 261, 292, 336, 379]),
    D13: row(SA, [18, 24, 30, 38, 50, 64, 82, 98, 116, 143, 169, 192, 217, 243, 280, 316]),
  },
  // Table 4E4A — armoured 90 °C
  swa90: {
    C2: row(SA, [27, 36, 49, 62, 85, 110, 146, 180, 219, 279, 338, 392, 451, 515, 607, 698]),
    C3: row(SA, [23, 31, 42, 53, 73, 94, 124, 154, 187, 238, 289, 335, 386, 441, 520, 599]),
    E2: row(SA, [29, 39, 52, 66, 90, 115, 152, 188, 228, 291, 354, 410, 472, 539, 636, 732]),
    E3: row(SA, [25, 33, 44, 56, 78, 99, 131, 162, 197, 251, 304, 353, 406, 463, 546, 628]),
    D12: row(SA, [25, 33, 43, 53, 71, 91, 116, 139, 164, 203, 239, 271, 306, 343, 395, 446]),
    D13: row(SA, [21, 28, 36, 44, 58, 75, 96, 115, 135, 167, 197, 223, 251, 281, 324, 365]),
  },
}
// Table 4F3A — flexible cords; the rating is the same however the cord is run
const FLEX = [0.5, 0.75, 1, 1.5, 2.5, 4]
const FLEX2 = row(FLEX, [3, 6, 10, 16, 25, 32])
const FLEX3 = row(FLEX, [3, 6, 10, 16, 20, 25])
CCC.flex = { A2: FLEX2, B2: FLEX2, C2: FLEX2, E2: FLEX2, A3: FLEX3, B3: FLEX3, C3: FLEX3, E3: FLEX3 }
CCC.fp = { C2: CCC.multi70.C2, C3: CCC.multi70.C3, B2: CCC.multi70.B2, B3: CCC.multi70.B3, E2: CCC.multi70.E2, E3: CCC.multi70.E3 }
// A4:2026 splits Method D into D1 (ducted) and D2 (direct buried). D2 ratings
// are generally higher than D1; until the published D2 columns are entered the
// D1 values are applied to both, which errs on the side of a larger cable.
CCC.swa70.D22 = CCC.swa70.D12
CCC.swa70.D23 = CCC.swa70.D13
CCC.swa90.D22 = CCC.swa90.D12
CCC.swa90.D23 = CCC.swa90.D13

/** Voltage drop, mV per ampere per metre, at conductor operating temperature. */
export const VDROP: Record<string, { 1: Record<number, number>; 3: Record<number, number> }> = {
  t70: {
    1: row(S, [44, 29, 18, 11, 7.3, 4.4, 2.8, 1.75, 1.25, 0.94, 0.65, 0.5, 0.41, 0.34, 0.29, 0.24, 0.21]),
    3: row(S, [38, 25, 15, 9.5, 6.4, 3.8, 2.4, 1.5, 1.1, 0.81, 0.57, 0.43, 0.35, 0.29, 0.25, 0.21, 0.185]),
  },
  t90: {
    // from 25 mm² up these are the z column (r and x together): 25 mm² two-core is r 1.85, x 0.16, z 1.90
    1: row(S, [46, 31, 19, 12, 7.9, 4.7, 2.9, 1.9, 1.35, 1.0, 0.69, 0.52, 0.42, 0.35, 0.29, 0.24, 0.21]),
    3: row(S, [40, 27, 16, 10, 6.8, 4.0, 2.5, 1.65, 1.15, 0.87, 0.6, 0.45, 0.37, 0.3, 0.26, 0.21, 0.185]),
  },
  // Single-core cables enclosed in conduit/trunking (higher reactance)
  s70: {
    1: row(S, [44, 29, 18, 11, 7.3, 4.4, 2.8, 1.8, 1.3, 1.0, 0.72, 0.56, 0.47, 0.41, 0.37, 0.33, 0.31]),
    3: row(S, [38, 25, 15, 9.5, 6.4, 3.8, 2.4, 1.55, 1.1, 0.85, 0.61, 0.48, 0.41, 0.36, 0.32, 0.29, 0.27]),
  },
  s90: {
    1: row(S, [46, 31, 19, 12, 7.9, 4.7, 2.9, 1.9, 1.35, 1.05, 0.75, 0.58, 0.48, 0.43, 0.37, 0.33, 0.31]),
    3: row(S, [40, 27, 16, 10, 6.8, 4.0, 2.5, 1.65, 1.15, 0.9, 0.65, 0.5, 0.42, 0.37, 0.33, 0.29, 0.28]),
  },
}
// Table 4F3B — flexible cords
VDROP.flex = { 1: row(FLEX, [93, 62, 46, 32, 19, 12]), 3: row(FLEX, [80, 54, 40, 27, 16, 10]) }
const VD_KEY: Record<CableTypeId, string> = {
  flex: 'flex',
  te: 't70',
  multi70: 't70',
  swa70: 't70',
  fp: 't70',
  multi90: 't90',
  swa90: 't90',
  singles70: 's70',
  singles90: 's90',
}

/** Conductor resistance at 20 °C, mΩ/m (copper). */
export const R20: Record<number, number> = {
  0.5: 39,
  0.75: 26,
  1: 18.1,
  1.5: 12.1,
  2.5: 7.41,
  4: 4.61,
  6: 3.08,
  10: 1.83,
  16: 1.15,
  25: 0.727,
  35: 0.524,
  50: 0.387,
  70: 0.268,
  95: 0.193,
  120: 0.153,
  150: 0.124,
  185: 0.0991,
  240: 0.0754,
  300: 0.0601,
}

/** Multiplier from 20 °C to conductor operating temperature. */
export const tempFactor = (temp: 70 | 90) => (temp === 90 ? 1.28 : 1.2)

/** Correction for measuring at an ambient other than 20 °C. */
export function ambientResistanceFactor(tempC: number): number {
  return 1 + 0.004 * (tempC - 20)
}

// ───────────────────────── Rating factors ─────────────────────────

/** Table 4B1 — ambient air temperature. */
const CA: Record<70 | 90, [number, number][]> = {
  70: [[25, 1.03], [30, 1.0], [35, 0.94], [40, 0.87], [45, 0.79], [50, 0.71], [55, 0.61], [60, 0.5]],
  90: [[25, 1.02], [30, 1.0], [35, 0.96], [40, 0.91], [45, 0.87], [50, 0.82], [55, 0.76], [60, 0.71], [65, 0.65], [70, 0.58], [75, 0.5], [80, 0.41]],
}
/** Table 4B2 — ground temperature (buried cables). */
const CA_GROUND: Record<70 | 90, [number, number][]> = {
  70: [[10, 1.1], [15, 1.05], [20, 1.0], [25, 0.95], [30, 0.89], [35, 0.84], [40, 0.77], [45, 0.71], [50, 0.63]],
  90: [[10, 1.07], [15, 1.04], [20, 1.0], [25, 0.96], [30, 0.93], [35, 0.89], [40, 0.85], [45, 0.8], [50, 0.76]],
}

function stepUp(table: [number, number][], x: number): number {
  for (const [t, f] of table) if (x <= t) return f
  return table[table.length - 1][1]
}

export function factorCa(temp: 70 | 90, ambient: number, buried = false): number {
  return stepUp(buried ? CA_GROUND[temp] : CA[temp], ambient)
}

/** Table 4C1 — grouping. */
const CG_BUNCHED: [number, number][] = [[1, 1], [2, 0.8], [3, 0.7], [4, 0.65], [5, 0.6], [6, 0.57], [7, 0.54], [8, 0.52], [9, 0.5], [12, 0.45], [16, 0.41], [20, 0.38]]
const CG_SINGLE_LAYER: [number, number][] = [[1, 1], [2, 0.85], [3, 0.79], [4, 0.75], [5, 0.73], [6, 0.72], [7, 0.72], [8, 0.71], [9, 0.7]]
const CG_TRAY: [number, number][] = [[1, 1], [2, 0.88], [3, 0.82], [4, 0.77], [5, 0.75], [6, 0.73], [7, 0.73], [8, 0.72], [9, 0.72]]
const CG_BURIED_DUCT: [number, number][] = [[1, 1], [2, 0.85], [3, 0.75], [4, 0.7], [5, 0.65], [6, 0.6]]
const CG_BURIED_DIRECT: [number, number][] = [[1, 1], [2, 0.75], [3, 0.65], [4, 0.6], [5, 0.55], [6, 0.5]]

export function factorCg(method: RefMethod, n: number): number {
  if (n <= 1) return 1
  const t =
    method === 'C' ? CG_SINGLE_LAYER : method === 'E' || method === 'F' || method === 'G' ? CG_TRAY : method === 'D1' ? CG_BURIED_DUCT : method === 'D2' ? CG_BURIED_DIRECT : CG_BUNCHED
  return stepUp(t, n)
}

/** Table 52.2 — cable surrounded by thermal insulation over a length. */
export function factorCi(mm: number): number {
  if (mm <= 0) return 1
  if (mm <= 50) return 0.88
  if (mm <= 100) return 0.78
  if (mm <= 200) return 0.63
  if (mm <= 400) return 0.51
  return 0.5
}

/** Semi-enclosed (rewireable) fuse factor, Regulation 433.1.202. */
export const CF_BS3036 = 0.725
/** Cables in the ground, whose ratings are for 20 °C soil: the device may be no more than this much of the cable's rating (433.1.203). */
export const CC_BURIED = 0.9

/** The smallest live conductor a ring final may be wired in with these cables, mm² (433.1.204). */
export const MIN_RING = 2.5
/** The smallest for a power circuit in fixed wiring, mm² (Table 52.3). Lighting may be 1 mm². */
export const MIN_POWER = 1.5

export function tabulatedIt(cable: CableTypeId, method: RefMethod, csa: number, phases: 1 | 3): number | undefined {
  const t = CCC[cable]
  if (!t) return undefined
  const key = `${method}${phases === 3 ? 3 : 2}`
  return t[key]?.[csa]
}

export function mvPerAm(cable: CableTypeId, csa: number, phases: 1 | 3): number | undefined {
  return VDROP[VD_KEY[cable]]?.[phases]?.[csa]
}

// ───────────────────────── Protective devices ─────────────────────────

type Curve = Ocpd['curve']
const LETTERS: readonly Curve[] = ['B', 'C', 'D']

/** `curves`: what a breaker may be marked with, for how fast it trips. The older two are last: BS 7671 has no figures for them any more, but they are still there to be tested. */
export const OCPD_TYPES: { id: Ocpd['type']; label: string; bs: string; ratings: number[]; curves?: readonly Curve[]; fuse?: true }[] = [
  { id: 'MCB', label: 'Circuit-breaker (MCB)', bs: 'BS EN 60898', ratings: [6, 10, 16, 20, 25, 32, 40, 45, 50, 63, 80, 100, 125], curves: LETTERS },
  { id: 'RCBO', label: 'RCBO', bs: 'BS EN 61009', ratings: [6, 10, 16, 20, 25, 32, 40, 45, 50, 63], curves: LETTERS },
  { id: 'MCCB', label: 'Moulded-case circuit-breaker', bs: 'BS EN 60947-2', ratings: [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400] },
  { id: 'BS88-2', label: 'Fuse BS 88-2 (gG)', bs: 'BS 88-2', ratings: [2, 4, 6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200], fuse: true },
  { id: 'BS88-3', label: 'Fuse BS 88-3 (cartridge)', bs: 'BS 88-3', ratings: [5, 16, 20, 32, 45, 63, 80, 100], fuse: true },
  { id: 'BS3036', label: 'Fuse BS 3036 (rewireable)', bs: 'BS 3036', ratings: [5, 15, 20, 30, 45, 60, 100], fuse: true },
  { id: 'BS1362', label: 'Fuse BS 1362 (plug/FCU)', bs: 'BS 1362', ratings: [3, 13], fuse: true },
  { id: 'BS3871', label: 'Older breaker BS 3871', bs: 'BS 3871', ratings: [5, 6, 10, 15, 16, 20, 25, 30, 32, 40, 45, 50, 60, 63, 80, 100], curves: ['1', '2', '3', '4'] },
  { id: 'BS1361', label: 'Older fuse BS 1361 (cartridge)', bs: 'BS 1361', ratings: [5, 15, 20, 30, 45, 60, 80, 100], fuse: true },
]
export const OCPD_TYPE = Object.fromEntries(OCPD_TYPES.map((o) => [o.id, o])) as Record<Ocpd['type'], (typeof OCPD_TYPES)[number]>

/** The breaking capacity each kind of device usually has, kA: to start from, until the one on the device is typed in. 0 where there is no usual one: it is on the front of an older breaker, as M3, M6 or M9. */
export const KA_USUAL: Record<Ocpd['type'], number> = { MCB: 6, RCBO: 6, MCCB: 25, 'BS88-2': 80, 'BS88-3': 31.5, BS3036: 2, BS1362: 6, BS3871: 0, BS1361: 16.5 }

/** The older breaker nearest to each of the new ones, and the other way about. */
const NEAREST: Record<Curve, Curve> = { B: '2', C: '3', D: '4', '1': 'B', '2': 'B', '3': 'C', '4': 'D' }
/** How fast a breaker trips, as this kind of device is marked for it. */
export const curveFor = (type: Ocpd['type'], curve: Curve): Curve => (OCPD_TYPE[type].curves?.includes(curve) === false ? NEAREST[curve] : curve)

/** What a device is marked with: B32, or 30 A for a fuse, or type 2 32 A for an older breaker. */
export const ratedAs = (o: Pick<Ocpd, 'type' | 'curve' | 'rating'>): string => (o.type === 'BS3871' ? `type ${o.curve} ${o.rating} A` : OCPD_TYPE[o.type].curves ? `${o.curve}${o.rating}` : `${o.rating} A`)

/** The same with the kind of device it is: RCBO B32, BS 3036 30 A. */
export const deviceShort = (o: Pick<Ocpd, 'type' | 'curve' | 'rating'>): string => `${/^BS/.test(o.type) ? OCPD_TYPE[o.type].bs : o.type} ${ratedAs(o)}`

/** How far one rating is from another, as a share of it: 30 is nearer to 32 than 45 is. */
const apart = (a: number, b: number) => Math.abs(Math.log(a / b))

/**
 * Change the kind, rating or curve of a device. The figures that went with the
 * old one — the breaking capacity it usually has, a maker's maximum Zs — do not
 * stay behind on the new one.
 */
export function setDevice(o: Ocpd, to: Partial<Pick<Ocpd, 'type' | 'curve' | 'rating'>>) {
  if (to.type && to.type !== o.type) {
    if (o.ka === KA_USUAL[o.type]) o.ka = KA_USUAL[to.type]
    const has = OCPD_TYPE[to.type].ratings
    if (!has.includes(o.rating)) o.rating = has.reduce((a, q) => (apart(q, o.rating) < apart(a, o.rating) ? q : a))
  }
  if (Object.entries(to).some(([k, v]) => v !== o[k as 'rating'])) delete o.maxZs
  Object.assign(o, to)
  o.curve = curveFor(o.type, o.curve)
}

/** Nominal voltage factor Cmin applied to maximum Zs values. */
export const CMIN = 0.95

// Maximum earth fault loop impedance, Ω, for fuses (Tables 41.2 and 41.4).
const ZS_FUSE: Record<string, { 0.4: Record<number, number>; 5: Record<number, number> }> = {
  'BS88-2': {
    0.4: { 2: 33.1, 4: 15.6, 6: 7.8, 10: 4.65, 16: 2.43, 20: 1.68, 25: 1.29, 32: 0.99, 40: 0.75, 50: 0.57, 63: 0.44 },
    5: { 2: 44, 4: 21, 6: 12, 10: 6.8, 16: 4.0, 20: 2.8, 25: 2.2, 32: 1.7, 40: 1.3, 50: 0.99, 63: 0.78, 80: 0.55, 100: 0.42, 125: 0.32, 160: 0.27, 200: 0.18 },
  },
  'BS88-3': {
    0.4: { 5: 9.93, 16: 2.3, 20: 1.93, 32: 0.91 },
    5: { 5: 14.6, 16: 3.9, 20: 3.2, 32: 1.6, 45: 1.0, 63: 0.68, 80: 0.51, 100: 0.38 },
  },
  BS3036: {
    0.4: { 5: 9.1, 15: 2.43, 20: 1.68, 30: 1.04, 45: 0.56 },
    5: { 5: 16.8, 15: 5.08, 20: 3.64, 30: 2.51, 45: 1.51, 60: 1.07, 100: 0.51 },
  },
  BS1362: {
    0.4: { 3: 15.6, 13: 2.3 },
    5: { 3: 22, 13: 3.64 },
  },
  // no longer in the tables: the last figures that were, × Cmin. For 60 A and over there is only the maker's
  BS1361: {
    0.4: { 5: 9.93, 15: 3.12, 20: 1.61, 30: 1.09 },
    5: { 5: 15.6, 15: 4.75, 20: 2.66, 30: 1.75, 45: 0.91 },
  },
}

/** The most it may take to trip a breaker at once, × its rating. Type 4 is not here: it may be anything from 10 to 50. */
const MCB_MULT: Partial<Record<Curve, number>> = { B: 5, C: 10, D: 20, '1': 4, '2': 7, '3': 10 }
/** A type D breaker is only held to its instantaneous trip (20 × In) for 0.4 s: within 5 s it opens at 10 × In (Table 41.3). */
const MCB_MULT_D_5S = 10

/**
 * Maximum Zs for the device at conductor operating temperature
 * (Tables 41.2–41.4, Cmin = 0.95). Where they say nothing — an MCCB, an older
 * type 4 — it is the maker's figure, if that has been typed in.
 */
export function maxZs(o: Ocpd, time: 0.4 | 5, u0 = 230): number | undefined {
  if (OCPD_TYPE[o.type].curves) {
    const mult = o.curve === 'D' && time === 5 ? MCB_MULT_D_5S : MCB_MULT[o.curve]
    return mult ? Math.round(((u0 * CMIN) / (mult * o.rating)) * 100) / 100 : o.maxZs || undefined
  }
  const t = ZS_FUSE[o.type]
  if (!t) return o.maxZs || undefined
  const z = t[time][o.rating]
  return z === undefined ? o.maxZs || undefined : Math.round(z * (u0 / 230) * 100) / 100
}

/** The tables have nothing for it in this time, or in either: its maker's figure is the only one there is. */
export const noZs = (o: Omit<Ocpd, 'ka'>, time?: 0.4 | 5): boolean => (time ? [time] : ([0.4, 5] as const)).every((t) => maxZs({ ...o, ka: 0, maxZs: undefined }, t) === undefined)

/** Table 41.5 — maximum Zs for RCD fault protection (50 V touch voltage). */
export function maxZsRcd(idnMa: number): number {
  return Math.round(50 / (idnMa / 1000))
}

/** Rule-of-thumb limit for a reading taken at ambient temperature. */
export const MEASURED_ZS_FACTOR = 0.8

/** Minimum protective conductor size by the adiabatic equation (543.1.3). */
export function adiabaticCsa(faultA: number, seconds: number, k: number): number {
  return Math.sqrt(faultA * faultA * seconds) / k
}

/**
 * The smallest earth a circuit-breaker protects at a given earth fault current,
 * mm². A breaker clears a big fault in about half a cycle, and what it lets
 * through is capped by its energy-limiting class: the sizes below are the usual
 * ones for class 3 breakers up to 40 A. Whichever of the two is less onerous
 * holds. It is also held to the 0.1 s a breaker may take at the bottom of its
 * instantaneous range.
 */
export function breakerCpc(o: Ocpd, faultA: number, k: number): number {
  const trip = MCB_MULT[o.curve]! * o.rating
  const slow = adiabaticCsa(trip, 0.1, k)
  const fast = adiabaticCsa(faultA, 0.01, k)
  const small = o.rating <= 16
  const capped = o.curve === 'D' || o.rating > 40 ? undefined : faultA <= 3000 ? (small && o.curve === 'B' ? 1 : 1.5) : faultA <= 6000 ? 2.5 : undefined
  return Math.max(slow, capped === undefined ? fast : Math.min(fast, capped))
}

/** Table 54.7 — minimum cpc size relative to the line conductor. */
export function table547(csa: number): number {
  if (csa <= 16) return csa
  if (csa <= 35) return 16
  return csa / 2
}

export const RCD_MAX_MS = 300
/** The same for a time-delayed (type S) RCD. */
export const RCD_S_MAX_MS = 500
export const IR_MIN_MOHM = 1

// ───────────────────────── Judging a reading ─────────────────────────

/** The top of a low-resistance tester's range, Ω: anything over it is an open circuit. */
export const OPEN_OHMS = 1999
export const isOpen = (m: number | undefined) => m !== undefined && (!isFinite(m) || m > OPEN_OHMS)

/** How far a reading may be from what the cable lengths give before it means something: a quarter, and never less than what the leads could be. */
const slack = (exp: number) => Math.max(0.05, exp * 0.25)
/** A reading well above what the cable lengths predict. */
export const high = (meas: number | undefined, exp: number) => meas !== undefined && (!isFinite(meas) || meas - exp > slack(exp))
/** A reading well below it. */
export const low = (meas: number | undefined, exp: number) => meas !== undefined && isFinite(meas) && exp - meas > slack(exp)
/** Two readings as good as the same. */
export const close = (meas: number, exp: number) => !high(meas, exp) && !low(meas, exp)

/** What a reading is of: a resistance, insulation, or how long an RCD took. */
export type ReadingKind = 'ohm' | 'ir' | 'ms'
/** Kept for insulation over what the tester reads to; written out as ">999". */
export const IR_TOP = 999

/** A reading as it is written down, with what is off the end of the tester's scale shown as that. */
export function readingText(kind: ReadingKind, v: number | undefined, dp?: number): string {
  if (v === undefined) return ''
  if (kind === 'ir' ? v >= IR_TOP : isOpen(v)) return kind === 'ir' ? `>${IR_TOP}` : `>${OPEN_OHMS}`
  return kind === 'ohm' ? v.toFixed(dp ?? 2) : String(Number(v.toFixed(dp ?? (kind === 'ir' ? 2 : 0))))
}

/** A comma that marks off the thousands: "1,000". */
export const THOUSANDS = /^(\D*[1-9]\d{0,2}),(\d{3})(?=\D*$)/
/** An insulation reading without it. Nothing else that is measured comes to thousands, so in any other box a comma is a point. */
export const plainIr = (typed: string): string => typed.replace(THOUSANDS, '$1$2')

/**
 * What was typed in a reading box: a number, the letters the tester shows when
 * it is off the end of its scale, or a word in place of a reading. Undefined
 * for an empty box, null while it cannot be made out.
 */
export function parseReading(kind: ReadingKind, typed: string): number | 'N/A' | 'LIM' | undefined | null {
  const s = (kind === 'ir' ? plainIr(typed) : typed).trim().toUpperCase().replace(',', '.').replace(/\s*(M?[Ω\u2126]|M?OHMS?|MS)$/, '').trim()
  if (!s) return undefined
  if (/^N\.?\/?A\.?$/.test(s)) return 'N/A'
  if (/^LIM(ITATION)?$/.test(s)) return 'LIM'
  const over = kind === 'ir' ? IR_TOP : OPEN_OHMS + 1
  if (/^(O\.?L|O\/L|O\.?C|O\/C|OPEN|∞|INF|NO TRIP)$/.test(s)) return over
  const more = /^[>≥+]\s*(\d+(?:\.\d*)?)$/.exec(s) ?? /^(\d+(?:\.\d*)?)\s*\+$/.exec(s)
  if (more) {
    const n = Number(more[1])
    // insulation over what the tester goes up to: the figure it goes up to is what is known
    if (kind === 'ir') return Math.min(n, IR_TOP)
    if (kind === 'ms') return Math.min(n + 1, over)
    // still being typed, until it is plainly the top of a range
    return n >= 100 ? over : null
  }
  if (!/^\d*\.?\d*$/.test(s) || s === '.') return null
  const n = Number(s)
  return isFinite(n) ? n : null
}

/** The length of a cable from what a conductor, or two of them in series, reads end to end at 20 °C, metres. */
export const lengthFrom = (ohms: number, ...sizes: number[]): number => (ohms * 1000) / sizes.reduce((s, z) => s + (R20[z] ?? 0), 0)

/** Appendix 4, Section 6.4 — permitted voltage drop for public LV supplies. */
export const VD_LIMIT = { lighting: 3, other: 5 }
