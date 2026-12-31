import type { AssetCategory, Board, CableTypeId, CircuitKind, Ocpd, RefMethod, RoomType, WallFinish } from './types'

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
  /** What it is called day to day, where the label is longer than anybody would say. */
  name?: string
  /** Other things people call it, for finding it. */
  also?: string
  /** The kind it looks like in 3D, for one with no shape of its own there. */
  like?: string
  /** The type of asset it goes on the register of a site as, where a record of it is worth keeping. */
  asset?: string
}

export const POINT_KINDS: PointKind[] = [
  // Power
  { id: 'socket1', label: 'Socket-outlet, 1 gang', short: 'S1', group: 'Power', mount: 'wall', h: 0.45, watts: 500, also: 'single 13a plug point outlet switched' },
  { id: 'socket2', label: 'Socket-outlet, 2 gang', short: 'S2', group: 'Power', mount: 'wall', h: 0.45, watts: 1000, also: 'double twin 13a plug point outlet switched' },
  { id: 'socket-usb', label: 'Socket-outlet, 2 gang with USB', name: 'USB socket', short: 'USB', group: 'Power', mount: 'wall', h: 0.45, watts: 1000, like: 'socket2', also: 'double twin 13a plug phone charger type c' },
  { id: 'socket-appliance', label: 'Appliance socket, unswitched', name: 'Appliance socket', short: 'SA', group: 'Power', mount: 'wall', h: 0.45, watts: 2000, like: 'socket1', also: 'washing machine dishwasher fridge freezer tumble dryer oven microwave under worktop single 13a plug point outlet' },
  { id: 'socket-floor', label: 'Floor socket', short: 'FS', group: 'Power', mount: 'floor', h: 0, watts: 500, also: 'floor box plug office' },
  { id: 'socket-out', label: 'Outdoor socket (weatherproof)', short: 'OS', group: 'Power', mount: 'wall', h: 0.5, watts: 1000, also: 'outside socket ip66 plug garden double' },
  { id: 'fcu', label: 'Fused connection unit (switched)', short: 'FCU', group: 'Power', mount: 'wall', h: 1.2, watts: 500, also: 'fused spur switched spur 13a 3a sfcu macerator shower pump alarm blinds' },
  { id: 'fcu-unsw', label: 'Fused connection unit (unswitched)', short: 'UFS', group: 'Power', mount: 'wall', h: 0.45, watts: 500, also: 'fused spur unswitched spur 13a 3a fcu ufcu' },
  { id: 'dp-switch', label: '20 A double-pole switch', short: 'DP', group: 'Power', mount: 'wall', h: 1.2, watts: 3000, also: '20a switch water heater immersion appliance dp' },
  { id: 'grid-switch', label: 'Grid switch for kitchen appliances', name: 'Grid switch', short: 'GS', group: 'Power', mount: 'wall', h: 1.2, watts: 0, like: 'cooker-switch', also: 'appliance switch washing machine dishwasher fridge freezer hood waste disposal worktop plate 20a' },
  { id: 'cooker-switch', label: 'Cooker control unit', short: 'CCU', group: 'Power', mount: 'wall', h: 1.2, watts: 0, also: 'cooker point 45a 50a oven hob range' },
  { id: 'cooker-outlet', label: 'Cooker connection outlet', short: 'COP', group: 'Power', mount: 'wall', h: 0.5, watts: 9000, also: 'cooker point plate oven hob range 45a' },
  { id: 'pull-cord-45', label: '45 A pull-cord switch', short: '45A', group: 'Power', mount: 'ceiling', h: 2.4, watts: 0, like: 'pull-cord', also: 'shower switch isolator 50a pull cord bathroom double pole' },
  { id: 'isolator', label: 'Rotary isolator', short: 'ISO', group: 'Power', mount: 'wall', h: 1.4, watts: 0, also: 'switch disconnector local hot tub changeover' },
  { id: 'shaver', label: 'Shaver supply unit', short: 'SH', group: 'Power', mount: 'wall', h: 1.4, watts: 20, also: 'shaver point socket toothbrush bathroom' },
  { id: 'commando', label: 'Industrial socket (BS EN 60309)', short: 'IND', group: 'Power', mount: 'wall', h: 1.2, watts: 3000, also: 'commando 16a 32a 63a 125a cee plug blue red' },
  { id: 'jb', label: 'Junction box', short: 'JB', group: 'Power', mount: 'ceiling', h: 2.4, watts: 0, also: 'joint box connection box' },
  { id: 'flex-outlet', label: 'Flex outlet plate', short: 'FO', group: 'Power', mount: 'wall', h: 0.45, watts: 500, also: 'cable outlet washing machine dishwasher fridge appliance fan heater' },
  { id: 'earth-bar', label: 'Main earth terminal', name: 'Earth terminal', short: 'MET', group: 'Power', mount: 'wall', h: 1.4, watts: 0, like: 'cooker-switch', also: 'earth bar earthing block main earth' },
  { id: 'bond', label: 'Bonding connection (gas, water, steel)', name: 'Bonding point', short: 'BC', group: 'Power', mount: 'wall', h: 0.45, watts: 0, like: 'flex-outlet', also: 'earth bonding clamp main bond supplementary pipe oil' },
  { id: 'earth-rod', label: 'Earth rod', short: 'ER', group: 'Power', mount: 'floor', h: 0.1, watts: 0, tall: 0.12, like: 'pond-pump', asset: 'earth-pit', also: 'earth electrode spike pit tt earthing' },
  // Lighting
  { id: 'light', label: 'Ceiling light / pendant', short: 'L', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 60, also: 'pendant lamp ceiling rose batten holder chandelier track' },
  { id: 'downlight', label: 'Downlight', short: 'DL', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 8, also: 'spotlight spot spots recessed downlighter led' },
  { id: 'batten', label: 'LED batten / linear', short: 'B', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 40, also: 'strip light striplight fluorescent tube tubes garage' },
  { id: 'panel-light', label: 'LED panel, 600 × 600', name: 'LED panel', short: 'LP', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 36, like: 'batten', also: 'office light suspended ceiling tile recessed modular' },
  { id: 'high-bay', label: 'High bay light', short: 'HB', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 150, like: 'light', also: 'warehouse factory workshop low bay unit' },
  { id: 'strip-light', label: 'LED strip', short: 'LS', group: 'Lighting', mount: 'wall', h: 1.35, watts: 15, like: 'wall-light', also: 'strip light under cupboard cabinet tape plinth coving kitchen' },
  { id: 'wall-light', label: 'Wall light', short: 'WL', group: 'Lighting', mount: 'wall', h: 1.8, watts: 40, also: 'wall lamp uplighter picture mirror bracket' },
  { id: 'bulkhead', label: 'Bulkhead light', short: 'BH', group: 'Lighting', mount: 'wall', h: 2.1, watts: 15, like: 'outside-light', also: 'outdoor porch stairwell garage' },
  { id: 'outside-light', label: 'Outside light', short: 'OL', group: 'Lighting', mount: 'wall', h: 2.2, watts: 30, also: 'outdoor light porch lantern security front door' },
  { id: 'floodlight', label: 'Floodlight', short: 'FL', group: 'Lighting', mount: 'wall', h: 2.6, watts: 50, also: 'flood security light outdoor' },
  { id: 'ceiling-fan', label: 'Ceiling fan', short: 'CF', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 60, also: 'fan cooling' },
  { id: 'ceiling-fan-light', label: 'Ceiling fan with light', short: 'CFL', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 80, also: 'fan cooling' },
  { id: 'emergency-light', label: 'Emergency luminaire', short: 'EM', group: 'Lighting', mount: 'ceiling', h: 2.4, watts: 8, also: 'escape maintained twin spot 3 hour' },
  { id: 'exit-sign', label: 'Illuminated exit sign', short: 'EX', group: 'Lighting', mount: 'wall', h: 2.2, watts: 8, also: 'fire exit running man escape emergency' },
  // Control
  { id: 'switch1', label: 'Light switch, 1 gang', short: 'SW', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true, also: 'single one way 1 way 10a' },
  { id: 'switch2', label: 'Light switch, 2 gang', short: 'SW2', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true, also: 'double 2 gang twin' },
  { id: 'switch3', label: 'Light switch, 3 gang', short: 'SW3', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true, also: 'triple' },
  { id: 'switch4', label: 'Light switch, 4 gang', short: 'SW4', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true, like: 'switch3', also: 'quad four' },
  { id: 'switch-2way', label: 'Two-way switch', short: '2W', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true, also: '2 way stairs landing hall light switch' },
  { id: 'switch-int', label: 'Intermediate switch', short: 'INT', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true, like: 'switch-2way', also: '3 way three way crossover stairs landing hall light switch' },
  { id: 'dimmer', label: 'Dimmer switch', short: 'DIM', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true, also: 'dim light' },
  { id: 'pull-cord', label: 'Pull-cord switch', short: 'PC', group: 'Control', mount: 'ceiling', h: 2.4, watts: 0, control: true, also: 'bathroom cord ceiling light switch' },
  { id: 'pir', label: 'PIR / presence detector', short: 'PIR', group: 'Control', mount: 'ceiling', h: 2.4, watts: 1, control: true, also: 'sensor motion movement occupancy automatic light' },
  { id: 'photocell', label: 'Dusk-to-dawn sensor (photocell)', name: 'Photocell', short: 'PEC', group: 'Control', mount: 'wall', h: 2.2, watts: 1, control: true, like: 'flex-outlet', also: 'light sensor daylight outside automatic' },
  { id: 'fan-control', label: 'Ceiling fan speed controller', short: 'FSC', group: 'Control', mount: 'wall', h: 1.2, watts: 0, control: true, also: 'ceiling fan regulator speed' },
  { id: 'fan-isolator', label: '3-pole switch (fan isolator)', short: '3P', group: 'Control', mount: 'wall', h: 2.1, watts: 0, control: true, also: 'three pole triple pole extractor bathroom' },
  { id: 'thermostat', label: 'Thermostat', short: 'T', group: 'Control', mount: 'wall', h: 1.5, watts: 1, control: true, also: 'room stat heating control' },
  { id: 'ufh-stat', label: 'Underfloor heating thermostat', name: 'Floor heating stat', short: 'UFT', group: 'Control', mount: 'wall', h: 1.4, watts: 1, control: true, like: 'thermostat', also: 'ufh stat floor sensor control' },
  { id: 'cylinder-stat', label: 'Cylinder thermostat', name: 'Cylinder stat', short: 'CYL', group: 'Control', mount: 'wall', h: 0.6, watts: 0, control: true, like: 'thermostat', also: 'hot water tank stat heating' },
  { id: 'timer', label: 'Timer / programmer', short: 'TM', group: 'Control', mount: 'wall', h: 1.5, watts: 2, control: true, also: 'time clock time switch heating control boost' },
  { id: 'contactor', label: 'Contactor', short: 'K', group: 'Control', mount: 'wall', h: 1.6, watts: 5, control: true, also: 'relay' },
  // Fire & safety
  { id: 'smoke', label: 'Smoke alarm / detector', short: 'SD', group: 'Fire & safety', mount: 'ceiling', h: 2.4, watts: 2, also: 'fire alarm optical detector smokes' },
  { id: 'heat', label: 'Heat alarm / detector', short: 'HD', group: 'Fire & safety', mount: 'ceiling', h: 2.4, watts: 2, also: 'fire alarm kitchen garage detector' },
  { id: 'co', label: 'Carbon monoxide alarm', short: 'CO', group: 'Fire & safety', mount: 'wall', h: 1.8, watts: 2, also: 'gas boiler fumes detector' },
  { id: 'call-point', label: 'Manual call point', short: 'MCP', group: 'Fire & safety', mount: 'wall', h: 1.4, watts: 1, also: 'break glass breakglass fire alarm' },
  { id: 'sounder', label: 'Sounder / beacon', short: 'SND', group: 'Fire & safety', mount: 'wall', h: 2.2, watts: 3, also: 'siren bell strobe fire alarm' },
  { id: 'fire-panel', label: 'Fire alarm panel', short: 'FAP', group: 'Fire & safety', mount: 'wall', h: 1.5, watts: 50, like: 'boiler', asset: 'fire-panel', also: 'control panel zone' },
  // Data & ELV
  { id: 'data', label: 'Data outlet', short: 'D', group: 'Data & ELV', mount: 'wall', h: 0.45, watts: 0, also: 'network ethernet rj45 cat5 cat6 internet broadband computer lan' },
  { id: 'tv', label: 'TV / coax outlet', short: 'TV', group: 'Data & ELV', mount: 'wall', h: 0.45, watts: 0, also: 'telly television aerial' },
  { id: 'satellite', label: 'Satellite outlet', short: 'SAT', group: 'Data & ELV', mount: 'wall', h: 0.45, watts: 0, like: 'tv', also: 'dish telly television f connector freesat' },
  { id: 'hdmi', label: 'HDMI outlet', short: 'HDMI', group: 'Data & ELV', mount: 'wall', h: 0.45, watts: 0, like: 'data', also: 'telly television projector screen' },
  { id: 'phone', label: 'Telephone outlet', name: 'Phone socket', short: 'TEL', group: 'Data & ELV', mount: 'wall', h: 0.45, watts: 0, like: 'data', also: 'phone point master socket landline broadband' },
  { id: 'speaker', label: 'Speaker', short: 'SPK', group: 'Data & ELV', mount: 'ceiling', h: 2.4, watts: 0, like: 'smoke', also: 'music sound audio ceiling' },
  { id: 'data-cabinet', label: 'Data cabinet', short: 'CAB', group: 'Data & ELV', mount: 'wall', h: 1.8, watts: 200, like: 'battery', asset: 'comms-rack', also: 'rack comms network patch panel switch server router' },
  { id: 'cctv', label: 'CCTV camera', short: 'CAM', group: 'Data & ELV', mount: 'wall', h: 2.6, watts: 8, also: 'camera security' },
  { id: 'wap', label: 'Wireless access point', short: 'AP', group: 'Data & ELV', mount: 'ceiling', h: 2.4, watts: 15, also: 'wifi wi-fi internet router hotspot' },
  { id: 'doorbell', label: 'Door bell / entry', short: 'BEL', group: 'Data & ELV', mount: 'wall', h: 1.3, watts: 2, also: 'door bell chime intercom bell push video' },
  { id: 'keypad', label: 'Alarm keypad', short: 'KP', group: 'Data & ELV', mount: 'wall', h: 1.4, watts: 2, also: 'burglar intruder code' },
  { id: 'alarm-panel', label: 'Intruder alarm panel', short: 'ALM', group: 'Data & ELV', mount: 'wall', h: 1.5, watts: 15, like: 'boiler', asset: 'access-panel', also: 'burglar alarm security control panel' },
  { id: 'alarm-pir', label: 'Alarm movement detector', name: 'Alarm PIR', short: 'IR', group: 'Data & ELV', mount: 'wall', h: 2.2, watts: 0, like: 'flex-outlet', also: 'pir sensor motion burglar intruder security' },
  { id: 'door-contact', label: 'Door or window contact', name: 'Door contact', short: 'DC', group: 'Data & ELV', mount: 'wall', h: 2, watts: 0, like: 'flex-outlet', also: 'reed magnetic alarm burglar intruder security sensor' },
  { id: 'bell-box', label: 'Alarm bell box', name: 'Bell box', short: 'BB', group: 'Data & ELV', mount: 'wall', h: 2.6, watts: 0, like: 'boiler', also: 'siren sounder outside burglar intruder security' },
  // Equipment
  { id: 'shower', label: 'Electric shower', short: 'SHW', group: 'Equipment', mount: 'wall', h: 1.8, watts: 9500, also: '8.5kw 9.5kw 10.5kw' },
  { id: 'immersion', label: 'Immersion heater', short: 'IH', group: 'Equipment', mount: 'wall', h: 1.0, watts: 3000, also: 'hot water cylinder tank' },
  { id: 'water-heater', label: 'Instant water heater', name: 'Water heater', short: 'WH', group: 'Equipment', mount: 'wall', h: 0.5, watts: 3000, like: 'immersion', also: 'under sink hot water hand wash instantaneous boiling tap' },
  { id: 'ev', label: 'EV charge point', short: 'EV', group: 'Equipment', mount: 'wall', h: 1.2, watts: 7400, also: 'car charger electric vehicle charging' },
  { id: 'extractor', label: 'Extractor fan', short: 'FAN', group: 'Equipment', mount: 'wall', h: 2.1, watts: 20, also: 'vent ventilation bathroom kitchen toilet loo piv mvhr' },
  { id: 'cooker-hood', label: 'Cooker hood', short: 'CH', group: 'Equipment', mount: 'wall', h: 1.7, watts: 200, like: 'heater', also: 'extractor fan kitchen canopy hob' },
  { id: 'hand-dryer', label: 'Hand dryer', short: 'DRY', group: 'Equipment', mount: 'wall', h: 1.2, watts: 1600, like: 'boiler', also: 'drier toilet washroom' },
  { id: 'heater', label: 'Electric heater', short: 'HTR', group: 'Equipment', mount: 'wall', h: 0.3, watts: 2000, also: 'radiator panel storage night plinth convector fan' },
  { id: 'towel-rail', label: 'Towel rail', short: 'TR', group: 'Equipment', mount: 'wall', h: 0.8, watts: 250, also: 'towel radiator bathroom heated' },
  { id: 'ufh', label: 'Underfloor heating mat', name: 'Underfloor heating', short: 'UFH', group: 'Equipment', mount: 'floor', h: 0, watts: 800, like: 'socket-floor', also: 'electric floor heating cable warm' },
  { id: 'air-con', label: 'Air conditioning unit', name: 'Air conditioning', short: 'A/C', group: 'Equipment', mount: 'wall', h: 2.2, watts: 1500, like: 'heater', asset: 'ahu', also: 'air con aircon cooling split' },
  { id: 'boiler', label: 'Boiler supply', short: 'BLR', group: 'Equipment', mount: 'wall', h: 1.4, watts: 150, also: 'combi gas oil central heating' },
  { id: 'wiring-centre', label: 'Heating wiring centre', name: 'Wiring centre', short: 'WRC', group: 'Equipment', mount: 'wall', h: 1.4, watts: 5, like: 'cooker-switch', also: 'heating control box s plan y plan junction' },
  { id: 'motor-valve', label: 'Motorised valve', short: 'MV', group: 'Equipment', mount: 'wall', h: 0.6, watts: 5, like: 'flex-outlet', also: 'zone valve two port three port heating s plan y plan' },
  { id: 'heating-pump', label: 'Heating pump', short: 'PMP', group: 'Equipment', mount: 'wall', h: 0.6, watts: 50, like: 'flex-outlet', also: 'circulator central heating' },
  { id: 'hob', label: 'Hob / oven', short: 'HOB', group: 'Equipment', mount: 'wall', h: 0.9, watts: 7000, also: 'cooker induction ceramic range' },
  { id: 'motor', label: 'Motor', short: 'M', group: 'Equipment', mount: 'floor', h: 0.3, watts: 2200, also: 'machine three phase' },
  { id: 'inverter', label: 'PV inverter', short: 'INV', group: 'Equipment', mount: 'wall', h: 1.4, watts: 3680, also: 'solar panels' },
  { id: 'pv-isolator', label: 'Solar isolator (AC or DC)', name: 'Solar isolator', short: 'PV', group: 'Equipment', mount: 'wall', h: 1.4, watts: 0, like: 'isolator', also: 'pv panels ac dc switch disconnector' },
  { id: 'battery', label: 'Battery storage', short: 'BAT', group: 'Equipment', mount: 'wall', h: 0.8, watts: 3680, also: 'solar store' },
  { id: 'heat-pump', label: 'Heat pump', short: 'HP', group: 'Equipment', mount: 'floor', h: 0.3, watts: 3500, also: 'air source ground source ashp heating' },
  // Site & outdoors: things that stand on their own, wired at the base
  { id: 'lamp-post', label: 'Lighting column (lamp post)', short: 'LC', group: 'Site & outdoors', mount: 'floor', h: 0.6, watts: 60, tall: 6, also: 'street light column' },
  { id: 'bollard-light', label: 'Bollard light', short: 'BL', group: 'Site & outdoors', mount: 'floor', h: 0.3, watts: 15, tall: 1, also: 'path post light' },
  { id: 'flood-mast', label: 'Floodlight mast', short: 'FM', group: 'Site & outdoors', mount: 'floor', h: 0.6, watts: 400, tall: 8, also: 'tower light' },
  { id: 'sign-light', label: 'Illuminated sign', short: 'SGN', group: 'Site & outdoors', mount: 'floor', h: 0.5, watts: 60, tall: 2.5, also: 'shop sign' },
  { id: 'cctv-column', label: 'CCTV column', short: 'CCM', group: 'Site & outdoors', mount: 'floor', h: 0.6, watts: 20, tall: 5, also: 'camera security pole' },
  { id: 'ev-post', label: 'EV charge post', short: 'EVP', group: 'Site & outdoors', mount: 'floor', h: 1, watts: 7400, tall: 1.4, also: 'car charger electric vehicle charging' },
  { id: 'hook-up', label: 'Hook-up / socket pedestal', short: 'HU', group: 'Site & outdoors', mount: 'floor', h: 0.7, watts: 3000, tall: 0.9, also: 'caravan camping pitch bollard socket' },
  { id: 'gate-motor', label: 'Gate or barrier operator', short: 'GT', group: 'Site & outdoors', mount: 'floor', h: 0.4, watts: 500, tall: 1.1, also: 'gates garage door roller shutter access' },
  { id: 'pump', label: 'Pump / pumping station', short: 'PS', group: 'Site & outdoors', mount: 'floor', h: 0.5, watts: 2200, tall: 0.9, also: 'sewage drainage water' },
  // the garden
  { id: 'spike-light', label: 'Garden spike light', short: 'SP', group: 'Site & outdoors', mount: 'floor', h: 0.2, watts: 5, tall: 0.45, also: 'spotlight border' },
  { id: 'post-lantern', label: 'Garden lamp post', short: 'GL', group: 'Site & outdoors', mount: 'floor', h: 0.4, watts: 15, tall: 2.1, also: 'lantern' },
  { id: 'deck-light', label: 'Deck or ground light', short: 'DK', group: 'Site & outdoors', mount: 'floor', h: 0, watts: 2, tall: 0.03, also: 'decking plinth step in-ground walkover' },
  { id: 'pond-pump', label: 'Pond pump or water feature', short: 'PP', group: 'Site & outdoors', mount: 'floor', h: 0.1, watts: 60, tall: 0.25, also: 'fountain water' },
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
  { id: 'earth-rod', name: 'Earth rod' },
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
  { id: 'earth-rod', name: 'Earth rod' },
]

export const POINT_KIND: Record<string, PointKind> = Object.fromEntries(POINT_KINDS.map((k) => [k.id, k]))
/** What hangs on the loop of a fire alarm panel, which feeds it at 24 volts. With no panel on the circuit, as in a house, each of them is wired to the mains. */
export const ON_A_LOOP: ReadonlySet<string> = new Set(['smoke', 'heat', 'co', 'call-point', 'sounder'])
const SITE_LIGHTS = new Set(['lamp-post', 'bollard-light', 'flood-mast', 'sign-light', 'spike-light', 'post-lantern', 'deck-light'])
/** Something that gives light, indoors or out. */
export const isLuminaire = (kind: string) => SITE_LIGHTS.has(kind) || (POINT_KIND[kind]?.group === 'Lighting' && kind !== 'ceiling-fan')
export const POINT_GROUPS: PointGroup[] = ['Power', 'Lighting', 'Control', 'Fire & safety', 'Data & ELV', 'Equipment', 'Site & outdoors']

export function pointKind(id: string): PointKind {
  return POINT_KIND[id] ?? { id, label: id, short: '?', group: 'Power', mount: 'wall', h: 1, watts: 0 }
}

/** Radius a ceiling fan's blades sweep, metres: the common 52-inch one. */
export const FAN_SWEEP = 0.66

/** What is fitted every day, in plain words, for the tray: sockets, lights and switches first, then what each house has one or two of. */
export const QUICK_KINDS: { id: string; name: string }[] = [
  { id: 'socket2', name: 'Double socket' },
  { id: 'socket1', name: 'Single socket' },
  { id: 'socket-usb', name: 'USB socket' },
  { id: 'light', name: 'Ceiling light' },
  { id: 'downlight', name: 'Downlight' },
  { id: 'switch1', name: 'Light switch' },
  { id: 'switch2', name: 'Double switch' },
  { id: 'switch-2way', name: 'Two-way switch' },
  { id: 'dimmer', name: 'Dimmer' },
  { id: 'pull-cord', name: 'Pull-cord' },
  { id: 'fcu', name: 'Fused spur' },
  { id: 'cooker-switch', name: 'Cooker switch' },
  { id: 'smoke', name: 'Smoke alarm' },
  { id: 'heat', name: 'Heat alarm' },
  { id: 'extractor', name: 'Extractor fan' },
  { id: 'outside-light', name: 'Outside light' },
  { id: 'wall-light', name: 'Wall light' },
  { id: 'data', name: 'Data outlet' },
  { id: 'tv', name: 'TV outlet' },
  { id: 'thermostat', name: 'Thermostat' },
  { id: 'socket-out', name: 'Outdoor socket' },
  { id: 'shower', name: 'Electric shower' },
  { id: 'ev', name: 'EV charger' },
  { id: 'ceiling-fan', name: 'Ceiling fan' },
  { id: 'ceiling-fan-light', name: 'Ceiling fan with light' },
]
const QUICK_NAME: Record<string, string> = Object.fromEntries([...GARDEN_KINDS, ...QUICK_KINDS, ...SITE_KINDS].map((k) => [k.id, k.name]))

/** A short everyday name for an item. */
/** Not a kind at all: something a customer would like, in their own words (see wishes.ts). */
export const OTHER = 'other'
export const kindName = (id: string): string => QUICK_NAME[id] ?? pointKind(id).name ?? pointKind(id).label

export const ROOM_TYPES: { id: RoomType; label: string; color: string; open?: boolean }[] = [
  { id: 'living', label: 'Living room', color: '#c9b79a' },
  { id: 'kitchen', label: 'Kitchen', color: '#b8c4c9' },
  { id: 'dining', label: 'Dining room', color: '#cdbfa6' },
  { id: 'conservatory', label: 'Conservatory', color: '#c0cfae' },
  { id: 'bedroom', label: 'Bedroom', color: '#bcc2d6' },
  { id: 'bathroom', label: 'Bathroom', color: '#a9cdd3' },
  { id: 'ensuite', label: 'En-suite', color: '#a9cdd3' },
  { id: 'wc', label: 'WC / cloakroom', color: '#a9cdd3' },
  { id: 'hall', label: 'Hall', color: '#c9c3b6' },
  { id: 'porch', label: 'Porch', color: '#cbc2ab' },
  { id: 'landing', label: 'Landing', color: '#c9c3b6' },
  { id: 'utility', label: 'Utility', color: '#b9c6bd' },
  { id: 'cupboard', label: 'Cupboard', color: '#b5b0a8' },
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
/** What an area with no walls is marked out in: a colour of its own, so that it is told from the one beside it. */
export const AREA_COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6', '#06b6d4', '#ef4444', '#65a30d']
/** What it can be called with one tap, and the kind of place that is. */
export const AREA_NAMES: [string, RoomType][] = [
  ['Reception', 'hall'],
  ['Desks', 'office'],
  ['Meeting area', 'office'],
  ['Kitchen area', 'kitchen'],
  ['Break area', 'dining'],
  ['Shop floor', 'commercial'],
  ['Tills', 'commercial'],
  ['Stores', 'store'],
  ['Workshop', 'garage'],
  ['Loading area', 'garage'],
  ['Plant', 'plant'],
  ['Walkway', 'corridor'],
]
export const roomColor = (r: { type: RoomType; tint?: string; source?: string }): string => (r.source === 'zone' && r.tint) || (ROOM_TYPE[r.type]?.color ?? '#bfbfbf')

/** Whether a room has a bath or a shower in it, and so its zones and its rules (Section 701). */
export const hasBath = (type: RoomType | undefined): boolean => type === 'bathroom' || type === 'ensuite'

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
  // it carries what is on the board that it goes to, so there is no usual figure for that
  { id: 'submain', label: 'Sub-main / distribution, 63 A', kind: 'distribution', ocpd: { type: 'BS88-2', curve: 'B', rating: 63, ka: 80 }, rcd: false, cable: 'swa90', csa: 16, cpc: 16, method: 'C', point: 'isolator' },
  { id: 'motor', label: 'Motor / plant, 16 A type C', kind: 'motor', ocpd: { type: 'MCB', curve: 'C', rating: 16, ka: 10 }, rcd: false, cable: 'swa90', csa: 2.5, cpc: 2.5, method: 'C', ib: 10, point: 'isolator' },
  { id: 'heat-pump', label: 'Heat pump, 20 A type C', kind: 'motor', ocpd: mcb(20, 'C'), rcd: true, cable: 'swa90', csa: 4, cpc: 4, method: 'C', ib: 16, point: 'heat-pump' },
  { id: 'solar', label: 'Solar PV, 16 A', kind: 'solar', ocpd: mcb(16), rcd: true, cable: 'te', csa: 2.5, cpc: 1.5, method: 'C', ib: 16, point: 'inverter' },
  { id: 'battery', label: 'Battery storage, 16 A', kind: 'solar', ocpd: mcb(16), rcd: true, cable: 'te', csa: 2.5, cpc: 1.5, method: 'C', ib: 16, point: 'battery' },
  { id: 'emergency', label: 'Emergency lighting, 6 A', kind: 'lighting', ocpd: mcb(6), rcd: true, cable: 'fp', csa: 1.5, cpc: 1.5, method: 'C', point: 'emergency-light' },
  { id: 'outside', label: 'Outside lighting, 6 A', kind: 'lighting', ocpd: mcb(6), rcd: true, cable: 'te', csa: 1.5, cpc: 1, method: 'C', point: 'outside-light' },
  { id: 'garden', label: 'Garden lighting — buried SWA, 6 A', kind: 'lighting', ocpd: mcb(6), rcd: true, cable: 'swa90', csa: 1.5, cpc: 1.5, method: 'D2', point: 'spike-light' },
  { id: 'garden-power', label: 'Garden power — buried SWA, 16 A', kind: 'radial', ocpd: mcb(16), rcd: true, cable: 'swa90', csa: 2.5, cpc: 2.5, method: 'D2', ib: 10, point: 'hook-up' },
  { id: 'street', label: 'Street and site lighting, 16 A', kind: 'radial', ocpd: { type: 'RCBO', curve: 'C', rating: 16, ka: 10 }, rcd: true, cable: 'swa90', csa: 6, cpc: 6, method: 'D2', ib: 6, point: 'lamp-post' },
  { id: 'site-power', label: 'Site power — buried SWA, 32 A', kind: 'radial', ocpd: { type: 'RCBO', curve: 'C', rating: 32, ka: 10 }, rcd: true, cable: 'swa90', csa: 6, cpc: 6, method: 'D2', ib: 16, point: 'hook-up' },
]

export const BOARD_KIND_LABEL: Record<Board['kind'], string> = {
  'consumer-unit': 'Consumer unit',
  'distribution-board': 'Distribution board',
  'switch-fuse': 'Switch-fuse',
  isolator: 'Isolator',
  meter: 'Meter',
  'feeder-pillar': 'Feeder pillar',
}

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
  motor: 'Motor or heat pump',
  solar: 'Solar or battery',
  other: 'Other',
}
