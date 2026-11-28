# Çevik Kuvvet — Tek Kişilik Oyun Tasarımı

Tarih: 2026-11-28 · Kaynak: `Masaoyunlari.com.tr/riot-control-simulator-development/index.html` (934 satır, tek dosya, 2B izometrik canvas)

## Amaç ve neden
Kullanıcının verdiği "Çevik Kuvvet — Toplumsal Olay Simülatörü" oyunu sitenin **Tek Kişilik Oyunlar** bölümüne (Apex Garage / Gölge Labirenti / AYLA'nın yanına) eklenecek. Hedef: oyuncuyu uzun süre oyunda tutan, seviye atlamalı bir kampanya ("oyuncuyu bağlar tutar, reklam için daha iyi").

## Hedefler
- Mevcut oynanış **birebir** korunur: komutan + 16 kişilik birlik, radyal emir menüsü, kalkan hattı, gözdağı, hücum, biber gazı / uzun gaz / darbe / plastik mermi, gözaltı, moral–isyan–kamuoyu göstergeleri, puan ve yıldız, dokunmatik joystick.
- **Zorluk + kampanya:** Menüde Kolay / Orta / Zor seçilir; her zorlukta **15 bölümlük** kampanya. Her bölüm bir öncekini kazanınca açılır. Bölüm ilerledikçe her zorluk kendi içinde zorlaşır (kalabalık, saldırganlık, mühimmat, süre baskısı).
- **Seviyeyle açılan özellikler** (her yeni özellik ilk göründüğü bölümden önce kısa bir tanıtım kartıyla gelir):
  - Polis: portatif **bariyer** (oyuncu yerleştirir), **TOMA** (su topu aracı), **takviye ekip**, **gözetleme kulesi**, **zırhlı araç** ("tank"; barikat yıkar, molotofa dayanıklı), **ses topu** (orantısız güç sayılmayan alan etkisi).
  - Göstericiler: **provokatör** (gizli saldırgan), **sapan**, **molotof** (artan oranda), **barikat** (çöp konteyneri / lastik — polisi keser), **yanan lastik barikatı**, **havai fişek** (uzun menzil, alan hasarı), **silahlı provokatör** (uzaktan polise ateş eder; gözaltısı büyük bonus), **takviye dalgaları** (bölüm ortasında yeni kalabalık).
- **Haritalar (kurgusal, gerçek yerleri ANDIRAN adlar):** 7 harita, bölümlere dağıtılır:
  1. **Belediye Kavşağı** — özgün harita, aynen.
  2. **İskele Meydanı** — bir yanı deniz ve vapur iskelesi (Kadıköy havası).
  3. **Çarşı Yokuşu** — dar, dükkânlı çarşı sokakları (Beşiktaş çarşı havası).
  4. **Plaza Bulvarı** — gökdelenler, metro girişi, geniş bulvar (Mecidiyeköy/Levent havası).
  5. **Valilik Meydanı** — resmî binalar, geniş meydan (Ankara Kızılay havası).
  6. **Kordon Boyu** — palmiyeli sahil, saat kulesi (İzmir Kordon havası).
  7. **Stadyum Çıkışı** — maç sonrası taraftar olayları, stat duvarı.
- **Bonus destek (kullanıcı eki):** Zorlu bölümlerde oyuncu sınırlı sayıda **destek çağrısı** yapabilir: takviye ekip, mühimmat ikmali, sağlık ekibi (yaralı memurları ayağa kaldırır), helikopter projektörü (geçici korku alanı). Çağrı hakkı Zor'da ve ileri bölümlerde artar; ayrıca arada haritaya **ikmal sandığı** düşer, komutan üstünden geçince bonus alır.
- **Mobil öncelik (kullanıcı eki):** Bütün yeni özellikler dokunmatikte tam oynanır: DESTEK düğmesi, yerleştirme (bariyer/kule) için dokun-bırak, araç komutu için dokun-hedef; bölüm seçme ızgarası ve tanıtım kartları dar ekranda kaydırılabilir, düğmeler en az 44 px; dikey ekranda HUD sıkışmaz.
- **Bağlılık:** bölüm başına 3 yıldız, zorluk başına ilerleme kaydı (localStorage), toplam yıldıza göre **rütbe** (Komiser Yardımcısı → Emniyet Müdürü), bölüm seçme ızgarası (kilitli / açık / yıldızlar).
- Site entegrasyonu AYLA ile aynı: iframe + ses anahtarı + izleyiciye canlı kare/özet köprüsü.
- Kurucu panelinde diğer tek kişilik oyunlar gibi **+Masa / −Masa / Görünür / Düzenle**; varsayılan 6 masa, numaralar **2951–3000**.

## Hedef olmayanlar
- Sunucuda oyun kuralı yok (tek kişilik oyunlar istemcide çalışır; sunucu yalnız oturum/özet/kare).
- Site puan tablosuna puan yazılmaz (diğer tek kişilik oyunlarla aynı).
- Çok oyunculu mod yok.

## İstenmeyenler (teknik olarak çalışsa bile başarısızlık sayılır)
- Gerçek semt/il adları, siyasi parti/bayrak/slogan, gerçek olaylara gönderme. Sloganlar genel kalır (ADALET!, HAK! ...).
- Özgün oyunun hissini bozan değişiklik (kontrol şeması, kamera, sanat stili).
- Telefonda oynanamaz hâle gelmek (yeni düğmeler dokunmatikte de çalışmalı).
- Masaya girince siyah ekran / oyunun yüklenmemesi.

## Kısıtlar
- Tek dosya HTML, harici kütüphane yok (özgünü de yok). Çevrimdışı çalışmalı.
- Yöncü'ye elle yükleme: değişen dosyalar listesi kullanıcıya verilir; oyun dosyası Yöncü'de yoksa Render kopyasına düşülür (mevcut mekanizma).
- `?v=` sürüm damgası (tools/surum-damgasi.js) her JS değişikliğinde güncellenir.
- 149 dosyalık test takımı yeşil kalmalı; tek kişilik oyun listesini sayan testler güncellenir.

## Yaklaşımlar
1. **Mevcut dosyayı veri odaklı genişletmek (SEÇİLEN).** Haritalar (`MAPS`), bölümler (`CAMPAIGN`), zorluklar (`DIFF`) tablo olur; motor kodu bu tablolardan okur. Özgün kod yolu korunur, harita 1 + eski parametreler özgün senaryoyu birebir verir. Neden: "1e1 uyarla" isteğine en sadık yol, Ayla/Apex ile aynı entegrasyon kalıbı.
2. Oyunu bir motorla (Phaser/three.js) yeniden yazmak — reddedildi: özgün kodu atar, birebirlik kaybolur, dosya büyür.
3. Kuralları sunucuya taşımak — reddedildi: tek kişilik oyunlarda gereksiz, Render'a yük.

## Teknik tasarım
- **Harita soyutlaması:** Kavşak geometrisi (CX, yol genişlikleri, `arm()` kaçış yönlendirmesi) korunur; her harita kendi `BLD` (binalar), `COL` (çarpışma), `PROPS`, zemin çizimi, kapalı kollar (deniz/duvar — o yönde çıkış yok), gösterici bölgeleri, polis başlangıç noktası, renk paletini verir. `chooseExit` 4 sabit çıkış yerine haritanın açık çıkışlarını dolaşır.
- **Yeni nesneler:** `G.barriers` (polis bariyeri, gösterici barikatı, yanan lastik) — dinamik çarpışma kutuları; `G.vehicles` (TOMA, zırhlı araç) — komutana bağlı, emirle hedefe gider/sıkar; `G.towers`; yeni mermi türleri (havai fişek, silah mermisi izi, su).
- **Emir menüsü:** 8 dilimli radyal menü korunur; yeni araçlar **"Araçlar"** alt menüsüne (bomba atar alt menüsü gibi) eklenir; açılmamış özellik gösterilmez. Kısayollar: 0 / B / T / K / G.
- **Zorluk ölçekleme:** bölüm parametreleri = taban × zorluk çarpanı × bölüm eğrisi (kalabalık, `pow`, molotof/silahlı oranı, mühimmat `am`, başlangıç moral/gerilim, takviye dalgası sayısı).
- **Kayıt:** `localStorage['cevikkuvvet-v1'] = {diff, ilerleme:{kolay:{acik:n, yildiz:[...]}, ...}}`, try/catch ile.
- **Site köprüsü:** `assets/oyunlar/tek-cevikkuvvet.html` = oyun + AYLA'daki baş (ses kilidi, TEK-KOPRU-BAS) ve son (TEK-KOPRU-SON, `cevikkuvvet` okuyucusu: durum/skor/"Bölüm 5 · Orta · İskele Meydanı"/kalabalık) betikleri.
- **Dokunulan dosyalar:** `solo-engine.js`, `server.js` (ALL_GAMES, PRESET_GAME_BASES `cevikkuvvet: 2951`), `index.html` (ONLINE_GAMES, TEK_KISILIK, GAMES, ROOMS, RULES), `js/admin-panel.js` (STANDARD, BASE), `js/tek-kisilik-online.js` (gerekirse), `assets/covers/cevikkuvvet.jpg` + `tools/kapak-cevikkuvvet.py`, testler.

## Doğrulama
- Tam test takımı + yeni `test/cevikkuvvet.test.js` (motor tabloları, 15×3 bölüm üretimi, kilit/ilerleme, harita çarpışma ve çıkış tutarlılığı, site kayıtları).
- Oyunun gerçek tarayıcıda (Render kopyası) açılması, her haritanın yüklenmesi, bir bölümün kazanılıp sonrakinin açılması, telefon görünümü.

## Kurucunun kararları
- Kurgusal ama andıran harita adları (kullanıcı seçti).
- Kolay/Orta/Zor × 15 bölüm, Ayla gibi seviye atlamalı (kullanıcı isteği; bölüm sayısı benim kararım).

## Uygulayıcıya bırakılanlar
- Özelliklerin tam hangi bölümde açıldığı ve sayısal denge (oynanarak ayarlanır).
- Harita çizim ayrıntıları ve kapak görseli.
