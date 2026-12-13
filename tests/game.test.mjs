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
