import { at, END, distance, plots, type Point } from './world.ts'

export const towers = [
  {
    name: 'Tanglung Api',
    img: 'api',
    title: 'Tanglung Api',
    role: 'Ember bolts',
    desc: 'Fires quick ember bolts. Spirits in its light can be caught in an Ang Pau burst. Spread lanterns to catch more.',
    color: '#ff9244',
    price: 80,
    range: 260,
    power: 20,
    interval: 0.7,
  },
  {
    name: 'Meriam Buluh',
    img: 'bamboo',
    title: 'Meriam Buluh',
    role: 'Splash damage',
    desc: 'Blasts groups of spirits with a firecracker that bursts on impact.',
    color: '#ade774',
    price: 120,
    range: 290,
    power: 53,
    interval: 1.85,
  },
  {
    name: 'Teh Tarik',
    img: 'tea',
    title: 'Teh Tarik Alchemist',
    role: 'Slow & splash',
    desc: 'Pours a steaming pool of golden tea that damages and slows spirits passing through it.',
    color: '#ffc25b',
    price: 100,
    range: 245,
    power: 12,
    interval: 2.1,
  },
  {
    name: 'Gendang',
    img: 'drum',
    title: 'Gendang Resonator',
    role: 'Attack speed',
    desc: 'Quickens nearby towers with a steady beat. Only the strongest rhythm applies.',
    color: '#ff8069',
    price: 140,
    range: 320,
    power: 35,
    interval: 1.6,
  },
  {
    name: 'Keris Spire',
    img: 'spire',
    title: 'Keris Spire',
    role: 'Precision lightning',
    desc: 'Calls down lightning on the strongest spirit in range. Deals double damage to a Colossus.',
    color: '#65dbff',
    price: 180,
    range: 345,
    power: 98,
    interval: 1.55,
  },
] as const

export const spirits = [
  {
    name: 'Bayang Rimba',
    img: 'bayang',
    speed: 91,
    hp: 1,
    reward: 8,
    damage: 1,
    size: 72,
    color: '#b850ff',
    desc: 'Shadow spirits that swarm the lane in packs.',
  },
  {
    name: 'Pontianak Wisp',
    img: 'wisp',
    speed: 109,
    hp: 1.25,
    reward: 11,
    damage: 2,
    size: 85,
    color: '#4fffee',
    desc: 'Swift, resilient ghosts that drift through the mist.',
  },
  {
    name: 'Toyol Sprinter',
    img: 'toyol',
    speed: 161,
    hp: 0.68,
    reward: 7,
    damage: 1,
    size: 62,
    color: '#bcff54',
    desc: 'Fast little thieves. Tea pools slow their dash.',
  },
  {
    name: 'Hantu Galah Colossus',
    img: 'galah',
    speed: 59,
    hp: 9,
    reward: 70,
    damage: 8,
    size: 133,
    color: '#ff473b',
    desc: 'A towering boss. Resists slows and hits the shrine hard.',
  },
] as const

const formations = [
  '000000000',
  '000220002222',
  '00100110011001',
  '222200110022220011',
  '00001100223001122',
  '1101101122220011110022',
  '22220011110022221111002222',
  '0111100222300111122220011',
  '222220110110110220112220111110022',
  '11002222111030002222111100112230011',
]
const health = [72, 113, 157, 202, 253, 345, 425, 510, 620, 725]
export function formation(wave: number) {
  if (wave <= 10) return Array.from(formations[wave - 1], Number)
  const group = formations[5 + (wave % 5)] + '022111' + (wave % 3 === 0 ? '3' : '')
  return Array.from(group, Number)
}

const toyolPlans = [
  { site: 1, type: 2 },
  { site: 6, type: 0 },
] as const

export type Tower = { type: number; level: number; spent: number; cooldown: number; recoil: number }
export function stats(type: number, level: number) {
  const def = towers[type]
  return {
    range: def.range + (level - 1) * 22,
    power: type === 3 ? 35 + (level - 1) * 15 : Math.round(def.power * [1, 1.72, 2.75][level - 1]),
    interval: def.interval * [1, 0.94, 0.87][level - 1],
    radius: (type === 2 ? 90 : 104) + 12 * (level - 1),
    slow: 0.44 + 0.08 * (level - 1),
  }
}
export function upgradeCost(t: Tower) {
  return Math.round((towers[t.type].price * (t.level === 1 ? 0.85 : 1.4)) / 5) * 5
}
export function sellValue(t: Tower) {
  return Math.floor(t.spent * 0.7)
}
export type Enemy = Point & {
  type: number
  id: number
  s: number
  hp: number
  max: number
  speed: number
  flash: number
  slow: number
  offset: number
  lit: number
}
export type Shot = {
  type: number
  origin: Point
  aim: Enemy
  travel: number
  age: number
  power: number
  radius: number
  slow: number
}
export type Pool = Point & { time: number; radius: number; slow: number; power: number }
export type Sound =
  | 'click'
  | 'build'
  | 'upgrade'
  | 'coin'
  | 'gong'
  | 'ember'
  | 'cannon'
  | 'tea'
  | 'drum'
  | 'thunder'
  | 'hurt'
  | 'lion'
  | 'profit'
  | 'angPau'
  | 'victory'
  | 'defeat'
export type Event =
  | { kind: 'sound'; name: Sound }
  | { kind: 'burst'; p: Point; color: string; size: number }
  | { kind: 'ring'; p: Point; color: string; size: number }
  | { kind: 'text'; p: Point; label: string; color: string }
  | { kind: 'bolt'; p: Point; origin: Point }
  | { kind: 'release'; p: Point; targets: Point[]; reward: number }
  | { kind: 'message'; label: string }

export const LION_DURATION = 1.65
export const WAVE_REWARD = 45
export const PACKET_COST = 20
export const PACKET_RATE = 10
const LIGHT_GRACE = 0.32
const TAP_BUFFER = 0.35
export const makeTower = (type: number): Tower => ({
  type,
  level: 1,
  spent: towers[type].price,
  cooldown: 0,
  recoil: 0,
})
export class Game {
  phase: 'prep' | 'combat' | 'lost' | 'won' = 'prep'
  wave = 1
  coins = 320
  lives = 20
  kills = 0
  charge = 100
  lion = -1
  packetOpened = false
  private packetBuffer = 0
  private profitChimed = false
  damageFlash = 0
  time = 0
  units: (Tower | null)[] = plots.map((_, i) => (i === 0 ? makeTower(0) : i === 5 ? makeTower(1) : null))
  enemies: Enemy[] = []
  shots: Shot[] = []
  pools: Pool[] = []
  pending: number[] = []
  waveSize = 0
  private serial = 0
  private spawnDelay = 0
  emit: (e: Event) => void = () => {}

  private sound(name: Sound) {
    this.emit({ kind: 'sound', name })
  }
  private burst(p: Point, color: string, size: number) {
    this.emit({ kind: 'burst', p, color, size })
  }
  private ring(p: Point, color: string, size: number) {
    this.emit({ kind: 'ring', p, color, size })
  }
  private message(label: string) {
    this.emit({ kind: 'message', label })
  }
  get canEdit() {
    return this.phase === 'prep' || this.phase === 'combat'
  }
  get remaining() {
    return this.pending.length + this.enemies.length
  }
  get suggestedBuilds() {
    if (this.phase !== 'prep' || this.wave !== 2) return []
    return toyolPlans.filter(({ site, type }) => !this.units[site] && this.coins >= towers[type].price)
  }
  get litSpirits() {
    return this.enemies.filter((e) => e.hp > 0 && e.lit > 0)
  }
  get clearReward() {
    return WAVE_REWARD - (this.packetOpened ? PACKET_COST : 0)
  }

  // Share the tower's actual footprint with the preview, including upgrades.
  private inLight(p: Point) {
    return this.units.some((t, i) =>
      t?.type === 0 && distance(p, plots[i]) <= stats(0, t.level).range,
    )
  }

  private lightSpirits(dt: number, resetCoverage = false) {
    if (this.phase !== 'combat' || this.packetOpened) return
    let lit = 0
    for (const e of this.enemies) {
      if (e.hp <= 0) continue
      if (this.inLight(e)) e.lit = LIGHT_GRACE
      else e.lit = resetCoverage ? 0 : Math.max(0, e.lit - dt)
      if (e.lit > 0) lit++
    }
    if (this.packetBuffer > 0 && lit) this.openPacket()
    else if (!this.profitChimed && lit * PACKET_RATE > PACKET_COST) {
      this.profitChimed = true
      this.sound('profit')
    }
    this.packetBuffer = Math.max(0, this.packetBuffer - dt)
  }

  openPacket() {
    if (this.phase !== 'combat' || this.packetOpened) return false
    const targets = this.litSpirits
    if (!targets.length) {
      // A slightly early input can catch the next arrival, never spend on air.
      if (this.units.some((t) => t?.type === 0)) this.packetBuffer = TAP_BUFFER
      return false
    }
    this.packetOpened = true
    this.packetBuffer = 0
    const reward = targets.length * PACKET_RATE
    this.coins += reward
    this.sound('angPau')
    this.emit({
      kind: 'release',
      p: { x: targets[0].x, y: targets[0].y },
      targets: targets.map(({ x, y }) => ({ x, y })),
      reward,
    })
    for (const e of targets) {
      e.lit = 0
      this.hit(e, e.max * (e.type === 3 ? 0.12 : 0.5))
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0)
    return true
  }

  build(site: number, type: number) {
    const cost = towers[type]?.price
    if (!this.canEdit || !plots[site] || !cost || this.units[site] || this.coins < cost) return false
    this.coins -= cost
    this.units[site] = makeTower(type)
    if (type === 0) this.lightSpirits(0)
    this.sound('build')
    this.burst(plots[site], '#ffd57a', 95)
    this.ring(plots[site], '#ffe18d', 116)
    return true
  }

  upgrade(site: number) {
    const t = this.units[site]
    if (!this.canEdit || !t || t.level >= 3 || this.coins < upgradeCost(t)) return false
    this.coins -= upgradeCost(t)
    t.spent += upgradeCost(t)
    t.level++
    if (t.type === 0) this.lightSpirits(0)
    t.cooldown = 0
    this.sound('upgrade')
    this.burst(plots[site], '#ffbb40', 125)
    this.ring(plots[site], '#ffd767', 150)
    return true
  }

  sell(site: number) {
    const t = this.units[site]
    if (!this.canEdit || !t) return false
    this.coins += sellValue(t)
    this.sound('coin')
    this.emit({ kind: 'text', label: '+RM ' + sellValue(t), p: plots[site], color: '#ffdc74' })
    this.units[site] = null
    if (t.type === 0) this.lightSpirits(0, true)
    return true
  }

  start() {
    if (this.phase !== 'prep') return
    this.phase = 'combat'
    this.packetOpened = false
    this.packetBuffer = 0
    this.profitChimed = false
    this.pending = formation(this.wave)
    this.waveSize = this.pending.length
    this.spawnDelay = 1
    this.sound('gong')
    // The three scouts seen in the mist enter first.
    for (const s of [259, 187, 119]) this.spawn(s)
    this.lightSpirits(0)
    if (this.pending.includes(3)) this.message('Hantu Galah approaches!')
  }

  endless() {
    if (this.phase !== 'won') return
    this.phase = 'prep'
    this.wave = 11
  }

  awaken() {
    if (this.phase !== 'combat' || this.charge < 100 || this.lion >= 0) return false
    this.charge = 0
    this.lion = 0
    this.sound('lion')
    this.burst(at(END), '#fff2a0', 150)
    return true
  }

  private spawn(s: number) {
    const type = this.pending.shift()!
    const def = spirits[type]
    const scale = Math.max(0, this.wave - 10)
    const hp = Math.ceil(def.hp * health[Math.min(this.wave, 10) - 1] * 1.13 ** scale)
    const offset = [0, -10, 9, -5, 5][this.serial % 5]
    this.enemies.push({
      type,
      id: ++this.serial,
      s,
      x: at(s).x,
      y: at(s).y + offset,
      offset,
      lit: 0,
      max: hp,
      hp,
      speed: def.speed * (1 + Math.min(20, this.wave - 1) * 0.016),
      flash: 0,
      slow: 0,
    })
  }

  boost(index: number) {
    let percent = 0
    this.units.forEach((tower, other) => {
      if (!tower || tower.type !== 3 || other === index) return
      const { range, power } = stats(3, tower.level)
      if (distance(plots[other], plots[index]) <= range) percent = Math.max(percent, power)
    })
    return percent
  }

  private hit(e: Enemy, amount: number, flash = true) {
    if (e.hp <= 0) return
    e.hp -= amount
    if (flash) e.flash = 0.13
    if (e.hp > 0) return
    const info = spirits[e.type]
    this.kills++
    this.coins += info.reward
    this.charge = Math.min(100, this.charge + (e.type === 3 ? 15 : 3))
    this.sound('coin')
    this.burst({ x: e.x, y: e.y - 26 }, info.color, e.type === 3 ? 136 : 65)
    this.emit({ kind: 'text', p: { x: e.x, y: e.y - 32 }, label: '+' + info.reward, color: '#ffda60' })
  }

  private fire(t: Tower, i: number, dt: number) {
    const { type, level } = t
    const p = plots[i]
    t.cooldown -= dt * (1 + this.boost(i) / 100)
    if (t.cooldown > 0) return
    const { range, power, interval, radius, slow } = stats(type, level)
    if (type === 3) {
      this.ring(p, '#ff915e', range)
      this.sound('drum')
    } else {
      let aim: Enemy | undefined
      for (const e of this.enemies) {
        if (e.hp <= 0 || distance(e, p) > range) continue
        if (!aim || (type === 4 ? e.hp > aim.hp : e.s > aim.s)) aim = e
      }
      if (!aim) return
      const origin = { x: p.x + [0, -32, -18, 0, -12][type], y: p.y - [68, 96, 79, 0, 133][type] }
      if (type === 4) {
        const point = { x: aim.x, y: aim.y - 31 }
        this.emit({ kind: 'bolt', origin, p: point })
        this.burst(point, '#82eaff', 58)
        this.hit(aim, power * (aim.type === 3 ? 2 : 1))
        this.sound('thunder')
      } else {
        this.shots.push({
          type,
          origin,
          aim,
          age: 0,
          travel: distance(p, aim) / (type === 0 ? 820 : 605),
          power,
          radius,
          slow,
        })
        this.sound(type === 0 ? 'ember' : type === 1 ? 'cannon' : 'tea')
      }
    }
    t.cooldown = interval
    t.recoil = 0.22
  }

  private impact(shot: Shot) {
    const { type, aim, radius, power, slow } = shot
    const p = { x: aim.x, y: aim.y }
    if (type === 0) {
      this.hit(aim, power)
      this.burst({ x: aim.x, y: aim.y - 25 }, '#ffad37', 34)
      return
    }
    if (type === 2) this.pools.push({ ...p, time: 3.2, radius, slow, power })
    this.burst(p, type === 1 ? '#ff6023' : '#ffd777', radius)
    this.ring(p, type === 1 ? '#ff9944' : '#ffdb84', radius)
    for (const e of this.enemies) if (distance(p, e) <= radius) this.hit(e, power)
  }

  private finishWave() {
    const payout = this.clearReward
    this.coins += payout
    this.charge = Math.min(100, this.charge + 10)
    this.pools = []
    this.shots = []
    this.lion = -1
    this.units.forEach((t) => {
      if (t) t.cooldown = 0
    })
    if (this.wave === 10) {
      this.phase = 'won'
      this.sound('victory')
    } else {
      this.phase = 'prep'
      const next = this.wave === 1 ? '  ·  Toyol rush next' : ''
      this.message('Wave ' + this.wave + ' cleared  ·  +RM ' + payout + next)
      this.wave++
      this.sound('upgrade')
    }
  }

  tick(dt: number) {
    this.time += dt
    this.damageFlash = Math.max(0, this.damageFlash - dt)
    for (const t of this.units) if (t) t.recoil = Math.max(0, t.recoil - dt)
    if (this.phase !== 'combat') return
    this.charge = Math.min(100, this.charge + dt * 1.35)
    this.spawnDelay -= dt
    if (this.spawnDelay <= 0 && this.pending.length > 0) {
      this.spawn(0)
      this.spawnDelay = Math.max(0.44, 1.04 - this.wave * 0.045)
    }
    const front = END * (1 - this.lion / LION_DURATION)
    if (this.lion >= 0) this.lion += dt
    this.pools = this.pools.filter((pool) => (pool.time -= dt) > 0)
    for (const e of this.enemies) {
      e.flash = Math.max(0, e.flash - dt)
      e.slow = 0
      for (const pool of this.pools)
        if (distance(pool, e) <= pool.radius) {
          e.slow = Math.max(e.slow, pool.slow * (e.type === 3 ? 0.45 : 1))
          this.hit(e, pool.power * dt, false)
        }
      if (e.hp <= 0) continue
      const prev = e.s
      e.s += e.speed * dt * (1 - e.slow)
      const p = at(e.s)
      e.x = p.x
      e.y = p.y + e.offset
      if (this.lion >= 0 && prev <= front && e.s >= END * (1 - this.lion / LION_DURATION)) {
        this.hit(e, e.type === 3 ? e.max * 0.35 : e.max)
      }
      if (e.hp > 0 && e.s >= END) {
        this.lives = Math.max(0, this.lives - spirits[e.type].damage)
        this.damageFlash = 0.6
        this.sound('hurt')
        this.emit({ kind: 'text', p, label: '−' + spirits[e.type].damage, color: '#ff6857' })
        e.hp = 0
        if (!this.lives) {
          this.phase = 'lost'
          this.sound('defeat')
          return
        }
      }
    }
    if (this.lion >= LION_DURATION) this.lion = -1
    this.shots = this.shots.filter((shot) => {
      shot.age += dt
      if (shot.age < shot.travel) return true
      this.impact(shot)
      return false
    })
    this.units.forEach((t, i) => {
      if (t) this.fire(t, i, dt)
    })
    this.lightSpirits(dt)
    this.enemies = this.enemies.filter((e) => e.hp > 0)
    if (!this.remaining) this.finishWave()
  }
}
