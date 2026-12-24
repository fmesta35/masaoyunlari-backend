# Restaurant Rush 3D — site kopyası

Kaynak proje ayrı bir depoda (React + three.js, tek dosyalık derleme). Buradaki
`oyun.html` o projenin `dist/restaurant_rush_3d_v3.html` çıktısının kopyasıdır.

## Güncelleme

1. Yeni derlemeyi `tools/oyun-kaynaklari/restoran/oyun.html` olarak kopyalayın.
2. `node tools/restoran-derle.js` → `assets/oyunlar/tek-restoran.html` yazılır
   (köprüler: `kopru-bas.html` başa, `kopru-son.html` sona eklenir).
3. `js/tek-kisilik-online.js` içindeki `SURUM` değerini yükseltin, sonra `node tools/surum-damgasi.js` çalıştırın.
   Oyun `tek-restoran.html?v=SURUM` adresinden açılır; etiket aynı kalırsa önceden oynayanlar bir süre eski oyunu görür.
4. `node test/restoran.test.js` geçmeli.
5. Yöncü'ye üç dosya yüklenir: `assets/oyunlar/tek-restoran.html`, `js/tek-kisilik-online.js`, `index.html`.

## Köprü

- Özet: oyun `window.__rrOzet()` kancasıyla durum / skor (gelir) / bölüm / kalan süre verir;
  `kopru-son.html` bunu saniyede bir siteye yollar (izleyiciler görür).
- Tam ekran: ana menüde düğme yoktur (kullanıcı isteği); telefondaki önerinin "Tam Ekran" düğmesi çerçeve içinde tam ekran istemez; siteye
  `{t:'tamekran'}` yollar, site `toggleFullscreen()` çalıştırır. Android uygulamasında bu,
  telefonu yataya döndürür ve sistem çubuklarını gizler.

## Telefon / Play uygulaması

- Kamera ekran oranına göre geri çekilir; dar (dikey) ekranda da bütün restoran görünür.
- Kısa/dar ekranda gösterge, menü ve brifing sıkışık düzene geçer; menü kaydırılabilir.
- Telefonda oyun sırasında kapatılabilir bir öneri çıkar (oyunu durdurmaz): dikeyde "yan çevir veya tam ekranda oyna",
  yatayda "tam ekranda oyna"; düğmesi tam ekranı açar. Site zaten tam ekrandaysa çıkmaz
  (`js/tek-kisilik-online.js` durumu `{t:'tamekran', on}` iletisiyle çerçeveye bildirir).
- Hedef, kombo, süre ve kalp göstergeleri alttadır; yatay telefonda yakınlaştırma düğmeleri jiroskopun altına geçer.
- Sürükleyip oturtma pointer olaylarıyla çalışır: fare ve parmak aynıdır.
- Renk kombosu Diner Dash usulüdür: masa tura kendi rengiyle başlar, uyan müşteri 2x alır; aynı sandalyeye yine aynı renk
  oturursa 3x, 4x olur, başka renk sandalyeyi boyar ve 1x'e döndürür. Masa etiketindeki noktalar bunu gösterir.
- Etiketler de tıklanır: masa numarası, kalpler, HESAP ve istek baloncukları masaya, yemek etiketi yemeğe, leke etiketi
  temizliğe gönderir; kuyruk baloncuğundan grup tutulup sürüklenir. Etiketin biraz yanına basmak da sayılır.
- Yatay telefonda tam ekran önerisi 10 saniye sonra kendiliğinden kapanır (arka masaların etiketlerini örtmesin).
- Kayıt tarayıcının localStorage'ındadır (WebView'de DOM storage açık).
