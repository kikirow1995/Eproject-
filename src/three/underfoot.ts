// What lies on a floor while it is being drawn on in 3D: squares of a metre to go by, and the drawing that is being traced over.

import * as THREE from 'three'
import type { Underlay, Vec2 } from '../model/types'

export interface Underfoot {
  /** Where the plan of the building is measured from, on the site; how far round it is turned, in degrees; and how high the floor is. */
  from: Vec2
  turned: number
  high: number
  /** The middle of what is drawn already, on the plan: the squares go out from there. */
  mid: Vec2
  /** The drawing under it, and the picture of that. */
  under?: { u: Underlay; src: string }
}

/** How far out the squares go, metres each way. */
const REACH = 40
const LINE = 0x1a2733

export class Floorcloth {
  group = new THREE.Group()
  private grid?: THREE.LineSegments
  private fives?: THREE.LineSegments
  private sheet?: { src: string; mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> }

  /** Lay it, or take it up. `drawn` is told when the picture has been read. */
  lay(o: Underfoot | undefined, drawn: () => void): void {
    this.group.visible = !!o
    if (!o) return this.take()
    this.grid ??= this.squares(1, 0.3)
    this.fives ??= this.squares(5, 0.5)
    this.group.position.set(o.from.x, o.high, o.from.y)
    this.group.rotation.y = (-o.turned * Math.PI) / 180
    for (const g of [this.grid, this.fives]) g.position.set(Math.round(o.mid.x / 5) * 5, 0.014, Math.round(o.mid.y / 5) * 5)
    if (!o.under) return this.take()
    const { u, src } = o.under
    if (this.sheet?.src !== src) {
      this.take()
      const map = new THREE.TextureLoader().load(src, drawn)
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = 8
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false }))
      mesh.rotation.order = 'YXZ'
      this.group.add(mesh)
      this.sheet = { src, mesh }
    }
    const { mesh } = this.sheet!
    mesh.scale.set(u.w * u.scale, u.h * u.scale, 1)
    mesh.position.set(u.x, 0.01, u.y)
    mesh.rotation.set(-Math.PI / 2, (-(u.turn ?? 0) * Math.PI) / 180, 0)
    mesh.material.opacity = u.opacity
  }

  private squares(step: number, opacity: number): THREE.LineSegments {
    const at: number[] = []
    // in short lengths: a long line that starts behind whoever is looking is not drawn at all by some machines
    for (let i = -REACH; i <= REACH; i += step) {
      if (step === 1 && i % 5 === 0) continue
      for (let j = -REACH; j < REACH; j += 5) at.push(i, 0, j, i, 0, j + 5, j, 0, i, j + 5, 0, i)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: LINE, transparent: true, opacity, depthWrite: false }))
    this.group.add(lines)
    return lines
  }

  /** The picture is taken up: there may be a good deal of it. */
  private take() {
    if (!this.sheet) return
    const { mesh } = this.sheet
    this.group.remove(mesh)
    mesh.geometry.dispose()
    mesh.material.map?.dispose()
    mesh.material.dispose()
    this.sheet = undefined
  }
}
