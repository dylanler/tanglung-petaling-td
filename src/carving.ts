import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { brass, cord, flame, gold, jade, lacquer, slate, trim, wood, ebony, sheet, texture, finish } from './materials'

export type XYZ = [number, number, number]
export const turn = Math.PI * 2

export function mount(root: T.Object3D, x = 0, y = 0, z = 0) {
  const group = new T.Group()
  group.position.set(x, y, z)
  root.add(group)
  return group
}

export function shape(root: T.Object3D, geom: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geom, mat)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  root.add(m)
  return m
}

// Batch the fixed decorations of a moving part, preserving the material UVs.
export function carve(root: T.Group) {
  const bank = new Map<T.Material, T.BufferGeometry[]>()
  root.updateWorldMatrix(true, true)
  const toLocal = root.matrixWorld.clone().invert()
  root.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return
    const material = obj.material
    if (!bank.has(material)) bank.set(material, [])
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(toLocal, obj.matrixWorld))
    bank.get(material)!.push(g)
  })
  root.clear()
  for (const [mat, geometries] of bank) shape(root, mergeGeometries(geometries), mat)
  return root
}

export function block(root: T.Object3D, mat: T.Material, x: number, y: number, z: number,
  w: number, h: number, d: number, bevel = 0.9) {
  return shape(root, new RoundedBoxGeometry(w, h, d, 1, bevel), mat, x, y, z)
}

export function round(root: T.Object3D, mat: T.Material, x: number, y: number, z: number,
  rx: number, ry = rx, rz = rx, segments = 12) {
  const mesh = shape(root, new T.SphereGeometry(1, segments, Math.max(6, segments / 2)), mat, x, y, z)
  mesh.scale.set(rx, ry, rz)
  return mesh
}

export function lathe(root: T.Object3D, mat: T.Material, points: [number,number][], segments = 32) {
  return shape(root, new T.LatheGeometry(points.map(([r,y]) => new T.Vector2(r,y)), segments), mat)
}

export function ring(root: T.Object3D, mat: T.Material, r: number, y: number, tube: number, n = 40) {
  const m = shape(root, new T.TorusGeometry(r, tube, 6, n), mat, 0, y)
  m.rotation.x = Math.PI / 2
  return m
}

export function line(root: T.Object3D, mat: T.Material, radius: number, points: XYZ[], n = 12) {
  const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
  return shape(root, new T.TubeGeometry(path, n, radius, 6), mat)
}

function silk() {
  const c = sheet(512, 256)
  const ramp = c.createLinearGradient(0,0,0,256)
  for (const [y, shade] of [[0,'#960209'],[0.22,'#fa240d'],[0.51,'#ff5014'],[0.7,'#ff3911'],[1,'#ab0313']] as const)
    ramp.addColorStop(y, shade)
  c.fillStyle = ramp
  c.fillRect(0,0,512,256)
  for (let i = 0; i < 512; i += 32) {
    const shine = c.createLinearGradient(i,0,i+32,0)
    shine.addColorStop(0,'#51000dbc')
    shine.addColorStop(0.18,'#df180520')
    shine.addColorStop(0.68,'#ffba5412')
    shine.addColorStop(1,'#5205047a')
    c.fillStyle = shine
    c.fillRect(i,0,32,256)
  }
  for (let i = 0; i < 256; i += 4) {
    c.fillStyle = '#76170c2a'
    c.fillRect(0,i,512,1)
  }
  const mat = finish('silk', 0xa00403, 0.92, 0.04, 0.2)
  mat.emissive.set(0xffc08d)
  mat.emissiveMap = texture(c)
  mat.emissiveIntensity = 1.1
  mat.onBeforeCompile = shader => {
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
      float center = max(dot(normal,vec3(0.,-0.04,0.999)),0.);
      float ribs=texture2D(emissiveMap,vEmissiveMapUv).r;
      outgoingLight = outgoingLight*vec3(0.74,0.3,0.21) +
        vec3(3.9,0.94,0.09) * pow(center,4.8) * ribs;
      #include <opaque_fragment>
    `)
  }
  return mat
}
const silkMat = silk()

// A ribbed tanglung with bamboo bows, spun brass caps and knotted fringe.
// The local origin is the paper globe's centre.
export function tanglung(detailed = true) {
  const g = new T.Group()
  const body = lathe(g, silkMat, [[11,-25],[19,-22],[26,-16],[30,-7],[31,0],[30,7],[26,16],[19,22],[11,25]], 48)
  const pos = body.geometry.getAttribute('position')
  for (let i = 0; i < pos.count; ++i) {
    const theta = Math.atan2(pos.getX(i),pos.getZ(i))
    const k = 1 - 0.023 * Math.cos(theta * 16)
    pos.setXYZ(i,pos.getX(i)*k,pos.getY(i),pos.getZ(i)*k)
  }
  body.geometry.computeVertexNormals()
  body.rotation.y = 0.1
  lathe(g, gold, [[0,-29],[10,-29],[13,-28],[12,-24],[14,-23],[13,23],[13,27],[10,30],[4,30],[2,34],[0,34]], 20)
  for (const sign of [-1,1]) {
    ring(g, brass, 12, 26*sign, 1.25, 20)
    ring(g, trim, 22.2, 20*sign, 0.74, 32)
    if (detailed) ring(g, gold, 24.3, 18.2*sign, 0.48, 32)
  }
  if (detailed) {
    for (let i = 0; i < 12; i++) {
      const vine = mount(g)
      vine.rotation.y = i * turn / 12
      line(vine, gold, 0.5, [[-6,20,21],[0,14,27],[6,20,21]],6)
      round(vine, flame, 0, 13, 27.3, 0.95)
    }
  }
  round(g, lacquer, 0,-32,0,3)
  lathe(g, gold, [[0,-50],[5,-50],[2.7,-38],[1,-34],[0,-34]],12)
  ring(g, cord, 2.8,-39,0.7,12)
  return carve(g)
}

// The eave rises at its tips. Each ridge is laid over a curved, flared roof.
export function canopy(root: T.Group) {
  const tile = finish('jade', 0x227473, 0.35, 0.52)
  for (const side of [-1,1]) {
    const face = mount(root)
    if (side === -1) face.rotation.y = Math.PI
    function ridgeline(u: number, t: number): XYZ {
      return [u * (28 + t * 41), 28 * (1-t)**2 + u**4 * (4 + 10*t), t*35]
    }
    const geo = new T.PlaneGeometry(1,1,24,6)
    const pos = geo.getAttribute('position')
    for (let i = 0; i < pos.count; ++i)
      pos.setXYZ(i,...ridgeline((i%25)/12-1,Math.floor(i/25)/6))
    geo.computeVertexNormals()
    shape(face,geo,slate)
    for (let i = -9; i <= 9; ++i) {
      const u = i / 9
      const p = ridgeline(u,1)
      line(face, Math.abs(i) === 9 ? gold : tile, 1.9, [0,0.25,0.6,1].map(t => ridgeline(u,t)),7)
      round(face,gold,...p,1.92,1.92,2,8)
    }
    const edge = Array.from({length:13}, (_,i) => ridgeline(i/6-1,1))
    line(face,brass,3.3,edge,18).position.y = -3.8
    line(face,trim,1.25,edge,18).position.set(0,-1.7,3.15)
    line(face,lacquer,1.8,edge,18).position.set(0,-6.9,-1.9)
    for (const s of [-1,1]) {
      line(face,gold,2.2,[[s*51,4,35],[s*67,13,35],[s*69,22,36],[s*63,25,36],[s*61,21,36]],14)
      round(face,trim,61*s,21,36,2.7)
    }
    const hip = mount(root)
    hip.rotation.y = side * Math.PI/2
    const panel = new T.PlaneGeometry(1,1,6,6)
    const xyz = panel.getAttribute('position')
    for (let i = 0; i < xyz.count; ++i) {
      const t = Math.floor(i/7)/6
      xyz.setXYZ(i,(i%7/3-1)*t*35,28*(1-t)**2+4+10*t,28+41*t)
    }
    panel.computeVertexNormals()
    shape(hip,panel,jade)
    line(hip,gold,2.5,[[0,32,28],[0,36,38],[0,42,40],[0,42,36]],8)
  }
  for (let i=-1;i<=1;i++) {
    const beam = mount(root,0,-9,i*20)
    block(beam,wood,0,0,0,103,9,6)
    block(beam,gold,0,0,3,105,1.5,1.5)
    for (const s of [-1,1]) {
      block(beam,brass,s*45,-6,0,18,5,8)
      block(beam,trim,s*45,-9,0,14,2,7)
    }
  }
  block(root,ebony,0,29,0,60,6,6)
  block(root,trim,0,32,0,65,3,4)
  lathe(root,gold,[[0,29],[12,29],[11,34],[4,36],[6,41],[2,45],[0,52]],12)
  round(root,flame,0,42,0,4.5)
  const seal = mount(root,0,-2,38)
  block(seal,gold,0,0,0,14,14,4).rotation.z = Math.PI/4
  block(seal,lacquer,0,0,2,9,9,3).rotation.z = Math.PI/4
  round(seal,flame,0,0,4,3)
}
