// What each kind of asset looks like in a list, so that a register can be run down by eye.

import {
  AirVent, AlarmSmoke, ArrowDownToLine, BatteryCharging, Cctv, Cog, Droplets, EvCharger, Fan, Fence, FireExtinguisher, Flame, Fuel, Gauge, Heater, Lamp, LampFloor, Lightbulb, LogOut, Package, PanelTop, Plug, Server, ShieldCheck, Signpost, Siren, SquareDashed, SunMedium, UtilityPole, Zap,
  type LucideIcon,
} from 'lucide-react'
import { ASSET_CATEGORY } from '../model/catalog'
import { ASSET_TYPE } from '../model/site'
import type { Asset, AssetCategory } from '../model/types'

const KIND: Record<string, LucideIcon> = {
  'lighting-column': LampFloor,
  'bollard-light': Lamp,
  'illuminated-sign': Signpost,
  'feeder-pillar': PanelTop,
  'distribution-board': PanelTop,
  substation: UtilityPole,
  'meter-kiosk': Gauge,
  'draw-pit': SquareDashed,
  'earth-pit': ArrowDownToLine,
  gate: Fence,
  'cctv-column': Cctv,
  'pump-station': Droplets,
  generator: Fuel,
  'hook-up': Plug,
  'fire-panel': Siren,
  'fire-extinguisher': FireExtinguisher,
  'fire-blanket': Flame,
  ahu: AirVent,
  boiler: Heater,
  inverter: BatteryCharging,
}
const CATEGORY: Record<AssetCategory, LucideIcon> = {
  distribution: Zap,
  fire: AlarmSmoke,
  emergency: LogOut,
  hvac: Fan,
  plant: Cog,
  ev: EvCharger,
  renewables: SunMedium,
  security: ShieldCheck,
  it: Server,
  appliance: Plug,
  lighting: Lightbulb,
  other: Package,
}

/** `kind`: which type it is or, for one that was never given a type, its category. */
export function AssetIcon({ kind = 'other', size = 18, color }: { kind?: string; size?: number; color?: string }) {
  const I = KIND[kind] ?? CATEGORY[ASSET_TYPE[kind]?.category ?? (kind as AssetCategory)] ?? Package
  return <I size={size} color={color} />
}

/** The same in a square of its own colour, for the head of a card or a page. */
export function AssetBadge({ a, size = 18 }: { a: Pick<Asset, 'kind' | 'category'>; size?: number }) {
  const { color } = ASSET_CATEGORY[a.category]
  return (
    <span className="proj-ico" style={{ background: `${color}22`, color }}>
      <AssetIcon kind={a.kind && ASSET_TYPE[a.kind] ? a.kind : a.category} size={size} />
    </span>
  )
}
