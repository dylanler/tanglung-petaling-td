import * as T from 'three'
import { block, canopy, carve, lathe, line, mount, ring, round, shape, tanglung, turn, type XYZ } from './carving'
import {
  brass, copper, cord, ebony, finish, fizz, flame, gold, jade, lacquer, radiant, slate, stone, trim, wood,
} from './materials'

const ivory = radiant(0xffdf90, 1.22)
const rim = finish('metal',0xe78e38,0.49,0.66,0.16)
const deep = finish('jade',0x192c44,0.39,0.4)
const grass = finish('silk',0x7caf18,0.7,0.01)
const bamboo = finish('timber',0x79bd20,0.47,0.24)
const silk = finish('silk',0x0d9a91,0.64,0.15)

// Cast bronze over a ceramic base with an eight-pointed Songket star inlay.
export function plinth(empty: boolean) {
  const g = new T.Group()
  const r = empty ? 51 : 60
  lathe(g,ebony,[[0,0],[r-2,0],[r,3],[r,7],[r-2,9],[0,9]],32)
  lathe(g,stone,[[r,4],[r,8],[r-4,13],[0,13]],32)
  ring(g,brass,r-0.6,3.5,2,32)
  ring(g,rim,r-1,8,1.2,32)
  ring(g,trim,r-3,12,1.1,32)
  lathe(g,deep,[[r-7,12],[r-8,13.6],[0,13.6]],32)
  ring(g,gold,r-10,13.8,0.8,40)
  for (let i=0;i<16;i++) {
    const band = mount(g)
    band.rotation.y = i*turn/16
    block(band,brass,0,7,r-0.2,2,7,1.5)
    if (i%2) continue
    block(band,rim,0,14,r-10,6,1.1,6).rotation.y = Math.PI/4
    round(band,trim,0,14.8,r-10,1.5,1,1.5,8)
    if (empty) {
      line(band,brass,0.73,[[-11,14,25],[0,14,35],[11,14,25]],4)
      line(band,jade,0.8,[[-11,14,25],[0,14,29],[11,14,25]],4)
    }
  }
  if (empty) {
    const cross = mount(g,0,19,5)
    cross.rotation.x = -0.8
    for (let i=0;i<2;++i) {
      const arm = mount(cross)
      arm.rotation.z = i*Math.PI/2
      block(arm,brass,0,0,0,10,33,4,1.6)
      block(arm,ivory,0,0,2.6,6,29,3,1.4)
    }
  } else {
    block(g,brass,0,9,r,14,14,6).rotation.z = Math.PI/4
    block(g,trim,0,9,r+2,11,11,5).rotation.z = Math.PI/4
    block(g,jade,0,9,r+4,7,7,4).rotation.z = Math.PI/4
  }
  g.scale.z = 0.75
  return carve(g)
}

function shrine(frame: T.Group, hanging: T.Group) {
  for (const side of [-1,1]) {
    const column = mount(frame,side*43)
    lathe(column,lacquer,[[6,15],[5.8,121],[0,121]],16)
    for (const h of [15,26,105,117]) {
      block(column,brass,0,h,-1,18,6,22)
      block(column,trim,0,h+3,-1,18,2,22)
      ring(column,gold,6.7,h+6,1,16)
    }
    block(column,wood,0,20,0,16,8,16)
    for (const h of [40,93]) round(column,gold,0,h,5,2.5)
    line(column,brass,2.7,[[0,84,0],[-5*side,102,2],[-23*side,109,4]])
    const charm = mount(column,side*14,123,24)
    line(charm,trim,1,[[0,0,0],[0,-12,0]],1)
    round(charm,flame,0,-12,0,3.3)
    lathe(charm,cord,[[0,-26],[3,-26],[1,-15]],10)
  }
  canopy(mount(frame,0,129,-2))
  hanging.position.set(0,123,16)
  const lantern = tanglung()
  hanging.add(lantern)
  lantern.position.y = -43
  lantern.scale.set(1.12,1.21,1.06)
  ring(frame,flame,27,14.2,1)
}

export function leaves(root: T.Object3D, x: number, y: number, z: number, size: number) {
  const plant = mount(root,x,y,z)
  plant.scale.setScalar(size)
  for (let i=0; i<9; i++) {
    const blade = mount(plant)
    blade.rotation.y = i * 2.42
    blade.rotation.z = -i*0.129
    const geom = new T.PlaneGeometry(1,1,2,6)
    const p = geom.getAttribute('position')
    for (let j=0;j<p.count;j++) {
      const t = 1-Math.floor(j/3)/6
      p.setXYZ(j,(j%3-1)*5*Math.sin(t*Math.PI),45*t-19*t*t, 32*t*t+(j%3===1 ? 1.5 : 0))
    }
    geom.computeVertexNormals()
    grass.side = T.DoubleSide
    shape(blade,geom,grass)
  }
}

function buluh(frame: T.Group, action: T.Group) {
  leaves(frame,42,19,-8,1.07)
  leaves(frame,-33,19,-11,0.81)
  const stand = mount(frame,0,0,-3)
  for (const s of [-1,1]) {
    block(stand,wood,0,23,s*29,74,17,13,3)
    block(stand,brass,0,16,s*29,79,6,18,2)
    const bracket = mount(stand,0,40,s*31)
    block(bracket,wood,0,0,0,29,56,17,4)
    for (const sign of [-1,1]) {
      block(bracket,brass,17*sign,-2,0,14,49,12,3).rotation.z=sign*0.66
      round(bracket,trim,31*sign,-17,s*8,3.4)
    }
    const hub = mount(bracket,0,17,s*9)
    hub.rotation.x = Math.PI/2*s
    lathe(hub,brass,[[20,0],[19,7],[16,10],[0,11]],16)
    ring(hub,gold,16,9,2.3,16)
    ring(hub,gold,10,10,1.4,16)
    round(hub,trim,0,11,0,7,4,7,8)
  }
  action.position.set(-7,83,0)
  action.rotation.z = 0.54
  action.rotation.x = 0.3
  const tube = mount(action,0,0,0)
  lathe(tube,bamboo,[[0,-51],[23,-50],[24,-46],[25,54],[19,54],[19,28]],40)
  lathe(tube,ebony,[[19,54],[19,55],[18,55],[0,54]],40)
  for (const h of [-46,-12,40,53]) {
    lathe(tube,gold,[[23,h-5],[27,h-4],[27.8,h+2],[26,h+5],[19,h+5],[19,h-5]],40)
    ring(tube,trim,27,h+3,1.4)
    ring(tube,brass,27.5,h-2,1.1)
  }
  for (const h of [-30,17]) {
    for (const y of [-3,0,3]) ring(tube,cord,25,h+y,2.2)
    for (const s of [-1,1]) {
      line(tube,cord,2.7,[[0,h,27],[s*11,h+6,28],[s*14,h-1,30],[0,h,27],[s*4,h-13,30],[s*8,h-19,30]])
      round(tube,trim,s*8,h-20,30,3)
    }
  }
  for (let i=0; i<12; i++) {
    const band = mount(tube)
    band.rotation.y = i*turn/12
    round(band,brass,0,40,27,1.6)
  }
}

function tea(frame: T.Group, action: T.Group) {
  const honey = radiant(0xff8d1e,1.15)
  block(frame,wood,0,21,0,91,14,63,3)
  block(frame,gold,0,27,0,91,3,65)
  block(frame,silk,18,30,0,36,4,68)
  block(frame,silk,18,21,34,36,20,4)
  for (const x of [4,32]) block(frame,gold,x,22,36,2,19,2)
  block(frame,trim,18,23,36,11,11,2).rotation.z=Math.PI/4
  const mug = mount(frame,-22,30,19)
  lathe(mug,copper,[[0,0],[19,0],[20,7],[22,36],[0,36]])
  for (const y of [4,32,37]) ring(mug,trim,20,y,2)
  line(mug,gold,3,[[19,34,0],[32,30,1],[30,14,0],[18,7,0]])
  round(mug,honey,0,39,0,21,6,21)
  for(let i=0;i<12;i++) round(mug,ivory,Math.sin(i*4)*10,44,Math.cos(i*4)*10,3+i%4)
  block(frame,wood,40,72,-14,9,85,10)
  for (const y of [38,105,116]) block(frame,gold,40,y,-14,15,5,14)
  action.position.set(18,114,-8)
  const pot = mount(action)
  pot.rotation.z = 0.43
  round(pot,copper,0,0,0,29,23,29,28)
  line(pot,copper,5,[[-21,-6,1],[-32,0,0],[-43,20,1],[-53,19,3]])
  line(pot,brass,4,[[-26,5,1],[-27,33,1],[0,43,1],[28,34,1],[25,1,1]],22)
  ring(pot,gold,20,17,2)
  round(pot,gold,0,20,0,19,6,19)
  round(pot,brass,0,27,0,6)
  ring(pot,gold,29,1,1.8)
  line(frame,honey,2.7,[[-38,109,-5],[-38,117,-1],[-33,119,7],[-25,108,17],[-22,74,19]],18)
}

function drum(frame:T.Group, action:T.Group) {
  for (const s of [-1,1]) {
    block(frame,wood,s*31,40,0,14,56,19,3).rotation.z = s * 0.28
    block(frame,brass,s*36,25,0,19,13,27)
    block(frame,wood,0,23,s*14,85,10,10)
    const stick = mount(frame,s*42,55,29)
    stick.rotation.z=s*0.5
    lathe(stick,gold,[[3,-19],[2,26],[0,26]],12)
    round(stick,cord,0,31,0,7)
    line(stick,cord,2,[[0,15,0],[s*12,12,0],[s*16,19,0],[0,15,0],[s*6,-11,1]])
  }
  action.position.set(0,84,0)
  action.rotation.x = 0.7
  lathe(action,lacquer,[[0,-30],[38,-30],[43,-23],[47,0],[43,23],[38,30],[0,30]])
  for (const y of [-26,-20,20,26]) ring(action,gold,42,y,2.5)
  const hide = finish('stone',0xffdf9a,0.76,0)
  round(action,hide,0,29,0,39,3,39,32)
  for(let i=0;i<24;i++) round(action,trim,Math.sin(turn*i/24)*37,31,Math.cos(turn*i/24)*37,2.3)
  for(let i=0;i<6;i++) {
    const swash = mount(action,0,32,0)
    swash.rotation.y=i*turn/6
    line(swash,brass,2.1,[[0,0,8],[4,0,15],[1,0,21],[-4,0,25],[1,0,26]])
  }
  ring(action,gold,10,32,2.5)
  round(action,flame,0,33,0,6)
}

function spire(frame:T.Group, action:T.Group) {
  const blue = finish('jade',0x3f8fcd,0.22,0.62,0.12)
  for (let i=0;i<4;i++) {
    const r=48-i*8
    lathe(frame,slate,[[r,13+i*14],[r-5,27+i*14],[0,28+i*14]],8)
    ring(frame,gold,r,15+i*14,2,8)
  }
  for (let i=0;i<5;i++) {
    const jewel = mount(frame,Math.cos(i*turn/5)*36,40,Math.sin(i*turn/5)*36)
    shape(jewel,new T.OctahedronGeometry(12),fizz).scale.set(0.58,1.35,0.58)
  }
  action.position.y=65
  for(const s of [-1,1]) line(frame,gold,4,[[0,68,0],[s*23,78,0],[s*29,91,0]])
  // Fluted crystal in two curved facets with a luminous central seam.
  function edge(f:number,side:number): XYZ {
    const wave=9*Math.sin(f*17)*(1-f*0.49)
    const radius=(18+3*Math.cos(f*17))*Math.pow(1-f,0.55)
    return [wave+radius*side,11+110*f,radius*(0.74-Math.abs(side)*0.69)]
  }
  for (const side of [-1,1]) {
    const crystal = new T.PlaneGeometry(1,1,3,52)
    const pos=crystal.getAttribute('position')
    for(let i=0;i<pos.count;i++) pos.setXYZ(i,...edge(1-Math.floor(i/4)/52,i%4*side/3))
    crystal.computeVertexNormals()
    const facet=side===1?blue:jade.clone()
    facet.color.set(side===1?0x319ec9:0x1d68ad)
    facet.emissive.set(side===1?0x074b83:0x092259)
    facet.side=T.DoubleSide
    shape(action,crystal,facet)
    line(action,fizz,1.16,Array.from({length:27},(_,i)=>edge(i/26,side)),36)
  }
  line(action,fizz,1.9,Array.from({length:27},(_,i)=>edge(i/26,0)),36)
  round(frame,gold,0,76,0,22,6,19)
  shape(frame,new T.OctahedronGeometry(9),fizz,0,76,16)

}

const models = [shrine,buluh,tea,drum,spire]
export function craft(type: number) {
  const root = new T.Group(), frame = mount(root), action = mount(root)
  models[type](frame,action)
  carve(frame)
  carve(action)
  root.scale.z=0.88
  root.rotation.y=[-0.12,-0.08,0.12,0.17,0][type]
  return root
}

export function animateTower(model:T.Group, type:number, time:number, recoil:number) {
  const action = model.children[1]
  const kick = Math.sin(Math.PI*recoil/0.22)
  switch (type) {
    case 0:
      action.rotation.z = Math.sin(time*1.85)*0.08+kick*0.12
      break
    case 1:
      action.position.set(-7+6*kick,83-9*kick,0)
      action.rotation.z = 0.54+0.037*Math.sin(time*1.5)-0.095*kick
      break
    case 2:
      action.rotation.z = 0.042*Math.sin(time*2)+kick*0.09
      break
    case 3:
      action.scale.y = 1+0.14*kick
      break
    case 4:
      action.rotation.y = 0.6*Math.sin(time*1.2)
      action.position.y = 65 + 5 * Math.sin(time*2) + 9*kick
  }
}
