import type { AssetCategory, CableTypeId, CircuitKind, Ocpd, RefMethod, RoomType, WallFinish } from './types'

export type Mount = 'wall' | 'ceiling' | 'floor'
export type PointGroup = 'Power' | 'Lighting' | 'Control' | 'Fire & safety' | 'Data & ELV' | 'Equipment' | 'Site & outdoors'

export interface PointKind {
  id: string
  label: string
  short: string
  group: PointGroup
  mount: Mount
  /** Default mounting height, metres. For ceiling items this is ignored. */
  h: number
  /** Assumed connected load, watts (used for load estimates). */
  watts: number
  /** A switch/control device connected by a switch drop rather than a feed. */
  control?: boolean
  /** How tall it stands, for things that are a column or post in their own right, metres. */
  tall?: number
}

export const POINT_KINDS: PointKind[] = [
  // Power
  { id: 'socket1', label: 'Socket-outlet, 1 gang', short: 'S1', group: 'Power', mount: 'wall', h: 0.45, watts: 500 },
  { id: 'socket2', label: 'Socket-outlet, 2 gang', short: 'S2', group: 'Power', mount: 'wall', h: 0.45, watts: 1000 },
  { id: 'socket-floor', label: 'Floor socket', short: 'FS', group: 'Power', mount: 'floor', h: 0, watts: 500 },
  { id: 'fcu', label: 'Fused connection unit (switched)', short: 'FCU', group: 'Power', mount: 'wall', h: 1.2, watts: 500 },
  { id: 'fcu-unsw', label: 'Fused connection unit (unswitched)', short: 'FCU', group: 'Power', mount: 'wall', h: 0.45, watts: 500 },
  { id: 'dp-switch', label: '20 A double-pole switch', short: 'DP', group: 'Power', mount: 'wall', h: 1.2, watts: 3000 },
  { id: 'cooker-switch', label: 'Cooker control unit', short: 'CCU', group: 'Power', mount: 'wall', h: 1.2, watts: 0 },
  { id: 'cooker-outlet', label: 'Cooker connection outlet', short: 'CO', group: 'Power', mount: 'wall', h: 0.5, watts: 9000 },
  { id: 'isolator', label: 'Rotary isolator', short: 'ISO', group: 'Power', mount: 'wall', h: 1.4, watts: 0 },
  { id: 'shaver', label: 'Shaver supply unit', short: 'SH', group: 'Power', mount: 'wall', h: 1.4, watts: 20 },
  { id: 'commando', label: 'Industrial socket (BS EN 60309)', short: 'IND', group: 'Power', mount: 'wall', h: 1.2, watts: 3000 },
  { id: 'jb', label: 'Junction box', short: 'JB', group: 'Power', mount: 'ceiling', h: 2.4, watts: 0 },
  { id: 'flex-outlet', label: 'Flex outlet plate', short: 'FO', group: 'Power', mount: 'wall', h: 0.45, watts: 500 },
  // Lighting
  { id: 'light', label: 'Ceiling light / pendant', short: 'L', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 60 },
  { id: 'downlight', label: 'Downlight', short: 'DL', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 8 },
  { id: 'batten', label: 'LED batten / linear', short: 'B', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 40 },
  { id: 'wall-light', label: 'Wall light', short: 'WL', group: 'Lighting', mount: 'wall', h: 1.8, watts: 40 },
  { id: 'outside-light', label: 'Outside light', short: 'OL', group: 'Lighting', mount: 'wall', h: 2.2, watts: 30 },
  { id: 'floodlight', label: 'Floodlight', short: 'FL', group: 'Lighting', mount: 'wall', h: 2.6, watts: 50 },
  { id: 'ceiling-fan', label: 'Ceiling fan', short: 'CF', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 60 },
  { id: 'ceiling-fan-light', label: 'Ceiling fan with light', short: 'CFL', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 80 },
  { id: 'emergency-light', label: 'Emergency luminaire', short: 'EM', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 8 },
  { id: 'exit-sign', label: 'Illuminated exit sign', short: 'EX', group: 'Lighting', mount: 'wall', h: 2.2, watts: 8 },
  // Control
  { id: 'switch1', label: 'Light switch, 1 gang', short: 'SW', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true },
  { id: 'switch2', label: 'Light switch, 2 gang', short: 'SW2', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true },
  { id: 'switch3', label: 'Light switch, 3 gang', short: 'SW3', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true },
  { id: 'switch-2way', label: 'Two-way switch', short: '2W', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true },
  { id: 'dimmer', label: 'Dimmer switch', short: 'DIM', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true },
  { id: 'pull-cord', label: 'Pull-cord switch', short: 'PC', group: 'Control', mount: 'ceiling', h: 2.4, watts: 0, control: true },
  { id: 'pir', label: 'PIR / presence detector', short: 'PIR', group: 'Control', mount: 'ceiling', h: 2.4, watts: 1, control: true },
  { id: 'fan-control', label: 'Ceiling fan speed controller', short: 'FS', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true },
  { id: 'fan-isolator', label: '3-pole switch (fan isolator)', short: '3P', group: 'Control', mount: 'wall', h: 2.1, watts: 0, control: true },
  { id: 'thermostat', label: 'Thermostat', short: 'T', group: 'Control', mount: 'wall', h: 1.5, watts: 1, control: true },
  { id: 'timer', label: 'Timer / programmer', short: 'TM', group: 'Control', mount: 'wall', h: 1.5, watts: 2, control: true },
  { id: 'contactor', label: 'Contactor', short: 'K', group: 'Control', mount: 'wall', h: 1.6, watts: 5, control: true },
  // Fire & safety
  { id: 'smoke', label: 'Smoke alarm / detector', short: 'SD', group: 'Fire & safety', mount: 'ceiling', h: 2.4, watts: 2 },
  { id: 'heat', label: 'Heat alarm / detector', short: 'HD', group: 'Fire & safety', mount: 'ceiling', h: 2.4, watts: 2 },
  { id: 'co', label: 'Carbon monoxide alarm', short: 'CO', group: 'Fire & safety', mount: 'wall', h: 1.8, watts: 2 },
  { id: 'call-point', label: 'Manual call point', short: 'MCP', group: 'Fire & safety', mount: 'wall', h: 1.4, watts: 1 },
  { id: 'sounder', label: 'Sounder / beacon', short: 'SND', group: 'Fire & safety', mount: 'wall', h: 2.2, watts: 3 },
  // Data & ELV
  { id: 'data', label: 'Data outlet', short: 'D', group: 'Data & ELV', mount: 'wall', h: 0.45, watts: 0 },
  { id: 'tv', label: 'TV / coax outlet', short: 'TV', group: 'Data & ELV', mount: 'wall', h: 0.45, watts: 0 },
  { id: 'cctv', label: 'CCTV camera', short: 'CAM', group: 'Data & ELV', mount: 'wall', h: 2.6, watts: 8 },
  { id: 'wap', label: 'Wireless access point', short: 'AP', group: 'Data & ELV', mount: 'ceiling', h: 2.4, watts: 15 },
  { id: 'doorbell', label: 'Door bell / entry', short: 'DB', group: 'Data & ELV', mount: 'wall', h: 1.3, watts: 2 },
  { id: 'keypad', label: 'Alarm keypad', short: 'KP', group: 'Data & ELV', mount: 'wall', h: 1.4, watts: 2 },
  // Equipment
  { id: 'shower', label: 'Electric shower', short: 'SHW', group: 'Equipment', mount: 'wall', h: 1.8, watts: 9500 },
  { id: 'immersion', label: 'Immersion heater', short: 'IH', group: 'Equipment', mount: 'wall', h: 1.0, watts: 3000 },
  { id: 'ev', label: 'EV charge point', short: 'EV', group: 'Equipment', mount: 'wall', h: 1.2, watts: 7400 },
  { id: 'extractor', label: 'Extractor fan', short: 'FAN', group: 'Equipment', mount: 'wall', h: 2.1, watts: 20 },
  { id: 'heater', label: 'Electric heater', short: 'HTR', group: 'Equipment', mount: 'wall', h: 0.3, watts: 2000 },
  { id: 'towel-rail', label: 'Towel rail', short: 'TR', group: 'Equipment', mount: 'wall', h: 0.8, watts: 250 },
  { id: 'boiler', label: 'Boiler supply', short: 'BLR', group: 'Equipment', mount: 'wall', h: 1.4, watts: 150 },
  { id: 'hob', label: 'Hob / oven', short: 'HOB', group: 'Equipment', mount: 'wall', h: 0.9, watts: 7000 },
  { id: 'motor', label: 'Motor', short: 'M', group: 'Equipment', mount: 'floor', h: 0.3, watts: 2200 },
  { id: 'inverter', label: 'PV inverter', short: 'INV', group: 'Equipment', mount: 'wall', h: 1.4, watts: 3680 },
  { id: 'battery', label: 'Battery storage', short: 'BAT', group: 'Equipment', mount: 'wall', h: 0.8, watts: 3680 },
  { id: 'heat-pump', label: 'Heat pump', short: 'HP', group: 'Equipment', mount: 'floor', h: 0.3, watts: 3500 },
  // Site & outdoors: things that stand on their own, wired at the base
  { id: 'lamp-post', label: 'Lighting column (lamp post)', short: 'LC', group: 'Site & outdoors', mount: 'floor', h: 0.6, watts: 60, tall: 6 },
  { id: 'bollard-light', label: 'Bollard light', short: 'BL', group: 'Site & outdoors', mount: 'floor', h: 0.3, watts: 15, tall: 1 },
  { id: 'flood-mast', label: 'Floodlight mast', short: 'FM', group: 'Site & outdoors', mount: 'floor', h: 0.6, watts: 400, tall: 8 },
  { id: 'sign-light', label: 'Illuminated sign', short: 'SGN', group: 'Site & outdoors', mount: 'floor', h: 0.5, watts: 60, tall: 2.5 },
  { id: 'cctv-column', label: 'CCTV column', short: 'CAM', group: 'Site & outdoors', mount: 'floor', h: 0.6, watts: 20, tall: 5 },
  { id: 'ev-post', label: 'EV charge post', short: 'EV', group: 'Site & outdoors', mount: 'floor', h: 1, watts: 7400, tall: 1.4 },
  { id: 'hook-up', label: 'Hook-up / socket pedestal', short: 'HU', group: 'Site & outdoors', mount: 'floor', h: 0.7, watts: 3000, tall: 0.9 },
  { id: 'gate-motor', label: 'Gate or barrier operator', short: 'GT', group: 'Site & outdoors', mount: 'floor', h: 0.4, watts: 500, tall: 1.1 },
  { id: 'pump', label: 'Pump / pumping station', short: 'PS', group: 'Site & outdoors', mount: 'floor', h: 0.5, watts: 2200, tall: 0.9 },
  // the garden
  { id: 'spike-light', label: 'Garden spike light', short: 'SP', group: 'Site & outdoors', mount: 'floor', h: 0.2, watts: 5, tall: 0.45 },
  { id: 'post-lantern', label: 'Garden lamp post', short: 'GL', group: 'Site & outdoors', mount: 'floor', h: 0.4, watts: 15, tall: 2.1 },
  { id: 'deck-light', label: 'Deck or ground light', short: 'DK', group: 'Site & outdoors', mount: 'floor', h: 0, watts: 2, tall: 0.03 },
  { id: 'socket-out', label: 'Outdoor socket (weatherproof)', short: 'OS', group: 'Power', mount: 'wall', h: 0.5, watts: 1000 },
  { id: 'pond-pump', label: 'Pond pump or water feature', short: 'PP', group: 'Site & outdoors', mount: 'floor', h: 0.1, watts: 60, tall: 0.25 },
]

/** The outdoor items offered first when working on the site grounds. */
export const SITE_KINDS: { id: string; name: string }[] = [
  { id: 'lamp-post', name: 'Lamp post' },
  { id: 'bollard-light', name: 'Bollard light' },
  { id: 'flood-mast', name: 'Floodlight mast' },
  { id: 'sign-light', name: 'Lit sign' },
  { id: 'ev-post', name: 'EV charge post' },
  { id: 'hook-up', name: 'Socket pedestal' },
  { id: 'gate-motor', name: 'Gate or barrier' },
  { id: 'cctv-column', name: 'CCTV column' },
  { id: 'pump', name: 'Pump' },
]

/** What is fitted most often in a garden. */
export const GARDEN_KINDS: { id: string; name: string }[] = [
  { id: 'spike-light', name: 'Spike light' },
  { id: 'post-lantern', name: 'Garden lamp post' },
  { id: 'bollard-light', name: 'Bollard light' },
  { id: 'deck-light', name: 'Deck light' },
  { id: 'outside-light', name: 'Wall light' },
  { id: 'floodlight', name: 'Floodlight' },
  { id: 'hook-up', name: 'Socket pedestal' },
  { id: 'socket-out', name: 'Outdoor socket' },
  { id: 'pond-pump', name: 'Pond pump' },
  { id: 'ev-post', name: 'EV charge post' },
  { id: 'gate-motor', name: 'Gate' },
]

export const POINT_KIND: Record<string, PointKind> = Object.fromEntries(POINT_KINDS.map((k) => [k.id, k]))
const SITE_LIGHTS = new Set(['lamp-post', 'bollard-light', 'flood-mast', 'sign-light', 'spike-light', 'post-lantern', 'deck-light'])
/** Something that gives light, indoors or out. */
export const isLuminaire = (kind: string) => SITE_LIGHTS.has(kind) || (POINT_KIND[kind]?.group === 'Lighting' && kind !== 'ceiling-fan')
export const POINT_GROUPS: PointGroup[] = ['Power', 'Lighting', 'Control', 'Fire & safety', 'Data & ELV', 'Equipment', 'Site & outdoors']

export function pointKind(id: string): PointKind {
  return POINT_KIND[id] ?? { id, label: id, short: '?', group: 'Power', mount: 'wall', h: 1, watts: 0 }
}

/** Radius a ceiling fan's blades sweep, metres: the common 52-inch one. */
export const FAN_SWEEP = 0.66

/** The items most often fitted, in plain words, for the quick-pick tray. */
export const QUICK_KINDS: { id: string; name: string }[] = [
  { id: 'socket2', name: 'Double socket' },
  { id: 'socket1', name: 'Single socket' },
  { id: 'light', name: 'Ceiling light' },
  { id: 'downlight', name: 'Downlight' },
  { id: 'switch1', name: 'Light switch' },
  { id: 'switch-2way', name: 'Two-way switch' },
  { id: 'fcu', name: 'Fused spur' },
  { id: 'cooker-switch', name: 'Cooker switch' },
  { id: 'smoke', name: 'Smoke alarm' },
  { id: 'outside-light', name: 'Outside light' },
  { id: 'extractor', name: 'Extractor fan' },
  { id: 'ceiling-fan', name: 'Ceiling fan' },
  { id: 'ceiling-fan-light', name: 'Ceiling fan with light' },
  { id: 'shower', name: 'Electric shower' },
  { id: 'ev', name: 'EV charger' },
]
const QUICK_NAME: Record<string, string> = Object.fromEntries([...GARDEN_KINDS, ...QUICK_KINDS, ...SITE_KINDS].map((k) => [k.id, k.name]))

/** A short everyday name for an item. */
export const kindName = (id: string): string => QUICK_NAME[id] ?? pointKind(id).label

export const ROOM_TYPES: { id: RoomType; label: string; color: string; open?: boolean }[] = [
  { id: 'living', label: 'Living room', color: '#c9b79a' },
  { id: 'kitchen', label: 'Kitchen', color: '#b8c4c9' },
  { id: 'dining', label: 'Dining room', color: '#cdbfa6' },
  { id: 'bedroom', label: 'Bedroom', color: '#bcc2d6' },
  { id: 'bathroom', label: 'Bathroom', color: '#a9cdd3' },
  { id: 'wc', label: 'WC / cloakroom', color: '#a9cdd3' },
  { id: 'hall', label: 'Hall', color: '#c9c3b6' },
  { id: 'landing', label: 'Landing', color: '#c9c3b6' },
  { id: 'utility', label: 'Utility', color: '#b9c6bd' },
  { id: 'garage', label: 'Garage', color: '#a7a9ad' },
  { id: 'office', label: 'Office', color: '#b7c3cf' },
  { id: 'plant', label: 'Plant room', color: '#a5aab3' },
  { id: 'store', label: 'Store', color: '#b5b0a8' },
  { id: 'corridor', label: 'Corridor', color: '#c4c4c0' },
  { id: 'stairs', label: 'Stairs', color: '#bdb6aa' },
  { id: 'loft', label: 'Loft', color: '#b9ad98' },
  { id: 'commercial', label: 'Commercial space', color: '#bcc7cc' },
  { id: 'outdoor', label: 'Outdoor area', color: '#8fb58a', open: true },
  { id: 'other', label: 'Other', color: '#bfbfbf' },
]
/** What the outside walls of a building can be faced with. */
export const WALL_FINISHES: { id: WallFinish; label: string; color: string }[] = [
  { id: 'brick', label: 'Brick', color: '#b06a4f' },
  { id: 'render', label: 'Render', color: '#e8e2d4' },
  { id: 'stone', label: 'Stone', color: '#b3ab9b' },
  { id: 'timber', label: 'Timber cladding', color: '#8c6b4a' },
  { id: 'metal', label: 'Metal cladding', color: '#75818f' },
]
export const WALL_FINISH = Object.fromEntries(WALL_FINISHES.map((f) => [f.id, f])) as Record<WallFinish, (typeof WALL_FINISHES)[number]>

export const ROOM_TYPE = Object.fromEntries(ROOM_TYPES.map((r) => [r.id, r])) as Record<RoomType, (typeof ROOM_TYPES)[number]>

export const ASSET_CATEGORIES: { id: AssetCategory; label: string; color: string }[] = [
  { id: 'distribution', label: 'Distribution', color: '#94a3b8' },
  { id: 'fire', label: 'Fire detection & alarm', color: '#ef4444' },
  { id: 'emergency', label: 'Emergency lighting', color: '#22c55e' },
  { id: 'hvac', label: 'Heating & ventilation', color: '#f97316' },
  { id: 'plant', label: 'Plant & machinery', color: '#a78bfa' },
  { id: 'ev', label: 'EV charging', color: '#10b981' },
  { id: 'renewables', label: 'Solar & storage', color: '#eab308' },
  { id: 'security', label: 'Security & access', color: '#6366f1' },
  { id: 'it', label: 'IT & comms', color: '#0ea5e9' },
  { id: 'appliance', label: 'Appliances (PAT)', color: '#ec4899' },
  { id: 'lighting', label: 'Lighting', color: '#facc15' },
  { id: 'other', label: 'Other', color: '#9ca3af' },
]
export const ASSET_CATEGORY = Object.fromEntries(ASSET_CATEGORIES.map((c) => [c.id, c])) as Record<
  AssetCategory,
  (typeof ASSET_CATEGORIES)[number]
>

/** Distinct, colour-blind-aware circuit colours. */
export const CIRCUIT_COLORS = [
  '#f59e0b',
  '#38bdf8',
  '#f43f5e',
  '#22c55e',
  '#a78bfa',
  '#fb7185',
  '#14b8a6',
  '#eab308',
  '#60a5fa',
  '#f97316',
  '#84cc16',
  '#e879f9',
  '#2dd4bf',
  '#fca5a5',
  '#93c5fd',
  '#fde047',
]

export interface CircuitTemplate {
  id: string
  label: string
  kind: CircuitKind
  ocpd: Ocpd
  rcd: boolean
  cable: CableTypeId
  csa: number
  cpc: number
  method: RefMethod
  ib?: number
  /** Suggested accessory to place first. */
  point: string
}

const mcb = (rating: number, curve: 'B' | 'C' | 'D' = 'B'): Ocpd => ({ type: 'RCBO', curve, rating, ka: 6 })

export const CIRCUIT_TEMPLATES: CircuitTemplate[] = [
  { id: 'ring', label: 'Ring final — sockets, 32 A', kind: 'ring', ocpd: mcb(32), rcd: true, cable: 'te', csa: 2.5, cpc: 1.5, method: 'C', point: 'socket2' },
  { id: 'radial20', label: 'Radial — sockets, 20 A', kind: 'radial', ocpd: mcb(20), rcd: true, cable: 'te', csa: 2.5, cpc: 1.5, method: 'C', point: 'socket2' },
  { id: 'radial32', label: 'Radial — sockets, 32 A', kind: 'radial', ocpd: mcb(32), rcd: true, cable: 'te', csa: 4, cpc: 1.5, method: 'C', point: 'socket2' },
  { id: 'lights', label: 'Lighting, 6 A', kind: 'lighting', ocpd: mcb(6), rcd: true, cable: 'te', csa: 1.5, cpc: 1, method: '100', point: 'light' },
  { id: 'lights10', label: 'Lighting, 10 A', kind: 'lighting', ocpd: mcb(10), rcd: true, cable: 'te', csa: 1.5, cpc: 1, method: '100', point: 'downlight' },
  { id: 'cooker', label: 'Cooker, 32 A', kind: 'cooker', ocpd: mcb(32), rcd: true, cable: 'te', csa: 6, cpc: 2.5, method: 'C', point: 'cooker-switch' },
  { id: 'shower', label: 'Electric shower, 40 A', kind: 'shower', ocpd: mcb(40), rcd: true, cable: 'te', csa: 10, cpc: 4, method: 'C', ib: 40, point: 'shower' },
  { id: 'immersion', label: 'Immersion heater, 16 A', kind: 'immersion', ocpd: mcb(16), rcd: true, cable: 'te', csa: 2.5, cpc: 1.5, method: 'C', ib: 13, point: 'dp-switch' },
  { id: 'smoke', label: 'Smoke & heat alarms, 6 A', kind: 'fire', ocpd: mcb(6), rcd: true, cable: 'te', csa: 1.5, cpc: 1, method: '100', point: 'smoke' },
  { id: 'heating', label: 'Heating / boiler, 16 A', kind: 'heating', ocpd: mcb(16), rcd: true, cable: 'te', csa: 2.5, cpc: 1.5, method: 'C', ib: 3, point: 'fcu' },
  { id: 'ev', label: 'EV charge point, 32 A', kind: 'ev', ocpd: mcb(32), rcd: true, cable: 'swa90', csa: 6, cpc: 6, method: 'C', ib: 32, point: 'ev' },
  { id: 'submain', label: 'Sub-main / distribution, 63 A', kind: 'distribution', ocpd: { type: 'BS88-2', curve: 'B', rating: 63, ka: 80 }, rcd: false, cable: 'swa90', csa: 16, cpc: 16, method: 'C', ib: 50, point: 'isolator' },
  { id: 'motor', label: 'Motor / plant, 16 A type C', kind: 'motor', ocpd: { type: 'MCB', curve: 'C', rating: 16, ka: 10 }, rcd: false, cable: 'swa90', csa: 2.5, cpc: 2.5, method: 'C', ib: 10, point: 'isolator' },
  { id: 'emergency', label: 'Emergency lighting, 6 A', kind: 'lighting', ocpd: mcb(6), rcd: true, cable: 'fp', csa: 1.5, cpc: 1.5, method: 'C', point: 'emergency-light' },
  { id: 'outside', label: 'Outside lighting, 6 A', kind: 'lighting', ocpd: mcb(6), rcd: true, cable: 'te', csa: 1.5, cpc: 1, method: 'C', point: 'outside-light' },
  { id: 'garden', label: 'Garden lighting — buried SWA, 6 A', kind: 'lighting', ocpd: mcb(6), rcd: true, cable: 'swa90', csa: 1.5, cpc: 1.5, method: 'D2', point: 'spike-light' },
  { id: 'garden-power', label: 'Garden power — buried SWA, 16 A', kind: 'radial', ocpd: mcb(16), rcd: true, cable: 'swa90', csa: 2.5, cpc: 2.5, method: 'D2', ib: 10, point: 'hook-up' },
  { id: 'street', label: 'Street and site lighting, 16 A', kind: 'radial', ocpd: { type: 'RCBO', curve: 'C', rating: 16, ka: 10 }, rcd: true, cable: 'swa90', csa: 6, cpc: 6, method: 'D2', ib: 6, point: 'lamp-post' },
  { id: 'site-power', label: 'Site power — buried SWA, 32 A', kind: 'radial', ocpd: { type: 'RCBO', curve: 'C', rating: 32, ka: 10 }, rcd: true, cable: 'swa90', csa: 6, cpc: 6, method: 'D2', ib: 16, point: 'hook-up' },
]

export const CIRCUIT_KIND_LABEL: Record<CircuitKind, string> = {
  ring: 'Ring final',
  radial: 'Radial',
  lighting: 'Lighting',
  cooker: 'Cooker',
  shower: 'Shower',
  immersion: 'Immersion',
  heating: 'Heating',
  ev: 'EV charging',
  fire: 'Fire / smoke',
  distribution: 'Distribution',
  motor: 'Motor',
  other: 'Other',
}
