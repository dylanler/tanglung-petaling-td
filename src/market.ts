import * as T from 'three'
import { block, carve, lathe, line, mount, ring, round, shape, turn } from './carving'
import { brass, copper, ebony, finish, flame, gold, jade, lacquer, randomStream, sheet, texture, trim, wood } from './materials'
import { anchor } from './street'

function sign(parent:T.Group, name:string, w:number, h:number, light:string, enamel:string) {
  const box=mount(parent)
  block(box,ebony,0,0,-2,w+4,h+4,5,2)
  block(box,gold,0,0,0,w+1,h+1,3,1)
  const c=sheet(768,Math.round(768*h/w))
  const size=c.canvas.height
  c.fillStyle=enamel
  c.fillRect(0,0,768,size)
  c.lineWidth=4
  c.strokeStyle=light
  c.shadowColor=light
  c.shadowBlur=18
  c.strokeRect(9,9,750,size-18)
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillStyle=light
  c.font='900 '+(size*0.72)+'px '+ (name==='JALAN PETALING'?'Georgia,serif':'sans-serif')
  c.fillText(name,384,size*0.56,680)
  for (const x of [28,740]) {
    c.beginPath()
    c.arc(x,size/2,7,0,turn)
    c.fill()
  }
  const paint=finish('metal',0x281a16,0.8,0.18,0.14)
  paint.emissive.set(0xffffff)
  paint.emissiveIntensity=2.32
  paint.emissiveMap=texture(c)
  shape(box,new T.PlaneGeometry(w,h),paint,0,0,1.6)
  return box
}

function cloth(color:string) {
  const c=sheet(512,256)
  c.fillStyle=color
  c.fillRect(0,0,512,256)
  for (let i=0;i<8;i++) {
    c.save()
    c.translate(i*64,0)
    c.fillStyle='#fcd48c'
    c.fillRect(0,0,6,256)
    c.fillRect(10,0,2,256)
    for(let j=0;j<4;j++){
      c.save()
      c.translate(38,j*64+32)
      c.rotate(Math.PI/4)
      c.strokeStyle='#efc789'
      c.lineWidth=1.75
      c.strokeRect(-11,-11,22,22)
      c.fillRect(-4,-4,8,8)
      c.rotate(Math.PI/4)
      c.strokeRect(-11,-11,22,22)
      c.restore()
    }
    c.restore()
  }
  const mat=finish('silk',0xffffff,0.73,0,0.42)
  mat.map=texture(c)
  return mat
}

// Hawker carts frame the bend. Keep the brighter coals and steam below the travel lane.
function stall(parent:T.Group,right:boolean) {
  const g=mount(parent)
  g.position.copy(right?anchor(1451,746,88):anchor(328,689,68))
  g.rotation.y=right?-0.61:0.51
  const fabric=cloth(right?'#ad1914':'#00626a')
  const posts=right?lacquer:wood
  block(g,wood,0,29,0,129,53,57,3)
  block(g,ebony,0,52,0,141,9,72,3)
  block(g,brass,0,58,0,137,4,70)
  block(g,fabric,0,30,31,122,35,4)
  for(const s of [-1,1]) {
    block(g,posts,s*59,74,-14,7,103,7)
    block(g,gold,s*59,102,-14,9,6,9)
    const wheel=mount(g,s*46,14,34)
    wheel.rotation.x=Math.PI/2
    ring(wheel,ebony,18,0,3,20)
    ring(wheel,brass,16,2,1.2,20)
    for (let i=0;i<4;i++) block(wheel,wood,0,0,0,32,3,2).rotation.y=i*Math.PI/4
    round(wheel,gold,0,2,0,5)
    block(g,brass,s*62,114,0,4,6,76)
  }
  block(g,fabric,0,124,-6,151,6,77,3).rotation.x=0.19
  block(g,posts,0,115,32,152,13,5,1.5)
  block(g,gold,0,108,33,151,2,6)
  block(g,flame,0,106,33,130,1.5,4)
  const panel=sign(g,right?'DIM SUM':'SATAY',96,24,'#ffc455','#310e0c')
  panel.position.set(0,116,39)
  panel.rotation.x=-0.4
  for (const s of [-1,1]) {
    const pot=mount(g,s*40,60,10)
    lathe(pot,copper,[[9,0],[14,4],[15,14],[12,16],[0,16]],20)
    ring(pot,gold,14,13,1.3,20)
    round(pot,brass,0,17,0,12,4,12)
    round(pot,gold,0,22,0,2.6)
  }
  block(g,ebony,0,63,11,41,6,33)
  for(let i=0;i<7;i++) {
    block(g,flame,i*5-15,67,9,2,2,26)
    block(g,trim,i*5-15,69,19,1,1,38)
    for(let j=0;j<3;j++) round(g,copper,i*5-15,70,3+j*7,2.6,2.7,4,8)
  }
}

const palmMats=[finish('silk',0x10504b,0.41,0.08),finish('silk',0x257453,0.47,0.06)]
palmMats.forEach(m=>m.side=T.DoubleSide)

function palm(group:T.Group,x:number,y:number,size:number) {
  const g=mount(group)
  g.position.copy(anchor(x,y,160))
  g.scale.setScalar(size)
  const random=randomStream(x)
  for(let i=0;i<9;i++) {
    const frond=mount(g)
    frond.rotation.y=2.4*i
    frond.rotation.x=-0.38+random()*0.79
    const l=55+28*random()
    const mat=palmMats[i%2]
    line(frond,mat,0.96,[[0,0,0],[0,20,l*0.4],[0,19,l*0.74],[0,6,l]])
    for(const side of [-1,1]) {
      const vertices:number[]=[]
      for(let j=0;j<14;j++) {
        const f=0.1+j/17
        const rise=78*f*(1-f)+6*f
        const w=18*Math.sin(Math.PI*f)**0.67
        vertices.push(0,rise,l*f,0,rise+1,l*f+l/15,w*side,rise-6-random()*6,l*f+11)
      }
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
      geo.setAttribute('uv',new T.Float32BufferAttribute(vertices.map(p=>p*0.03).slice(0,vertices.length/3*2),2))
      geo.computeVertexNormals()
      shape(frond,geo,mat)
    }
  }
}

export function market() {
  const g=new T.Group()
  for(const [label,x,y,w,h,angle,color,back] of [
    ['JALAN PETALING',1354,235,163,27,-0.35,'#ffbf48','#091f20'],
    ['KOPITIAM',1089,109,107,22,-0.17,'#50fffa','#04152b'],
    ['TEH TARIK',380,119,105,21,0.23,'#ff694f','#280814'],
  ] as const) {
    const frame=mount(g)
    frame.position.copy(anchor(x,y,label==='JALAN PETALING'?211:158))
    frame.rotation.x=-Math.asin(0.68)
    const board=sign(frame,label,w,h,color,back)
    board.rotation.z=angle
    for (const side of [-1,1]) {
      block(board,gold,side*(w/2+2),0,-1,6,h+9,4)
      block(board,jade,side*(w/2+2),0,1,4,h,2)
      for(const end of [-1,1]) round(board,trim,side*(w/2+2),end*(h/2+4),0,3)
    }
  }
  stall(g,false)
  stall(g,true)
  palm(g,175,581,1.25)
  palm(g,443,674,1.1)
  palm(g,1503,511,1.15)
  palm(g,1353,708,0.9)
  palm(g,1173,278,0.69)
  palm(g,247,151,0.66)
  return carve(g)
}
