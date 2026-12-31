const fs=require('fs')
const vm=require('vm')
const ctx={URLSearchParams,innerHeight:720,location:{hash:''},document:{documentElement:{dataset:{}},getElementById:()=>null},ReactDOM:{createRoot:()=>({render:()=>{}})}}
ctx.window=ctx
ctx.self=ctx
vm.createContext(ctx)
const html=fs.readFileSync(__dirname+'/index.html','utf8').replace(/<link rel="stylesheet" href="([\w-]+\.css)">/g,(_,file)=>'<style>'+fs.readFileSync(__dirname+'/'+file,'utf8')+'</style>').replace(/<script src="([\w-]+.js)"><\/script>/g,(_,file)=>'<script>'+fs.readFileSync(__dirname+'/'+file,'utf8')+'</script>')
for(const match of html.matchAll(/<script>([\s\S]*?)<\/script>/g))if(!/rendererPackageName|Vladimir Agafonkin/.test(match[1]))vm.runInContext(match[1],ctx)
const assert=require('node:assert/strict')
const run=s=>vm.runInContext(s,ctx)
assert.equal(ctx.document.documentElement.dataset.theme,'light')
const storage=new Map()
ctx.localStorage={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}
run("saveTheme('dark');applyTheme(readTheme())")
assert.equal(ctx.document.documentElement.dataset.theme,'dark')
run("saveTheme('light');applyTheme(readTheme())")
assert.equal(ctx.document.documentElement.dataset.theme,'light')
assert.match(html,/--series5:/)
const R=ctx.React
R.useState=x=>[typeof x==='function'?x():x,()=>{}]
R.useEffect=R.useLayoutEffect=()=>{}
R.useMemo=f=>f()
R.useCallback=f=>f
R.useRef=x=>({current:x})
let scope,plots
const windows=[]
ctx.open=url=>windows.push(url)
R.useContext=()=>scope
function render(el){
 if(Array.isArray(el))return el.map(render).join(' ')
 if(!el||typeof el!=='object')return el??''
 if(el.props?.title==='Ayrı pencerede aç')el.props.onClick()
 if(el.type===infoButton){
  const info=getInfo({...el.props,name:String(el.props.name)},scope)
  assert.ok(!info.text.startsWith('Seçili dönemdeki geçerli'),String(el.props.name))
  for(const field of ['text','unit','kind','origin','cadence','interval']){
   assert.ok(info[field],String(el.props.name)+' / '+field)
   assert.doesNotMatch(info[field],/undefined|NaN|Infinity/)
  }
 }
 if(typeof el.type==='function')return render(el.type(el.props))
 if(el.type===runProvider)scope=el.props.value
 if(el.props.className==='plot')plots++
 for(const key of ['d','points','cx','cy','x','y'])if(el.props[key]!=null)assert.doesNotMatch(String(el.props[key]),/NaN|Infinity|undefined/)
 return render(el.props.children)
}
const runProvider=run('Timeline.Provider')
const infoButton=run('InfoButton')
const getInfo=run('measurementInfo')
const tabs=run('tabs')
function toggleTheme(expected){
 const tree=run('App()')
 const type=run('ThemeButton')
 function findButton(el){
  if(Array.isArray(el))return el.map(findButton).find(Boolean)
  if(el?.type===type)return el
  if(el?.props?.children)return findButton(el.props.children)
 }
 const button=findButton(tree)
 assert.ok(button)
 const control=button.type(button.props)
 assert.equal(control.props.type,'button')
 assert.equal(control.props['aria-pressed'],expected==='light')
 control.props.onClick()
 assert.equal(ctx.document.documentElement.dataset.theme,expected)
 assert.equal(run('readTheme()'),expected)
}
toggleTheme('dark')
toggleTheme('light')
assert.equal(run('events.length'),32)
const end=Math.floor(Date.now()/300000)*300000
ctx.endTime=end
for(const [clock,count] of [['00:00',1],['14:55',180],['23:55',288]]){
 const [today,six]=run("fixedPeriods(Date.parse('2026-12-25T"+clock+":00+03:00'))")
 assert.equal(today.length,count)
 assert.equal(six.length,72)
}
const [today,six]=run('fixedPeriods(endTime)')
ctx.fixedEnd=Date.parse('2026-12-25T14:55:00+03:00')
ctx.cameraRows=[
 {site:'Marmaray I',_field:'walk',_value:4,_time:ctx.fixedEnd},
 {site:'Marmaray II',_field:'walk',_value:8,_time:ctx.fixedEnd},
 {_field:'car_cam1',_value:0,_time:ctx.fixedEnd},
 {_field:'car_cam2',_value:'',_time:ctx.fixedEnd}
]
const cameras=run('mapVisionRecords(cameraRows,[fixedEnd],300000)')
assert.equal(cameras.walk0[0],4)
assert.equal(cameras.walk1[0],8)
assert.equal(cameras.car0[0],0)
assert.ok(Number.isNaN(cameras.car1[0]))
assert.ok(Number.isNaN(run('completeCount([0,NaN])')))
assert.equal(run('completeCount([0,0])'),0)
ctx.fixed={records:Array.from({length:180},(_,i)=>({
 _time:ctx.fixedEnd-i*300000,site:run('sites[0]'),_field:'walk',_value:1
}))}
for(const [hours] of run('periods')){
 const [dayRows,sixRows]=run('buildLiveData('+hours+',fixedEnd,{fixed}).fixedCounts')
 assert.equal(dayRows.length,180)
 assert.equal(sixRows.length,72)
 assert.equal(dayRows.reduce((n,row)=>n+row.walk0,0),180)
 assert.equal(sixRows.reduce((n,row)=>n+row.walk0,0),72)
}
for(const [hours,,stride] of run('periods')){
 const data=run('simulation('+hours+',endTime)')
 assert.equal(data.times.length,12*hours/stride)
 assert.equal(data.times.at(-1),end)
 for(let i=0;i<4;i++){
  for(const key of ['walk'+i,'car'+i]){
   const total=data[key].reduce((a,v)=>a+v,0)
   assert.equal(total,data.rows.reduce((a,v)=>a+v[key],0))
   if(hours===6)assert.equal(total,six.reduce((a,v)=>a+v[key],0))
   if(hours===24)assert.equal(data.rows.slice(-today.length).reduce((a,v)=>a+v[key],0),today.reduce((a,v)=>a+v[key],0))
  }
 }
 for(const row of data.rows)assert.ok(row.pm1<=row.pm25&&row.pm25<=row.pm10&&row.pm10<=row.tsp)

 for(let i=0;i<tabs.length;i++){
  ctx.location.hash='#'+encodeURI(tabs[i]+'|'+hours)
  windows.length=0
  const app=run('App()')
  plots=0
  const text=render(app)
  if(i===run('MAP_PAGE')){
   assert.equal(scope.data.hours,6)
   assert.equal(scope.data.stride,1)
   assert.equal(scope.data.walk0.at(-1),scope.data.rows.at(-1).walk0)
   assert.match(text,/Son 6 saat/)
  }else assert.equal(scope.data.hours,hours)
  assert.ok(text.includes('Siyah tema'))
  assert.ok(text.includes('Simülasyon')&&text.includes(run('titles['+i+']'))&&(i===7?text.includes('Öz-eğitimli'):i===8?text.includes('Konumu girilmemiş')||text.includes('Sensörler'):plots>0),'Missing page '+i)
  assert.doesNotMatch(text,/NaN|Infinity|undefined/)
  if(i>=7)continue
  assert.equal(windows.length,plots)
  for(const url of hours===6?windows.slice():windows.slice(0,1)){
   ctx.location.hash=url
   const params=new URLSearchParams(url.split('?')[1])
   assert.equal(params.get('mode'),'sim')
   plots=0
   const single=render(run('App()'))
   assert.equal(plots,1,url)
   assert.ok(single.includes(params.get('chart')),url)
   assert.equal(scope.data.hours,hours)
  }
 }
 console.log(hours+' sa · '+tabs.length+' pano doğrulandı')
}
// Render the data-dependent chart as well as the initial offline view.
const liveScope={page:0,data:{live:true,hours:168,stride:12}}
const tempInfo=getInfo({name:'Sıcaklık',unit:'°C'},liveScope)
assert.equal(tempInfo.kind,'Canlı')
assert.equal(tempInfo.interval,'1 saat')
assert.match(tempInfo.origin,/sicaklik/)
assert.equal(getInfo({name:'Sis',event:true},{...liveScope,page:2}).kind,'Veri yok')
assert.match(getInfo({name:'İnce partikül payı',unit:'%'},{...liveScope,page:1}).kind,/Türetilmiş/)
const useState=R.useState
const forecast={ready:true,trainedAt:end,lastObserved:{temp:end},totalSamples:72,
 series:{temp:[1,2,3].map(i=>({timestamp:end+i*3600000,value:i,lower:i-1,upper:i+1}))}}
R.useState=initial=>initial?.syncMsg===''?[{...initial,loading:false,data:forecast},()=>{}]:useState(initial)
try{
 ctx.location.hash='#'+encodeURI(tabs[7]+'|24')
 render(run('App()'))
 const screen=render(run('Forecast()'))
 const forecastRoute=windows.at(-1)
 assert.equal(new URLSearchParams(forecastRoute.split('?')[1]).get('choice'),'temp:24')
 ctx.location.hash=forecastRoute
 const detachedForecast=render(run('App()'))
 assert.match(detachedForecast,/Sıcaklık tahmini/)
 assert.doesNotMatch(detachedForecast,/Öz-eğitimli/)
 assert.ok(screen.includes('Son ölçüm')&&screen.includes('Sıcaklık tahmini'))
 assert.doesNotMatch(screen,/NaN|Infinity|undefined/)
}finally{
 R.useState=useState
}
ctx.location.hash=''
assert.match(render(run('App()')),/Sensör haritası.*Sensörler/s,'Açılış sayfası harita olmalı')
for(const s of run('sensorLocations')){
 assert.ok(run('sensorKinds')[s.kind],s.name)
 for(const [,key] of s.values||[])assert.ok(scope.data[key],s.name+' / '+key)
 assert.ok(s.lat===null&&s.lon===null||s.lat>40.7&&s.lat<40.9&&s.lon>29.2&&s.lon<29.5,s.name+' konumu Gebze dışında')
}
assert.equal(new Set(run('sensorLocations').map(s=>s.name)).size,run('sensorLocations').length)
assert.deepEqual(Array.from(run("sensorLocations.filter(s=>s.kind==='camera').map(s=>s.name)")),Array.from(run('sites')))
fs.writeFileSync(__dirname+'/../Tansu.html',html)

