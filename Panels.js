const mass='µg/m³'
function Dust({data:d}){
 const [mode,set]=React.useState(3)
 const rows=[['PM1.0',d.pm1,mass,0],['PM2.5',d.pm25,mass,1],['PM10',d.pm10,mass,2],['TSP',d.tsp,mass,3]]
 const lines=rows.map(([n,a,,c])=>series(n,a,c))
 return h(ChartGroup,null,h(Metrics,{rows}),
 h('div',{className:'feature'},chart('Partikül konsantrasyonları',mass,lines.slice(0,3)),
 Box('Boyutlara göre karşılaştırma',h(SelectBar,{items:['Min.','Ort.','Maks.','Son'],choice:mode,change:set}),
 h(Bars,{rows:rows.map(([n,a,,c])=>[n,[Math.min(...a),avg(a),Math.max(...a),last(a)][mode],c])}),h('small',null,mass+' · TSP, toplam askıda partikül maddedir.'))),
 Split(chart('Toplam askıda partikül madde',mass,[lines[3]]),
 chart('İnce partikül payı','%',[series('PM2.5 / PM10',d.pm25.map((v,i)=>d.pm10[i]>0?100*v/d.pm10[i]:NaN),1)],{digits:1})),
 stats('Partikül özeti',rows))
}
function Gases({data:d,choice}){
 const [mode,set]=React.useState([0,1,2].includes(+choice)?+choice:0)
 const unit=mode===2?'ppm':mass,key=['pt','std','ppm'][mode]
 const rows=gases.map(([n,label],i)=>[n+' · '+label,d[key+i],unit,i,null,null,mode===2?5:2])
 const lines=rows.map(([name,a],i)=>series(gases[i][0],a,i))
 const precision={choice:mode,digits:mode===2?5:2}
 const change=a=>Number.isFinite(a[0])&&a[0]!==0&&Number.isFinite(last(a))?fmt((last(a)/a[0]-1)*100)+' %':'—'
 return h(ChartGroup,null,h(SelectBar,{items:['Anlık sıcaklık ve basınç','Normal şartlar (NŞA)','Ham ppm'],choice:mode,change:set}),h(Metrics,{rows}),
 chart('Ozon, azot dioksit ve kükürt dioksit',unit,lines.slice(0,3),precision),
 Split(chart('Karbonmonoksit',unit,[lines[3]],precision),chart('Karbondioksit',unit,[lines[4]],precision)),
 stats('Seçili birimde gaz özeti',rows),
 matrix('Birimler ve ilk değere göre değişim',['Gaz','Anlık '+mass,'NŞA '+mass,'Ham ppm','Δ anlık','Δ NŞA','Δ ham'],
 gases.map(([name],i)=>{const a=[d['pt'+i],d['std'+i],d['ppm'+i]];return [name,...a.map(last),...a.map(change)]})))
}
function Conversion({data:d,choice}){
 const [i,set]=React.useState(gases[choice]?+choice:0)
 const ppm=d['ppm'+i],pt=d['pt'+i],std=d['std'+i],line=d['line'+i]
 const delta=(a,b)=>a.map((n,j)=>Number.isFinite(n)&&Number.isFinite(b[j])&&b[j]!==0?100*(n/b[j]-1):NaN)
 const rows=[['Ham sensör',ppm,'ppm',0,gases[i][1],null,5],['Anlık P-T',pt,mass,1,fmt(last(d.temp))+' °C · '+fmt(last(d.pressure))+' hPa'],['Normal şartlar',std,mass,2,'0 °C · 1.013,25 hPa'],['Anlık / NŞA farkı',delta(pt,std),'%',3]]
 return h(ChartGroup,null,h(SelectBar,{items:gases.map(g=>g[0]),choice:i,change:set}),h(Metrics,{rows}),
 Split(chart(gases[i][0]+' · Ham sensör','ppm',[series('Ham ölçüm',ppm)],{choice:i,digits:i===4?2:5}),
 chart('Kütle konsantrasyonu',mass,[series('Anlık P-T',pt,1),series('NŞA',std,2)],{choice:i})),
 Split(chart('Hat ve formül farkı','%',[series('Bağıl fark',delta(line,pt),3)],{choice:i,digits:3,caption:'Örnek hat değeri ile formül sonucunun yüzde farkı.'}),
 Box('Molar hacim · L/mol',h(Bars,{metadata:{molar:true},rows:[['İstasyon',last(d.volume),1],['NŞA',22.414,2],['25 °C',24.45,3]]}),
 h('p',null,'Konsantrasyon (µg/m³) = ppm × molar kütle × 1.000 / molar hacim'),
 h('p',null,gases[i][0]+' · '+fmt(gases[i][2],3)+' g/mol'))),
 matrix('Dönüşüm kontrolü · Son örnek',['Gaz','ppm','g/mol','Anlık '+mass,'NŞA '+mass,'Fark %','Hat farkı %','Alt HKİ'],gases.map(([name,,m],j)=>{
  const p=d['pt'+j],s=d['std'+j]
  return [name,last(d['ppm'+j]),m,last(p),last(s),last(delta(p,s)),last(delta(d['line'+j],p)),j===4?'—':last(d['idx'+(j+1)])]
 })))
}
function Air({data:d}){
 const bands=['İyi','Orta','Hassas','Sağlıksız','Kötü','Tehlikeli']
 const limits=[0,51,101,151,201,301,501],palette=['#219269','#e2b82d','#eb853a','#d34b48','#91469d','#753246']
 const band=n=>{if(!Number.isFinite(n))return 0;const i=limits.findIndex(v=>v>n);return i===-1?bands.length-1:Math.max(0,i-1)}
 const index=band(last(d.hki))
 const parts=['PM10','O₃','NO₂','SO₂','CO'].map((k,i)=>series(k,d['idx'+i],i))
 const rows=[['Ulusal HKİ',d.hki,'',0,bands[index]],['NŞA',d.norm,'HKİ',1],['PM2.5',d.pm25,mass,2],['PM10',d.pm10,mass,3]]
 return h(ChartGroup,null,h(Metrics,{rows}),
 Box('HKİ sınıfları',h('div',{className:'scaleHK'},bands.map((n,i)=>h('div',{key:n,style:{borderTopColor:palette[i]},className:index===i?'chosen':''},h('b',null,n,h(InfoButton,{name:n,band:true})),h('small',null,limits[i]+'–'+(limits[i+1]-1)),index===i&&h('strong',null,'● '+last(d.hki)))))),
 h('div',{className:'feature'},chart('Hava kalitesi indeksi','HKİ',[series('Anlık',d.hki),series('NŞA',d.norm,1)],{zero:true,threshold:50,caption:'Kesikli çizgi iyi sınıfının üst sınırını gösterir (50).'}),
 Box('Sınıflara göre örnekler',h('div',{className:'share'},bands.map((name,i)=>{
  const portion=100*d.rows.filter(r=>band(r.hki)===i).length/d.rows.length
  return h('div',{key:name},h('span',null,name,h(InfoButton,{name,share:true})),h('div',{className:'rail'},h('i',{style:{background:palette[i],width:portion+'%'}})),h('b',null,fmt(portion,1)+' %'))
 })))),
 chart('Kirleticilere göre alt indeksler','HKİ',parts,{caption:'Her çizgi bir kirleticinin alt indeksini gösterir.'}),
 stats('İndeks özeti',rows.concat(parts.map((l,i)=>[l.label+' alt indeksi',l.values,'HKİ',i]))))
}

function Alarms({data:d}){
 const [active,toggle]=React.useState(false)
 const [filter,search]=React.useState('')
 const {cursor,setCursor}=React.useContext(Timeline)
 const chosen=cursor??d.times.length-1
 const key=n=>'event'+events.indexOf(n)
 const current=n=>!!last(d[key(n)])
 const members=events.filter(current)
 const visible=groups.map(([title,list])=>[title,list.filter(n=>(!active||current(n))&&n.toLocaleLowerCase('tr').includes(filter.toLocaleLowerCase('tr')))]).filter(g=>g[1].length)
 const grouped=groups.map(([title,list],i)=>series(title,d.times.map((_,j)=>sum(list.map(n=>d[key(n)][j]))),i))
 const count=d.times.map((_,j)=>sum(grouped.map(g=>g.values[j])))
 function track(n){
  const a=d[key(n)]
  return h('div',{className:'eventRow',key:n},h('span',null,n,h(InfoButton,{name:n,event:true})),
   h('svg',{viewBox:'0 0 1000 20',preserveAspectRatio:'none',role:'img','aria-label':n+' · '+sum(a)+' aralıkta etkin',
    onPointerMove:e=>{const b=e.currentTarget.getBoundingClientRect();setCursor(clamp(Math.floor((e.clientX-b.left)/b.width*a.length),0,a.length-1))},onPointerLeave:()=>setCursor(null)},
    h('path',{d:a.map((v,i)=>v?'M'+1000*i/a.length+' 10h'+1000/a.length:'').join(''),stroke:'#d6762e',strokeWidth:20}),
    cursor!=null&&h('path',{d:'M'+1000*(chosen+.5)/a.length+' 0v20',stroke:'var(--ink)',strokeWidth:3})),
   h('b',{className:a[chosen]?'alert':''},a[chosen]?'Etkin':'Yok'))
 }
 return h(ChartGroup,null,
 h('div',{className:'notice'},h('b',null,'Son aralıkta '+members.length+' etkin durum'),members.length?'  ·  '+members.join(', '):''),
 h(Metrics,{rows:[['Sıcaklık',d.temp,'°C',0,'Çiy noktası '+fmt(last(d.dew))+' °C'],['Bağıl nem',d.hum,'%',1,'Aydınlık '+fmt(last(d.light),0)+' lx'],['Rüzgâr hızı',d.wind,'m/s',2,'Basınç '+fmt(last(d.pressure))+' hPa'],['Yağış',d.rain,'mm/sa',3,'PM2.5  ·  '+fmt(last(d.pm25))+' '+mass]]}),
 h('div',{className:'feature'},chart('Etkin durum sayısı','',[series('Toplam',count,2)],{bars:true,integer:true,caption:'Her zaman diliminde en az bir kez etkinleşen durumlar.'}),
 Box('Son aralık · 32 durum',h(Bars,{metadata:{grouped:true},rows:groups.map(([name,list],i)=>[name,100*last(grouped[i].values)/list.length,i,last(grouped[i].values)+' / '+list.length]),max:100}))),
 h('section',{className:'panel events'},h('div',{className:'row'},h('h2',null,'Olay geçmişi'),h(SelectBar,{items:['Tümü','Yalnız etkin'],choice:+active,change:i=>toggle(!!i)}),h('input',{type:'search','aria-label':'Olay ara',placeholder:'Olay ara',value:filter,onChange:e=>search(e.target.value)})),
 h('p',null,'Turuncu bölümler etkin aralıkları gösterir.  ·  '+stamp(d.times[0])+' – '+stamp(d.end)),
 visible.length?visible.map(([name,list])=>h('details',{key:name,open:!!filter||active||list.some(n=>sum(d[key(n)])>0)},h('summary',null,name+' · '+list.length),
 h('div',{className:'eventRow'},h('small',null,'Durum'),h('div',{className:'row'},h('small',null,stamp(d.times[0],d.hours>24)),h('small',null,stamp(d.end,d.hours>24))),h('small',null,cursor==null?'Son':stamp(d.times[chosen]))),
 list.map(track))):h('p',null,'Eşleşen olay yok.')))
}

