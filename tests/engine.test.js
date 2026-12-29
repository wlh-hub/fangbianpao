const test = require('node:test')
const assert = require('node:assert/strict')
const engine = require('../utils/engine.js')

function seededRng(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

test('evalBezier returns endpoints and midpoint correctly', () => {
  const p0 = { x: 0, y: 0 }
  const p1 = { x: 10, y: 20 }
  const p2 = { x: 20, y: 0 }
  assert.deepEqual(engine.evalBezier(p0, p1, p2, 0), { x: 0, y: 0 })
  assert.deepEqual(engine.evalBezier(p0, p1, p2, 1), { x: 20, y: 0 })
  assert.deepEqual(engine.evalBezier(p0, p1, p2, 0.5), { x: 10, y: 10 })
})

test('createExplosion returns valid particles, smoke and shockwave', () => {
  const effect = engine.createExplosion(seededRng(1))
  assert.equal(effect.particles.length, engine.PARTICLE_COUNT)
  assert.equal(effect.smoke.length, engine.SMOKE_COUNT)
  for (const p of effect.particles) {
    assert.ok(Number.isFinite(p.vx) && Number.isFinite(p.vy))
    assert.ok(p.size > 0 && p.life > 0)
    assert.ok(engine.EMBER_COLORS.includes(p.color))
  }
  for (const s of effect.smoke) {
    assert.ok(s.radius > 0 && s.life > 0)
  }
  assert.equal(effect.shockwave.age, 0)
  assert.ok(effect.shockwave.maxRadius > 0)
})

test('createExplosion is deterministic with a seeded rng', () => {
  const first = engine.createExplosion(seededRng(7))
  const second = engine.createExplosion(seededRng(7))
  assert.deepEqual(first, second)
})

test('stepParticles moves particles and removes dead ones', () => {
  const particles = [
    { x: 0, y: 0, vx: 100, vy: 0, size: 2, life: 0.1, age: 0, color: '#FFF1D0' },
    { x: 0, y: 0, vx: 100, vy: 0, size: 2, life: 5, age: 0, color: '#FFF1D0' }
  ]
  engine.stepParticles(particles, 0.2)
  assert.equal(particles.length, 1)
  assert.ok(particles[0].x > 0)
  assert.ok(particles[0].y > 0)
})

test('stepExplosion advances smoke and shockwave', () => {
  const effect = engine.createExplosion(seededRng(3))
  const radiusBefore = effect.smoke[0].radius
  engine.stepExplosion(effect, 0.1)
  assert.ok(Math.abs(effect.shockwave.age - 0.1) < 1e-9)
  assert.ok(effect.smoke[0].radius > radiusBefore)
})

test('stepExplosion clears all particles and smoke after its duration', () => {
  const effect = engine.createExplosion(seededRng(9))
  for (let i = 0; i < 60; i++) {
    engine.stepExplosion(effect, 0.05)
  }
  assert.equal(effect.particles.length, 0)
  assert.equal(effect.smoke.length, 0)
  assert.ok(effect.shockwave.age > 2.9)
})

test('createCrackleSparks returns valid sparks', () => {
  for (let seed = 1; seed < 10; seed++) {
    const sparks = engine.createCrackleSparks(seededRng(seed))
    assert.ok(sparks.length >= 2 && sparks.length <= 4)
    for (const s of sparks) {
      assert.ok(engine.SPARK_COLORS.includes(s.color))
      assert.ok(s.life > 0)
      assert.ok(Number.isFinite(s.vx) && Number.isFinite(s.vy))
    }
  }
})
