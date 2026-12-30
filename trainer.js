// One trainer, simultaneous services. Never mix crank counters between services.
import { decode } from './engine.js'
export const names = { '2AD2': 'FTMS', '2A63': 'CPS', '2A5B': 'CSC' }
export class TrainerData {
  constructor() {
    this.channels = new Map()
  }
  ingest(key, bytes, time) {
    if (!Object.hasOwn(names, key)) return
    let stream = this.channels.get(key)
    if (!stream) {
      stream = { prev: {}, samples: {} }
      this.channels.set(key, stream)
    }
    if (time - stream.last > 4500) stream.prev = {}
    let values
    try {
      values = decode(key, bytes, stream.prev)
    } catch {
      return
    }
    stream.last = time
    for (const [k, value] of Object.entries(values)) stream.samples[k] = { value, time, source: names[key] }
  }
  restrict(ids) {
    if (ids) for (const key of this.channels.keys()) if (!ids.includes(key)) this.channels.delete(key)
  }
  // Take primary FTMS values when fresh. Supplement only the absent or stale fields.
  select(now) {
    const result = {}
    for (const key of ['2AD2', '2A63', '2A5B']) {
      const ch = this.channels.get(key)
      if (!ch) continue
      for (const [k, v] of Object.entries(ch.samples)) {
        if (!result[k] || (now - result[k].time > 2000 && v.time > result[k].time)) result[k] = v
      }
    }
    return result
  }
}
