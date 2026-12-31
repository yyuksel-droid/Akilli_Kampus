const eventsByGroup={
 'Yağış ve hava değişimi':'Yağmur başladı|Yağmur yaklaşıyor|Yağmur durdu|Sağanak / gök gürültülü fırtına|Fırtına yaklaşıyor|Kar / karla karışık yağmur ihtimali|Dondurucu yağmur / buzlanma|Hava açıldı',
 'Görüş, nem ve sıcaklık':'Sis|Pus / duman (kuru)|Çiy|Kırağı / zirai don|Sıcak stresi|Soğuk stresi|Yangın riski',
 'Kirlilik ve atmosfer':'Durgun hava / inversiyon şüphesi|Toz taşınımı|Kömür / odun dumanı|Trafik piki|Fotokimyasal ozon|Sanayi / baca etkisi|Yakın yanma kaynağı|Yağmurla temizlenme|Rüzgarla temizlenme|Rüzgarla toz kalkması|Durgun havada HKİ kötüleşmesi',
 'Sensör tutarlılığı':'Yağış sensörü şüpheli|Nem kaynaklı PM sapması|Partikül sırası bozuk|Işık sensörü şüpheli|Veri kesildi|Donmuş değer'}
function matrix(title,columns,rows,metadata={}){
 return h('div',{className:'matrix',key:title},h('table',null,h('caption',null,title),
 h('thead',null,h('tr',null,columns.map(c=>h('th',{key:c},c)))),
 h('tbody',null,rows.map((row,index)=>h('tr',{key:row[0]+'-'+index},row.map((v,i)=>h('td',{key:i},typeof v==='number'?v.toLocaleString('tr-TR',{maximumFractionDigits:5}):v??'—',i===0&&h(InfoButton,{
   name:row[0],unit:columns[1]==='Birim'?row[1]:columns[3]==='Birim'?row[3]:'',columns,row,...metadata
  }))))))))
}

const h=React.createElement
const tabs=['Meteoroloji','Partikül Madde','Alarm Durumları / Hava Olayları','Gazlar','Ham Değerler ve Birim Dönüşümleri','Hava Kalitesi İndeksi (Ulusal HKİ)','Kameralar','Tahmin & AI','Sensör Haritası']
const titles=['Meteoroloji','Partikül madde','Hava olayları','Gazlar','Ham değerler ve birim dönüşümleri','Ulusal hava kalitesi indeksi','Kameralar','Tahmin ve yapay zeka','Sensör haritası']
const colors=Array.from({length:6},(_,i)=>'var(--series'+i+')')
const names=['M4 16a4 4 0 0 1 0-8 6 6 0 0 1 12 0 4 4 0 1 1 1 8H4M8 19l-1 2m6-2-1 2m6-2-1 2','M9 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 14a5 5 0 1 1-10 0 5 5 0 1 1 10 0M7 18a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0M16 4h.5','M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM10 20q2 3 4 0','M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h4a3 3 0 1 1-3 3','M9 3h6M10 3v7l-6 10h16l-6-10V3M8 14h8','M4 18a10 10 0 1 1 16 0ZM12 14l5-6M6 11h1M12 6v1','M3 6h12v12H3zM15 10l6-3v10l-6-3','M3 17l5-5 4 4 6-7 3 3M17 9h4v4','M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12ZM14.5 9a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0']
function icon(d,size=18){return h('svg',{width:size,height:size,viewBox:'0 0 24 24','aria-hidden':true,fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round'},h('path',{d}))}
const periods=[[1,'1 sa',1],[6,'6 sa',1],[24,'24 sa',1],[168,'7 gün',12],[720,'30 gün',48]]
const step=300000
const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('tr-TR',{maximumFractionDigits:d}):'—'
const stamp=(t,date=true)=>new Date(t).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',...(date?{day:'2-digit',month:'2-digit'}:{}),hour:'2-digit',minute:'2-digit'})
const sum=a=>a.reduce((n,v)=>n+(Number.isFinite(v)?v:0),0)
const avg=a=>{const v=a.filter(Number.isFinite);return v.length?sum(v)/v.length:NaN}
const last=a=>a.at(-1)
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const gases=[['O₃','Ozon',47.998],['NO₂','Azot dioksit',46.006],['SO₂','Kükürt dioksit',64.066],['CO','Karbonmonoksit',28.01],['CO₂','Karbondioksit',44.01]]
const sites=['Marmaray I','Marmaray II','Merkez Amfi','Harita Kamera']
const groups=Object.entries(eventsByGroup).map(([name,s])=>[name,s.split('|')])
const events=groups.flatMap(g=>g[1])
// All sample panels share an absolute five-minute clock. Values are illustrative.
function sample(t){
 const x=t/3600000, hour=(x+3)%24, day=Math.floor((x+3)/24)
 const wave=(p,shift=0)=>Math.sin((x+shift)*2*Math.PI/p)
 const pulse=(c,w)=>Math.exp(-(((hour-c)/w)**2))
 const sun=Math.max(0,wave(24,-4.5))
 const rain=Math.max(0,wave(18.5)+.3*wave(3)-.78)*8
 const wind=2.6+1.1*wave(9)+.72*wave(2.3)+.3*wave(.61)
 const dir=189+74*wave(11)+35*wave(4.3)+17*wave(.7)
 const temp=10+4.4*wave(24,-6)+1.3*wave(96)+.35*wave(2.4)-rain*.23
 const hum=clamp(76-3.1*(temp-10)+rain*4+3*wave(8),33,99)
 const pressure=1009+3*wave(52)+1.4*wave(15)+.17*wave(1.8)
 const sat=6.112*Math.exp(17.62*temp/(243.12+temp)), vapor=sat*hum/100
 const log=Math.log(vapor/6.112)
 const dew=243.12*log/(17.62-log)
 const light=sun*(48000+10000*wave(2)+3200*wave(.48))/(1+rain)
 const rush=pulse(8.5,1.4)+.75*pulse(12.5,1.3)+.95*pulse(17.5,1.65)
 const dust=16+12*rush+4*wave(11)+1.5*wave(.86)+3*wave(3.7)-rain*1.35
 const pm1=Math.max(2,dust*.6),pm25=pm1+5+1.8*wave(5),pm10=pm25+8+3*wave(2)
 const ppm=[.007+.013*sun+.002*wave(3.5),.005+.011*rush+.002*wave(4),.003+.0015*wave(13)+.0004*wave(1),.24+.25*rush+.046*wave(1.7),435+80*rush+14*wave(3.1)+5*wave(.62)]
 const volume=83.144626*(273.15+temp)/pressure
 const a={temp,hum,pressure,sea:pressure+8.2,wind,dir,rain,light,dew,vapor,sat,volume,
  gust:wind*1.35+.5+.45*wave(.8),low:wind*.56,minDir:dir-14-9*wave(.84),maxDir:dir+19+12*wave(.92),
  feel:temp+.33*vapor-.7*wind-4,ratio:622*vapor/(pressure-vapor),specific:622*vapor/(pressure-.378*vapor),
  density:(pressure-.378*vapor)*100/(287.05*(temp+273.15)),u:-wind*Math.sin(dir*Math.PI/180),v:-wind*Math.cos(dir*Math.PI/180),
  pm1,pm25,pm10,tsp:pm10*2.7+12+6*wave(4)}
 // Simulated index series and events are examples, not regulatory calculations or alert rules.
 const indices=[pm10*1.45,ppm[0]*2150,ppm[1]*2900,ppm[2]*4600,ppm[3]*46]
 a.hki=Math.round(Math.max(...indices))
 a.norm=Math.round(Math.max(indices[0],...indices.slice(1).map(v=>v*volume/22.414)))
 indices.forEach((v,i)=>a['idx'+i]=Math.round(v))
 gases.forEach((g,i)=>{
  a['ppm'+i]=ppm[i]
  a['pt'+i]=ppm[i]*g[2]*1000/volume
  a['std'+i]=ppm[i]*g[2]*1000/22.414
  a['line'+i]=a['pt'+i]*(1+.001*wave(3+i))
 })
 sites.forEach((_,i)=>{
  const activity=(.012+.35*sun+rush)*([0,6].includes((day+4)%7)?.54:1)
  a['walk'+i]=Math.round(activity*[35,24,31,20][i]*(1+.24*wave(.64+i*.13,i)))
  a['car'+i]=Math.round(activity*[5,4,16,12][i]*(1+.3*wave(.83+i*.13,i)))
  a['age'+i]=Math.round(570+65*i+210*wave(.73+i*.24))
 })
 const flags=[rain>.25,rain>.01&&rain<=.25,false,rain>3.4,false,false,false,sun>.85&&light>52000,
  hum>94,pm10>43,hum>90,false,false,false,false,wind<1,pm10>42&&wind>3,false,rush>.95,ppm[0]>.020,
  false,false,rain>1.5&&pm25<16,wind>4&&pm25<15,wind>4&&pm10>31,wind<1.5&&a.hki>50,
  false,hum>90&&pm25>19,false,false,false,wave(13)>.94]
 flags.forEach((v,i)=>a['event'+i]=+v)
 return a
}
function simulation(hours,end){
 const stride=periods.find(p=>p[0]===hours)[2]
 const rows=Array.from({length:12*hours},(_,i)=>sample(end-(hours*12-i-1)*step))
 const data={times:[],hours,stride,end,rows}
 const keys=Object.keys(rows[0])
 for(const key of keys)data[key]=[]
 for(let i=0;i<rows.length;i+=stride){
  const chunk=rows.slice(i,i+stride)
  data.times.push(end-(rows.length-i-stride)*step)
  for(const key of keys){
   const values=chunk.map(r=>r[key])
   data[key].push(/^(walk|car)/.test(key)?sum(values):key.startsWith('event')?Math.max(...values):last(values))
  }
 }
 return data
}

const Timeline=React.createContext(null)
const series=(label,values,color=0)=>({label,values,color:colors[color]||color})
function Box(title,...children){
 return h('section',{className:'panel',key:title},h('h2',null,title),...children)
}
function Split(...children){return h('div',{className:'split'},...children)}
function SelectBar({items,choice,change}){
 return h('div',{className:'switches'},items.map((item,i)=>h('button',{key:item,'aria-pressed':i===choice,onClick:()=>change(i)},item)))
}
function Bars({rows,max,metadata={}}){
 const vals=rows.map(r=>r[1]).filter(Number.isFinite)
 const top=max||Math.max(0,...vals)||1
 return h('div',{className:'bars'},rows.map(([label,value,color=0,detail])=>
  h('div',{key:label},h('span',null,label,h(InfoButton,{name:label,bar:true,...metadata})),h('div',{className:'rail'},h('i',{style:{background:colors[color],width:(Number.isFinite(value)?Math.max(0,100*value/top):0)+'%'}})),h('b',null,detail??fmt(value)))))
}
function spark(a,color){
 const valid=a.filter(Number.isFinite)
 if(!valid.length)return h('svg',{viewBox:'0 0 160 30',preserveAspectRatio:'none',className:'spark','aria-hidden':true})
 const lo=Math.min(...valid),hi=Math.max(...valid)
 const pts=valid.map((v,i)=>[i*160/(valid.length-1||1),hi===lo?14:26-23*(v-lo)/(hi-lo)].join(',')).join(' ')
 return h('svg',{viewBox:'0 0 160 30',preserveAspectRatio:'none',className:'spark','aria-hidden':true},
 h('polygon',{points:'0,30 '+pts+' 160,30',fill:color,opacity:.09}),
 h('polyline',{points:pts,fill:'none',stroke:color,strokeWidth:1.7,vectorEffect:'non-scaling-stroke',strokeLinejoin:'round'}))
}
function Metrics({rows,metadata={}}){
 return h('div',{className:'metrics',style:{'--count':rows.length}},rows.map(([name,a,unit,color=0,note,value,d=2])=>{
  const valid=a.filter(Number.isFinite)
  const latest=valid.length?valid.at(-1):NaN
  const diff=valid.length>1?latest-valid[0]:NaN
  const trend=!Number.isFinite(diff)?'Ölçüm bekleniyor':fmt(Math.abs(diff),d)==='0'?'Net değişim yok':(diff>0?'↑ +':'↓ −')+fmt(Math.abs(diff),d)+' '+unit
  return h('section',{key:name},h('div',{className:'metricLabel'},h('i',{style:{background:colors[color]}}),name,h(InfoButton,{name,unit,...metadata})),
   h('strong',null,value??fmt(latest,d),h('small',null,' '+unit)),spark(a,colors[color]),h('small',{title:note??'İlk değere göre net değişim'},note??trend))
 }))
}
function DetachButton({title,choice}){
 const {openChart}=React.useContext(Timeline)||{}
 if(!openChart)return null
 return h('button',{className:'enlarge',title:'Ayrı pencerede aç','aria-label':title+' grafiğini ayrı pencerede aç',
  onClick:()=>openChart(title,choice)},icon('M14 4h6v6M20 4L10 14M10 5H4v15h15v-6',16))
}
function ChartGroup({children}){
 const {detached}=React.useContext(Timeline)||{}
 function findChart(nodes){
  for(const node of React.Children.toArray(nodes)){
   if(!React.isValidElement(node))continue
   if(node.type===Chart&&node.props.title===detached.title)return node
   const match=findChart(node.props.children)
   if(match)return match
  }
 }
 if(detached)return findChart(children)||h('p',null,'Grafik bulunamadı.')
 return h(React.Fragment,null,children)
}
function WindowChart({children,onExit}){
 const modal=React.useRef(null)
 React.useLayoutEffect(()=>{modal.current.showModal()},[])
 return h('dialog',{className:'expanded',ref:modal,onClose:onExit,'aria-label':'Grafik görünümü'},children)
}
function Chart({choice,title,lines,unit='',bars=false,digits=2,zero=false,threshold,ceiling,caption,integer=false}){
 const {data,cursor,setCursor,detached}=React.useContext(Timeline)
 const {times,hours}=data
 const [hidden,hide]=React.useState([])
 const [expanded,expand]=React.useState(false)
 const [focus,setFocus]=React.useState(false)
 const [width,setWidth]=React.useState(480)
 const frame=React.useRef(null)
 const [plotHeight,setPlotHeight]=React.useState(300)
 const shown=lines.filter((l,i)=>!hidden.includes(i))
 const visible=shown.length?shown:lines
 const all=visible.flatMap(l=>l.values).filter(Number.isFinite)
 const hasData=all.length>0
 React.useLayoutEffect(()=>{
  if(!frame.current)return
  const obs=new ResizeObserver(([entry])=>{
   setWidth(Math.max(220,Math.round(entry.contentRect.width)))
   if(expanded||detached)setPlotHeight(Math.max(140,Math.floor(entry.contentRect.height)))
  })
  obs.observe(frame.current)
  return ()=>obs.disconnect()
 },[expanded,hasData])
 React.useLayoutEffect(()=>{if(!hasData&&expanded)expand(false)},[hasData,expanded])
 if(!hasData)return h('section',{className:'panel graph'},h('div',{className:'chartHeader'},h('h2',null,title,unit&&h('small',null,unit)),h(InfoButton,{name:title,unit,lines}),h(DetachButton,{title,choice})),h('p',null,'Bu aralıkta ölçüm bulunamadı.'))
 const low=Math.min(...all),high=Math.max(...all)
 const pad=high===low?Math.abs(low)*.08||1:(high-low)*.09
 const min=bars||zero?0:low>=0?Math.max(0,low-pad):low-pad
 const peak=Math.max(high+pad,threshold==null?-Infinity:threshold+pad)
 const magnitude=10**Math.floor(Math.log10(Math.max(1,peak/4)))
 const increment=Math.max(1,Math.ceil(magnitude*[1,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*magnitude>=peak/4)))
 const max=ceiling??(integer?4*increment:peak)
 const height=expanded||detached?plotHeight:width>770?222:184
 const axisDigits=Math.max(digits,Math.ceil(-Math.log10(Math.max(1e-9,(max-min)/4))))
 const label=v=>Math.abs(v)>=10000?fmt(v/1000,1)+' bin':fmt(v,axisDigits)
 const marks=Array.from({length:5},(_,i)=>min+(max-min)*i/4)
 const left=Math.max(...marks.map(v=>label(v).length))*7.4+14
 const right=width-10,bottom=height-28,top=11,inner=right-left
 const dx=inner/(bars?Math.max(1,times.length):Math.max(1,times.length-1))
 const x=i=>left+dx*(i+(bars ? .5 : 0)),y=v=>bottom-(v-min)*(bottom-top)/(max-min)
 const tickCount=Math.min(times.length,Math.max(2,Math.floor(inner/(hours>24?112:66))+1))
 const at=cursor??times.length-1
 function move(i){setFocus(true);setCursor(clamp(i,0,times.length-1))}
 function leave(){setFocus(false);setCursor(null)}
 function toggle(i){
  hide(hidden.includes(i)?hidden.filter(j=>j!==i):visible.length===1?[]:[...hidden,i])
 }
 const body=h(React.Fragment,null,
  h('div',{className:'chartHeader'},h('h2',null,title,unit&&h('small',null,unit)),h(InfoButton,{name:title,unit,lines}),expanded&&h('span',{className:data.live?'badge live':'badge'},data.live?'Canlı':'Simülasyon'),
   h(DetachButton,{title,choice}),
   h('button',{className:'enlarge',title:expanded?'Kapat':'Grafiği pencereye sığdır','aria-label':expanded?'Kapat':title+' grafiğini büyüt',onClick:()=>{leave();expand(!expanded)}},icon(expanded?'M6 6l12 12M6 18L18 6':'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',16))),
  h('div',{className:'legend'},lines.map(({label,values,color},i)=>h('button',{key:label,disabled:lines.length===1,'aria-pressed':!hidden.includes(i),onClick:()=>toggle(i)},
   h('i',{style:{background:color}}),label,h('b',null,fmt(values[at],digits)))),h('small',null,cursor==null?'Son değer':stamp(times[at]))),
  h('div',{ref:frame,className:'plot'},
   h('svg',{width:'100%',height,viewBox:'0 0 '+width+' '+height,tabIndex:0,role:'img','aria-label':title+' '+unit+' · Değerleri incelemek için sağ ve sol okları kullanın',
    onPointerMove:e=>move(Math.round(((e.clientX-e.currentTarget.getBoundingClientRect().left)-left)/dx-(bars ? .5 : 0))),
    onPointerLeave:leave,onBlur:leave,onKeyDown:e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(at+(e.key==='ArrowLeft'?-1:1))}if(e.key==='Escape')leave()}},
    marks.map((v,i)=>h('g',{key:i},h('path',{stroke:'var(--grid)',d:'M'+left+' '+y(v)+'H'+right}),h('text',{x:left-9,y:y(v)+4,textAnchor:'end'},label(v)))),
    Array.from({length:tickCount},(_,k)=>{
     const i=Math.round((times.length-1)*k/(tickCount-1))
     return h('text',{key:k,x:x(i),y:height-6,textAnchor:k===0?'start':k===tickCount-1?'end':'middle'},stamp(times[i],hours>24))
    }),
    threshold!=null&&h('path',{stroke:'#cc7923',strokeDasharray:'5 3',d:'M'+left+' '+y(threshold)+'H'+right}),
    visible.map(({values,color,label},j)=>{
     let open=false
     const path=values.map((v,i)=>{if(!Number.isFinite(v)){open=false;return''}const cmd=open?'L':'M';open=true;return cmd+x(i).toFixed(2)+' '+y(v).toFixed(2)}).join('')
     return h('g',{key:label},bars?h('path',{d:values.map((v,i)=>Number.isFinite(v)?'M'+(x(i)+dx*.82*((j+.5)/visible.length-.5))+' '+bottom+'V'+y(v):'').join(''),stroke:color,strokeWidth:Math.max(.55,dx*.76/visible.length)}):
      h(React.Fragment,null,visible.length===1&&path&&h('path',{d:path+'V'+bottom+'H'+left+'Z',fill:color,opacity:.08}),
       path&&h('path',{d:path,fill:'none',stroke:color,strokeLinejoin:'round',strokeLinecap:'round',strokeWidth:2.1})),
      !bars&&Number.isFinite(values[at])&&h('circle',{cx:x(at),cy:y(values[at]),r:4,fill:color,stroke:'var(--surface)',strokeWidth:1.5}))
    }),
    cursor!=null&&h('path',{stroke:'var(--dim)',strokeDasharray:'3 3',d:'M'+x(at)+' '+top+'V'+bottom})),
   focus&&cursor!=null&&h('div',{className:'tooltip',style:x(at)>width/2?{right:width-x(at)+8}:{left:x(at)+8}},h('b',null,stamp(times[at])),
    visible.map(l=>h('div',{key:l.label},h('i',{style:{background:l.color}}),l.label,h('b',null,fmt(l.values[at],digits)+' '+unit))))),
  caption&&h('small',{className:'caption'},caption))
 return h('section',{className:'panel graph'},expanded?h(WindowChart,{onExit:()=>{leave();expand(false)}},body):body)
}
function chart(title,unit,lines,options={}){return h(Chart,{key:title,title,unit,lines,...options})}
function stats(title,rows){
 return matrix(title,['Ölçüm','Birim','Minimum','Ortalama','Maksimum','Son','Zaman içindeki değişim'],rows.map(([name,a,unit,c=0])=>{
  const v=a.filter(Number.isFinite)
  return [name,unit,...[v.length?Math.min(...v):NaN,avg(a),v.length?Math.max(...v):NaN,last(v)].map(x=>fmt(x,unit==='ppm'?5:unit==='kg/m³'?3:2)),spark(a,colors[c])]
 }))
}


