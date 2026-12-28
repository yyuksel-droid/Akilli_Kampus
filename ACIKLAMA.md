# Akıllı Kampüs İzleme Arayüzü ve AI Tahmin Servisi — Güncelleme Özeti

Bu belge, Gebze Teknik Üniversitesi (GTÜ) **Gebze İstasyonu** için hazırlanan Akıllı Kampüs masaüstü izleme uygulaması ile sunucu tarafındaki yapay zeka tahmin servisinde yapılan son düzeltmeleri, canlı doğrulama sonuçlarını ve güncel mimariyi özetler.

## 1. Yapılan Başlıca Düzeltmeler

1. **Node-RED Admin API Sözleşmesine Geçiş (`api.cjs` & `docker-ai-server/weekly_sync.cjs`)**
   - Önceki sürümde `POST /api/v1/admin` ve `Authorization: Token` gövdesiyle Flux sorgusu gönderildiği için sunucu `HTTP 404` dönüyordu.
   - Hem sunucu tarafındaki `weekly_sync.cjs` hem de masaüstü uygulamasındaki `api.cjs`, resmi Node-RED `adminRouter` sözleşmesine göre güncellendi:
     - İstek yöntemi: `GET /api/v1/admin/:domain/history`
     - Kimlik doğrulama: `X-API-Key` başlığı (`SUPER_ADMIN_API_KEY` / `CAMPUS_API_TOKEN`)
     - Desteklenen domain'ler: `meteo`, `gas`, `zhaga_elektrik`, `zhaga_bilgi`, `vision`
     - İzin verilen `range` (`-1h`, `-6h`, `-24h`, `-7d`, `-30d`) ve `window` (`5m`, `15m`, `1h`, `6h`) aralıklarına tam uyum
     - Node-RED `pivot` çıktısını (`_time` anahtarlı yatay JSON) ve ham `_field/_value` satırlarını birlikte işleyen uyumlu ayrıştırma

2. **CO₂ Birim/Ölçek Hatasının Giderilmesi (`docker-ai-server/weekly_sync.cjs`)**
   - `gas` sorgusu `birim=ugm3_anlik` ile yapıldığında CO₂ değerleri ~835.000 µg/m³ (~464 ppm) olarak dönüyor ve `ppm` kabul edildiği için model hatasını (`avgRmse`) **1384.339** seviyesine fırlatıyordu.
   - `co2` alanı artık yalnızca `birim=ppm&fields=co2` sorgusuyla ayrıca çekiliyor ve `mapCampusField` fonksiyonu `ugm3_anlik`/`ugm3_nsa` CO₂ kayıtlarını reddediyor.
   - HKİ (`aqi_verileri`) ve türetilmiş gaz verileri de birim çakışması yaşanmadan ayrı sorgularla çekiliyor.

3. **Saatlik Tahmin Girdisi Yenileme (Issue #3)**
   - Model ağırlıklarının haftalık eğitimden (`Pazartesi 03:00`) bağımsız olarak her saat güncellenebilmesi için `refreshForecastInputs` ve `INPUT_REFRESH_MINUTE` zamanlayıcısı (varsayılan saat başını **:05** geçe) devreye alındı.
   - Kopuk saat serisi tespit edilirse hatalı ara doldurma yapılmaz ve eski tahmin gizlenir.

4. **İsteğe Bağlı Kalıcı Karanlık Tema ve Kamera Güvenliği**
   - Giriş ekranı ve panolara isteğe bağlı kalıcı koyu tema eklendi.
   - Eğitim tetikleme uçları oturum/token kontrolüne bağlandı; Marmaray kameraları ayrıldı ve eksik sayımların sıfır gibi görünmesi engellendi.

## 2. Güncel Sistem Mimarisi

- **Masaüstü İzleme Uygulaması:** Electron + React tabanlı arayüz (macOS & Windows). `api.cjs` yerel köprüsü üzerinden canlı kampüs verilerini Node-RED (`1880`) üzerinden okur, tahminleri ayrı AI servisinden (`1890`) alır.
- **Bağımsız AI Tahmin Servisi (`docker-ai-server/`):** Sunucuda `~/smart-city/docker-ai-server` altında izole Docker konteyneri (`akilli-kampus-ai`, port `1890`) olarak çalışır. Ana sunucu konteynerlerine (`nodered`, `influxdb`, `grafana`, `mosquitto`, kamera servisleri) müdahale etmez.

## 3. Canlı Sunucu Doğrulama Sonuçları (`2026-12-27`)

- **Kampüs API Durumu:** `campusOnline: true`, `campusError: null` (`2.320` canlı ölçüm)
- **ÇŞİDB Referans Verisi:** `8.366` satır işlendi ve eşleştirildi (`gebze` + `tuzla`, 6 aylık arşiv)
- **Toplam Eğitim Örneği:** `4.362` saatlik kayıt (`source: "live"`, `promoted: true`)
- **Ortalama Hata (`avgRmse`):** **`7.087`** (CO₂ düzeltmesi öncesi `1384.339`, yalnızca ÇŞİDB `17.975`)

| Parametre | Birim | Örnek | MAE | RMSE | R² |
| --- | --- | --- | --- | --- | --- |
| Sıcaklık (`temp`) | °C | 168 | 0.498 | 0.608 | -1.000 |
| Nem (`hum`) | % | 168 | 2.188 | 2.632 | -0.919 |
| Basınç (`pressure`) | hPa | 168 | 0.612 | 1.521 | **0.912** |
| Rüzgâr (`wind`) | m/s | 168 | 0.379 | 0.504 | 0.164 |
| Ulusal HKİ (`hki`) | puan | 168 | 6.335 | 7.544 | -0.184 |
| NO₂ (`no2`) | µg/m³ | 1362 | 20.925 | 38.645 | **0.849** |
| O₃ (`o3`) | µg/m³ | 705 | 5.621 | 7.408 | -1.000 |
| SO₂ (`so2`) | µg/m³ | 3426 | 1.227 | 4.229 | **0.626** |
| CO (`co`) | µg/m³ | 168 | 0.000 | 0.000 | 0.000 |
| CO₂ (`co2`) | ppm | 168 | 6.711 | 7.842 | -0.600 |

### Bilinen Sensör Notları
- **PM10 / PM2.5:** ÇŞİDB geçmişinde mevcuttur (`123/168` ve `116/168` saat), ancak son canlı kampüs `gas` penceresinde veri gelmediği için `/api/ml/status` çıktısında geçici olarak yayınlanmamaktadır.
- **CO:** Son 168 saatlik kampüs verisinde sabit `0` dönmektedir.

## 4. Kurulum ve Çalıştırma Notları

- **Gizlilik:** Gerçek API anahtarları, şifreler ve `runtime.config.json` / `.env` dosyaları GitHub deposuna dahil edilmemelidir.
- **Sunucu Otomasyonu:** `akilli-kampus-ai` konteyneri her saat `:05` geçe tahmin girdilerini yeniler ve her Pazartesi `03:00`'te (`Europe/Istanbul`) haftalık yeniden eğitimi çalıştırır.
- **Masaüstü Paketleri:** Son derleme paketleri `dist/` klasörü altında üretilir (macOS ve Windows).
