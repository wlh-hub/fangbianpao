const STORAGE_KEY = 'firecracker_settings'
const DEFAULT_SETTINGS = { sound: true, vibrate: true }

function normalize(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  return {
    sound: typeof source.sound === 'boolean' ? source.sound : DEFAULT_SETTINGS.sound,
    vibrate: typeof source.vibrate === 'boolean' ? source.vibrate : DEFAULT_SETTINGS.vibrate
  }
}

function createSettingsStore(storage) {
  return {
    load() {
      return normalize(storage.get(STORAGE_KEY))
    },
    save(settings) {
      const normalized = normalize(settings)
      storage.set(STORAGE_KEY, normalized)
      return normalized
    }
  }
}

module.exports = {
  STORAGE_KEY,
  DEFAULT_SETTINGS,
  normalize,
  createSettingsStore
}
