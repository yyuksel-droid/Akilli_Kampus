'use strict';

const fs = require('fs');
const path = require('path');

const DATA_ROOT = process.env.DATA_DIR || path.join(__dirname, 'data');
const MODELS_DIR = path.join(DATA_ROOT, 'models');
const MODELS_HISTORY_DIR = path.join(MODELS_DIR, 'history');
const HISTORY_PATH = path.join(DATA_ROOT, 'history.json');
const LATEST_MODEL_PATH = path.join(MODELS_DIR, 'latest.json');

const METRICS = [
  'temp', 'hum', 'pressure', 'wind',
  'pm25', 'pm10', 'hki', 'no2', 'o3', 'so2', 'co', 'co2'
];

const METRIC_BOUNDS = {
  temp: [-15, 48],
  hum: [5, 100],
  pressure: [970, 1050],
  wind: [0, 35],
  pm25: [0, 500],
  pm10: [0, 600],
  hki: [0, 500],
  no2: [0, 400],
  o3: [0, 300],
  so2: [0, 400],
  co: [0, 20000],
  co2: [300, 3000]
};

function ensureDirs() {
  for (const dir of [DATA_ROOT, MODELS_DIR, MODELS_HISTORY_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function solveLinearSystem(A, b) {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-12) continue;
    if (pivot !== col) {
      const tmp = M[col]; M[col] = M[pivot]; M[pivot] = tmp;
    }
    const div = M[col][col];
    for (let j = col; j <= n; j += 1) M[col][j] /= div;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j += 1) M[r][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => (Number.isFinite(row[n]) ? row[n] : 0));
}

function fitRidge(X, y, lambda = 1.0) {
  const rows = X.length;
  const cols = X[0].length;
  const XtX = Array.from({ length: cols }, () => Array(cols).fill(0));
  const Xty = Array(cols).fill(0);
  for (let i = 0; i < rows; i += 1) {
    const xi = X[i];
    const yi = y[i];
    for (let j = 0; j < cols; j += 1) {
      Xty[j] += xi[j] * yi;
      for (let k = j; k < cols; k += 1) XtX[j][k] += xi[j] * xi[k];
    }
  }
  for (let j = 0; j < cols; j += 1) {
    for (let k = 0; k < j; k += 1) XtX[j][k] = XtX[k][j];
    if (j > 0) XtX[j][j] += lambda;
  }
  return solveLinearSystem(XtX, Xty);
}

function dot(w, x) {
  let s = 0;
  for (let i = 0; i < w.length; i += 1) s += w[i] * x[i];
  return s;
}

function buildFeatures(lags, timestampIso, csbDelta = 0) {
  const d = new Date(timestampIso);
  const h = d.getUTCHours();
  const dow = d.getUTCDay();
  const w1 = (2 * Math.PI * h) / 24;
  const w2 = (4 * Math.PI * h) / 24;
  const wd = (2 * Math.PI * dow) / 7;
  return [
    1, lags[0], lags[1], lags[2], lags[3], lags[4], lags[5],
    Math.sin(w1), Math.cos(w1), Math.sin(w2), Math.cos(w2),
    Math.sin(wd), Math.cos(wd), csbDelta
  ];
}

function extractSeries(records, metric) {
  const out = [];
  for (const r of records) {
    const v = r[metric];
    if (typeof v === 'number' && Number.isFinite(v)) {
      // Lag features represent hours. Never bridge a missing observation.
      const time = Date.parse(r.timestamp);
      if (!Number.isFinite(time)) continue;
      if (out.length && time - Date.parse(out.at(-1).ts) !== 3600000) out.length = 0;
      const csbVal = typeof r[`csb_${metric}`] === 'number' ? r[`csb_${metric}`] : null;
      out.push({ ts: r.timestamp, val: v, csbDelta: csbVal !== null ? (csbVal - v) : 0, csbMatched: Boolean(r.csb_matched) });
    }
  }
  return out;
}

function computeStats(actual, pred) {
  const n = actual.length;
  if (n === 0) return { mae: null, rmse: null, r2: null, residualStd: 0 };
  let sumAbs = 0; let sumSq = 0; let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    const err = actual[i] - pred[i];
    sumAbs += Math.abs(err);
    sumSq += err * err;
    sumY += actual[i];
  }
  const meanY = sumY / n;
  let sst = 0;
  for (let i = 0; i < n; i += 1) sst += (actual[i] - meanY) ** 2;
  const rmse = Math.sqrt(sumSq / n);
  const r2 = sst > 1e-9 ? Math.max(-1, 1 - sumSq / sst) : 0;
  return {
    mae: Number((sumAbs / n).toFixed(3)),
    rmse: Number(rmse.toFixed(3)),
    r2: Number(r2.toFixed(3)),
    residualStd: Number(rmse.toFixed(3))
  };
}

function trainMetric(series, metric) {
  if (series.length < 48) return null;
  const X = [];
  const y = [];
  for (let i = 24; i < series.length; i += 1) {
    const lags = [
      series[i - 1].val, series[i - 2].val, series[i - 3].val,
      series[i - 6].val, series[i - 12].val, series[i - 24].val
    ];
    X.push(buildFeatures(lags, series[i].ts, series[i - 1].csbDelta));
    y.push(series[i].val);
  }
  const split = Math.max(16, Math.floor(X.length * 0.8));
  const weights = fitRidge(X.slice(0, split), y.slice(0, split), 2.5);
  const stats = computeStats(y.slice(split), X.slice(split).map((xi) => dot(weights, xi)));

  const values = series.map((s) => s.val);
  const diffs = [];
  for (let i = 1; i < values.length; i += 1) diffs.push(values[i] - values[i - 1]);
  const meanDiff = diffs.reduce((a, b) => a + b, 0) / Math.max(1, diffs.length);
  const diffStd = Math.sqrt(diffs.reduce((a, b) => a + (b - meanDiff) ** 2, 0) / Math.max(1, diffs.length));

  return {
    metric,
    samples: series.length,
    trainSamples: split,
    valSamples: X.length - split,
    weights: weights.map((w) => Number(w.toFixed(6))),
    metrics: stats,
    diffStd: Number(diffStd.toFixed(3)),
    lastTimestamp: series[series.length - 1].ts,
    lastValues24: series.slice(-24).map((s) => Number(s.val.toFixed(3))),
    bounds: METRIC_BOUNDS[metric] || [0, 100000]
  };
}

function readExistingModel() {
  if (!fs.existsSync(LATEST_MODEL_PATH)) return null;
  try { return JSON.parse(fs.readFileSync(LATEST_MODEL_PATH, 'utf8')); } catch (_) { return null; }
}

function averageRmse(model) {
  if (!model || !model.models) return Infinity;
  const vals = Object.values(model.models)
    .map((m) => (m && m.metrics && typeof m.metrics.rmse === 'number' ? m.metrics.rmse : null))
    .filter((v) => v !== null);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : Infinity;
}

function trainModel(options = {}) {
  ensureDirs();
  let records = options.records;
  let source = options.source || 'live';

  if (!records) {
    if (fs.existsSync(HISTORY_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
      records = Array.isArray(parsed) ? parsed : (parsed.records || []);
      source = parsed.source || 'live';
    } else {
      throw new Error('Eğitim için geçmiş veri bulunamadı.');
    }
  }

  const trainedModels = {};
  for (const metric of METRICS) {
    const series = extractSeries(records, metric);
    const m = trainMetric(series, metric);
    if (m) trainedModels[metric] = m;
  }

  const csbMatchedCount = records.filter((r) => r.csb_matched).length;
  if (!Object.keys(trainedModels).length) {
    return { metricsTrained: 0, promoted: false, reason: 'insufficient_data' };
  }
  const candidate = {
    version: `v${Date.now()}`,
    trainedAt: new Date().toISOString(),
    source,
    totalSamples: records.length,
    csbMatchedSamples: csbMatchedCount,
    models: trainedModels,
    avgRmse: null,
    promoted: true
  };
  candidate.avgRmse = Number(averageRmse(candidate).toFixed(3));

  const prev = readExistingModel();
  let promoted = true;
  if (prev && Object.keys(prev.models || {}).length && prev.source === source && prev.totalSamples >= 48 && source === 'live') {
    if (candidate.avgRmse > prev.avgRmse * 1.15) promoted = false;
  }
  candidate.promoted = promoted;

  const stamp = candidate.trainedAt.replace(/[:.]/g, '-');
  fs.writeFileSync(path.join(MODELS_HISTORY_DIR, `${stamp}.json`), JSON.stringify(candidate, null, 2), 'utf8');
  if (promoted || !prev) {
    fs.writeFileSync(LATEST_MODEL_PATH, JSON.stringify(candidate, null, 2), 'utf8');
  }

  return {
    version: candidate.version,
    trainedAt: candidate.trainedAt,
    source: candidate.source,
    totalSamples: candidate.totalSamples,
    csbMatchedSamples: candidate.csbMatchedSamples,
    metricsTrained: Object.keys(trainedModels).length,
    avgRmse: candidate.avgRmse,
    promoted
  };
}

if (require.main === module) {
  try { console.log(JSON.stringify(trainModel(), null, 2)); }
  catch (err) { console.error(err.message); process.exit(1); }
}

module.exports = { trainModel, buildFeatures, dot, LATEST_MODEL_PATH, MODELS_HISTORY_DIR, METRICS };
