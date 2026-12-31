const test = require('node:test')
const assert = require('node:assert/strict')
const settings = require('../utils/settings.js')

function createMemoryStorage(initial = {}) {
  const data = { ...initial }
  return {
    data,
    get: (key) => (key in data ? data[key] : ''),
    set: (key, value) => {
      data[key] = value
    }
  }
}

test('load returns defaults when storage is empty', () => {
  const store = settings.createSettingsStore(createMemoryStorage())
  assert.deepEqual(store.load(), { sound: true, vibrate: true })
})

test('normalize falls back to defaults for invalid values', () => {
  assert.deepEqual(settings.normalize({ sound: 'yes', vibrate: false }), {
    sound: true,
    vibrate: false
  })
})

test('normalize handles non-object input', () => {
  assert.deepEqual(settings.normalize('corrupted'), settings.DEFAULT_SETTINGS)
  assert.deepEqual(settings.normalize(null), settings.DEFAULT_SETTINGS)
})

test('save persists and load returns the saved values', () => {
  const storage = createMemoryStorage()
  const store = settings.createSettingsStore(storage)
  store.save({ sound: false, vibrate: true })
  assert.deepEqual(store.load(), { sound: false, vibrate: true })
  assert.deepEqual(storage.data[settings.STORAGE_KEY], { sound: false, vibrate: true })
})
