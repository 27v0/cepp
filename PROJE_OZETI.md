# 🧭 CEPP (/tʃep/) — Kapsamlı Proje Özeti ve Teknik Rapor

> **"İnternetsiz Alanlarda Hayat Kurtaran Hibrit Yapay Zekalı Cep Rehberi"**  
> **Yarışma:** #BuildHybridAI (Firebase AI Logic Hackathon 2026)  
> **Canlı Yayında:** [https://cepp.com.tr](https://cepp.com.tr) & [https://cepp-hybrid-ai.web.app](https://cepp-hybrid-ai.web.app)  
> **Alan Adı:** METUnic tescilli (`cepp.com.tr`), Google Firebase Hosting üzerinde barındırılıyor.

---

## 1. Yönetici Özeti ve Marka Kimliği

### İsmin Anlamı ve Çıkış Hikayesi
- **İsim:** **Cepp** (`/tʃep/`)
- **Etimoloji:** Türkçe **"cep"** + İngilizce **"app"** kelimelerinin birleşimi; İngilizce "app" gibi ancak başındaki "c" harfi "ç" sesiyle okunur.
- **Problem Tanımı ("Ölü Bölge Paradoksu"):** Gezginler Kapadokya'nın volkanik vadilerini, Ihlara Kanyonu'nu veya yerin 85 metre altındaki Derinkuyu/Kaymaklı yeraltı şehirlerini gezerken hücresel kapsama alanı tamamen kaybolur. Gezginin yerel tarihe, rota yönlendirmesine, acil tıbbi yardıma ve çeviriye en çok ihtiyaç duyduğu an, tam da internetin koptuğu andır.
- **Çözüm:** **Firebase AI Logic** kullanılarak geliştirilen **Hibrit Yapay Zeka Mimarisi**. Bulutun gücünü cihazın çevrimdışı çalışma yeteneğiyle birleştiren modern PWA rehber uygulaması.

---

## 2. Mimari ve Hibrit Yapay Zeka Çalışma Prensibi

```
                                  🌐 ÇEVRİMİÇİ (Otel / Şehir Merkezi)
                                                │
                                                ▼
                         ┌──────────────────────────────────────────────┐
                         │      Cloud Gemini 3.5 Flash / Flash-Lite     │
                         │   - Şehir/Bölge Paketi Oluşturma (JSON)      │
                         │   - Güncel Şehir Nabzı (Google Search Ground)│
                         │   - Döviz Kuru Ön Belleğe Alma (FX)          │
                         └──────────────────────┬───────────────────────┘
                                                │ PWA ile Cihaza İndirilir
                                                ▼
                         ┌──────────────────────────────────────────────┐
                         │          IndexedDB Yerel Depolama            │
                         │   (Rehber Verisi, Rotalar, Koordinatlar)     │
                         └──────────────────────┬───────────────────────┘
                                                │
               ═════════════════════════════════╪═════════════════════════════════
                                                │ SİNYAL KESİLDİ (Vadiler / Mağaralar)
                                                ▼
                                    📵 SIFIR ÇEKİM / ÖLÜ BÖLGE
                                                │
                         ┌──────────────────────┴───────────────────────┐
                         │                                              │
                         ▼                                              ▼
       ┌───────────────────────────────────┐          ┌───────────────────────────────────┐
       │   Cihaz İçi Gemini Nano (Prompt)  │          │   Yerel Eşleme & Heuristic Motor  │
       │   - Çevrimdışı Soru-Cevap (Guide) │          │   - Çevrimdışı GPS Pusula Radarı  │
       │   - 180° Yüz Yüze Canlı Çeviri   │          │   - Sıfır-Sinyal Uydu SMS İmdat   │
       │   - Dinamik Rota Hesaplama        │          │   - Çevrimdışı Sözlük ve Sesler   │
       └─────────────────┬─────────────────┘          └─────────────────┬─────────────────┘
                         │                                              │
                         └──────────────────────┬───────────────────────┘
                                                │
                               Mağara içi fresk/yazıt fotoğrafları çekilir
                                                ▼
                         ┌──────────────────────────────────────────────┐
                         │      IndexedDB Fotoğraf Senkron Kuyruğu      │
                         └──────────────────────┬───────────────────────┘
                                                │
               ═════════════════════════════════╪═════════════════════════════════
                                                │ SİNYAL GERİ GELDİ
                                                ▼
                                  🌐 YENİDEN ÇEVRİMİÇİ
                                                │
                         ┌──────────────────────┴───────────────────────┐
                         │    Cloud Gemini 3.5 Flash Multimodal         │
                         │    - Çekilen kaya resimlerini analiz eder    │
                         │    - Tarihi kitabeleri çözer ve açıklar      │
                         └──────────────────────────────────────────────┘
```

### Firebase AI Logic Çıkarım Modları (Inference Modes)
1. **`InferenceMode.PREFER_ON_DEVICE`:** İlk olarak tarayıcıdaki Chrome Gemini Nano modelini dener. Model yoksa veya henüz iniyorsa şeffaf biçimde bulut modeline yönlendirir.
2. **`InferenceMode.ONLY_ON_DEVICE`:** Vadi ve yeraltı modunda çalışır; asla ağ isteği atmaz, tamamen cihaz içi CPU/GPU gücünü kullanır.
3. **`InferenceMode.ONLY_IN_CLOUD`:** Yeni bir bölge paketi oluşturulurken, canlı şehir nabzı taranırken veya internete dönüldüğünde fotoğraflar çözümlenirken kullanılır.

---

## 3. Sekmeler ve Temel Özellikler (Airbnb Tasarım Dili)

### 🌟 Durum Çubuğu ve Ölü Bölge Simülatörü (Header)
- **Kayan Rota Hapı (Destination Pill):** Aktif bölgeyi seçme veya saniyeler içinde Gemini ile yepyeni bir dünya şehri/bölgesi paketi indirme.
- **Yapay Zeka Durum Rozeti:** Anlık olarak hangi motorun çalıştığını gösterir: `Gemini Nano (Cihaz İçi)`, `Cloud Gemini 3.5`, veya `Çevrimdışı Saha Paketi`.
- **Ölü Bölge Simülatörü Düğmesi:** Jüri ve kullanıcıların internet kablosunu çekmeden tek tıkla cihazın sıfır internetteki davranışını test edebilmesini sağlar.

### 1. 🗺️ Keşfet (Explore Tab)
- **Kapak Tablosu & Selçuklu Pusulası Logosu:** Kapadokya'nın gerçek yağlı boya tablosu ve gökyüzü dokusundan kesilerek üretilen altıgen amblem.
- **Akıllı Rota Oluşturucu:** Süre (2 Saat, Yarım Gün, Tam Gün) ve Ruh Hali (Tarihi, Doğa & Yürüyüş, Fotoğrafçılık, Kolay Yürüyüş) seçildiğinde hibrit yapay zeka tarafından özel rota üretilir; güzergahtaki sinyalsiz kör noktalar uyarı olarak verilir.
- **Önemli Noktalar ve Parkurlar:** Yeraltı şehirleri, vadiler, panoramik seyir tepeleri ve zorluk dereceleri.

### 2. 📍 Harita ve Çevrimdışı GPS Radarı (Map Tab)
- **Çevrimiçi Mod:** OpenStreetMap tabanlı özel yuvarlak Airbnb tarzı harita pinleri ve popup kartları.
- **Çevrimdışı Mod (GPS Radarı):** Harita karoları indirilemediğinde otomatik olarak devreye girer. Cihazın yerel GPS donanımından yararlanarak en yakın tarihi noktalara olan mesafeyi metre/kilometre cinsinden ve yön açısını (Kuzey, Kuzeydoğu vb.) pusula mantığıyla canlı hesaplar.

### 3. 💬 Rehber (Guide Tab)
- **Kişisel Tur Rehberi:** Türkçe ve İngilizce tüm soruları yanıtlar (Örn: *"Derinkuyu'daki havalandırma bacaları nasıl çalışır?"*).
- **Tek Satırlık Shimmer Göstergesi (`HybridThinkingIndicator`):** Düşünme esnasında saniye sayacıyla birlikte minimalist bir parıltı animasyonu gösterir; cevabın Gemini Nano'dan mı yoksa buluttan mı üretildiğini belirtir.
- **Akıllı Hızlı Sorular:** Tek dokunuşla hazır sorular yöneltilebilir.

### 4. 🗣️ Konuşma Kılavuzu ve 180° Yüz Yüze Çevirmen (Translate Tab)
- **Çevrimdışı Konuşma Kılavuzu:** Acil durum, yeme-içme, pazarlık ve yön sorma gibi kritik kategorilerde sesli okuma (`Web Speech Synthesis`) destekli hazır kartlar.
- **180° Ters Yüz Yüze Masa Çevirmeni:** Telefon bir masaya düz konulduğunda üst yarısı karşıdaki yerel esnafa göre baş aşağı döner, alt yarısı gezgine dönük kalır.
- **"Yerliye Göster" Kartı:** Gürültülü çarşılarda veya yaşlı esnafla iletişimde yazıyı ekranı kaplayacak büyüklükte gösteren yüksek kontrastlı mod.

### 5. 🧰 Araçlar ve Güvenlik Merkezi (Tools Tab)
- **Canlı Şehir Nabzı:** Google Search Grounding destekli Cloud Gemini ile o anki hava durumu, yerel etkinlikler ve uyarılar (çevrimdışı için önbelleğe alınır).
- **Çevrimdışı Döviz Çevirici:** TL, Dolar, Euro ve Sterlin kurlarını internet olmadan son bilinen kurlarla anında hesaplar.
- **Sıfır-Sinyal Uydu/SMS İmdat Butonu:** İnternet yokken cihazın GPS enlem/boylamını okur, Google Haritalar formatında acil yardım SMS metni hazırlar ve tek tuşla 2G şebekesinden veya uydu mesajlaşmasından gönderilmek üzere panoya kopyalar.

### 6. 📸 Çevrimdışı Günlük ve Multimodal Senkronizasyon (Journal Tab)
- İnternetsiz mağara içlerinde çekilen fresk, yazıt veya kaya fotoğraflarını IndexedDB kuyruğuna ekler.
- Sinyal geri geldiğinde Cloud Gemini 3.5 Flash Multimodal ile fotoğrafları otomatik analiz eder ve tarihi anlamlarını çözer.

---

## 4. Güvenlik, Altyapı ve Dağıtım

| Bileşen | Detay |
| :--- | :--- |
| **Ön Yüz** | React 19, TypeScript, Tailwind CSS v4, Vite 6, PWA Service Worker |
| **Firebase App Check** | Google Cloud Fraud Defense / reCAPTCHA Enterprise (`ReCaptchaEnterpriseProvider`) |
| **Geliştirici İzinleri** | Konsola tanımlı benzersiz Debug Token'lar ile yetkilendirilmiş güvenli geliştirme |
| **Hosting** | Firebase Hosting (`cepp-hybrid-ai.web.app`) |
| **Özel Alan Adı** | METUnic tescilli `cepp.com.tr` (A: `199.36.158.100`, TXT: `hosting-site=cepp-hybrid-ai`) |
| **SSL Sertifikası** | Google Trust Services / Let's Encrypt otomatik SSL provizyonu |
| **Lisans** | Apache License 2.0 (Açık Kaynak Kodlu) |

---

## 5. Proje Dosya Dizini

```
build-hybrid-ai/
├── README.md                      # Proje giriş ve çalıştırma dokümanı
├── PROJECT_OVERVIEW.md            # Hackathon İngilizce teknik raporu
├── PROJE_OZETI.md                 # Kapsamlı Türkçe proje özeti
├── LICENSE                        # Apache 2.0 lisansı
├── firebase.json                  # Firebase Hosting yapılandırması
├── .firebaserc                    # Firebase proje ID'si (cepp-hybrid-ai)
└── web/
    ├── index.html                 # PWA kabuğu ve font tanımları
    ├── vite.config.ts             # Vite, Tailwind ve PWA ayarları
    ├── public/
    │   ├── images/                # Kapak tablosu ve logo gökyüzü dokusu
    │   ├── icons/                 # 192x192 ve 512x512 PWA ikonları
    │   └── manifest.webmanifest   # PWA manifestosu
    └── src/
        ├── App.tsx                # 5 sekmeli ana yönlendirici ve ölü bölge durumu
        ├── types/cepp.ts          # TypeScript arayüz ve tip tanımları
        ├── services/
        │   ├── firebase.ts        # Firebase başlatma ve App Check entegrasyonu
        │   ├── hybridAI.ts        # Hibrit çıkarım motoru ve model yönlendirmesi
        │   └── storage.ts         # IndexedDB çevrimdışı önbellek ve kuyruk yönetimi
        ├── data/cappadociaPack.ts # Kapadokya çevrimdışı saha paketi tohum verisi
        └── components/            # Tüm sekmeler, arayüz bileşenleri ve logolar
```

---

## 6. Devpost Başvuru Kontrol Listesi

- [x] **Firebase AI Logic Hibrit Çıkarım:** `PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, `ONLY_IN_CLOUD` modları aktif.
- [x] **Cihaz İçi Gemini Nano Entegrasyonu:** Chrome Prompt API üzerinden 100% internet bağımsız çalışma.
- [x] **Bulut Gemini 3.5 Modelleri:** Paket oluşturma, şehir nabzı ve multimodal fotoğraf analizinde aktif.
- [x] **Firebase App Check:** reCAPTCHA Enterprise ile sahte API isteklerine karşı koruma devrede.
- [x] **PWA ve Çevrimdışı Çalışma:** Servis işçisi ve IndexedDB ile çevrimdışı tam işlevsellik.
- [x] **Özel Alan Adı:** `cepp.com.tr` üzerinde canlı yayın.
- [x] **Açık Kaynak:** Apache 2.0 lisansı ile GitHub paylaşımına hazır.
