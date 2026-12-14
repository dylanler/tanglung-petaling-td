import './style.css'
import { Game, towers, stats, spirits, formation, upgradeCost, sellValue, PACKET_COST, PACKET_RATE } from './game.ts'
import { Scene, loadArt } from './scene.ts'
import { plots, WIDTH, HEIGHT, clamp } from './world.ts'
import { Soundscape } from './audio.ts'
import { saveScorecard } from './scorecard.ts'

const $ = (id: string) => document.getElementById(id)!
const icon = (id: string) => '<img alt="" src="/art/' + id + '.webp"/>'
const cost = (value: number) => '<span class="cost">' + icon('coin') + value + '</span>'
const field = $('field') as HTMLCanvasElement
const scene = new Scene(field)
let game = new Game()
$('dock').innerHTML = towers
  .map(
    (t, i) => `<button class="card" data-id="${i}" style="--c:${t.color}" aria-label="${t.title}, RM ${t.price}">
  ${icon(t.img)}<kbd>${i + 1}</kbd><strong>${t.name}</strong>${cost(t.price)}</button>`,
  )
  .join('')
$('lion').classList.add('ready')

const audio = new Soundscape()
const packet = $('packet')
const packetRules = `Once a wave, trade RM ${PACKET_COST} of your clear reward for RM ${PACKET_RATE} per spirit lit by Tanglung Api. Burst them for half their max health (12% on bosses). Overlapping light counts once.`
const cards = Array.from(document.querySelectorAll<HTMLButtonElement>('.card'))
const hint = $('hint'),
  detail = $('detail'),
  notice = $('notice')
const overlay = $('overlay'),
  dialog = $('dialog')
let modal = ''
let speed = 1
let hoveredCard = -1
let lastDetails = ''
let toastTime = 0
let drag: { id: number; type: number; x: number; y: number; moved: boolean } | null = null
let suppressClick = false
let loaded = false
let previewingWave = false
const startLabel = $('start').querySelector('span')!

function isTap(e: MouseEvent) {
  if (e instanceof PointerEvent && e.pointerType) return e.pointerType !== 'mouse'
  return matchMedia('(hover: none)').matches
}

function message(label: string, delay = 2.4, reward = false) {
  notice.textContent = label
  notice.classList.toggle('payout', reward)
  notice.hidden = false
  toastTime = game.time + delay
}
function listen() {
  game.emit = (e) => {
    if (e.kind === 'sound') audio.play(e.name)
    else if (e.kind === 'message') message(e.label)
    else {
      if (e.kind === 'release') {
        resetSelection()
        const profit = e.reward > PACKET_COST
        message(`${profit ? 'Jackpot!' : 'Ang Pau'} ×${e.targets.length}  ·  +RM ${e.reward}`, 1.78, true)
        if (profit) audio.payoff()
      }
      scene.event(e)
    }
  }
}
listen()

function resetSelection() {
  if (previewingWave) {
    previewingWave = false
    startLabel.textContent = 'Start Wave'
  }
  scene.selected = scene.building = hoveredCard = -1
  detail.hidden = hint.hidden = true
  lastDetails = ''
  cards.forEach((card) => card.classList.remove('chosen'))
  notice.hidden = true
  scene.move(game, null)
}

function afford(price: number) {
  if (price <= game.coins) return true
  message('Need RM ' + (price - game.coins) + ' more')
  return false
}

function build(i: number, type: number) {
  if (!afford(towers[type].price)) return
  if (game.build(i, type)) resetSelection()
}

function choose(type: number, preview = false) {
  if (modal || !game.canEdit) return
  const plot = scene.selected >= 0 && !game.units[scene.selected] ? scene.selected : -1
  const chosen = scene.building === type
  if (plot >= 0 && (!preview || chosen)) {
    build(plot, type)
    return
  }
  resetSelection()
  if (chosen) return
  if (preview) {
    scene.selected = plot
    cardHint(type, true)
  }
  if (!afford(towers[type].price)) return
  if (game.units.every((t) => t)) {
    message('All plots full · Select a tower to upgrade or sell')
    return
  }
  audio.play('click')
  scene.building = type
  cards[type].classList.add('chosen')
  if (!preview) message('Select a + to build ' + towers[type].name, 4)
}

function onField(e: MouseEvent) {
  if (modal) return
  const point = scene.point(e.clientX, e.clientY)
  const plan = scene.planAt(game, point)
  if (plan) {
    scene.selected = plan.site
    choose(plan.type, true)
    return
  }
  const index = scene.pick(game, point)
  if (index >= 0 && !game.units[index] && scene.building >= 0) {
    build(index, scene.building)
    return
  }
  const toggle = index === scene.selected
  resetSelection()
  if (toggle || index < 0) return
  audio.play('click')
  scene.selected = index
  if (!game.units[index]) message('Choose a tower for this plot', Infinity)
}

function overview(type: number, level = 1) {
  const info = stats(type, level)
  if (type === 3) return '+' + info.power + '% speed'
  if (type === 2) return Math.round(info.slow * 100) + '% slow'
  return info.power + ' damage'
}

function tooltip(target: HTMLElement, contents: string, pinned = false) {
  if (modal) return
  hint.classList.toggle('pinned', pinned)
  hint.innerHTML = contents
  hint.hidden = false
  const box = target.getBoundingClientRect()
  const x = clamp(box.x + (box.width - hint.offsetWidth) / 2, 8, innerWidth - hint.offsetWidth - 8)
  hint.style.left = x + 'px'
  hint.style.top = Math.max(8, box.top - hint.offsetHeight - 18) + 'px'
}

hint.onclick = () => {
  if (previewingWave) resetSelection()
  else hint.hidden = true
}

function cardHint(i: number, preview = false) {
  const t = towers[i]
  const instruction = scene.selected >= 0 ? 'Tap the card or plot again to build' : 'Tap a + to build'
  const action = preview && game.coins >= t.price && game.units.includes(null) ? `<small>${instruction}</small>` : ''
  tooltip(
    cards[i],
    `<h3>${t.title}</h3><small>${t.role} · RM ${t.price}</small><p>${t.desc}</p>
    <footer>${overview(i)} <span>Range ${t.range}</span></footer>${action}`,
    preview,
  )
  if (!preview) return
  if (innerWidth > innerHeight) {
    const anchor = scene.selected < 0 ? WIDTH / 2 : plots[scene.selected].x
    hint.style.left = anchor <= WIDTH / 2 ? innerWidth - hint.offsetWidth - 8 + 'px' : '8px'
  } else if (scene.selected >= 0) {
    const box = field.getBoundingClientRect()
    const y = box.top + scene.screen(plots[scene.selected]).y * box.height / HEIGHT
    if (y + 36 > hint.offsetTop) hint.style.top = Math.max(8, y - hint.offsetHeight - 60) + 'px'
  }
}
cards.forEach((card, i) => {
  card.onpointerenter = (e) => {
    if (e.pointerType !== 'mouse' || drag || modal || !detail.hidden) return
    cardHint(i)
    if (scene.selected >= 0 && !game.units[scene.selected]) {
      hoveredCard = i
      scene.building = i
    }
  }
  card.onpointerleave = (e) => {
    if (e.pointerType !== 'mouse') return
    hint.hidden = true
    if (hoveredCard >= 0) {
      scene.building = hoveredCard = -1
    }
  }
  card.onclick = (e) => {
    if (!suppressClick) choose(i, isTap(e))
  }
  card.onpointerdown = (e) => {
    if (modal || e.button !== 0) return
    suppressClick = false
    drag = { id: e.pointerId, type: i, x: e.clientX, y: e.clientY, moved: false }
    card.setPointerCapture(e.pointerId)
  }
  card.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 9) {
      drag.moved = true
      resetSelection()
      if (afford(towers[i].price)) {
        scene.building = i
        card.classList.add('chosen')
      }
    }
    if (drag.moved) scene.move(game, scene.point(e.clientX, e.clientY), true)
  }
  card.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    if (drag.moved) {
      suppressClick = true
      setTimeout(() => {
        suppressClick = false
      }, 0)
      const index = scene.pick(game, scene.point(e.clientX, e.clientY))
      if (scene.building >= 0) {
        if (index >= 0 && !game.units[index]) build(index, i)
        else resetSelection()
      }
    }
    drag = null
  }
  card.onpointercancel = () => {
    drag = null
    resetSelection()
  }
})
field.onclick = onField
field.onpointermove = (e) => scene.move(game, scene.point(e.clientX, e.clientY))
field.onpointerleave = () => scene.move(game, null)
field.oncontextmenu = (e) => {
  e.preventDefault()
  resetSelection()
}

const closeButton = '<button class="close" aria-label="Close" data-act="close">×</button>'
function positionDetails() {
  if (detail.hidden || scene.selected < 0) return
  const { x, y, width, height } = field.getBoundingClientRect()
  const point = scene.screen(plots[scene.selected])
  const cx = x + (point.x / WIDTH) * width,
    cy = y + (point.y / HEIGHT) * height
  const w = detail.offsetWidth,
    h = detail.offsetHeight
  const margin = width * 0.06
  const left = cx < innerWidth / 2 ? cx + margin : cx - margin - w
  const under = cy + margin + h < innerHeight - 10
  const top = width < 640 ? (under ? cy + margin : cy - margin * 2 - h) : cy - height * 0.055 - h / 2
  detail.style.left = clamp(width < 640 ? (width - w) / 2 : left, 8, width - w - 8) + 'px'
  detail.style.top = clamp(top, 8, innerHeight - h - 8) + 'px'
}

function showDetails() {
  const i = scene.selected,
    t = game.units[i]
  if (!t) return
  const boosted = t.type === 3 ? 0 : game.boost(i)
  const state = [i, t.level, boosted, game.coins >= upgradeCost(t)].join('-')
  if (lastDetails === state) return
  lastDetails = state
  const def = towers[t.type],
    max = t.level === 3
  const st = stats(t.type, t.level)
  detail.innerHTML = `${closeButton}
    <div class="portrait">${icon(def.img)}<div><small>Level ${t.level} / 3</small><h3>${def.title}</h3></div></div>
    <p>${def.desc}</p>
    <footer>${overview(t.type, t.level)} <span>Range ${st.range}</span></footer>
    ${boosted ? '<small class="boost">Gendang · +' + boosted + '% speed</small>' : ''}
    ${max ? '<div class="max">Maximum level</div>' : `<button data-act="upgrade" class="upgrade ${game.coins < upgradeCost(t) ? 'unaffordable' : ''}">Upgrade ${cost(upgradeCost(t))}</button>`}
    <button data-act="sell" class="sell">Sell ${cost(sellValue(t))}</button>`
  detail.hidden = false
  positionDetails()
}
function action(e: MouseEvent) {
  return (e.target as HTMLElement).closest('button')?.dataset.act
}
detail.onclick = (e) => {
  const t = game.units[scene.selected]
  if (!t || modal) return
  switch (action(e)) {
    case 'upgrade':
      if (afford(upgradeCost(t))) game.upgrade(scene.selected)
      break
    case 'sell':
      game.sell(scene.selected)
      resetSelection()
      break
    case 'close':
      resetSelection()
  }
}

function startWave() {
  if (!loaded || modal || game.phase !== 'prep') return
  resetSelection()
  if (game.wave === 1) {
    audio.startRun()
    message('Tap Ang Pau at ×3 for profit', 4.5)
  }
  game.start()
}
function waveHint() {
  const all = formation(game.wave)
  const group = Array.from(new Set(all))
  const tip = game.wave === 2
    ? '<p>Slow Toyol with Teh Tarik near the entrance, or catch more in Ang Pau with Tanglung Api at the lower bend.</p>'
    : ''
  tooltip(
    $('start'),
    `<h3>Wave ${game.wave}</h3>${group.map((k) => `<div class="preview">${icon(spirits[k].img + '0')}${spirits[k].name} <b>×${all.filter((n) => n === k).length}</b></div>`).join('')}${tip}`,
    previewingWave,
  )
}
$('start').onclick = (e) => {
  if (!loaded || modal || game.phase !== 'prep') return
  if (isTap(e) && (!previewingWave || hint.hidden)) {
    resetSelection()
    previewingWave = true
    startLabel.textContent = 'Launch Wave'
    waveHint()
    return
  }
  startWave()
}
$('start').onpointerenter = (e) => {
  if (e.pointerType === 'mouse') waveHint()
}
$('start').onpointerleave = (e) => {
  if (e.pointerType === 'mouse') hint.hidden = true
}

packet.onpointermove = (e) => {
  if (e.pointerType === 'mouse' && hint.hidden && !packet.hidden)
    tooltip(packet, `<h3>Ang Pau</h3><small>Lantern burst · E</small><p>${packetRules}</p>`)
}
packet.onpointerleave = () => {
  hint.hidden = true
}
packet.onclick = () => {
  if (modal || game.phase !== 'combat' || game.packetOpened) return
  hint.hidden = true
  if (!game.openPacket()) {
    const hasLantern = game.units.some((t) => t?.type === 0)
    message(hasLantern ? 'Wait for spirits to enter lantern light' : 'Build Tanglung Api to light spirits')
  }
}

$('lion').onpointerenter = (e) => {
  if (e.pointerType === 'mouse')
    tooltip(
      $('lion'),
      `<h3>Lion Dance Awakening</h3><small>Lane shockwave · Q</small>
  <p>Send the lion from the arch to the entrance. Clears ordinary spirits and takes 35% of a boss’s health. Recharges in battle and with each kill.</p>`,
    )
}
$('lion').onpointerleave = () => {
  hint.hidden = true
}
$('lion').onclick = () => {
  if (modal) return
  hint.hidden = true
  if (game.phase !== 'combat') message('Use Lion Dance during a wave')
  else if (!game.awaken()) message('Lion Dance charging · ' + Math.floor(game.charge) + '%')
  else resetSelection()
}

$('speed').onclick = () => {
  if (modal) return
  speed = speed === 1 ? 2 : 1
  $('speed').querySelector('span')!.textContent = speed + '×'
  $('speed').classList.toggle('active', speed === 2)
  $('speed').setAttribute('aria-label', speed === 1 ? 'Enable 2x speed' : 'Return to 1x speed')
  audio.play('click')
}
$('sound').onclick = () => {
  audio.mute()
  $('sound').classList.toggle('muted', audio.muted)
  $('sound').setAttribute('aria-label', audio.muted ? 'Enable sound' : 'Mute sound')
  audio.play('click')
}

function button(act: string, text: string, primary = false) {
  return `<button data-act="${act}" class="${primary ? 'red-button' : 'secondary'}">${text}</button>`
}
function closeModal() {
  if (!game.canEdit) return
  modal = ''
  overlay.hidden = true
  audio.pause(false)
  $('dock').inert = false
  document.querySelector('header')!.inert = false
  $('lion').inert = false
  $('start').inert = false
  packet.inert = false
}
function showModal(name: string) {
  if (!loaded) return
  drag = null
  resetSelection()
  modal = name
  overlay.hidden = false
  $('dock').inert = true
  document.querySelector('header')!.inert = true
  $('lion').inert = true
  $('start').inert = true
  packet.inert = true
  const over = !game.canEdit
  if (!over) audio.pause(true)
  const won = game.phase === 'won'
  dialog.className = 'panel ' + name
  const heading = (text: string) => `<h2 id="dialogTitle">${text}</h2>`
  const score = `<div class="score"><span>${icon('mask')} Wave ${game.wave}</span><span>${icon('swords')} ${game.kills} slain</span><span>${icon('heart')} ${game.lives} left</span></div>`
  if (over) {
    dialog.innerHTML = `<div class="emblem">${icon(won ? 'lion' : 'mask')}</div>
      ${heading(won ? 'Petaling Stands' : 'The Shrine Fell')}
      <p>${won ? 'All ten waves defeated. Take your towers into the endless night.' : 'The spirits slipped through the arch. Rekindle the lanterns and defend the street again.'}</p>
      ${score}
      ${won ? button('endless', 'Endless Mode', true) : ''}${button('restart', 'Play Again', !won)}${button('save', 'Save Scorecard')}`
  } else if (name === 'pause') {
    dialog.innerHTML = `${closeButton}<div class="emblem">${icon('lantern')}</div>${heading('Paused')}${score}
      ${button('close', 'Resume', true)}${button('field', 'Field Guide')}${button('confirm', 'Restart Game')}`
  } else if (name === 'confirm') {
    dialog.innerHTML = `${heading('Restart Game?')}<p>This run will end and the street will return to wave one.</p>
    ${button('restart', 'Restart', true)}${button('pause', 'Keep Playing')}`
  } else {
    dialog.innerHTML = `${closeButton}${heading('Field Guide')}
      <p class="intro">Protect the sacred Tanglung at Petaling Arch for 10 waves. Every spirit that slips through costs shrine health.</p>
      <div class="tabs">${button('field', 'How to Play')}${button('towers', 'Towers')}${button('spirits', 'Spirits')}</div>
      <div class="pages">${
        name === 'field'
          ? `
        <div class="entry">${icon('pad')}<div><h3>Build on the stone plots</h3><p>Choose a tower, then tap a + or drag the tower onto it. Tap a placed tower to upgrade or sell for 70% of its value.</p></div></div>
        <div class="entry">${icon('swords')}<div><h3>Start a wave</h3><p>Hover over Start Wave or tap it to scout the lineup. Towers attack automatically. Earn ringgit from fallen spirits and RM 45 per clear with your Ang Pau sealed. You can build during combat.</p></div></div>
        <div class="entry">${icon('lantern')}<div><h3>Ang Pau · E</h3><p>${packetRules} Use Teh Tarik to hold a crowd in the light.</p></div></div>
        <div class="entry">${icon('lion')}<div><h3>Lion Dance Awakening</h3><p>Unleash a shockwave from the arch to clear the lane and take 35% off every boss. It recharges over time in combat and with each kill.</p></div></div>
        <div class="shortcuts"><b>1–5</b> Towers <b>Space</b> Wave <b>Q</b> Lion <b>F</b> Speed <b>M</b> Sound <b>P</b> Pause</div>`
          : name === 'towers'
            ? towers
                .map(
                  (t) =>
                    `<div class="entry">${icon(t.img)}<div><h3>${t.title} <small>RM ${t.price}</small></h3><p>${t.desc}</p></div></div>`,
                )
                .join('')
            : spirits
                .map(
                  (t) =>
                    `<div class="entry">${icon(t.img + '0')}<div><h3>${t.name}</h3><p>${t.desc}</p><small>${t.damage} shrine damage · RM ${t.reward} bounty</small></div></div>`,
                )
                .join('')
      }
      </div>${button('close', 'Back to Game', true)}`
    dialog.querySelector(`[data-act="${name}"]`)?.classList.add('current')
  }
  dialog.scrollTop = 0
  dialog.querySelector<HTMLButtonElement>('.red-button')?.focus({ preventScroll: true })
}

$('pause').onclick = () => {
  if (!modal) showModal('pause')
}
$('guide').onclick = () => {
  if (!modal) showModal('field')
}
overlay.onclick = (e) => {
  if (e.target === overlay && game.canEdit) closeModal()
}
dialog.onclick = (e) => {
  const act = action(e)
  if (!act) return
  if (act === 'restart') {
    audio.restart()
    game = new Game()
    listen()
    scene.reset()
    closeModal()
    updateHUD()
  } else if (act === 'endless') {
    game.endless()
    closeModal()
    updateHUD()
    message('Endless mode · Survive as long as you can')
  } else if (act === 'save') {
    saveScorecard(scene.snapshot(game), game).catch(() => {
      dialog.querySelector('[data-act="save"]')!.textContent = 'Download failed · Try again'
    })
  } else if (act === 'close') closeModal()
  else showModal(act)
}

window.addEventListener('resize', () => {
  if (previewingWave) resetSelection()
  hint.hidden = true
  positionDetails()
})
window.addEventListener('pointerdown', () => {
  if (!modal) audio.unlock()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (!modal && game.phase === 'combat') showModal('pause')
    audio.pause(true)
  } else if (!modal) audio.pause(false)
})
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || !loaded) return
  const key = e.key.toLowerCase()
  if (modal) {
    if (key === 'escape' || key === 'p' || key === 'h') closeModal()
    return
  }
  audio.unlock()
  if (key === 'escape') {
    if (previewingWave || scene.selected >= 0 || scene.building >= 0) resetSelection()
    else showModal('pause')
  }
  if (/^[1-5]$/.test(key)) choose(Number(key) - 1)
  if (key === ' ') {
    e.preventDefault()
    startWave()
  }
  const control: Record<string, string> = { q: 'lion', e: 'packet', f: 'speed', p: 'pause', m: 'sound', h: 'guide' }
  if (control[key]) $(control[key]).click()
})

let cached = ''
function updateHUD() {
  if (!notice.hidden && game.time > toastTime) notice.hidden = true
  if (scene.selected >= 0) showDetails()
  const { coins, lives, wave, remaining, phase } = game
  const charge = Math.floor(game.charge)
  const lit = game.litSpirits.length
  const state = [coins, lives, wave, charge, remaining, phase, lit, game.packetOpened].join('-')
  if (state === cached) return
  cached = state
  $('money').textContent = String(coins)
  $('health').textContent = String(lives)
  $('number').textContent = String(wave)
  $('limit').textContent = wave <= 10 ? '/ 10' : '/ ∞'
  $('charge').textContent = charge < 100 ? charge + '%' : 'Ready'
  $('lion').style.setProperty('--charged', charge + '%')
  $('lion').classList.toggle('ready', charge === 100)
  cards.forEach((card, i) => card.classList.toggle('unaffordable', coins < towers[i].price))
  $('start').hidden = phase !== 'prep'
  $('progress').hidden = phase !== 'combat'
  packet.hidden = phase !== 'combat' || game.packetOpened
  packet.classList.toggle('lit', lit > 0)
  packet.classList.toggle('profit', lit * PACKET_RATE > PACKET_COST)
  packet.querySelector('strong')!.textContent = lit ? 'Ang Pau ×' + lit : 'Ang Pau'
  $('offer').textContent = lit ? `RM ${PACKET_COST} → ${lit * PACKET_RATE}` : 'Awaiting light'
  $('left').textContent = remaining + (remaining === 1 ? ' spirit left' : ' spirits left')
  $('track').querySelector('i')!.style.width = (100 * remaining) / Math.max(1, game.waveSize) + '%'
  if (!game.canEdit) showModal('end')
}

let prev = 0,
  remainder = 0
const STEP = 1 / 60
function frame(now: number) {
  const delta = Math.min(0.1, (now - prev) / 1000) * (game.phase === 'combat' ? speed : 1)
  prev = now
  if (!modal) {
    remainder += delta
    const fighting = game.phase === 'combat'
    while (remainder >= STEP) {
      game.tick(STEP)
      remainder -= STEP
    }
    if (fighting && game.phase === 'prep' && game.wave === 2) audio.payoff()
    scene.draw(game, delta)
    updateHUD()
    audio.ambience()
  } else if (scene.needsFrame) {
    scene.draw(game, 0)
  }
  requestAnimationFrame(frame)
}
loadArt()
  .then(async () => {
    await scene.init()
    loaded = true
    $('loading').hidden = true
    requestAnimationFrame(frame)
  })
  .catch((error) => {
    console.error(error)
    $('loading').innerHTML = '<span>Could not load street artwork.</span><button class="red-button">Retry</button>'
    $('loading').querySelector('button')!.onclick = () => location.reload()
  })
