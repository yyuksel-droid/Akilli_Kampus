# Akıllı Kampüs İzleme Arayüzü

Gebze Teknik Üniversitesi (GTÜ) **Gebze İstasyonu** için geliştirilmiş, Electron tabanlı Akıllı Kampüs çevre, hava kalitesi ve meteoroloji izleme arayüzü.

## Mimari Genel Bakış

Sistem iki bağımsız bileşenden oluşur:

1. **Masaüstü İzleme Arayüzü (Dashboard):** Electron + React tabanlı istemci uygulamasıdır. Yerel `api.cjs` köprüsü aracılığıyla canlı sensör verilerini REST API üzerinden alır ve yapay zeka tahminlerini ayrı bir servis üzerinden görüntüler.
2. **AI Tahmin & Haftalık Otomasyon Servisi (`docker-ai-server/`):** Sunucu üzerinde Docker konteyneri olarak çalışan bağımsız servistir. Geçmiş kampüs verileri ve T.C. Çevre, Şehircilik ve İklim Değişikliği Bakanlığı (ÇŞİDB) referans verilerini periyodik olarak birleştirerek tahmin, anomali ve risk analizleri üretir.

> Canlı sensör akışı ile yapay zeka tahmin servisi farklı portlarda çalıştığı için tahmin servisindeki eğitim, güncelleme veya yeniden başlatma işlemleri veri toplama hattını kesintiye uğratmaz.

## Özellikler

- **9 İzleme Sekmesi:**
  - **Sensör Haritası (açılış sayfası):** Noktaya basınca her ölçümün son 6 saatteki son geçerli değeri ve İstanbul saati görünür. Harita diğer sekmelerin süre seçiminden bağımsız olarak 5 dakikalık verileri kullanır. Yeni sensörler `SensorLocations.js` dosyasına eklenir. OpenStreetMap zemini internet bağlantısı geri geldiğinde otomatik yenilenir.
  - **Meteoroloji:** Sıcaklık, nem, basınç, rüzgâr, yağış, ışık ve türetilmiş atmosferik değerler
  - **Partikül Madde:** PM1.0, PM2.5, PM10 ve TSP takibi
  - **Hava Olayları:** Gruplandırılmış atmosferik olay ve durum panelleri
  - **Gazlar:** O₃, NO₂, SO₂, CO ve CO₂ ölçümleri
  - **Ham Değerler ve Birim Dönüşümleri:** `ppm` ve `µg/m³` karşılaştırma tabloları
  - **Ulusal HKİ:** Hava kalitesi indeksi ve baskın kirletici görünümü
  - **Kameralar:** Yaya/araç hareket sayımları ve canlı görüntü kapalı (akış bağlı değil)
  - **Tahmin & AI:** 6 saat, 24 saat, 72 saat ve 7 günlük tahmin grafikleri, güven aralıkları, beklenen hava/hava kalitesi riskleri, ani düşüş/yükseliş anomalileri ve model doğruluk geçmişi (`MAE`, `RMSE`, `R²`)
- **Zaman Aralıkları:** 1 sa, 6 sa, 24 sa, 7 gün ve 30 gün
- **Görünüm Modları:** Çalışma görünümü, büyük ekran (wall) modu, ayrı pencere açma ve simülasyon modu
- **Oturum ve Erişim Kontrolü:** Canlı veri görünümü için oturum doğrulaması; yapılandırma ve gizli anahtarlar repo dışında tutulur

## Kurulum ve Çalıştırma

### Masaüstü Arayüzü

```bash
npm install
npm start
```

Gerekli ortam değişkenleri (opsiyonel):

- `CAMPUS_API_URL`: Canlı REST API uç noktası (Node-RED Admin API: `https://<sunucu>:1880/api/v1/admin`)
- `CAMPUS_API_TOKEN` (veya `SUPER_ADMIN_API_KEY`): Node-RED `X-API-Key` okuma anahtarı
- `CAMPUS_API_MODE`: `admin` (varsayılan, Node-RED `GET /api/v1/admin/:domain/:mode`), `flux` veya `json`
- `ML_API_URL`: Uzak AI tahmin servisi adresi (varsayılan port: `1890`)

> Hassas bilgiler (`.env`, `runtime.config.json`, `auth.config.json`) `.gitignore` ile sürüm kontrolü dışında tutulmalıdır.

### Paketleme

```bash
# Geçici dizine paket oluştur
npm run build

# Windows (NSIS kurulum ve taşınabilir .exe)
npm run win

# macOS (.app / DMG)
npx electron-builder --mac --arm64 --dir --publish never
```

### Sunucu Tarafı AI Servisi (`docker-ai-server/`)

1. `docker-ai-server/` klasörünü hedef sunucuya kopyalayın.
2. `.env.example` dosyasını `.env` olarak kopyalayıp kendi API bilgilerinizi girin (`CAMPUS_API_MODE=admin` ve `CAMPUS_API_TOKEN=<SUPER_ADMIN_API_KEY>`).
3. İsteğe bağlı olarak ÇŞİDB veya geçmiş veri CSV/JSON dosyalarınızı `kayıtlar/csb/` klasörüne bırakın.
4. Servisi başlatın:

```bash
docker compose up -d --build
```

Konteyner çalışır durumdayken:
- **Haftalık eğitim** her Pazartesi `03:00` (`Europe/Istanbul`) saatinde otomatik çalışır.
- **Saatlik tahmin girdisi yenileme** her saat `:05` geçe (eğitilmiş ağırlıkları koruyarak yalnızca son 24 ardışık saati güncelleyecek şekilde) otomatik çalışır.
- Node-RED `gas` sorgularında CO₂ verileri ölçek hatasını önlemek için ayrı olarak `birim=ppm&fields=co2` parametresiyle çekilir; HKİ verileri `measurement=aqi_verileri` ile ayrı alınır.

## Tahmin servisini güncellerken

- Docker portu yalnızca yerel makinede yayımlanır. Uzak istemciler için HTTPS ters vekili ve erişim kısıtlaması kullanın. Masaüstünde ML_API_URL adresini bu HTTPS servisine ayarlayın.
- Manuel eğitim varsayılan olarak kapalıdır. Güvenilir operatörün masaüstü sürecine ve Docker servisinin .env dosyasına aynı rastgele ML_RETRAIN_TOKEN değerini verin. Anahtarı repoya veya uygulama paketine eklemeyin. Paylaşılan bilgisayarda bu sürecin her oturum açmış kullanıcısı eğitim başlatabilir.
- Haftalık eğitim devam eder. Bir metriğin son ölçümü bir saatten eskiyse o metrik için tahmin gösterilmez. Kesintisiz tahmin için saatlik güncel veri gerekir.
- Kamera yayınını açmadan önce yayın sunucusunda kullanıcı yetkisini doğrulayın. Eski istemci kodunu yeniden kullanmayın.

## Lisans / Not

Bu depo yalnızca genel sistem mimarisini ve arayüz kaynak kodlarını içerir. Gerçek sunucu adresleri, erişim anahtarları, kullanıcı bilgileri ve istasyon veri kayıtları depo dışında saklanmalıdır.
