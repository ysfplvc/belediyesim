# 3D Çöp Kamyonu & Yol Süpürme Simülasyonu — Geliştirme Planı

Bu plan, oyunu mevcut görünümünden **PC sınıfı, yüksek gerçekçilikli ve sinematik** (Whitepass 4×4 kalitesine yakın) bir 3D simülasyona yükseltmek için 4 aşamalı yol haritasını tanımlar.

---

## Faz 1 — Işık, Atmosfer, Post-Processing, Sinematik Kamera & PC HUD
- **Ortam Yansımaları (EnvMap):** `PMREMGenerator` ile gökyüzünden prosedürel ortam yansıması üreterek kamyon boyası, camlar, krom pistonlar ve ıslak/cilalı yüzeylerde gerçekçi yansımalar.
- **Sıcak/Soğuk Aydınlatma & Atmosferik Sis:** Güneş ışığı ile gölge arasında doğal renk kontrastı, ufukta katmanlı aerial perspective sisi, yumuşak `PCFSoftShadowMap` (`2048×2048`).
- **Post-Processing:** Hafif `ACES Filmic` + seçici `UnrealBloomPass` (farlar, stop lambaları, dönen amber tepe lambası, gece vitrin ve pencere ışıkları için yumuşak parlama).
- **Sinematik Dış Kamera:** Yüksek/dik mobil kamera yerine daha alçak, geniş açılı ve kamyonun ölçeğini/ufuk derinliğini hissettiren takip kamerası.
- **Temiz PC HUD:**
  - Sol altta **dairesel radar mini harita**
  - Sağ altta şık **analog hız/devir kadranı**
  - Üst ortada minimal **pusula** (`K / KD / D / GD / G / GB / B / KB`)
  - Alt ortada tek satır **ikon araç çubuğu** (`D/R` Vites, Far, Dörtlü, Tepe Lambası, Süpür/Topla, Kamera, Zaman, Trafik, Korna)
  - Dev mobil `◀ ▶ / FREN / GAZ` pedallarını yalnızca mobilde veya isteğe bağlı butonla gösterme
- **3D Hedef İşaretçisi (Waypoint):** Dünyanın içinde bir sonraki dolu konteynerin veya döküm sahasının üzerinde mesafe gösteren yüzen işaretçi (ör. `67 m`).

---

## Faz 2 — Yüksek Çözünürlüklü PBR Dokular, Gerçekçi Ağaçlar & Zemin Detayı
- **Doğal Bitki Örtüsü:** Düz koni/küre ağaçların kaldırılması; yerine dallı gövde ve **alfa-kesimli (alpha-cutout) yaprak / çam iğnesi kartlarından** oluşan organik ağaçlar.
- **Yüksek Detaylı Prosedürel PBR Zemin:** Asfalt, lastik izleri, çatlak/aşınma yamaları, kaldırım taşları, bordür, drenaj mazgalları, çim dokusu, yol kenarı ot öbekleri, çalılar ve taşlar (`map + normalMap/bumpMap + roughnessMap + AO`).
- **Dağlık Vadi Arazisi:** Düz kahverengi eğimler yerine katmanlı kaya/orman dokulu, sivri/engebeli ufuk dağları ve uzaklık sisi geçişi.
- **Zemin Temas Gölgeleri (Contact Shadows):** Kamyon, konteynerler, park etmiş araçlar ve yayaların altında gerçekçi koyu temas gölgesi.

---

## Faz 3 — Gerçekçi Bina Mimarisi, Trafik & Yüksek Detaylı Blender Kokpit
- **Mimari Derinlik:** Binalara 3D pencere girintileri/pervazları, korkuluklu balkonlar, zemin kat dükkan tenteleri, iç derinlikli vitrinler, klimalar, yağmur olukları, kiremit/parapet çatı dokusu ve sokak mobilyaları (bank, çöp sepeti, duba, tabela).
- **Blender Yüksek Detaylı Kokpit:**
  - Dikişli/dokulu gerçekçi torpido ve konsol tuşları
  - Çift yuvarlak analog hız/devir kadranı + ortada canlı **mini-GPS navigasyon ekranı**
  - Dönen detaylı direksiyon simidi ve silecek animasyonu
  - **Çalışan yan aynalar ve iç dikiz aynası** (render-to-texture / gerçek ayna görünümü)
- **Trafik & Araç Detayı:** Kutu görünümlü AI araçların aerodinamik mid-poly modellere (sedan, SUV, panelvan) yükseltilmesi; Blender çöp kamyonu ve yol süpürme aracına hafif kir/aşınma (`roughness`/`AO`) ve far içi detay eklenmesi.

---

## Faz 4 — Ses & Oyun Hissi (Juice)
- **Gerçekçi Ses Altyapısı:** Ağır dizel motor, turbo, havalı fren, korna, hidrolik pompa, metal kilit ve gürültülü çöp dökülme seslerinin gerçekçi katmanlarla (veya kullanıcı onaylarsa yerel CC0 `.wav/.mp3` kayıtlarıyla) güçlendirilmesi.
- **Fizik & Efekt Cilası:** Tekerlek altı toz/su buharı, egzoz dumanı, süspansiyon esnemesi, farların gece ıslak/kuru asfalta gerçekçi yansıması.

---

## Açık Kararlar (Kullanıcı Onayı Bekleyenler)
1. **Ses dosyaları:** Yerel ücretsiz/CC0 gerçek `.wav/.mp3` kayıtları mı kullanılsın, yoksa tamamen kodla (Web Audio) mı devam edilsin?
2. **Mobil kontroller:** PC oynanışında dev `◀ ▶ / FREN / GAZ` butonları gizlenip sadece ikonlu PC HUD'u mu kullanılsın?
3. **Başlangıç fazı:** Önerilen sıra **Faz 1 → Faz 2 → Faz 3 → Faz 4**.
