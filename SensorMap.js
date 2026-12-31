// Sensör haritası: konumlar SensorLocations.js dosyasından, son değerler ortak veri akışından gelir.
const MAP_PAGE=8
const MAP_HOURS=6
const mapCenter=[40.8073,29.3625]
const hasLocation=s=>Number.isFinite(s.lat)&&Number.isFinite(s.lon)
function latestMapReading(data,key,now){
 const start=now-MAP_HOURS*3600000
 const i=data[key]?.findLastIndex((v,i)=>Number.isFinite(v)&&data.times[i]>=start&&data.times[i]<=now)
 if(i>=0)return {value:data[key][i],time:data.times[i]}
}
function sensorPopup(sensor,data,openPage){
 const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;parent?.append(n);return n}
 const box=el('div');box.className='sensorPopup'
 el('b',sensor.name,box)
 el('small',sensorKinds[sensor.kind].label,box)
 if(sensor.values?.length){
  const list=el('dl',null,box),now=Date.now()
  for(const [name,key,unit,digits] of sensor.values){
   const reading=latestMapReading(data,key,now)
   el('dt',name,list)
   const cell=el('dd',reading?(fmt(reading.value,digits)+' '+unit).trim():'Veri yok',list)
   if(reading)el('time',stamp(reading.time),cell).dateTime=new Date(reading.time).toISOString()
  }
  el('small','Son '+MAP_HOURS+' saat · 5 dk · İstanbul',box)
  if(!data.live)el('small','Simülasyon değerleri',box)
 }
 if(sensor.kind==='light'){
  el('small','GPS · '+stamp(sensor.latTime)+' · İstanbul',box)
  el('div',sensor.lat.toFixed(6)+', '+sensor.lon.toFixed(6),box)
 }
 const page=sensorKinds[sensor.kind].page
 if(page!=null){const b=el('button',titles[page]+' ekranını aç',box);b.type='button';b.onclick=()=>openPage(page)}
 return box
}
function watchMapTiles(map,tiles,setOffline){
 // Leaflet, ekran dışındaki kareleri de önbellekte tutar.
 const failed=new Map()
 function check(){
  const view=map.getPixelBounds(),size=tiles.getTileSize()
  for(const coords of failed.values()){
   if(coords.z!==map.getZoom())continue
   const corner=coords.scaleBy(size)
   if(view.overlaps([corner,corner.add(size)]))return setOffline(true)
  }
  if(!tiles.isLoading())setOffline(false)
 }
 function error({tile,coords}){failed.set(tile,coords);check()}
 function forget({tile}){failed.delete(tile)}
 function retry(){tiles.redraw()}
 tiles.on('tileerror',error).on('tileunload tileabort tileload',forget).on('load',check)
 map.on('moveend',check)
 window.addEventListener('online',retry)
 return ()=>{
  window.removeEventListener('online',retry)
  map.off('moveend',check)
  tiles.off('tileerror',error).off('tileunload tileabort tileload',forget).off('load',check)
 }
}
function lightingLocations(records){
 const samples=new Map()
 const normalize=key=>key.toLowerCase().replace(/[_ -]/g,'')
 const axes={lat:'lat',latitude:'lat',enlem:'lat',gpslat:'lat',gpslatitude:'lat',
  lon:'lon',lng:'lon',longitude:'lon',boylam:'lon',gpslon:'lon',gpslng:'lon',gpslongitude:'lon'}
 for(const row of records){
  if(!row||typeof row!=='object')continue
  const fields=Object.fromEntries(Object.entries(row).map(([k,v])=>[normalize(k),v]))
  const id=fields.nodeid??fields.deveui??fields.deviceid??fields.mac??fields.node??fields.serialnumber??fields.id
  if(!['number','string'].includes(typeof id)||!String(id).trim())continue
  const raw=fields.time??fields.timestamp
  const epoch=typeof raw==='number'||/^\d{10,13}$/.test(raw)?Number(raw):Date.parse(raw)
  const time=epoch<1e11?epoch*1000:epoch
  if(!Number.isFinite(new Date(time).getTime()))continue
  const name='Node '+String(id).trim()
  // Flux enlem ve boylamı ayrı satırlarda, farklı sırada döndürebilir.
  if(!samples.has(name))samples.set(name,new Map())
  const readings=samples.get(name)
  const point=readings.get(time)??{name,kind:'light',latTime:time}
  function add(key,value){
   const axis=axes[normalize(key)]
   if(!['lat','lon'].includes(axis)||!['number','string'].includes(typeof value)||!String(value).trim())return
   const n=Number(String(value).replace(',','.'))
   if(!Number.isFinite(n)||Math.abs(n)>(axis==='lat'?90:180))return
   point[axis]=n
   readings.set(time,point)
  }
  if(fields.field!=null)add(String(fields.field),fields.value)
  else for(const [key,value] of Object.entries(fields))add(key,value)
 }
 const locations=[]
 for(const readings of samples.values()){
  let latest
  for(const point of readings.values()){
   if(!hasLocation(point)||(point.lat===0&&point.lon===0))continue
   if(!latest||point.latTime>latest.latTime)latest=point
  }
  if(latest)locations.push(latest)
 }
 return locations
}
function SensorMap({data,openPage}){
 const [lighting,setLighting]=React.useState(null)
 const [lightingError,setLightingError]=React.useState(false)
 React.useEffect(()=>{
  if(!data.live){setLighting(null);setLightingError(false);return}
  const controller=new AbortController()
  let timer
  async function refresh(){
   try{
    const response=await fetch('/api/lighting/info?hours=24',{signal:controller.signal})
    if(!response.ok)throw Error(response.status)
    const {records}=await response.json()
    if(!Array.isArray(records))throw Error('Aydınlatma kayıtları okunamadı')
    if(controller.signal.aborted)return
    setLighting(lightingLocations(records))
    setLightingError(false)
   }catch{
    if(!controller.signal.aborted)setLightingError(true)
   }
   if(!controller.signal.aborted)timer=setTimeout(refresh,60000)
  }
  refresh()
  return ()=>{controller.abort();clearTimeout(timer)}
 },[data.live])
 const frame=React.useRef(null),map=React.useRef(null),markers=React.useRef(new Map()),current=React.useRef(null)
 const [offline,setOffline]=React.useState(false)
 current.current={data,openPage}
 const placed=React.useMemo(()=>sensorLocations.filter(hasLocation).concat(data.live&&lighting?lighting:[]),[data.live,lighting])
 const missing=sensorLocations.filter(s=>!hasLocation(s))
 React.useEffect(()=>{
  const m=map.current=L.map(frame.current,{zoomControl:false,maxZoom:19})
  L.control.zoom({zoomInTitle:'Yakınlaştır',zoomOutTitle:'Uzaklaştır'}).addTo(m)
  m.attributionControl.setPrefix(false)
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,
   attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> katkıda bulunanlar'}).addTo(m)
  const stopWatching=watchMapTiles(m,tiles,setOffline)
  m.on('contextmenu',e=>L.popup().setLatLng(e.latlng).setContent('Enlem, boylam: <b>'+e.latlng.lat.toFixed(6)+', '+e.latlng.lng.toFixed(6)+'</b>').openOn(m))
  const observer=new ResizeObserver(()=>m.invalidateSize())
  observer.observe(frame.current)
  return ()=>{observer.disconnect();stopWatching();m.remove();markers.current.clear()}
 },[])
 const fitLighting=React.useRef(true)
 React.useEffect(()=>{
  const m=map.current
  const active=markers.current
  const groups=Map.groupBy(placed,s=>s.lat+','+s.lon)
  const names=new Set(placed.map(s=>s.name))
  for(const [name,marker] of active){
   if(!names.has(name)){marker.remove();active.delete(name)}
  }
  for(const group of groups.values()){
   group.forEach((s,i)=>{
    // İşaretçileri piksel cinsinden ayır, GPS noktasını değiştirme.
    const offset=(i-(group.length-1)/2)*56
    const kind=sensorKinds[s.kind]
    const pin=document.createElement('span')
    pin.style.background=kind.color
    pin.textContent=s.kind==='camera'?String(sensorLocations.filter(v=>v.kind==='camera').indexOf(s)+1):kind.mark
    const icon=L.divIcon({className:'sensorPin',html:pin,iconSize:[32,32],iconAnchor:[16-offset,16],popupAnchor:[offset,-16]})
    let marker=active.get(s.name)
    if(!marker){
     marker=L.marker([s.lat,s.lon],{title:s.name,alt:s.name,icon}).addTo(m)
     active.set(s.name,marker)
    }else{
     if(!marker.getLatLng().equals([s.lat,s.lon]))marker.setLatLng([s.lat,s.lon])
     if(marker.options.icon.options.iconAnchor[0]!==16-offset)marker.setIcon(icon)
    }
    marker.bindPopup(()=>sensorPopup(s,current.current.data,current.current.openPage))
   })
  }
  if(m.getZoom()==null||(fitLighting.current&&data.live&&lighting?.length)){
   if(placed.length)m.fitBounds(placed.map(s=>[s.lat,s.lon]),{padding:[64,40],maxZoom:18})
   else m.setView(mapCenter,16)
   if(data.live&&lighting?.length)fitLighting.current=false
  }
  function rememberView(){fitLighting.current=false}
  m.on('movestart',rememberView)
  return ()=>m.off('movestart',rememberView)
 },[placed,data.live,lighting])
 React.useEffect(()=>{markers.current.forEach(m=>{if(m.isPopupOpen())m.getPopup().update()})},[data,placed])
 function show(s){
  const marker=markers.current.get(s.name)
  map.current.setView(marker.getLatLng(),Math.max(map.current.getZoom(),18))
  marker.openPopup()
 }
 return h('div',{className:'sensorMap'},
  h('section',{className:'panel mapPanel'},
   offline&&h('div',{className:'notice',role:'status'},'Harita zemini yüklenemedi. İnternet bağlantısını kontrol edin.'),
   h('div',{className:'mapFrame',ref:frame,role:'region','aria-label':'Sensör haritası'})),
  h('section',{className:'panel sensorList'},h('h2',null,'Sensörler'),
   data.live&&lightingError&&h('p',{role:'status'},lighting?.length?'Aydınlatma GPS verisi güncellenemedi. Son bilinen konumlar gösteriliyor.':'Aydınlatma GPS verisi alınamadı.'),
   data.live&&!lightingError&&lighting?.length===0&&h('p',null,'Son 24 saatte geçerli aydınlatma konumu bulunamadı.'),
   !placed.length&&h('p',null,'Henüz konumu girilmiş sensör yok.'),
   Object.entries(sensorKinds).map(([key,kind])=>{
    const members=placed.filter(s=>s.kind===key)
    return members.length>0&&h('div',{key},h('h3',null,h('i',{style:{background:kind.color}}),kind.label+' · '+members.length),
     h('div',{className:'sensorButtons'},members.map(s=>h('button',{key:s.name,type:'button',onClick:()=>show(s)},s.name))))
   }),
   missing.length>0&&h('div',null,h('h3',null,'Konumu girilmemiş · '+missing.length),
    h('ul',null,missing.map(s=>h('li',{key:s.name},s.name))))))
}
