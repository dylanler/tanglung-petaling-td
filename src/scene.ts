import { Stage, lamps, swing } from './render'
import { View } from './camera'
import {
  formation,
  Game,
  LION_DURATION,
  PACKET_COST,
  spirits,
  stats,
  towers,
  type Event,
  type Tower,
  type Enemy,
} from './game.ts'
import { at, clamp, distance, END, HEIGHT, plots, TILT, WIDTH, type Point } from './world.ts'

const TAU = Math.PI * 2
type Ctx = CanvasRenderingContext2D
const images: Record<string, HTMLImageElement> = {}
const types = [
  'petaling',
  'pad',
  'coin',
  'lion',
  'lantern',
  ...towers.map((t) => t.img),
  ...spirits.flatMap((s) => [s.img + '0', s.img + '1']),
]
export async function loadArt() {
  await Promise.all(
    types.map(async (name) => {
      const image = new Image()
      image.src = '/art/' + name + '.webp'
      await image.decode()
      images[name] = image
    }),
  )
}

function layer(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')!
}

// Build soft light falloffs once. The same textures light the ground and the moving sprites.
const lights = new Map<string, HTMLCanvasElement>()
function light(color: string) {
  if (!lights.has(color)) {
    const c = layer(192, 192)
    const g = c.createRadialGradient(96, 96, 0, 96, 96, 96)
    for (const [n, alpha] of [
      [0, 'ff'],
      [0.22, 'b0'],
      [0.55, '46'],
      [1, '00'],
    ] as const)
      g.addColorStop(n, color + alpha)
    c.fillStyle = g
    c.fillRect(0, 0, 192, 192)
    lights.set(color, c.canvas)
  }
  return lights.get(color)!
}

function glow(c: Ctx, x: number, y: number, rx: number, ry: number, col: string, opacity: number) {
  if (opacity <= 0) return
  c.save()
  c.globalAlpha *= Math.min(1, opacity)
  c.globalCompositeOperation = 'lighter'
  c.drawImage(light(col), x - rx, y - ry, rx * 2, ry * 2)
  c.restore()
}

function shadow(c: Ctx, x: number, y: number, rx: number, ry: number) {
  c.drawImage(light('#060214'), x - rx, y - ry, 2 * rx, 2 * ry)
}

// Composite octaves of random noise into a soft animated bank of low mist.
function mistTexture() {
  const c = layer(512, 256)
  for (let i = 0; i < 6; i++) {
    const n = layer(9 << i, 6 << i)
    const data = n.createImageData(n.canvas.width, n.canvas.height)
    for (let j = 0; j < data.data.length; j += 4) {
      data.data[j] = 122
      data.data[j + 1] = 133
      data.data[j + 2] = 255
      data.data[j + 3] = 255 * Math.random() ** 3
    }
    n.putImageData(data, 0, 0)
    c.globalAlpha = 0.8 / (1 + i)
    c.drawImage(n.canvas, 0, 0, 512, 256)
  }
  c.globalAlpha = 1
  c.globalCompositeOperation = 'destination-in'
  c.drawImage(light('#ffffff'), 0, 0, 512, 256)
  return c.canvas
}

type Fx = Exclude<Event, { kind: 'sound' | 'message' }> & { age: number }
type Spark = Point & { vx: number; vy: number; life: number; fade: number; color: string; size: number }
const lightSources = [
  [362, 195, 27],
  [441, 152, 14],
  [552, 144, 33],
  [655, 134, 34],
  [600, 42, 24],
  [756, 39, 15],
  [858, 117, 24],
  [1022, 115, 26],
  [1213, 146, 25],
  [38, 226, 24],
  [1436, 110, 24],
  [308, 154, 18],
  [1178, 250, 24],
  [1477, 385, 30],
  [224, 672, 33],
  [1420, 772, 24],
  [306, 700, 20],
  [84, 336, 18],
  [400, 254, 37],
  [608, 248, 34],
  [1297, 419, 67],
  [39, 99, 26],
  [864, 73, 13],
  [543, 202, 30],
]
const flares = Array.from({ length: 100 }, () => ({
  x: Math.random() * WIDTH,
  y: Math.random() * HEIGHT,
  speed: 0.3 + Math.random() * 0.7,
  seed: Math.random() * TAU,
}))
const prep = Array.from({ length: 10 }, (_, i) => formation(i + 1).slice(0, 3))

export class Scene {
  private ctx: Ctx
  private stage = new Stage()
  private view = new View()
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  async init() {
    await this.stage.init(images.petaling)
    this.resize()
  }

  screen(p:Point) {
    return this.view.matrix.transformPoint(p)
  }

  snapshot(game:Game) {
    if (!this.stage.live) return this.canvas
    this.draw(game,0)
    const c=layer(this.canvas.width,this.canvas.height)
    c.drawImage(this.stage.canvas,0,0)
    c.drawImage(this.canvas,0,0)
    return c.canvas
  }
  needsFrame = true
  private fog = layer(WIDTH / 3, HEIGHT / 3)
  private cloud = mistTexture()
  private effects: Fx[] = []
  private sparks: Spark[] = []
  private scaleY = 1
  private scaleX = 1
  private plotRadius = 60
  private time = 0
  private hover = -1
  private dragging: Point | null = null
  selected = -1
  building = -1

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    this.resize()
    new ResizeObserver(() => this.resize()).observe(canvas)
  }

  private resize() {
    const { width, height } = this.canvas.getBoundingClientRect()
    const ratio = Math.min(2,devicePixelRatio)
    this.canvas.width = Math.floor(width * ratio)
    this.canvas.height = Math.floor(height * ratio)
    this.stage.resize(this.canvas.width,this.canvas.height)
    this.needsFrame = true
    // Extremely tall layouts get slightly larger pieces to retain touch targets.
    const shape = height / HEIGHT / (width / WIDTH)
    this.scaleY = clamp(1 / shape, 0.78, 1.13)
    this.scaleX = clamp(shape ** 0.55, 0.96, 1.32)
    // Keep the hit area forgiving when the board is scaled down on phones.
    this.plotRadius = clamp((24 * WIDTH) / (width * this.scaleX), 60, 82)
  }

  point(clientX: number, clientY: number) {
    const box = this.canvas.getBoundingClientRect()
    return this.view.matrix.inverse().transformPoint({ x: ((clientX - box.left) / box.width) * WIDTH, y: ((clientY - box.top) / box.height) * HEIGHT })
  }

  pick(game: Game, p: Point) {
    const suggestion = this.planAt(game, p)
    if (suggestion) return suggestion.site
    for (let i = plots.length - 1; i >= 0; i--) {
      const t = game.units[i]
      const x = (p.x - plots[i].x) / this.scaleX
      const y = (p.y - plots[i].y) / this.scaleY
      const preview = this.selected === i && this.building >= 0
      if ((t || preview) && Math.abs(x) < 58 && y >= -135 && y < 12) return i
      if (Math.hypot(x, y * 1.55) < this.plotRadius) return i
    }
    return -1
  }

  planAt(game: Game, p: Point) {
    if (this.selected >= 0 || this.building >= 0) return
    return game.suggestedBuilds.find(({ site }) => {
      const center = plots[site]
      return Math.hypot((p.x - center.x) / this.scaleX, (p.y - center.y) / this.scaleY + 62) <= this.plotRadius * 0.6
    })
  }

  move(game: Game, p: Point | null, dragging = false) {
    this.view.aim(p)
    this.hover = p ? this.pick(game, p) : -1
    this.canvas.style.cursor = this.hover >= 0 ? 'pointer' : 'default'
    this.dragging = dragging ? p : null
  }

  reset() {
    this.effects.length = this.sparks.length = 0
    this.selected = this.building = this.hover = -1
    this.dragging = null
  }

  event(e: Event) {
    if (e.kind === 'sound' || e.kind === 'message') return
    if (e.kind === 'burst') {
      for (let i = 0; i < e.size * 0.24; ++i) {
        const angle = Math.random() * TAU,
          speed = (Math.random() * 2 + 0.3) * e.size
        this.sparks.push({
          ...e.p,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 80,
          life: 1,
          fade: 1.25 + Math.random() * 2,
          color: Math.random() < 0.19 ? '#fff5a2' : e.color,
          size: 1 + Math.random() * 2.2,
        })
      }
    }
    this.effects.push({ ...e, age: 0 })
  }

  private mist(g: Game) {
    const c = this.fog
    const t = this.time
    c.save()
    c.setTransform(1 / 3, 0, 0, 1 / 3, 0, 0)
    c.clearRect(0, 0, WIDTH, HEIGHT)
    c.fillStyle = '#090b29'
    c.globalAlpha = 0.062
    c.fillRect(0, 0, WIDTH, HEIGHT)
    for (let i = 0; i < 7; i++) {
      c.globalAlpha = 0.22
      c.drawImage(
        this.cloud,
        ((i * 663 + t * 13) % 2600) - 1020,
        ((i * 371) % 710) - 20 + 25 * Math.cos(t * 0.32 + i),
        1120,
        400,
      )
    }
    c.globalAlpha = 0.75
    c.drawImage(this.cloud, -475 + Math.sin(t * 0.23) * 150, 0, 1030, 510)
    c.globalCompositeOperation = 'destination-out'
    c.globalAlpha = 1
    const clear = (x: number, y: number, r: number) =>
      c.drawImage(light('#ffffff'), x - r, y - r * TILT, r * 2, r * 2 * TILT)
    clear(1352, 345, 416)
    clear(734, 78, 804)
    g.units.forEach((tower, i) => {
      if (tower) {
        const radius = stats(tower.type, tower.level).range
        const p = plots[i]
        clear(p.x, p.y - 39, radius * 1.27)
        if (tower.type === 0) clear(p.x, p.y, radius * 1.57)
      }
    })
    c.restore()
    this.ctx.drawImage(c.canvas, 0, 0, WIDTH, HEIGHT)
  }

  private ground(g: Game) {
    const c = this.ctx,
      t = this.time
    const cache=this.stage.cache
    if (!this.stage.live) c.drawImage(cache?.street??images.petaling,0,0,WIDTH,HEIGHT)
    this.needsFrame=false
    for(const [x,y,r] of lamps) {
      const a=swing(x,t)
      if(cache) {
        c.save()
        c.translate(x+a*r,y)
        c.rotate(a)
        c.scale(r/31,r/31)
        c.drawImage(cache.frames[6],-110,-110,220,220)
        c.restore()
      }
      glow(c,x,y,r*2.9,r*2.8,'#ff3811',0.18+0.055*Math.sin(x+t*3.7))
      glow(c,x,y,r*0.72,r*0.67,'#ffb023',0.46)
    }
    this.mist(g)
    for (const [x, y, r] of lightSources) {
      const intensity = 0.16 + 0.09 * Math.cos(t * 3 + x) + 0.045 * Math.sin(t * 6 + y)
      glow(c, x, y, r * 1.55, r * 1.55, '#ff7e24', intensity)
    }
    glow(c, 1349, 308, 140, 136, '#ff4210', 0.23 + 0.07 * Math.sin(t * 3))
    glow(c, 1349, 304, 51, 53, '#ffb631', 0.14 + 0.05 * Math.sin(t * 5))
    glow(c, 115, 221, 208, 99, '#802dff', 0.38 + 0.09 * Math.cos(t * 1.7))
    g.units.forEach((tower, i) => {
      if (!tower) return
      const p = plots[i]
      const def = towers[tower.type],
        r = stats(tower.type, tower.level).range
      const power = (this.stage.live ? 0.33 : 0.75) + 0.03 * Math.sin(t * 6 + i) + 0.02 * Math.cos(t * 11 + i)
      const lantern = tower.type === 0
      glow(c, p.x, p.y - 14, r, r * TILT, lantern ? '#ff6419' : '#ff933f', (lantern ? 0.53 : 0.27) * power)
      glow(c, p.x, p.y, 132, 61, def.color, power * 0.38)
      glow(c, p.x, p.y + 20, 58, 69, def.color, power * 0.18)
    })
    if (g.phase === 'prep') {
      // Golden directional glints follow the same curved track as spirits.
      for (const s of [410, 850, 1240, 1700, 2065]) {
        const p = at(s),
          ahead = at(s + 14)
        c.save()
        c.translate(p.x, p.y)
        c.scale(1, 0.82)
        c.rotate(Math.atan2((ahead.y - p.y) / 0.82, ahead.x - p.x))
        for (let i = 0; i < 3; i++) {
          c.save()
          c.translate(i * 12, 0)
          c.globalAlpha = 0.45 + 0.28 * Math.sin(t * 4 - i)
          c.shadowColor = '#ff9700'
          c.shadowBlur = 5
          c.strokeStyle = '#fff3be'
          c.lineWidth = 3.4
          c.beginPath()
          c.moveTo(-5, -8)
          c.lineTo(4, 0)
          c.lineTo(-5, 8)
          c.stroke()
          c.restore()
        }
        c.restore()
      }
    }
    for (const pool of g.pools) {
      c.save()
      c.translate(pool.x, pool.y)
      c.scale(1, TILT)
      c.globalAlpha = Math.min(1, pool.time * 2)
      const r = pool.radius
      glow(c, 0, 0, r, r, '#ffb22a', 0.7)
      c.beginPath()
      for (let i = 0; i <= 100; i++) {
        const a = (TAU * i) / 100,
          size = r * (0.93 + 0.04 * Math.sin(t * 4 + a * 7) + 0.025 * Math.cos(a * 13 + t * 3))
        c.lineTo(size * Math.cos(a), size * Math.sin(a))
      }
      c.fillStyle = '#cd6b19a0'
      c.fill()
      c.strokeStyle = '#ffda8e'
      c.lineWidth = 3
      c.stroke()
      for (let j = 0; j < 16; j++) {
        const f = (t * 0.95 + j * 0.37) % 1
        const x = Math.cos(j * 5) * r * 0.7
        const y = Math.sin(j * 9) * r * 0.5 - f * 60
        glow(c, x, y, 7 + f * 11, 8 + f * 19, '#ffe3ad', 0.65 * (1 - f))
      }
      c.restore()
    }
    const site = this.selected >= 0 ? this.selected : this.hover
    const tower = g.units[site]
    if (site >= 0 && (tower || this.building >= 0)) {
      const type = tower?.type ?? this.building
      const radius = stats(type, tower?.level || 1).range
      this.range(plots[site], radius, towers[type].color)
      if (type === 0) this.lanternPath(plots[site], radius)
    }
    c.imageSmoothingQuality = 'medium'
    for (let i = 0; i < plots.length; ++i) if (!g.units[i]) this.pad(i)
    if (this.selected < 0 && this.building < 0)
      for (const { site, type } of g.suggestedBuilds) this.suggestion(site, type)
  }

  private suggestion(site: number, type: number) {
    const c = this.ctx
    const tower = towers[type]
    const p = plots[site]
    c.save()
    c.translate(p.x, p.y - 62 * this.scaleY)
    c.scale(this.scaleX, this.scaleY)
    c.beginPath()
    c.arc(0, 0, 30, 0, TAU)
    c.fillStyle = '#190e24'
    c.fill()
    c.lineWidth = 3
    c.strokeStyle = tower.color
    c.stroke()
    glow(c, 0, 0, 48, 46, tower.color, 0.3)
    c.drawImage(images[tower.img], -24, -26, 48, 52)
    c.restore()
  }

  // Trace the part of the winding lane covered by a proposed or selected lantern.
  private lanternPath(p: Point, radius: number) {
    const c = this.ctx
    c.save()
    c.lineCap = 'round'
    c.beginPath()
    let inside = false
    for (let s = 0; s <= END; s += 6) {
      const q = at(s)
      const lit = distance(p, q) <= radius
      if (lit && inside) c.lineTo(q.x, q.y)
      else if (lit) c.moveTo(q.x, q.y)
      inside = lit
    }
    c.strokeStyle = '#9a281a88'
    c.lineWidth = 18
    c.stroke()
    c.strokeStyle = '#ffbd44'
    c.lineWidth = 6
    c.stroke()
    c.setLineDash([3, 33])
    c.lineDashOffset = -this.time * 42
    c.strokeStyle = '#fffbd4'
    c.lineWidth = 9
    c.stroke()
    c.restore()
  }

  private range(p: Point, radius: number, color: string) {
    const c = this.ctx
    c.save()
    c.translate(p.x, p.y)
    c.scale(1, TILT)
    c.beginPath()
    c.arc(0, 0, radius, 0, TAU)
    c.fillStyle = color + '1f'
    c.fill()
    c.strokeStyle = color + 'bd'
    c.lineWidth = 2.5
    c.stroke()
    c.setLineDash([6, 8])
    c.lineDashOffset = this.time * 8
    c.strokeStyle = '#ffebbdad'
    c.lineWidth = 1.5
    c.beginPath()
    c.arc(0, 0, radius - 6, 0, TAU)
    c.stroke()
    c.restore()
  }

  private pad(i: number) {
    const c = this.ctx,
      p = plots[i]
    const active = this.hover === i || this.selected === i
    const lit = this.building >= 0 || active
    c.save()
    c.translate(p.x, p.y)
    c.scale(this.scaleX, this.scaleY)
    if(!this.stage.live) shadow(c, 0, 12, 84, 39)
    if (!lit) {
      if (this.stage.live) {
        // Live pads are already in the WebGL layer below the canvas.
        c.fillStyle = '#0b082772'
        c.beginPath()
        c.ellipse(0, -6, 56, 33, 0, 0, TAU)
        c.fill()
      } else c.globalAlpha = 0.58
    }
    if (lit) glow(c, 0, 0, 104, 69, '#ffb440', 0.54)
    const w = active ? 112 : 104
    const cached = this.stage.cache
    if (cached || this.stage.live) {
      const preview = this.building>=0 && active
      if (cached) {
        if (preview) this.towerArt(this.building,1,0)
        else c.drawImage(cached.frames[5],-110,-167,220,220)
      }
      if (!preview && lit) glow(c, 0, -9, 48, 33, '#ffa323', 0.58 + 0.09 * Math.sin(this.time * 3 + i))
      c.restore()
      return
    }
    c.drawImage(images.pad, -w / 2, -w * 0.22, w, w * 0.49)
    c.translate(0, -4)
    if (this.building >= 0 && active) {
      c.globalAlpha = 0.8
      this.towerArt(this.building, 1, 0)
    } else {
      const pulse = lit ? 0.75 + 0.22 * Math.sin(this.time * 6 + i) : 0.38 + 0.1 * Math.sin(this.time * 3 + i)
      glow(c, 0, 0, 46, 25, '#ffab35', pulse)
      c.scale(active ? 1.2 : 1, active ? 1.08 : 0.9)
      c.beginPath()
      c.moveTo(-11, 0)
      c.lineTo(11, 0)
      c.moveTo(0, -11)
      c.lineTo(0, 11)
      c.lineWidth = 8
      c.strokeStyle = '#472211'
      c.lineCap = 'round'
      c.stroke()
      c.lineWidth = 5.5
      c.strokeStyle = lit ? '#fffece' : '#ffdf84'
      c.shadowColor = '#ffb522'
      c.shadowBlur = 7
      c.stroke()
    }
    c.restore()
  }

  private towerArt(type: number, level: number, recoil: number, placed=false) {
    const c = this.ctx,
      image = images[towers[type].img]
    const h = [153, 146, 151, 146, 179][type] * (1 + (level - 1) * 0.085)
    const w = (h * image.width) / image.height
    c.save()
    c.translate(0, 17)
    if (recoil > 0) {
      const kick = Math.sin((Math.PI * recoil) / 0.22)
      c.scale(1 + kick * 0.04, 1 - kick * 0.055)
      c.rotate(kick * 0.075)
    }
    const frame = this.stage.cache?.frames[type]
    if (frame) {
      const k=1+(level-1)*0.07
      c.translate(0,-17)
      c.scale(k,k)
      c.drawImage(frame,-110,-167,220,220)
    } else if (!placed||!this.stage.live) c.drawImage(image, -w / 2, -h, w, h)
    c.restore()
    if (type === 0) {
      const y = 20 - h * 0.5
      glow(c, 1, y, 93, 89, '#ff3505', 0.24 + Math.sin(this.time * 4) * 0.07)
      glow(c, 1, y+12, 31, 38, '#ffb72d', 0.49 + Math.sin(this.time * 7) * 0.16)
    } else if (type === 4) {
      glow(c, -5, -h * 0.64, 70, 88, '#4ccaff', 0.39 + Math.cos(this.time * 9) * 0.1)
    } else if (type === 2) {
      for (let j = 0; j < 4; j++) {
        const a = (this.time * 0.46 + j * 0.25) % 1
        glow(c, -35 + Math.cos(a * 8) * 7, -h * 0.52 - a * 45, 10 + a * 6, 12 + a * 11, '#ffdda4', 0.54 * (1 - a))
      }
    }
    if (recoil > 0) glow(c, type === 1 ? -38 : 0, -h * 0.58, 66, 66, towers[type].color, recoil * 2.3)
    if (level > 1) {
      for (let i = 0; i < level; ++i) {
        c.save()
        c.translate(17 * (i - (level - 1) / 2), 15)
        c.rotate(Math.PI / 4)
        c.fillStyle = '#ffdd61'
        c.strokeStyle = '#642413'
        c.lineWidth = 3
        c.strokeRect(-5, -5, 10, 10)
        c.fillRect(-5, -5, 10, 10)
        glow(c, 0, 0, 14, 14, '#ffbd26', 0.54)
        c.restore()
      }
    }
  }

  private tower(t: Tower, i: number) {
    const c = this.ctx,
      p = plots[i]
    c.save()
    c.translate(p.x, p.y)
    c.scale(this.scaleX, this.scaleY)
    if(!this.stage.live) {
      shadow(c, 3, 1, 114, 49)
      shadow(c, 0, 0, 87, 36)
    }
    if (this.selected === i || this.hover === i) glow(c, 0, -50, 145, 126, '#ffc949', 0.46)
    this.towerArt(t.type, t.level, t.recoil,true)
    c.restore()
  }

  private enemy(e: Enemy, scout = false) {
    const c = this.ctx,
      info = spirits[e.type]
    const phase = this.time * (scout ? 3.6 : 10 * (1 - e.slow)) + e.id * 4
    const h = info.size,
      bounce = Math.sin(phase)
    const frame = Number(!scout && bounce > 0)
    const img = images[info.img + frame]
    const w = (h * img.width) / img.height
    const ahead = at(e.s + 12)
    c.save()
    c.translate(e.x, e.y)
    c.scale(this.scaleX, this.scaleY)
    shadow(c, 0, 0, h * 0.65, h * 0.25)
    if (e.lit > 0) {
      glow(c, 0, 0, 64, 28, '#ff9c17', 0.85)
      c.beginPath()
      c.ellipse(0, 0, 33, 12, 0, 0, TAU)
      c.strokeStyle = '#fff190'
      c.lineWidth = 3
      c.stroke()
    }
    glow(c, 0, -h * 0.38, h * 0.9, h * 0.85, info.color, 0.34 + 0.05 * bounce)
    if (e.slow > 0) glow(c, 0, 0, h * 0.68, 12, '#ffaa12', 0.52)
    if (ahead.x < e.x) c.scale(-1, 1)
    c.translate(0, bounce * (e.type <= 1 ? 4 : 2))
    c.drawImage(img, -w / 2, -h, w, h)
    if (e.flash > 0) {
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.globalAlpha = e.flash * 3.5
      c.drawImage(img, -w / 2, -h, w, h)
      c.restore()
    }
    c.restore()
  }

  private healthBar(e: Enemy) {
    const c = this.ctx
    const width = e.type === 3 ? 94 : 49
    c.save()
    c.translate(e.x - width / 2, e.y - (spirits[e.type].size + 13) * this.scaleY)
    c.fillStyle = '#160c22'
    c.fillRect(-2, -2, width + 4, 10)
    const pct = e.hp / e.max
    c.fillStyle = pct > 0.5 ? '#87ee57' : pct > 0.24 ? '#ffbe32' : '#ff5c31'
    c.fillRect(0, 0, width * pct, 6)
    if (e.lit > 0) {
      const size = 29 * this.scaleX
      const y = -size - 4 + Math.cos(this.time * 5 + e.id) * 2
      c.translate(width / 2, y)
      c.scale(1, this.scaleY / this.scaleX)
      glow(c, 0, 0, size, size, '#ff6a10', 0.65)
      c.drawImage(images.lantern, -size / 2, -size / 2, size, size * 1.41)
      glow(c, 0, 0, size / 2, size / 2, '#ffe03d', 0.5)
    }
    c.restore()
  }

  private attacks(g: Game) {
    const c = this.ctx
    for (const shot of g.shots) {
      const { type, origin, aim } = shot
      for (let i = 7; i >= 0; --i) {
        const a = Math.max(0, shot.age / shot.travel - i * 0.029)
        const x = origin.x * (1 - a) + aim.x * a
        const y = origin.y * (1 - a) + (aim.y - 25) * a - Math.sin(a * Math.PI) * (type === 0 ? 13 : 74)
        const size = (1 - i / 9) * (type === 0 ? 6 : 9)
        const color = type === 2 ? '#ffc13e' : '#ff5212'
        glow(c, x, y, size * 3.5, size * 3.5, color, 0.54)
        c.fillStyle = i === 0 && type === 1 ? '#3b1b12' : i > 3 ? color : '#fff591'
        c.beginPath()
        c.arc(x, y, size, 0, TAU)
        c.fill()
        if (i === 0 && type === 1) {
          c.lineWidth = 2
          c.strokeStyle = '#ffb127'
          c.stroke()
        }
      }
    }
    if (g.lion >= 0) {
      const s = END * (1 - g.lion / LION_DURATION)
      const p = at(s)
      c.save()
      for (let i = 31; i >= 0; --i) {
        if (s + i * 18 > END) continue
        const q = at(s + i * 18),
          f = (32 - i) / 32
        glow(c, q.x, q.y, 139, 89, i < 7 ? '#ffb900' : '#ff2804', f * 0.57)
        // Two streams of glowing paper and sparks fan out behind the lion.
        for (const sign of [-1, 1]) {
          const a = this.time * 8 + i * 3.7 + sign
          c.save()
          c.translate(q.x + Math.sin(a) * (155 - 104 * f), q.y + (sign * 64 + Math.cos(a) * 26) - i * 2)
          c.rotate(a)
          glow(c, 0, 0, 20, 20, '#ff8522', f)
          c.globalAlpha = f
          c.fillStyle = i % 2 === 0 ? '#fff39b' : '#ef2b0b'
          c.fillRect(-3, -7, 6, 14)
          c.restore()
        }
        if (i % 6 === 0) {
          c.save()
          c.strokeStyle = i < 7 ? '#fff584' : '#ff822c'
          c.lineWidth = 5 * f
          c.shadowColor = '#ff4a00'
          c.shadowBlur = 10
          c.globalAlpha = f
          c.beginPath()
          c.ellipse(q.x, q.y, 170 - i * 3, 107 - i * 2, 0, 0, TAU)
          c.stroke()
          c.restore()
        }
      }
      c.translate(p.x, p.y - 47 + Math.sin(g.lion * 23) * 13)
      c.scale(this.scaleX, this.scaleY)
      c.rotate(0.19 * Math.sin(g.lion * 17))
      c.shadowBlur = 32
      c.shadowColor = '#ffc316'
      c.drawImage(images.lion, -82, -90, 164, 178)
      c.restore()
    }
  }

  // A profitable packet sends three strands of gold silk home to the arch.
  private silk(p: Point, age: number) {
    const c = this.ctx
    const arch = at(END)
    const endY = arch.y - 61
    for (let i = 0; i < 3; i++) {
      const head = (age - 0.08 * i) * 1.7
      if (head <= 0 || head >= 1.45) continue
      const steps = 22
      for (let j = steps; j >= 0; j--) {
        const t = head - j * 0.018
        if (t < 0 || t > 1) continue
        const opacity = (1 - j / steps) ** 2
        const arc = Math.sin(Math.PI * t)
        const x = p.x + (arch.x - p.x) * t
        const y = p.y + (endY - p.y) * t - arc * (83 + 37 * i + 44 * Math.sin(t * TAU + i))
        glow(c, x, y, 54, 31, i === 1 ? '#ffda42' : '#ff531c', 0.28 * opacity)
        glow(c, x, y, 21, 10, '#ffea64', 0.65 * opacity)
        c.globalAlpha = Math.sqrt(opacity)
        c.fillStyle = j % 2 ? '#fff4aa' : '#ff9c2c'
        c.fillRect(x, y + Math.sin(j * 13 + i) * j * 1.7, 7, 4)
        c.globalAlpha = 1
        if (!j) c.drawImage(images.coin, x - 15, y - 15, 30, 30)
      }
    }
    const arrival = clamp((age - 0.52) * 2.1, 0, 1)
    const intensity = Math.sin(arrival * Math.PI)
    glow(c, arch.x, endY, 222, 194, '#ff9612', intensity)
    glow(c, arch.x, endY, 190, 11, '#fff7ba', intensity)
  }

  // Each marked spirit releases its own lantern. Positions are sampled from the
  // simulation clock so the silk trails freeze with the action, even at 2×.
  private festival(fx: Extract<Fx, { kind: 'release' }>) {
    const c = this.ctx
    const { age, targets, reward, p } = fx
    const fade = Math.min(1, (1 - age) * 4)
    const intensity = Math.min(0.58, 0.96 / targets.length)
    c.fillStyle = 'rgba(15, 3, 30, ' + 0.29 * fade + ')'
    c.fillRect(0, 0, WIDTH, HEIGHT)
    if (reward > PACKET_COST && !this.reduced.matches) this.silk(p, age)
    targets.forEach(({ x, y }, i) => {
      const t = clamp((age - (i % 5) * 0.028) * 1.15, 0, 1)
      const spread = Math.min(1, t * 2.8)
      const r = 122 * (1 - (1 - spread) ** 3)
      c.save()
      c.translate(x, y)
      glow(c, 0, -18, 130, 135, '#ff6c08', intensity * (1 - spread))
      c.globalAlpha = 1 - spread
      c.lineWidth = 5
      c.strokeStyle = '#fff4a9'
      c.beginPath()
      c.ellipse(0, 0, r, r * TILT, 0, 0, TAU)
      c.stroke()
      // Cascading gold willow sparks with a trailing ember at each tip.
      const arc = Math.sqrt(t)
      c.lineWidth = 2.6
      for (let j = 0; j < 20; j++) {
        const angle = j * TAU / 20 + i
        const dx = Math.cos(angle) * (j % 2 ? 151 : 208)
        const dy = Math.sin(angle) * 153 - 136
        const tail = Math.max(0, arc - 0.14 * (1 - t))
        c.globalAlpha = (1 - t) * fade
        c.strokeStyle = j % 2 ? '#ff7329' : '#ffde62'
        c.beginPath()
        c.moveTo(dx * tail, dy * tail + tail ** 3 * 117)
        c.lineTo(dx * arc, dy * arc + arc ** 3 * 117)
        c.stroke()
        glow(c, dx * arc, dy * arc + arc ** 3 * 117, 11, 11, '#ffce46', intensity * spread)
      }
      c.globalAlpha = fade
      // Hold the globes below the title for a beat before they drift off-screen.
      const rise = clamp(y - 190, 52, 146)
      const lift = this.reduced.matches ? 55 : rise * (1 - (1 - t) ** 6) + 165 * t ** 3
      const drift = this.reduced.matches ? 0 : Math.sin(t * 3 + i * 2) * t * 61
      c.translate(drift, -lift - 29)
      c.scale(this.scaleX, this.scaleY)
      c.rotate(0.18 * Math.sin(i + t * 6))
      const size = 34 + 40 * Math.sin(t * Math.PI)
      glow(c, 0, 0, size * 1.8, size * 2, '#ff6214', intensity)
      c.drawImage(images.lantern, -size / 2, -size / 2, size, size * 1.41)
      glow(c, 0, 0, size * 0.58, size * 0.62, '#ffbc29', intensity)
      c.restore()
    })
  }

  private particles(dt: number) {
    const c = this.ctx,
      t = this.time
    for (const f of flares) {
      const x = (f.x + Math.sin(t * f.speed + f.seed) * 20 + WIDTH) % WIDTH
      const y = HEIGHT - ((t * 28 * f.speed + f.y) % HEIGHT)
      const a = Math.max(0, Math.sin(t * 1.74 * f.speed + f.seed))
      if (a <= 0) continue
      const r = 2 * f.speed
      glow(c, x, y, r * 7, r * 7, '#ffa732', a * 0.62)
      c.fillStyle = '#ffe99b'
      c.globalAlpha = a
      c.fillRect(x - r / 2, y - r, 1.6 * r, 2 * r)
    }
    c.globalAlpha = 1
    for (const s of this.sparks) {
      s.x += dt * s.vx
      s.y += dt * s.vy
      s.vy += dt * 255
      s.life = Math.max(0, s.life - dt * s.fade)
      glow(c, s.x, s.y, 11, 11, s.color, s.life)
      c.globalAlpha = s.life
      c.fillStyle = s.color
      c.fillRect(s.x, s.y, s.size, s.size * 1.6)
      c.globalAlpha = 1
    }
    this.sparks = this.sparks.filter((s) => s.life > 0)
    for (const fx of this.effects) {
      if (fx.kind === 'release' || fx.kind === 'burst') continue
      const { p, age } = fx
      c.save()
      if (fx.kind === 'text') {
        c.globalAlpha = Math.min(1, (1 - age) * 3)
        c.font = '900 23px "Nunito Sans Variable",sans-serif'
        c.textAlign = 'center'
        c.lineWidth = 4
        c.strokeStyle = '#250f1d'
        c.fillStyle = fx.color
        const y = p.y - 38 - age * 62
        c.strokeText(fx.label, p.x, y)
        c.fillText(fx.label, p.x, y)
        if (fx.label[0] === '+' && !fx.label.includes('RM')) c.drawImage(images.coin, p.x - 44, y - 17, 19, 19)
      } else if (fx.kind === 'bolt') {
        const { origin } = fx
        c.globalAlpha = 1 - age
        c.beginPath()
        c.moveTo(origin.x, origin.y)
        for (let i = 1; i < 12; i++) {
          c.lineTo(
            origin.x + ((p.x - origin.x) * i) / 12 + Math.random() * 19 - 9,
            origin.y + ((p.y - origin.y) * i) / 12 + Math.random() * 31 - 15,
          )
        }
        c.lineTo(p.x, p.y)
        c.strokeStyle = '#59bdff'
        c.lineWidth = 7
        c.shadowBlur = 15
        c.shadowColor = '#29baff'
        c.stroke()
        c.lineWidth = 2.5
        c.strokeStyle = '#faffff'
        c.stroke()
      } else {
        const r = fx.size * (0.1 + 0.9 * Math.sqrt(age))
        c.globalAlpha = 1 - age
        c.beginPath()
        c.ellipse(p.x, p.y, r, r * TILT, 0, 0, TAU)
        c.strokeStyle = fx.color
        c.lineWidth = 4 * (1 - age) + 1
        c.stroke()
        c.globalAlpha *= 0.13
        c.fillStyle = fx.color
        c.fill()
      }
      c.restore()
      fx.age += dt * { text: 1, ring: 1.93, bolt: 4 }[fx.kind]
    }
    this.effects = this.effects.filter((f) => f.age < 1)
  }

  draw(g: Game, dt: number) {
    const c = this.ctx
    this.time = g.time
    this.view.update(g,this.selected,dt)
    this.stage.draw(g,this.view,this.selected>=0?this.selected:this.hover,this.building,this.scaleX,this.scaleY)
    c.resetTransform()
    c.clearRect(0,0,this.canvas.width,this.canvas.height)
    const matrix = new DOMMatrix().scale(this.canvas.width/WIDTH,this.canvas.height/HEIGHT).multiply(this.view.matrix)
    c.setTransform(matrix)
    c.lineJoin = 'round'
    c.imageSmoothingQuality = 'low'
    this.ground(g)
    // Keep Ang Pau and kill flashes behind every surviving spirit.
    for (const fx of this.effects) {
      if (fx.kind === 'release') {
        this.festival(fx)
        fx.age += dt * 0.56
      } else if (fx.kind === 'burst') {
        glow(c, fx.p.x, fx.p.y, fx.size, fx.size * 0.83, fx.color, 0.64 * (1 - fx.age))
        fx.age += dt * 3.2
      }
    }
    const order: { y: number; draw: () => void }[] = []
    g.units.forEach((t, i) => {
      if (t) order.push({ y: plots[i].y, draw: () => this.tower(t, i) })
    })
    for (const e of g.enemies) order.push({ y: e.y, draw: () => this.enemy(e) })
    if (g.phase === 'prep') {
      const scouts = prep[g.wave - 1] ?? formation(g.wave)
      ;[259, 187, 119].forEach((s, i) => {
        const p = at(s)
        const scout = {
          ...p,
          y: p.y + [0, -10, 9][i],
          s,
          id: i,
          type: scouts[i],
          hp: 1,
          max: 1,
          speed: 0,
          offset: 0,
          flash: 0,
          slow: 0,
          lit: 0,
        }
        order.push({ y: p.y, draw: () => this.enemy(scout, true) })
      })
    }
    order.sort((a, b) => a.y - b.y).forEach((o) => o.draw())
    c.imageSmoothingQuality = 'low'
    this.attacks(g)
    this.particles(dt)
    if (this.dragging && this.hover < 0 && this.building >= 0) {
      c.save()
      c.translate(this.dragging.x, this.dragging.y)
      c.globalAlpha = 0.8
      this.towerArt(this.building, 1, 0)
      c.restore()
    }
    if (g.damageFlash > 0) {
      const red = c.createRadialGradient(WIDTH / 2, HEIGHT / 2, 250, WIDTH / 2, HEIGHT / 2, 800)
      red.addColorStop(0, '#ed210000')
      red.addColorStop(1, '#ed2100')
      c.globalAlpha = g.damageFlash
      c.fillStyle = red
      c.fillRect(0, 0, WIDTH, HEIGHT)
      c.globalAlpha = 1
    }
    for (const e of g.enemies) if (e.hp > 0) this.healthBar(e)
  }
}
