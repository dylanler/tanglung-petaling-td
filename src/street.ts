import * as T from 'three'
import { sheet, texture, randomStream, finish, type Paint } from './materials'
import { HEIGHT, TILT, WIDTH } from './world'

export const slope = Math.sqrt(1 - TILT * TILT)
// Project a feature from the illustrated street onto a plane at the specified altitude.
export function anchor(x: number, y: number, h = 0) {
  return new T.Vector3(x - WIDTH / 2, h, (y - HEIGHT / 2 + slope * h) / TILT)
}

// Boundary of the five-foot ways, in the same coordinates as the lane spline.
const walls = [[0,180],[84,149],[124,90],[164,0],[220,0],[264,106],[309,242],[464,211],
  [607,170],[748,143],[924,159],[1100,202],[1240,207],[1536,151]]
function profile(x: number) {
  for (let i=1;i<walls.length;i++) {
    const [x1,y1]=walls[i], [x0,y0]=walls[i-1]
    if (x<=x1) return y0+(y1-y0)*(x-x0)/(x1-x0)
  }
  return 151
}
function relief(x: number, y: number) {
  const building = (profile(x)-y-28)*1.17
  const portal = Math.min((x-1140)*1.85,(1536-x)*5,(338+(x-1190)*0.45-y)*1.25, (y-75)*1.9)
  const near = Math.min((y-282-x*0.9)*1.35, (625-x)*1.1)
  const corner = Math.min((x-1030)*1.1,(y-860+(x-1030)*0.7)*1.5)
  return Math.max(0,Math.min(192,Math.max(building,portal,near,corner)))
}

function pigment(c: Paint, x:number,y:number,sx:number,sy:number,color:string) {
  c.save()
  c.translate(x,y)
  c.scale(sx,sy)
  const light = c.createRadialGradient(0,0,0,0,0,1)
  light.addColorStop(0,color)
  light.addColorStop(1,color+'00')
  c.fillStyle=light
  c.fillRect(-1,-1,2,2)
  c.restore()
}

function wetMaps(image: HTMLImageElement) {
  const w = image.width, h = image.height
  const a = sheet(w,h)
  a.drawImage(image,0,0)
  const pixels = a.getImageData(0,0,w,h)
  const n = sheet(w,h)
  const normals = n.createImageData(w,h)
  const sheen = sheet(w,h)
  sheen.fillRect(0,0,w,h)
  sheen.scale(w/WIDTH,h/HEIGHT)
  sheen.globalCompositeOperation = 'lighter'
  // Reflected shop lights break up along the joints between paving stones.
  const rng = randomStream(140)
  for (const [x,y,length,color] of [
    [75,173,87,'#a973ff'],[365,220,120,'#ff6721'],[407,208,192,'#ff9c3c'],[449,202,104,'#ff4a15'],
    [539,189,158,'#fc503c'],[626,154,161,'#ff9746'],[669,153,90,'#ff8215'],[748,132,145,'#ff4326'],
    [825,136,129,'#ff912a'],[955,158,159,'#ff4057'],[1025,180,207,'#15bfc8'],[1131,191,124,'#ffd13e'],
    [1313,396,130,'#ff7818'],[1369,387,130,'#ff4614'],[1481,440,110,'#ff7f19'],
    [97,381,96,'#ff222b'],[193,434,102,'#f05071']
  ] as const) {
    sheen.globalAlpha=0.25
    pigment(sheen,x,y+length*0.39,60,length*0.8,color)
    for (let i=0;i<length*1.1;i++) {
      const f=rng()
      sheen.globalAlpha=(1-f)*0.7
      pigment(sheen,x+(rng()-0.5)*(18+f*47),y+f*length,4+rng()*18,0.58+rng()*3,color)
    }
  }
  const heights=new Float32Array(w*h)
  const data=pixels.data
  for (let i=0;i<heights.length;i++) {
    const j=i*4
    const lum=(data[j]+2*data[j+1]+data[j+2])/1020
    heights[i]=Math.min(0.52,lum)*1.55+rng()*0.045
  }
  // RG is tangent normal, B is micro-roughness, A masks walls and foliage.
  for(let x=0;x<w;x++) {
    const u=x*WIDTH/w
    for(let y=0;y<h;y++) {
      const v=y*HEIGHT/h, i=x+y*w, j=i*4
      const ground = relief(u,v)===0
      const dx=heights[i-1]-heights[i+1]
      const dy=heights[i+w]-heights[i-w]
      const f = Math.sin(u*0.025+Math.cos(v*0.057))*Math.cos(v*0.13+0.4*Math.sin(u*0.27))
      normals.data[j]=128+dx*82
      normals.data[j+1]=128+dy*105
      normals.data[j+2]=ground ? 135+33*f-heights[i]*112 : 216
      normals.data[j+3]=ground?255:128
      if (ground) {
        data[j]=data[j]*0.96
        data[j+1]=data[j+1]*1.12
        data[j+2]=data[j+2]*1.06
      }
    }
  }
  a.putImageData(pixels,0,0)
  n.putImageData(normals,0,0)
  const maps=[texture(a),texture(n,false),texture(sheen)]
  for(const m of maps) m.wrapS=m.wrapT=T.ClampToEdgeWrapping
  return maps
}

export function street(image: HTMLImageElement, clock: T.IUniform<number>) {
  const geo = new T.PlaneGeometry(WIDTH, HEIGHT, 256, 144)
  const pos = geo.getAttribute('position')
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+WIDTH/2, y=HEIGHT/2-pos.getY(i)
    const point=anchor(x,y,relief(x,y))
    pos.setXYZ(i,point.x,point.y,point.z)
  }
  geo.computeVertexNormals()
  const [map, surface, shop] = wetMaps(image)
  const mat = finish('stone',0xffffff,0.82,0.1)
  mat.map=map
  mat.roughnessMap=surface
  mat.normalMap=surface
  mat.normalScale.set(0.63,0.63)
  mat.envMapIntensity=0.53
  // The original painting supplies baked diffuse light. Retain it under
  // the real-time key, then add the view-dependent wet stone specular.
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.marketTime=clock
    shader.uniforms.shops={value:shop}
    shader.fragmentShader = 'uniform float marketTime; uniform sampler2D shops;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        vec4 wet = texture2D(roughnessMap,vRoughnessMapUv);
        wet.a=step(0.75,wet.a);
        float roughnessFactor = max(0.19,wet.b);
      `)
      .replace('#include <normal_fragment_maps>',`
        vec2 slope = (wet.rg*2.-1.)*normalScale;
        vec2 waves = vec2(sin(vMapUv.y*987.+marketTime*3.2),cos(vMapUv.x*302.-marketTime*2.6));
        slope += 0.017*waves*wet.a;
        normal=normalize(tbn*vec3(slope,1.));
      `)
      .replace('#include <opaque_fragment>',`
        vec3 base=diffuseColor.rgb;
        vec3 reflected=texture2D(shops,vMapUv + slope*.012 + waves*.00085).rgb;
        float luminance=max(base.r,max(base.g,base.b));
        float lamps=smoothstep(.32,1.,luminance);
        vec3 illumination=mix(vec3(0.56,0.66,0.74),vec3(1.),lamps);
        outgoingLight = base * (illumination + vec3(1.48,0.91,0.72)*lamps)
          + 0.10*totalDiffuse + vec3(.006,.007,.014)
          + wet.a*(totalSpecular*0.235 + reflected*(0.15+0.36*wet.r));
        #include <opaque_fragment>
      `)
  }
  const mesh = new T.Mesh(geo,mat)
  mesh.receiveShadow=true
  return mesh
}
