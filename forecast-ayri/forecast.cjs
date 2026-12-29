'use strict';

const fs = require('fs');
const path = require('path');
const { buildFeatures, dot, LATEST_MODEL_PATH, MODELS_HISTORY_DIR, METRICS } = require('../docker-ai-server/train.cjs');

const METRIC_LABELS = {
  temp: { label: 'Sıcaklık', unit: '°C' },
  hum: { label: 'Nem', unit: '%' },
  pressure: { label: 'Basınç', unit: 'hPa' },
  wind: { label: 'Rüzgar', unit: 'm/s' },
  pm25: { label: 'PM2.5', unit: 'µg/m³' },
  pm10: { label: 'PM10', unit: 'µg/m³' },
  hki: { label: 'Ulusal HKİ', unit: 'puan' },
  no2: { label: 'NO₂', unit: 'µg/m³' },
  o3: { label: 'O₃', unit: 'µg/m³' },
  so2: { label: 'SO₂', unit: 'µg/m³' },
  co: { label: 'CO', unit: 'µg/m³' },
  co2: { label: 'CO₂', unit: 'ppm' }
};

function loadLatestModel() {
  if (!fs.existsSync(LATEST_MODEL_PATH)) return null;
  try { return JSON.parse(fs.readFileSync(LATEST_MODEL_PATH, 'utf8')); } catch (_) { return null; }
}

function getTrainingHistory(limit = 10) {
  if (!fs.existsSync(MODELS_HISTORY_DIR)) return [];
  return fs.readdirSync(MODELS_HISTORY_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse()
    .slice(0, limit)
    .map((file) => {
      try {
        const m = JSON.parse(fs.readFileSync(path.join(MODELS_HISTORY_DIR, file), 'utf8'));
        return {
          version: m.version,
          trainedAt: m.trainedAt,
          source: m.source,
          totalSamples: m.totalSamples,
          csbMatchedSamples: m.csbMatchedSamples || 0,
          avgRmse: m.avgRmse,
          promoted: m.promoted !== false
        };
      } catch (_) { return null; }
    })
    .filter(Boolean);
}

function usableMetrics(model, now = Date.now()) {
  return METRICS.filter(key => {
    const m = model?.models?.[key];
    const age = now - Date.parse(m?.lastTimestamp);
    return age >= 0 && age < 3600000 && m.lastValues24?.length === 24 &&
      m.lastValues24.every(Number.isFinite) && m.metrics && Array.isArray(m.weights) &&
      m.weights.length > 0 && m.weights.every(Number.isFinite);
  });
}

function getModelStatus(model = loadLatestModel(), now = Date.now()) {
  if (!model) {
    return { ready: false, source: 'none', trainedAt: null, inputsRefreshedAt: null, totalSamples: 0, csbMatchedSamples: 0, avgRmse: null, metrics: {}, history: getTrainingHistory() };
  }
  const metricsSummary = {};
  for (const k of usableMetrics(model, now)) {
    const v = model.models[k];
    metricsSummary[k] = {
      label: (METRIC_LABELS[k] || {}).label || k,
      unit: (METRIC_LABELS[k] || {}).unit || '',
      samples: v.samples,
      mae: v.metrics.mae,
      rmse: v.metrics.rmse,
      r2: v.metrics.r2
    };
  }
  return {
    ready: Object.keys(metricsSummary).length > 0,
    version: model.version,
    source: model.source,
    trainedAt: model.trainedAt,
    inputsRefreshedAt: model.inputsRefreshedAt || null,
    totalSamples: model.totalSamples,
    csbMatchedSamples: model.csbMatchedSamples || 0,
    avgRmse: model.avgRmse,
    metrics: metricsSummary,
    history: getTrainingHistory()
  };
}

function clamp(v, [lo, hi]) { return Math.max(lo, Math.min(hi, v)); }

function forecastMetric(m, hours) {
  const buf = m.lastValues24.slice();
  const baseMs = new Date(m.lastTimestamp).getTime();
  const [lo, hi] = m.bounds || [-1e6, 1e6];
  const std = Math.max(0.1, (m.metrics && m.metrics.residualStd) || m.diffStd || 1);
  const points = [];
  for (let step = 1; step <= hours; step += 1) {
    const ts = new Date(baseMs + step * 3600 * 1000).toISOString();
    const len = buf.length;
    const lags = [buf[len - 1], buf[len - 2], buf[len - 3], buf[len - 6], buf[len - 12], buf[len - 24]];
    const pred = clamp(dot(m.weights, buildFeatures(lags, ts, 0)), [lo, hi]);
    const band = std * Math.sqrt(1 + step * 0.08) * 1.4;
    buf.push(pred);
    points.push({
      step,
      timestamp: ts,
      value: Number(pred.toFixed(2)),
      upper: Number(clamp(pred + band, [lo, hi]).toFixed(2)),
      lower: Number(clamp(pred - band, [lo, hi]).toFixed(2))
    });
  }
  return points;
}

function detectAnomalies(seriesMap, model) {
  const anomalies = [];
  for (const [metric, points] of Object.entries(seriesMap)) {
    const m = model.models[metric];
    if (!m || points.length === 0) continue;
    const meta = METRIC_LABELS[metric] || { label: metric, unit: '' };
    const std = Math.max(0.4, m.diffStd || 1);
    let prev = m.lastValues24[m.lastValues24.length - 1];
    for (const pt of points) {
      const delta = pt.value - prev;
      const z = Math.abs(delta) / std;
      if (z >= 2.2) {
        anomalies.push({
          metric,
          label: meta.label,
          unit: meta.unit,
          timestamp: pt.timestamp,
          direction: delta > 0 ? 'Ani yükseliş' : 'Ani düşüş',
          severity: z >= 3.2 ? 'Yüksek' : 'Orta',
          expected: pt.value,
          delta: Number(delta.toFixed(2)),
          zScore: Number(z.toFixed(2))
        });
      }
      prev = pt.value;
    }
  }
  return anomalies.sort((a, b) => b.zScore - a.zScore).slice(0, 12);
}

function buildRisks(seriesMap) {
  const risks = [];
  const maxOf = (k) => (seriesMap[k] && seriesMap[k].length ? Math.max(...seriesMap[k].map((p) => p.value)) : null);
  const minOf = (k) => (seriesMap[k] && seriesMap[k].length ? Math.min(...seriesMap[k].map((p) => p.value)) : null);
  const clampPct = (v) => Math.round(Math.max(5, Math.min(98, v)));
  if (maxOf('hki') !== null) risks.push({ label: 'Hava kalitesi bozulması', value: clampPct((maxOf('hki') - 35) * 0.9), max: 100 });
  if (maxOf('pm25') !== null) risks.push({ label: 'PM2.5 eşik aşımı', value: clampPct((maxOf('pm25') / 50) * 65), max: 100 });
  if (maxOf('pm10') !== null) risks.push({ label: 'PM10 toz artışı', value: clampPct((maxOf('pm10') / 100) * 60), max: 100 });
  if (minOf('pressure') !== null && maxOf('hum') !== null) {
    risks.push({ label: 'Yağış / alçak basınç', value: clampPct((1016 - minOf('pressure')) * 5 + (maxOf('hum') - 60) * 1.4), max: 100 });
  }
  if (maxOf('wind') !== null) risks.push({ label: 'Kuvvetli rüzgar', value: clampPct((maxOf('wind') / 12) * 70), max: 100 });
  if (minOf('temp') !== null) risks.push({ label: 'Soğuk / don riski', value: clampPct((10 - minOf('temp')) * 11), max: 100 });
  return risks;
}

function generateForecast(hoursInput = 24, now = Date.now()) {
  const allowed = [6, 24, 72, 168];
  const hours = allowed.includes(Number(hoursInput)) ? Number(hoursInput) : 24;
  const model = loadLatestModel();
  if (!model) {
    return { ready: false, source: 'none', hours, trainedAt: null, inputsRefreshedAt: null, series: {}, anomalies: [], risks: [], modelMetrics: {}, history: getTrainingHistory() };
  }
  const series = {};
  const status = getModelStatus(model, now);
  const lastObserved = {};
  for (const metric of Object.keys(status.metrics)) {
    lastObserved[metric] = model.models[metric].lastTimestamp;
    series[metric] = forecastMetric(model.models[metric], hours);
  }
  return {
    ready: status.ready,
    lastObserved,
    version: model.version,
    source: model.source,
    hours,
    trainedAt: model.trainedAt,
    inputsRefreshedAt: model.inputsRefreshedAt || null,
    totalSamples: model.totalSamples,
    csbMatchedSamples: model.csbMatchedSamples || 0,
    avgRmse: model.avgRmse,
    series,
    anomalies: detectAnomalies(series, model),
    risks: buildRisks(series),
    modelMetrics: status.metrics,
    history: getTrainingHistory()
  };
}

module.exports = { generateForecast, getModelStatus, METRIC_LABELS };
