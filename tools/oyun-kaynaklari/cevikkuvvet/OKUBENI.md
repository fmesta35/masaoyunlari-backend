# Çevik Kuvvet — kaynak dosyalar

| Dosya | Ne |
|---|---|
| `orijinal.html` | Kullanıcının verdiği özgün oyun (riot-control-simulator-development/index.html), dokunulmadan saklanır. |
| `oyun.html` | Siteye uyarlanmış oyun — tek başına da açılıp oynanır. **Değişiklikler buraya yapılır.** |
| `kopru-bas.html` | Site köprüsü (baş): ses anahtarı, izleyici için kare yakalama (TEK-KOPRU-BAS), uzun basma kilidi. AYLA ile aynı. |
| `kopru-son.html` | Site köprüsü (son): TEK-KOPRU-SON, `cevikkuvvet` okuyucusu `window.__ckOzet()` özetini masaya yollar. |

Site dosyası `assets/oyunlar/tek-cevikkuvvet.html` ELLE düzenlenmez:

```
node tools/cevikkuvvet-derle.js      # oyun.html + köprüler → assets/oyunlar/tek-cevikkuvvet.html
node tools/kapak-cevikkuvvet.js      # kapak: assets/covers/cevikkuvvet.jpg (oyunun kendi sahnesinden)
node test/cevikkuvvet.test.js        # 3 zorluk × 15 bölüm, haritalar, özellikler, destek, ilerleme
```

## Özgüne eklenenler
- **Zorluk + kampanya:** Kolay / Orta / Zor × 15 bölüm (`DIFF`, `CAMPAIGN`, `levelParams`). Kolay 1. bölüm özgün "Barışçıl Gösteri"nin birebir aynısıdır.
- **7 harita (kurgusal adlar):** Belediye Kavşağı (özgün), İskele Meydanı, Çarşı Yokuşu, Plaza Bulvarı, Valilik Meydanı, Kordon Boyu, Stadyum Çıkışı (`MAPS`).
- **Polis:** bariyer (3), TOMA (5), takviye ekip (7), gözetleme kulesi (9), zırhlı araç (11), ses topu (13).
- **Gösterici:** provokatör + sapan (2), molotof (4), barikat (6), havai fişek (8), yanan lastik (10), silahlı provokatör (12), takviye dalgası (14).
- **Bonus:** destek çağrısı (takviye ekip, ikmal, sağlık, helikopter; R / DESTEK), ikmal sandığı; zor bölümlerde daha çok hak.
- **Bağlılık:** bölüm başına 3 yıldız, rütbe (Polis Memuru → Emniyet Genel Müdürü), kayıt `localStorage['cevikkuvvet-v1']`.
- **Mobil:** dokunmatik düğmeler panellerin üstüne kendiliğinden yerleşir; DESTEK düğmesi; dar ve alçak ekran düzenleri.
- Test kancası: `window.__ck`.

## Klavye kısayolları
1–9 özgün emirler (değişmedi) · `0` takviye · `B` bariyer · `K` kule · `T` TOMA · `Z` zırhlı · `G` ses topu ·
`R` destek paneli (içinde `1`–`4`) · doğrudan destek `C` ekip · `İ` ikmal · `Y` sağlık · `H` helikopter.
Harfler tuşun yazdığı karakterle eşleşir (Türkçe Q/F); WASD, Q, E, X, M, P, Boşluk, Tab'ın fiziksel yerleri hiç etkilenmez.
Sağ tık menüsü: basılı tut-bırak ya da hızlı tıkla-seç; bırakma kaçarsa menü tıkla-seç kipine geçer (takılmaz).
