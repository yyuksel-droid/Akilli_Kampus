function fixedPeriods(end){
 const date=new Date(end+10800000)
 const elapsed=date.getUTCHours()*12+Math.floor(date.getUTCMinutes()/5)+1
 const recent=Array.from({length:Math.max(elapsed,72)},(_,i)=>sample(end-i*step))
 return [recent.slice(0,elapsed),recent.slice(0,72)]
}
function completeCount(values){
 return values.length && values.filter(Number.isFinite).length===values.length?sum(values):NaN
}
function Movement({data:d,choice}){
 const [selected,choose]=React.useState(Number.isInteger(+choice)&&sites[+choice]?+choice:-1)

 const indices=sites.map((_,i)=>i).filter(i=>selected===-1||i===selected)
 const points=key=>indices.map(i=>series(sites[i],d[key+i],i))
 const totals=key=>d.times.map((_,j)=>completeCount(indices.map(i=>d[key+i][j])))
 const walk=totals('walk'),car=totals('car')
 const interval={1:'5 dk',12:'1 sa',48:'4 sa'}[d.stride]
 const totalCard=(name,values,c)=>{
  const total=completeCount(values)
  return [name,values,'',c,Number.isFinite(total)?'Saatlik ortalama '+fmt(total/d.hours,1):'Eksik ölçüm',fmt(total)]
 }
 const peakCard=(name,values,c)=>{const valid=values.filter(Number.isFinite);const mx=valid.length?Math.max(...valid):NaN;const idx=Number.isFinite(mx)?values.indexOf(mx):-1;return [name,values,'',c,idx>=0?stamp(d.times[idx])+' · '+interval:'Ölçüm bekleniyor',fmt(mx)]}
 const ranking=key=>indices.map(i=>[sites[i],completeCount(d[key+i]),i]).sort((a,b)=>b[1]-a[1])
 const detail=(key,i)=>d.rows.map(r=>r[key+i])
 const stats5=a=>{const v=a.filter(Number.isFinite);return v.length?fmt(Math.max(...v))+' / '+fmt(avg(v)):'—'}
 const recent=React.useMemo(()=>{
  if(!d.live)return fixedPeriods(d.end)
  return d.fixedCounts
 },[d])
 return h(ChartGroup,null,
 h('div',{className:'row controls'},h('label',null,'Sayım noktası  ',h('select',{'aria-label':'Kamera seçimi',value:selected,onChange:e=>choose(+e.target.value)},['Tümü',...sites].map((s,i)=>h('option',{key:s,value:i-1},s)))),
 h('button',{disabled:true},'Canlı görüntü · Akış bağlı değil')),
 h(Metrics,{rows:[totalCard('Toplam yaya',walk,0),totalCard('Toplam araç',car,1),peakCard('En yoğun aralık · Yaya',walk,2),peakCard('En yoğun aralık · Araç',car,3)]}),
 chart('Geçiş sayıları',interval+' başına',[series('Yaya',walk),series('Araç',car,1)],{choice:selected,bars:true,integer:true}),
 Split(chart('Yaya geçişleri',interval,points('walk'),{choice:selected,zero:true,integer:true}),chart('Araç geçişleri',interval,points('car'),{choice:selected,zero:true,integer:true})),
 Split(Box('Toplam yaya geçişi',h(Bars,{metadata:{passage:'yaya'},rows:ranking('walk')})),Box('Toplam araç geçişi',h(Bars,{metadata:{passage:'araç'},rows:ranking('car')}))),
 chart('Son kaydın yaşı','ms',points('age'),{choice:selected}),
 matrix('Seçili aralık · Sayım özeti',['Nokta','Kayıt yaşı','Yaya','Araç','Yaya maks. / ort. ('+interval+')','Araç maks. / ort. ('+interval+')'],
 indices.map(i=>[sites[i],fmt(last(d['age'+i]))+' ms',fmt(completeCount(d['walk'+i])),fmt(completeCount(d['car'+i])),stats5(detail('walk',i)),stats5(detail('car',i))])),
 matrix('Sabit dönemler · İstanbul saati · Eksik sayımda —',['Dönem','Yaya','Araç','Yaya / saat','Araç / saat'],recent.map((rows,i)=>{
  const values=['walk','car'].map(key=>{
   const counts=rows.flatMap(r=>indices.map(j=>r[key+j]))
   return completeCount(counts)
  })
  return [i?'Son 6 saat':'Bugün 00.00’dan beri',...values.map(v=>fmt(v)),...values.map(v=>fmt(12*v/rows.length,1))]
 })))
}

