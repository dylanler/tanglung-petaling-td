import { HEIGHT, WIDTH, TILT, plots, clamp, type Point } from './world'
import { type Game } from './game'

class Spring {
  private speed = 0
  constructor(public value = 0) {}
  follow(target: number, dt: number, frequency = 6) {
    // Exact critically damped solution, including long frames on mobile.
    const d = this.value - target
    const decay = Math.exp(-frequency*dt)
    const v = this.speed + frequency*d
    this.value = target + (d+v*dt)*decay
    this.speed = (this.speed-frequency*v*dt)*decay
  }
}

export class View {
  private x = new Spring()
  private y = new Spring()
  private yaw = new Spring()
  private zoom = new Spring(1.067)
  private pointer: Point | null = null
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  offsetX = 0
  offsetY = 0
  matrix = new DOMMatrix()

  get scale() { return this.zoom.value }
  get angle() { return this.yaw.value }

  aim(p:Point|null) { this.pointer=p }

  update(game:Game, selected:number, dt:number) {
    const p=plots[selected]
    const x=this.pointer ? clamp(this.pointer.x/WIDTH*2-1,-1,1) : 0
    const y=this.pointer ? clamp(this.pointer.y/HEIGHT*2-1,-1,1) : 0
    const combat=game.phase==='combat'
    const t=game.time
    const still=this.reduced.matches
    const f=still ? 4 : dt
    this.yaw.follow(still?0:0.008*x+0.003*Math.sin(t*0.37),f,4.4)
    this.zoom.follow(still?1.018:p?1.057:combat?1.022:1.034+0.002*Math.cos(t*0.63),f,4.8)
    this.x.follow(still?0:p?(p.x-WIDTH/2)*0.048:x*7,f)
    this.y.follow(still?0:p?(p.y-HEIGHT/2)*0.042:y*3.8,f)
    const impact=still ? 0 : 5*game.damageFlash+(game.lion>=0?2*(1-game.lion/1.65):0)
    this.offsetX=this.x.value+impact*Math.sin(t*57)
    this.offsetY=this.y.value+impact*Math.cos(t*49)
    // Projection of the XZ ground plane. Input, HUD, decals and WebGL share one camera.
    const c=Math.cos(this.angle), s=Math.sin(this.angle)
    this.matrix=new DOMMatrix().translate(WIDTH/2,HEIGHT/2).scale(this.scale)
      .translate(-this.offsetX,-this.offsetY).multiply(new DOMMatrix([c,s*TILT,-s/TILT,c,0,0]))
      .translate(-WIDTH/2,-HEIGHT/2)
  }
}
