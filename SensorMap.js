// Sensör haritası: konumlar SensorLocations.js dosyasından, son değerler ortak veri akışından gelir.
const MAP_PAGE=8
const mapCenter=[40.8073,29.3625]
const hasLocation=s=>Number.isFinite(s.lat)&&Number.isFinite(s.lon)
const lastValid=a=>a?.findLast(Number.isFinite)
function sensorPopup(sensor,data,openPage){
 const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;parent?.append(n);return n}
 const box=el('div');box.className='sensorPopup'
 el('b',sensor.name,box)
 el('small',sensorKinds[sensor.kind].label,box)
 if(sensor.values?.length){
  const list=el('dl',null,box)
  for(const [name,key,unit,digits] of sensor.values){const value=lastValid(data[key]);el('dt',name,list);el('dd',Number.isFinite(value)?(fmt(value,digits)+' '+unit).trim():'Veri yok',list)}
  if(!data.live)el('small','Simülasyon değerleri',box)
 }
 const page=sensorKinds[sensor.kind].page
 if(page!=null){const b=el('button',titles[page]+' ekranını aç',box);b.type='button';b.onclick=()=>openPage(page)}
 return box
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
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,
   attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> katkıda bulunanlar'})
   .on('tileerror',()=>setOffline(true)).on('tileload',()=>setOffline(false)).addTo(m)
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
  return ()=>{observer.disconnect();m.remove();markers.current.clear()}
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
