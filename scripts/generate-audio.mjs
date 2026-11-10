/**
 * Casio-style salon loop + table stingers.
 * Square/triangle voices, 120 BPM, 8 bars, seamless loop.
 */
import fs from 'node:fs'
import path from 'node:path'

const RATE = 22050
const OUT = path.resolve('public/audio')
const BPM = 120
const BEAT = 60 / BPM

function clamp(v) {
  return Math.max(-1, Math.min(1, v))
}

function writeWav(name, samples) {
  const n = samples.length
  const buf = Buffer.alloc(44 + n * 2)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + n * 2, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(RATE, 24)
  buf.writeUInt32LE(RATE * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i += 1) {
    buf.writeInt16LE((clamp(samples[i]) * 32767) | 0, 44 + i * 2)
  }
  fs.writeFileSync(path.join(OUT, name), buf)
}

function square(freq, t) {
  const s = Math.sin(2 * Math.PI * freq * t)
  return s >= 0 ? 1 : -1
}

function tri(freq, t) {
  const p = (t * freq) % 1
  return p < 0.5 ? p * 4 - 1 : 3 - p * 4
}

function noise() {
  return Math.random() * 2 - 1
}

const F = {
  C2: 65.41,
  G2: 98.0,
  A2: 110.0,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 783.99,
  A5: 880.0,
  C6: 1046.5,
}

function paintNotes(samples, notes, voice, gain, durationBeats) {
  for (const [startBeat, freq] of notes) {
    if (!freq) continue
    const start = Math.floor(startBeat * BEAT * RATE)
    const len = Math.floor(durationBeats * BEAT * RATE)
    for (let i = 0; i < len && start + i < samples.length; i += 1) {
      const t = i / RATE
      const u = i / len
      let env = 1
      if (u < 0.04) env = u / 0.04
      else if (u > 0.72) env = Math.max(0, (1 - u) / 0.28)
      samples[start + i] += voice(freq, t) * gain * env
    }
  }
}

fs.mkdirSync(OUT, { recursive: true })

const bars = 8
const beats = bars * 4
const ambient = new Float64Array(Math.floor(beats * BEAT * RATE))

const melody = [
  [0, F.C5],
  [1, F.E5],
  [2, F.G5],
  [3, F.E5],
  [4, F.C5],
  [5, F.D5],
  [6, F.E5],
  [7, F.G5],
  [8, F.A4],
  [9, F.C5],
  [10, F.E5],
  [11, F.C5],
  [12, F.G4],
  [13, F.B4],
  [14, F.D5],
  [15, F.G5],
  [16, F.F4],
  [17, F.A4],
  [18, F.C5],
  [19, F.A4],
  [20, F.G4],
  [21, F.B4],
  [22, F.D5],
  [23, F.B4],
  [24, F.C5],
  [25, F.E5],
  [26, F.G5],
  [27, F.C6],
  [28, F.G5],
  [29, F.E5],
  [30, F.D5],
  [31, F.C5],
]

const bass = [
  [0, F.C3],
  [2, F.C3],
  [4, F.G2],
  [6, F.C3],
  [8, F.A2],
  [10, F.A2],
  [12, F.E3],
  [14, F.A2],
  [16, F.F3],
  [18, F.F3],
  [20, F.C3],
  [22, F.F3],
  [24, F.G2],
  [26, F.G2],
  [28, F.G3],
  [30, F.C3],
]

paintNotes(ambient, melody, square, 0.22, 0.92)
paintNotes(
  ambient,
  melody.map(([b, f]) => [b, f ? f / 2 : 0]),
  tri,
  0.1,
  0.92,
)
paintNotes(ambient, bass, tri, 0.26, 1.85)

for (let beat = 0; beat < beats; beat += 1) {
  const kickStart = Math.floor(beat * BEAT * RATE)
  if (beat % 2 === 0) {
    for (let i = 0; i < RATE * 0.08 && kickStart + i < ambient.length; i += 1) {
      const t = i / RATE
      ambient[kickStart + i] += Math.sin(2 * Math.PI * (90 - t * 400) * t) * Math.exp(-t * 28) * 0.28
    }
  }
  const hatStart = Math.floor((beat + 0.5) * BEAT * RATE)
  for (let i = 0; i < RATE * 0.03 && hatStart + i < ambient.length; i += 1) {
    const t = i / RATE
    ambient[hatStart + i] += noise() * Math.exp(-t * 90) * 0.07
  }
}

writeWav('ambient.wav', ambient)

const spin = new Float64Array(Math.floor(RATE * 1.6))
for (let i = 0; i < spin.length; i += 1) {
  const t = i / RATE
  const whir = square(88 + Math.sin(t * 14) * 12, t) * 0.08 + tri(140, t) * 0.1
  const clickPeriod = 0.07
  const phase = t % clickPeriod
  const click = phase < 0.012 ? square(880, t) * (1 - phase / 0.012) * 0.42 : 0
  spin[i] = whir + click
}
writeWav('spin.wav', spin)

const win = new Float64Array(Math.floor(RATE * 1.8))
const winNotes = [F.C5, F.E5, F.G5, F.C6, F.E5]
for (let n = 0; n < winNotes.length; n += 1) {
  const start = Math.floor(n * 0.12 * RATE)
  for (let i = 0; i < RATE * 0.7 && start + i < win.length; i += 1) {
    const t = i / RATE
    const env = Math.exp(-t * 3.1)
    win[start + i] += square(winNotes[n], t) * env * 0.22 + tri(winNotes[n] / 2, t) * env * 0.12
  }
}
writeWav('win.wav', win)

const land = new Float64Array(Math.floor(RATE * 0.7))
for (let i = 0; i < land.length; i += 1) {
  const t = i / RATE
  land[i] =
    Math.sin(2 * Math.PI * 92 * t) * Math.exp(-t * 8) * 0.55 +
    square(F.C5, t) * Math.exp(-t * 7) * 0.18
}
writeWav('land.wav', land)

const chip = new Float64Array(Math.floor(RATE * 0.12))
for (let i = 0; i < chip.length; i += 1) {
  const t = i / RATE
  chip[i] = square(F.E5, t) * Math.exp(-t * 36) * 0.45 + noise() * Math.exp(-t * 50) * 0.12
}
writeWav('chip.wav', chip)

const lock = new Float64Array(Math.floor(RATE * 0.4))
for (let i = 0; i < lock.length; i += 1) {
  const t = i / RATE
  lock[i] = tri(F.C3, t) * Math.exp(-t * 8) * 0.5 + square(F.G4, t) * Math.exp(-t * 16) * 0.12
}
writeWav('lock.wav', lock)

const miss = new Float64Array(Math.floor(RATE * 0.7))
const missNotes = [F.G4, F.E4, F.C4]
for (let n = 0; n < missNotes.length; n += 1) {
  const start = Math.floor(n * 0.11 * RATE)
  for (let i = 0; i < RATE * 0.48 && start + i < miss.length; i += 1) {
    const t = i / RATE
    const env = Math.exp(-t * 5.4)
    miss[start + i] += tri(missNotes[n], t) * env * 0.2 + square(missNotes[n] / 2, t) * env * 0.07
  }
}
writeWav('miss.wav', miss)

console.log('wrote', fs.readdirSync(OUT).join(', '))
