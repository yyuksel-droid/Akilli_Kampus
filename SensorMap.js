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
function SensorMap({data,openPage}){
 const frame=React.useRef(null),map=React.useRef(null),markers=React.useRef(new Map()),current=React.useRef(null)
 const [offline,setOffline]=React.useState(false)
 current.current={data,openPage}
 const placed=sensorLocations.filter(hasLocation),missing=sensorLocations.filter(s=>!hasLocation(s))
 React.useEffect(()=>{
  const m=map.current=L.map(frame.current,{zoomControl:false,maxZoom:19})
  L.control.zoom({zoomInTitle:'Yakınlaştır',zoomOutTitle:'Uzaklaştır'}).addTo(m)
  m.attributionControl.setPrefix(false)
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,
   attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> katkıda bulunanlar'}).addTo(m)
  const stopWatching=watchMapTiles(m,tiles,setOffline)
  for(const s of placed){
   const kind=sensorKinds[s.kind]
   const pin=document.createElement('span')
   pin.style.background=kind.color
   pin.textContent=kind.mark
   const marker=L.marker([s.lat,s.lon],{title:s.name,alt:s.name,
    icon:L.divIcon({className:'sensorPin',html:pin,iconSize:[32,32]})}).addTo(m)
   marker.bindPopup(()=>sensorPopup(s,current.current.data,current.current.openPage))
   markers.current.set(s.name,marker)
  }
  if(placed.length)m.fitBounds(placed.map(s=>[s.lat,s.lon]),{padding:[40,40],maxZoom:18})
  else m.setView(mapCenter,16)
  m.on('contextmenu',e=>L.popup().setLatLng(e.latlng).setContent('Enlem, boylam: <b>'+e.latlng.lat.toFixed(6)+', '+e.latlng.lng.toFixed(6)+'</b>').openOn(m))
  const observer=new ResizeObserver(()=>m.invalidateSize())
  observer.observe(frame.current)
  return ()=>{observer.disconnect();stopWatching();m.remove();markers.current.clear()}
 },[])
 React.useEffect(()=>{markers.current.forEach(m=>{if(m.isPopupOpen())m.getPopup().update()})},[data])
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
   !placed.length&&h('p',null,'Henüz konumu girilmiş sensör yok.'),
   Object.entries(sensorKinds).map(([key,kind])=>{
    const members=placed.filter(s=>s.kind===key)
    return members.length>0&&h('div',{key},h('h3',null,h('i',{style:{background:kind.color}}),kind.label+' · '+members.length),
     h('div',{className:'sensorButtons'},members.map(s=>h('button',{key:s.name,type:'button',onClick:()=>show(s)},s.name))))
   }),
   missing.length>0&&h('div',null,h('h3',null,'Konumu girilmemiş · '+missing.length),
    h('ul',null,missing.map(s=>h('li',{key:s.name},s.name))))))
}
