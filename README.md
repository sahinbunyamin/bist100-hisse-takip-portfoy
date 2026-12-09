# BIST100 Hisse & Portföy Takip Uygulaması (`bist100-hisse-takip-portfoy`)

Borsa İstanbul (BIST100) hisseleri için alış/satış işlemlerinizi, FIFO + bedelsiz düzeltmeli ağırlıklı ortalama maliyetinizi, gerçekleşmiş/gerçekleşmemiş kâr-zarar durumunuzu, **Portföy vs Piyasa (TWR)** performans endeksinizi, bölünme tarihçenizi, USD/Altın/BIST100/TÜİK Enflasyon kıyaslamalı izleme listenizi ve tarihsel grafiklerinizi tamamen kendi bilgisayarınızda (veritabanı kurulumu olmadan) yönetebileceğiniz modern **React 19 + TypeScript + Vite + TailwindCSS v4** tabanlı bir portföy yönetim uygulamasıdır.

---

## Ekran Görüntüsü

### Geniş Ekran Portföy Özeti, En Büyük 4 Varlık ve Portföy vs Piyasa (TWR) Grafiği
![Portföy Özeti ve Grafikler](./docs/screen-ozet-takip.png)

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
├── docs/                         # README ekran görüntüleri
├── public/
│   └── sample_portfolio.json     # Boş başlangıçta test için anonim örnek BIST100 portföyü
├── src/
│   ├── components/
│   │   ├── AddTransaction.tsx    # Yeni İşlem modal formu (Normal, Bedelsiz, Bedelli, Halka Arz, Temettü)
│   │   ├── PortfolioTable.tsx    # İnteraktif filtreli/sıralamalı İşlem Listesi + Detay/Düzenle/Sil modalı
│   │   ├── PortfolioSummaryPage.tsx # En Büyük 4 Varlık, AU/USD kıyaslama ve 3'lü grafik (TWR dahil)
│   │   ├── StockDetailView.tsx   # Hisse detay grafiği, FIFO ort. maliyet ve D bölünme onayı
│   │   ├── WatchlistPage.tsx     # Takip Listem, 5Y önbellekli grafik ve çoklu kıyaslama
│   │   ├── PasteImportModal.tsx  # Excel'den toplu alış/satış yapıştırma ve temizleme
│   │   ├── HistoricalDataModal.tsx # Tekil hisse tarihçe içe aktarma penceresi
│   │   └── GeminiAnalysis.tsx    # Opsiyonel Gemini AI portföy değerlendirmesi
│   ├── data/stocks.ts            # BIST100 hisse kodları ve şirket/sektör eşleştirmeleri
│   ├── App.tsx                   # Geniş ekran (1680px) üst sekme, ince KPI şeridi ve tam yedekleme
│   ├── index.css                 # TailwindCSS v4 ve Koyu/Açık tema stilleri
│   └── types.ts                  # TypeScript veri tipleri
├── vite.config.ts                # Vite + Yerel JSON API'leri + Yahoo Finance proxy'si
├── .env.example                  # Opsiyonel Gemini AI anahtarı şablonu
└── package.json                  # Bağımlılıklar ve npm scriptleri
```

---

## Öne Çıkan Yetenekler

### 1. Geniş Ekran (`max-w-[1680px]`), İnce KPI Şeridi & Responsive Tasarım
* **Üst Kontrol Şeridi:** Yatay **İşlem Listesi / Özet Tablo / Takip Listem** sekmeleri ve altında orantılı 5 sütunlu ince KPI şeridi (*Portföydeki Hisse*, *Alış/Satış*, *Toplam Maliyet*, *Toplam Kâr/Zarar*, *Portföy Değeri TL + USD/AU*).
* **En Büyük 4 Varlık Kartları:** Özet sayfasında ağırlığa göre en büyük 4 hisse renkli kartlarla gösterilir (zararda olan hisseler belirgin kırmızı çerçeveyle vurgulanır); karta tıklandığında ilgili hisse detayına gidilir.

### 2. Veritabanısız Yerel JSON Kalıcılığı & Tam Yedekleme (`v3.0-full`)
* **Otomatik Dosya Kalıcılığı:** Sayfa yenilendiğinde (`F5`) veriler kaybolmaz; tüm veriler `localStorage` ile senkronize biçimde `data/*.json` dosyalarında saklanır. Projeyi GitHub'dan ilk kez indiren kullanıcıda `data/` klasörü boş veya eksik olsa dahi ilk kayıt/indirme anında otomatik oluşturulur.
* **Saat-Dakika-Saniye Damgalı Tam Yedek (`Yedekle` / `Yükle`):** `Yedekle` butonu tüm portföyü, kurları, takip listesini, bölünme verilerini, TÜİK enflasyon tablosunu ve tüm tarihçe önbelleklerini tek bir `BIST_Tam_Yedek_YYYY-MM-DD_HH-mm-ss.json` dosyası olarak indirir. `Yükle` butonu hem eski (`v1`/`v2`) hem de `v3.0-full` yedekleri diske ve tarayıcıya eksiksiz geri yükler.
* **Örnek Portföy:** Portföyünüz tamamen boşken (`0` işlem) üst menüde beliren **Örnek Portföy** butonuyla `public/sample_portfolio.json` test verisini tek tıkla yükleyebilirsiniz.

### 3. Canlı BIST100 Fiyatları, Otomatik Kur (USD & Altın) ve Portföy vs Piyasa (TWR)
* **Açılışta & Manuel Güncellemede Canlı Kur:** Uygulama açıldığında (`/api/bist-prices?fxOnly=1`), **Canlı Fiyatlar** butonuna basıldığında ise portföydeki tüm aktif hisselerle birlikte Yahoo Finance üzerinden `TRY=X` (USD/TL) ve `GC=F` (Gram Altın TL) verileri otomatik güncellenir.
* **3'lü Grafik Düzeni:** Özet sayfasında **Portföy Dağılımı (%)** (dikey kaydırmasız etiketli), **Kar / Zarar Durumu (TL)** ve nakit giriş-çıkışlarından arındırılmış **Portföy vs Piyasa (TWR %)** endeks grafiği (`3A / 6A / Yılbaşı / 1Y / 3Y / 5Y` dönemleriyle `BIST100`, `USD`, `AU`, `TÜİK ENF` kıyaslaması) yer alır.

### 4. Yeni İşlem Modalı, İnteraktif Filtreleme & Satış Kâr/Zararı
* **`+ Yeni İşlem` Modalı & Alım Türleri:** Sabit form yerine **`+ Yeni İşlem`** butonuyla açılan modal üzerinden **Normal**, **Bedelsiz** (`0 TL`), **Bedelli** (`1 TL`), **Halka Arz** ve **Temettü** türleriyle alış/satış girilebilir.
* **Anlık Arama, Filtreleme & Sıralama:** İşlem listesinde hisse kodu/şirket adı/ID araması, tarih aralığı, `Tümü / Eldekiler / Kısmen / Satılanlar / Bedelsiz-Bedelli` (satışlarda `Kârlı / Zararlı / Bedelsiz`) filtreleri, sütun başlıklarından sıralama ve tek tıkla **Sıfırla** butonu bulunur.
* **Detay / Düzenle / Sil Modalı & Satış Analizi:** Her satırda açık/koyu temada net görünen **Detay**, **Düzenle** ve **Sil** ikonları yer alır. Satış geçmişinde ayrıca **İşlem ID**, **Alış Fiyatı** ve gerçekleşen **Kâr / Zarar (₺ & %)** sütunları gösterilir.
* **Excel'den Toplu Yapıştır & Temizle:** Aracı kurum/Excel alış-satış tablolarınızı doğrudan yapıştırarak toplu aktarabilir, **Verileri Temizle** butonuyla yapıştırma alanını sıfırlayabilirsiniz.

### 5. Hisse Detay Analizi, FIFO Maliyet ve Bölünme (`D`) Takibi
* **Rate-Limit Dostu Tarihçe Çekimi:** Hisse detayında **Yahoo'dan Tarihçe** butonuna basıldığında yalnızca hissenin **ilk alış ay-yılından itibaren** aylık kapanışlar ve bölünme olayları indirilir (`data/history/<HISSE>.json` ve `data/splits.json`).
* **`D` Bölünme İşaretleri & Yüzer Tooltip:** Bölünme yaşanan aylarda grafikte altta **`D`** dairesi, üstte oran rozeti görünür. Rozet üzerine gelindiğinde grafiği kaydırmayan yüzer tooltip içinde **Tarih**, **Oran**, **Ham Öncesi → Teorik Sonrası Fiyat** ve **Önceki → Sonraki Adet** bilgileri sunulur.
* **Çift Kayıt Korumalı Manuel Onay:** Portföyde işlenmemiş bölünmeler için grafiğin altında **Bedelsiz Ekle (0 TL)**, **Bedelli Ekle** veya **Yoksay** onay kartı çıkar.

### 6. Hisse Takip Listem (Watchlist) & Çoklu Kıyaslama Grafiği
* **İzleme & Hedef Alım Alarmı:** Hedef alım fiyatının altına inen hisselerde **`ALIM BÖLGESİNDE`**, portföyde de bulunanlarda **`PORTFÖYDE`** rozeti görünür; **Al** butonuyla hisse kodu ve güncel fiyat hazır dolu şekilde Yeni İşlem modalı açılır.
* **5 Yıllık Önbellekli Takip Grafiği:** İlk açılışta 1 kez 5 yıllık günlük kapanış verisi `data/watchlist_history/<HISSE>.json` içine kaydedilir; `1A / 3A / 6A / Yılbaşı / 1Y / 3Y / 5Y` dönemleri ve `Günlük / 4 Günlük / Haftalık / 10 Günlük / Aylık` çözünürlükler tamamen yerelden çizilir.
* **Çoklu Kıyaslama & TÜİK Enflasyon Editörü:** Hisse rozetini aç/kapa dahil `USD`, `Altın (AU)`, `BIST100 (XU100)` ve `data/inflation.json` içindeki TCMB/TÜİK aylık verilerine dayalı **Enflasyon (ENF)** kıyaslaması yapılır.

### 7. Koyu / Açık Tema ve Opsiyonel Gemini AI
* Varsayılan göz dostu **Koyu Tema** ve sağ üstten tek tıkla **Açık Tema** geçişi.
* İstenirse `.env.local` dosyasına `GEMINI_API_KEY` eklenerek yapay zeka destekli risk/sektör analizi alınabilir *(zorunlu değildir)*.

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

### Üretim Derlemesi (Opsiyonel)
```powershell
npm run lint      # TypeScript tip kontrolü
npm run build     # Üretim paketini (dist/) oluşturur
npm run preview   # Derlenen paketi yerelde çalıştırır (http://localhost:4173)
```

---

## Diğer Ekran Görüntüleri

### Hisse Takip Listem (Watchlist) ve Çoklu Kıyaslama Grafiği
![Hisse Takip Listem ve Kıyaslama Grafiği](./docs/screen-takip-listesi.png)

### Hisse Detay Analizi, FIFO Ortalama Maliyet ve Bölünme (`D`) İşaretleri
![Hisse Detay Analizi ve Bölünmeler](./docs/screen-hisse-detay.png)

---

## Lisans

Bu proje [MIT Lisansı](./LICENSE) ile yayınlanmıştır.
