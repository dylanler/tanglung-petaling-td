import type { Sound } from './game.ts'

type Voice = OscillatorType | 'noise'

// All instruments are synthesized locally. The first user gesture opens the audio context.
export class Soundscape {
  muted = false
  private context?: AudioContext
  private bus?: GainNode
  private noise?: AudioBuffer
  private nextBeat = 0
  private nextPop = 0
  private beat = 0
  private cooldowns = new Map<Sound, number>()

  unlock() {
    if (this.muted || !window.AudioContext) return
    if (!this.context) {
      const ctx = (this.context = new AudioContext())
      this.bus = ctx.createGain()
      this.bus.gain.value = 0.58
      const limiter = ctx.createDynamicsCompressor()
      this.bus.connect(limiter).connect(ctx.destination)
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    if (this.context.state === 'suspended') void this.context.resume()
  }

  mute() {
    this.muted = !this.muted
    if (!this.muted) this.unlock()
    if (this.context) this.bus!.gain.setTargetAtTime(this.muted ? 0 : 0.58, this.context.currentTime, 0.025)
  }

  pause(on: boolean) {
    if (this.context) {
      if (on) void this.context.suspend()
      else if (!this.muted) void this.context.resume()
    }
  }

  private note(hz: number, peak: number, life: number, voice: Voice = 'sine', wait = 0, end = hz, attack = 0.007) {
    const ctx = this.context!
    const start = ctx.currentTime + wait
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.00001, start)
    env.gain.exponentialRampToValueAtTime(peak, start + attack)
    env.gain.exponentialRampToValueAtTime(0.00001, start + life)
    env.connect(this.bus!)
    if (voice === 'noise') {
      const n = ctx.createBufferSource()
      n.buffer = this.noise!
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(hz, start)
      filter.frequency.exponentialRampToValueAtTime(end, start + life)
      n.connect(filter).connect(env)
      n.start(start)
      n.stop(start + life)
    } else {
      const osc = ctx.createOscillator()
      osc.type = voice
      osc.frequency.setValueAtTime(hz, start)
      osc.frequency.exponentialRampToValueAtTime(end, start + life)
      osc.connect(env)
      osc.start(start)
      osc.stop(start + life + 0.01)
    }
  }

  ambience() {
    const ctx = this.context
    if (!ctx || this.muted || ctx.state !== 'running') return
    if (ctx.currentTime > this.nextPop) {
      this.note(
        2000 + Math.random() * 1400,
        0.008 + Math.random() * 0.017,
        0.04 + Math.random() * 0.05,
        'noise',
        0,
        640,
      )
      this.note(370, 0.024, 0.48, 'noise', 0, 155, 0.07)
      this.nextPop = ctx.currentTime + 0.08 + Math.random() * 0.32
    }
    if (ctx.currentTime < this.nextBeat) return
    this.nextBeat = ctx.currentTime + 0.68
    const melody = [
      587, 440, 0, 523, 392, 0, 294, 0, 349, 392, 440, 0, 587, 0, 698, 0, 880, 698, 587, 0, 523, 392, 0, 440, 294,
      0, 392, 349, 294, 0, 0, 0,
    ]
    const index = this.beat++ % melody.length
    const root = [147, 116.54, 130.81, 110][index >> 3]
    if (index % 4 === 0) {
      this.note(root, 0.073, 4.9, 'sine', 0, root, 0.55)
      this.note(root * 1.5, 0.04, 4.5, 'sine', 0.12, root * 1.5, 0.55)
      this.note(root * 2.01, 0.03, 3.1, 'sine', 0.23)
    }
    const f = melody[index]
    if (f) {
      this.note(f * 1.006, 0.053, 2.6, 'triangle', 0, f * 0.995)
      this.note(f * 2, 0.022, 1.02)
      this.note(f * 3.03, 0.013, 0.6)
      this.note(f * 0.998, 0.019, 2.4, 'sine', 0.24)
    }
  }

  play(name: Sound) {
    if (!this.context || this.muted) return
    const now = this.context.currentTime
    if ((this.cooldowns.get(name) ?? -1) > now) return
    this.cooldowns.set(name, now + (name === 'coin' ? 0.11 : 0.055))
    const n = this.note.bind(this)
    switch (name) {
      case 'click':
        n(605, 0.066, 0.14, 'triangle', 0, 390)
        break
      case 'build':
      case 'upgrade':
        n(180, 0.22, 0.38, 'triangle', 0, 55)
        ;(name === 'build' ? [440, 659] : [587, 784, 1175]).forEach((f, i) => n(f, 0.13, 0.75, 'sine', i * 0.09))
        break
      case 'coin':
        n(1319, 0.058, 0.32, 'sine')
        n(1760, 0.047, 0.39, 'sine', 0.072)
        n(3550, 0.014, 0.19)
        break
      case 'gong':
        ;[130, 196.6, 265, 354, 473.6, 716].forEach((f, i) =>
          n(f, 0.28 / (i + 1), 4 - i * 0.27, 'sine', 0, f * 0.98, 0.032),
        )
        n(470, 0.22, 0.62, 'noise', 0, 260)
        break
      case 'ember':
        n(860, 0.05, 0.21, 'sine', 0, 250)
        n(1120, 0.14, 0.29, 'noise', 0, 120)
        break
      case 'cannon':
        n(167, 0.47, 0.55, 'sine', 0, 26)
        n(401, 0.53, 0.53, 'noise', 0, 67)
        n(215, 0.091, 0.36, 'triangle', 0.021, 61)
        break
      case 'tea':
        n(377, 0.11, 0.28, 'sine', 0, 820)
        n(856, 0.1, 0.43, 'noise', 0.05, 1540)
        break
      case 'drum':
        n(199, 0.13, 0.33, 'sine', 0, 76)
        n(242, 0.071, 0.29, 'sine', 0.18, 84)
        break
      case 'thunder':
        n(4410, 0.16, 0.29, 'noise', 0, 357)
        n(871, 0.054, 0.17, 'sawtooth', 0, 170)
        break
      case 'hurt':
        n(134, 0.22, 0.81, 'triangle', 0, 42)
        n(300, 0.3, 0.38, 'noise')
        break
      case 'lion':
        for (let i = 0; i < 8; i++) {
          n(210 + i * 10, 0.36, 0.53, 'sine', i * 0.19, 43)
          n(1470, 0.21, 0.43, 'noise', i * 0.19, 245)
          n([294, 392, 440, 587][i % 4], 0.11, 1, 'triangle', i * 0.19)
        }
        break
      case 'victory':
      case 'defeat':
        ;(name === 'victory' ? [294, 392, 440, 587, 880, 1175] : [392, 294, 233, 196, 147]).forEach((f, i) => {
          n(f, 0.17, 2.5, 'triangle', i * 0.2)
          n(f * 1.498, 0.078, 2.4, 'sine', i * 0.2)
        })
    }
  }
}
