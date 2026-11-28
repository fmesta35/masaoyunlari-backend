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
