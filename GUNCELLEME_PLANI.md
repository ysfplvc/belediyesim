# BelediyeSim — Güncelleme Planı (Orta & Uzun Vade)

Bu belge, `v1.6.0` (ETS 2 tarzı ferah kokpit, koltuk yüksekliği ayarı, yağmurlu/karlı hava, dönüş sinyalleri, benzin istasyonu ve belediye araç park yeri) sonrasında oyuna eklenecek orta ve uzun vadeli özellikleri listeler.

## Orta Vadeli Özellikler

### 1. Trafik Lambaları ve Kurallı Kavşaklar
- Ana kavşaklara gerçek **kırmızı / sarı / yeşil trafik ışıkları** eklenmesi.
- AI trafik araçlarının kırmızı ışıkta beklemesi ve yeşilde hareket etmesi.
- Kırmızı ışık ihlalinde küçük puan cezası bildirimi.

### 2. Vardiya Ekonomisi ve Puan Sistemi
- Toplanan her konteyner, hızlı boşaltma, düzenli sinyal kullanımı ve süpürülen cadde yüzdesi için **puan / belediye bütçesi (TL)** kazanımı.
- Çarpma veya kırmızı ışık ihlallerinde küçük hasar/ceza kesintisi.
- Vardiya sonunda ayrıntılı performans özeti (süre, yakıt tüketimi, hasar, puan).

### 3. Farklı Görev Modları
- **Gece Acil Temizlik:** Gece saatinde yağmurlu/sisli havada öncelikli konteyner vardiyası.
- **Zaman Yarışlı Toplama:** Belirli süre içinde maksimum konteyner toplama.
- **Cadde Süpürme Görevi:** Şehir içi yaprak/atık temizlik yüzdesi (`%0 → %100`) tamamlama görevi.

### 4. Araç Geliştirme / Belediye Garajı
- Park alanında farklı **kasa renk temaları** (belediye yeşili, geri dönüşüm mavisi, turuncu, beyaz).
- Yükseltme seçenekleri: daha yüksek konteyner kapasitesi, daha hızlı hidrolik pres, daha büyük yakıt deposu.

### 5. Gelişmiş Şehir İçi Ses ve Telsiz Ambiyansı
- Merkezden gelen kısa **telsiz bip + görev çağrısı** efekti.
- Hava durumuna ve saat dilimine göre değişen şehir arka plan ambiyansı (uzak trafik, kuş/gece cırcır sesleri).
- Havalı fren dolum sesi ve düşük hava basıncı uyarısı.

### 6. Gerçekçi Kokpit Baş Hareketi ve Kamera Seçenekleri
- Virajda hafif yana yatma, frende hafif öne eğilme (Ayarlar'da aç/kapa).
- Kokpit içinde mouse/dokunmatik sürükleyerek **sağa-sola bakma** (serbest kafa dönüşü).

### 7. Amasya Haritası / 2. Şehir Modu
- Ayrı tutulan `amasya-haritasi` dalının ana menüden seçilebilir **2. şehir haritası** olarak entegre edilmesi.
- Yokuşlu/kıvrımlı yollar, nehir kenarı güzergâhı ve yeni konteyner noktaları.

## Uzun Vadeli Fikirler
- Ön camda gerçek **yağmur damlası shader efekti** ve sileceklerin damlaları temizlemesi.
- Kokpitte animasyonlu **şoför elleri**.
- **Araç yıkama istasyonu** (çamur/kir birikmesi ve yıkanınca parlaması).
- **Liderlik tablosu / kayıtlı vardiya geçmişi** (`localStorage` veya çevrimiçi).
