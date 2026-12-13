import { market } from './market'
import * as T from 'three'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { HEIGHT, plots, TILT, WIDTH } from './world'
import { type Game } from './game'
import { nightMarket, sheet, texture } from './materials'
import { craft, animateTower, plinth } from './towers'
import { anchor, slope, street } from './street'
import { tanglung } from './carving'
import type { View } from './camera'

function contact() {
  const c=sheet(128)
  const r=c.createRadialGradient(64,64,0,64,64,64)
  for (const [f,alpha] of [[0,1],[0.48,0.97],[0.61,0.68],[0.72,0.26],[1,0]])
    r.addColorStop(f,'rgba(3,1,14,'+alpha+')')
  c.fillStyle=r
  c.fillRect(0,0,128,128)
  const mesh=new T.Mesh(new T.PlaneGeometry(184,138),
    new T.MeshBasicMaterial({map:texture(c), transparent:true, depthWrite:false}))
  mesh.rotation.x = -Math.PI/2
  mesh.position.set(3,1,4)
  return mesh
}

// A common rig for live rendering and the orthographic sprite cache.
class Studio {
  readonly world=new T.Scene()
  readonly camera=new T.OrthographicCamera(-WIDTH/2,WIDTH/2,HEIGHT/2,-HEIGHT/2,1,4000)
  readonly time = {value:0}
  readonly gpu: T.WebGLRenderer
  readonly background: T.Mesh
  private readonly hdr: T.WebGLRenderTarget
  private readonly bloom = new UnrealBloomPass(new T.Vector2(768,432),0.25,0.48,1.12)
  private readonly output = new OutputPass()
  private readonly env: T.WebGLRenderTarget
  constructor(canvas:HTMLCanvasElement, context:WebGL2RenderingContext, art:HTMLImageElement, baking=false) {
    const renderer=this.gpu=new T.WebGLRenderer({canvas,context,alpha:true})
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.05
    renderer.outputColorSpace=T.SRGBColorSpace
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    this.hdr=new T.WebGLRenderTarget(1,1,{
      type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
      samples:baking?0:4,
    })
    this.output.renderToScreen=true
    this.env=nightMarket(renderer)
    this.world.environment=this.env.texture
    this.world.environmentIntensity=0.61
    const key=new T.DirectionalLight(0xffdfb7,2.3)
    key.position.set(-580,1060,480)
    key.castShadow=true
    key.shadow.mapSize.set(2048,2048)
    Object.assign(key.shadow.camera,{left:-900,right:900,top:760,bottom:-760,near:10,far:2450})
    key.shadow.normalBias=0.88
    key.shadow.bias=-0.00025
    key.shadow.radius=3.3
    const fill=new T.DirectionalLight(0x73beff,2.94)
    fill.position.set(2,4,-6)
    this.world.add(key,fill)
    this.background=street(art,this.time)
    this.background.add(market())
    this.world.add(this.background)
    this.pose()
  }
  pose(view?:View,w=WIDTH,h=HEIGHT) {
    const {camera}=this
    const a=view?.angle??0
    const x=view?.offsetX??0, y=view?.offsetY??0
    camera.position.set(1900*slope*Math.sin(a),1900*TILT,1900*slope*Math.cos(a))
    camera.lookAt(0,0,0)
    Object.assign(camera,{left:x-w/2,right:x+w/2,top:h/2-y,bottom:-h/2-y,zoom:view?.scale??1})
    camera.updateProjectionMatrix()
  }
  resize(width:number,height:number) {
    this.gpu.setSize(width,height,false)
    this.hdr.setSize(width,height)
    this.bloom.setSize(Math.round(width/2),Math.round(height/2))
  }
  render() {
    const gpu=this.gpu
    gpu.setRenderTarget(this.hdr)
    gpu.render(this.world,this.camera)
    this.bloom.render(gpu,this.hdr,this.hdr,0,false)
    this.output.render(gpu,this.hdr,this.hdr,0,false)
  }
  dispose() {
    this.hdr.dispose()
    this.env.dispose()
    this.output.dispose()
    this.bloom.dispose()
    this.gpu.dispose()
  }
}

export const lamps = [
  // x, y of the globe centre, radius, altitude
  [1351,302,42,120],[1188,253,15,128],[1482,382,17,135],
  [330,169,11,99],[366,161,11,99],[407,152,11,99],[444,141,11,99],
  [794,69,11,115],[840,76,11,115],[880,76,11,115],[925,79,11,115],[974,82,11,115],
  [24,275,14,130],[50,305,13,130],[81,327,14,130],[111,351,15,130],
  [137,416,17,150],[185,466,19,150],[236,510,20,152],[291,544,21,156],
  [1418,612,17,164],[1479,560,20,165],[1530,496,24,164],
]

export function swing(x:number, t:number) {
  return Math.sin(t*1.41+x)*0.056 + Math.sin(t*2.23+x*0.1)*0.035
}

function buildModels() {
  const pad=plinth(true)
  const base=plinth(false)
  const pieces=Array.from({length:5},(_,type)=>{
    const model=craft(type)
    const unit=new T.Group()
    unit.add(base.clone(),model)
    return unit
  })
  return { pad,pieces,lantern:tanglung() }
}
type Models = ReturnType<typeof buildModels>

// Software WebGL runs the same PBR and HDR passes once, then composites
// the lit orthographic layers at full device resolution during combat.
function cacheLayers(studio: Studio, models:Models) {
  const {gpu,world}=studio
  const street=sheet(2048,1152)
  studio.resize(2048,1152)
  studio.render()
  street.drawImage(gpu.domElement,0,0)
  studio.background.visible=false
  const list=[...models.pieces,models.pad,models.lantern]
  const size=220
  const w=size*4,h=size*2
  studio.pose(undefined,w,h)
  gpu.setSize(w*2,h*2,false)
  list.forEach((piece,i)=>{
    piece.position.copy(anchor((i%4+0.5)*size+WIDTH/2-w/2,
      (Math.floor(i/4)+0.5)*size+HEIGHT/2-h/2+(i===6?0:57)))
    world.add(piece)
  })
  gpu.setRenderTarget(null)
  gpu.render(world,studio.camera)
  const frames=list.map((_,i)=>{
    const c=sheet(size*2)
    c.drawImage(gpu.domElement, i%4*size*2,Math.floor(i/4)*size*2,size*2,size*2,0,0,size*2,size*2)
    return c.canvas
  })
  studio.dispose()
  return { street:street.canvas, frames }
}

export class Stage {
  readonly canvas=document.createElement('canvas')
  private studio?:Studio
  private models?:Models
  cache?:ReturnType<typeof cacheLayers>
  private slots=plots.map(()=>new T.Group())
  private lanterns:T.Group[]=[]
  private last=plots.map(()=>-1)

  get live() { return !!this.studio }
  async init(art:HTMLImageElement) {
    const context=this.canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'high-performance'})
    const probe=context?.getExtension('WEBGL_debug_renderer_info')
    const device = context && probe ? context.getParameter(probe.UNMASKED_RENDERER_WEBGL) : ''
    const mode = new URLSearchParams(location.search).get('render')
    if (!context || mode === 'cached' || (!mode && /swiftshader|llvmpipe|software rasterizer/i.test(device))) {
      const load = async (name:string) => {
        const img=new Image()
        img.src='/art/rendered/'+name+'.webp'
        await img.decode()
        const c=sheet(img.width,img.height)
        c.drawImage(img,0,0)
        return c.canvas
      }
      const [street,...frames]=await Promise.all(['street','api','bamboo','tea','drum','spire','pad','tanglung'].map(load))
      this.cache={street,frames}
      return
    }
    const studio=new Studio(this.canvas,context,art,mode==='bake')
    const models=buildModels()
    if (mode==='bake') {
      const cache=this.cache=cacheLayers(studio,models)
      // The art build can export each lit layer as a lossless source image.
      Object.assign(window,{layers:[cache.street,...cache.frames]})
      return
    }
    this.studio=studio
    this.models=models
    this.canvas.id='stage'
    this.canvas.setAttribute('aria-hidden','true')
    document.getElementById('world')!.prepend(this.canvas)
    const ao=contact()
    this.slots.forEach((slot,i)=>{
      const p=plots[i]
      slot.position.copy(anchor(p.x,p.y))
      slot.add(ao.clone())
      studio.world.add(slot)
    })
    for (const [x,y,r,h] of lamps) {
      const lantern=models.lantern.clone()
      lantern.position.copy(anchor(x,y,h))
      lantern.scale.setScalar(r/31)
      studio.world.add(lantern)
      this.lanterns.push(lantern)
    }
  }
  resize(w:number,h:number) { this.studio?.resize(w,h) }

  draw(game:Game,view:View,preview:number,type:number,scaleX:number,scaleY:number) {
    const studio=this.studio,models=this.models
    if (!studio||!models) return
    studio.time.value=game.time
    studio.pose(view)
    this.slots.forEach((slot,i)=>{
      const t=game.units[i]
      const choice=t?.type??(preview===i ? type : -1)
      if (this.last[i]!==choice || !slot.children[1]) {
        if (slot.children[1]) slot.remove(slot.children[1])
        slot.add((models.pieces[choice]??models.pad).clone())
        this.last[i]=choice
      }
      const model=slot.children[1] as T.Group
      const k=1+((t?.level??1)-1)*0.07
      model.scale.set(k*scaleX,k*scaleY,k*scaleY)
      if(choice>=0) animateTower(model.children[1] as T.Group, choice, game.time+i,t?.recoil??0)
    })
    this.lanterns.forEach((lantern,i)=>{
      const [x,y,r,h]=lamps[i]
      const angle=swing(x,game.time)
      lantern.rotation.z=angle
      lantern.position.copy(anchor(x+angle*r,y,h))
    })
    studio.render()
  }
}
