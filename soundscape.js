// Four instrumental cues and location layers stay inside the offline bundle.
const bank = AUDIO_BANK
const cache = new Map()
const pieces = ['lake', 'valley', 'coast', 'city']
const names = ['涟漪', '山谷回声', '逐浪', '夜航']
const atmos = ['shore', 'stream', 'waves', 'street', 'ridge']
export const places = [
  ['湖畔公路', '钢琴与低音提琴', '浅水拍岸 · 林间鸟鸣'],
  ['阿尔卑斯山谷', '弦乐与低鼓', '山涧流水 · 谷风'],
  ['海岸公路', '尼龙弦吉他与手鼓', '海崖下的潮声'],
  ['城市夜骑', '电子低音与合成器', '远处车流 · 湿路'],
  ['高山挑战', '弦乐与电子节拍交替', '山脊阵风'],
]
const orders = [
  [0, 2, 1, 3],
  [1, 0, 3, 2],
  [2, 3, 0, 1],
  [3, 2, 1, 0],
  [1, 3, 1, 3],
]
export const mixDefaults = { mode: 0, music: 56, ambient: 30, road: 21, mute: false }
const unit = (x) => Math.max(0, Math.min(1, x))
function load(ctx, key) {
  if (!cache.has(key)) {
    const data = Uint8Array.from(atob(bank[key]), (v) => v.charCodeAt(0))
    cache.set(
      key,
      ctx.decodeAudioData(data.buffer).then((b) => (pieces.includes(key) ? b : loop(ctx, b))),
    )
  }
  return cache.get(key)
}
// Fold a tail into the head with equal-power weights. The seam is sample-contiguous.
function loop(ctx, b) {
  const n = Math.min(Math.round(b.sampleRate * 2.2), Math.floor(b.length / 4))
  const l = b.length - n,
    out = ctx.createBuffer(b.numberOfChannels, l, b.sampleRate)
  for (let c = 0; c < b.numberOfChannels; c++) {
    const x = b.getChannelData(c),
      y = out.getChannelData(c)
    y.set(x.subarray(0, l))
    for (let i = 0; i < n; i++) {
      const a = ((i / (n - 1)) * Math.PI) / 2
      y[i] = x[l + i] * Math.cos(a) + x[i] * Math.sin(a)
    }
  }
  return out
}
export function soundtrack(ctx, route, prefs, warn) {
  const gain = (dest, v = 0) => {
    const g = ctx.createGain()
    g.gain.value = v
    g.connect(dest)
    return g
  }
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -7
  limiter.knee.value = 6
  limiter.ratio.value = 10
  limiter.attack.value = 0.003
  limiter.release.value = 0.18
  limiter.connect(ctx.destination)
  const master = gain(limiter),
    duck = gain(master, 1),
    music = gain(duck),
    bed = gain(duck),
    air = gain(duck),
    tyre = gain(duck)
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 5800
  tone.Q.value = -3
  tone.connect(music)
  const active = new Set()
  let playing = true,
    alive = true,
    track = null,
    generation = 0,
    waiting = 0,
    remaining = 0,
    offset = 0,
    current = orders[route][0],
    energy = 0.3,
    speed = 0,
    history = [current],
    wind,
    wheel,
    bad = false
  const now = () => ctx.currentTime
  const smooth = (param, val, time = 0.35) => param.setTargetAtTime(val, now(), time)
  const failure = () => {
    if (alive && !bad) {
      bad = true
      warn()
    }
  }
  function adjust() {
    smooth(master.gain, playing && !prefs.mute ? 0.82 : 0, 0.055)
    smooth(music.gain, (prefs.music / 100) * (0.52 + 0.42 * energy))
    smooth(tone.frequency, 3800 + energy * 12600, 2)
    smooth(bed.gain, (prefs.ambient / 100) * (route === 0 ? 0.93 : 0.42) * (1 - 0.4 * speed))
    smooth(air.gain, (prefs.road / 100) * 0.36 * speed ** 1.5)
    smooth(tyre.gain, (prefs.road / 100) * 0.46 * Math.sqrt(speed))
    if (wind) smooth(wind.playbackRate, 0.78 + speed * 0.52, 1)
    if (wheel) smooth(wheel.playbackRate, 0.64 + 0.68 * speed, 0.45)
  }
  function source(b, node) {
    const s = ctx.createBufferSource()
    s.buffer = b
    s.connect(node)
    active.add(s)
    s.onended = () => {
      active.delete(s)
      s.disconnect()
    }
    return s
  }
  async function layer(key, node, at = 0) {
    const b = await load(ctx, key)
    if (!alive) return
    const s = source(b, node)
    if (node === air) wind = s
    if (node === tyre) wheel = s
    s.loop = true
    s.start(0, at)
    adjust()
  }
  function drop() {
    generation++
    if (!track) return
    const { s, g } = track
    g.gain.cancelScheduledValues(now())
    smooth(g.gain, 0, 0.055)
    s.stop(now() + 0.32)
    track = null
  }
  async function cue(index, from = 0) {
    drop()
    const id = generation
    current = index
    offset = from
    waiting = 0
    const b = await load(ctx, pieces[index])
    if (!alive || !playing || generation !== id) return
    if (from > b.duration - 2) from = 0
    const t = now(),
      seconds = b.duration - from,
      g = gain(tone),
      s = source(b, g)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(1, t + Math.min(2.8, seconds * 0.2))
    g.gain.setValueAtTime(1, t + seconds - Math.min(5, seconds * 0.4))
    g.gain.linearRampToValueAtTime(0, t + seconds - 0.04)
    track = { s, g, start: t - from }
    s.onended = () => {
      active.delete(s)
      s.disconnect()
      g.disconnect()
      if (!alive || !playing || generation !== id) return
      track = null
      offset = 0
      // Let the location fill the interlude. Avoid overlapping unrelated tempos.
      waiting = now() + (prefs.mode === 1 ? 3 : energy > 0.7 ? 6 : energy < 0.25 ? 45 : 20)
    }
    s.start(t, from)
  }
  function next(manual = false) {
    const order = orders[route]
    let index
    if (!manual && prefs.mode === 1) index = route === 4 ? (current === 1 ? 3 : 1) : order[0]
    else if (route === 4) index = current === 3 ? 1 : 3
    else {
      const options = order.filter((x) => !history.slice(-2).includes(x))
      const mood = energy > 0.72 ? [3, 2, 1, 0] : energy < 0.22 ? [0, 1, 2, 3] : order
      index =
        mood.find(
          (i) => options.includes(i) && (energy > 0.72 || energy < 0.22 || !history.slice(-3).includes(i)),
        ) ?? options[0]
    }
    history = [...history.slice(-2), index]
    cue(index).catch(failure)
  }
  layer(atmos[route], bed).catch(failure)
  layer('ridge', air, 8).catch(failure)
  layer('tyre', tyre).catch(failure)
  cue(current).catch(failure)
  adjust()
  return {
    get title() {
      return prefs.mute ? '背景已静音' : !prefs.music || waiting ? '环境间奏' : names[current]
    },
    get current() {
      return current
    },
    next() {
      next(true)
    },
    adjust,
    update(kmh, ratio) {
      if (!alive || !playing) return
      speed = unit(kmh / 55)
      energy += 0.18 * (unit((ratio - 0.38) / 0.8) - energy)
      adjust()
      if (waiting && now() >= waiting) next()
    },
    duck() {
      const t = now(),
        p = duck.gain
      p.cancelScheduledValues(t)
      p.setTargetAtTime(0.23, t, 0.012)
      p.setTargetAtTime(1, t + 0.44, 0.26)
    },
    pause() {
      if (!playing) return
      playing = false
      if (track) offset = now() - track.start
      if (waiting) remaining = Math.max(0.01, waiting - now())
      drop()
      adjust()
    },
    resume() {
      if (playing || !alive) return
      playing = true
      ctx.resume().catch(failure)
      if (remaining) {
        waiting = now() + remaining
        remaining = 0
      } else cue(current, offset).catch(failure)
      adjust()
    },
    dispose() {
      alive = false
      playing = false
      drop()
      adjust()
      for (const s of active) s.stop(now() + 0.35)
    },
  }
}
