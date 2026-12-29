const fs = require('fs')
const path = require('path')

const SAMPLE_RATE = 22050
const OUTPUT_DIR = path.join(__dirname, '..', 'audio')
const FUSE_DURATION = 0.9
const EXPLODE_DURATION = 1.3
const TAU = Math.PI * 2

function createRng(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function writeWav(filePath, samples) {
  const dataSize = samples.length * 2
  const buffer = Buffer.alloc(44 + dataSize)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + dataSize, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(SAMPLE_RATE, 24)
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(dataSize, 40)
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]))
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2)
  }
  fs.writeFileSync(filePath, buffer)
}

function fadeEdges(samples, fadeIn, fadeOut) {
  const inCount = Math.floor(fadeIn * SAMPLE_RATE)
  const outCount = Math.floor(fadeOut * SAMPLE_RATE)
  for (let i = 0; i < inCount && i < samples.length; i++) {
    samples[i] *= i / inCount
  }
  for (let i = 0; i < outCount && i < samples.length; i++) {
    samples[samples.length - 1 - i] *= i / outCount
  }
}

function normalize(samples, peak) {
  let max = 0
  for (const s of samples) {
    const abs = Math.abs(s)
    if (abs > max) max = abs
  }
  if (max === 0) return
  const gain = peak / max
  for (let i = 0; i < samples.length; i++) {
    samples[i] *= gain
  }
}

function synthesizeFuse() {
  const rng = createRng(7)
  const total = Math.floor(FUSE_DURATION * SAMPLE_RATE)
  const samples = new Float32Array(total)
  let prevNoise = 0
  let crackle = 0

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE
    const noise = rng() * 2 - 1
    const highPass = noise - prevNoise * 0.92
    prevNoise = noise

    if (rng() < 0.0009) crackle = 1
    crackle *= 0.9993

    const hiss = 0.2 * (0.65 + 0.35 * Math.sin(TAU * 6 * t))
    samples[i] = highPass * (hiss + crackle * 0.85)
  }

  normalize(samples, 0.65)
  fadeEdges(samples, 0.02, 0.1)
  return samples
}

function synthesizeExplode() {
  const rng = createRng(42)
  const total = Math.floor(EXPLODE_DURATION * SAMPLE_RATE)
  const samples = new Float32Array(total)
  let prevNoise = 0
  let phase = 0

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE
    const noise = rng() * 2 - 1
    const lowPass = noise * 0.25 + prevNoise * 0.75
    prevNoise = lowPass

    const burst = noise * Math.exp(-t * 7) * 0.9
    const tail = lowPass * Math.exp(-t * 4) * 0.5

    const freq = 45 + 75 * Math.exp(-t * 5)
    phase += (TAU * freq) / SAMPLE_RATE
    const thump = Math.sin(phase) * Math.exp(-t * 3.2) * 0.8

    samples[i] = burst + tail + thump
  }

  normalize(samples, 0.95)
  fadeEdges(samples, 0.001, 0.18)
  return samples
}

function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  writeWav(path.join(OUTPUT_DIR, 'fuse.wav'), synthesizeFuse())
  writeWav(path.join(OUTPUT_DIR, 'explode.wav'), synthesizeExplode())
  console.log('audio generated: fuse.wav, explode.wav')
}

if (require.main === module) {
  main()
}

module.exports = { synthesizeFuse, synthesizeExplode }
