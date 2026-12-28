'use strict';

const { timingSafeEqual } = require('node:crypto');
let syncing = false;
let refreshing = false;
let lastInputRefreshMs = 0;

async function sync(days) {
  if (syncing) return null;
  syncing = true;
  try {
    return await runWeeklySync({ days });
  } finally {
    syncing = false;
  }
}

async function refreshInputs(now = Date.now()) {
  if (syncing || refreshing) return null;
  if (now - lastInputRefreshMs < 55 * 60 * 1000) return null;
  refreshing = true;
  try {
    const res = await refreshForecastInputs({ now });
    if (res && res.refreshed) lastInputRefreshMs = now;
    return res;
  } finally {
    refreshing = false;
  }
}

const http = require('node:http');
const { generateForecast, getModelStatus } = require('./forecast.cjs');
const { runWeeklySync, refreshForecastInputs } = require('./weekly_sync.cjs');

const PORT = Number(process.env.PORT || 1890);
const HOST = process.env.HOST || '0.0.0.0';

function sendJson(res, status, payload) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.writeHead(status);
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 65536) { reject(new Error('İstek gövdesi çok büyük')); req.destroy(); }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (_) { reject(new Error('Geçersiz JSON')); }
    });
    req.on('error', reject);
  });
}

// Dahili zamanlayıcı: Haftalık eğitim (Pazartesi 03:00) ve saatlik girdi yenileme (TZ=Europe/Istanbul)
const INPUT_REFRESH_MINUTE = Math.min(59, Math.max(0, Number(process.env.INPUT_REFRESH_MINUTE ?? 5)));
let lastRunDate = null;
let lastRefreshHourKey = null;
function startWeeklyScheduler() {
  setInterval(async () => {
    const now = new Date();
    const day = now.getDay(); // 1 = Pazartesi
    const hour = now.getHours();
    const minute = now.getMinutes();
    const dateKey = now.toISOString().slice(0, 10);
    const hourSlot = `${dateKey}T${String(hour).padStart(2, '0')}`;

    if (day === 1 && hour === 3 && lastRunDate !== dateKey) {
      lastRunDate = dateKey;
      console.log(`[scheduler] Haftalık veri indirme ve öz-eğitim başlatıldı (${dateKey})`);
      try {
        const res = await sync(7);
        console.log('[scheduler] Tamamlandı:', JSON.stringify(res));
      } catch (err) {
        console.error('[scheduler] Hata:', err.message);
      }
      return;
    }

    if (minute >= INPUT_REFRESH_MINUTE && lastRefreshHourKey !== hourSlot) {
      lastRefreshHourKey = hourSlot;
      try {
        const res = await refreshInputs(now.getTime());
        if (res) console.log('[scheduler] Saatlik tahmin girdileri:', JSON.stringify(res));
      } catch (err) {
        console.error('[scheduler] Girdi yenileme hatası:', err.message);
      }
    }
  }, 60 * 1000);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { sendJson(res, 204, {}); return; }
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);

  if (url.pathname === '/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, service: 'akilli-kampus-ai', port: PORT, status: getModelStatus().ready ? 'ready' : 'waiting_data' });
    return;
  }

  if (url.pathname === '/api/ml/status' && req.method === 'GET') {
    sendJson(res, 200, getModelStatus());
    return;
  }

  if (url.pathname === '/api/ml/forecast' && req.method === 'GET') {
    const hours = Number(url.searchParams.get('hours')) || 24;
    sendJson(res, 200, generateForecast(hours));
    return;
  }

  if (url.pathname === '/api/ml/retrain' && req.method === 'POST') {
    try {
      const token = process.env.ML_RETRAIN_TOKEN;
      if (!token) return sendJson(res, 503, { error: 'Manuel eğitim kapalı.' });
      const expected = Buffer.from('Bearer ' + token);
      const received = Buffer.from(req.headers.authorization || '');
      if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
        return sendJson(res, 401, { error: 'Yetkisiz istek.' });
      }
      const body = await readJsonBody(req);
      const days = Math.min(30, Math.max(1, Number(body.days) || 7));
      const result = await sync(days);
      if (!result) return sendJson(res, 409, { error: 'Eğitim zaten sürüyor.' });
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 500, { error: err.message });
    }
    return;
  }

  sendJson(res, 404, { error: 'Bulunamadı' });
});

module.exports = server;
if (require.main === module) server.listen(PORT, HOST, () => {
  console.log(`Akıllı Kampüs AI Sunucusu çalışıyor: http://${HOST}:${PORT}`);
  startWeeklyScheduler();
});
