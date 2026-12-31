const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const { requireSecureEndpoint } = require('./docker-ai-server/transport.cjs')
const DEFAULT_API_URL = process.env.CAMPUS_API_URL || 'https://10.1.52.69:1880/api/v1/admin'
const DEFAULT_API_MODE = (process.env.CAMPUS_API_MODE || 'admin').toLowerCase() // 'admin' | 'flux' | 'json'
const DEFAULT_ADMIN_USER = 'uteizleme'
const DEFAULT_ADMIN_SALT = '96ce7f91e519deecd66384285b8f57b7'
const DEFAULT_ADMIN_HASH = '645129764713eca00373c5990f8f27d2a0bce2b59a239facbe498681c88ff6600c1e1c18259b3d28d4de6a6e80fea174c9e48297b1c1a06bebc03a7c72731fa8'

const BUCKETS = {
  lightingInfo: process.env.BUCKET_LIGHTING_INFO || 'Aydınlatma_Node_Bilgi_Verileri',
  lightingPower: process.env.BUCKET_LIGHTING_POWER || 'Aydınlatma_Node_Elektrik_Verileri',
  gas: process.env.BUCKET_GAS || 'Gaz_Verileri',
  weather: process.env.BUCKET_WEATHER || 'Meteroloji_Verileri',
  vision: process.env.BUCKET_VISION || 'Vision_Data_Proc'
}

const VALID_HOURS = [1, 6, 24, 168, 720]
const INTERVALS = { 1: '5m', 6: '5m', 24: '5m', 168: '1h', 720: '4h' }
const CACHE_TTL_MS = 55000
const SESSION_TTL_MS = 12 * 60 * 60 * 1000
const COOKIE_NAME = 'akilli_kampus_session'

const WEATHER_RAW_FIELDS = [
  'sicaklik', 'nem', 'basinc', 'isik',
  'ruzgar_hizi', 'min_ruzgar_hizi', 'maks_ruzgar_hizi',
  'ruzgar_yonu', 'min_ruzgar_yonu', 'maks_ruzgar_yonu',
  'yagis_miktari', 'yagis_suresi', 'yagis_siddeti',
  'maks_yagis_siddeti', 'isitici_sicaklik'
]

const WEATHER_DERIVED_FIELDS = [
  'ciy_noktasi_td', 'doygun_buhar_es', 'gercek_buhar_ea',
  'karisim_orani_w', 'ozgul_nem_q', 'hava_yogunlugu_rho',
  'slp_qnh', 'hissedilen_sicaklik', 'ruzgar_u', 'ruzgar_v',
  'ort_yagis_siddeti'
]

const GAS_PARTICULATE_FIELDS = ['pm1_0', 'pm2_5', 'pm10', 'tsp']
const GAS_FIELDS = ['co2', 'so2', 'no2', 'o3', 'co']
const GAS_DERIVED_FIELDS = ['pm_kaba', 'pm_orani', 'ox_ppb']

function getMlApiUrl() {
  const stored = readStoredConfig() || {}
  if (process.env.ML_API_URL) return process.env.ML_API_URL.replace(/\/+$/, '')
  if (stored.mlApiUrl) return stored.mlApiUrl.replace(/\/+$/, '')
  try {
    const u = new URL(DEFAULT_API_URL)
    return `${u.protocol}//${u.hostname}:1890`
  } catch {
    return ''
  }
}

async function proxyMl(req, res, remotePath, method = 'GET', bodyObj = null) {
  const base = getMlApiUrl()
  if (!base) {
    sendJson(res, 503, { ready: false, error: 'ML_API_URL tanımlı değil.' })
    return
  }
  const targetUrl = `${base}${remotePath}`
  try {
    const opts = {
      method,
      signal: AbortSignal.timeout(method === 'POST' ? 60000 : 12000),
      headers: { Accept: 'application/json' }
    }
    if (method === 'POST') {
      const token = process.env.ML_RETRAIN_TOKEN
      if (!token || !base.startsWith('https://') && !['localhost','127.0.0.1'].includes(new URL(base).hostname)) {
        sendJson(res, 503, { error: 'Eğitim için ML_RETRAIN_TOKEN ve yerel veya HTTPS servis adresi gerekli.' })
        return
      }
      opts.headers.Authorization = 'Bearer ' + token
      opts.headers['Content-Type'] = 'application/json'
      opts.body = JSON.stringify(bodyObj || {})
    }
    const response = await fetch(targetUrl, opts)
    const text = await response.text()
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.writeHead(response.status)
    res.end(text)
  } catch (err) {
    const detail = err?.cause?.code || err?.message || 'bağlantı hatası'
    sendJson(res, 503, {
      ready: false,
      error: `Uzak AI sunucusuna ulaşılamadı (${targetUrl}) · ${detail}`
    })
  }
}

const STATIC_FILES = new Set([
  'index.html', 'Station.js', 'Info.js', 'LiveData.js', 'Movement.js', 'Weather.js',
  'Forecast.js', 'leaflet.js', 'leaflet.css', 'SensorLocations.js', 'SensorMap.js', 'panels.css', 'Panels.js', 'react.js', 'react-dom.js', 'ute-logo.png', 'ute-logo-beyaz.png'
])

const memo = new Map()
const sessions = new Map()
let configFilePath = path.join(__dirname, 'auth.config.json')

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex')
  return { salt, hash }
}

function verifyPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) return false
  const derived = crypto.scryptSync(String(password), salt, 64)
  const expected = Buffer.from(expectedHash, 'hex')
  if (derived.length !== expected.length) return false
  return crypto.timingSafeEqual(derived, expected)
}

function readStoredConfig() {
  for (const candidate of [configFilePath, path.join(__dirname, 'runtime.config.json')]) {
    try {
      if (fs.existsSync(candidate)) {
        return JSON.parse(fs.readFileSync(candidate, 'utf8'))
      }
    } catch {
      // Bir sonraki yapılandırma dosyasını dene
    }
  }
  return null
}

function writeStoredConfig(cfg) {
  fs.mkdirSync(path.dirname(configFilePath), { recursive: true })
  fs.writeFileSync(configFilePath, JSON.stringify(cfg, null, 2), { mode: 0o600 })
}

function getEffectiveConfig() {
  const stored = readStoredConfig() || {}
  const envUser = process.env.CAMPUS_ADMIN_USER || ''
  const envPass = process.env.CAMPUS_ADMIN_PASS || ''
  const apiUrl = process.env.CAMPUS_API_URL || stored.apiUrl || DEFAULT_API_URL
  const rawApiMode = (process.env.CAMPUS_API_MODE || stored.apiMode || '').toLowerCase()
  const isNodeRedAdmin = /\/api\/v1\/admin(?:\/|$)/i.test(apiUrl)
  const apiMode = (isNodeRedAdmin && rawApiMode !== 'flux-direct')
    ? 'admin'
    : (rawApiMode || DEFAULT_API_MODE)
  const token = process.env.CAMPUS_API_TOKEN || process.env.SUPER_ADMIN_API_KEY || process.env.TANSU_INFLUX_TOKEN || stored.token || stored.SUPER_ADMIN_API_KEY || ''
  const org = process.env.CAMPUS_INFLUX_ORG || process.env.TANSU_INFLUX_ORG || stored.org || ''
  const username = envUser || DEFAULT_ADMIN_USER
  const salt = DEFAULT_ADMIN_SALT
  const hash = DEFAULT_ADMIN_HASH
  return { username, envPass, salt, hash, stored, apiUrl, apiMode, token, org, hasAuth: true }
}

function parseCookies(req) {
  const out = {}
  const header = req.headers.cookie || ''
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim())
  }
  return out
}

function getSession(req) {
  const sid = parseCookies(req)[COOKIE_NAME]
  if (!sid) return null
  const session = sessions.get(sid)
  if (!session) return null
  if (Date.now() > session.expiresAt) {
    sessions.delete(sid)
    return null
  }
  return { sid, ...session }
}

function createSession(res, username) {
  const sid = crypto.randomBytes(32).toString('hex')
  sessions.set(sid, { username, expiresAt: Date.now() + SESSION_TTL_MS })
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`)
}

function clearSession(req, res) {
  const sid = parseCookies(req)[COOKIE_NAME]
  if (sid) sessions.delete(sid)
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', chunk => {
      raw += chunk
      if (raw.length > 65536) {
        reject(Error('İstek gövdesi çok büyük'))
        req.destroy()
      }
    })
    req.on('end', () => {
      if (!raw) return resolve({})
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(Error('Geçersiz JSON gövdesi'))
      }
    })
    req.on('error', reject)
  })
}

function parseCsvLine(line) {
  const cells = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cur += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      cells.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  cells.push(cur)
  return cells
}

function parseInfluxCsv(text) {
  const records = []
  let header = null
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) {
      if (!line) header = null
      continue
    }
    const cells = parseCsvLine(line)
    if (!header || (cells.includes('_time') && cells.includes('_value') && cells.includes('_field'))) {
      header = cells
      continue
    }
    const row = {}
    for (let i = 0; i < header.length; i++) {
      if (header[i]) row[header[i]] = cells[i] ?? ''
    }
    records.push(row)
  }
  return records
}

function normalizeRecords(payload, contentType) {
  if (contentType.includes('json')) {
    const parsed = JSON.parse(payload)
    if (Array.isArray(parsed)) return parsed
    if (Array.isArray(parsed?.data)) return parsed.data
    if (Array.isArray(parsed?.records)) return parsed.records
    return []
  }
  return parseInfluxCsv(payload)
}

async function runFlux(flux, bucket) {
  const cfg = getEffectiveConfig()
  if (!cfg.token) throw Error('API okuma yetkisi bekleniyor (Giriş / Kurulum veya CAMPUS_API_TOKEN)')

  const targetUrl = cfg.org && cfg.apiUrl.includes('/api/v2/query')
    ? `${cfg.apiUrl}?org=${encodeURIComponent(cfg.org)}`
    : cfg.apiUrl

  requireSecureEndpoint(targetUrl)
  const headers = {
    Authorization: `Token ${cfg.token}`,
    Accept: 'application/json, application/csv, text/csv'
  }

  let body
  if (cfg.apiMode === 'json') {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify({ bucket, org: cfg.org || undefined, query: flux })
  } else {
    headers['Content-Type'] = 'application/vnd.flux'
    body = flux
  }

  let response
  try {
    response = await fetch(targetUrl, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers,
      body
    })
  } catch (err) {
    const code = err?.cause?.code || err?.code || ''
    const detail = err?.cause?.message || err?.message || 'bağlantı hatası'
    throw Error(`Sunucuya ulaşılamadı (${targetUrl})${code ? ' · ' + code : ''} · ${detail}`)
  }

  if (!response.ok) {
    throw Error(`REST API · HTTP ${response.status}`)
  }

  const text = await response.text()
  const contentType = (response.headers.get('content-type') || '').toLowerCase()
  return normalizeRecords(text, contentType)
}

function sortSeriesMap(data) {
  for (const list of Object.values(data)) {
    list.sort((a, b) => a[0] - b[0])
  }
  return data
}

function pushPoint(bucketObj, key, rawTime, rawValue) {
  // Boş ölçüm sıfıra dönüşüp son geçerli kaydın yerini almamalı.
  if (typeof rawValue !== 'number' && (typeof rawValue !== 'string' || !rawValue.trim())) return
  const time = typeof rawTime === 'number' ? rawTime : Date.parse(rawTime)
  const value = Number(rawValue)
  if (key && Number.isFinite(time) && Number.isFinite(value)) {
    (bucketObj[key] ??= []).push([time, value])
  }
}

const ADMIN_DOMAINS = {
  [BUCKETS.weather]: 'meteo',
  [BUCKETS.gas]: 'gas',
  [BUCKETS.vision]: 'vision',
  [BUCKETS.lightingInfo]: 'zhaga_bilgi',
  [BUCKETS.lightingPower]: 'zhaga_elektrik'
}

function getAdminQueryWindow(hours) {
  if (hours <= 1) return { range: '-1h', window: '5m' }
  if (hours <= 6) return { range: '-6h', window: '5m' }
  if (hours <= 24) return { range: '-24h', window: '15m' }
  if (hours <= 168) return { range: '-7d', window: '1h' }
  return { range: '-30d', window: '6h' }
}

async function fetchAdminHistory(domain, params = {}) {
  const cfg = getEffectiveConfig()
  if (!cfg.token) throw Error('API okuma yetkisi bekleniyor (Giriş / Kurulum veya CAMPUS_API_TOKEN)')

  const cleanBase = cfg.apiUrl.replace(/\/+$/, '')
  const url = new URL(`${cleanBase}/${encodeURIComponent(domain)}/history`)
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
  }

  requireSecureEndpoint(url)
  let response
  try {
    response = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: {
        'X-API-Key': cfg.token,
        Accept: 'application/json'
      }
    })
  } catch (err) {
    const code = err?.cause?.code || err?.code || ''
    const detail = err?.cause?.message || err?.message || 'bağlantı hatası'
    throw Error(`Sunucuya ulaşılamadı (${url.origin})${code ? ' · ' + code : ''} · ${detail}`)
  }

  if (!response.ok) {
    throw Error(`REST API · HTTP ${response.status}`)
  }

  const text = await response.text()
  if (!text.trim()) return []
  const parsed = JSON.parse(text)
  if (Array.isArray(parsed)) return parsed
  return parsed.data || parsed.records || parsed.rows || parsed.payload || []
}

async function queryWeather(hours) {
  const cfg = getEffectiveConfig()
  const data = {}
  const allowed = new Set([...WEATHER_RAW_FIELDS, ...WEATHER_DERIVED_FIELDS])

  if (cfg.apiMode === 'admin') {
    const { range, window } = getAdminQueryWindow(hours)
    const records = await fetchAdminHistory('meteo', { range, window, agg: 'mean' })
    for (const r of records) {
      const time = r._time || r.time
      if (r._field !== undefined && r._value !== undefined) {
        const field = r._field || r.field
        if (allowed.has(field)) pushPoint(data, field, time, r._value ?? r.value)
        continue
      }
      for (const [k, v] of Object.entries(r)) {
        if (allowed.has(k)) pushPoint(data, k, time, v)
      }
    }
    sortSeriesMap(data)
    if (!Object.keys(data).length) throw Error('Bu aralıkta meteoroloji ölçümü bulunamadı')
    return data
  }

  const interval = INTERVALS[hours]
  const rawSet = JSON.stringify(WEATHER_RAW_FIELDS)
  const derivedSet = JSON.stringify(WEATHER_DERIVED_FIELDS)
  const flux = `from(bucket:${JSON.stringify(BUCKETS.weather)})
    |> range(start:-${hours}h)
    |> filter(fn:(r)=> (r._measurement=="gebze_sensor_verileri" and contains(value:r._field,set:${rawSet})) or (r._measurement=="turetilmis_veriler" and contains(value:r._field,set:${derivedSet})))
    |> aggregateWindow(every:${interval},fn:last,createEmpty:false,timeSrc:"_time")
    |> keep(columns:["_time","_measurement","_field","_value"])`

  const records = await runFlux(flux, BUCKETS.weather)
  for (const r of records) {
    const field = r._field || r.field
    pushPoint(data, field, r._time || r.time, r._value ?? r.value)
  }
  sortSeriesMap(data)
  if (!Object.keys(data).length) throw Error('Bu aralıkta meteoroloji ölçümü bulunamadı')
  return data
}

async function queryAirQuality(hours) {
  const cfg = getEffectiveConfig()
  const series = { ppm: {}, ugm3_anlik: {}, ugm3_nsa: {}, particulates: {}, derived: {}, aqi: {} }
  const aqiMeta = {}

  const ingestRecord = (r, forcedBirim, forcedMeasurement) => {
    const measurement = forcedMeasurement || r._measurement || r.measurement
    const time = r._time || r.time

    if (r._field !== undefined && r._value !== undefined) {
      const field = r._field || r.field
      const value = r._value ?? r.value
      if (measurement === 'turetilmis_veriler') {
        if (GAS_DERIVED_FIELDS.includes(field)) pushPoint(series.derived, field, time, value)
      } else if (measurement === 'aqi_verileri') {
        const kosul = r.kosul || 'anlik_pt'
        pushPoint(series.aqi, `${kosul}_${field}`, time, value)
        if (r.dominant_pollutant || r.hki_sinif || r.hki_renk) {
          aqiMeta[kosul] = {
            dominant_pollutant: r.dominant_pollutant || null,
            hki_sinif: r.hki_sinif || null,
            hki_renk: r.hki_renk || null
          }
        }
      } else if (GAS_PARTICULATE_FIELDS.includes(field)) {
        pushPoint(series.particulates, field, time, value)
      } else if (GAS_FIELDS.includes(field)) {
        const birim = forcedBirim || r.birim || 'ppm'
        if (series[birim]) pushPoint(series[birim], field, time, value)
      }
      return
    }

    if (measurement === 'aqi_verileri') {
      const kosul = r.kosul || 'anlik_pt'
      for (const [k, v] of Object.entries(r)) {
        if (k.startsWith('_') || ['kosul', 'istasyon', 'birim', 'dominant_pollutant', 'hki_sinif', 'hki_renk'].includes(k)) continue
        pushPoint(series.aqi, `${kosul}_${k}`, time, v)
      }
      if (r.dominant_pollutant || r.hki_sinif || r.hki_renk) {
        aqiMeta[kosul] = {
          dominant_pollutant: r.dominant_pollutant || null,
          hki_sinif: r.hki_sinif || null,
          hki_renk: r.hki_renk || null
        }
      }
      return
    }

    for (const [k, v] of Object.entries(r)) {
      if (measurement === 'turetilmis_veriler') {
        if (GAS_DERIVED_FIELDS.includes(k)) pushPoint(series.derived, k, time, v)
      } else if (GAS_PARTICULATE_FIELDS.includes(k)) {
        pushPoint(series.particulates, k, time, v)
      } else if (GAS_FIELDS.includes(k)) {
        const birim = forcedBirim || r.birim || 'ppm'
        if (series[birim]) pushPoint(series[birim], k, time, v)
      }
    }
  }

  if (cfg.apiMode === 'admin') {
    const { range, window } = getAdminQueryWindow(hours)
    const [ugm3AnlikRows, ugm3NsaRows, ppmRows, aqiRows, derivedRows] = await Promise.all([
      fetchAdminHistory('gas', { range, window, agg: 'last', birim: 'ugm3_anlik' }),
      fetchAdminHistory('gas', { range, window, agg: 'last', birim: 'ugm3_nsa' }).catch(() => []),
      fetchAdminHistory('gas', { range, window, agg: 'last', birim: 'ppm' }).catch(() => []),
      fetchAdminHistory('gas', { range, window, agg: 'last', measurement: 'aqi_verileri' }).catch(() => []),
      fetchAdminHistory('gas', { range, window, agg: 'last', measurement: 'turetilmis_veriler' }).catch(() => [])
    ])
    for (const r of ugm3AnlikRows) ingestRecord(r, 'ugm3_anlik')
    for (const r of ugm3NsaRows) ingestRecord(r, 'ugm3_nsa')
    for (const r of ppmRows) ingestRecord(r, 'ppm')
    for (const r of aqiRows) ingestRecord(r, null, 'aqi_verileri')
    for (const r of derivedRows) ingestRecord(r, null, 'turetilmis_veriler')
    for (const group of Object.values(series)) sortSeriesMap(group)
    return { series, aqiMeta }
  }

  const interval = INTERVALS[hours]
  const sensorSet = JSON.stringify([...GAS_PARTICULATE_FIELDS, ...GAS_FIELDS])
  const derivedSet = JSON.stringify(GAS_DERIVED_FIELDS)
  const flux = `from(bucket:${JSON.stringify(BUCKETS.gas)})
    |> range(start:-${hours}h)
    |> filter(fn:(r)=>
      (r._measurement=="gebze_sensor_verileri" and contains(value:r._field,set:${sensorSet})) or
      (r._measurement=="aqi_verileri") or
      (r._measurement=="turetilmis_veriler" and contains(value:r._field,set:${derivedSet}))
    )
    |> aggregateWindow(every:${interval},fn:last,createEmpty:false,timeSrc:"_time")
    |> keep(columns:["_time","_measurement","_field","_value","birim","kosul","dominant_pollutant","hki_sinif","hki_renk"])`

  const records = await runFlux(flux, BUCKETS.gas)
  for (const r of records) ingestRecord(r)

  for (const group of Object.values(series)) sortSeriesMap(group)
  return { series, aqiMeta }
}

async function queryGenericBucket(bucket, hours) {
  const cfg = getEffectiveConfig()
  if (cfg.apiMode === 'admin' && ADMIN_DOMAINS[bucket]) {
    const { range, window } = getAdminQueryWindow(hours)
    const records = await fetchAdminHistory(ADMIN_DOMAINS[bucket], { range, window, agg: 'last' })
    return { bucket, hours, count: records.length, records }
  }

  const interval = INTERVALS[hours]
  const flux = `from(bucket:${JSON.stringify(bucket)})
    |> range(start:-${hours}h)
    |> aggregateWindow(every:${interval},fn:last,createEmpty:false,timeSrc:"_time")`

  const records = await runFlux(flux, bucket)
  return { bucket, hours, count: records.length, records }
}

async function cached(key, loader) {
  const hit = memo.get(key)
  if (hit && Date.now() - hit.at <= CACHE_TTL_MS) return hit.result
  const promise = loader()
  memo.set(key, { at: Date.now(), result: promise })
  try {
    return await promise
  } catch (err) {
    memo.delete(key)
    throw err
  }
}

function sendJson(res, status, payload) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.writeHead(status)
  res.end(JSON.stringify(payload))
}

function start(options = {}) {
  if (options.configPath) configFilePath = options.configPath

  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    if (req.headers.host !== '127.0.0.1:' + server.address().port) {
      res.writeHead(403).end()
      return
    }

    const url = new URL(req.url, 'http://127.0.0.1')

    if (url.pathname === '/api/auth/status' && req.method === 'GET') {
      const cfg = getEffectiveConfig()
      const session = getSession(req)
      sendJson(res, 200, {
        configured: cfg.hasAuth,
        hasToken: Boolean(cfg.token),
        authenticated: Boolean(session),
        username: session?.username || null,
        apiUrl: cfg.apiUrl,
        apiMode: cfg.apiMode
      })
      return
    }

    if (url.pathname === '/api/login' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req)
        const username = String(body.username || '').trim()
        const password = String(body.password || '')
        const cfg = getEffectiveConfig()

        let ok = false
        if (username === cfg.username) {
          if (cfg.envPass) {
            const a = Buffer.from(password)
            const b = Buffer.from(cfg.envPass)
            ok = a.length === b.length && crypto.timingSafeEqual(a, b)
          } else {
            ok = verifyPassword(password, cfg.salt, cfg.hash)
          }
        }

        if (!ok) {
          sendJson(res, 401, { error: 'Kullanıcı adı veya şifre hatalı.' })
          return
        }

        createSession(res, username)
        sendJson(res, 200, { ok: true, username, hasToken: Boolean(cfg.token) })
      } catch (err) {
        sendJson(res, 400, { error: err.message })
      }
      return
    }

    if (url.pathname === '/api/logout' && req.method === 'POST') {
      clearSession(req, res)
      sendJson(res, 200, { ok: true })
      return
    }

    if (url.pathname === '/api/ml/retrain' && req.method === 'POST') {
      if (!getSession(req)) return sendJson(res, 401, { error: 'Oturum açmanız gerekiyor.' })
      if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) return sendJson(res, 403, { error: 'Geçersiz kaynak.' })
      const body = await readJsonBody(req).catch(() => ({}))
      await proxyMl(req, res, '/api/ml/retrain', 'POST', body)
      return
    }

    if (req.method !== 'GET') {
      res.writeHead(405).end()
      return
    }

    if (url.pathname === '/api/ml/status') {
      await proxyMl(req, res, '/api/ml/status')
      return
    }

    if (url.pathname === '/api/ml/forecast') {
      const hours = Number(url.searchParams.get('hours')) || 24
      await proxyMl(req, res, `/api/ml/forecast?hours=${encodeURIComponent(hours)}`)
      return
    }

    if (url.pathname === '/api/status') {
      const cfg = getEffectiveConfig()
      sendJson(res, 200, {
        configured: Boolean(cfg.token),
        authenticated: Boolean(getSession(req)),
        apiUrl: cfg.apiUrl,
        mode: cfg.apiMode,
        buckets: BUCKETS
      })
      return
    }

    if (['/api/weather', '/api/air-quality', '/api/movement', '/api/lighting', '/api/lighting/info'].includes(url.pathname)) {
      if (!getSession(req)) {
        sendJson(res, 401, { error: 'Oturum açmanız gerekiyor.' })
        return
      }
      const hours = Number(url.searchParams.get('hours'))
      if (!VALID_HOURS.includes(hours)) {
        sendJson(res, 400, { error: 'Geçersiz zaman aralığı' })
        return
      }
      try {
        if (url.pathname === '/api/weather') {
          sendJson(res, 200, await cached(`weather:${hours}`, () => queryWeather(hours)))
        } else if (url.pathname === '/api/air-quality') {
          sendJson(res, 200, await cached(`air:${hours}`, () => queryAirQuality(hours)))
        } else if (url.pathname === '/api/movement') {
          sendJson(res, 200, await cached(`vision:${hours}`, () => queryGenericBucket(BUCKETS.vision, hours)))
        } else if (url.pathname === '/api/lighting/info') {
          const info = await cached('lightingInfo:' + hours, () => queryGenericBucket(BUCKETS.lightingInfo, hours))
          sendJson(res, 200, info)
        } else if (url.pathname === '/api/lighting') {
          const [info, power] = await Promise.all([
            cached(`lightingInfo:${hours}`, () => queryGenericBucket(BUCKETS.lightingInfo, hours)),
            cached(`lightingPower:${hours}`, () => queryGenericBucket(BUCKETS.lightingPower, hours))
          ])
          sendJson(res, 200, { info, power })
        }
      } catch (err) {
        sendJson(res, 503, { error: err.message })
      }
      return
    }

    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    if (!STATIC_FILES.has(file)) {
      res.writeHead(404).end()
      return
    }
    res.setHeader('Content-Type', file.endsWith('png') ? 'image/png' : (file.endsWith('css') ? 'text/css' : file.endsWith('js') ? 'text/javascript' : 'text/html') + '; charset=utf-8')
    res.end(fs.readFileSync(__dirname + '/' + file))
  })

  return new Promise((resolve, reject) => {
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => resolve({ server, url: 'http://127.0.0.1:' + server.address().port + '/' }))
  })
}

module.exports = { start, BUCKETS }
