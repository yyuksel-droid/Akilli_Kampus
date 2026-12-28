function Forecast({choice}={}){
 const {detached}=React.useContext(Timeline)||{}
 const [expanded,expand]=React.useState(false)
 const [initialMetric,initialHours]=(choice||'').split(':')
 const [hours,setHours]=React.useState([6,24,72,168].includes(+initialHours)?+initialHours:24)
 const [metric,setMetric]=React.useState(/^[a-z0-9]+$/.test(initialMetric)?initialMetric:'temp')
 const [state,setState]=React.useState({loading:true,error:'',data:null,busy:false,syncMsg:''})

 const activeHours=React.useRef(hours)
 activeHours.current=hours
 const activeRequest=React.useRef(null)
 const canApi=location.protocol==='http:'||location.protocol==='https:'

 const loadForecast=React.useCallback(async(hVal=hours)=>{
  if(!canApi){
   setState(prev=>({...prev,loading:false,error:'Tahmin servisi yalnızca uygulama sunucusu (HTTP) üzerinden çalışır.'}))
   return
  }
  activeRequest.current?.abort()
  const controller=new AbortController()
  activeRequest.current=controller
  setState(prev=>({...prev,loading:true,error:'',data:prev.data?.hours===hVal?prev.data:null}))
  try{
   const r=await fetch('/api/ml/forecast?hours='+hVal,{signal:controller.signal})
   const json=await r.json().catch(()=>({}))
   if(controller.signal.aborted)return
   if(!r.ok)throw Error(json.error||('HTTP '+r.status))
   setState(prev=>({...prev,loading:false,error:'',data:json}))
  }catch(err){
   if(controller.signal.aborted)return
   setState(prev=>({...prev,loading:false,data:null,error:err.message}))
  }
 },[hours,canApi])

 React.useEffect(()=>{
  loadForecast(hours)
  const timer=setInterval(()=>loadForecast(hours),60000)
  function stop(){clearInterval(timer);activeRequest.current?.abort()}
  window.addEventListener('pagehide',stop)
  return ()=>{window.removeEventListener('pagehide',stop);stop()}
 },[hours,loadForecast])

 async function triggerRetrain(){
  setState(prev=>({...prev,busy:true,syncMsg:'',error:''}))
  try{
   const r=await fetch('/api/ml/retrain',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({days:7})})
   const json=await r.json().catch(()=>({}))
   if(!r.ok)throw Error(json.error||('HTTP '+r.status))
   let msg
   if(!json.trained)msg='Yeterli ölçüm yok. Mevcut model korundu.'
   else if(json.trainSummary?.promoted===false)msg='Yeni model değerlendirmeyi geçemedi. Mevcut model korundu.'
   else msg=json.campusOnline
    ?'Kampüs ve ÇŞİDB verisi indirildi ('+(json.totalRecords||0)+' kayıt) ve model yeniden eğitildi.'
    :'ÇŞİDB verisiyle model eğitildi ('+(json.totalRecords||0)+' kayıt). Kampüs sunucusu çevrimdışı.'
   setState(prev=>({...prev,busy:false,syncMsg:msg}))
   if(activeRequest.current&&!activeRequest.current.signal.aborted)await loadForecast(activeHours.current)
  }catch(err){
   setState(prev=>({...prev,busy:false,error:'Güncelleme hatası: '+err.message}))
  }
 }

 const metricOptions=[
  ['temp','Sıcaklık','°C'],
  ['hum','Nem','%'],
  ['pressure','Basınç','hPa'],
  ['wind','Rüzgâr','m/s'],
  ['pm25','PM2.5','µg/m³'],
  ['pm10','PM10','µg/m³'],
  ['hki','Ulusal HKİ','puan'],
  ['no2','NO₂','µg/m³'],
  ['o3','O₃','µg/m³'],
  ['so2','SO₂','µg/m³'],
  ['co','CO','µg/m³'],
  ['co2','CO₂','ppm']
 ]

 const activeMeta=metricOptions.find(m=>m[0]===metric)||metricOptions[0]
 const fData=state.data
 const isReady=Boolean(fData&&fData.ready)
 const points=(isReady&&fData.series&&fData.series[metric])||[]
 const mStats=(isReady&&fData.modelMetrics&&fData.modelMetrics[metric])||{}

 const sourceBadge=!isReady
  ?{cls:'badge',text:'Eğitim bekleniyor'}
  :fData.source==='simulation'
   ?{cls:'badge',text:'Simülasyon önizleme'}
   :{cls:'badge live',text:'Canlı eğitildi'}

 const values=points.map(p=>p.value)
 const latestVal=values.length?values[0]:NaN
 const minVal=values.length?Math.min(...values):NaN
 const maxVal=values.length?Math.max(...values):NaN
 const anomalies=(isReady&&fData.anomalies)||[]
 const risks=(isReady&&fData.risks)||[]
 const history=(isReady&&fData.history)||[]

 const chartLines=[
  {label:'Beklenen',color:colors[0],values:points.map(p=>p.value)},
  {label:'Üst sınır',color:colors[2],values:points.map(p=>p.upper),dashed:true},
  {label:'Alt sınır',color:colors[1],values:points.map(p=>p.lower),dashed:true}
 ]
 const chartTimes=points.map(p=>new Date(p.timestamp).getTime())
 const horizonChoices=[[6,'6 sa'],[24,'24 sa'],[72,'72 sa'],[168,'7 gün']]

 const title=activeMeta[1]+' tahmini ('+hours+' saat)'
 const metadata={forecast:true,source:fData?.source}
 const plot=h(ForecastPlot,{times:chartTimes,lines:chartLines,unit:activeMeta[2],expanded})
 if(detached){
  const content=h(React.Fragment,null,
   h('div',{className:'chartHeader'},h('h2',null,title),h(InfoButton,{name:title,unit:activeMeta[2],...metadata}),h('span',{className:sourceBadge.cls},sourceBadge.text),
    points.length>0&&h('button',{className:'enlarge',onClick:()=>expand(!expanded)},expanded?'Kapat':'Pencereye sığdır')),
   points.length?plot:h('p',null,state.error||(state.loading?'Yükleniyor…':'Bu metrik için güncel tahmin yok.')))
  return h(React.Fragment,null,
   h(SelectBar,{items:horizonChoices.map(item=>item[1]),choice:horizonChoices.findIndex(item=>item[0]===hours),
    change:i=>{
     const next=horizonChoices[i][0]
     const params=new URLSearchParams(location.hash.split('?')[1])
     params.set('choice',metric+':'+next)
     params.set('chart',activeMeta[1]+' tahmini ('+next+' saat)')
     history.replaceState(null,'',location.hash.split('?')[0]+'?'+params)
     document.title=params.get('chart')
     setHours(next)
    }}),
   h('section',{className:'panel graph'},expanded?h(WindowChart,{onExit:()=>expand(false)},content):content))
 }
 return h('div',{className:'stack'},
  h('div',{className:'notice'},
   h('div',{className:'row',style:{justifyContent:'space-between',alignItems:'center',gap:'12px',flexWrap:'wrap'}},
    h('div',null,
     h('span',{className:sourceBadge.cls,style:{marginRight:'8px'}},sourceBadge.text),
     h('b',null,'Öz-eğitimli AI tahmin ve anomali motoru'),
     h('span',{style:{marginLeft:'8px'}},
      isReady
       ?'Son eğitim: '+stamp(new Date(fData.trainedAt).getTime())+' · '+fData.totalSamples+' örnek · ÇŞİDB eşleşme: '+(fData.csbMatchedSamples||0)
       :fData?.trainedAt?'Güncel tahmin yok. Son bir saatte ölçüm alınan metrik gerekiyor.':'Model henüz eğitilmemiş. Haftalık veriyi indir & eğit butonuyla başlatabilirsiniz.')),
    h('button',{onClick:triggerRetrain,disabled:state.busy,className:'primary'},
     state.busy?'İndiriliyor & eğitiliyor…':'Haftalık veriyi indir & eğit'))),
  state.syncMsg&&h('div',{className:'notice'},h('b',null,'Senkronizasyon: '),state.syncMsg),
  state.error&&h('div',{className:'notice',style:{borderColor:'#dc2626',color:'var(--error)'}},h('b',null,'Uyarı: '),state.error),

  h('div',{className:'row',style:{justifyContent:'space-between',alignItems:'center',gap:'12px',flexWrap:'wrap'}},
   h(SelectBar,{
    items:horizonChoices.map(x=>x[1]),
    choice:Math.max(0,horizonChoices.findIndex(x=>x[0]===hours)),
    change:i=>setHours(horizonChoices[i][0])
   }),
   h(SelectBar,{
    items:metricOptions.slice(0,7).map(m=>m[1]),
    choice:metricOptions.slice(0,7).findIndex(m=>m[0]===metric),
    change:i=>setMetric(metricOptions[i][0])
   })),

  h('div',{className:'row',style:{gap:'8px',flexWrap:'wrap'}},
   metricOptions.slice(7).map(m=>
    h('button',{
     key:m[0],
     'aria-pressed':metric===m[0],
     className:metric===m[0]?'primary':'',
     onClick:()=>setMetric(m[0])
    },m[1]))),

  isReady&&h('p',null,points.length
   ?'Son ölçüm: '+stamp(Date.parse(fData.lastObserved[metric]))
   :'Bu metrik için güncel tahmin yok.'),
  points.length>0&&h(Metrics,{metadata,rows:[
   [activeMeta[1]+' (ilk adım)',values,activeMeta[2],0,'Tahmin başlangıcı',fmt(latestVal,1),1],
   ['Beklenen en düşük',values,activeMeta[2],1,hours+' saatlik alt uç',fmt(minVal,1),1],
   ['Beklenen en yüksek',values,activeMeta[2],2,hours+' saatlik üst uç',fmt(maxVal,1),1],
   ['Model MAE',[],activeMeta[2],5,'Ortalama mutlak hata',mStats.mae!=null?fmt(mStats.mae,2):'—',2],
   ['Model R²',[],'',3,'Açıklanan varyans',mStats.r2!=null?fmt(mStats.r2,3):'—',3],
   ['Anomali uyarısı',[],'olay',4,'Ani düşüş / yükseliş',String(anomalies.length),0]
  ]}),

  isReady&&points.length>0&&Box(title,h(InfoButton,{name:title,unit:activeMeta[2],...metadata}),h(DetachButton,{title,choice:metric+':'+hours}),plot),

  isReady&&Split(
   Box('Beklenen hava / hava kalitesi riskleri',
    risks.length
     ?h(Bars,{metadata,max:100,rows:risks.map((r,i)=>[r.label,r.value,r.value>=70?4:r.value>=45?2:0,'%'+r.value])})
     :h('p',null,'Risk hesaplanacak yeterli tahmin verisi yok.')),
   Box('Düşüş & yükseliş anomalileri',
    anomalies.length
     ?matrix('Anomali uyarıları',['Zaman','Parametre','Yön','Değişim','Şiddet'],
       anomalies.map(a=>[
        stamp(new Date(a.timestamp).getTime()),
        a.label,
        a.direction,
        (a.delta>0?'+':'')+a.delta+' '+a.unit,
        a.severity
       ]),metadata)
     :h('p',null,'Seçili tahmin ufkunda ani düşüş veya yükseliş anomalisi beklenmiyor.'))),

  isReady&&matrix('Model doğruluğu & eğitim geçmişi',
   ['Sürüm','Eğitim zamanı','Kaynak','Örnek','ÇŞİDB eşleşme','Ort. RMSE','Durum'],
   history.map(item=>[
    item.version,
    stamp(new Date(item.trainedAt).getTime()),
    item.source==='simulation'?'Simülasyon':(item.source==='live'?'Canlı':'ÇŞİDB'),
    item.totalSamples,
    item.csbMatchedSamples||0,
    item.avgRmse!=null?item.avgRmse:'—',
    item.promoted?'Aktif (Şampiyon)':'Arşiv'
   ]),metadata),

  !isReady&&!state.loading&&Box('Kurulum notu',
   h('p',null,'Haftalık veri otomasyonunu sunucuda etkinleştirmek için terminalde bash ml/setup_automation.sh komutunu çalıştırın. T.C. Çevre, Şehircilik ve İklim Değişikliği Bakanlığı CSV/JSON dosyalarını ml/data/csb/ klasörüne ekleyerek eğitimi referans verilerle zenginleştirebilirsiniz.'))
 )
}

function ForecastPlot({times,lines,unit,expanded}){
 const frame=React.useRef(null)
 const [size,resize]=React.useState({w:860,ht:240})
 React.useLayoutEffect(()=>{
  if(!expanded||!frame.current)return
  const observer=new ResizeObserver(([entry])=>{
   resize({w:Math.max(260,Math.floor(entry.contentRect.width)),ht:Math.max(160,Math.floor(entry.contentRect.height))})
  })
  observer.observe(frame.current)
  return ()=>observer.disconnect()
 },[expanded,times.length])
 const {w,ht}=size
 const pad={l:56,r:18,t:18,b:34}
 const all=lines.flatMap(l=>l.values).filter(v=>typeof v==='number'&&Number.isFinite(v))
 if(!all.length)return h('p',null,'Tahmin verisi yok.')
 let min=Math.min(...all),max=Math.max(...all)
 if(max-min<1){min-=0.5;max+=0.5}
 const x=i=>pad.l+(i/Math.max(1,times.length-1))*(w-pad.l-pad.r)
 const y=v=>pad.t+(1-(v-min)/(max-min))*(ht-pad.t-pad.b)
 const ticks=4
 return h('div',{className:'chartWrap',ref:frame},
  h('svg',{viewBox:`0 0 ${w} ${ht}`,style:{width:'100%',height:'auto',display:'block'}},
   Array.from({length:ticks+1},(_,i)=>{
    const tv=min+(i/ticks)*(max-min)
    const ty=y(tv)
    return h('g',{key:i},
     h('line',{x1:pad.l,x2:w-pad.r,y1:ty,y2:ty,stroke:'var(--grid)',strokeWidth:1}),
     h('text',{x:pad.l-8,y:ty+4,textAnchor:'end',fontSize:11,fill:'var(--dim)'},tv.toFixed(1)))
   }),
   lines.map(line=>h('polyline',{
    key:line.label,
    fill:'none',
    stroke:line.color,
    strokeWidth:line.dashed?1.4:2.4,
    strokeDasharray:line.dashed?'5,4':undefined,
    points:line.values.map((v,i)=>x(i).toFixed(1)+','+y(v).toFixed(1)).join(' ')
   })),
   [0,Math.floor((times.length-1)/2),times.length-1].filter((v,i,a)=>a.indexOf(v)===i).map(i=>
    h('text',{key:i,x:x(i),y:ht-10,textAnchor:i===0?'start':i===times.length-1?'end':'middle',fontSize:11,fill:'var(--dim)'},stamp(times[i])))),
  h('div',{className:'row',style:{gap:'16px',marginTop:'6px',fontSize:'12px',color:'var(--ink)'}},
   lines.map(l=>h('span',{key:l.label,style:{display:'inline-flex',alignItems:'center',gap:'6px'}},
    h('span',{style:{display:'inline-block',width:'14px',height:'3px',background:l.color}}),
    l.label+(unit?' ('+unit+')':'')))))
}
