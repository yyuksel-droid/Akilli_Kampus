const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'kampus-test-'))
test.after(() => fs.rmSync(process.env.DATA_DIR, {recursive:true, force:true}))
const {trainModel, LATEST_MODEL_PATH} = require('../docker-ai-server/train.cjs')
const {generateForecast, getModelStatus} = require('../docker-ai-server/forecast.cjs')

test('Yetersiz ölçüm geçerli modeli ezmez, eski tahmin yayımlanmaz', () => {
  const end = Date.now()
  const records = Array.from({length:72}, (_, i) => ({
    timestamp:new Date(end - (71-i)*3600000).toISOString(),
    temp:15 + Math.sin(i)
  }))
  const train = rows => trainModel({records:rows,source:'live'})
  assert.equal(train(records.slice(0,47)).promoted,false)
  assert.equal(fs.existsSync(LATEST_MODEL_PATH),false)
  const gap = records.filter((_,i)=>i!==40)
  assert.equal(train(gap).promoted,false)
  assert.equal(train(records).promoted,true)
  const forecast = generateForecast(6)
  assert.equal(forecast.series.temp.length,6)
  assert.ok(Date.parse(forecast.series.temp[0].timestamp)>Date.now())
  assert.equal(train([]).promoted,false)
  assert.equal(getModelStatus().ready,true)
  const model = JSON.parse(fs.readFileSync(LATEST_MODEL_PATH))
  model.models.temp.lastTimestamp = records[0].timestamp
  fs.writeFileSync(LATEST_MODEL_PATH,JSON.stringify(model))
  assert.equal(getModelStatus().ready,false)
  assert.deepEqual(generateForecast().series,{})
  model.models = {}
  fs.writeFileSync(LATEST_MODEL_PATH,JSON.stringify(model))
  assert.equal(generateForecast().ready,false)
})

test('Eğitim uçları oturumsuz veya anahtarsız çağrıları reddeder', async t => {
  const ml = require('../docker-ai-server/server.cjs')
  await new Promise(resolve=>ml.listen(0,'127.0.0.1',resolve))
  t.after(()=>ml.close())
  const app = await require('../api.cjs').start({configPath:path.join(process.env.DATA_DIR,'test.json')})
  t.after(()=>app.server.close())
  const post = async (url,headers={}) => (await fetch(url+'api/ml/retrain',{method:'POST',headers})).status
  const url = 'http://127.0.0.1:'+ml.address().port+'/'
  assert.equal(await post(app.url),401)
  delete process.env.ML_RETRAIN_TOKEN
  assert.equal(await post(url),503)
  process.env.ML_RETRAIN_TOKEN = 'test-only'
  assert.equal(await post(url),401)
  assert.equal(await post(url,{Authorization:'Bearer test-fake'}),401)
})

test('Pazartesi eğitilen model perşembe günü yeni ölçümlerle tahmin üretir, veri kesilince gizler', async () => {
  const { refreshForecastInputs } = require('../docker-ai-server/weekly_sync.cjs')
  const mondayEnd = Date.parse('2026-12-21T03:00:00.000Z')
  const mondayRecords = Array.from({length:72}, (_, i) => ({
    timestamp: new Date(mondayEnd - (71 - i) * 3600000).toISOString(),
    temp: 10 + Math.sin(i / 4)
  }))
  const trained = trainModel({ records: mondayRecords, source: 'live' })
  assert.equal(trained.promoted, true)
  const before = JSON.parse(fs.readFileSync(LATEST_MODEL_PATH, 'utf8'))
  const mondayWeights = before.models.temp.weights

  // Perşembe (+72 saat): yeni veri yokken eski tahmin gizlenmeli
  const thursdayNow = mondayEnd + 72 * 3600000 + 10 * 60000
  assert.equal(getModelStatus(undefined, thursdayNow).ready, false)
  assert.deepEqual(generateForecast(6, thursdayNow).series, {})

  // Kopuk (1 saat eksik) girdi penceresi mevcut modeli bozmamalı
  const gappedThursday = Array.from({length:24}, (_, i) => ({
    timestamp: new Date(mondayEnd + (72 - (23 - i)) * 3600000).toISOString(),
    temp: 14 + Math.cos(i / 3)
  })).filter((_, i) => i !== 10)
  const gapRes = await refreshForecastInputs({ records: gappedThursday, now: thursdayNow })
  assert.equal(gapRes.refreshed, false)

  // Kesintisiz 24 ardışık saatlik güncel ölçüm: ağırlıklar korunarak tahmin güncellenmeli
  const thursdayRecords = Array.from({length:24}, (_, i) => ({
    timestamp: new Date(mondayEnd + (72 - (23 - i)) * 3600000).toISOString(),
    temp: 14 + Math.cos(i / 3)
  }))
  const okRes = await refreshForecastInputs({ records: thursdayRecords, now: thursdayNow })
  assert.equal(okRes.refreshed, true)
  assert.deepEqual(okRes.updatedMetrics, ['temp'])

  const after = JSON.parse(fs.readFileSync(LATEST_MODEL_PATH, 'utf8'))
  assert.deepEqual(after.models.temp.weights, mondayWeights)
  assert.equal(getModelStatus(undefined, thursdayNow).ready, true)
  const fc = generateForecast(6, thursdayNow)
  assert.equal(fc.series.temp.length, 6)
  assert.ok(Date.parse(fc.series.temp[0].timestamp) > thursdayNow)

  // Veri kesilirse (2 saat sonra yeni ölçüm yok) geçmiş tahmin yayımlanmamalı
  const outageNow = thursdayNow + 2 * 3600000
  assert.equal(getModelStatus(undefined, outageNow).ready, false)
  assert.deepEqual(generateForecast(6, outageNow).series, {})
})

test('Kampüs anahtarı uzak HTTP adreslerine gönderilmez', () => {
  const { requireSecureEndpoint } = require('../docker-ai-server/transport.cjs')
  assert.throws(() => requireSecureEndpoint('http://10.1.52.69:1880/api/v1/admin'), /HTTPS/)
  assert.throws(() => requireSecureEndpoint('http://localhost.example.org'), /HTTPS/)
  requireSecureEndpoint('https://campus.example.org/api/v1/admin')
  requireSecureEndpoint('http://127.0.0.1:1880/api/v1/admin')
})
