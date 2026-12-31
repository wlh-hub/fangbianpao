const engine = require('../../utils/engine.js')
const { createSettingsStore } = require('../../utils/settings.js')

const STATE = {
  IDLE: 'idle',
  LIT: 'lit',
  EXPLODING: 'exploding'
}

const HINTS = {
  idle: '轻点屏幕，点燃鞭炮',
  lit: '引信已点燃…',
  exploding: '砰！'
}

const FLASH_LIFE_SECONDS = 0.12
const SHAKE_LIFE_SECONDS = 0.28
const SHAKE_AMPLITUDE = 7
const SHARE_TITLE = '来和我一起放鞭炮，年味拉满'

Page({
  data: {
    state: STATE.IDLE,
    hint: HINTS.idle,
    soundOn: true,
    vibrateOn: true
  },

  onLoad() {
    this.settingsStore = createSettingsStore({
      get: (key) => wx.getStorageSync(key),
      set: (key, value) => wx.setStorageSync(key, value)
    })
    this.settings = this.settingsStore.load()
    this.setData({
      soundOn: this.settings.sound,
      vibrateOn: this.settings.vibrate
    })
  },

  onReady() {
    this.initCanvas()
  },

  onShow() {
    wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
    if (!this.canvas) return
    if (this.state !== STATE.IDLE) {
      this.effect = null
      this.crackles = []
      this.state = STATE.IDLE
      this.stateStart = Date.now()
      this.syncHint()
    }
    this.startLoop()
  },

  onHide() {
    this.stopLoop()
    if (this.fuseAudio) this.fuseAudio.stop()
    if (this.explodeAudio) this.explodeAudio.stop()
  },

  onUnload() {
    this.stopLoop()
    if (this.fuseAudio) this.fuseAudio.destroy()
    if (this.explodeAudio) this.explodeAudio.destroy()
  },

  onShareAppMessage() {
    return { title: SHARE_TITLE, path: '/pages/index/index' }
  },

  onShareTimeline() {
    return { title: SHARE_TITLE }
  },

  initCanvas() {
    wx.createSelectorQuery()
      .in(this)
      .select('#scene')
      .fields({ node: true, size: true })
      .exec((res) => {
        const info = res[0]
        const canvas = info.node
        const windowInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
        const dpr = windowInfo.pixelRatio
        canvas.width = info.width * dpr
        canvas.height = info.height * dpr
        const ctx = canvas.getContext('2d')
        ctx.scale(dpr, dpr)

        this.canvas = canvas
        this.ctx = ctx
        this.width = info.width
        this.height = info.height
        this.state = STATE.IDLE
        this.stateStart = Date.now()
        this.lastTime = Date.now()
        this.effect = null
        this.crackles = []
        this.crackleTimer = 0
        this.colorCache = {}
        this.running = false
        this.initAudio()
        this.startLoop()
      })
  },

  initAudio() {
    if (wx.setInnerAudioOption) {
      wx.setInnerAudioOption({ obeyMuteSwitch: false })
    }
    this.fuseAudio = this.createAudio('/audio/fuse.wav')
    this.explodeAudio = this.createAudio('/audio/explode.wav')
    this.primeAudio(this.fuseAudio)
    this.primeAudio(this.explodeAudio)
  },

  createAudio(src) {
    const audio = wx.createInnerAudioContext()
    audio.src = src
    audio.volume = 1
    return audio
  },

  primeAudio(audio) {
    let priming = true
    const finish = () => {
      if (!priming) return
      priming = false
      audio.offPlay(finish)
      audio.stop()
      audio.volume = 1
    }
    audio.onPlay(finish)
    audio.volume = 0
    audio.play()
    audio.cancelPrime = () => {
      if (!priming) return
      priming = false
      audio.offPlay(finish)
      audio.volume = 1
    }
  },

  playAudio(audio) {
    if (audio.cancelPrime) audio.cancelPrime()
    audio.volume = 1
    audio.stop()
    audio.play()
  },

  toggleSound() {
    this.settings = this.settingsStore.save({ ...this.settings, sound: !this.settings.sound })
    if (!this.settings.sound) {
      if (this.fuseAudio) this.fuseAudio.stop()
      if (this.explodeAudio) this.explodeAudio.stop()
    }
    this.setData({ soundOn: this.settings.sound })
  },

  toggleVibrate() {
    this.settings = this.settingsStore.save({ ...this.settings, vibrate: !this.settings.vibrate })
    this.setData({ vibrateOn: this.settings.vibrate })
  },

  ignite() {
    if (!this.ctx || this.state !== STATE.IDLE) return
    this.state = STATE.LIT
    this.stateStart = Date.now()
    this.crackleTimer = 0
    this.crackles = []
    if (this.settings.sound) this.playAudio(this.fuseAudio)
    this.syncHint()
  },

  explode() {
    this.state = STATE.EXPLODING
    this.stateStart = Date.now()
    this.effect = engine.createExplosion()
    this.crackles = []
    if (this.settings.sound) this.playAudio(this.explodeAudio)
    if (this.settings.vibrate) wx.vibrateShort({ type: 'heavy' })
    this.syncHint()
  },

  syncHint() {
    const state = this.state
    this.setData({ state, hint: HINTS[state] })
  },

  startLoop() {
    if (this.running) return
    this.running = true
    this.lastTime = Date.now()
    this.loop()
  },

  stopLoop() {
    this.running = false
    if (this.canvas && this.rafId) {
      this.canvas.cancelAnimationFrame(this.rafId)
    }
    this.rafId = null
  },

  loop() {
    if (!this.running) return
    const now = Date.now()
    const dt = Math.min(0.05, (now - this.lastTime) / 1000)
    this.lastTime = now
    this.update(now, dt)
    this.render(now)
    this.rafId = this.canvas.requestAnimationFrame(() => this.loop())
  },

  update(now, dt) {
    if (this.state === STATE.LIT) {
      this.crackleTimer += dt * 1000
      if (this.crackleTimer >= engine.CRACKLE_INTERVAL_MS) {
        this.crackleTimer = 0
        const fuse = this.getLayout().fuse
        const t = Math.min(1, (now - this.stateStart) / engine.FUSE_DURATION_MS)
        const tip = engine.evalBezier(fuse.p0, fuse.p1, fuse.p2, t)
        for (const spark of engine.createCrackleSparks()) {
          spark.x = tip.x
          spark.y = tip.y
          this.crackles.push(spark)
        }
      }
      engine.stepParticles(this.crackles, dt)
      if (now - this.stateStart >= engine.FUSE_DURATION_MS) {
        this.explode()
      }
      return
    }

    if (this.state === STATE.EXPLODING) {
      if (this.effect) engine.stepExplosion(this.effect, dt)
      if (now - this.stateStart >= engine.EFFECT_DURATION_MS) {
        this.effect = null
        this.state = STATE.IDLE
        this.stateStart = now
        this.syncHint()
      }
      return
    }

    if (this.crackles.length) {
      engine.stepParticles(this.crackles, dt)
    }
  },

  getLayout() {
    const cx = this.width / 2
    const bodyW = Math.min(this.width * 0.24, 104)
    const bodyH = bodyW * 1.45
    const baseY = this.height * 0.74
    const topY = baseY - bodyH
    return {
      cx,
      bodyW,
      bodyH,
      topY,
      baseY,
      fuse: {
        p0: { x: cx, y: topY + 2 },
        p1: { x: cx + bodyW * 0.62, y: topY - bodyH * 0.42 },
        p2: { x: cx + bodyW * 1.02, y: topY - bodyH * 0.04 }
      },
      boom: { x: cx, y: topY + bodyH * 0.35 }
    }
  },

  render(now) {
    const ctx = this.ctx
    const w = this.width
    const h = this.height
    const layout = this.getLayout()

    ctx.clearRect(0, 0, w, h)
    this.drawBackground(layout)

    let shakeX = 0
    let shakeY = 0
    let explosionAge = null

    if (this.state === STATE.EXPLODING) {
      explosionAge = (now - this.stateStart) / 1000
      if (explosionAge < SHAKE_LIFE_SECONDS) {
        const amp = (1 - explosionAge / SHAKE_LIFE_SECONDS) * SHAKE_AMPLITUDE
        shakeX = (Math.random() * 2 - 1) * amp
        shakeY = (Math.random() * 2 - 1) * amp
      }
    }

    ctx.save()
    ctx.translate(shakeX, shakeY)

    if (this.state === STATE.EXPLODING) {
      this.drawExplosion(now)
    } else {
      this.drawFirecracker(layout)
      this.drawFuseSpark(layout, now)
    }
    this.drawCrackles()

    ctx.restore()

    if (explosionAge !== null && explosionAge < FLASH_LIFE_SECONDS) {
      const alpha = (1 - explosionAge / FLASH_LIFE_SECONDS) * 0.85
      ctx.fillStyle = `rgba(255, 241, 208, ${alpha})`
      ctx.fillRect(0, 0, w, h)
    }
  },

  drawBackground(layout) {
    const ctx = this.ctx
    const w = this.width
    const h = this.height
    ctx.fillStyle = '#140B0D'
    ctx.fillRect(0, 0, w, h)

    const glowX = layout.cx
    const glowY = layout.topY + layout.bodyH * 0.35
    const glow = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, w * 0.85)
    glow.addColorStop(0, 'rgba(122, 32, 20, 0.5)')
    glow.addColorStop(0.55, 'rgba(60, 18, 14, 0.28)')
    glow.addColorStop(1, 'rgba(20, 11, 13, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, w, h)

    const vignette = ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.35,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.72
    )
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.5)')
    ctx.fillStyle = vignette
    ctx.fillRect(0, 0, w, h)
  },

  drawFirecracker(layout) {
    const ctx = this.ctx
    const { cx, bodyW, bodyH, topY, baseY, fuse } = layout
    const left = cx - bodyW / 2

    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
    ctx.beginPath()
    ctx.ellipse(cx, baseY + bodyW * 0.06, bodyW * 0.72, bodyW * 0.14, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.save()
    ctx.strokeStyle = '#4B3A2B'
    ctx.lineWidth = Math.max(2.5, bodyW * 0.045)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(fuse.p0.x, fuse.p0.y)
    ctx.quadraticCurveTo(fuse.p1.x, fuse.p1.y, fuse.p2.x, fuse.p2.y)
    ctx.stroke()
    ctx.restore()

    const radius = bodyW * 0.16
    const bodyGradient = ctx.createLinearGradient(left, 0, left + bodyW, 0)
    bodyGradient.addColorStop(0, '#D42A20')
    bodyGradient.addColorStop(0.35, '#B01E17')
    bodyGradient.addColorStop(0.7, '#8A140F')
    bodyGradient.addColorStop(1, '#5E0C0A')
    ctx.fillStyle = bodyGradient
    this.roundRectPath(ctx, left, topY, bodyW, bodyH, radius)
    ctx.fill()

    ctx.save()
    this.roundRectPath(ctx, left, topY, bodyW, bodyH, radius)
    ctx.clip()
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)'
    ctx.lineWidth = 1
    for (let i = 1; i <= 5; i++) {
      const x = left + (bodyW / 6) * i
      ctx.beginPath()
      ctx.moveTo(x, topY)
      ctx.lineTo(x, baseY)
      ctx.stroke()
    }
    const sheen = ctx.createLinearGradient(left, 0, left + bodyW * 0.45, 0)
    sheen.addColorStop(0, 'rgba(255, 230, 200, 0)')
    sheen.addColorStop(0.5, 'rgba(255, 230, 200, 0.22)')
    sheen.addColorStop(1, 'rgba(255, 230, 200, 0)')
    ctx.fillStyle = sheen
    ctx.fillRect(left, topY, bodyW * 0.45, bodyH)
    ctx.restore()

    const bandH = bodyW * 0.17
    this.drawGoldBand(left, topY + bodyH * 0.1, bodyW, bandH)
    this.drawGoldBand(left, baseY - bodyH * 0.1 - bandH, bodyW, bandH)
  },

  drawGoldBand(x, y, w, h) {
    const ctx = this.ctx
    const gradient = ctx.createLinearGradient(x, 0, x + w, 0)
    gradient.addColorStop(0, '#F7DD9C')
    gradient.addColorStop(0.45, '#E7B75B')
    gradient.addColorStop(1, '#B98A3A')
    ctx.fillStyle = gradient
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = 'rgba(255, 248, 220, 0.5)'
    ctx.fillRect(x, y, w, Math.max(1, h * 0.14))
  },

  drawFuseSpark(layout, now) {
    const ctx = this.ctx
    let tip
    let intensity

    if (this.state === STATE.LIT) {
      const t = Math.min(1, (now - this.stateStart) / engine.FUSE_DURATION_MS)
      tip = engine.evalBezier(layout.fuse.p0, layout.fuse.p1, layout.fuse.p2, t)
      intensity = 1
    } else if (this.state === STATE.IDLE) {
      tip = layout.fuse.p2
      intensity = 0.5 + 0.18 * Math.sin(now / 420)
    } else {
      return
    }

    const radius = Math.max(10, layout.bodyW * 0.16) * 2.2
    const glow = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, radius)
    glow.addColorStop(0, `rgba(255, 241, 208, ${0.9 * intensity})`)
    glow.addColorStop(0.35, `rgba(255, 179, 71, ${0.55 * intensity})`)
    glow.addColorStop(1, 'rgba(255, 120, 40, 0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(tip.x, tip.y, radius, 0, Math.PI * 2)
    ctx.fill()
  },

  drawCrackles() {
    const ctx = this.ctx
    if (!this.crackles.length) return
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const p of this.crackles) {
      const alpha = 1 - p.age / p.life
      ctx.fillStyle = this.hexToRgba(p.color, alpha)
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  },

  drawExplosion(now) {
    const ctx = this.ctx
    const effect = this.effect
    if (!effect) return
    const origin = this.getLayout().boom

    for (const s of effect.smoke) {
      const progress = s.age / s.life
      const alpha = 0.16 * (1 - progress)
      if (alpha <= 0) continue
      const x = origin.x + s.x
      const y = origin.y + s.y
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, s.radius)
      gradient.addColorStop(0, `rgba(140, 123, 112, ${alpha})`)
      gradient.addColorStop(1, 'rgba(140, 123, 112, 0)')
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(x, y, s.radius, 0, Math.PI * 2)
      ctx.fill()
    }

    const shockwave = effect.shockwave
    if (shockwave.age < shockwave.life) {
      const progress = shockwave.age / shockwave.life
      const ease = 1 - Math.pow(1 - progress, 2)
      ctx.save()
      ctx.strokeStyle = `rgba(255, 196, 120, ${0.55 * (1 - progress)})`
      ctx.lineWidth = 3.2 * (1 - progress) + 0.6
      ctx.beginPath()
      ctx.arc(origin.x, origin.y, shockwave.maxRadius * ease + 18, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const p of effect.particles) {
      const fade = 1 - p.age / p.life
      const alpha = Math.min(1, fade * 1.3)
      const x = origin.x + p.x
      const y = origin.y + p.y
      const core = p.size * (0.55 + 0.45 * fade)
      ctx.fillStyle = this.hexToRgba(p.color, 0.25 * alpha)
      ctx.beginPath()
      ctx.arc(x, y, core * 3, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = this.hexToRgba(p.color, alpha)
      ctx.beginPath()
      ctx.arc(x, y, core, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  },

  roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  },

  hexToRgba(hex, alpha) {
    let rgb = this.colorCache[hex]
    if (!rgb) {
      rgb = [
        parseInt(hex.slice(1, 3), 16),
        parseInt(hex.slice(3, 5), 16),
        parseInt(hex.slice(5, 7), 16)
      ]
      this.colorCache[hex] = rgb
    }
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`
  }
})
