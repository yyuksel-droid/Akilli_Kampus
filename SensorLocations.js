// Haritadaki sensör türleri ve sensörler. Yeni sensör eklemek için sensorLocations listesine bir satır yazın.
//
// Tür: label (listedeki başlık), color, mark (noktadaki harf), page (açılacak ekranın Station.js tabs sırası, isteğe bağlı)
const sensorKinds={
 station:{label:'Hava kalitesi ve meteoroloji',color:'#be1238',mark:'İ',page:0},
 camera:{label:'Kameralar',color:'#1a56b0',mark:'K',page:6}
}
// Sensör: name, kind, lat/lon (ondalık derece, WGS 84; haritada sağ tıklayınca görünür)
// Konum bilinmiyorsa lat/lon null kalır: sensör haritaya konmaz, "Konumu girilmemiş" listesinde durur.
// values: noktada gösterilecek son değerler [ad, ortak verideki alan, birim, ondalık basamak]; isteğe bağlı
const sensorLocations=[
 {name:'Gebze İstasyonu',kind:'station',lat:null,lon:null,
  values:[['Sıcaklık','temp','°C',1],['Bağıl nem','hum','%',0],['Rüzgar','wind','m/s',1],['Ulusal HKİ','hki','',0]]},
 {name:'Marmaray I',kind:'camera',lat:null,lon:null,values:[['Yaya','walk0','',0],['Araç','car0','',0]]},
 {name:'Marmaray II',kind:'camera',lat:null,lon:null,values:[['Yaya','walk1','',0],['Araç','car1','',0]]},
 {name:'Merkez Amfi',kind:'camera',lat:null,lon:null,values:[['Yaya','walk2','',0],['Araç','car2','',0]]},
 {name:'Harita Kamera',kind:'camera',lat:null,lon:null,values:[['Yaya','walk3','',0],['Araç','car3','',0]]}
]
