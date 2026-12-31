// Canlı REST API verisini arayüzün ortak zaman eksenine dönüştürür.
const LIVE_WEATHER_MAP = {
  temp: ['sicaklik', 1],
  hum: ['nem', 1],
  pressure: ['basinc', 1],
  wind: ['ruzgar_hizi', 1],
  dir: ['ruzgar_yonu', 1],
  rain: ['yagis_siddeti', 1],
  light: ['isik', 1],
  gust: ['maks_ruzgar_hizi', 1],
  low: ['min_ruzgar_hizi', 1],
  minDir: ['min_ruzgar_yonu', 1],
  maxDir: ['maks_ruzgar_yonu', 1],
  sea: ['slp_qnh', 1],
  dew: ['ciy_noktasi_td', 1],
  feel: ['hissedilen_sicaklik', 1],
  vapor: ['gercek_buhar_ea', 1],
  sat: ['doygun_buhar_es', 1],
  ratio: ['karisim_orani_w', 1000],
  specific: ['ozgul_nem_q', 1000],
  density: ['hava_yogunlugu_rho', 1],
  u: ['ruzgar_u', 1],
  v: ['ruzgar_v', 1]
}

const LIVE_GAS_FIELDS = ['o3', 'no2', 'so2', 'co', 'co2']
const LIVE_PM_MAP = { pm1: 'pm1_0', pm25: 'pm2_5', pm10: 'pm10', tsp: 'tsp' }

function alignSeries(points, times, strideMs, scale = 1) {
  const out = new Array(times.length).fill(NaN)
  if (!Array.isArray(points) || !points.length || !times.length) return out
  const map = new Map()
  for (const pt of points) {
    if (!Array.isArray(pt) || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue
    const bucket = Math.round(pt[0] / strideMs) * strideMs
    map.set(bucket, pt[1] * scale)
  }
  for (let i = 0; i < times.length; i++) {
    const val = map.get(times[i])
    if (Number.isFinite(val)) out[i] = val
  }
  return out
}

function visionTime(record) {
  const time = record._time ?? record.time
  return typeof time === 'number' ? time : Date.parse(time)
}

function collectLiveTimes(hours, end, stride, weather, air, movement, strideMs) {
  const set = new Set()
  const add = pts => {
    if (!Array.isArray(pts)) return
    for (const pt of pts) {
      if (Array.isArray(pt) && Number.isFinite(pt[0])) {
        set.add(Math.round(pt[0] / strideMs) * strideMs)
      }
    }
  }
  if (weather && typeof weather === 'object') {
    for (const pts of Object.values(weather)) add(pts)
  }
  if (air?.series) {
    for (const group of Object.values(air.series)) {
      if (group && typeof group === 'object') {
        for (const pts of Object.values(group)) add(pts)
      }
    }
  }
  if (Array.isArray(movement?.records)) {
    for (const r of movement.records) {
      const t = visionTime(r)
      if (Number.isFinite(t)) set.add(Math.round(t / strideMs) * strideMs)
    }
  }
  if (set.size > 0) return Array.from(set).sort((a, b) => a - b)

  const count = Math.max(1, Math.floor((12 * hours) / stride))
  const interval = stride * step
  const start = Math.round((end - (count - 1) * interval) / interval) * interval
  return Array.from({ length: count }, (_, i) => start + i * interval)
}

function mapVisionRecords(records, times, strideMs) {
  const out = {}
  for (let i = 0; i < sites.length; i++) {
    out['walk' + i] = new Array(times.length).fill(NaN)
    out['car' + i] = new Array(times.length).fill(NaN)
    out['age' + i] = new Array(times.length).fill(NaN)
  }
  if (!Array.isArray(records) || !records.length || !times.length) return out

  const idxByTime = new Map(times.map((t, i) => [t, i]))
  for (const r of records) {
    const t = visionTime(r)
    const raw = r._value ?? r.value
    if (raw == null || String(raw).trim() === '') continue
    const val = Number(raw)
    if (!Number.isFinite(t) || !Number.isFinite(val)) continue
    const ti = idxByTime.get(Math.round(t / strideMs) * strideMs)
    if (ti == null) continue

    const field = String(r._field || r.field || '').toLowerCase()
    const siteTag = String(r.site || r.kamera || r.camera || r.nokta || r.location || '').toLowerCase()
    // Match the longest name first: Marmaray I is a prefix of Marmaray II.
    let siteIndex = -1
    for (let i = 0; i < sites.length; i++) {
      if (siteTag.includes(sites[i].toLowerCase()) &&
          (siteIndex < 0 || sites[i].length > sites[siteIndex].length)) siteIndex = i
    }
    if (siteIndex === -1) siteIndex = sites.findIndex((_, i) => new RegExp('cam'+(i+1)+'(?![0-9])').test(field))
    if (siteIndex === -1 && !field.includes('cam')) siteIndex = sites.findIndex((_, i) => field.endsWith(String(i)))
    if (siteIndex === -1) continue

    if (/walk|yaya|pedestrian|person/.test(field)) out['walk' + siteIndex][ti] = val
    else if (/car|arac|vehicle/.test(field)) out['car' + siteIndex][ti] = val
    else if (/age|yas|latency/.test(field)) out['age' + siteIndex][ti] = val
  }
  return out
}

function buildLiveData(hours, end, payload, { preserveTimes = false } = {}) {
  const stride = periods.find(p => p[0] === hours)?.[2] || 1
  // Haritada her alanın kendi API zamanı gösterilir. Grafikler ortak aralığa yuvarlanır.
  const strideMs = preserveTimes ? 1 : stride * step
  const weather = payload?.weather || null
  const air = payload?.air || null
  const movement = payload?.movement || null

  const times = collectLiveTimes(hours, end, stride, weather, air, movement, strideMs)
  const data = {
    times,
    hours,
    stride,
    end: times.at(-1) || end,
    live: true,
    rows: [],
    aqiMeta: air?.aqiMeta || {}
  }

  for (const [key, [field, scale]] of Object.entries(LIVE_WEATHER_MAP)) {
    data[key] = alignSeries(weather?.[field], times, strideMs, scale)
  }

  data.volume = data.temp.map((t, i) =>
    Number.isFinite(t) && Number.isFinite(data.pressure[i]) && data.pressure[i] > 0
      ? 83.144626 * (273.15 + t) / data.pressure[i]
      : NaN
  )

  for (const [key, field] of Object.entries(LIVE_PM_MAP)) {
    data[key] = alignSeries(air?.series?.particulates?.[field], times, strideMs, 1)
  }

  LIVE_GAS_FIELDS.forEach((field, i) => {
    data['ppm' + i] = alignSeries(air?.series?.ppm?.[field], times, strideMs, 1)
    data['pt' + i] = alignSeries(air?.series?.ugm3_anlik?.[field], times, strideMs, 1)
    data['std' + i] = alignSeries(air?.series?.ugm3_nsa?.[field], times, strideMs, 1)
    data['line' + i] = data['pt' + i].slice()
    data['idx' + i] = alignSeries(air?.series?.aqi?.[field + '_aqi'], times, strideMs, 1)
  })

  data.hki = alignSeries(air?.series?.aqi?.anlik_pt_aqi, times, strideMs, 1)
  data.norm = alignSeries(air?.series?.aqi?.nsa_aqi, times, strideMs, 1)

  const vision = mapVisionRecords(movement?.records, times, strideMs)
  Object.assign(data, vision)

  // Fixed periods always use five-minute counts, independent of chart resolution.
  const last = Math.floor(end / step) * step
  const midnight = Math.floor((last + 10800000) / 86400000) * 86400000 - 10800000
  const start = Math.min(midnight, last - 71 * step)
  const slots = Array.from({length: 1 + (last - start) / step}, (_, i) => start + i * step)
  const counts = mapVisionRecords(payload?.fixed?.records, slots, step)
  const rows = slots.map((_, i) => {
    const row = {}
    for (let j = 0; j < sites.length; j++) {
      row['walk'+j] = counts['walk'+j][i]
      row['car'+j] = counts['car'+j][i]
    }
    return row
  })
  data.fixedCounts = [rows.slice((midnight - start) / step), rows.slice(-72)]

  events.forEach((_, i) => {
    data['event' + i] = new Array(times.length).fill(0)
  })

  const keys = Object.keys(data).filter(k => Array.isArray(data[k]) && data[k].length === times.length && k !== 'times' && k !== 'fixedCounts')
  data.rows = times.map((_, i) => {
    const row = {}
    for (const k of keys) row[k] = data[k][i]
    return row
  })

  return data
}
