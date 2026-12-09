# BIST100 Hisse & Portföy Takip Uygulaması (`bist100-hisse-takip-portfoy`)

Borsa İstanbul (BIST100) hisseleri için alış/satış işlemlerinizi, FIFO + bedelsiz düzeltmeli ağırlıklı ortalama maliyetinizi, gerçekleşmiş/gerçekleşmemiş kâr-zarar durumunuzu, bölünme tarihçenizi, USD/Altın/BIST100/TÜİK Enflasyon kıyaslamalı izleme listenizi ve tarihsel grafiklerinizi tamamen kendi bilgisayarınızda (veritabanı kurulumu olmadan) yönetebileceğiniz modern **React 19 + TypeScript + Vite + TailwindCSS v4** tabanlı bir portföy yönetim uygulamasıdır.

---

## Ekran Görüntüleri

### Portföy Özeti, Sektör Dağılımı ve Altın/Dolar Kıyaslaması
![Portföy Özeti ve Kâr/Zarar Görünümü](./docs/screenshot-summary.jpg)

### Hisse Takip Listem (Watchlist) ve Çoklu Kıyaslama Grafiği
![Hisse Takip Listem ve Altın/USD/BIST100/Enflasyon Kıyaslama Grafiği](./docs/screenshot-watchlist.jpg)

---

## Klasör Yapısı

```text
bist100-hisse-takip-portfoy/
├── data/                         # Yerel JSON kalıcılık klasörü (ilk kullanımda otomatik oluşur)
│   ├── buys.json                 # Alış işlemleri ve kalan FIFO lotları
│   ├── sells.json                # Satış işlemleri ve gerçekleşen kâr/zarar
│   ├── market_state.json         # Güncel hisse fiyatları, kurlar (USD/AU) ve özel hisseler
│   ├── watchlist.json            # Hisse Takip Listesi (hedef alım fiyatları ve notlar)
│   ├── splits.json               # Yahoo Finance'tan çekilen hisse bölünme olayları
│   ├── inflation.json            # TCMB/TÜİK aylık TÜFE (%) enflasyon verileri
│   ├── history/<HISSE>.json      # Hisse detay aylık kapanış tarihçeleri
│   └── watchlist_history/        # Takip grafiği 5Y günlük veriler + _BENCHMARKS.json
├── public/
│   └── sample_portfolio.json     # Boş başlangıçta test için anonim örnek BIST100 portföyü
├── src/
│   ├── components/
│   │   ├── AddTransaction.tsx    # Alış/Satış formu (Normal, Bedelsiz, Bedelli, Halka Arz, Temettü)
│   │   ├── PortfolioTable.tsx    # İşlem listesi ve durum/tür rozetleri
│   │   ├── PortfolioSummaryPage.tsx # Özet tablo, sektör dağılımı ve AU/USD kıyaslaması
│   │   ├── StockDetailView.tsx   # Hisse detay grafiği, FIFO ort. maliyet ve D bölünme onayı
│   │   ├── WatchlistPage.tsx     # Takip Listem, 5Y önbellekli grafik ve çoklu kıyaslama
│   │   ├── PasteImportModal.tsx  # Excel'den toplu alış/satış yapıştırma ve temizleme
│   │   ├── HistoricalDataModal.tsx # Tekil hisse tarihçe içe aktarma penceresi
│   │   └── GeminiAnalysis.tsx    # Opsiyonel Gemini AI portföy değerlendirmesi
│   ├── data/stocks.ts            # BIST100 hisse kodları ve sektör eşleştirmeleri
│   ├── App.tsx                   # Ana uygulama, Koyu/Açık tema, canlı fiyat/kur ve tam yedekleme
│   ├── index.css                 # TailwindCSS v4 ve Koyu/Açık tema stilleri
│   └── types.ts                  # TypeScript veri tipleri
├── vite.config.ts                # Vite + Yerel JSON API'leri + Yahoo Finance proxy'si
├── .env.example                  # Opsiyonel Gemini AI anahtarı şablonu
└── package.json                  # Bağımlılıklar ve npm scriptleri
```

---

## Öne Çıkan Yetenekler

### 1. Veritabanısız Yerel JSON Kalıcılığı & Tam Yedekleme (`v3.0-full`)
* **Otomatik Dosya Kalıcılığı:** Sayfa yenilendiğinde (`F5`) veriler kaybolmaz; tüm veriler `localStorage` ile senkronize biçimde `data/*.json` dosyalarında saklanır. Projeyi GitHub'dan ilk kez indiren kullanıcıda `data/` klasörü boş veya eksik olsa dahi ilk kayıt/indirme anında otomatik oluşturulur.
* **Saat-Dakika-Saniye Damgalı Tam Yedek (`Yedekle` / `Yükle`):** `Yedekle` butonu portföy işlemlerini, kurları, takip listesini, bölünme verilerini, TÜİK enflasyon tablosunu ve tüm tarihçe önbelleklerini tek bir `BIST_Tam_Yedek_YYYY-MM-DD_HH-mm-ss.json` dosyası olarak indirir (arka arkaya yedeklerde üzerine yazmaz). `Yükle` butonu hem eski (`v1`/`v2`) hem de `v3.0-full` yedekleri diske ve tarayıcıya eksiksiz geri yükler.
* **Örnek Portföy:** Portföyünüz tamamen boşken (`0` işlem) üst menüde beliren **Örnek Portföy** butonuyla `public/sample_portfolio.json` test verisini tek tıkla yükleyebilirsiniz.

### 2. Canlı BIST100 Fiyatları, Otomatik Kur (USD & Altın) ve Portföy Özeti
* **Açılışta & Manuel Güncellemede Canlı Kur:** Uygulama açıldığında hafif bir istekle (`/api/bist-prices?fxOnly=1`), **Canlı Fiyatlar** butonuna basıldığında ise portföydeki tüm aktif hisselerle birlikte Yahoo Finance üzerinden `TRY=X` (USD/TL) ve `GC=F` (Gram Altın TL) verileri otomatik güncellenir.
* **Çoklu Varlık Portföy Özeti:** Sol kartta toplam portföy değeriniz **TL** cinsinden gösterilirken hemen altında güncel kurla **USD** ve **Altın (AU - gram)** karşılıkları da canlı hesaplanır.
* **Özet Tablo & AU/USD Kıyaslaması:** Hisse bazlı maliyet, güncel değer, kâr/zarar, portföy ağırlığı, sektör dağılımı ve her alımın tarihindeki altın/dolar değerine kıyasla reel performans görünür.

### 3. Alım Türleri, Excel'den Toplu Aktarım ve İşlem Rozetleri
* **Alım Türü Seçimi:** Yeni alış formunda **Normal**, **Bedelsiz** (fiyat otomatik `0 TL`), **Bedelli** (varsayılan `1 TL`), **Halka Arz** ve **Temettü** türleri seçilebilir.
* **İşlem Listesi Rozetleri:** Satırlar işlem türüne ve durumuna göre `BEDELSİZ`, `BEDELLİ`, `HALKA ARZ`, `TEMETTÜ`, `SATILDI` ve `KISMEN` rozetleriyle etiketlenir.
* **Excel'den Yapıştır & Temizle:** Aracı kurum/Excel alış-satış tablolarınızı doğrudan yapıştırarak toplu aktarabilir, **Verileri Temizle** butonuyla yapıştırma alanını tek tıkla sıfırlayabilirsiniz.

### 4. Hisse Detay Analizi, FIFO Maliyet ve Bölünme (`D`) Takibi
* **Rate-Limit Dostu Tarihçe Çekimi:** Hisse detayında **Yahoo'dan Tarihçe** butonuna basıldığında gereksiz 5 yıllık yük yerine yalnızca hissenin **ilk alış ay-yılından itibaren** aylık kapanışlar ve bölünme olayları indirilir (`data/history/<HISSE>.json` ve `data/splits.json`).
* **Fiyat, Ort. Maliyet ve Adet Grafiği:** Sol Y ekseninde güncel piyasa fiyatı ve **FIFO + bedelsiz düzeltmeli ortalama maliyet**, sağ Y ekseninde ise arka planı boğmayan noktalı yeşil **Adet (Lot)** çizgisi ve altında **Aylık Gelişim Tablosu** yer alır.
* **`D` Bölünme İşaretleri & Yüzer Tooltip:** Bölünme yaşanan aylarda grafikte altta daire içinde **`D`** simgesi, üstte oran rozeti görünür. Rozet üzerine gelindiğinde grafiği kaydırmayan, koyu/açık tema uyumlu yüzer tooltip içinde **Tarih**, **Oran**, **Ham Öncesi → Teorik Sonrası Fiyat** ve **Önceki → Sonraki Adet** bilgileri sunulur.
* **Çift Kayıt Korumalı Manuel Onay:** Portföyde işlenmemiş bir bölünme tespit edildiğinde grafiğin altında onay kartı çıkar; kullanıcı tek tıkla **Bedelsiz Ekle (0 TL)**, **Bedelli Ekle** veya **Yoksay** diyerek çift sayım riski olmadan portföyüne işler.

### 5. Hisse Takip Listem (Watchlist) & Çoklu Kıyaslama Grafiği
* **İzleme & Hedef Alım Alarmı:** Portföy dışındaki hisseleri hedef alım fiyatı ve notlarla takip edebilirsiniz. Fiyat hedefin altına indiğinde **`ALIM BÖLGESİNDE`**, hisse portföyünüzde de varsa **`PORTFÖYDE`** rozeti görünür; **Al** butonuyla hisse kodu ve güncel fiyat hazır dolu şekilde alış formuna geçilir.
* **5 Yıllık Önbellekli Takip Grafiği:** İlk açılışta 1 kez 5 yıllık günlük kapanış verisi `data/watchlist_history/<HISSE>.json` içine kaydedilir; sonraki tüm açılışlarda sıfır internet maliyetiyle yerelden okunur. **Eksik Günleri Güncelle** ile yalnızca son tarihten sonraki yeni günler artımlı eklenir.
* **Dönem & Sıklık Seçenekleri:** `1A`, `3A`, `6A`, `Yılbaşı`, `1Y`, `3Y`, `5Y` dönemleri ile `Günlük`, `4 Günlük`, `Haftalık`, `10 Günlük`, `Aylık` çözünürlükler tamamen yerel önbellekten anında çizilir.
* **USD, Altın (AU), BIST100 ve TÜİK Enflasyon Kıyaslaması:** Seçili hisseyi (veya hisse çizgisini kapatıp yalnızca kıyaslama araçlarını) dönem başı `%0` bazlı göreceli getiri grafiğinde **USD/TL**, **Gram Altın (AU)**, **BIST100 (XU100)** ve TCMB/TÜİK aylık verilerine dayalı bileşik **Enflasyon (ENF)** eğrisiyle karşılaştırabilirsiniz. **TÜİK Aylık Veri** panelinden yeni ayların TÜFE `%` oranlarını elle ekleyip güncelleyebilirsiniz (`data/inflation.json`).

### 6. Koyu / Açık Tema ve Opsiyonel Gemini AI
* Varsayılan göz dostu **Koyu Tema** ve sağ üstten tek tıkla **Açık Tema** geçişi (tüm kartlar, tablolar ve grafik tooltip'leri tema uyumludur).
* İstenirse `.env.local` dosyasına `GEMINI_API_KEY` eklenerek portföy için yapay zeka destekli risk/sektör analizi alınabilir *(zorunlu değildir)*.

---

## Sıfırdan Lokale Kurulum ve Çalıştırma (Adım Adım)

### Adım 1: Gereksinimler
* Bilgisayarınızda **[Node.js (LTS v18 veya üzeri)](https://nodejs.org/)** kurulu olmalıdır.
  ```powershell
  node -v
  npm -v
  ```

### Adım 2: Projeyi İndirin ve Bağımlılıkları Kurun
```powershell
git clone https://github.com/sahinbunyamin/bist100-hisse-takip-portfoy.git
cd bist100-hisse-takip-portfoy
npm install
```

### Adım 3: Uygulamayı Başlatın
```powershell
npm run dev
```
Tarayıcınızda açın: **`http://localhost:3000`**

*(İlk açılışta üst menüdeki **`Örnek Portföy`** butonuyla örnek veriyi yükleyebilir veya **`Excel'den Alış/Satış İşlemi Yapıştır`** ile kendi işlemlerinizi aktarabilirsiniz.)*

### Üretim Derlemesi (Opsiyonel)
```powershell
npm run lint      # TypeScript tip kontrolü
npm run build     # Üretim paketini (dist/) oluşturur
npm run preview   # Derlenen paketi yerelde çalıştırır (http://localhost:4173)
```

---

## Sık Karşılaşılan Sorunlar ve Çözümleri

| Sorun / Hata | Nedeni | Kesin Çözümü |
| :--- | :--- | :--- |
| `'npm' is not recognized` | Node.js kurulu değil veya terminal yeniden başlatılmadı. | Node.js LTS kurun ve PowerShell penceresini kapatıp yeniden açın. |
| `Canlı Fiyatlar` / `Tarihçe` çalışmıyor | `dist/index.html` doğrudan `file:///` olarak açılmış. | Uygulamayı `npm run dev` (`http://localhost:3000`) veya `npm run preview` (`http://localhost:4173`) üzerinden açın. |
| `Port 3000 is already in use` | 3000 portu başka bir uygulama tarafından kullanılıyor. | `npx vite --port=3005` komutuyla farklı porttan başlatın. |
| Gemini AI analizinde API anahtarı hatası | `.env.local` içinde `GEMINI_API_KEY` tanımlanmamış. | AI analizini kullanmak için `.env.example` dosyasını `.env.local` olarak kopyalayıp anahtarınızı girin. |

---

## Lisans

Bu proje [MIT Lisansı](./LICENSE) ile yayınlanmıştır.
