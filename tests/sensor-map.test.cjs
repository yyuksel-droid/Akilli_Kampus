const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { EventEmitter } = require('node:events')

const ctx = vm.createContext({ window: new EventTarget(), React: { createContext() {} } })
for (const file of ['Station.js', 'LiveData.js', 'SensorMap.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), ctx)
}

test('Altı saatlik API sorgusu boş ölçümleri atlar, gerçek sıfırı saklar', async t => {
  const request = global.fetch
  const env = process.env
  process.env = { ...env, CAMPUS_API_URL: 'http://127.0.0.1/api/v1/admin',
    CAMPUS_API_MODE: 'admin', CAMPUS_API_TOKEN: 'test', CAMPUS_ADMIN_USER: 'test', CAMPUS_ADMIN_PASS: 'test' }
  t.after(() => { process.env = env })
  const api = await require('../api.cjs').start()
  t.after(() => api.server.close())
  const now = Date.now()
  t.mock.method(global, 'fetch', async url => {
    const params = new URL(url).searchParams
    if (new URL(url).pathname.endsWith('/zhaga_bilgi/history')) {
      assert.equal(params.get('range'), '-24h')
      assert.equal(params.get('window'), '15m')
      assert.equal(params.get('agg'), 'last')
      return Response.json([{ node_id: 'A', _time: now, latitude: 40.807, longitude: 29.36 }])
    }
    assert.equal(params.get('range'), '-6h')
    assert.equal(params.get('window'), '5m')
    return Response.json([
      { _time: now - 300000, sicaklik: '12.5', nem: 0 },
      { _time: now, sicaklik: null, nem: ' ', ruzgar_hizi: '' }
    ])
  })
  const lightingUrl = api.url + 'api/lighting/info?hours=24'
  assert.equal((await request(lightingUrl)).status, 401)
  const login = await request(api.url + 'api/login', {
    method: 'POST', body: JSON.stringify({ username: 'test', password: 'test' })
  })
  assert.equal(login.status, 200)
  const cookie = login.headers.get('set-cookie').split(';')[0]
  const lighting = await request(lightingUrl, { headers: { cookie } })
  assert.equal(lighting.status, 200)
  assert.equal(ctx.lightingLocations((await lighting.json()).records)[0].latTime, now)
  const response = await request(api.url + 'api/weather?hours=6', { headers: { cookie } })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { sicaklik: [[now - 300000, 12.5]], nem: [[now - 300000, 0]] })
})

test('Harita son altı saatte her ölçümün kendi zamanını ve sıfır değerini korur', () => {
  const now = Date.parse('2026-12-31T00:00:00+03:00')
  const start = now - 6 * 3600000
  const payload = {
    weather: {
      sicaklik: [[now - 90000, 12], [now - 30000, NaN], [now + 1, 22]],
      nem: [[start, 55]], ruzgar_hizi: [[start - 1, 2]]
    },
    air: { series: { aqi: { anlik_pt_aqi: [[now - 70000, 34]] } } },
    movement: { records: [
      { _time: now - 20000, site: 'Marmaray I', _field: 'walk', _value: 0 },
      { _time: new Date(now - 40000).toISOString(), site: 'Marmaray I', _field: 'walk', _value: 7 }
    ] }
  }
  const data = ctx.buildLiveData(6, now, payload, { preserveTimes: true })
  const read = key => ctx.latestMapReading(data, key, now)
  assert.deepEqual({ ...read('temp') }, { value: 12, time: now - 90000 })
  assert.deepEqual({ ...read('walk0') }, { value: 0, time: now - 20000 })
  assert.equal(read('hum').time, start)
  assert.equal(read('hki').time, now - 70000)
  assert.equal(read('wind'), undefined)
  assert.equal(read('car0'), undefined)
  const chart = ctx.buildLiveData(6, now, payload)
  assert.ok(chart.times.every(t => t % 300000 === 0))
})

test('Görünür hatalı kareyi başka bir başarı gizlemez, bağlantı dönünce katman yenilenir', () => {
  class Events extends EventEmitter {
    on(names, fn) { for (const name of names.split(' ')) super.on(name, fn); return this }
    off(names, fn) { for (const name of names.split(' ')) super.off(name, fn); return this }
  }
  let visible = true, warning = false, redraws = 0
  const map = Object.assign(new Events(), {
    getPixelBounds: () => ({ overlaps: () => visible }), getZoom: () => 16
  })
  const tiles = Object.assign(new Events(), {
    getTileSize: () => 256, isLoading: () => false, redraw: () => redraws++
  })
  const stop = ctx.watchMapTiles(map, tiles, value => { warning = value })
  const tile = {}, coords = { z: 16, scaleBy: () => ({ add() {} }) }
  tiles.emit('tileerror', { tile, coords })
  tiles.emit('tileload', { tile: {} })
  tiles.emit('load')
  assert.equal(warning, true)
  visible = false
  map.emit('moveend')
  assert.equal(warning, false)
  visible = true
  map.emit('moveend')
  assert.equal(warning, true)
  ctx.window.dispatchEvent(new Event('online'))
  assert.equal(redraws, 1)
  tiles.emit('tileunload', { tile })
  tiles.emit('load')
  assert.equal(warning, false)
  stop()
  ctx.window.dispatchEvent(new Event('online'))
  assert.equal(redraws, 1)
  assert.equal(tiles.listenerCount('tileerror'), 0)
  assert.equal(map.listenerCount('moveend'), 0)
})

test('Aydınlatma GPS kayıtları aynı düğümün son tam konumunu gösterir', () => {
  const time = '2026-12-31T09:00:00Z'
  const nodes = ctx.lightingLocations([
    {node_id:'A',_time:time,latitude:'40,807052',longitude:29.363544},
    {node_id:'A',_time:'2026-12-31T10:00:00Z',latitude:40.81},
    {node_id:'A',_time:'2026-12-31T11:00:00Z',lat:0,lon:0},
    {node_id:'A',_time:'2026-12-31T08:00:00Z',latitude:40.8,longitude:29.3},
    {dev_eui:'B',_time:time,_field:'gps_lat',_value:40.807777},
    {dev_eui:'B',_time:time,_field:'gps_lon',_value:29.359863},
    {node_id:'C',_time:time,lat:0,lon:0},
    {node_id:'D',_time:time,lat:40.8},
    {node_id:'E',_time:time,lat:95,lon:30},
    {node_id:'F',_time:time,lat:40.8},
    {node_id:'F',_time:'2026-12-31T10:00:00Z',lon:29.36},
    {node_id:'G',timestamp:1798707600,lat:40.8,lon:29.3}
  ])
  assert.equal(nodes.find(s=>s.name==='Node G')?.latTime,1798707600000)
  assert.deepEqual(Array.from(nodes,s=>[s.name,s.lat,s.lon]),[
    ['Node A',40.807052,29.363544],['Node B',40.807777,29.359863],['Node G',40.8,29.3]
  ])
})
