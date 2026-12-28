const weatherFields=[
 ['Sıcaklık','temp','°C','sicaklik'],['Bağıl nem','hum','%','nem'],['İstasyon basıncı','pressure','hPa','basinc'],
 ['Rüzgar hızı','wind','m/s','ruzgar_hizi'],['Yağış şiddeti','rain','mm/sa','yagis_siddeti'],['Aydınlık','light','lx','isik'],
 ['Yön','dir','°','ruzgar_yonu'],['Hamle','gust','m/s','maks_ruzgar_hizi'],['En düşük hız','low','m/s','min_ruzgar_hizi'],
 ['En düşük yön','minDir','°','min_ruzgar_yonu'],['En yüksek yön','maxDir','°','maks_ruzgar_yonu'],
 ['Deniz seviyesi basıncı','sea','hPa','slp_qnh'],['Çiy noktası','dew','°C','ciy_noktasi_td'],['Hissedilen','feel','°C','hissedilen_sicaklik'],
 ['Buhar basıncı','vapor','hPa','gercek_buhar_ea'],['Doygun buhar basıncı','sat','hPa','doygun_buhar_es'],['Karışım oranı','ratio','g/kg','karisim_orani_w'],
 ['Özgül nem','specific','g/kg','ozgul_nem_q'],['Hava yoğunluğu','density','kg/m³','hava_yogunlugu_rho'],['Rüzgar u','u','m/s','ruzgar_u'],['Rüzgar v','v','m/s','ruzgar_v']]
function Weather({data:d}){
 const fields=weatherFields.map(([name,k,unit],i)=>[name,d[k],unit,[0,1,2,3,4,5,0,2,1,1,2,1,1,2,0,1,0,1,0,0,1][i]])
 const dir=last(d.dir.filter(Number.isFinite)),bearing=Number.isFinite(dir)?['K','KD','D','GD','G','GB','B','KB'][Math.round(dir/45)%8]:'—'
 const field=k=>{const [n,a,,c]=fields[weatherFields.findIndex(f=>f[1]===k)];return series(n,a,c)}
 const graph=(title,unit,keys,opt)=>chart(title,unit,keys.map(field),opt)
 return h(ChartGroup,null,h(Metrics,{rows:fields.slice(0,6)}),
 h('div',{className:'feature'},graph('Sıcaklık ve çiy noktası','°C',['temp','dew','feel']),
 Box('Rüzgar yönü',h('div',{className:'wind'},h('div',{className:'compass'},
 ['K','D','G','B'].map(n=>h('b',{key:n},n)),h('div',{style:{transform:'rotate('+dir+'deg)'}},h('i'),h('i'))),
 h('div',null,h('strong',null,bearing+' · '+fmt(dir,0)+'°',h(InfoButton,{name:'Yön',unit:'°'})),h('p',null,'Hız '+fmt(last(d.wind))+' m/s'),h('p',null,'Hamle '+fmt(last(d.gust))+' m/s'))))),
 Split(graph('Bağıl nem','%',['hum'],{ceiling:100}),graph('Basınç','hPa',['pressure','sea'])),
 Split(graph('Rüzgar hızı','m/s',['wind','gust','low'],{zero:true}),graph('Rüzgar yönü','°',['dir','minDir','maxDir'],{zero:true,ceiling:360})),
 Split(graph('Yağış şiddeti','mm/sa',['rain'],{bars:true}),graph('Aydınlık','lx',['light'],{zero:true})),
 h('details',null,h('summary',null,'Türetilmiş ölçümler ve rüzgar bileşenleri'),
 Split(graph('Buhar basıncı','hPa',['vapor','sat']),graph('Nem oranları','g/kg',['ratio','specific'])),
 Split(graph('Hava yoğunluğu','kg/m³',['density'],{digits:3}),graph('Rüzgar bileşenleri','m/s',['u','v']))),
 stats('Meteoroloji özeti · Grafiklerdeki örnekler',fields),
 location.protocol==='http:'&&h('details',null,h('summary',null,'Yerel API bağlantısını kontrol et'),h(ApiReadings,{hours:d.hours})))
}
// Keep the existing local API available separately. Never mix measured values into demo plots.
function ApiReadings({hours}){
 const [result,set]=React.useState(null)
 const [open,toggle]=React.useState(false)
 React.useEffect(()=>{
  if(!open)return
  let timer
  const controller=new AbortController()
  async function load(){
   try{
    const r=await fetch('/api/weather?hours='+hours,{signal:controller.signal})
    const data=await r.json()
    if(!r.ok)throw Error(data.error)
    if(!controller.signal.aborted)set({data})
   }catch(err){if(!controller.signal.aborted)set({error:err.message})}
   if(!controller.signal.aborted)timer=setTimeout(load,60000)
  }
  load()
  return ()=>{clearTimeout(timer);controller.abort()}
 },[hours,open])
 return h(React.Fragment,null,h('button',{onClick:()=>{set(null);toggle(!open)}},open?'Bağlantıyı durdur':'Yerel ölçümleri getir'),
 open&&h('p',null,result?.error||(!result?'Bağlanılıyor…':'Yerel API · Ölçümler simülasyondan bağımsızdır.')),
 result?.data&&matrix('İstasyon verileri',['Ölçüm','Son zaman','Son değer','Birim','Geçmiş'],weatherFields.filter(f=>f[3]).map(([name,,unit,k])=>{
  const scale=(k==='karisim_orani_w'||k==='ozgul_nem_q')?1000:1
  const values=(result.data[k]||[]).map(([t,v])=>[t,v*scale]),point=last(values)
  return [name,point?stamp(point[0]):'—',point?.[1],unit,point?spark(values.map(v=>v[1]),colors[0]):'—']
 }),{station:true}))
}


