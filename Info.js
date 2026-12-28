const measurementNotes={
 'Sıcaklık':'İstasyonda ölçülen hava sıcaklığı.',
 'Bağıl nem':'Havadaki su buharı miktarının aynı sıcaklıktaki doygunluk düzeyine oranı.',
 'İstasyon basıncı':'İstasyonun bulunduğu yükseklikte ölçülen atmosfer basıncı.',
 'Rüzgâr hızı':'Havanın yatay hareket hızı. Bir saniyede kat edilen mesafeyi gösterir.',
 'Yağış şiddeti':'Yağış bu hızda bir saat sürerse birikecek suyun yüksekliği.',
 'Yağış':'Yağışın saatlik hıza çevrilmiş değeri.',
 'Aydınlık':'İstasyonun ışık sensörüne ulaşan aydınlık düzeyi.',
 'Yön':'Rüzgârın geldiği yön. Kuzey 0°, doğu 90° ile gösterilir.',
 'Hamle':'Ölçüm döneminde kaydedilen en yüksek rüzgâr hızı.',
 'En düşük hız':'Ölçüm döneminde kaydedilen en düşük rüzgâr hızı.',
 'En düşük yön':'Dönemdeki en küçük rüzgâr yönü açısı.',
 'En yüksek yön':'Dönemdeki en büyük rüzgâr yönü açısı.',
 'Deniz seviyesi basıncı':'Farklı yüksekliklerdeki istasyonları karşılaştırmak için deniz seviyesine indirgenen basınç.',
 'Çiy noktası':'Hava soğurken su buharının yoğuşmaya başladığı sıcaklık.',
 'Hissedilen':'Sıcaklık, nem ve rüzgârın birlikte etkisini özetleyen sıcaklık değeri.',
 'Buhar basıncı':'Havadaki su buharının toplam basınca katkısı.',
 'Doygun buhar basıncı':'Mevcut sıcaklıkta doygunluğa karşılık gelen su buharı basıncı.',
 'Karışım oranı':'Bir kilogram kuru hava başına düşen su buharı kütlesi.',
 'Özgül nem':'Bir kilogram nemli hava içindeki su buharı kütlesi.',
 'Hava yoğunluğu':'Bir metreküp havanın kütlesi.',
 'Rüzgâr u':'Rüzgârın doğu-batı bileşeni. Pozitif değer doğuya hareketi gösterir.',
 'Rüzgâr v':'Rüzgârın kuzey-güney bileşeni. Pozitif değer kuzeye hareketi gösterir.',
 'PM1.0':'1 µm ve daha küçük parçacıkların havadaki kütle konsantrasyonu.',
 'PM2.5':'2,5 µm ve daha küçük parçacıkların havadaki kütle konsantrasyonu.',
 'PM10':'10 µm ve daha küçük parçacıkların havadaki kütle konsantrasyonu.',
 'TSP':'Havada asılı toplam partikül maddenin birim hacimdeki kütlesi.',
 'İnce partikül payı':'Aynı zamandaki PM2.5 değeri PM10 değerine bölünüp 100 ile çarpılır. PM10 sıfırsa oran hesaplanmaz.',
 'Toplam askıda partikül madde':'TSP serisi tüm askıdaki parçacıkların kütle konsantrasyonunu izler.',
 'Partikül konsantrasyonları':'PM1.0, PM2.5 ve PM10 için aynı hava hacmindeki parçacık kütlelerini karşılaştırır.',
 'Ham sensör':'Gazın hacimce bir milyon birim havadaki payı.',
 'Anlık P-T':'Ölçüm anındaki basınç ve sıcaklığa göre ifade edilen gaz kütlesi.',
 'Normal şartlar':'Gazın 0 °C ve 1.013,25 hPa koşullarındaki kütle konsantrasyonu.',
 'Anlık / NŞA farkı':'Anlık değerin normal şartlardaki değere göre yüzde farkı. Referans sıfırsa hesaplanmaz.',
 'Kütle konsantrasyonu':'Aynı gazın bir metreküpteki kütlesini anlık ve normal koşullarda karşılaştırır.',
 'Ulusal HKİ':'Kirletici düzeylerini tek bir puanda özetler. Puan yükseldikçe hava kalitesi kötüleşir.',
 'NŞA':'Normal sıcaklık ve basınç koşullarına göre verilen hava kalitesi indeksi.',
 'Hava kalitesi indeksi':'Anlık koşullar ile normal şartlardaki hava kalitesi puanlarını karşılaştırır.',
 'Kirleticilere göre alt indeksler':'Her çizgi tek bir kirleticinin hava kalitesi puanını gösterir.',
 'Etkin durum sayısı':'Her aralıkta en az bir kez etkinleşen farklı olayların sayısı.',
 'Son kaydın yaşı':'Sayım noktasının bildirdiği son kaydın ne kadar eski olduğunu gösterir.',
 'Geçiş sayıları':'Seçili kamera noktalarında her aralıktan geçen yaya ve araç sayıları.',
 'Yaya geçişleri':'Her sayım noktasında zaman aralığı başına kaydedilen yaya geçişleri.',
 'Araç geçişleri':'Her sayım noktasında zaman aralığı başına kaydedilen araç geçişleri.',
 'Model MAE':'Tahmin ile gözlem arasındaki mutlak farkların ortalaması. Küçük değer daha düşük hata gösterir.',
 'Model R²':'Modelin gözlemlerdeki değişimi ne ölçüde açıkladığını gösterir. 1 tam uyuma karşılık gelir.',
 'Beklenen en düşük':'Seçilen tahmin süresindeki en küçük beklenen değer.',
 'Beklenen en yüksek':'Seçilen tahmin süresindeki en büyük beklenen değer.',
 'Anomali uyarısı':'Seçilen tahmin dönemindeki ani artış ve azalışların sayısı.',
 'Sıcaklık ve çiy noktası':'Ölçülen sıcaklığı, çiy noktasını ve hissedilen sıcaklığı birlikte gösterir.',
 'Basınç':'İstasyondaki basınç ile deniz seviyesine indirgenmiş basıncı karşılaştırır.',
 'Rüzgâr yönü':'Yön açısını ve aralıktaki uç açıları gösterir. 360° ile 0° aynı yöndür.',
 'Nem oranları':'Su buharı kütlesini kuru hava ve nemli hava kütlesine göre karşılaştırır.',
 'Rüzgâr bileşenleri':'Yatay rüzgârın doğu-batı ve kuzey-güney doğrultularındaki hızları.'
}

function measurementInfo({name,unit,lines,columns,row,station,event,forecast,source,bar,share,grouped,molar,passage,band},{page,data}){
 const live=station||data.live
 const weather=weatherFields.find(f=>f[0]===name)
 const seriesNames=lines?.map(l=>l.label).join(', ')
 const gas=gases.find(g=>name===g[0]||name.startsWith(g[0]+' · '))
 let text=measurementNotes[name]
 let derived=Boolean(columns||bar||['İnce partikül payı','Anlık / NŞA farkı'].includes(name))
 let origin=live?['Meteoroloji istasyonu','Partikül sensörleri','Olay kuralları','Gaz istasyonu','Gaz istasyonu','Hava kalitesi servisi','Kamera sayım kayıtları'][page]:'Panel simülasyonu'
 let kind=live?'Canlı':'Simülasyon'
 let cadence=live?'Panel her dakika veri ister.':'Örnekler 5 dakikalık adımlarla üretilir.'
 let interval={1:'5 dk',12:'1 saat',48:'4 saat'}[data.stride]
 if(live&&weather?.[3])origin='Meteoroloji · '+weather[3]
 if(station){origin='Yerel istasyon API · '+weather?.[3];derived=false}
 if([0,2].includes(page)&&['Çiy noktası','Hissedilen','Buhar basıncı','Doygun buhar basıncı','Karışım oranı','Özgül nem','Hava yoğunluğu','Rüzgâr u','Rüzgâr v','Deniz seviyesi basıncı','Nem oranları','Rüzgâr bileşenleri'].includes(name))derived=true
 if(page===2&&name==='PM2.5')origin=live?'Partikül sensörleri':origin
 if(grouped){text='Bu grupta son zaman aralığında etkin olan koşulların sayısı.';unit='durum'}
 if(page===5&&['PM2.5','PM10'].includes(name)&&!unit)unit=mass
 if(name==='Ham sensör')derived=false
 if(molar){
  text='Bir mol gazın bu koşullarda kapladığı hacim. Konsantrasyon dönüşümünde kullanılır.'
  unit='L/mol'
  if(name!=='İstasyon')return {text,unit,kind:'Referans',origin:'Sabit değer',cadence:'Sabit referans değeri.',interval:'Uygulanmaz'}
  if(live)origin='İstasyon sıcaklığı ve basıncı'
 }
 if(page===4&&name==='Hat ve formül farkı'&&live)origin='Anlık gaz konsantrasyonu'
 if(live&&page===5&&['PM2.5','PM10'].includes(name))origin='Partikül sensörleri'
 if(passage){text='Bu sayım noktasında seçilen dönem boyunca kaydedilen '+passage+' geçişlerinin toplamı.';unit='geçiş'}
 if(weather&&!unit)unit=weather[2]

 if(page===1)unit=unit||mass
 if(page===0&&name==='Buhar basıncı'&&lines)text='Mevcut su buharı basıncı ile aynı sıcaklıktaki doygunluk basıncını karşılaştırır.'
 if(page===3&&unit==='ppm'&&!columns)derived=false
 if(page===2&&name==='Yağış')text=measurementNotes['Yağış şiddeti']
 if(page===2&&(event||grouped||name==='Etkin durum sayısı'))derived=true
 if(page===2&&event&&!live)origin='Simülasyon · Örnek olay kuralları'
 if(page===2&&(event||bar||name==='Etkin durum sayısı')){
  unit=event?'Etkin / Yok':'durum'
  text=event?'Zaman çizelgesinde bu koşulun etkin olduğu aralıklar turuncu görünür.':text
  if(live){
   kind='Veri yok'
   origin='Olay akışı bağlı değil'
   cadence='Canlı olay kaydı alınmıyor.'
   text+=' Ekrandaki sıfır, olay yaşanmadığını doğrulamaz.'
  }
 }
 if(page===3||(page===4&&!bar)){
  if(gas)text=gas[1]+' ('+gas[0]+'). '+(columns?.[1]==='ppm'
   ?'Son örnekte ham oranı, molar kütleyi ve iki farklı koşuldaki konsantrasyonu karşılaştırır.'
   :unit==='ppm'?'Bir milyon birim havadaki hacim payını gösterir.':'Birim hava hacmindeki gaz kütlesini gösterir.')
  if(lines&&page===3)text=seriesNames+' için '+(unit==='ppm'?'hacim oranı.':'birim hacimdeki gaz kütlesi.')
  if(columns?.[0]==='Gaz')unit=columns[1]==='ppm'?'ppm, g/mol, µg/m³, %, HKİ':'µg/m³, ppm, %'
  if(name==='Hat ve formül farkı')text=live?'Hat serisi anlık değerin kopyasıdır. Sıfır fark bağımsız bir kontrol sağlamaz.':'Örnek hat değerinin anlık konsantrasyona göre yüzde farkı.'
  if(page===4&&lines&&name.endsWith('Ham sensör'))text=measurementNotes['Ham sensör']
  if(unit!=='ppm')derived=true
 }
 if(band)return {text:'Bu sınıfın alt ve üst sınırları panelin renk ölçeğinde sabittir.',unit:'HKİ puanı',kind:'Referans',origin:'Panel sınıf sınırları',cadence:'Sabit aralık.',interval:'Uygulanmaz'}
 if(share){
  text='Seçili dönemde bu sınıfa giren örneklerin tüm zaman aralıklarına oranı.'
  unit='%'
  derived=true
 }else if(page===5&&unit!=='µg/m³'){
  derived=true
  unit='HKİ puanı'
  if(name.endsWith('alt indeksi'))text=name.split(' ')[0]+' için hesaplanan hava kalitesi puanı.'
 }
 if(page===6){
  derived=name!=='Son kaydın yaşı'
  if(columns?.[0]==='Nokta'){
   text='Bu noktadaki son kayıt yaşını, yaya ve araç toplamlarını, en yüksek ve ortalama sayımları gösterir.'
   unit='ms ve geçiş sayısı'
  }else if(columns?.[0]==='Dönem'){
   text='Dönem toplamı ve saatlik ortalama 5 dakikalık kayıtlardan hesaplanır. Eksik sayımda toplam boş bırakılır.'
   unit='Geçiş ve geçiş/saat'
   interval='5 dk'
  }else if(!text){
   const type=/yaya/i.test(name)||name.endsWith('Yaya')?'yaya':'araç'
   text=name.startsWith('En yoğun')?'Tek aralıkta kaydedilen en yüksek '+type+' geçiş sayısı.':'Seçili süredeki '+type+' geçişlerinin toplamı.'
   unit='geçiş'
  }
 }
 if(forecast){
  const history=columns?.[0]==='Sürüm'
  const training=history?row[2]:source==='simulation'?'Simülasyon':source==='live'?'Canlı':'Model kayıtları'
  kind='Türetilmiş'
  origin='Tahmin modeli · '+training
  cadence='Panel tahmin servisini dakikada bir sorgular.'
  interval=history||name.startsWith('Model ')?'Eğitim başına':'1 saat'
  if(history){text='Bu eğitimde kullanılan örnek sayısını, model hatasını ve sürümün kullanım durumunu gösterir.';unit='Örnek sayısı ve ortalama RMSE'}
  else if(columns){text=row[1]+' için beklenen ani değişim ve yönü.';unit=row[3].split(' ').at(-1)}
  else if(bar){text='Seçili dönem için modelin hesapladığı risk puanı.';unit='%'}
  else if(name.endsWith('(ilk adım)'))text='Tahmin serisindeki ilk saat için beklenen değer.'
  else if(!text)text='Orta çizgi beklenen değeri, diğer çizgiler tahminin alt ve üst sınırlarını gösterir.'
 }
 if(derived&&!forecast&&kind!=='Veri yok')kind+=' · Türetilmiş'
 if(live&&!forecast&&kind!=='Veri yok'&&columns?.[0]!=='Dönem'&&[24,720].includes(data.hours)){
  const requestPeriod=data.hours===24?'15 dk':'6 saat'
  cadence+=' Yönetim API kullanılırsa her kayıt '+requestPeriod+' kapsar.'
 }
 if(page===5&&live&&name==='Ulusal HKİ')origin='Hava kalitesi servisi · anlik_pt_aqi'
 if(page===5&&live&&name==='NŞA')origin='Hava kalitesi servisi · nsa_aqi'
 if(live&&page===4&&name==='Ham sensör')origin='Gaz istasyonu · ppm'
 if(live&&page===3&&gas&&unit==='ppm')origin='Gaz istasyonu · '+LIVE_GAS_FIELDS[gases.indexOf(gas)]+' (ppm)'
 if(live&&page===1&&name!=='İnce partikül payı')origin='Hava kalitesi servisi · Partikül kayıtları'
 if(page===0&&name==='Rüzgâr hızı'&&lines)text='Rüzgâr hızını, en yüksek hamleyi ve en düşük hızı aynı dönemde karşılaştırır.'
 if(page===3&&columns?.[0]==='Gaz')text=gas[1]+' için anlık, normal ve ham değerler ile ilk örneğe göre yüzde değişimleri gösterir.'
 if(page===1&&name==='İnce partikül payı'&&live)origin='Partikül sensörleri · PM2.5 ve PM10'
 if(page===6&&name==='Son kaydın yaşı')unit='ms'
 if(page===2&&name==='Etkin durum sayısı'&&live)interval='Veri yok'
 if(!text&&lines)text='Aynı zaman ekseninde gösterilen seriler: '+seriesNames+'.'
 if(!text)text='Seçili dönemdeki geçerli örneklerin özeti.'
 if(columns?.[0]==='Ölçüm'&&!station)text+=' Özet, seçilen dönemdeki geçerli değerlerden hesaplanır.'
 return {text,unit:unit||'Birimsiz',kind,origin,cadence,interval}
}

function InfoButton(props){
 const scope=React.useContext(Timeline)
 const [open,setOpen]=React.useState(false)
 const trigger=React.useRef(null)
 const popup=React.useRef(null)
 React.useLayoutEffect(()=>{
  if(!open)return
  const dialog=popup.current
  const anchor=trigger.current
  dialog.showModal()
  function place(){
   if(window.innerWidth<=600){
    dialog.style.removeProperty('left')
    dialog.style.removeProperty('top')
    return
   }
   const box=anchor.getBoundingClientRect()
   const width=dialog.offsetWidth,height=dialog.offsetHeight
   const left=box.right+width+20<=innerWidth?box.right+8:box.left-width-8
   dialog.style.left=clamp(left,12,innerWidth-width-12)+'px'
   dialog.style.top=clamp(box.top-10,12,innerHeight-height-12)+'px'
  }
  place()
  const observer=new ResizeObserver(place)
  observer.observe(dialog)
  window.addEventListener('resize',place)
  return ()=>{
   observer.disconnect()
   window.removeEventListener('resize',place)
   dialog.close()
   if(anchor.isConnected)anchor.focus({preventScroll:true})
  }
 },[open])
 const name=String(props.name)
 const button=h('button',{className:'infoTrigger',type:'button',ref:trigger,
  'aria-haspopup':'dialog','aria-expanded':open,'aria-label':name+' hakkında bilgi',
  onClick:()=>setOpen(true)},icon('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.5',17))
 if(!open)return h(React.Fragment,null,button)
 const info=measurementInfo({...props,name},scope)
 const facts=[['Birim',info.unit],['Kaynak',info.origin],['Güncelleme',info.cadence],['Gösterim aralığı',info.interval]]
 function outside(e){
  if(e.target!==popup.current)return
  const r=e.target.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)setOpen(false)
 }
 return h(React.Fragment,null,button,
  h('dialog',{className:'infoSheet',ref:popup,'aria-label':name+' bilgisi',onCancel:()=>setOpen(false),onClick:outside,
   onKeyDown:e=>{
    if(e.key==='Escape'){
     e.preventDefault()
     e.stopPropagation()
     setOpen(false)
    }
   }},
   h('div',{className:'infoTop'},h('b',null,info.kind),
    h('button',{type:'button','aria-label':'Bilgiyi kapat',onClick:()=>setOpen(false)},icon('M6 6l12 12M6 18L18 6'))),
   h('h3',null,name),h('p',null,info.text),
   h('dl',null,facts.map(([key,value])=>h('div',{key},h('dt',null,key),h('dd',null,value))))))
}
