const FUSE_DURATION_MS = 900
const EFFECT_DURATION_MS = 1800
const CRACKLE_INTERVAL_MS = 70
const PARTICLE_COUNT = 72
const SMOKE_COUNT = 10
const GRAVITY = 340

const EMBER_COLORS = ['#FFF1D0', '#FFD27A', '#FFB347', '#FF7A2F', '#E8452C']
const SPARK_COLORS = ['#FFF1D0', '#FFD27A', '#FFB347']

function rand(rng, min, max) {
  return min + rng() * (max - min)
}

function evalBezier(p0, p1, p2, t) {
  const u = 1 - t
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
  }
}

function createExplosion(rng = Math.random) {
  const particles = []
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const angle = rand(rng, 0, Math.PI * 2)
    const speed = rand(rng, 150, 540)
    particles.push({
      x: 0,
      y: 0,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      size: rand(rng, 2.5, 6),
      life: rand(rng, 0.45, 1.15),
      age: 0,
      color: EMBER_COLORS[Math.floor(rng() * EMBER_COLORS.length)]
    })
  }

  const smoke = []
  for (let i = 0; i < SMOKE_COUNT; i++) {
    const angle = rand(rng, 0, Math.PI * 2)
    const dist = rand(rng, 10, 90)
    smoke.push({
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      vx: Math.cos(angle) * rand(rng, 10, 40),
      vy: Math.sin(angle) * rand(rng, 10, 40) - rand(rng, 15, 45),
      radius: rand(rng, 22, 46),
      grow: rand(rng, 18, 34),
      life: rand(rng, 0.8, 1.4),
      age: 0
    })
  }

  return {
    particles,
    smoke,
    shockwave: { age: 0, life: 0.45, maxRadius: 220 }
  }
}

function createCrackleSparks(rng = Math.random) {
  const count = 2 + Math.floor(rng() * 3)
  const sparks = []
  for (let i = 0; i < count; i++) {
    const angle = rand(rng, 0, Math.PI * 2)
    const speed = rand(rng, 40, 150)
    sparks.push({
      x: 0,
      y: 0,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      size: rand(rng, 1, 2.2),
      life: rand(rng, 0.18, 0.34),
      age: 0,
      color: SPARK_COLORS[Math.floor(rng() * SPARK_COLORS.length)]
    })
  }
  return sparks
}

function stepParticles(particles, dt) {
  const damping = Math.exp(-2.2 * dt)
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    p.age += dt
    if (p.age >= p.life) {
      particles.splice(i, 1)
      continue
    }
    p.vx *= damping
    p.vy = p.vy * damping + GRAVITY * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
  }
}

function stepExplosion(effect, dt) {
  stepParticles(effect.particles, dt)

  for (let i = effect.smoke.length - 1; i >= 0; i--) {
    const s = effect.smoke[i]
    s.age += dt
    if (s.age >= s.life) {
      effect.smoke.splice(i, 1)
      continue
    }
    s.radius += s.grow * dt
    s.x += s.vx * dt
    s.y += s.vy * dt
  }

  effect.shockwave.age += dt
}

module.exports = {
  FUSE_DURATION_MS,
  EFFECT_DURATION_MS,
  CRACKLE_INTERVAL_MS,
  PARTICLE_COUNT,
  SMOKE_COUNT,
  GRAVITY,
  EMBER_COLORS,
  SPARK_COLORS,
  evalBezier,
  createExplosion,
  createCrackleSparks,
  stepParticles,
  stepExplosion
}
