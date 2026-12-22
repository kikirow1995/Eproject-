import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Many small shapes made into one mesh, so that they are drawn in one go. The shapes are used up. Nothing comes back if there were none. */
export function mergedMesh<M extends THREE.Material>(parts: (THREE.BufferGeometry | null)[], mat: M, data?: object): THREE.Mesh<THREE.BufferGeometry, M> | undefined {
  const list = parts.filter((g): g is THREE.BufferGeometry => !!g)
  if (!list.length) return undefined
  const g = mergeGeometries(list, false)
  list.forEach((x) => x.dispose())
  if (!g) return undefined
  const m = new THREE.Mesh(g, mat)
  if (data) m.userData = data
  return m
}
