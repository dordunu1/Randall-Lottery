const ASSETS = {
  casio: `${import.meta.env.BASE_URL}audio/ambient.wav`,
  spin: `${import.meta.env.BASE_URL}audio/spin.wav`,
  win: `${import.meta.env.BASE_URL}audio/win.wav`,
  miss: `${import.meta.env.BASE_URL}audio/miss.wav`,
  land: `${import.meta.env.BASE_URL}audio/land.wav`,
  chip: `${import.meta.env.BASE_URL}audio/chip.wav`,
  lock: `${import.meta.env.BASE_URL}audio/lock.wav`,
} as const

const MUTE_KEY = 'randall.muted'

function make(src: string, loop: boolean, volume: number) {
  const el = new Audio(src)
  el.loop = loop
  el.preload = 'auto'
  el.volume = volume
  el.crossOrigin = 'anonymous'
  return el
}

class RandallAudio {
  private casio = make(ASSETS.casio, true, 0.48)
  private spinLoop = make(ASSETS.spin, true, 0.55)
  private winEl = make(ASSETS.win, false, 0.74)
  private missEl = make(ASSETS.miss, false, 0.58)
  private landEl = make(ASSETS.land, false, 0.64)
  private chipEl = make(ASSETS.chip, false, 0.52)
  private lockEl = make(ASSETS.lock, false, 0.6)

  private _muted = localStorage.getItem(MUTE_KEY) === '1'
  private _unlocked = false
  private drawing = false
  private listeners = new Set<() => void>()

  constructor() {
    this.casio.volume = this._muted ? 0 : 0.48
    this.spinLoop.volume = 0
  }

  get muted() {
    return this._muted
  }

  get unlocked() {
    return this._unlocked
  }

  isMuted() {
    return this._muted
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  private emit() {
    this.listeners.forEach((fn) => fn())
  }

  /** First gesture — browsers will not play until this. */
  unlock() {
    this._unlocked = true
    if (!this._muted) {
      void this.casio.play().catch(() => {
        this._unlocked = false
      })
    }
    this.applyMix()
    this.emit()
  }

  setMuted(next: boolean) {
    this._muted = next
    localStorage.setItem(MUTE_KEY, next ? '1' : '0')
    if (!next) {
      this._unlocked = true
      this.casio.currentTime = this.casio.currentTime || 0
      void this.casio.play().catch(() => undefined)
    } else {
      this.casio.pause()
      this.spinLoop.pause()
    }
    this.applyMix()
    this.emit()
  }

  toggleMute() {
    this.setMuted(!this._muted)
  }

  setDrawing(on: boolean) {
    this.drawing = on
    if (on && !this._muted) {
      this.spinLoop.currentTime = 0
      void this.spinLoop.play().catch(() => undefined)
    } else {
      this.spinLoop.pause()
      this.spinLoop.currentTime = 0
    }
    this.applyMix()
  }

  private applyMix() {
    if (this._muted) {
      this.casio.volume = 0
      this.spinLoop.volume = 0
      this.casio.pause()
      return
    }
    this.casio.volume = this.drawing ? 0.14 : 0.48
    this.spinLoop.volume = this.drawing ? 0.55 : 0
    if (this.casio.paused) void this.casio.play().catch(() => undefined)
  }

  private oneShot(el: HTMLAudioElement) {
    if (this._muted) return
    el.currentTime = 0
    void el.play().catch(() => undefined)
  }

  chip() {
    this.oneShot(this.chipEl)
  }

  lock() {
    this.oneShot(this.lockEl)
  }

  land() {
    this.oneShot(this.landEl)
  }

  win() {
    this.oneShot(this.winEl)
  }

  miss() {
    this.oneShot(this.missEl)
  }

  playChip() {
    this.chip()
  }

  playLock() {
    this.lock()
  }

  playLand() {
    this.land()
  }

  playWin() {
    this.win()
  }
}

export const tableSound = new RandallAudio()
export const tableAudio = tableSound
