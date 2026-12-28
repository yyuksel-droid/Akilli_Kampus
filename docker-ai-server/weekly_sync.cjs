'use strict';

const fs = require('fs');
const path = require('path');

const DATA_ROOT = process.env.DATA_DIR || path.join(__dirname, 'data');
const WEEKLY_DIR = path.join(DATA_ROOT, 'weekly');
const CSB_DIR = path.join(DATA_ROOT, 'csb');
const LOG_DIR = path.join(DATA_ROOT, 'logs');
const HISTORY_PATH = path.join(DATA_ROOT, 'history.json');
const LOG_PATH = path.join(LOG_DIR, 'sync.log');

const METRICS = [
  'temp', 'hum', 'pressure', 'wind',
  'pm25', 'pm10', 'hki', 'no2', 'o3', 'so2', 'co', 'co2'
];

const METEO_BUCKET = process.env.BUCKET_WEATHER || 'Meteroloji_Verileri';
const GAS_BUCKET = process.env.BUCKET_GAS || 'Gaz_Verileri';

function ensureDirs() {
  for (const dir of [DATA_ROOT, WEEKLY_DIR, CSB_DIR, LOG_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function logLine(msg) {
  ensureDirs();
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  fs.appendFileSync(LOG_PATH, line, 'utf8');
  process.stdout.write(line);
}

function loadConfig() {
  const cfgPath = path.join(__dirname, 'runtime.config.json');
  let fileCfg = {};
  if (fs.existsSync(cfgPath)) {
    try {
      fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    } catch (_) {}
  }
  const baseUrl = (process.env.CAMPUS_API_BASE || process.env.CAMPUS_API_URL || fileCfg.CAMPUS_API_BASE || 'https://10.1.52.69:1880/api/v1/admin').replace(/\/+$/, '');
  const token = process.env.CAMPUS_API_TOKEN || process.env.SUPER_ADMIN_API_KEY || fileCfg.CAMPUS_API_TOKEN || fileCfg.SUPER_ADMIN_API_KEY || fileCfg.token || '';
  const csbFeedUrl = process.env.CSB_FEED_URL || fileCfg.CSB_FEED_URL || '';
  const rawApiMode = (process.env.CAMPUS_API_MODE || fileCfg.apiMode || '').toLowerCase();
  // Node-RED /api/v1/admin yalnızca GET /api/v1/admin/:domain/:mode + X-API-Key kabul eder
  const isNodeRedAdmin = /\/api\/v1\/admin(?:\/|$)/i.test(baseUrl);
  const apiMode = (isNodeRedAdmin && rawApiMode !== 'flux-direct')
    ? 'admin'
    : (rawApiMode || (baseUrl.includes('/api/v2/query') ? 'flux' : 'admin'));
  return { baseUrl, token, csbFeedUrl, apiMode };
}

function hourKey(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCMinutes(0, 0, 0);
  return d.toISOString();
}

function normalizeNumber(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const cleaned = String(v).trim().replace(',', '.');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function mapCampusField(field, birim) {
  switch (field) {
    case 'sicaklik': return 'temp';
    case 'nem': return 'hum';
    case 'basinc':
    case 'slp_qnh': return 'pressure';
    case 'ruzgar_hizi': return 'wind';
    case 'pm2_5': return (!birim || birim === 'ugm3_anlik' || birim === 'ugm3_nsa') ? 'pm25' : null;
    case 'pm10': return (!birim || birim === 'ugm3_anlik' || birim === 'ugm3_nsa') ? 'pm10' : null;
    case 'aqi': return 'hki';
    case 'no2': return (!birim || birim === 'ugm3_anlik' || birim === 'ugm3_nsa') ? 'no2' : null;
    case 'o3': return (!birim || birim === 'ugm3_anlik' || birim === 'ugm3_nsa') ? 'o3' : null;
    case 'so2': return (!birim || birim === 'ugm3_anlik' || birim === 'ugm3_nsa') ? 'so2' : null;
    case 'co': return (!birim || birim === 'ugm3_anlik' || birim === 'ugm3_nsa' || birim === 'ppm') ? 'co' : null;
    case 'co2': return (!birim || birim === 'ppm') ? 'co2' : null;
    default: return null;
  }
}

function parseInfluxCsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i += 1; }
        else inQuotes = false;
      } else cur += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur);
      cur = '';
    } else cur += ch;
  }
  cells.push(cur);
  return cells;
}

function parseInfluxCsv(text) {
  const records = [];
  let header = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      if (!line) header = null;
      continue;
    }
    const cells = parseInfluxCsvLine(line);
    if (!header || (cells.includes('_time') && cells.includes('_value') && cells.includes('_field'))) {
      header = cells;
      continue;
    }
    const row = {};
    for (let i = 0; i < header.length; i += 1) {
      if (header[i]) row[header[i]] = cells[i] ?? '';
    }
    records.push(row);
  }
  return records;
}

function selectAllowedRange(days = 7) {
  if (days <= 1) return '-24h';
  if (days <= 7) return '-7d';
  return '-30d';
}

const { requireSecureEndpoint } = require('./transport.cjs')

async function fetchAdminEndpoint(baseUrl, token, domain, params = {}) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const url = new URL(`${cleanBase}/${encodeURIComponent(domain)}/history`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  }

  requireSecureEndpoint(url)
  const res = await fetch(url.toString(), {
    redirect: 'error',
    method: 'GET',
    signal: AbortSignal.timeout(20000),
    headers: {
      'X-API-Key': token,
      Accept: 'application/json'
    }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} (${domain}${params.measurement ? '/' + params.measurement : params.birim ? '/' + params.birim : ''})`);
  const text = await res.text();
  if (!text.trim()) return [];
  const parsed = JSON.parse(text);
  if (Array.isArray(parsed)) return parsed;
  return parsed.data || parsed.records || parsed.rows || parsed.payload || [];
}

async function fetchCampusBucket(baseUrl, token, apiMode, bucket, days = 7) {
  if (apiMode === 'admin') {
    const range = selectAllowedRange(days);
    if (bucket === METEO_BUCKET) {
      return fetchAdminEndpoint(baseUrl, token, 'meteo', { range, window: '1h', agg: 'mean' });
    }
    if (bucket === GAS_BUCKET) {
      const [gasRows, co2Rows, aqiRows] = await Promise.all([
        fetchAdminEndpoint(baseUrl, token, 'gas', { range, window: '1h', agg: 'last', birim: 'ugm3_anlik' }),
        fetchAdminEndpoint(baseUrl, token, 'gas', { range, window: '1h', agg: 'last', birim: 'ppm', fields: 'co2' }).catch(() => []),
        fetchAdminEndpoint(baseUrl, token, 'gas', { range, window: '1h', agg: 'last', measurement: 'aqi_verileri' }).catch(() => [])
      ]);
      return [
        ...gasRows.map((r) => ({ ...r, birim: r.birim || 'ugm3_anlik' })),
        ...co2Rows.map((r) => ({ ...r, birim: r.birim || 'ppm' })),
        ...aqiRows
      ];
    }
  }

  const flux = `from(bucket:${JSON.stringify(bucket)})
    |> range(start:-${days * 24}h)
    |> aggregateWindow(every:1h,fn:last,createEmpty:false,timeSrc:"_time")
    |> keep(columns:["_time","_measurement","_field","_value","birim","kosul"])`;

  const headers = {
    Authorization: `Token ${token}`,
    Accept: 'application/json, application/csv, text/csv'
  };
  let body;
  if (apiMode === 'json') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify({ bucket, query: flux });
  } else {
    headers['Content-Type'] = 'application/vnd.flux';
    body = flux;
  }

  requireSecureEndpoint(baseUrl)
  const res = await fetch(baseUrl, {
    redirect: 'error',
    method: 'POST',
    signal: AbortSignal.timeout(20000),
    headers,
    body
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} (${bucket})`);
  const text = await res.text();
  const ctype = (res.headers.get('content-type') || '').toLowerCase();
  if (ctype.includes('json')) {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : (parsed.data || parsed.records || []);
  }
  return parseInfluxCsv(text);
}

function ingestCampusRows(rows, mapByHour) {
  let count = 0;
  for (const row of rows || []) {
    const ts = row._time || row.time || row.timestamp || row.ts || row.date;
    const key = hourKey(ts);
    if (!key) continue;
    if (!mapByHour.has(key)) {
      mapByHour.set(key, { timestamp: key, source: 'campus', csb_matched: false });
    }
    const target = mapByHour.get(key);

    if (row._field !== undefined && row._value !== undefined) {
      const metric = mapCampusField(String(row._field).toLowerCase(), row.birim || row.kosul);
      const val = normalizeNumber(row._value);
      if (metric && val !== null) {
        target[metric] = val;
        count += 1;
      }
      continue;
    }

    for (const [k, v] of Object.entries(row)) {
      const metric = mapCampusField(k.toLowerCase(), row.birim || row.kosul);
      const val = normalizeNumber(v);
      if (metric && val !== null) {
        target[metric] = val;
        count += 1;
      }
    }
  }
  return count;
}

function parseCsvLine(line, delimiter) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  result.push(cur.trim());
  return result;
}

function mapCsbHeader(raw) {
  const h = String(raw || '').toLowerCase()
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
    .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9]/g, '');
  if (/^(tarih|date|timestamp|zaman|time|readdate)$/.test(h)) return '_time';
  if (/^(pm25|pm2_5)$/.test(h)) return 'pm25';
  if (/^pm10$/.test(h)) return 'pm10';
  if (/^so2$/.test(h)) return 'so2';
  if (/^no2$/.test(h)) return 'no2';
  if (/^o3$/.test(h)) return 'o3';
  if (/^co$/.test(h)) return 'co';
  if (/^co2$/.test(h)) return 'co2';
  if (/^(hki|aqi|ulusalhki)$/.test(h)) return 'hki';
  if (/^(sicaklik|temp|temperature|airtemperature)$/.test(h)) return 'temp';
  if (/^(nem|hum|humidity|relativehumidity)$/.test(h)) return 'hum';
  if (/^(basinc|pressure|airpressure)$/.test(h)) return 'pressure';
  if (/^(ruzgar|wind|ruzgarhizi|windspeed)$/.test(h)) return 'wind';
  return null;
}

function parseTurkishOrIsoDate(s) {
  if (!s) return null;
  const trimmed = String(s).trim();
  const m = trimmed.match(/^(\d{2})[./-](\d{2})[./-](\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    const [, dd, mm, yyyy, hh = '00', min = '00', sec = '00'] = m;
    return `${yyyy}-${mm}-${dd}T${hh}:${min}:${sec}Z`;
  }
  return trimmed;
}

function parseCsbCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const delimiter = (lines[0].split(';').length > lines[0].split(',').length) ? ';' : ',';
  const headers = parseCsvLine(lines[0], delimiter).map(mapCsbHeader);
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i], delimiter);
    const obj = {};
    let hasData = false;
    for (let j = 0; j < headers.length; j += 1) {
      const k = headers[j];
      if (!k) continue;
      if (k === '_time') obj._time = parseTurkishOrIsoDate(cols[j]);
      else {
        const val = normalizeNumber(cols[j]);
        if (val !== null) {
          obj[k] = val;
          hasData = true;
        }
      }
    }
    if (obj._time && hasData) rows.push(obj);
  }
  return rows;
}

async function loadCsbRecords(csbFeedUrl) {
  ensureDirs();
  const rows = [];
  const files = fs.readdirSync(CSB_DIR).filter((f) => /\.(csv|json)$/i.test(f));
  for (const file of files) {
    const full = path.join(CSB_DIR, file);
    const raw = fs.readFileSync(full, 'utf8');
    if (file.toLowerCase().endsWith('.json')) {
      try {
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed) ? parsed : (parsed.data || parsed.records || parsed.Object || []);
        for (const item of list) {
          const obj = { _time: parseTurkishOrIsoDate(item.timestamp || item.date || item.tarih || item._time || item.ReadDate) };
          for (const [k, v] of Object.entries(item)) {
            const mk = mapCsbHeader(k);
            if (mk && mk !== '_time') {
              const num = normalizeNumber(v);
              if (num !== null) obj[mk] = num;
            }
          }
          if (obj._time) rows.push(obj);
        }
      } catch (err) {
        logLine(`ÇŞİDB JSON okunamadı (${file}): ${err.message}`);
      }
    } else {
      rows.push(...parseCsbCsv(raw));
    }
  }

  if (csbFeedUrl) {
    try {
      const res = await fetch(csbFeedUrl, { signal: AbortSignal.timeout(15000) });
      if (res.ok) {
        const remote = await res.json();
        const list = Array.isArray(remote) ? remote : (remote.data || remote.records || remote.Object || []);
        for (const item of list) {
          const obj = { _time: parseTurkishOrIsoDate(item.timestamp || item.date || item.tarih || item._time || item.ReadDate) };
          for (const [k, v] of Object.entries(item)) {
            const mk = mapCsbHeader(k);
            if (mk && mk !== '_time') {
              const num = normalizeNumber(v);
              if (num !== null) obj[mk] = num;
            }
          }
          if (obj._time) rows.push(obj);
        }
        logLine(`ÇŞİDB uzak beslemeden ${list.length} kayıt alındı.`);
      }
    } catch (err) {
      logLine(`ÇŞİDB uzak besleme hatası: ${err.message}`);
    }
  }

  return rows;
}

function mergeCsbIntoHistory(csbRows, mapByHour) {
  let matched = 0;
  let added = 0;
  for (const r of csbRows) {
    const key = hourKey(r._time);
    if (!key) continue;
    const existed = mapByHour.has(key);
    if (!existed) {
      mapByHour.set(key, { timestamp: key, source: 'csb', csb_matched: true });
      added += 1;
    } else {
      mapByHour.get(key).csb_matched = true;
      matched += 1;
    }
    const target = mapByHour.get(key);
    for (const m of METRICS) {
      if (r[m] !== undefined && r[m] !== null) {
        target[`csb_${m}`] = r[m];
        if (target[m] === undefined || target[m] === null) target[m] = r[m];
      }
    }
  }
  return { matched, added };
}

function readExistingHistory() {
  if (!fs.existsSync(HISTORY_PATH)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
    return Array.isArray(parsed) ? parsed : (parsed.records || []);
  } catch (_) {
    return [];
  }
}

async function runWeeklySync(options = {}) {
  ensureDirs();
  const { days = 7, skipTrain = false } = options;
  const { baseUrl, token, csbFeedUrl, apiMode } = loadConfig();
  const existing = readExistingHistory();
  const mapByHour = new Map();
  for (const rec of existing) {
    if (rec && rec.timestamp && rec.source !== 'simulation') {
      mapByHour.set(rec.timestamp, { ...rec });
    }
  }

  let campusPoints = 0;
  let campusOnline = false;
  let campusError = null;

  if (token) {
    try {
      const [meteoRows, gasRows] = await Promise.all([
        fetchCampusBucket(baseUrl, token, apiMode, METEO_BUCKET, days),
        fetchCampusBucket(baseUrl, token, apiMode, GAS_BUCKET, days)
      ]);
      campusPoints += ingestCampusRows(meteoRows, mapByHour);
      campusPoints += ingestCampusRows(gasRows, mapByHour);
      campusOnline = true;
      logLine(`Kampüs API senkronizasyonu tamamlandı (${campusPoints} ölçüm).`);
    } catch (err) {
      campusError = err.message;
      logLine(`Kampüs API erişilemedi: ${err.message}`);
    }
  } else {
    campusError = 'CAMPUS_API_TOKEN tanımlı değil';
    logLine('CAMPUS_API_TOKEN tanımlı değil; sadece ÇŞİDB verileri işlenecek.');
  }

  const csbRows = await loadCsbRecords(csbFeedUrl);
  const csbStats = mergeCsbIntoHistory(csbRows, mapByHour);
  if (csbRows.length > 0) {
    logLine(`ÇŞİDB verisi işlendi: ${csbRows.length} satır (eşleşen: ${csbStats.matched}, eklenen: ${csbStats.added}).`);
  }

  const merged = Array.from(mapByHour.values()).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const today = new Date().toISOString().slice(0, 10);
  const weeklyPath = path.join(WEEKLY_DIR, `${today}.json`);

  const result = {
    syncedAt: new Date().toISOString(),
    campusOnline,
    campusError,
    campusPoints,
    csbRows: csbRows.length,
    csbMatched: csbStats.matched,
    totalRecords: merged.length,
    weeklyPath: null,
    trained: false,
    trainSummary: null
  };

  if (merged.length > 0) {
    fs.writeFileSync(weeklyPath, JSON.stringify({ syncedAt: result.syncedAt, records: merged.slice(-24 * days) }, null, 2), 'utf8');
    fs.writeFileSync(HISTORY_PATH, JSON.stringify({ updatedAt: result.syncedAt, source: campusOnline ? 'live' : 'csb', records: merged }, null, 2), 'utf8');
    result.weeklyPath = weeklyPath;
  }

  if (!skipTrain && merged.length >= 48) {
    const { trainModel } = require('./train.cjs');
    result.trainSummary = trainModel({ records: merged, source: campusOnline ? 'live' : 'csb' });
    result.trained = result.trainSummary.metricsTrained > 0;
    if (!result.trained) return result;
    logLine(`Model eğitimi tamamlandı (örnek: ${merged.length}).`);
  } else if (!skipTrain) {
    logLine(`Yeterli canlı kayıt yok (${merged.length} < 48); mevcut model korundu.`);
  }

  return result;
}

function extractContiguousTail24(records, metric, maxHourMs) {
  const byHour = new Map();
  for (const r of records || []) {
    const key = hourKey(r && r.timestamp);
    if (!key) continue;
    const ms = Date.parse(key);
    if (!Number.isFinite(ms) || ms > maxHourMs) continue;
    const val = normalizeNumber(r[metric]);
    if (val === null) continue;
    byHour.set(ms, val);
  }
  if (byHour.size < 24) return null;
  const latestMs = Math.max(...byHour.keys());
  const values = [];
  for (let i = 23; i >= 0; i -= 1) {
    const ts = latestMs - i * 3600000;
    if (!byHour.has(ts)) return null; // Eksik saat varsa kopuk seriyi köprüleme
    values.push(Number(byHour.get(ts).toFixed(3)));
  }
  return { lastTimestamp: new Date(latestMs).toISOString(), lastValues24: values };
}

async function refreshForecastInputs(options = {}) {
  const { LATEST_MODEL_PATH } = require('./train.cjs');
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const completedHourMs = Math.floor(now / 3600000) * 3600000;
  const hours = Math.max(24, Number(options.hours) || 36);

  if (!fs.existsSync(LATEST_MODEL_PATH)) {
    return { refreshed: false, reason: 'no_model', updatedMetrics: [], skippedMetrics: [] };
  }

  let model;
  try {
    model = JSON.parse(fs.readFileSync(LATEST_MODEL_PATH, 'utf8'));
  } catch (_) {
    return { refreshed: false, reason: 'invalid_model', updatedMetrics: [], skippedMetrics: [] };
  }
  if (!model || !model.models || !Object.keys(model.models).length) {
    return { refreshed: false, reason: 'empty_model', updatedMetrics: [], skippedMetrics: [] };
  }

  let records = options.records;
  if (!Array.isArray(records)) {
    const { baseUrl, token, apiMode } = loadConfig();
    if (!token) {
      return { refreshed: false, reason: 'missing_token', updatedMetrics: [], skippedMetrics: [] };
    }
    const existing = readExistingHistory();
    const mapByHour = new Map();
    for (const rec of existing) {
      if (rec && rec.timestamp && rec.source !== 'simulation') {
        mapByHour.set(rec.timestamp, { ...rec });
      }
    }
    const days = Math.max(2, Math.ceil(hours / 24));
    const [meteoRows, gasRows] = await Promise.all([
      fetchCampusBucket(baseUrl, token, apiMode, METEO_BUCKET, days),
      fetchCampusBucket(baseUrl, token, apiMode, GAS_BUCKET, days)
    ]);
    ingestCampusRows(meteoRows, mapByHour);
    ingestCampusRows(gasRows, mapByHour);
    records = Array.from(mapByHour.values()).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }

  const updatedMetrics = [];
  const skippedMetrics = [];

  for (const [metric, entry] of Object.entries(model.models)) {
    if (!entry || !Array.isArray(entry.weights) || !entry.weights.length) {
      skippedMetrics.push(metric);
      continue;
    }
    const tail = extractContiguousTail24(records, metric, completedHourMs);
    if (!tail) {
      skippedMetrics.push(metric);
      continue;
    }
    const prevMs = Date.parse(entry.lastTimestamp);
    const nextMs = Date.parse(tail.lastTimestamp);
    if (Number.isFinite(prevMs) && nextMs < prevMs) {
      skippedMetrics.push(metric);
      continue;
    }
    // Eğitilmiş ağırlıkları ve doğruluk metriklerini koruyarak yalnızca son 24 ardışık saati güncelle
    entry.lastTimestamp = tail.lastTimestamp;
    entry.lastValues24 = tail.lastValues24;
    updatedMetrics.push(metric);
  }

  if (!updatedMetrics.length) {
    return { refreshed: false, reason: 'no_contiguous_window', updatedMetrics, skippedMetrics };
  }

  const refreshedAt = new Date(now).toISOString();
  model.inputsRefreshedAt = refreshedAt;
  const tmpPath = `${LATEST_MODEL_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(model, null, 2), 'utf8');
  fs.renameSync(tmpPath, LATEST_MODEL_PATH);
  logLine(`Tahmin girdileri güncellendi (${updatedMetrics.length} parametre, ağırlıklar korundu).`);

  return {
    refreshed: true,
    inputsRefreshedAt: refreshedAt,
    updatedMetrics,
    skippedMetrics
  };
}

if (require.main === module) {
  runWeeklySync({ days: 7 })
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      logLine(`Haftalık senkronizasyon hatası: ${err.message}`);
      process.exit(1);
    });
}

module.exports = { runWeeklySync, refreshForecastInputs, extractContiguousTail24, METRICS, DATA_ROOT, HISTORY_PATH, CSB_DIR, WEEKLY_DIR, LOG_PATH };
