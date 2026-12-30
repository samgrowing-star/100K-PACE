const iso = (a, t) => new Date(a.id + t * 1000).toISOString()
const tag = (k, v) => (v == null ? '' : '<' + k + '>' + v + '</' + k + '>')
export function laps(a) {
  let groups = []
  for (let row of a.rows) {
    let group = groups.at(-1)
    if (!group || row[11] !== group.rows[0][11]) {
      group = { rows: [], start: group?.end || 0, from: group?.km || 0 }
      groups.push(group)
    }
    group.rows.push(row)
    group.end = row[0]
    group.km = +row[6]
  }
  return groups
}
export function tcx(a) {
  const nested = (k, v) => (v == null ? '' : tag(k, tag('Value', v)))
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2"><Activities><Activity Sport="Biking">' +
    tag('Id', iso(a, 0)) +
    laps(a)
      .map(
        (g) =>
          '<Lap StartTime="' +
          iso(a, g.start) +
          '">' +
          tag('TotalTimeSeconds', g.end - g.start) +
          tag('DistanceMeters', Math.round((g.km - g.from) * 1000)) +
          tag(
            'Calories',
            Math.max(0, Math.round(g.rows.reduce((total, r) => total + (r[3] || 0), 0) / 1004)),
          ) +
          '<Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>' +
          g.rows
            .map(
              (r) =>
                '<Trackpoint>' +
                tag('Time', iso(a, r[0])) +
                tag('AltitudeMeters', r[12]) +
                tag('DistanceMeters', Math.round(r[6] * 1000)) +
                nested('HeartRateBpm', r[7]) +
                tag('Cadence', r[4] == null ? null : Math.round(r[4])) +
                '<Extensions><ns3:TPX>' +
                tag('ns3:Speed', (+r[5] / 3.6).toFixed(3)) +
                tag('ns3:Watts', r[3]) +
                '</ns3:TPX></Extensions></Trackpoint>',
            )
            .join('') +
          '</Track></Lap>',
      )
      .join('') +
    '</Activity></Activities></TrainingCenterDatabase>'
  )
}
// FIT protocol 1.0, uncompressed little endian activity records.
const bytes = (v, n) => Array.from({ length: n }, (_, i) => (Math.round(v) >>> (8 * i)) & 255)
function crc(data) {
  let x = 0
  for (let v of data) {
    x ^= v
    for (let i = 0; i < 8; i++) x = x & 1 ? (x >>> 1) ^ 0xa001 : x >>> 1
  }
  return bytes(x, 2)
}
export function fit(a) {
  const body = [],
    time = Math.floor(a.id / 1000) - 631065600
  const e = 0,
    u = 2,
    s = 132,
    w = 134,
    z = 140,
    sizes = { 0: 1, 2: 1, 132: 2, 134: 4, 140: 4 }
  function define(local, id, fields) {
    body.push(64 | local, 0, 0, ...bytes(id, 2), fields.length)
    for (const [k, t] of fields) body.push(k, sizes[t], t)
    return (...values) => {
      body.push(local)
      fields.forEach(([, type], i) => body.push(...bytes(values[i] ?? -1, sizes[type])))
    }
  }
  define(0, 0, [
    [0, e],
    [1, s],
    [2, s],
    [3, z],
    [4, w],
  ])(4, 255, 1, (time % 4294967294) + 1, time)
  const event = define(1, 21, [
    [253, w],
    [0, e],
    [1, e],
    [4, u],
  ])
  event(time, 0, 0, 0)
  const sample = define(2, 20, [
    [253, w],
    [2, s],
    [3, u],
    [4, u],
    [5, w],
    [6, s],
    [7, s],
  ])
  const lap = define(3, 19, [
    [253, w],
    [254, s],
    [0, e],
    [1, e],
    [2, w],
    [7, w],
    [8, w],
    [9, w],
    [24, e],
    [25, e],
  ])
  const groups = laps(a)
  groups.forEach((g, i) => {
    for (const r of g.rows)
      sample(
        time + r[0],
        r[12] != null ? (+r[12] + 500) * 5 : null,
        r[7],
        r[4],
        r[6] * 100000,
        (r[5] * 1000) / 3.6,
        r[3],
      )
    lap(
      time + g.end,
      i,
      9,
      1,
      time + g.start,
      (g.end - g.start) * 1000,
      (g.end - g.start) * 1000,
      (g.km - g.from) * 100000,
      0,
      2,
    )
  })
  const end = time + a.time
  event(end, 0, 4, 0)
  define(4, 18, [
    [253, w],
    [254, s],
    [0, e],
    [1, e],
    [2, w],
    [5, e],
    [6, e],
    [7, w],
    [8, w],
    [9, w],
    [11, s],
    [20, s],
    [21, s],
    [22, s],
    [25, s],
    [26, s],
  ])(
    end,
    0,
    8,
    1,
    time,
    2,
    6,
    a.time * 1000,
    a.time * 1000,
    a.km * 100000,
    Number(a.metrics?.cal) || 0,
    a.avg,
    a.peak,
    +a.metrics?.gain || 0,
    0,
    groups.length,
  )
  define(5, 34, [
    [253, w],
    [0, w],
    [1, s],
    [2, e],
    [3, e],
    [4, e],
  ])(end, a.time * 1000, 1, 0, 26, 1)
  const header = [14, 16, 0x74, 0x08, ...bytes(body.length, 4), 46, 70, 73, 84]
  return new Uint8Array([...header, ...crc(header), ...body, ...crc(body)])
}
export function as64(data) {
  let raw = ''
  for (let j = 0; j < data.length; j += 8192) raw += String.fromCharCode(...data.subarray(j, j + 8192))
  return btoa(raw)
}
