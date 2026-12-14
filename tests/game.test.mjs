import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game, formation, towers, stats, upgradeCost, sellValue } from '../src/game.ts'
import { plots, distance } from '../src/world.ts'

function advance(game, seconds) {
  for (let i = 0; i < seconds * 60; i++) game.tick(1 / 60)
}

function playWave(game) {
  assert.equal(game.phase, 'prep')
  game.start()
  assert.equal(game.remaining, formation(game.wave).length)
  for (let i = 0; i < 90 && game.phase === 'combat'; i++) advance(game, 1)
  assert.notEqual(game.phase, 'combat', 'Wave timed out')
}

test('each tower has three levels and refunds 70% of its full cost', () => {
  for (let i = 0; i < towers.length; i++) {
    const game = new Game()
    const initial = (game.coins = 1000)
    assert.equal(game.build(1, i), true)
    assert.equal(game.build(1, i), false)
    let spent = towers[i].price
    const tower = game.units[1]
    assert.equal(tower.level, 1)
    for (const level of [2, 3]) {
      spent += upgradeCost(tower)
      assert(game.upgrade(1))
      assert.equal(tower.level, level)
      assert(stats(i, level).power > stats(i, level - 1).power)
    }
    assert.equal(game.upgrade(1), false)
    assert.equal(game.coins, initial - spent)
    assert.equal(sellValue(tower), Math.floor(spent * 0.7))
    assert(game.sell(1))
    assert.equal(game.sell(1), false)
    assert.equal(game.coins, initial - spent + Math.floor(spent * 0.7))
  }
})

test('won’t spend unavailable funds or place on occupied plots', () => {
  const game = new Game()
  game.coins = 0
  assert.equal(game.build(1, 2), false)
  assert.equal(game.upgrade(0), false)
  assert.equal(game.coins, 0)
  assert.equal(game.units[1], null)
  assert.equal(game.units[0].level, 1)
})

test('only the strongest Gendang in range speeds up a tower', () => {
  const game = new Game()
  game.coins = 800
  game.build(1, 3)
  game.build(2, 3)
  assert.equal(game.boost(0), 35)
  game.upgrade(1)
  assert.equal(game.boost(0), 50)
  assert(distance(plots[1], plots[5]) > stats(3, 2).range)
  assert.equal(game.boost(5), 0)
  game.sell(1)
  assert.equal(game.boost(0), 35)
})

test('Lion Dance only activates in combat and recharges from kills and time', () => {
  const game = new Game()
  assert.equal(game.awaken(), false)
  game.sell(0)
  game.sell(5)
  game.start()
  assert.equal(game.awaken(), true)
  assert.equal(game.charge, 0)
  assert.equal(game.awaken(), false)
  advance(game, 2)
  assert(game.kills >= 3)
  assert(game.charge > game.kills * 3 && game.charge < 100)
  assert.equal(game.lives, 20)
})

test('Ang Pau trades part of the wave reward once, pays bounties and resets next wave', () => {
  const game = new Game()
  const events = []
  game.emit = (event) => events.push(event)
  assert.equal(game.openPacket(), false)
  game.start()
  advance(game, 2.25)
  assert.equal(game.litSpirits.length, 3)
  assert.equal(game.openPacket(), true)
  assert.equal(game.openPacket(), false)
  assert.equal(game.litSpirits.length, 0)
  assert.equal(game.coins, 320 + 30 + 8)
  assert.equal(game.kills, 1)
  assert.equal(game.remaining, 8)
  assert.equal(game.enemies[0].hp, 36)
  assert.equal(game.clearReward, 25)
  advance(game, 25)
  assert.equal(game.phase, 'prep')
  assert.equal(game.coins, 320 + 30 + 9 * 8 + 25)
  assert.equal(events.filter((e) => e.kind === 'release').length, 1)
  assert.equal(events.filter((e) => e.name === 'profit').length, 1)
  assert.equal(game.openPacket(), false)
  game.start()
  assert.equal(game.packetOpened, false)
  assert.equal(game.clearReward, 45)
  advance(game, 1)
  assert(game.openPacket())
})

test('an early Ang Pau tap buffers briefly, expires safely and never spends on empty light', () => {
  const early = new Game()
  early.start()
  advance(early, 0.4)
  assert.equal(early.openPacket(), false)
  assert.equal(early.packetOpened, false)
  advance(early, 0.3)
  assert(early.packetOpened)
  assert.equal(early.coins, 330)
  assert.equal(early.enemies[0].hp, 36)
  const sealed = new Game()
  sealed.start()
  assert.equal(sealed.openPacket(), false)
  advance(sealed, 30)
  assert.equal(sealed.packetOpened, false)
  assert.equal(sealed.coins, 320 + sealed.kills * 8 + 45)
})

test('crossing a light boundary gives a short grace period, selling removes coverage immediately', () => {
  const game = new Game()
  game.start()
  advance(game, 4)
  const second = game.enemies.find((e) => e.id === 2)
  assert(distance(second, plots[0]) > stats(0, 1).range)
  assert(game.litSpirits.includes(second))
  advance(game, 0.3)
  assert(!game.litSpirits.includes(second))
  assert(game.litSpirits.length)
  game.sell(0)
  assert.equal(game.litSpirits.length, 0)
  game.build(0, 0)
  assert(game.litSpirits.length)
})

test('overlapping lanterns catch a boss once and deal reduced damage', () => {
  const game = new Game()
  game.start()
  advance(game, 2)
  game.build(1, 0)
  const leader = game.enemies[0]
  for (const i of [0, 1]) assert(distance(leader, plots[i]) <= stats(0, 1).range)
  Object.assign(leader, { type: 3, hp: 1000, max: 1000 })
  assert(game.openPacket())
  assert.equal(leader.hp, 880)
  assert.equal(game.coins, 320 - 80 + 30)
})

test('both Toyol rush suggestions can defend wave two without another ability', () => {
  for (const plan of [null, { site: 1, type: 2 }, { site: 6, type: 0 }]) {
    const game = new Game()
    assert.deepEqual(game.suggestedBuilds, [])
    game.start()
    advance(game, 133 / 60)
    assert(game.openPacket())
    advance(game, (494 - 133) / 60)
    assert(game.awaken())
    advance(game, (614 - 494) / 60)
    assert.equal(game.wave, 2)
    assert.equal(game.coins, 447)
    assert.equal(game.lives, 20)
    assert.equal(game.suggestedBuilds.length, 2)
    if (plan) {
      assert(game.suggestedBuilds.some(({ site, type }) => site === plan.site && type === plan.type))
      assert(game.build(plan.site, plan.type))
      assert(game.suggestedBuilds.every(({ site }) => site !== plan.site))
    }
    playWave(game)
    assert.equal(game.lives, plan ? 20 : 13)
    assert.deepEqual(game.suggestedBuilds, [])
  }
})

test('wave two only marks affordable options on open plots during planning', () => {
  const game = new Game()
  game.wave = 2
  game.coins = 80
  assert.deepEqual(game.suggestedBuilds, [{ site: 6, type: 0 }])
  assert(game.build(6, 0))
  game.coins = 100
  assert.deepEqual(game.suggestedBuilds, [{ site: 1, type: 2 }])
  game.start()
  assert.deepEqual(game.suggestedBuilds, [])
})

test('a bare shrine falls, ending combat and blocking further purchases', () => {
  const game = new Game()
  game.sell(0)
  game.sell(5)
  playWave(game)
  assert.equal(game.lives, 20 - formation(1).length)
  playWave(game)
  assert.equal(game.phase, 'lost')
  assert.equal(game.build(1, 0), false)
  assert.equal(game.lives, 0)
})

test('a mixed defense can complete the campaign and keep its towers in endless mode', () => {
  const game = new Game()
  const plan = [
    [1, 1],
    [6, 2],
    [4, 0],
    [2, 3],
    [7, 4],
    [8, 4],
    [3, 1],
  ]
  for (let wave = 1; wave <= 10; wave++) {
    assert.equal(game.wave, wave)
    for (const [i, type] of plan) if (!game.units[i] && !game.build(i, type)) break
    if (game.units.every(Boolean)) {
      for (const i of [1, 5, 0, 6, 4, 7, 8, 3, 2]) {
        while (game.upgrade(i)) {
          /* buy while affordable */
        }
      }
    }
    playWave(game)
    assert(game.coins >= 0)
    assert(game.lives > 0)
  }
  assert.equal(game.phase, 'won')
  const before = JSON.stringify(game.units)
  game.endless()
  assert.equal(game.wave, 11)
  assert.equal(JSON.stringify(game.units), before)
  playWave(game)
  assert.equal(game.wave, 12)
})
