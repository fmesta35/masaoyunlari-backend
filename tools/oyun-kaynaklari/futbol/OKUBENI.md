# Futbol 3D — kaynak dosyalar

Site dosyası `assets/oyunlar/tek-futbol.html` buradan üretilir:

```
node tools/futbol-derle.js            # yazar
node tools/futbol-derle.js --denetle  # güncel mi (test)
node tools/kapak-futbol.js            # assets/covers/futbol.jpg (playwright + Chrome)
```

| Dosya | Görev |
|---|---|
| `orijinal.html` | Kullanıcının verdiği "Apex Pitch 3D" (dokunulmaz, karşılaştırma için) |
| `motor.js` | Maç motoru: top fiziği, yönlü şut/pas, ofsayt, faul/frikik/penaltı, kartlar, hakem hatası, 3 değişiklik, diziliş, oyun stilleri, yapay zekâ. three.js'e bağlı değil; `test/futbol-motor.test.js` |
| `yorum.js` | Spiker: olay → Türkçe/İngilizce cümle + tarayıcı seslendirmesi; `test/futbol-yorum.test.js` |
| `sahne.js` | three.js r160 sahnesi (stadyum, seyirci, oyuncular, kamera) |
| `oyun.html` | Arayüz, girdi (klavye/gamepad/dokunmatik), ses, döngü |
| `kopru-bas.html`, `kopru-son.html` | Diğer tek kişilik oyunlarla aynı site köprüsü |

## Hazır modeller ve lisanslar

- `assets/oyunlar/futbol/oyuncu.glb` — Mixamo **X Bot** karakteri ve animasyonları
  (three.js örnek deposundaki `examples/models/gltf/Xbot.glb`), `gltfpack -si 0.15 -kn`
  ile ~7 bin üçgene sadeleştirildi. Mixamo karakterleri ve animasyonları kişisel ve ticari
  projelerde (oyunlar dahil) telifsiz kullanılabilir; modelin ayrı bir dosya olarak
  dağıtılması amaçlanmaz.
- `assets/oyunlar/futbol/agac.glb` — Pascal Editor (`editor-main/apps/editor/public/items/tree`,
  MIT lisansı, © 2026 Pascal Group Inc.).
- three.js r160 ve eklentileri (`GLTFLoader`, `SkeletonUtils`) — MIT, `assets/oyunlar/vendor/`.

Kulüp ve oyuncu adları kurgusaldır (gerçek kulüp/oyuncu adı kullanılmaz).

## Kullanıcı isteğinden (28.11) gelen kurallar

- Şut/pas **basılan yöne** (yoksa bakış yönüne); kaleye/rakip sahaya otomatik yönlendirme yok.
- Ofsayt, faul, frikik, ceza sahasında faul → penaltı, sarı/kırmızı kart, sözlü uyarı,
  hakemin hatalı kararı ve seyircinin tepkisi.
- Maç başına 3 değişiklik, değiştirilebilir/özel diziliş, oyun stilleri (dengeli, kontra atak,
  tam savunma, tam hücum, top kontrolü, yüksek pres, otobüsü çek).
- Seyirci gol/kaçan pozisyon/hakem hatasında tepki verir (görüntü + ses).
- "GREAT SAVE" türü uyarılar sahanın üstüne değil, skor çubuğunun altındaki şeride.
- Kamera yakın tribüne girmez; top alt yan çizgideyken de ekranda kalır.
- Mobil: joystick + düğmeler, dikey ekranda kale arkası kamera.

## Çevrimiçi maç ve canlı spiker (kullanıcı isteği 28.11)

> "1 kişilik masada oynarsa CPU ile oynar, 2 kişilik masalarda online eşleşme
> için beklenir. Şimdilik 5 tane 1 kişilik, 5 tane 2 kişilik masa; kurucu
> panelinde düzenlenebilsin. Spiker pozisyonlara göre gaz verici, canlı olsun."

- Futbol 3D artık **Popüler Oyunlar**'da (tek kişilik bölümünde değil). Sunucu ve
  istemci bunu "karma oyun" diye bilir (`KARMA_OYUNLAR = ['futbol']`).
- **1 kişilik masa** → tek kişilik akış (`js/tek-kisilik-online.js`): oyun tarayıcıda,
  CPU'ya karşı; izleyici özet ve ekran karesi görür.
- **2 kişilik masa** → çevrimiçi (`js/futbol-online.js`): maçı SUNUCU oynatır
  (`server.js` FUTBOL bölümü, aynı `motor.js`, 60 Hz; 20 Hz kare). Ekran aynı dosyadır:
  `assets/oyunlar/tek-futbol.html?online=1` — sunucu karelerini `motor.js → AG`
  ile uygular ve yumuşatır, girdiyi ~30 Hz yollar.
  - Akış: iki oyuncu "Hazırım" → iki ekran da yüklenince 20 sn **takım seçimi**
    (kulüp, diziliş, stil; ikisi de hazırsa hemen) → maç → 8 sn devre arası → maç sonu
    (sitenin ortak sonuç/rövanş katmanı). Maç duraklatılamaz; ayrılan kaybeder.
  - Her oyuncu kendi takımını yönetir; taktik/değişiklik komutları sunucuda doğrulanır.
- Hazır masalar: 3001–3005 CPU'ya karşı, 3006–3010 çevrimiçi (6 dk). Kurucu panelinde
  her satırda **KİŞİ / MOD** (1 CPU · 2 Online) ve **MAÇ (DK)** (2–20) seçilir; eski
  "6 tek kişilik" kayıtlı düzen ilk açılışta 5+5 düzene geçer.
- **Canlı spiker** (`yorum.js → Spiker.canli`): olayların yanında her karede oyunu izler,
  cümlesini bitirince pozisyona göre yenisini söyler (paslaşma zinciri, top kapma, kontra,
  kanat, ceza sahası, karambol, uzun top, duran top, dakika/skor). Heyecan arttıkça
  cümleler sıklaşır, konuşma hızlanır ve ses incelir. Cihazda o dilde ses yoksa yazıyla
  akar (uyarı gösterilir); tarayıcı ilk dokunuştan önce konuşmaya izin vermezse
  "🎙️ Spikeri başlat" düğmesi çıkar. Sitenin ses anahtarı kapalıysa spiker de susar.
- Testler: `test/futbol-online.test.js` (sunucu akışı), `test/futbol-online-e2e.test.js`
  (gerçek site, iki tarayıcı penceresi), `test/futbol-yorum.test.js` 4–5 (canlı anlatım).
