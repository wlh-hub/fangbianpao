const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const AUDIO_DIR = path.join(__dirname, '..', 'audio')

for (const name of ['fuse.wav', 'explode.wav']) {
  test(`${name} is a valid 16-bit mono pcm wav`, () => {
    const buffer = fs.readFileSync(path.join(AUDIO_DIR, name))
    assert.equal(buffer.toString('ascii', 0, 4), 'RIFF')
    assert.equal(buffer.toString('ascii', 8, 12), 'WAVE')
    assert.equal(buffer.toString('ascii', 12, 16), 'fmt ')
    assert.equal(buffer.readUInt16LE(20), 1)
    assert.equal(buffer.readUInt16LE(22), 1)
    assert.equal(buffer.readUInt16LE(34), 16)
    assert.equal(buffer.toString('ascii', 36, 40), 'data')
    assert.ok(buffer.length > 20000)
  })
}
