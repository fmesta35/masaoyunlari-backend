# GameVerse — Yöncü'ye Taşınan Katman (veritabanı + mail) Kurulum Rehberi

Bu rehberle **üyelik, arkadaş, maç geçmişi ve sohbet kayıtları Yöncü MySQL'de**,
**mailler Yöncü'den (PHP mail)** gider. Render yalnızca gerçek zamanlı katman
(oyun/sohbet/davet anlık iletişimi) olarak kalır — ona yük binmez.

---

## Adım 1 — cPanel'de MySQL oluşturun

1. Yöncü cPanel → **MySQL Veritabanları**
2. Yeni veritabanı: `masaoyun_gameverse` (ad not edin — ön ek otomatik gelebilir, örn. `masaoyunl_gameverse`)
3. Yeni kullanıcı: `masaoyun_gv` + **güçlü şifre** oluşturun
4. **Kullanıcıyı veritabanına ekleyin → Tüm izinleri verin**

## Adım 2 — config.php'yi sunucuda oluşturun

> **config.php artık depoda YOKTUR.** Depoda yalnızca
> `yoncu-api/config.ornek.php` (şablon) bulunur. Böylece `yoncu-api`
> klasörünü toptan yüklemek sunucudaki gerçek dosyayı **ezemez**.

**İlk kurulumda bir kez:**

1. `config.ornek.php`'yi sunucuya `/public_html/api/` içine yükleyin
2. oPanel Dosya Yöneticisi'nde adını **`config.php`** olarak değiştirin
3. `BURAYA_...` yer tutucularını doldurun:
   - `GV_DB_NAME` / `GV_DB_USER` / `GV_DB_PASS` → Adım 1'deki bilgiler
   - `GV_SERVER_KEY` → uzun rastgele anahtar (40+ karakter);
     **aynısı Render'a da ortam değişkeni olarak girilir**
   - `GV_SMTP_PASS` → info@ posta kutusunun şifresi (boşsa PHP mail() kullanılır)
   - `GV_ADMIN_EMAIL` → boş bırakılabilir; kurucu yetkisi
     `gv_users.is_founder = 1` bayrağından gelir

**Sonraki yüklemelerde config.php'ye hiç dokunmazsınız.** Şablonda yeni bir
alan çıkarsa yalnız o satırı sunucudaki dosyanın sonuna ekleyin.

Bir şey ters giderse sunucu artık ne yapılacağını açıkça söyler:
`config.php bulunamadı…` veya `config.php doldurulmamış — şu alanlar hâlâ
şablon değerinde: …` (eski hâlinde yalnızca "Veritabanına bağlanılamadı"
diyordu ve sebebi anlaşılmıyordu).

## Adım 3 — Dosyaları Yöncü'ye yükleyin

| Ne | Nereye (Yöncü public_html) |
|---|---|
| `yoncu-api/` klasörünün **içeriği** (bootstrap.php, mailer.inc.php, auth.php, social.php, kurucu.php, admin.php) | `/api/` klasörü oluşturup içine |
| `js/` klasörünün tamamı | site kökündeki `js/` |
| `css/`, `assets/` (ikonlar dahil) | site kökü |
| `index.html`, `manifest.json`, `sw.js` | site kökü |
| `.well-known/assetlinks.json` | site kökünde `.well-known/` klasörü |

> `sw.js` ve `.well-known/assetlinks.json` **kök dizinde** olmak zorundadır:
> servis çalışanı kökten yayınlanmazsa tüm siteyi kapsayamaz, assetlinks
> kökte olmazsa Android uygulaması adres çubuğunu gizleyemez.

> 🚫 **Depoya asla girmeyen dosyalar:** `yoncu-api/config.php` (gerçek
> yapılandırma). Eski `db.php` ve `api.php` (kullanılmayan prototip;
> MySQL şifresini düz metin taşıyorlardı) depodan tamamen kaldırıldı —
> sunucuda duruyorlarsa **silin**.

Sonunda linkler şöyle olmalı: `https://www.masaoyunlari.com.tr/api/auth.php?action=register`

## Adım 4 — Kurulumu tarayıcıdan doğrulayın

Açın: `https://www.masaoyunlari.com.tr/api/auth.php?action=selftest`

- Tüm adımlar `ok:true` olmalı (tablolar kendiliğinden kurulur — phpMyAdmin'e SQL girmek GEREKMEZ).
- Ayrıntılar (kayıt sayıları, anahtar kontrolü) ve mail testi yalnız **kurucu oturumuyla** çalışır. Siteye kurucu olarak girip F12 → Console'a yazın:
  `fetch('/api/auth.php?action=selftest&send=KENDIMAILADRESINIZ@gmail.com',{headers:{Authorization:'Bearer '+localStorage['gv-auth-token']}}).then(r=>r.json()).then(console.log)` → gelen kutusuna bakın (Spam dahil).

## Adım 5 — Render tarafı (son bağlantı)

Render → masaoyunlari-backend → **Environment**:

| Değişken | Değer |
|---|---|
| `GV_AUTH_API` | `https://www.masaoyunlari.com.tr/api` |
| `GV_SERVER_KEY` | config.php'ye yazdığınız anahtarın aynısı |

Sonra **Deploy latest commit**. (Bu modda `GV_SMTP_PASS` ve `GV_DATA_DIR` ARTIK GEREKMEZ — mail Yöncü'den, kayıtlar MySQL'den; kalıcı disk de opsiyonel olur.)

`https://masaoyunlari-backend.onrender.com/api/auth/mail-status` adresi artık PHP mail durumunu proxyleyerek gösterir.

## Doğrulama (uçtan uca)

1. Yeni bir üyeyle kayıt olun → onay maili GELMELİ (mail: info@masaoyunlari.com.tr'den).
2. Onay linki → giriş → sol panelde arkadaş listesi.
3. Sohbete bir şey yazın, sayfa yenileyin veya Render'ı yeniden başlatın → phpMyAdmin'de `gv_chat` tablosu dolmalı.
4. Bir maç bitirin → `gv_matches` tablosunda görünmeli.

## Notlar

- Render yeniden başlasa bile üyelikler/arkadaşlar/maçlar/mailler asla kaybolmaz — hepsi MySQL'de.
- Anlık "çevrimiçi" göstergesi bilinçli olarak Render'da tutulur (socket) — sayfa yenileyince kendiliğinden doğrulanır.
- `api.php` + `db.php` (site kökündeki ESKİ dosyalar) bu sistemin parçası değildir; isterseniz silin, isterseniz bırakın — yenileri `/api/` klasöründedir, çakışmaz.

---

## 📦 Dosya Dağılımı — Ne Yöncü'ye, Ne Render'a? (özet tablo)

Kural basit: **Tarayıcının indirdiği her şey Yöncü'ye**, **Node.js'in çalıştırdığı
her şey Render'a**. İkisi de aynı GitHub deposundan beslenir; Render depoyu
otomatik çeker, Yöncü'ye ise ilgili dosyaları FTP/dosya yöneticisiyle siz atarsınız.

### A) YÖNCÜ'ye yüklenecekler (paylaşımlı hosting — `public_html`)

| Dosya / klasör | Nereye | Not |
|---|---|---|
| `index.html` | site kökü | Tüm arayüz. **Her güncellemede yeniden yükleyin.** |
| `css/style.css` | `css/` | |
| `js/` klasörünün TAMAMI | `js/` | `config.js`, `okey-online.js`, `room-waiting-fix.js`, `board-fit.js`, `socket.io.min.js` ve diğerleri |
| `assets/` | `assets/` | logo, favicon |
| `manifest.json` | site kökü | PWA |
| `oyun/` klasörünün TAMAMI | `oyun/` | Google için oyun sayfaları (`node tools/seo-sayfalari.js` üretir) |
| `robots.txt`, `sitemap.xml` | site kökü | SEO; `tools/seo-sayfalari.js` üretir |
| `.htaccess` (kökteki) | site kökü | www'suz adresi www'ye yönlendirir (aşağıya bakın) |
| `googlede63946d5f8f943b.html` | site kökü | Google Search Console sahiplik doğrulaması. **Silinmez**, silinirse doğrulama düşer. |
| `yoncu-api/` içeriği | **`/api/` klasörü** | `bootstrap.php`, `auth.php`, `social.php`, `futbol.php`, `kurucu.php`, `admin.php`, `mailer.inc.php`, `.htaccess` |

> 🚫 `yoncu-api/config.php` **ASLA yüklenmez** — sunucudaki gerçek dosya tek kaynaktır.
> 🚫 `node_modules/`, `test/`, `server.js`, `*-engine.js` Yöncü'ye **gitmez** (PHP hosting bunları çalıştıramaz).

### B) GitHub → RENDER'da kalacaklar (Node.js sunucusu)

| Dosya | Görevi |
|---|---|
| `server.js` | Socket.IO gerçek zamanlı motor: odalar, koltuklar, sıra, saatler |
| `server-auth.js`, `auth-remote.js`, `db.js`, `mailer.js` | Üyelik/oturum katmanı (uzak modda Yöncü MySQL'e proxy) |
| `okey-engine.js`, `tavla-engine.js`, `dama-engine.js`, `turkdamasi-engine.js`, `reversi-engine.js`, `gomoku-engine.js`, `connect4-engine.js`, `bilardo-engine.js`, `pisti-engine.js`, `batak-engine.js` | Sunucu yetkili oyun kuralları |
| `config.js` (kökteki) | Backend URL çözümü |
| `package.json`, `package-lock.json` | Bağımlılıklar |
| `test/` | Regresyon testleri (`npm test`) |

> Render bu dalı izler: **`arena/01a038be-masaoyunlari-backend`**. Push edildiğinde otomatik dağıtır.

### C) İKİ TARAFTA DA bulunanlar (bilinçli kopya)

`index.html`, `css/`, `js/`, `assets/` Render'da da durur — çünkü Render statik
sunucu olarak da çalışır (`https://masaoyunlari-backend.onrender.com/index.html`).
Böylece Yöncü'ye yükleme yapmadan da test edebilirsiniz. **Canlı site Yöncü'dür**;
Render kopyası yalnız test/yedek amaçlıdır.

### D) Silinebilecek eski dosyalar

`api.php` ve `db.php` (site kökündeki ESKİ PHP katmanı) bu sistemin parçası
değildir. Yeni katman `/api/` klasöründedir. İsterseniz silin.

### E) ⚠️ Güncelleme sonrası ÖNBELLEK

`index.html` içindeki `?v=...` etiketleri tarayıcı önbelleğini kırar. Bir `js/`
dosyasını değiştirdiğinizde **hem o dosyayı hem de `index.html`'i** Yöncü'ye
yükleyin; aksi halde kullanıcılar eski JS ile çalışmaya devam eder.

---

## ⚠️ kurucu.php (2026-11-28)

28.11.2026'da `/api/` klasörü yeniden yüklenirken **`admin.php` sunucuda
kayboldu**: Kurucu Paneli "Boş cevap" gösterdi, üye listesi ve istatistikler
sıfır göründü — **veri MySQL'de yerindeydi**. `/api/` klasörünü yüklerken
bütün PHP dosyalarının (özellikle `kurucu.php`) gittiğinden emin olun.

Kurucu uçları artık **`/api/kurucu.php`**'dedir; `admin.php` yalnızca ona
yönlendiren eski ad olarak durur. Yeni bir PHP dosyası adlandırırken
`admin.php` adını kullanmayın.

---

## 🧭 GERÇEK MİMARİ (18.12.2026'da canlı başlıklar ve dosya yöneticisiyle yeniden doğrulandı)

> ⚠️ 28.11.2026 tarihli eski not "sitenin tamamı Render'dan sunulur, `public_html`
> kopyaları canlıya yansımaz" diyordu. **Bu artık doğru değil.** 18.12.2026'da
> `www.masaoyunlari.com.tr` ve `masaoyunlari.com.tr` ikisi de Yöncü'den
> (`Server: Yoncu Bilisim Cozumleri`) yanıt veriyordu; ziyaretçinin gördüğü
> sayfa `public_html` içindeki kopyaydı. Eski kopya yüzünden yeni Futbol 3D
> özellikleri görünmedi, dosyalar `public_html`'e yüklenince düzeldi.

| Adres | Nereden |
|---|---|
| `index.html`, `js/…`, `css/…`, `assets/…`, `oyun/…`, `robots.txt`, `sitemap.xml` | **Yöncü `public_html`** |
| `/api/auth.php`, `/api/social.php`, `/api/admin.php` | Yöncü PHP (`/home/masaoyun/public_html/api/`) |
| Oyun soketi, `/api/rooms` ve diğer Node uçları | **Render** (`masaoyunlari-backend.onrender.com`; `index.html` tarayıcıda oraya çevirir) |

Sonuçları:
- **Site dosyası değiştiğinde GitHub push YETMEZ:** değişen `index.html`,
  `js/`, `css/`, `assets/`, `oyun/` dosyaları `public_html`'e de yüklenmelidir.
  Render kopyası test/yedek içindir.
- Yöncü'ye `yoncu-api/` içindeki PHP dosyaları `/public_html/api/` içine
  yüklenir: `auth.php`, `social.php`, `admin.php`, **`kurucu.php`**,
  **`futbol.php`**, `bootstrap.php`, `mailer.inc.php`, `.htaccess`.
  `config.php`'ye dokunulmaz.
- `futbol.php` (Futbol 3D "Takımını Oluştur" kayıtları ve tuş atamaları) de
  dışarıdan çağrılamaz; `social.php` `futbol…` işlemlerini ona devreder.
- `kurucu.php` dışarıdan çağrılamaz; `admin.php` onu içeriden alır.
- `public_html` kökündeki eski `api.php` / `db.php` düz metin şifre taşıdıkları
  için silinebilir (silmeden önce site sahibine sorulur).

### Kök `.htaccess` (18.12.2026): www'suz adres → www

Depodaki kök `.htaccess`, `public_html` köküne yüklenir. `masaoyunlari.com.tr`
(http ve https) isteklerini yolu ve parametreleriyle birlikte
`https://www.masaoyunlari.com.tr` adresine **301** ile yönlendirir. Böylece Google
siteyi tek adreste toplar. `/api/`, `*.php`, `/.well-known/` (Android uygulama
doğrulaması) ve `/sw.js` yönlendirilmez. `/api/.htaccess` ayrı bir dosyadır;
ona dokunulmaz.

### Sıkıştırma (gzip) — 19.12.2026 bulgusu

Kök `.htaccess` dosyasındaki `mod_deflate` satırları Yöncü'de **etkisiz**.
Yöncü'nün önündeki ara katman (yanıtta `ntcoent-length` başlığı görünür),
tarayıcının `Accept-Encoding: gzip` bilgisini arka sunucuya iletmiyor. Bu,
`.htaccess` içinde `RewriteCond %{HTTP:Accept-Encoding} gzip` testiyle
doğrulandı. Ara katman yalnız `application/javascript` dosyalarını kendisi
sıkıştırıyor; `index.html` (521 KB) ve `css` sıkıştırılmadan gidiyor.
**Çözüm Yöncü'de:** destekten ara katmanda `text/html`, `text/css`,
`application/json`, `application/xml` ve `image/svg+xml` için gzip/brotli
açmaları istenir. Satırlar zararsız olduğu için `.htaccess` içinde duruyor;
ara katman düzelirse kendiliğinden devreye girerler.

## 📚 TDK Canlı Doğrulama (Kelimelik + Adam Asmaca, 2026-11-28)

Yerel sözlükte (`kelimelik-sozluk.txt` + Kurucu'nun ekledikleri) olmayan kelime
**Render sunucusundan** TDK Güncel Türkçe Sözlük'e (`sozluk.gov.tr/gts?ara=`)
sorulur; varsa sözlüğe eklenir ve Yöncü'ye mevcut `wordsSave` köprüsüyle yazılır.
**Yöncü'de PHP değişikliği yoktur** — her şey Render'da (`tdk-dogrula.js`, `server.js`).

| Ortam değişkeni (Render) | Varsayılan | Anlamı |
|---|---|---|
| `TDK_CANLI` | Render'da açık (`RENDER` değişkeni varsa) | `0` kapatır, `1` açar |
| `TDK_GECE` | açık | `0` gece denetimini kapatır |
| `TDK_GECE_ADET` | 1000 | Bir gecede (04:00-09:00) TDK'ye sorulan sözlük kelimesi; TDK ~10 sn'de bir cevap verdiği için sorgular 15 sn arayla gider |
| `TDK_ARALIK_MS` | 15000 | İki TDK sorgusu arası en az süre (12000'in altına inmeyin: TDK cevap vermez) |
| `TDK_ZAMAN_ASIMI_MS` | 2500 | Tek sorgunun süresi |

- Kontrol: `https://masaoyunlari-backend.onrender.com/api/tdk/durum` → `erisim: "ok"` olmalı
  (açılıştan ~15 sn sonra tek yoklama yapılır). `"hata"` ise Render TDK'ye ulaşamıyor;
  oyun yerel sözlükle sorunsuz sürer.
- Kurucu Paneli → 📣 Kelime Bildirimleri sekmesinin üstünde **📚 TDK Canlı Doğrulama** kutusu:
  erişim, sayaçlar, kendiliğinden eklenenler, gece denetiminin **şüpheli** listesi (hiçbir kelime
  kendiliğinden silinmez) ve "TDK'de dene".
- Kurucunun **Reddet** dediği kelime TDK'de olsa da eklenmez.
- TDK'nin bu adresi belgelenmiş bir API değildir; yalnız "kelime var mı" bilgisi kullanılır,
  tanımlar kopyalanmaz. Kalıcı ve yoğun kullanım için TDK'den yazılı izin istenmesi önerilir.

---

## 📤 oPanel dosya yöneticisi: VAR OLAN DOSYANIN ÜZERİNE YAZMAZ (23.12.2026 bulgusu)

Restaurant Rush 3D yüklenirken görüldü:

- **"Dosya Yükle"** var olan bir dosyaya `{"status":false,"msg":"Dosya zaten mevcut."}` döner; dosya değişmez.
- **Zip yükleyip "Arşivden Çıkar"** yalnız YENİ dosyaları oluşturur; var olanlara dokunmaz (yanıt `status:false`).
  Bir süre canlıda yeni sürüm görünür gibi olsa da diskte eski dosya kalır — panelden dosyanın
  boyut/tarihine bakarak doğrulayın.
- **Çalışan yol:** eski dosyayı yeniden adlandır (`ad.yedek-YYYYMMDD`) → yenisini aynı klasöre yükle.
  Silme yok, eski sürüm yedek olarak durur; işler yolunda gidince yedekler silinebilir.
- HTML yanıtlarında `Cache-Control` başlığı yok: tarayıcı eski sayfayı bir süre önbellekten
  gösterebilir. Doğrularken `fetch(url, {cache:'no-store'})` ya da sayfayı yenileyin.
