# BIST100 Hisse & Portföy Takip Uygulaması (`bist100-hisse-takip-portfoy`)

Borsa İstanbul (BIST100) hisseleri için alış/satış işlemlerinizi, ağırlıklı ortalama maliyetinizi, gerçekleşmiş ve gerçekleşmemiş kâr/zarar durumunuzu, sektör dağılımınızı ve tarihsel fiyat grafiklerinizi tamamen yerel bilgisayarınızda takip edebileceğiniz modern **React 19 + TypeScript + Vite** tabanlı bir portföy yönetim uygulamasıdır.

---

## Klasör Yapısı

```text
bist100-hisse-takip-portfoy/
├── public/
│   └── sample_portfolio.json   # İlk kurulumda test için anonim örnek portföy verisi
├── src/
│   ├── components/             # Arayüz bileşenleri (Alış/Satış, Özet, Detay, Yapıştır, AI)
│   ├── data/stocks.ts          # BIST100 hisse kodları ve sektör eşleştirmeleri
│   ├── App.tsx                 # Ana uygulama, Koyu/Açık tema ve canlı fiyat entegrasyonu
│   ├── index.tsx               # React giriş noktası
│   ├── index.css               # TailwindCSS v4 ve Koyu/Açık tema stilleri
│   └── types.ts                # TypeScript veri tipleri
├── index.html                  # Ana HTML şablonu
├── package.json                # Proje bağımlılıkları ve npm scriptleri
├── tsconfig.json               # TypeScript derleme ayarları
├── vite.config.ts              # Vite + Dahili Yahoo Finance BIST100 canlı fiyat proxy'si
├── .env.example                # Opsiyonel Gemini AI anahtarı şablonu
├── .gitignore                  # node_modules, dist, .env* ve yedek dosyalarını dışlar
├── .gitattributes              # Satır sonu (LF/CRLF) ve binary dosya koruması
└── LICENSE                     # MIT Lisansı
```

---

## Öne Çıkan Özellikler

* **Canlı BIST100 Fiyat Çekme (`Canlı Fiyatlar`):** Dahili Vite sunucu middleware'i (`/api/bist-prices`) sayesinde portföyünüzdeki hisselerin güncel fiyatlarını Yahoo Finance (`.IS`) üzerinden CORS hatası olmadan çeker ve kâr/zarar hesaplamasını anlık günceller.
* **Excel'den Toplu İşlem Yapıştırma:** Aracı kurum veya Excel tablolarınızdaki alış/satış satırlarını doğrudan kopyalayıp yapıştırarak yüzlerce işlemi saniyeler içinde içeri aktarabilirsiniz.
* **Koyu / Açık Tema (`Açık / Koyu`):** Göz yormayan Koyu Tema varsayılan olarak gelir; sağ üstteki düğmeyle tek tıkla Açık Temaya geçebilirsiniz.
* **Detaylı Hisse Analizi & Tarihsel Grafik:** Her hisse için lot, ortalama maliyet, güncel değer ve Excel'den yüklenebilen tarihsel fiyat grafikleri sunar.
* **Yerel Gizlilik & JSON Yedekleme:** Tüm portföy verileriniz yalnızca kendi tarayıcınızda (`localStorage`) saklanır; tek tıkla `.json` yedeği indirip geri yükleyebilirsiniz.
* **Opsiyonel Gemini AI Analizi:** İsterseniz `.env.local` dosyasına `GEMINI_API_KEY` ekleyerek portföyünüz için yapay zeka risk/sektör değerlendirmesi alabilirsiniz *(uygulamanın çalışması için zorunlu değildir)*.

---

## Sıfırdan Lokale Kurulum ve Çalıştırma (Adım Adım)

### Adım 1: Gereksinimler
* Bilgisayarınızda **[Node.js (LTS v18 veya üzeri)](https://nodejs.org/)** kurulu olmalıdır.
* Kurulumu doğrulamak için PowerShell veya Terminal'de çalıştırın:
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
Komut çalıştıktan sonra tarayıcınızda şu adresi açın:
👉 **`http://localhost:3000`**

*(İlk açılışta üst menüdeki **`Örnek Portföy`** butonuna basarak 5 hisseli örnek veriyi yükleyebilir, ardından **`Canlı Fiyatlar`** butonunu test edebilirsiniz.)*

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
| `Canlı Fiyatlar` güncellenmiyor | `dist/index.html` dosyası `file:///` üzerinden açılmış veya internet bağlantısı yok. | Uygulamayı `npm run dev` (`http://localhost:3000`) veya `npm run preview` (`http://localhost:4173`) üzerinden açın. |
| `Port 3000 is already in use` | 3000 portu başka bir uygulama tarafından kullanılıyor. | `npx vite --port=3005` komutuyla farklı porttan başlatın. |
| Gemini AI analizinde API anahtarı hatası | `.env.local` içinde `GEMINI_API_KEY` tanımlanmamış. | AI analizini kullanmak istiyorsanız `.env.example` dosyasını `.env.local` olarak kopyalayıp anahtarınızı girin. |

---

## Lisans

Bu proje [MIT Lisansı](./LICENSE) ile yayınlanmıştır.
