/* GameVerse — Kurucu Paneli (yönetici)
 *
 *  Yalnız KURUCU hesabının (veritabanında is_founder = 1) oturumunda üst bara
 *  "👑 Kurucu Paneli" butonu gelir. Panelde iki sekme:
 *
 *  1) 👥 KULLANICI & ROLLER — üye listesi (isim, e-posta, katılım tarihi, rol)
 *  2) 🎮 OYUNLAR — tüm oyunlar liste halinde:
 *       - sitede GÖRÜNÜR / GİZLİ anahtarı,
 *       - hazır masa SAYISI artır/azalt (standart 10 masalı oyunlar),
 *       - masa ADLARI ve TİPLERİ düzenlenebilir,
 *       - "Kaydet ve Uygula" → kalıcı veriye (Yöncü MySQL) yazılır VE
 *         Render anında uygular (lobi/menu canlı güncellenir).
 *
 *  Veri yolu (DDoS'a dayanıklı mimariyle uyumlu):
 *   - Yöncü sayfasında: tarayıcı → Yöncü PHP /api/admin.php (kalıcı kayıt;
 *     asıl kod kurucu.php'de, admin.php onu içeri alır)
 *   - Her ortamda:      tarayıcı → Render /api/admin/tables-apply (canlı uygulama)
 */
(function () {
  'use strict';

  const BACKEND = (window.GV_BACKEND_URL || 'https://masaoyunlari-backend.onrender.com').replace(/\/+$/, '');
  // Kurucu e-postası artık ZORUNLU DEĞİL: yetki öncelikle sunucunun
  // döndürdüğü user.isFounder bayrağından gelir (veritabanındaki
  // is_founder sütunu). Bu değişken yalnız ek/yedek eşleşme içindir.
  const ADMIN_EMAIL = String(window.__gvAdminEmail || '').toLowerCase();

  /* HANGİ OYUNA MASA EKLENİP ÇIKARILABİLİR?
     Bu liste eskiden BURADA sabitti; yeni bir oyun eklendiğinde panelde
     elle güncellenmediği için oyun "hazır masa yok" diye görünüyor ve
     + Masa / − Masa / Düzenle düğmeleri hiç çıkmıyordu (kullanıcı raporu:
     Kelimelik satırında yalnız "Görünür" vardı). Artık şema SUNUCUDAN
     (/api/admin/tables → sema) okunur; aşağıdakiler yalnız sunucuya
     ulaşılamadığında kullanılan yedektir. */
  let STANDARD = ['chess', 'tavla', 'okey', 'okey101', 'pisti', 'batak', 'dama', 'turkdamasi', 'reversi', 'gomoku', 'connect4', 'bilardo', 'battleship', 'kelimelik', 'adamasmaca', 'passaparola', 'cenga', 'langirt', 'havahokeyi', 'fark', 'apexgarage', 'golgelabirenti', 'ayla', 'cevikkuvvet', 'futbol', 'restoran'];
  let FIXED = [];
  /* TEK KİŞİLİK oyunlar (sunucu sema.tekKisilik ile bildirir): masa satırında
     yalnız AD vardır — tip/süre/hamle yok; masa 1 koltukludur. */
  let TEK_KISILIK = ['apexgarage', 'golgelabirenti', 'ayla', 'cevikkuvvet', 'restoran'];
  function tekMi(gid) { return TEK_KISILIK.includes(gid); }
  /* KARMA oyunlar (sunucu sema.karma ile bildirir — Futbol 3D): her masa
     satırında KİŞİ seçimi vardır: 1 = CPU'ya karşı (oyun tarayıcıda),
     2 = çevrimiçi eşleşme (maçı sunucu oynatır). Süre = maç süresi (dk).
     Varsayılan düzen 5 CPU + 5 çevrimiçi masa. */
  let KARMA = ['futbol'];
  function karmaMi(gid) { return KARMA.includes(gid); }
  /* Masası eklenip çıkarılabilen oyunlar. Eskiden bunun yerine doğrudan
     STANDARD'a bakılıyordu; okey ve 101 okey orada olmadığı için satırlarında
     yalnız "Görünür" düğmesi çıkıyordu (kullanıcı raporu: "okey ve 101
     okey'in masa düzenlerinde masa artırma ve eksiltme düzeltme ayarları
     yok"). Liste SUNUCUDAN gelir (sema.duzenlenebilir). */
  let DUZENLENEBILIR = STANDARD.slice();
  /* Masa satırı kişi sayısı / el sayısı da taşıyan oyunlar ve üst sınırları. */
  let KART_MASALARI = ['okey', 'okey101', 'pisti', 'batak', 'tombala', 'kizmabirader', 'metropol'];
  let KART_SINIR = { okey: 30, okey101: 40, pisti: 20, batak: 40, tombala: 40, kizmabirader: 40, metropol: 40 };
  /* Bu oyunlarda masa satırında hangi ek sütunlar görünsün?
     okey101'de "rounds" el değil SÜRE anlamına geldiği için el sütunu yok;
     batak masaları tanımı gereği 4 kişiliktir, kişi sütunu yok. */
  const KART_SUTUN = {
    okey:    { kisi: [2, 3, 4], el: [3, 5, 7],  elEtiket: 'El' },
    okey101: { kisi: [2, 3, 4], el: null,       elEtiket: '' },
    /* Tombalada el yoktur; kişi sayısı 2-6, çekiliş hızı "hamle süresi"
       sütunundan ayarlanır (saniye). */
    tombala: { kisi: [2, 3, 4, 5, 6], el: null, elEtiket: '' },
    /* Kizma Birader'de el yoktur; kisi 2-4, hamle suresi ayri sutunda. */
    kizmabirader: { kisi: [2, 3, 4], el: null, elEtiket: '' },
    /* Metropol'de "el" yerine TUR LİMİTİ var: masa sonsuza kadar sürmesin
       diye limit dolunca en yüksek varlık kazanır. Kurucu buradan seçer. */
    metropol: { kisi: [2, 3, 4], el: [15, 25, 40], elEtiket: 'Tur' },
    pisti:   { kisi: [2, 3, 4], el: [1, 3, 5],  elEtiket: 'El' },
    batak:   { kisi: null,      el: [3, 5, 7],  elEtiket: 'El' }
  };
  function duzenlenirMi(gid) { return DUZENLENEBILIR.includes(gid); }
  function kartMi(gid) { return KART_MASALARI.includes(gid); }

  /* HAMLE SÜRESİ — kullanıcı isteği: "masa düzenlemeler bölümünde oyun
     süresi ayarlanabildiği gibi hamle süreleri de düzenlenebilsin...
     ilgili oyundaki tüm oyuncular için geçerli olacak."
     Satranç ve tavlada hamle başına süre yoktur (ana saat vardır), orada
     kutu hiç çizilmez. Liste ve varsayılanlar SUNUCUDAN gelir. */
  /* Hamle süresi ARTIK her oyunda düzenlenebiliyor — satranç ve tavla
     dahil. Onlarda da hamle başına hükmen mağlubiyet sayacı hep vardı,
     yalnız 60 sn'ye sabitti. Liste sunucudan geliyor (sema.hamleYok) ve
     boş; burası yalnızca sema gelmeden önceki ilk çizim için duruyor. */
  let HAMLE_YOK = [];
  let HAMLE_SINIR = { min: 5, max: 600 };
  let HAMLE_VARSAYILAN = {};
  function hamleVarMi(gid) { return !HAMLE_YOK.includes(gid); }
  function hamleVarsayilani(gid) { return Number(HAMLE_VARSAYILAN[gid]) || 60; }
  let TYPE_DEFS = [
    { type: 'fast', label: '⚡ Hızlı (10 dk)', duration: 10 },
    { type: 'normal', label: '♟️ Normal (15 dk)', duration: 15 },
    { type: 'thinker', label: '🧠 Düşünen (20 dk)', duration: 20 }
  ];
  /* Sunucudan gelen şemayı uygula (masa yönetimi olan oyunlar, taban
     numaraları, masa tipleri). */
  function semayiUygula(sema) {
    if (!sema || typeof sema !== 'object') return;
    if (Array.isArray(sema.standart) && sema.standart.length) STANDARD = sema.standart.slice();
    if (Array.isArray(sema.sabit)) FIXED = sema.sabit.slice();
    DUZENLENEBILIR = Array.isArray(sema.duzenlenebilir) && sema.duzenlenebilir.length
      ? sema.duzenlenebilir.slice()
      : STANDARD.concat(FIXED);
    if (Array.isArray(sema.kartMasalari) && sema.kartMasalari.length) KART_MASALARI = sema.kartMasalari.slice();
    if (sema.kartSinir && typeof sema.kartSinir === 'object') Object.assign(KART_SINIR, sema.kartSinir);
    if (Array.isArray(sema.hamleYok)) HAMLE_YOK = sema.hamleYok.slice();
    if (Array.isArray(sema.tekKisilik)) TEK_KISILIK = sema.tekKisilik.slice();
    if (Array.isArray(sema.karma)) KARMA = sema.karma.slice();
    if (sema.hamleSinir && typeof sema.hamleSinir === 'object') Object.assign(HAMLE_SINIR, sema.hamleSinir);
    if (sema.hamleVarsayilan && typeof sema.hamleVarsayilan === 'object') HAMLE_VARSAYILAN = Object.assign({}, sema.hamleVarsayilan);
    if (sema.tabanlar && typeof sema.tabanlar === 'object') Object.assign(BASE, sema.tabanlar);
    if (Array.isArray(sema.tipler) && sema.tipler.length) {
      const ETIKET = { fast: '⚡ Hızlı', normal: '♟️ Normal', thinker: '🧠 Düşünen' };
      const gorulen = [];
      sema.tipler.forEach(t => {
        if (gorulen.some(x => x.type === t.type)) return;
        gorulen.push({ type: t.type, label: (ETIKET[t.type] || t.label || t.type) +
          ' (' + t.durationMinutes + ' dk)', duration: t.durationMinutes });
      });
      if (gorulen.length) TYPE_DEFS = gorulen;
    }
  }
  const TYPE_LABEL = { fast: '⚡ Hızlı', normal: '♟️ Normal', thinker: '🧠 Düşünen' };

  let settingsCache = null;   // panelin düzenlediği yapılandırma
  let panelTab = 'users';
  let usersLoaded = false;

  // ---------------- yardımcılar ----------------
  function st8() { return window.st || {}; }
  function toast(m, t, ms) { if (window.GV && GV.toast) GV.toast(m, t || 'info', ms || 4500); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function trDate(ts) {
    const d = new Date(Number(ts || 0));
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  // Uyarı geçmişi ve şikayetlerde saat de gerekir (aynı gün birden çok kayıt).
  function trDateTime(ts) {
    const d = new Date(Number(ts || 0));
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function isYoncuPage() {
    const h = window.location.hostname;
    if (!/masaoyunlari\.com\.tr$/i.test(h)) return false;
    if (/(^|\.)onrender\.com$|\.e2b\.app$|localhost$|^127\.0\.0\.1$/.test(h)) return false;
    return true;
  }
  function isAdmin() {
    const s = st8();
    if (!s.user) return false;
    if (s.user.isFounder === true || Number(s.user.is_founder) === 1) return true;
    return !!(ADMIN_EMAIL && s.user.email && String(s.user.email).toLowerCase() === ADMIN_EMAIL);
  }

  async function api(path, body, method) {
    const headers = { 'Content-Type': 'application/json' };
    let tok = null;
    try { tok = localStorage.getItem('gv-auth-token'); } catch (_) {}
    if (tok) { headers.Authorization = 'Bearer ' + tok; headers['X-GV-Token'] = tok; }
    // Render'a (BACKEND) giden Kurucu Paneli çağrılarına İMZALI kimlik
    // belgesini de ekle: Yöncü'nün DDoS koruması Render'ın PHP'ye
    // sunucu-sunucu ulaşmasını (auth.php?action=me) engelleyebiliyor —
    // requireAdmin() bu belgeyle (founder bayrağı imzalı) PHP'ye hiç
    // ulaşmadan yetkiyi doğrular. js/auth.js belgeyi 1.5 sn'de bir tazeler.
    if (path.indexOf(BACKEND) === 0 && window.GVAuth && typeof GVAuth.attestation === 'function') {
      try {
        const att = GVAuth.attestation();
        // encodeURIComponent: HTTP başlık değerleri yalnız Latin-1 kabul
        // eder — kullanıcı adı Türkçe karakter (ı,ş,ç...) içerebilir.
        if (att) headers['X-GV-Attest'] = encodeURIComponent(JSON.stringify(att));
      } catch (_) {}
    }
    let r = await fetch(path, { method: method || (body ? 'POST' : 'GET'), headers, body: body ? JSON.stringify(body) : undefined });
    /* www.masaoyunlari.com.tr Render'dan sunulur; Yöncü'ye yalnız auth.php,
       social.php ve admin.php geçer (admin.php asıl kodu kurucu.php'den
       içeri alır). admin.php sunucuda yoksa (28.11'deki kaza) kurucu.php denenir. */
    if (r.status === 404 && path.indexOf('/api/admin.php') !== -1) {
      try { r = await fetch(path.replace('/api/admin.php', '/api/kurucu.php'), { method: method || (body ? 'POST' : 'GET'), headers, body: body ? JSON.stringify(body) : undefined }); } catch (_) {}
    }
    let data = null;
    try { data = await r.json(); } catch (_) {}
    if (!data && r.status === 404 && /\/api\/(kurucu|admin)\.php/.test(path)) {
      data = { ok: false, error: 'Kurucu API dosyası Yöncü sunucusunda bulunamadı: yoncu-api/admin.php ve kurucu.php dosyalarını /public_html/api/ klasörüne yükleyin.' };
    }
    return { status: r.status, ...(data || { ok: false, error: 'Boş cevap.' }) };
  }

  // Üye listesi — Yöncü sayfasında PHP'ye (kalıcı kayıt), diğerinde Render:
  async function fetchUsers() {
    if (isYoncuPage()) return api('/api/admin.php?action=users', null, 'GET');
    return api(BACKEND + '/api/admin/users', null, 'GET');
  }
  // Masa ayarları oku — Yöncü'de PHP'den (yoksa varsayılan), diğerinde Render:
  //
  // "Popüler Oyun Sıralaması" ayarı (_popular) Yöncü'de aynı blobun İÇİNDE
  // saklanır (yeni bir PHP ucu gerekmesin diye — bkz. server.js'teki
  // popularConfig açıklaması), ama Render'ın /api/admin/tables ucu bunu ayrı
  // bir `popular` alanında döndürür (presetConfig'e karışmasın diye). İkisini
  // burada TEK bir şekle (`_popular` alt-anahtarı) normalize ediyoruz ki
  // mergeIntoDefault() kaynağa bakmaksızın aynı kodu kullanabilsin.
  async function fetchSettings() {
    if (isYoncuPage()) {
      /* Kalıcı ayar Yöncü PHP'de; masa ŞEMASI (hangi oyunun masası var,
         taban numaraları, masa tipleri) ise Render'dadır. Şema alınamazsa
         yedek liste kullanılır, panel yine çalışır. */
      try {
        const sema = await api(BACKEND + '/api/admin/tables', null, 'GET');
        if (sema && sema.ok) semayiUygula(sema.sema);
      } catch (_) {}
      const r = await api('/api/admin.php?action=gamesGet', null, 'GET');
      if (r.ok) return (r.settings && typeof r.settings === 'object') ? r.settings : null;
      return null; // PHP'de kayıt yoksa sunucudaki varsayılanlar geçerli
    }
    const r = await api(BACKEND + '/api/admin/tables', null, 'GET');
    if (!r.ok || !r.games) return null;
    semayiUygula(r.sema);
    const out = Object.assign({}, r.games);
    if (r.popular && typeof r.popular === 'object') out._popular = r.popular;
    return out;
  }
  // Kaydet: 1) kalıcı veri (Yöncü PHP — yalnız Yöncü sayfasında) 2) Render CANLI:
  async function saveSettings(cfg) {
    if (isYoncuPage()) {
      const php = await api('/api/admin.php?action=gamesSave', { games: cfg }, 'POST');
      if (!php.ok) return { ok: false, error: php.error || 'Kayıt yapılamadı.' };
    }
    const apply = await api(BACKEND + '/api/admin/tables-apply', { games: cfg }, 'POST');
    if (!apply.ok) return { ok: false, error: apply.error || 'Uygulanamadı.' };
    // Görünürlüğü + popüler oyun sıralamasını anında menüye/ana sayfaya yansıt:
    try {
      const m = {};
      (apply.games || []).forEach(g => { m[g.id] = g.visible; });
      window.__gvGameVisibility = m;
      // Sunucunun DOĞRULANMIŞ (clamp'lenmiş) hâli varsa onu kullan; yoksa
      // az önce gönderdiğimiz ayara geri düş.
      window.__gvPopularConfig = apply.popular || cfg._popular || defaultPopular();
      // Tüm siteye yansıt: menü + ana sayfa + tüm oyunlar + sıralama/turnuva
      // sekmeleri + oyun skoru ızgarası (gizlenen oyunun tüm buton/görseli kalksın).
      ['renderSB', 'renderHome', 'renderAll', 'renderLBTabs', 'renderTournTabs', 'updateScoreUI']
        .forEach(fn => { if (typeof window[fn] === 'function') window[fn](); });
    } catch (_) {}
    return { ok: true };
  }

  // Varsayılan ayarlar (sunucudakiyle aynı kalıp):
  const BASE = { chess: 101, tavla: 201, dama: 401, turkdamasi: 501, reversi: 601, gomoku: 701, connect4: 801, bilardo: 921, okey: 301, okey101: 1201, pisti: 341, batak: 361, battleship: 1001, kelimelik: 1101, tombala: 1301, adamasmaca: 2001, passaparola: 2101, cenga: 2201, langirt: 2301, havahokeyi: 2401, fark: 2501, kizmabirader: 2601, metropol: 2701, apexgarage: 2801, golgelabirenti: 2851, ayla: 2901, cevikkuvvet: 2951, futbol: 3001, restoran: 3051 };
  /* Taban numarası bilinmeyen (sunucu şeması gelmemiş) bir oyun için bile
     masa adı üretilebilsin; yoksa "Masa #NaN" yazıyordu. */
  function tabanOf(gid) { return Number(BASE[gid]) > 0 ? Number(BASE[gid]) : 1; }
  function defaultTables(gid) {
    const out = [];
    if (karmaMi(gid)) {
      for (let k = 0; k < 5; k++) out.push({ name: `CPU'ya Karşı Masa #${tabanOf(gid) + k}`, type: 'normal', durationMinutes: 6, duration: 6, maxPlayers: 1 });
      for (let k = 5; k < 10; k++) out.push({ name: `Online Maç Masa #${tabanOf(gid) + k}`, type: 'normal', durationMinutes: 6, duration: 6, maxPlayers: 2 });
      return out;
    }
    if (tekMi(gid)) {
      for (let k = 0; k < 6; k++) out.push({ name: `Tek Kişilik Masa #${tabanOf(gid) + k}`, type: 'normal', durationMinutes: 10, duration: 10 });
      return out;
    }
    for (const t of TYPE_DEFS) {
      const n = (t.type === 'fast' ? 4 : t.type === 'normal' ? 3 : 3);
      for (let k = 0; k < n; k++) out.push({ name: `${t.label} Masa #${tabanOf(gid) + out.length}`, type: t.type, durationMinutes: t.duration });
    }
    return out;
  }
  function defaultSettings() {
    const cfg = {};
    const games = (window.GAMES && Object.keys(window.GAMES)) || STANDARD;
    for (const g of games) {
      /* "Taban ID + indeks" şemalı oyunlar için istemci varsayılan masa
         listesi üretebilir. Okey / 101 Okey gibi kendi kombinasyon şeması
         olan oyunlarda ÜRETEMEZ — onların masaları yalnız sunucudan gelir,
         burada boş dizi bırakılır (mergeIntoDefault sunucunun listesini
         yazar). */
      if (STANDARD.includes(g)) cfg[g] = { visible: true, tables: defaultTables(g) };
      else if (duzenlenirMi(g)) cfg[g] = { visible: true, tables: [] };
      else cfg[g] = { visible: true };
    }
    // Popüler Oyun Sıralaması: varsayılan 'auto' (gerçek oynanma sayısına
    // göre) — kurucu hiç dokunmazsa site DAVRANIŞI DEĞİŞMEZ.
    cfg._popular = defaultPopular();
    return cfg;
  }
  function defaultPopular() { return { mode: 'auto', order: [], count: 0 }; }
  function normPopular(raw) {
    const out = defaultPopular();
    const games = (window.GAMES && Object.keys(window.GAMES)) || STANDARD;
    if (!raw || typeof raw !== 'object') return out;
    if (raw.mode === 'manual') out.mode = 'manual';
    if (Array.isArray(raw.order)) {
      const seen = new Set();
      out.order = raw.order.map(String).filter(id => games.includes(id) && !seen.has(id) && seen.add(id));
    }
    const c = Math.floor(Number(raw.count));
    out.count = (Number.isFinite(c) && c >= 1 && c <= games.length) ? c : 0;
    return out;
  }

  // Yöncü'de kayıtlı ayar bloğu, YENİ eklenen bir oyunu (örn. battleship)
  // henüz İÇERMEYEBİLİR — eski kayıt üstüne yazılmadan önce kaydedilmişti.
  // Sunucu (server.js normPresetConfig) bu durumda o oyun için varsayılanı
  // kullanır; panel de AYNI mantığı uygulamazsa eksik oyun "0 masa" ile
  // görünür (kullanıcının bildirdiği hata). Bu yüzden alan-alan BİRLEŞTİR:
  // yalnız gerçekten kayıtlı olan visible/tables değerleri varsayılanın
  // üstüne yazılır, eksik oyun/alan varsayılanda kalır.
  function mergeIntoDefault(fetched) {
    const def = defaultSettings();
    if (!fetched || typeof fetched !== 'object') return def;
    const out = {};
    for (const gid of Object.keys(def)) {
      if (gid === '_popular') continue; // ayrı normalize edilir (aşağıda) — visible/tables alanları yok
      const base = def[gid];
      const src = fetched[gid];
      if (!src || typeof src !== 'object') { out[gid] = base; continue; }
      const merged = Object.assign({}, base);
      if (typeof src.visible === 'boolean') merged.visible = src.visible;
      /* Oyun geneli hamle süresi (üyelerin kurduğu + boş bırakılan masalar). */
      if (Number(src.moveSeconds) > 0) merged.moveSeconds = Number(src.moveSeconds);
      /* ⚠ HATA: burada eskiden yalnız STANDARD listesine bakılıyordu; okey ve
         101 okey o listede olmadığı için SUNUCUDAN GELEN 18 ve 6 masa
         atılıyor, panel "0 masa" gösteriyordu. Artık masası düzenlenebilen
         HER oyunun listesi korunur. */
      if (duzenlenirMi(gid) && Array.isArray(src.tables) && src.tables.length) merged.tables = src.tables;
      out[gid] = merged;
    }
    out._popular = normPopular(fetched._popular);
    // Kayıtlı ama artık listede olmayan bir oyun varsa (kaldırılmış oyun)
    // yine de kaybolmasın:
    for (const gid of Object.keys(fetched)) {
      if (gid === '_popular') continue;
      if (!out[gid] && fetched[gid] && typeof fetched[gid] === 'object') out[gid] = fetched[gid];
    }
    return out;
  }

  // ---------------- panel gövdesi ----------------
  // Panel KAYDETMEDEN kapatılırsa: settingsCache atılır — bir sonraki
  // açılışta oyun ayarları sunucudan (son KAYDEDİLMİŞ hâliyle) yeniden
  // okunur. "Kaydet ve Uygula"ya basmadan çıkarsam bir önceki mevcut
  // ayarlarından devam etsin" isteği böyle karşılanır: yarım kalan
  // (kaydedilmemiş) masa eklemeleri/silmeleri sonraki açılışa taşınmaz.
  function closeAdminPanel() {
    settingsCache = null;
    if (window.GV && GV.hideModal) GV.hideModal('adminPanelModal');
  }
  window.__gvAdminPanelClose = closeAdminPanel;

  function panelModal() {
    let m = document.getElementById('adminPanelModal');
    if (m) return m;
    m = document.createElement('div');
    m.className = 'modal-bg';
    m.id = 'adminPanelModal';
    m.innerHTML = `
      <div class="modal" style="max-width:780px;width:96%;max-height:88vh;display:flex;flex-direction:column;padding:0;overflow:hidden">
        <div style="background:linear-gradient(135deg,#6c5ce7,#8f7bff);padding:16px 20px;display:flex;justify-content:space-between;align-items:center;flex:none">
          <h2 style="margin:0;font-size:1.25em;color:#fff">👑 Kurucu Paneli</h2>
          <button type="button" style="background:rgba(255,255,255,.25);border:none;color:#fff;width:30px;height:30px;border-radius:50%;font-size:1em;cursor:pointer" onclick="window.__gvAdminPanelClose && window.__gvAdminPanelClose()">✕</button>
        </div>
        <div style="display:flex;gap:6px;padding:10px 16px 0;flex:none;border-bottom:1px solid var(--border)">
          <button type="button" class="admin-tab" data-tab="users" style="padding:9px 14px;border:none;border-radius:9px 9px 0 0;font-weight:700;cursor:pointer;background:var(--bg3);color:var(--text)">👥 Kullanıcı &amp; Roller</button>
          <button type="button" class="admin-tab" data-tab="games" style="padding:9px 14px;border:none;border-radius:9px 9px 0 0;font-weight:700;cursor:pointer;background:var(--bg3);color:var(--text)">🎮 Oyunlar</button>
          <button type="button" class="admin-tab" data-tab="reports" style="padding:9px 14px;border:none;border-radius:9px 9px 0 0;font-weight:700;cursor:pointer;background:var(--bg3);color:var(--text)">🚩 Şikayetler</button>
          <button type="button" class="admin-tab" data-tab="tourn" style="padding:9px 14px;border:none;border-radius:9px 9px 0 0;font-weight:700;cursor:pointer;background:var(--bg3);color:var(--text)">🏆 Turnuvalar</button>
          <button type="button" class="admin-tab" data-tab="sozluk" style="padding:9px 14px;border:none;border-radius:9px 9px 0 0;font-weight:700;cursor:pointer;background:var(--bg3);color:var(--text)">📣 Kelime Bildirimleri</button>
        </div>
        <div id="adminPanelBody" style="flex:1;overflow-y:auto;padding:16px"></div>
      </div>`;
    document.body.appendChild(m);
    m.addEventListener('click', e => { if (e.target === m) closeAdminPanel(); });
    m.querySelectorAll('.admin-tab').forEach(b => b.addEventListener('click', () => {
      panelTab = b.getAttribute('data-tab');
      renderPanel();
    }));
    return m;
  }

  function renderPanel() {
    const body = document.getElementById('adminPanelBody');
    if (!body) return;
    // Sekme görünümleri:
    panelModal().querySelectorAll('.admin-tab').forEach(b => {
      const on = b.getAttribute('data-tab') === panelTab;
      b.style.background = on ? 'var(--primary)' : 'var(--bg3)';
      b.style.color = on ? '#fff' : 'var(--text)';
    });
    if (panelTab === 'users') renderUsersTab(body);
    else if (panelTab === 'reports') renderReportsTab(body);
    else if (panelTab === 'tourn') renderTournTab(body);
    else if (panelTab === 'sozluk') renderSozlukTab(body);
    else renderGamesTab(body);
  }

  /* ================== SEKME 5: KELİME BİLDİRİMLERİ ==================
     Kelimelik'te oyuncu, sözlükte bulunmayan bir kelimeyi "TDK'de var"
     diyerek bildirir (📣 Kelime Bildir). Kayıtlar burada toplanır; kurucu
     doğrulayıp "Eklendi" ya da "Reddedildi" işaretler. Onaylananlar
     tools/kelimelik-sozluk.py içindeki EK_LISTE'ye yazılıp sözlük yeniden
     üretilir (sözlük sunucuda durur, istemciye hiç inmez). */
  /* Kullanıcı isteği: "Kelimelik ve Adam Asmaca için 'Kullanıcılardan Kelime
     Bildirimleri' alanı olsun; kurucu onayla derse kelime sözlüğe eklensin.
     İkisi de aynı sözlüğü kullansın, ileride ayrı kelime eklenebilsin."
     · Liste oyuna göre süzülür (Tümü / Kelimelik / Adam Asmaca).
     · "Onayla ve Ekle" kelimeyi ORTAK sözlüğe ANINDA ekler (iki oyunda da
       geçerli olur), "Reddet" bildirimi kapatır; eklenen kelime "Geri al"
       ile sözlükten çıkarılabilir. Kalıcı kopya Yöncü'de durur.
     · Kurucu bildirim beklemeden de kelime ekleyebilir. */
  let sozlukSuzgec = '';
  function renderSozlukTab(body) {
    body.innerHTML = '<div style="color:var(--text2)">Yükleniyor…</div>';
    const q = sozlukSuzgec ? ('?oyun=' + encodeURIComponent(sozlukSuzgec)) : '';
    api(BACKEND + '/api/kelimelik/reports' + q, null, 'GET').then(r => {
      if (!r || !r.ok) { body.innerHTML = '<div style="color:var(--danger)">Bildirimler okunamadı.</div>'; return; }
      const s = r.sayilar || {};
      const kayitlar = r.kayitlar || [];
      const OYUN_AD = { kelimelik: '🔤 Kelimelik', adamasmaca: '🪢 Adam Asmaca' };
      const rozet = o => '<span style="display:inline-block;padding:1px 7px;border-radius:999px;font-size:.74em;' +
        'margin:0 3px 2px 0;background:rgba(108,92,231,.18);border:1px solid rgba(108,92,231,.45)">' + (OYUN_AD[o] || esc(o)) + '</span>';
      const satir = k => {
        const renk = k.durum === 'eklendi' ? 'var(--success)'
                   : k.durum === 'reddedildi' ? 'var(--danger)' : 'var(--warning)';
        const etiket = k.durum === 'eklendi' ? '✔ Sözlükte'
                     : k.durum === 'reddedildi' ? '✘ Reddedildi' : '⏳ Bekliyor';
        const oyunlar = (k.oyunlar && k.oyunlar.length) ? k.oyunlar : ['kelimelik'];
        const dugmeler = k.durum === 'eklendi'
          ? '<button type="button" class="btn btn-sm kl-geri" data-k="' + esc(k.kelime) + '">Geri al</button>'
          : '<button type="button" class="btn btn-sm btn-p kl-ekle" data-k="' + esc(k.kelime) + '">✔ Onayla ve Ekle</button> ' +
            (k.durum === 'reddedildi' ? '' : '<button type="button" class="btn btn-sm kl-red" data-k="' + esc(k.kelime) + '">Reddet</button>');
        return '<tr style="border-top:1px solid var(--border)">' +
          '<td style="padding:7px 9px;font-weight:700">' + esc(k.kelime) +
            (k.kaynak === 'tdk' ? ' <span title="TDK canlı doğrulamayla kendiliğinden eklendi" style="font-size:.7em;padding:1px 6px;border-radius:999px;background:rgba(0,184,148,.18);border:1px solid rgba(0,184,148,.5)">TDK</span>' : '') +
          '</td>' +
          '<td style="padding:7px 9px">' + oyunlar.map(rozet).join('') + '</td>' +
          '<td style="padding:7px 9px;text-align:center">' + Number(k.adet || 0) + '</td>' +
          '<td style="padding:7px 9px;color:' + renk + ';white-space:nowrap">' + etiket + '</td>' +
          '<td style="padding:7px 9px;color:var(--text2);font-size:.86em">' + esc((k.notlar || []).join(' · ')) + '</td>' +
          '<td style="padding:7px 9px;white-space:nowrap">' +
            '<a href="https://sozluk.gov.tr/?q=' + encodeURIComponent(String(k.kelime).toLocaleLowerCase('tr')) +
              '" target="_blank" rel="noopener" style="color:var(--accent);font-size:.85em;margin-right:8px">TDK ↗</a>' +
            dugmeler + '</td></tr>';
      };
      const cip = (deger, ad, sayi) => '<button type="button" class="btn btn-sm kl-suz' + (sozlukSuzgec === deger ? ' btn-p' : '') +
        '" data-o="' + deger + '" style="margin-right:6px">' + ad + (sayi != null ? ' (' + sayi + ')' : '') + '</button>';
      body.innerHTML =
        '<div id="tdkKutu" style="margin-bottom:16px"></div>' +
        '<h3 style="margin:0 0 6px;font-size:1.02em">📣 Kullanıcılardan Kelime Bildirimleri</h3>' +
        '<div style="color:var(--text2);font-size:.84em;margin-bottom:10px;line-height:1.5">' +
          'Kelimelik ve Adam Asmaca <b>ortak sözlüğü</b> kullanır. Onayladığın kelime iki oyunda da hemen geçerli olur.</div>' +
        '<div style="margin-bottom:10px">' + cip('', 'Tümü', s.toplam) + cip('kelimelik', '🔤 Kelimelik', s.kelimelik) +
          cip('adamasmaca', '🪢 Adam Asmaca', s.adamasmaca) + '</div>' +
        '<div style="margin-bottom:12px;color:var(--text2);font-size:.9em">' +
          'Bekleyen <b style="color:var(--warning)">' + (s.bekliyor || 0) + '</b>' +
          ' · Eklenen <b style="color:var(--success)">' + (s.eklendi || 0) + '</b>' +
          ' · Reddedilen <b style="color:var(--danger)">' + (s.reddedildi || 0) + '</b>' +
        '</div>' +
        '<div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">' +
          '<input type="text" id="klElleKelime" maxlength="15" placeholder="Sözlüğe kelime ekle (örn. ARABA)" ' +
            'style="flex:1;min-width:180px;padding:8px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text)">' +
          '<button type="button" class="btn btn-p btn-sm" id="klElleEkle">➕ Sözlüğe ekle</button>' +
        '</div>' +
        '<div id="klDurum" style="min-height:1.2em;font-size:.84em;margin:-6px 0 8px;color:var(--text2)"></div>' +
        (kayitlar.length
          ? '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.92em">' +
            '<thead><tr style="color:var(--text2);font-size:.82em;text-align:left">' +
            '<th style="padding:6px 9px">Kelime</th><th style="padding:6px 9px">Oyun</th>' +
            '<th style="padding:6px 9px;text-align:center">Bildiren</th>' +
            '<th style="padding:6px 9px">Durum</th><th style="padding:6px 9px">Not</th>' +
            '<th style="padding:6px 9px">İşlem</th></tr></thead><tbody>' +
            kayitlar.map(satir).join('') + '</tbody></table></div>'
          : '<div style="color:var(--text2);padding:20px 0">Henüz kelime bildirimi yok.</div>') +
        '<div style="margin-top:14px;color:var(--text3);font-size:.8em;line-height:1.6">' +
          'Oyuncular sözlükte bulunamayan bir kelimeyi Kelimelik\'te <b>📣 Kelime Bildir</b>, Adam Asmaca\'da ' +
          'kelime reddedilince çıkan <b>📣 Kelime Bildir</b> düğmesiyle iletir. Sözlük sunucuda durur; istemciye hiç inmez.' +
        '</div>';
      renderTdkKutu(body.querySelector('#tdkKutu'), () => renderSozlukTab(body));
      const durum = (t, renk) => { const d = body.querySelector('#klDurum'); if (d) { d.textContent = t; d.style.color = renk || 'var(--text2)'; } };
      const isle = (kelime, d) => api(BACKEND + '/api/kelimelik/reports', { kelime, durum: d }, 'POST')
        .then(x => {
          if (!x || !x.ok) return durum('⚠️ ' + ((x && x.error) || 'İşlem yapılamadı.'), 'var(--danger)');
          renderSozlukTab(body);
        });
      body.querySelectorAll('.kl-ekle').forEach(b => b.addEventListener('click', () => isle(b.dataset.k, 'eklendi')));
      body.querySelectorAll('.kl-red').forEach(b => b.addEventListener('click', () => isle(b.dataset.k, 'reddedildi')));
      body.querySelectorAll('.kl-geri').forEach(b => b.addEventListener('click', () => {
        if (!window.confirm(b.dataset.k + ' sözlükten çıkarılsın mı?')) return;
        isle(b.dataset.k, 'bekliyor');
      }));
      body.querySelectorAll('.kl-suz').forEach(b => b.addEventListener('click', () => { sozlukSuzgec = b.dataset.o; renderSozlukTab(body); }));
      const elle = () => {
        const inp = body.querySelector('#klElleKelime');
        const k = String((inp && inp.value) || '').trim().toLocaleUpperCase('tr');
        if (!k) return;
        api(BACKEND + '/api/kelimelik/ekle', { kelime: k }, 'POST').then(x => {
          if (!x || !x.ok) return durum('⚠️ ' + ((x && x.error) || 'Eklenemedi.'), 'var(--danger)');
          if (x.zaten) return durum('ℹ️ ' + k + ' zaten sözlükte.', 'var(--text2)');
          renderSozlukTab(body);
        });
      };
      const eb = body.querySelector('#klElleEkle');
      if (eb) eb.addEventListener('click', elle);
      const ei = body.querySelector('#klElleKelime');
      if (ei) ei.addEventListener('keydown', e => { if (e.key === 'Enter') elle(); });
    }).catch(() => { body.innerHTML = '<div style="color:var(--danger)">Bildirimler okunamadı.</div>'; });
  }

  /* TDK CANLI DOĞRULAMA kutusu (sunucu: tdk-dogrula.js, /api/tdk/*).
     Kullanıcı isteği 28.11: Kelimelik ve Adam Asmaca TDK'nin güncel
     kelimeleriyle hafızasını yenilesin. Burada: TDK'ye erişim durumu,
     kendiliğinden eklenen son kelimeler, gece denetiminde TDK'de artık
     bulunamayan ŞÜPHELİ kelimeler (hiçbiri kendiliğinden silinmez) ve
     tek kelimeyi TDK'de deneme. */
  function renderTdkKutu(kutu, yenile) {
    if (!kutu) return;
    const tarih = ts => ts ? new Date(ts).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
    const tdkLink = k => '<a href="https://sozluk.gov.tr/?q=' + encodeURIComponent(String(k).toLocaleLowerCase('tr')) +
      '" target="_blank" rel="noopener" style="color:var(--accent);font-size:.85em">TDK ↗</a>';
    kutu.innerHTML = '<div style="color:var(--text2);font-size:.86em">TDK durumu yükleniyor…</div>';
    api(BACKEND + '/api/tdk/durum?ayrinti=1', null, 'GET').then(r => {
      if (!r || !r.ok || !r.durum) { kutu.innerHTML = '<div style="color:var(--text2);font-size:.86em">TDK durumu okunamadı.</div>'; return; }
      const d = r.durum, sy = d.sayac || {};
      const ERISIM = {
        ok: ['✅ TDK\'ye erişiliyor', 'var(--success)'],
        hata: ['⚠️ TDK son sorguya cevap vermedi — kendiliğinden yeniden denenecek', 'var(--warning)'],
        mola: ['⏸ Üst üste hata — kısa mola', 'var(--warning)'],
        kapali: ['⏹ Canlı doğrulama kapalı (TDK_CANLI)', 'var(--text2)'],
        bilinmiyor: ['… Henüz TDK\'ye sorulmadı', 'var(--text2)']
      }[d.erisim] || ['?', 'var(--text2)'];
      const cip = k => '<span style="display:inline-block;margin:0 4px 4px 0;padding:2px 8px;border-radius:999px;font-size:.82em;' +
        'background:rgba(0,184,148,.14);border:1px solid rgba(0,184,148,.45)">' + esc(k.kelime) + '</span>';
      const sup = r.supheliler || [];
      kutu.innerHTML =
        '<div style="border:1px solid var(--border);border-radius:12px;padding:12px 14px;background:var(--bg3)">' +
        '<h3 style="margin:0 0 6px;font-size:1.02em">📚 TDK Canlı Doğrulama</h3>' +
        '<div style="font-size:.88em;line-height:1.6">' +
          '<b style="color:' + ERISIM[1] + '">' + ERISIM[0] + '</b>' +
          ' · son başarılı: ' + tarih(d.sonBasari) +
          (d.sonHata ? ' · son hata: ' + tarih(d.sonHata.ts) + ' (' + esc(d.sonHata.mesaj) + ')' : '') + '<br>' +
          'Sorgu <b>' + (sy.sorgu || 0) + '</b> · TDK\'de var <b>' + (sy.var || 0) + '</b> · yok <b>' + (sy.yok || 0) + '</b>' +
          ' · önbellekten <b>' + (sy.onbellek || 0) + '</b> · hata <b>' + (sy.hata || 0) + '</b>' +
          ' · sözlüğe eklenen <b>' + (sy.eklenen || 0) + '</b> · yeniden denenecek <b>' + (d.tekrarKuyrugu || 0) + '</b><br>' +
          'Gece denetimi: ' + (d.gece && d.gece.sonTs ? tarih(d.gece.sonTs) + ' — ' + d.gece.kontrol + ' kelime kontrol edildi, ' + d.gece.yeniSupheli + ' yeni şüpheli' : 'henüz çalışmadı') +
        '</div>' +
        ((r.eklenenler || []).length
          ? '<div style="margin-top:8px;font-size:.84em;color:var(--text2)">TDK\'den kendiliğinden eklenen son kelimeler:</div><div style="margin-top:4px">' + r.eklenenler.map(cip).join('') + '</div>'
          : '') +
        (sup.length
          ? '<div style="margin-top:10px;font-size:.84em;color:var(--text2)">⚠️ Gece denetiminde TDK\'de <b>bulunamayan</b> sözlük kelimeleri ' +
            '(kendiliğinden silinmez; TDK\'de kontrol et, sözlükte kalacaksa “Kalsın” de):</div>' +
            '<div style="max-height:180px;overflow:auto;margin-top:4px"><table style="width:100%;border-collapse:collapse;font-size:.88em">' +
            sup.map(x => '<tr style="border-top:1px solid var(--border)"><td style="padding:4px 8px;font-weight:700">' + esc(x.kelime) + '</td>' +
              '<td style="padding:4px 8px;color:var(--text2)">' + esc(x.neden || '') + '</td>' +
              '<td style="padding:4px 8px;white-space:nowrap">' + tdkLink(x.kelime) +
              ' <button type="button" class="btn btn-sm tdk-kalsin" data-k="' + esc(x.kelime) + '">Kalsın</button></td></tr>').join('') +
            '</table></div>'
          : '') +
        '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
          '<input type="text" id="tdkDeneKelime" maxlength="15" placeholder="TDK\'de dene (örn. selfi)" ' +
            'style="flex:1;min-width:160px;padding:7px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg2);color:var(--text)">' +
          '<button type="button" class="btn btn-sm" id="tdkDene">🔎 TDK\'de dene</button>' +
        '</div><div id="tdkDeneSonuc" style="min-height:1.1em;font-size:.84em;margin-top:6px;color:var(--text2)"></div>' +
        '</div>';
      kutu.querySelectorAll('.tdk-kalsin').forEach(b => b.addEventListener('click', () => {
        b.disabled = true;
        api(BACKEND + '/api/tdk/supheli', { kelime: b.dataset.k }, 'POST').then(() => renderTdkKutu(kutu, yenile));
      }));
      const dene = () => {
        const inp = kutu.querySelector('#tdkDeneKelime'), out = kutu.querySelector('#tdkDeneSonuc');
        const k = String((inp && inp.value) || '').trim();
        if (!k || !out) return;
        out.textContent = '🔎 Soruluyor… (TDK sık sorguyu engellediği için 30 sn sürebilir)';
        api(BACKEND + '/api/tdk/dene', { kelime: k }, 'POST').then(x => {
          const s = x && x.sonuc;
          if (!s) { out.textContent = '⚠️ Cevap alınamadı.'; return; }
          const METIN = { var: '✅ TDK\'de var', yok: '✘ TDK\'de yok', erisilemedi: '⚠️ TDK\'ye ulaşılamadı',
                          gecersiz: '✘ Geçersiz (2-15 Türkçe harf)', kapali: '⏹ Canlı doğrulama kapalı' };
          out.textContent = (METIN[s.durum] || s.durum) + (s.neden ? ' — ' + s.neden : '') +
            (x.sozlukte ? ' · oyun sözlüğünde var' : ' · oyun sözlüğünde yok');
        });
      };
      const db = kutu.querySelector('#tdkDene');
      if (db) db.addEventListener('click', dene);
      const di = kutu.querySelector('#tdkDeneKelime');
      if (di) di.addEventListener('keydown', e => { if (e.key === 'Enter') dene(); });
    }).catch(() => { kutu.innerHTML = '<div style="color:var(--text2);font-size:.86em">TDK durumu okunamadı.</div>'; });
  }

  /* ================== SEKME 4: TURNUVALAR ==================
     Kullanıcının isteği: "Turnuva günü ve saatleri tamamen kurucu
     tarafından ayarlanır." Buradan oyun, ad, KAYIT penceresi, BAŞLANGIÇ/
     BİTİŞ saati, kontenjan ve bildirimlere eklenecek özel not girilir;
     ayrıca erteleme/iptal duyurusu yapılır.

     Turnuva mantığı sunucudadır (tournament-server.js) — burası yalnız
     formu gösterip uçlara yazar. */
  let tournCache = [];

  function yerelZamanDegeri(ms) {
    // <input type="datetime-local"> YEREL saat ister; ISO'ya çevirirken
    // UTC'ye kaymasın diye zaman dilimi farkı elle düşülür.
    if (!ms) return '';
    const d = new Date(Number(ms) - new Date(Number(ms)).getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 16);
  }
  function zamanMs(deger) {
    if (!deger) return null;
    const t = new Date(deger).getTime();
    return Number.isFinite(t) ? t : null;
  }
  const TURNUVA_DURUM = {
    taslak: 'Kayıtlar açılmadı', kayit: 'Kayıtlar açık', hazir: 'Başlamayı bekliyor',
    devam: 'Devam ediyor', bitti: 'Tamamlandı', iptal: 'İptal', ertelendi: 'Ertelendi'
  };

  async function fetchTournaments() {
    const r = await api(BACKEND + '/api/admin/tournaments', null, 'GET');
    return (r && r.ok) ? (r.liste || []) : [];
  }

  function turnuvaSatiri(t) {
    const g = (window.GAMES && window.GAMES[t.gameId]) || { name: t.gameId, icon: '🎮' };
    const tarih = ms => ms ? new Date(Number(ms)).toLocaleString('tr-TR',
      { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
    return `
      <div style="border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-bottom:8px;background:var(--bg2)">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span style="font-size:1.2em">${g.icon}</span>
          <b style="flex:1;min-width:120px">${esc(t.ad)}</b>
          <span style="font-size:.76em;color:var(--text3)">${esc(g.name)}</span>
          <span style="font-size:.74em;font-weight:800;padding:3px 9px;border-radius:999px;background:var(--bg3)">${TURNUVA_DURUM[t.durum] || t.durum}</span>
        </div>
        <div style="font-size:.78em;color:var(--text3);margin-top:6px">
          Kayıt: ${tarih(t.kayitAcilis)} – ${tarih(t.kayitKapanis)} · Başlangıç: ${tarih(t.baslangic)}
          · Katılımcı: ${t.katilimci}/${t.kapasite}
        </div>
        ${t.not ? `<div style="font-size:.78em;margin-top:5px;color:#ffcf82">📌 ${esc(t.not)}</div>` : ''}
        <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
          <button type="button" data-t-duzen="${esc(t.id)}" style="border:1px solid var(--border);background:var(--bg3);color:var(--text);border-radius:8px;padding:5px 10px;cursor:pointer;font-size:.8em">✏️ Düzenle</button>
          <button type="button" data-t-duyuru="${esc(t.id)}" style="border:1px solid var(--border);background:var(--bg3);color:var(--text);border-radius:8px;padding:5px 10px;cursor:pointer;font-size:.8em">📣 Duyuru / Ertele</button>
          <button type="button" data-t-sil="${esc(t.id)}" style="border:1px solid var(--danger,#ff7675);background:transparent;color:var(--danger,#ff7675);border-radius:8px;padding:5px 10px;cursor:pointer;font-size:.8em">🗑️ Sil</button>
        </div>
      </div>`;
  }

  function turnuvaFormu(t) {
    const oyunlar = Object.keys(window.GAMES || { chess: 1 });
    const secili = t ? t.gameId : oyunlar[0];
    const inp = 'padding:8px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);width:100%';
    return `
      <div style="border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:14px;background:var(--bg2)">
        <div style="font-weight:800;margin-bottom:8px">${t ? '✏️ Turnuvayı düzenle' : '➕ Yeni turnuva'}</div>
        <input type="hidden" id="tfId" value="${t ? esc(t.id) : ''}">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">
          <label style="font-size:.8em;color:var(--text3)">Oyun
            <select id="tfGame" style="${inp}">
              ${oyunlar.map(gid => `<option value="${gid}"${gid === secili ? ' selected' : ''}>${esc((window.GAMES[gid] || {}).name || gid)}</option>`).join('')}
            </select></label>
          <label style="font-size:.8em;color:var(--text3)">Turnuva adı
            <input id="tfAd" style="${inp}" value="${t ? esc(t.ad) : ''}" placeholder="Cumartesi Kupası"></label>
          <label style="font-size:.8em;color:var(--text3)">Kayıt açılışı
            <input id="tfKayitAc" type="datetime-local" style="${inp}" value="${yerelZamanDegeri(t && t.kayitAcilis)}"></label>
          <label style="font-size:.8em;color:var(--text3)">Kayıt kapanışı
            <input id="tfKayitKapa" type="datetime-local" style="${inp}" value="${yerelZamanDegeri(t && t.kayitKapanis)}"></label>
          <label style="font-size:.8em;color:var(--text3)">Turnuva başlangıcı
            <input id="tfBas" type="datetime-local" style="${inp}" value="${yerelZamanDegeri(t && t.baslangic)}"></label>
          <label style="font-size:.8em;color:var(--text3)">Öngörülen bitiş
            <input id="tfBit" type="datetime-local" style="${inp}" value="${yerelZamanDegeri(t && t.bitis)}"></label>
          <label style="font-size:.8em;color:var(--text3)">Kontenjan
            <select id="tfKap" style="${inp}">
              ${[4, 8, 16, 32, 64].map(n => `<option value="${n}"${t && t.kapasite === n ? ' selected' : ''}>${n} kişi</option>`).join('')}
            </select></label>
        </div>
        <label style="font-size:.8em;color:var(--text3);display:block;margin-top:10px">Bildirimlere eklenecek özel not (isteğe bağlı)
          <textarea id="tfNot" rows="2" style="${inp};resize:vertical" placeholder="Örn. Maçlar 10 dakikalıktır, geç kalan hükmen kaybeder.">${t ? esc(t.not || '') : ''}</textarea></label>
        <div style="font-size:.76em;color:var(--text3);margin-top:8px">
          Kayıtlar açılınca herkese, kontenjan dolunca yine herkese bildirim gider.
          Kayıt olan üyeye ayrıca kendi bildirimi ulaşır.
        </div>
        <div style="display:flex;gap:8px;margin-top:10px">
          <button type="button" id="tfKaydet" style="background:linear-gradient(135deg,#6c5ce7,#8f7bff);color:#fff;border:none;padding:9px 18px;border-radius:9px;font-weight:800;cursor:pointer">💾 Kaydet</button>
          ${t ? '<button type="button" id="tfIptalEt" style="border:1px solid var(--border);background:var(--bg3);color:var(--text);border-radius:9px;padding:9px 14px;cursor:pointer">Vazgeç</button>' : ''}
        </div>
      </div>`;
  }

  function renderTournTab(body, duzenlenen) {
    body.innerHTML = turnuvaFormu(duzenlenen || null) +
      '<div style="font-weight:800;margin-bottom:6px">🏆 Turnuvalar</div>' +
      '<div id="adminTournList" style="color:var(--text3);font-size:.85em">Yükleniyor…</div>';

    const kaydet = document.getElementById('tfKaydet');
    if (kaydet) kaydet.addEventListener('click', async () => {
      const govde = {
        id: (document.getElementById('tfId').value || '') || undefined,
        gameId: document.getElementById('tfGame').value,
        ad: document.getElementById('tfAd').value.trim(),
        kayitAcilis: zamanMs(document.getElementById('tfKayitAc').value),
        kayitKapanis: zamanMs(document.getElementById('tfKayitKapa').value),
        baslangic: zamanMs(document.getElementById('tfBas').value),
        bitis: zamanMs(document.getElementById('tfBit').value),
        kapasite: Number(document.getElementById('tfKap').value),
        not: document.getElementById('tfNot').value.trim()
      };
      if (!govde.ad) return toast('⚠️ Turnuvaya bir ad verin.', 'error');
      kaydet.disabled = true;
      const r = await api(BACKEND + '/api/admin/tournaments', govde, 'POST');
      kaydet.disabled = false;
      if (r && r.ok) { toast('✅ Turnuva kaydedildi.', 'success'); renderTournTab(body); }
      else toast('⚠️ ' + ((r && r.error) || 'Kaydedilemedi.'), 'error');
    });
    const vazgec = document.getElementById('tfIptalEt');
    if (vazgec) vazgec.addEventListener('click', () => renderTournTab(body));

    fetchTournaments().then(liste => {
      tournCache = liste;
      const el = document.getElementById('adminTournList');
      if (!el) return;
      el.innerHTML = liste.length
        ? liste.map(turnuvaSatiri).join('')
        : '<div style="padding:18px;text-align:center">Henüz turnuva yok. Yukarıdan yeni bir turnuva kurun.</div>';

      el.querySelectorAll('[data-t-duzen]').forEach(b => b.addEventListener('click', () => {
        const t = tournCache.find(x => x.id === b.getAttribute('data-t-duzen'));
        if (t) renderTournTab(body, t);
      }));
      el.querySelectorAll('[data-t-duyuru]').forEach(b => b.addEventListener('click', async () => {
        const id = b.getAttribute('data-t-duyuru');
        const metin = window.prompt('Tüm kullanıcılara gidecek duyuru:\n\n(Örn. "Turnuva teknik nedenle 1 saat ertelendi.")');
        if (!metin) return;
        const durum = window.confirm('Turnuva ERTELENDİ olarak işaretlensin mi?\n\nTamam = ertelendi, İptal = durum değişmesin')
          ? 'ertelendi' : undefined;
        const r = await api(BACKEND + '/api/admin/tournaments/' + id + '/duyuru', { metin, durum }, 'POST');
        if (r && r.ok) { toast('📣 Duyuru gönderildi.', 'success'); renderTournTab(body); }
        else toast('⚠️ ' + ((r && r.error) || 'Gönderilemedi.'), 'error');
      }));
      el.querySelectorAll('[data-t-sil]').forEach(b => b.addEventListener('click', async () => {
        if (!window.confirm('Turnuva silinsin mi? Bu işlem geri alınamaz.')) return;
        const r = await api(BACKEND + '/api/admin/tournaments/' + b.getAttribute('data-t-sil'), null, 'DELETE');
        if (r && r.ok) { toast('Turnuva silindi.', 'info'); renderTournTab(body); }
        else toast('⚠️ ' + ((r && r.error) || 'Silinemedi.'), 'error');
      }));
    });
  }

  // ---------- SEKME 1: Kullanıcı & Roller ----------
  /* ÜYE YAPTIRIMLARI (kullanıcı isteği):
       "üyelere yaptırım uyarlama özelliği gelsin ... tüm sohbetler
        kapatılsın kullanıcının (oyun içi ve genel sohbet) 1 gün, 1 hafta,
        1 ay, 1 yıl, sınırsız, belirli süreli girilen süre de sessizlik.
        Kısıtlama getirildiğinde ilgili kullanıcıya bildirim gider ...
        şimdilik sadece mesaj ve sohbet kısıtlaması yaptırımı uygulansın"

     Veri yolu: yaptırım uçları HER ORTAMDA Render'dadır (oyun sunucusu
     kısıtlamayı anında uygulayan taraf odur). Render kalıcı kaydı üyelik
     katmanına yazar — yerelde SQLite, üretimde Yöncü MySQL. Kurucu
     doğrulaması sunucuda (requireAdmin); buradaki arayüz yalnız görünüm. */
  let sanctionMap = {};        // userId -> aktif yaptırım
  let historyMap = {};         // userId -> TÜM uyarı geçmişi (eskiden yeniye)
  let sanctionOpts = null;     // sunucudan gelen süre/tür seçenekleri
  let sanctionUser = null;     // penceresi açık olan üye

  // Yaptırım listesi — Yöncü sayfasında PHP'ye DOĞRUDAN (kalıcı kayıt,
  // güvenilir), diğerinde Render'a: aynı "gamesGet gibi davran" mantığı
  // (bkz. fetchSettings) — Render'ın X-GV-Key'li PHP çağrısı Yöncü'nün
  // DDoS koruması tarafından engellenebiliyor ("boş cevap" hatası).
  async function fetchSanctions() {
    const r = isYoncuPage()
      ? await api('/api/social.php?action=sanctionList', null, 'GET')
      : await api(BACKEND + '/api/admin/sanctions', null, 'GET');
    const m = {};
    if (r && r.ok) (r.liste || []).forEach(y => { m[Number(y.userId)] = y; });
    return m;
  }
  /* UYARI GEÇMİŞİ (kullanıcı isteği: "Uyarılar" sütunu + "Notlar").
     Yürürlükteki listeden farkı: KALDIRILMIŞ ve SÜRESİ DOLMUŞ kayıtlar da
     gelir. Tek çağrıda tüm üyelerin geçmişi alınır; panel hem "kaç uyarı"
     rozetini hem de ayrıntı penceresini bundan üretir (katlamalı ceza). */
  async function fetchSanctionHistory() {
    const r = isYoncuPage()
      ? await api('/api/social.php?action=sanctionHistory', null, 'GET')
      : await api(BACKEND + '/api/admin/sanctions/history', null, 'GET');
    const m = {};
    if (r && r.ok) {
      (r.liste || []).forEach(y => {
        const uid = Number(y.userId);
        if (!(uid > 0)) return;
        (m[uid] = m[uid] || []).push(y);
      });
      // Eskiden yeniye: "kaçıncı uyarı" sırası buradan çıkar.
      Object.keys(m).forEach(k => m[k].sort((a, b) => (a.baslangic || 0) - (b.baslangic || 0)));
    }
    return m;
  }

  /* Bir yaptırımın SÜRESİNİ insan diliyle yaz: veritabanında süre alanı
     yoktur, bitiş − başlangıç farkından türetilir (süresiz = null). */
  function sureMetni(y) {
    if (!y || y.bitis == null) return 'süresiz';
    const ms = Number(y.bitis) - Number(y.baslangic || 0);
    if (!(ms > 0)) return 'süresiz';
    const dk = Math.round(ms / 60000);
    if (dk < 60) return dk + ' dakika';
    const saat = Math.round(dk / 60);
    if (saat < 24) return saat + ' saat';
    const gun = Math.round(saat / 24);
    if (gun < 7) return gun + ' gün';
    const hafta = Math.round(gun / 7);
    if (gun < 30) return hafta + ' hafta';
    const ay = Math.round(gun / 30);
    if (ay < 12) return ay + ' ay';
    return Math.round(ay / 12) + ' yıl';
  }

  /* "Uyarılar" hücresi: hiç uyarı yoksa YEŞİL "Temiz"; varsa BEYAZ yazılı
     "Notlar" düğmesi (kaç uyarı olduğu rozette). */
  function uyariHucresi(u) {
    const list = historyMap[Number(u.id)] || [];
    if (!list.length) {
      return '<span style="color:#00b894;font-weight:800;font-size:.78em">✓ Temiz</span>';
    }
    return `<button type="button" data-notes-uid="${u.id}" data-notes-name="${esc(u.name)}"
      style="border:1px solid var(--border);background:var(--bg3);color:#fff;border-radius:8px;padding:5px 10px;cursor:pointer;font-size:.8em;font-weight:700">
      📝 Notlar <span style="opacity:.75">(${list.length})</span></button>`;
  }

  /* "Notlar" penceresi: hangi tarihte, KAÇINCI uyarı, ne kadar süreyle ve
     gerekçesi — kurucu katlamalı cezayı buna bakarak verir. */
  function openNotesModal(user) {
    let m = document.getElementById('adminNotesModal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal-bg';
      m.id = 'adminNotesModal';
      m.innerHTML = '<div class="modal" style="max-width:560px"><div id="adminNotesBody"></div></div>';
      document.body.appendChild(m);
      m.addEventListener('click', e => { if (e.target === m) GV.hideModal('adminNotesModal'); });
    }
    const list = (historyMap[Number(user.id)] || []).slice();
    const now = Date.now();
    const satir = (y, i) => {
      const aktif = !y.kaldirildi && (y.bitis == null || Number(y.bitis) > now);
      const durum = aktif
        ? '<span style="color:#ff7675;font-weight:800">● Yürürlükte</span>'
        : (y.kaldirildi
            ? '<span style="color:var(--text3)">Kurucu kaldırdı</span>'
            : '<span style="color:var(--text3)">Süresi doldu</span>');
      return `<div style="border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-bottom:8px;background:var(--bg2)">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px">
          <b style="font-size:.9em">${i + 1}. uyarı</b>
          <span style="font-size:.8em;color:var(--text2)">${trDateTime(y.baslangic)}</span>
        </div>
        <div style="font-size:.84em;color:var(--text2)">Süre: <b style="color:var(--text)">${esc(sureMetni(y))}</b> · ${durum}</div>
        ${y.sebep ? `<div style="font-size:.82em;color:var(--text3);margin-top:4px">Gerekçe: ${esc(y.sebep)}</div>` : ''}
      </div>`;
    };
    document.getElementById('adminNotesBody').innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
        <b style="font-size:1.02em">📝 ${esc(user.name || 'Üye')} — Uyarı Geçmişi</b>
        <span style="cursor:pointer;color:var(--text3)" onclick="GV.hideModal('adminNotesModal')">✕</span>
      </div>
      <div style="font-size:.78em;color:var(--text3);margin-bottom:12px">
        Toplam <b style="color:var(--text)">${list.length}</b> uyarı. Katlamalı ceza için bir sonraki
        yaptırımı bu geçmişe bakarak belirleyebilirsiniz.
      </div>
      <div style="max-height:52vh;overflow:auto">${list.map(satir).join('') || '<div style="color:var(--text3);font-size:.85em">Kayıt yok.</div>'}</div>`;
    GV.showModal('adminNotesModal');
  }

  /* ==================== ŞİKAYETLER ====================
     Kullanıcı isteği: "Kurucu panelinde Şikayetler alanı olacak, şikayet
     eden, şikayet edilen, tarih, oyun odası ve bilgisi ve oyun masası
     içerisinde gerçekleştirilen tüm sohbet kurucu panelinde 'Sohbet'
     tıkladığında pop-up'ta detaylı olarak gözüksün (sohbet uzunsa scroll
     down olsun). Şikayetler butonu içerisinde 2 ayrı sekme olsun:
     1. oyun içi sohbetler, 2. genel sohbet." */
  let reportTab = 'room';      // 'room' (oyun içi) | 'global' (genel sohbet)
  let reportCache = [];        // son çekilen liste (Sohbet penceresi buradan okur)

  const GEREKCE_ADI = {
    kufur: 'Küfür / hakaret', cinsel: 'Cinsel içerik / taciz',
    nefret: 'Nefret söylemi / zorbalık', din_siyaset: 'Dini veya siyasi kışkırtma',
    dolandirici: 'Dolandırıcılık / para talebi', reklam: 'Reklam / spam',
    hile: 'Hile / oyun bozma', kisisel_veri: 'Kişisel bilgi paylaşımı',
    tehdit: 'Tehdit / şiddet', diger: 'Diğer'
  };

  async function fetchReports(scope) {
    const r = isYoncuPage()
      ? await api('/api/social.php?action=reportList&scope=' + scope, null, 'GET')
      : await api(BACKEND + '/api/admin/reports?scope=' + scope, null, 'GET');
    return (r && r.ok) ? (r.liste || []) : [];
  }

  function renderReportsTab(body) {
    const sekme = (id, ad) => `<button type="button" data-rtab="${id}"
      style="padding:8px 14px;border:none;border-radius:9px;font-weight:700;cursor:pointer;font-size:.85em;${
        reportTab === id ? 'background:var(--primary);color:#fff' : 'background:var(--bg3);color:var(--text2)'}">${ad}</button>`;
    body.innerHTML = `
      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">
        ${sekme('room', '🎲 Oyun İçi Sohbetler')}
        ${sekme('global', '🌐 Genel Sohbet')}
      </div>
      <div style="font-size:.76em;color:var(--text3);margin-bottom:10px">
        Şikayet anında o sohbetin kaydı dondurulur (oyun içi: masanın son mesajları,
        genel sohbet: son 1 dakika). <b>Sohbet</b> düğmesiyle dökümü okuyabilirsiniz.
      </div>
      <div id="adminReportList"><div style="text-align:center;padding:24px;color:var(--text2)">⏳ Şikayetler yükleniyor...</div></div>`;
    body.querySelectorAll('[data-rtab]').forEach(b => b.addEventListener('click', () => {
      reportTab = b.getAttribute('data-rtab');
      renderReportsTab(body);
    }));
    paintReports();
  }

  function paintReports() {
    const wrap = document.getElementById('adminReportList');
    if (!wrap) return;
    fetchReports(reportTab).then(liste => {
      reportCache = liste || [];
      if (!reportCache.length) {
        wrap.innerHTML = `<div style="text-align:center;padding:28px;color:var(--text3);font-size:.9em">
          ✅ Bu bölümde şikayet yok.</div>`;
        return;
      }
      wrap.innerHTML = `
        <div style="border:1px solid var(--border);border-radius:12px;overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;font-size:.86em;min-width:680px">
            <thead><tr style="background:var(--bg3);text-align:left">
              <th style="padding:10px 12px">ŞİKAYET EDEN</th>
              <th style="padding:10px 12px">ŞİKAYET EDİLEN</th>
              <th style="padding:10px 12px">GEREKÇE</th>
              <th style="padding:10px 12px">TARİH</th>
              ${reportTab === 'room' ? '<th style="padding:10px 12px">OYUN / MASA</th>' : ''}
              <th style="padding:10px 12px;text-align:right">SOHBET</th>
            </tr></thead>
            <tbody>${reportCache.map(satirHtml).join('')}</tbody>
          </table>
        </div>`;
      wrap.querySelectorAll('[data-rep-id]').forEach(b => b.addEventListener('click', () => {
        const rec = reportCache.find(x => Number(x.id) === Number(b.getAttribute('data-rep-id')));
        if (rec) openTranscriptModal(rec);
      }));
    }).catch(e => {
      wrap.innerHTML = `<div style="text-align:center;padding:26px;color:#ff7675">⚠️ ${esc(e.message || 'Yüklenemedi')}</div>`;
    });
  }

  function satirHtml(r) {
    const oyun = (window.GAMES && window.GAMES[r.oyunId] && window.GAMES[r.oyunId].name) || r.oyunId || '—';
    return `<tr style="border-top:1px solid var(--border)">
      <td style="padding:10px 12px;color:var(--text2)">${esc(r.sikayetEden || '—')}</td>
      <td style="padding:10px 12px;font-weight:700;color:var(--accent)">${esc(r.sikayetEdilen || '—')}</td>
      <td style="padding:10px 12px">
        <span style="background:rgba(255,118,117,.15);color:#ff7675;font-weight:700;font-size:.82em;padding:3px 8px;border-radius:8px;white-space:nowrap">${esc(GEREKCE_ADI[r.gerekce] || r.gerekce)}</span>
      </td>
      <td style="padding:10px 12px;color:var(--text2);white-space:nowrap">${trDateTime(r.tarih)}</td>
      ${reportTab === 'room'
        ? `<td style="padding:10px 12px;color:var(--text2);white-space:nowrap">${esc(oyun)}${r.odaId ? ' · #' + esc(r.odaId) : ''}</td>`
        : ''}
      <td style="padding:10px 12px;text-align:right;white-space:nowrap">
        <button type="button" data-rep-id="${r.id}" style="border:1px solid var(--border);background:var(--bg3);color:#fff;border-radius:8px;padding:5px 11px;cursor:pointer;font-size:.8em;font-weight:700">💬 Sohbet <span style="opacity:.7">(${(r.dokum || []).length})</span></button>
      </td>
    </tr>`;
  }

  /* Sohbet dökümü penceresi — uzun sohbetlerde KAYDIRMALI (scroll). */
  function openTranscriptModal(r) {
    let m = document.getElementById('adminChatModal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal-bg';
      m.id = 'adminChatModal';
      m.innerHTML = '<div class="modal" style="max-width:620px"><div id="adminChatBody"></div></div>';
      document.body.appendChild(m);
      m.addEventListener('click', e => { if (e.target === m) GV.hideModal('adminChatModal'); });
    }
    const oyun = (window.GAMES && window.GAMES[r.oyunId] && window.GAMES[r.oyunId].name) || r.oyunId || '—';
    const saat = ts => {
      const d = new Date(Number(ts) || 0);
      return isNaN(d.getTime()) ? '' : ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2);
    };
    const suclu = String(r.sikayetEdilen || '').toLowerCase();
    const satir = mm => {
      const vurgulu = String(mm.name || '').toLowerCase() === suclu;
      return `<div style="padding:7px 9px;border-radius:9px;margin-bottom:5px;background:${vurgulu ? 'rgba(255,118,117,.12)' : 'rgba(255,255,255,.04)'};border:1px solid ${vurgulu ? 'rgba(255,118,117,.35)' : 'var(--border)'}">
        <div style="display:flex;justify-content:space-between;gap:8px;font-size:.76em;margin-bottom:2px">
          <b style="color:${vurgulu ? '#ff7675' : 'var(--accent)'}">${esc(mm.name || 'Oyuncu')}</b>
          <span style="color:var(--text3)">${saat(mm.ts)}</span>
        </div>
        <div style="font-size:.86em;color:var(--text);word-break:break-word">${esc(mm.text || '')}</div>
      </div>`;
    };
    document.getElementById('adminChatBody').innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <b style="font-size:1.02em">💬 Şikayet Sohbet Dökümü</b>
        <span style="cursor:pointer;color:var(--text3)" onclick="GV.hideModal('adminChatModal')">✕</span>
      </div>
      <div style="font-size:.8em;color:var(--text2);line-height:1.6;margin-bottom:10px;border:1px solid var(--border);border-radius:10px;padding:9px 11px;background:var(--bg2)">
        <div><b>Şikayet eden:</b> ${esc(r.sikayetEden || '—')}</div>
        <div><b>Şikayet edilen:</b> <span style="color:#ff7675;font-weight:700">${esc(r.sikayetEdilen || '—')}</span></div>
        <div><b>Gerekçe:</b> ${esc(GEREKCE_ADI[r.gerekce] || r.gerekce)}</div>
        <div><b>Tarih:</b> ${trDateTime(r.tarih)}</div>
        ${r.scope === 'room' ? `<div><b>Oyun / Masa:</b> ${esc(oyun)}${r.odaId ? ' · #' + esc(r.odaId) : ''}</div>`
                             : '<div><b>Kaynak:</b> Genel sohbet (son 1 dakika)</div>'}
        ${r.not ? `<div style="margin-top:4px"><b>Not:</b> ${esc(r.not)}</div>` : ''}
      </div>
      <div style="max-height:46vh;overflow:auto;padding-right:4px">
        ${(r.dokum || []).length ? (r.dokum || []).map(satir).join('')
          : '<div style="color:var(--text3);font-size:.85em;text-align:center;padding:16px">Bu şikayet için kayıtlı mesaj yok.</div>'}
      </div>`;
    GV.showModal('adminChatModal');
  }

  async function fetchSanctionOpts() {
    if (sanctionOpts) return sanctionOpts;
    // Bu uç statiktir (PHP'ye gitmez, Render'ın kendi sabit tanımıdır) —
    // her ortamda Render'dan okunur, artık requireAdmin() imzalı belgeyle
    // (attestation) PHP'ye ulaşmadan da doğru çalışıyor.
    const r = await api(BACKEND + '/api/admin/sanctions/options', null, 'GET');
    // Sunucuya ulaşılamazsa panel yine de çalışsın (aynı kimlikler).
    sanctionOpts = (r && r.ok) ? r : {
      sureler: [{ id: '1g', etiket: '1 Gün', ms: 86400000 }, { id: '1h', etiket: '1 Hafta', ms: 7 * 86400000 },
                { id: '1a', etiket: '1 Ay', ms: 30 * 86400000 }, { id: '1y', etiket: '1 Yıl', ms: 365 * 86400000 },
                { id: 'sinirsiz', etiket: 'Sınırsız', ms: null }, { id: 'ozel', etiket: 'Belirli süre (dakika)', ms: 0 }],
      turler: [{ id: 'chat', etiket: 'Sohbet ve mesaj kısıtlaması',
                 aciklama: 'Oyun içi (masa) ve genel sohbete mesaj gönderemez.' }],
      ozelMaxDakika: 525600
    };
    return sanctionOpts;
  }

  // "2 gün 3 saat" gibi kalan süre metni (sunucudaki sureMetni ile aynı dil).
  function kalanSure(bitis) {
    if (bitis == null) return 'süresiz';
    const ms = Number(bitis) - Date.now();
    if (ms <= 0) return 'doldu';
    const dk = Math.floor(ms / 60000);
    const gun = Math.floor(dk / 1440), saat = Math.floor((dk % 1440) / 60);
    if (gun >= 365) return Math.floor(gun / 365) + ' yıl';
    if (gun > 0) return gun + ' gün' + (saat ? ' ' + saat + ' saat' : '');
    if (saat > 0) return saat + ' saat';
    return Math.max(1, dk) + ' dakika';
  }

  function renderUsersTab(body) {
    body.innerHTML = '<div style="text-align:center;padding:26px;color:var(--text2)">⏳ Üyeler yükleniyor...</div>';
    Promise.all([fetchUsers(), fetchSanctions(), fetchSanctionHistory()]).then(([r, sm, hist]) => {
      if (!r.ok) { body.innerHTML = `<div style="text-align:center;padding:26px;color:#ff7675">⚠️ ${esc(r.error || 'Yüklenemedi')}</div>`; return; }
      usersLoaded = true;
      sanctionMap = sm || {};
      historyMap = hist || {};
      const users = r.users || [];
      const kisitli = Object.keys(sanctionMap).length;
      body.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
          <div style="font-weight:800;font-size:.95em">TÜM KULLANICILAR (${users.length})</div>
          ${kisitli ? `<span style="background:rgba(255,118,117,.15);color:#ff7675;font-weight:800;font-size:.75em;padding:4px 9px;border-radius:8px">🔇 ${kisitli} kısıtlı üye</span>` : ''}
        </div>
        <div style="font-size:.76em;color:var(--text3);margin-bottom:10px">Yaptırım uygulanan üyeye <b>anında bildirim</b> gider; oyun içi ve genel sohbete mesaj gönderemez.</div>
        <div style="border:1px solid var(--border);border-radius:12px;overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;font-size:.88em;min-width:640px">
            <thead><tr style="background:var(--bg3);text-align:left">
              <th style="padding:10px 14px">KULLANICI</th>
              <th style="padding:10px 14px">KATILIM</th>
              <th style="padding:10px 14px">DURUM</th>
              <th style="padding:10px 14px">UYARILAR</th>
              <th style="padding:10px 14px;text-align:right">ROL / İŞLEM</th>
            </tr></thead>
            <tbody>
              ${users.map(u => userRow(u)).join('')}
            </tbody>
          </table>
        </div>`;
      /* ⚠ ÇAKIŞMA NOTU: bu düğmelerde eskiden `data-uid` vardı. js/social.js
         sayfanın TAMAMINDA `[data-uid]` taşıyan her öğeye tıklanınca profil
         penceresini açan tek bir dinleyici kuruyor — bu yüzden "Yaptırım"a
         basınca yaptırım penceresiyle BİRLİKTE üye profili de açılıyordu.
         Düğmeler artık `data-sanc-uid` kullanır; `data-uid` yalnız üye
         ADINDA durur, böylece "isme tıkla → bilgileri gör" çalışır. */
      // "Notlar" → o üyenin uyarı geçmişi (tarih, kaçıncı uyarı, süre).
      body.querySelectorAll('[data-notes-uid]').forEach(b => b.addEventListener('click', e => {
        e.stopPropagation();
        const uid = Number(b.getAttribute('data-notes-uid'));
        const user = users.find(x => Number(x.id) === uid);
        openNotesModal(user || { id: uid, name: b.getAttribute('data-notes-name') || 'Üye' });
      }));
      body.querySelectorAll('[data-sanc]').forEach(b => b.addEventListener('click', e => {
        e.stopPropagation();
        const uid = Number(b.getAttribute('data-sanc-uid'));
        const user = users.find(x => Number(x.id) === uid);
        if (!user) return;
        if (b.getAttribute('data-sanc') === 'lift') liftSanction(user, body);
        else openSanctionModal(user, body);
      }));
    }).catch(e => {
      body.innerHTML = `<div style="text-align:center;padding:26px;color:#ff7675">⚠️ ${esc(e.message || 'Bağlantı hatası')}</div>`;
    });
  }

  function userRow(u) {
    const y = sanctionMap[Number(u.id)];
    const kurucu = u.role === 'kurucu';
    return `
      <tr style="border-top:1px solid var(--border)">
        <td style="padding:11px 14px">
          <div ${kurucu ? '' : `data-uid="${u.id}"`} style="font-weight:700;color:var(--accent)${kurucu ? '' : ';cursor:pointer'}"
               ${kurucu ? '' : 'title="Üye bilgilerini aç"'}>${esc(u.name)}</div>
          <div style="font-size:.82em;color:var(--text3)">${esc(u.email)}</div>
        </td>
        <td style="padding:11px 14px;color:var(--text2)">${trDate(u.createdAt)}</td>
        <td style="padding:11px 14px">
          ${y
            ? `<span title="${esc(y.sebep || 'Gerekçe belirtilmedi')}" style="background:rgba(255,118,117,.15);color:#ff7675;font-weight:800;font-size:.76em;padding:4px 9px;border-radius:8px;white-space:nowrap">🔇 Sohbet kısıtlı · ${esc(kalanSure(y.bitis))}</span>`
            : '<span style="color:#00b894;font-weight:700;font-size:.78em">✓ Kısıtlama yok</span>'}
        </td>
        <td style="padding:11px 14px;white-space:nowrap">${uyariHucresi(u)}</td>
        <td style="padding:11px 14px;text-align:right;white-space:nowrap">
          ${kurucu
            ? '<span style="background:rgba(253,203,110,.18);color:#fdcb6e;font-weight:800;font-size:.8em;padding:4px 10px;border-radius:8px">KURUCU (SİZ)</span>'
            : `<span style="background:var(--bg3);color:var(--text2);font-weight:700;font-size:.8em;padding:4px 10px;border-radius:8px">Üye</span>
               <button type="button" data-sanc="open" data-sanc-uid="${u.id}" style="margin-left:6px;border:1px solid var(--border);background:var(--bg3);color:var(--text);border-radius:8px;padding:5px 10px;cursor:pointer;font-size:.8em">⚖️ Yaptırım</button>
               ${y ? `<button type="button" data-sanc="lift" data-sanc-uid="${u.id}" style="margin-left:4px;border:none;background:rgba(0,184,148,.15);color:#00b894;border-radius:8px;padding:5px 10px;cursor:pointer;font-size:.8em;font-weight:700">✓ Kaldır</button>` : ''}`}
        </td>
      </tr>`;
  }

  // ---- Yaptırım penceresi ----
  function sanctionModal() {
    let m = document.getElementById('adminSanctionModal');
    if (m) return m;
    m = document.createElement('div');
    m.className = 'modal-bg';
    m.id = 'adminSanctionModal';
    m.innerHTML = `
      <div class="modal" style="max-width:480px;width:94%;padding:0;overflow:hidden">
        <div style="background:linear-gradient(135deg,#d63031,#ff7675);padding:14px 18px;display:flex;justify-content:space-between;align-items:center">
          <h3 style="margin:0;font-size:1.05em;color:#fff">⚖️ Üyeye Yaptırım Uygula</h3>
          <button type="button" style="background:rgba(255,255,255,.25);border:none;color:#fff;width:28px;height:28px;border-radius:50%;cursor:pointer" onclick="GV.hideModal('adminSanctionModal')">✕</button>
        </div>
        <div id="adminSanctionBody" style="padding:16px"></div>
      </div>`;
    document.body.appendChild(m);
    m.addEventListener('click', e => { if (e.target === m) GV.hideModal('adminSanctionModal'); });
    return m;
  }

  async function openSanctionModal(user, listBody) {
    sanctionUser = user;
    const opts = await fetchSanctionOpts();
    const m = sanctionModal();
    const b = m.querySelector('#adminSanctionBody');
    const y = sanctionMap[Number(user.id)];
    b.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
        <div style="width:38px;height:38px;border-radius:50%;background:var(--bg3);display:flex;align-items:center;justify-content:center;font-weight:800">${esc(String(user.name || '?').slice(0, 2).toUpperCase())}</div>
        <div><div style="font-weight:800">${esc(user.name)}</div><div style="font-size:.78em;color:var(--text3)">${esc(user.email)}</div></div>
      </div>
      ${y ? `<div style="background:rgba(255,118,117,.1);border:1px solid rgba(255,118,117,.3);border-radius:10px;padding:9px 12px;font-size:.8em;color:#ff7675;margin-bottom:12px">
               🔇 Bu üye hâlihazırda kısıtlı — kalan süre: <b>${esc(kalanSure(y.bitis))}</b>${y.sebep ? ' · Gerekçe: ' + esc(y.sebep) : ''}.
               <div style="color:var(--text3);margin-top:3px">Yeni yaptırım uygularsanız mevcut kısıtlamanın yerine geçer.</div>
             </div>` : ''}
      <div style="font-weight:800;font-size:.82em;margin-bottom:6px">YAPTIRIM TÜRÜ</div>
      <!-- Şu an TEK tür var (sohbet/mesaj kısıtlaması). Tek seçenekli bir
           radyo düğmesi hem seçim yapılacakmış izlenimi veriyor hem de
           kafa karıştırıyordu; bu yüzden tür SABİT bir bilgi kartı olarak
           gösterilir. İkinci tür eklendiğinde liste yeniden seçilebilir
           hale gelir (aşağıdaki turId bunun için sunucudan okunur). -->
      <div id="sancTurKart" data-tur="${esc(((opts.turler || [])[0] || {}).id || 'chat')}"
           style="display:flex;gap:10px;align-items:flex-start;border:1px solid var(--border);border-radius:10px;padding:11px 13px;margin-bottom:14px;background:var(--bg2)">
        <span style="font-size:1.15em;line-height:1.2">🔇</span>
        <span style="flex:1;min-width:0">
          <b style="font-size:.9em">${esc(((opts.turler || [])[0] || {}).etiket || 'Sohbet ve mesaj kısıtlaması')}</b>
          <div style="font-size:.76em;color:var(--text3);margin-top:2px">${esc(((opts.turler || [])[0] || {}).aciklama || '')}</div>
        </span>
      </div>
      <div style="font-weight:800;font-size:.82em;margin-bottom:6px">SÜRE</div>
      <select id="sancSure" style="width:100%;padding:9px 11px;border-radius:9px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:.88em">
        ${(opts.sureler || []).map(o => `<option value="${esc(o.id)}">${esc(o.etiket)}</option>`).join('')}
      </select>
      <div id="sancOzelWrap" style="display:none;margin-top:8px">
        <input id="sancDakika" type="number" min="1" max="${Number(opts.ozelMaxDakika) || 525600}" placeholder="Süre (dakika)"
          style="width:100%;padding:9px 11px;border-radius:9px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:.88em">
        <div style="font-size:.72em;color:var(--text3);margin-top:4px">Örnek: 90 → 1 saat 30 dakika sessizlik.</div>
      </div>
      <div style="font-weight:800;font-size:.82em;margin:14px 0 6px">GEREKÇE <span style="font-weight:400;color:var(--text3)">(kullanıcıya bildirimde gösterilir)</span></div>
      <textarea id="sancSebep" rows="2" maxlength="240" placeholder="Örn: Sohbette küfür ve hakaret"
        style="width:100%;padding:9px 11px;border-radius:9px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:.86em;resize:vertical"></textarea>
      <div id="sancErr" style="color:#ff7675;font-size:.8em;margin-top:8px;display:none"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
        <button type="button" class="btn btn-sm" onclick="GV.hideModal('adminSanctionModal')">Vazgeç</button>
        <button type="button" id="sancApply" style="background:linear-gradient(135deg,#d63031,#ff7675);color:#fff;border:none;padding:10px 18px;border-radius:9px;font-weight:800;cursor:pointer">⚖️ Yaptırımı Uygula</button>
      </div>`;
    const sel = b.querySelector('#sancSure');
    const ozel = b.querySelector('#sancOzelWrap');
    sel.addEventListener('change', () => { ozel.style.display = sel.value === 'ozel' ? 'block' : 'none'; });
    b.querySelector('#sancApply').addEventListener('click', () => applySanction(listBody));
    if (window.GV && GV.showModal) GV.showModal('adminSanctionModal');
    else m.classList.add('show');
  }

  // Kalıcı yazma: Yöncü sayfasında PHP'ye DOĞRUDAN (güvenilir — tarayıcı
  // DDoS korumasını sorunsuz geçer), diğerinde Render'a (yerel/dev mod,
  // değişmedi). PHP-direkt yoldan sonra Render'a AYRICA "sync" çağrısı
  // yapılır: bu, PHP'ye TEKRAR yazmaz, yalnız Render'ın anlık önbelleğini
  // ve kullanıcıya giden bildirimi tetikler (bkz. server.js
  // /api/admin/sanctions/sync) — tıpkı ayarların tables-apply ile canlıya
  // yansıtılması gibi.
  async function applySanction(listBody) {
    const m = document.getElementById('adminSanctionModal');
    if (!m || !sanctionUser) return;
    const err = m.querySelector('#sancErr');
    const btn = m.querySelector('#sancApply');
    const kart = m.querySelector('#sancTurKart');
    const tur = (kart && kart.getAttribute('data-tur')) || 'chat';
    const sure = m.querySelector('#sancSure').value;
    const dakika = Number(m.querySelector('#sancDakika') ? m.querySelector('#sancDakika').value : 0);
    const sebep = String(m.querySelector('#sancSebep').value || '').trim();
    const goster = msg => { err.textContent = '⚠️ ' + msg; err.style.display = 'block'; };
    err.style.display = 'none';
    if (sure === 'ozel' && !(dakika > 0)) return goster('Süreyi dakika olarak girin.');
    btn.disabled = true; btn.textContent = '⏳ Uygulanıyor...';
    let r;
    if (isYoncuPage()) {
      const opts = await fetchSanctionOpts();
      const secim = (opts.sureler || []).find(s => s.id === sure) || {};
      const sureMs = sure === 'ozel' ? dakika * 60000 : (secim.ms == null ? 0 : Number(secim.ms));
      const php = await api('/api/social.php?action=sanctionApply',
        { uid: sanctionUser.id, tur, sureMs, sebep, byUid: (st8().user || {}).id }, 'POST');
      if (php.ok) {
        const y = php.yaptirim || {};
        await api(BACKEND + '/api/admin/sanctions/sync',
          { userId: sanctionUser.id, tur, action: 'apply', bitis: y.bitis, sebep: y.sebep || sebep }, 'POST');
      }
      r = php;
    } else {
      r = await api(BACKEND + '/api/admin/sanctions',
        { userId: sanctionUser.id, tur, sure, dakika, sebep }, 'POST');
    }
    btn.disabled = false; btn.textContent = '⚖️ Yaptırımı Uygula';
    if (!r.ok) return goster(r.error || 'Yaptırım uygulanamadı.');
    toast('🔇 ' + sanctionUser.name + ' için sohbet kısıtlaması uygulandı — kullanıcıya bildirim gönderildi.', 'success');
    if (window.GV && GV.hideModal) GV.hideModal('adminSanctionModal');
    if (listBody) renderUsersTab(listBody);
  }

  async function liftSanction(user, listBody) {
    if (!window.confirm(user.name + ' üyesinin sohbet kısıtlaması kaldırılsın mı?')) return;
    let r;
    if (isYoncuPage()) {
      const php = await api('/api/social.php?action=sanctionLift',
        { uid: user.id, tur: 'chat', byUid: (st8().user || {}).id }, 'POST');
      if (php.ok) {
        await api(BACKEND + '/api/admin/sanctions/sync', { userId: user.id, tur: 'chat', action: 'lift' }, 'POST');
      }
      r = php;
    } else {
      r = await api(BACKEND + '/api/admin/sanctions/lift', { userId: user.id, tur: 'chat' }, 'POST');
    }
    if (!r.ok) { toast('⚠️ ' + (r.error || 'Kaldırılamadı.'), 'error'); return; }
    toast('✅ ' + user.name + ' üyesinin sohbet kısıtlaması kaldırıldı.', 'success');
    if (listBody) renderUsersTab(listBody);
  }

  // ---------- SEKME 2: Oyunlar ----------
  function renderGamesTab(body) {
    if (!settingsCache) {
      body.innerHTML = '<div style="text-align:center;padding:26px;color:var(--text2)">⏳ Oyun ayarları yükleniyor...</div>';
      fetchSettings().then(s => {
        settingsCache = mergeIntoDefault(s);
        renderGamesTab(body);
      }).catch(() => {
        settingsCache = defaultSettings();
        renderGamesTab(body);
      });
      return;
    }
    const games = (window.GAMES && Object.keys(window.GAMES)) || STANDARD;
    if (!settingsCache._popular) settingsCache._popular = defaultPopular();
    /* MANUEL MODDA "OYUNLAR" LİSTESİ GİZLENİR.
       Manuel modda ekranda zaten sıralama listesi var; altına bir de aynı
       oyunların masa/görünürlük listesini koymak sayfayı iki kez uzatıyor ve
       hangi listenin ne işe yaradığı karışıyordu. Masa/görünürlük yönetimi
       "Masa Düzeni" modunda duruyor. */
    const manuelMod = (settingsCache._popular || {}).mode === 'manual';
    body.innerHTML = `
      ${popularSectionHtml(games)}
      ${manuelMod ? '' : `
      <div style="font-weight:800;font-size:.95em;margin-bottom:4px">OYUNLAR (${games.length})</div>
      <div style="font-size:.78em;color:var(--text3);margin-bottom:12px">Görünürlük, masa sayısı ve masa adları/tipleri buradan yönetilir. Değişiklikler <b>Kaydet ve Uygula</b> ile kalıcı olur ve siteye anında yansır.</div>
      <div style="display:flex;flex-direction:column;gap:10px">
        ${games.map(gid => gameRow(gid)).join('')}
      </div>`}
      <div style="display:flex;justify-content:flex-end;margin-top:14px">
        <button type="button" id="adminSaveBtn" style="background:linear-gradient(135deg,#6c5ce7,#8f7bff);color:#fff;border:none;padding:11px 22px;border-radius:10px;font-weight:800;cursor:pointer">💾 Kaydet ve Uygula</button>
      </div>`;
    /* ⚠ HATA (kullanıcı raporu): "masa düzenlerinde çöp ikonuna tıklandığında
       faaliyete geçmiyor". SEBEBİ: dinleyiciler burada TEK TEK, yalnız o anda
       var olan düğmelere bağlanıyordu. Masa satırları ("✏️ Düzenle" ile)
       SONRADAN çiziliyor (paintTableRows), dolayısıyla 🗑 düğmeleri hiç
       bağlanmıyordu — tıklama sessizce yutuluyordu.
       ÇÖZÜMÜ: olay DEVRİ. Dinleyici gövdeye bir kez takılır; sonradan çizilen
       her [data-act] düğmesi de kendiliğinden çalışır. Yeni bir düğme eklemek
       için artık burada yapılacak bir şey yok. */
    aksiyonDevriKur(body);
    if (settingsCache._popular.mode === 'manual') paintPopularOrder();
    const countInp = document.getElementById('popCountInput');
    if (countInp) countInp.addEventListener('change', () => {
      const n = Math.floor(Number(countInp.value));
      settingsCache._popular.count = (Number.isFinite(n) && n >= 1 && n <= games.length) ? n : 0;
    });
    const saveBtn = document.getElementById('adminSaveBtn');
    if (saveBtn) saveBtn.addEventListener('click', onSave);
  }

  // ---------- 🔥 Popüler Oyun Sıralaması (ana sayfa) ----------
  // Kullanıcının isteği: "popüler oyun sıralaması kurucu tarafından kurucu
  // panelinde sıralansın". Varsayılan ('auto') davranış DEĞİŞMEZ: ana sayfa
  // gerçek oynanma sayısına göre sıralanır (bkz. index.html renderHome()).
  // Kurucu 'manual' moda geçip elle sıra + kaç oyunun gösterileceğini
  // (count, boş = tümü) belirleyebilir.
  function popularOrderedList(games) {
    const pc = settingsCache._popular || defaultPopular();
    const order = (pc.order || []).filter(id => games.includes(id));
    games.forEach(id => { if (!order.includes(id)) order.push(id); }); // sırada olmayanlar sona eklenir
    return order;
  }
  function popularSectionHtml(games) {
    const pc = settingsCache._popular || defaultPopular();
    const manual = pc.mode === 'manual';
    const btn = (active) => `border:none;border-radius:8px;padding:7px 14px;cursor:pointer;font-weight:700;font-size:.82em;${active ? 'background:var(--accent);color:#fff' : 'background:var(--bg3);color:var(--text2)'}`;
    return `
      <div style="border:1px solid var(--border);border-radius:12px;padding:12px 14px;background:var(--bg2);margin-bottom:16px">
        <div style="font-weight:800;font-size:.9em;margin-bottom:6px">🔥 Popüler Oyun Sıralaması</div>
        <div style="font-size:.76em;color:var(--text3);margin-bottom:10px">Ana sayfadaki "Popüler Oyunlar" bölümünün sırasını ve kaç oyunun gösterileceğini belirler. <b>Masa Düzeni</b> modunda gerçek oynanma sayısına göre (çoktan aza) sıralanır; <b>Manuel</b> modda sırayı sen belirlersin.</div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:${manual ? '10px' : '0'}">
          <!-- Kullanıcı isteği: "Otomatik" düğmesinin adı "Masa Düzeni" oldu.
               İşlev aynıdır (gerçek oynanma sayısına göre sıralama); yalnız
               mod anahtarının (auto) görünen adı değişti. -->
          <button type="button" data-act="popMode" data-mode="auto" style="${btn(!manual)}">📊 Masa Düzeni</button>
          <button type="button" data-act="popMode" data-mode="manual" style="${btn(manual)}">✋ Manuel</button>
          <label style="display:flex;align-items:center;gap:6px;font-size:.82em;color:var(--text2);margin-left:auto">
            Gösterilecek oyun sayısı:
            <input type="number" id="popCountInput" min="1" max="${games.length}" placeholder="Tümü (${games.length})" value="${pc.count || ''}" style="width:70px;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text)">
          </label>
        </div>
        ${manual ? `<div id="popOrderList" style="display:flex;flex-direction:column;gap:6px"></div>` : ''}
      </div>`;
  }
  function paintPopularOrder() {
    const wrap = document.getElementById('popOrderList');
    if (!wrap) return;
    const games = (window.GAMES && Object.keys(window.GAMES)) || STANDARD;
    const order = popularOrderedList(games);
    const pc = settingsCache._popular;
    const shown = pc.count > 0 ? pc.count : order.length;
    wrap.innerHTML = order.map((gid, i) => {
      const g = (window.GAMES && window.GAMES[gid]) || { name: gid, icon: '🎮' };
      const cfg = settingsCache[gid] || { visible: true };
      const hidden = cfg.visible === false;
      const inHome = i < shown;
      return `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--border);border-radius:8px;background:${inHome ? 'var(--bg3)' : 'var(--bg2)'};opacity:${inHome ? '1' : '.55'}">
          <span style="font-size:.75em;color:var(--text3);width:20px;text-align:center">${i + 1}</span>
          <span style="font-size:1.1em">${g.icon}</span>
          <span style="flex:1;font-size:.88em;font-weight:600">${esc(g.name)}${hidden ? ' <span style="font-size:.72em;color:var(--danger,#ff7675)">(gizli)</span>' : ''}</span>
          ${!inHome ? '<span style="font-size:.72em;color:var(--text3)">gösterilmez</span>' : ''}
          <button type="button" data-act="popUp" data-gid="${gid}" ${i === 0 ? 'disabled style="opacity:.3"' : ''} style="border:none;background:var(--bg2);color:var(--text);border-radius:6px;padding:4px 8px;cursor:pointer" title="Yukarı taşı">▲</button>
          <button type="button" data-act="popDown" data-gid="${gid}" ${i === order.length - 1 ? 'disabled style="opacity:.3"' : ''} style="border:none;background:var(--bg2);color:var(--text);border-radius:6px;padding:4px 8px;cursor:pointer" title="Aşağı taşı">▼</button>
        </div>`;
    }).join('');
    /* Bağlama GEREKMEZ: gövdedeki olay devri (aksiyonDevriKur) bu düğmeleri
       de yakalar. Burada tekrar bağlamak çift tetiklemeye yol açardı. */
  }

  function gameRow(gid) {
    const g = (window.GAMES && window.GAMES[gid]) || { name: gid, icon: '🎮' };
    const cfg = settingsCache[gid] || { visible: true };
    const isStd = duzenlenirMi(gid);
    const vis = cfg.visible !== false;
    const rows = isStd ? (cfg.tables || []) : [];
    const sinir = kartMi(gid) ? (Number(KART_SINIR[gid]) || 40) : 30;
    const dolu = rows.length >= sinir;
    return `
      <div style="border:1px solid var(--border);border-radius:12px;padding:12px 14px;background:var(--bg2)">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <span style="font-size:1.4em">${g.icon}</span>
          <b style="font-size:1em;flex:1;min-width:120px">${esc(g.name)}${isStd ? '' : ' <span style="font-size:.7em;color:var(--text3)">(hazır masa yok)</span>'}</b>
          <span data-count="${gid}" style="font-size:.78em;color:var(--text3)">${isStd ? rows.length + ' masa' : ''}</span>
          ${isStd ? `
          <button type="button" data-act="addTable" data-gid="${gid}" ${dolu ? 'disabled style="opacity:.35;' : 'style="'}border:1px solid var(--border);background:var(--bg3);color:var(--text);border-radius:8px;padding:5px 10px;cursor:pointer;font-size:.8em" title="${dolu ? ('Bu oyun için en çok ' + sinir + ' masa açılabilir') : 'Masa ekle'}">➕ Masa</button>
          <button type="button" data-act="delTable" data-gid="${gid}" style="border:1px solid var(--border);background:var(--bg3);color:var(--text2);border-radius:8px;padding:5px 10px;cursor:pointer;font-size:.8em" title="Son masayı kaldır">➖ Masa</button>` : ''}
          <button type="button" data-act="toggleVis" data-gid="${gid}"
            style="border:none;border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:800;font-size:.8em;${vis ? 'background:rgba(0,184,148,.15);color:#00b894' : 'background:rgba(255,118,117,.15);color:#ff7675'}">
            ${vis ? '👁 Görünür' : '🚫 Gizli'}
          </button>
          ${isStd ? `<button type="button" data-act="editTables" data-gid="${gid}" style="border:1px solid var(--border);background:var(--bg3);color:var(--text);border-radius:8px;padding:5px 10px;cursor:pointer;font-size:.8em">✏️ Düzenle</button>` : ''}
        </div>
        ${isStd ? `<div data-tbl="${gid}" style="display:none;margin-top:10px;flex-direction:column;gap:6px"></div>` : ''}
      </div>`;
  }

  /* "➕ Masa" düğmesinin kilidi: üst sınıra gelindiğinde kapanır, masa
     silinince yeniden açılır. renderPanel() çağırmıyoruz — o, AÇIK olan
     düzenleme listesini kapatır ve kurucu her eklemede listeyi yeniden
     açmak zorunda kalırdı. */
  function ekleDugmesiTazele(gid) {
    const btn = document.querySelector(`[data-act="addTable"][data-gid="${gid}"]`);
    if (!btn) return;
    const cfg = settingsCache[gid] || { tables: [] };
    const sinir = kartMi(gid) ? (Number(KART_SINIR[gid]) || 40) : 30;
    const dolu = (cfg.tables || []).length >= sinir;
    btn.disabled = dolu;
    btn.style.opacity = dolu ? '.35' : '';
    btn.title = dolu ? ('Bu oyun için en çok ' + sinir + ' masa açılabilir') : 'Masa ekle';
  }

  // "N masa" özet rozetini anında günceller — paintTableRows yalnız
  // AÇIK düzenleme listesini yeniler, oyun başlığının yanındaki özet
  // sayaç değişmiyordu (kullanıcı raporu: "+ masa / - masa tıklandığında
  // değerler senkron değişmiyor, tabloda değerlerin değiştiğini görebileyim").
  function updateTableCount(gid) {
    const el = document.querySelector(`[data-count="${gid}"]`);
    if (!el) return;
    const cfg = settingsCache[gid] || { tables: [] };
    el.textContent = (cfg.tables || []).length + ' masa';
  }

  function paintTableRows(gid) {
    const wrap = document.querySelector(`[data-tbl="${gid}"]`);
    if (!wrap) return;
    const cfg = settingsCache[gid] || { tables: [] };
    /* Okey / 101 Okey / Pişti / Batak masalarını ayıran şey adı değil KİŞİ
       SAYISI ve EL SAYISIDIR; o yüzden bu oyunlarda iki sütun daha çizilir. */
    const sut = kartMi(gid) ? KART_SUTUN[gid] : null;
    const hamle = hamleVarMi(gid) && !tekMi(gid);
    /* OYUN GENELİ hamle süresi girilmişse, satırdaki boş kutular onu kullanır
       (placeholder'da da o görünür). */
    const oyunHamle = Number(cfg.moveSeconds) > 0 ? Number(cfg.moveSeconds) : 0;
    const vars = oyunHamle || hamleVarsayilani(gid);

    /* DÜZEN: alanlar eskiden tek sıraya dizilip dar panelde alt alta
       kayıyor ve hangi kutunun ne olduğu anlaşılmıyordu (kullanıcı
       ekran görüntüsü). Artık her masa kendi kutusunda, alanlar
       etiketli ve otomatik sarmalanan bir ızgarada duruyor. */
    const etiketli = (etiket, ic) =>
      `<label style="display:flex;flex-direction:column;gap:3px;min-width:0">
         <span style="font-size:.68em;color:var(--text3);letter-spacing:.3px">${etiket}</span>
         ${ic}
       </label>`;
    const kutu = 'padding:7px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:.82em;width:100%';

    /* OYUN GENELİ HAMLE SÜRESİ — kurucu isteği: "Kurucu hangi oyunun hangi
       masasının hamle süresini ne yapmak isterse o geçerli olur." Satıra
       değer girilen masa kendi değerini kullanır; boş satırlar ve ÜYELERİN
       KURDUĞU masalar (listede olmayan her masa) bu değeri kullanır.
       "Kaydet ve Uygula" sonrası oynanan masalar dahil anında geçerli olur. */
    const genelKutu = hamle ? `
      <div style="border:1px dashed rgba(108,92,231,.55);border-radius:10px;padding:9px 10px;background:rgba(108,92,231,.07);display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
        <div style="flex:1 1 150px;min-width:0">${etiketli('OYUN GENELİ HAMLE (SN) — üyelerin kurduğu ve boş bırakılan masalar',
          `<input data-oyun-hamle="${gid}" type="number" min="${HAMLE_SINIR.min}" max="${HAMLE_SINIR.max}" value="${oyunHamle || ''}" placeholder="${hamleVarsayilani(gid)}" style="${kutu}" title="Boş = yerleşik varsayılan (${hamleVarsayilani(gid)} sn)">`)}</div>
        <button type="button" data-hamle-hepsi="${gid}" style="flex:0 0 auto;border:1px solid var(--border);background:var(--bg3);color:var(--text);border-radius:8px;padding:8px 10px;cursor:pointer;font-size:.78em" title="Bu oyundaki bütün masa satırlarının hamle süresini genel değere eşitle">⇩ Tüm masalara yaz</button>
      </div>` : '';

    wrap.innerHTML = genelKutu + (cfg.tables || []).map((t, i) => {
      const hamleDeger = Number(t.moveSeconds) > 0 ? Number(t.moveSeconds) : '';
      if (karmaMi(gid)) {
        /* Futbol 3D: ad + KİŞİ (1 CPU / 2 online) + MAÇ (DK) + sil. */
        const iki = Number(t.maxPlayers) === 2;
        return `
      <div style="border:1px solid ${iki ? 'rgba(0,206,201,.45)' : 'var(--border)'};border-radius:10px;padding:9px 10px;background:var(--bg)">
        <div style="margin-bottom:7px">${etiketli('MASA ADI',
          `<input data-edit="name" data-gid="${gid}" data-i="${i}" value="${esc(t.name)}" style="${kutu}">`)}</div>
        <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
          <div style="flex:2;min-width:170px">${etiketli('KİŞİ / MOD',
            `<select data-edit="kisi" data-gid="${gid}" data-i="${i}" style="${kutu}">
               <option value="1" ${iki ? '' : 'selected'}>1 kişi — 🤖 CPU'ya karşı</option>
               <option value="2" ${iki ? 'selected' : ''}>2 kişi — 🌐 Online eşleşme</option>
             </select>`)}</div>
          <div style="flex:1;min-width:84px">${etiketli('MAÇ (DK)',
            `<input data-edit="dur" data-gid="${gid}" data-i="${i}" type="number" min="2" max="20" value="${Number(t.durationMinutes) || 6}" style="${kutu}" title="Çevrimiçi maçın gerçek süresi (2–20 dk). CPU masasında süreyi oyuncu oyun içinden seçer.">`)}</div>
          <button type="button" data-act="delRow" data-gid="${gid}" data-i="${i}" style="flex:0 0 auto;border:none;background:rgba(255,118,117,.12);color:#ff7675;border-radius:8px;padding:9px 11px;cursor:pointer;align-self:flex-end" title="Bu masayı sil">🗑️</button>
        </div>
      </div>`;
      }
      if (tekMi(gid)) {
        /* Tek kişilik masa: yalnız ad + sil. 1 koltuk, hazır deyince başlar,
           izleyiciye açık — başka ayar yok. */
        return `
      <div style="border:1px solid var(--border);border-radius:10px;padding:9px 10px;background:var(--bg)">
        <div style="display:flex;gap:8px;align-items:flex-end">
          <div style="flex:1;min-width:0">${etiketli('MASA ADI (1 KİŞİLİK)',
            `<input data-edit="name" data-gid="${gid}" data-i="${i}" value="${esc(t.name)}" style="${kutu}">`)}</div>
          <button type="button" data-act="delRow" data-gid="${gid}" data-i="${i}" style="flex:0 0 auto;border:none;background:rgba(255,118,117,.12);color:#ff7675;border-radius:8px;padding:9px 11px;cursor:pointer" title="Bu masayı sil">🗑️</button>
        </div>
      </div>`;
      }
      return `
      <div style="border:1px solid var(--border);border-radius:10px;padding:9px 10px;background:var(--bg)">
        <!-- Masa adı KENDİ SATIRINDA: altı alan + sil düğmesi tek sıraya
             sığmıyor, panel dar olduğu için düğme alta kayıp satırı
             bozuyordu. Ad üstte, ayarlar altta tek sıra hâlinde durur. -->
        <div style="margin-bottom:7px">${etiketli('MASA ADI',
          `<input data-edit="name" data-gid="${gid}" data-i="${i}" value="${esc(t.name)}" style="${kutu}">`)}</div>
        <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
          ${sut && sut.kisi ? `<div style="flex:1;min-width:78px">${etiketli('KİŞİ',
            `<select data-edit="kisi" data-gid="${gid}" data-i="${i}" style="${kutu}">
               ${sut.kisi.map(n => `<option value="${n}" ${Number(t.maxPlayers) === n ? 'selected' : ''}>${n} kişi</option>`).join('')}
             </select>`)}</div>` : ''}
          ${sut && sut.el ? `<div style="flex:1;min-width:76px">${etiketli(sut.elEtiket.toUpperCase(),
            `<select data-edit="el" data-gid="${gid}" data-i="${i}" style="${kutu}">
               ${sut.el.map(n => `<option value="${n}" ${Number(t.rounds) === n ? 'selected' : ''}>${n} ${sut.elEtiket}</option>`).join('')}
             </select>`)}</div>` : ''}
          <div style="flex:2;min-width:140px">${etiketli('MASA TİPİ',
            `<select data-edit="type" data-gid="${gid}" data-i="${i}" style="${kutu}">
               ${TYPE_DEFS.map(td => `<option value="${td.type}" ${t.type === td.type ? 'selected' : ''}>${td.label}</option>`).join('')}
             </select>`)}</div>
          <div style="flex:1;min-width:72px">${etiketli('OYUN (DK)',
            `<input data-edit="dur" data-gid="${gid}" data-i="${i}" type="number" min="1" max="240" value="${Number(t.durationMinutes) || 15}" style="${kutu}" title="Koltuk başına toplam oyun süresi (dakika)">`)}</div>
          ${hamle ? `<div style="flex:1;min-width:84px">${etiketli('HAMLE (SN)',
            `<input data-edit="hamle" data-gid="${gid}" data-i="${i}" type="number" min="${HAMLE_SINIR.min}" max="${HAMLE_SINIR.max}" value="${hamleDeger}" placeholder="${vars}" style="${kutu}" title="Bir hamle için tanınan süre (saniye). Boş bırakılırsa oyunun varsayılanı (${vars} sn) kullanılır. Masadaki TÜM oyuncular için geçerlidir.">`)}</div>`
            : `<div style="flex:1;min-width:84px">${etiketli('HAMLE (SN)',
            `<input disabled value="—" style="${kutu};opacity:.4" title="Bu oyunda hamle başına süre yoktur; ana saat kullanılır.">`)}</div>`}
          <button type="button" data-act="delRow" data-gid="${gid}" data-i="${i}" style="flex:0 0 auto;border:none;background:rgba(255,118,117,.12);color:#ff7675;border-radius:8px;padding:9px 11px;cursor:pointer;align-self:flex-end" title="Bu masayı sil">🗑</button>
        </div>
      </div>`;
    }).join('');

    const genelInp = wrap.querySelector('[data-oyun-hamle]');
    if (genelInp) genelInp.addEventListener('change', () => {
      const ham = String(genelInp.value).trim();
      if (!ham) cfg.moveSeconds = 0;
      else cfg.moveSeconds = Math.min(HAMLE_SINIR.max, Math.max(HAMLE_SINIR.min, Math.floor(Number(ham) || 0)));
      settingsCache[gid] = cfg;
      paintTableRows(gid);
    });
    const hepsiBtn = wrap.querySelector('[data-hamle-hepsi]');
    if (hepsiBtn) hepsiBtn.addEventListener('click', () => {
      const v = Number(cfg.moveSeconds) > 0 ? Number(cfg.moveSeconds) : 0;
      (cfg.tables || []).forEach(t => { t.moveSeconds = v; });
      paintTableRows(gid);
      toast(v ? `Tüm masalar ${v} sn — "Kaydet ve Uygula" ile anında geçerli olur.` : 'Tüm masalar oyunun genel süresine bağlandı.', 'success');
    });

    wrap.querySelectorAll('[data-edit]').forEach(inp => {
      inp.addEventListener('change', () => {
        const g = inp.getAttribute('data-gid');
        const i = Number(inp.getAttribute('data-i'));
        const t = (settingsCache[g] || {}).tables && (settingsCache[g].tables[i]);
        if (!t) return;
        const alan = inp.getAttribute('data-edit');
        if (alan === 'name') t.name = inp.value.slice(0, 60);
        if (alan === 'kisi') {
          t.maxPlayers = karmaMi(g) ? (Number(inp.value) === 2 ? 2 : 1) : Math.min(4, Math.max(2, Number(inp.value) || 2));
          if (karmaMi(g)) paintTableRows(g);
        }
        if (alan === 'el') t.rounds = Math.max(1, Number(inp.value) || 1);
        if (alan === 'dur') {
          t.durationMinutes = karmaMi(g) ? Math.min(20, Math.max(2, Math.floor(Number(inp.value) || 6)))
            : Math.min(240, Math.max(1, Math.floor(Number(inp.value) || 15)));
          if (karmaMi(g)) inp.value = String(t.durationMinutes);
        }
        if (alan === 'hamle') {
          /* BOŞ bırakmak "oyunun varsayılanını kullan" demektir (0 yollanır);
             sunucu sınırların dışına taşan değeri de kendi kırpar. */
          const ham = String(inp.value).trim();
          if (!ham) { t.moveSeconds = 0; inp.value = ''; }
          else {
            const n = Math.min(HAMLE_SINIR.max, Math.max(HAMLE_SINIR.min, Math.floor(Number(ham) || 0)));
            t.moveSeconds = n;
            inp.value = String(n);
          }
        }
        if (alan === 'type') {
          t.type = inp.value;
          const td = TYPE_DEFS.find(x => x.type === inp.value);
          if (td) {
            t.durationMinutes = td.duration;
            /* Süre kutusu da anında değişsin: masa tipi süreyi belirler. */
            const sureKutu = document.querySelector(`[data-edit="dur"][data-gid="${g}"][data-i="${i}"]`);
            if (sureKutu) sureKutu.value = String(td.duration);
          }
        }
      });
    });
  }

  /* Bir kapsayıcıya [data-act] tıklamaları için TEK dinleyici takar. İçerik
     sonradan yeniden çizilse bile çalışır; aynı kapsayıcıya iki kez takılmaz. */
  function aksiyonDevriKur(kap) {
    if (!kap || kap.__gvActDevri) return;
    kap.__gvActDevri = true;
    kap.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn || !kap.contains(btn) || btn.disabled) return;
      onGameAction(btn.getAttribute('data-act'), btn.getAttribute('data-gid'),
                   btn.getAttribute('data-i'), btn);
    });
  }

  function onGameAction(act, gid, iAttr, target) {
    // Popüler Oyun Sıralaması eylemleri — bir oyunun tablo ayarına değil
    // settingsCache._popular'a yazar, o yüzden aşağıdaki genel `cfg` denetiminden
    // ÖNCE ele alınmalı (act==='popMode' için gid bile yok).
    if (act === 'popMode') {
      const mode = target && target.getAttribute('data-mode') === 'manual' ? 'manual' : 'auto';
      if (!settingsCache._popular) settingsCache._popular = defaultPopular();
      settingsCache._popular.mode = mode;
      // Manuel moda İLK geçişte sıra boşsa, o anki (mevcut GAMES anahtar
      // sırası) sırayı başlangıç noktası olarak DONDUR — aksi halde liste
      // boş görünür ve kurucu sıfırdan sürüklemek zorunda kalır.
      if (mode === 'manual' && !(settingsCache._popular.order || []).length) {
        settingsCache._popular.order = (window.GAMES && Object.keys(window.GAMES)) || STANDARD.slice();
      }
      renderPanel();
      return;
    }
    if (act === 'popUp' || act === 'popDown') {
      const games = (window.GAMES && Object.keys(window.GAMES)) || STANDARD;
      const order = popularOrderedList(games);
      const idx = order.indexOf(gid);
      const swapWith = act === 'popUp' ? idx - 1 : idx + 1;
      if (idx < 0 || swapWith < 0 || swapWith >= order.length) return;
      [order[idx], order[swapWith]] = [order[swapWith], order[idx]];
      settingsCache._popular.order = order;
      paintPopularOrder();
      return;
    }
    const i = iAttr === null || iAttr === undefined ? -1 : Number(iAttr);
    const cfg = settingsCache[gid];
    if (!cfg) return;
    if (act === 'toggleVis') {
      cfg.visible = cfg.visible === false;
      renderPanel();
      return;
    }
    if (act === 'addTable') {
      cfg.tables = cfg.tables || [];
      const n = cfg.tables.length;
      const sinir = kartMi(gid) ? (Number(KART_SINIR[gid]) || 40) : 30;
      if (n >= sinir) { toast(`Bu oyun için en çok ${sinir} masa açılabilir.`, 'warning'); return; }
      if (kartMi(gid)) {
        /* Kart/okey masaları: yeni satır SON masanın kurgusunu örnek alır
           (kişi + el + süre), adı yalnız numarasıyla ayrılır. Kimliği
           SUNUCU verir (bkz. CARD_TABLE_RANGE) — istemci numara uydurmaz,
           uydurursa iki masa aynı odaya düşer. */
        const sut = KART_SUTUN[gid] || {};
        const son = cfg.tables[n - 1] || {};
        const kisi = Number(son.maxPlayers) || (sut.kisi ? sut.kisi[sut.kisi.length - 1] : 4);
        const el = Number(son.rounds) || (sut.el ? sut.el[0] : undefined);
        cfg.tables.push({
          name: `${kisi} Kişilik${el && sut.elEtiket ? ` • ${el} ${sut.elEtiket}` : ''} — Yeni Masa`,
          type: son.type || 'normal',
          durationMinutes: Number(son.durationMinutes) || 15,
          moveSeconds: Number(son.moveSeconds) || 0,
          maxPlayers: kisi,
          rounds: el
        });
      } else if (karmaMi(gid)) {
        /* Yeni masa SON satırın modunu (CPU / online) ve süresini örnek alır. */
        const son = cfg.tables[n - 1] || {};
        const iki = Number(son.maxPlayers) === 2;
        cfg.tables.push({ name: `${iki ? 'Online Maç' : "CPU'ya Karşı"} Masa — Yeni`, type: 'normal',
          durationMinutes: Number(son.durationMinutes) || 6, maxPlayers: iki ? 2 : 1 });
      } else {
        const d = defaultTables(gid)[n] || { name: `Masa #${tabanOf(gid) + n}`, type: 'normal', duration: 15 };
        const sonT = cfg.tables[n - 1] || {};
        cfg.tables.push({ name: d.name, type: d.type,
          durationMinutes: d.duration || d.durationMinutes || 15,
          moveSeconds: Number(sonT.moveSeconds) || 0 });
      }
      paintTableRows(gid);
      updateTableCount(gid);
      ekleDugmesiTazele(gid);
      return;
    }
    if (act === 'online') { cfg.online = !!target?.checked; return; }
      if (act === 'delTable') {
      if (Array.isArray(cfg.tables) && cfg.tables.length) cfg.tables.pop();
      paintTableRows(gid);
      updateTableCount(gid);
      ekleDugmesiTazele(gid);
      return;
    }
    if (act === 'delRow') {
      /* i'yi DENETLE: -1/NaN gelirse splice(-1,1) sondaki masayı silerdi —
         kurucu başka bir satıra bastığını sanırken yanlış masa giderdi. */
      if (!Array.isArray(cfg.tables) || !(i >= 0) || i >= cfg.tables.length) return;
      cfg.tables.splice(i, 1);
      paintTableRows(gid);
      updateTableCount(gid);
      /* Sınıra dayanmış bir oyunda satır silinince ➕ yeniden açılmalı. */
      ekleDugmesiTazele(gid);
      return;
    }
    if (act === 'editTables') {
      const wrap = document.querySelector(`[data-tbl="${gid}"]`);
      if (!wrap) return;
      const open = wrap.style.display === 'flex';
      document.querySelectorAll('[data-tbl]').forEach(w => { w.style.display = 'none'; });
      wrap.style.display = open ? 'none' : 'flex';
      if (!open) paintTableRows(gid);
      return;
    }
  }

  async function onSave() {
    if (!settingsCache) return;
    const btn = document.getElementById('adminSaveBtn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Kaydediliyor...'; }
    const r = await saveSettings(settingsCache);
    if (btn) { btn.disabled = false; btn.textContent = '💾 Kaydet ve Uygula'; }
    if (r.ok) toast('✅ Değişiklikler kaydedildi ve siteye uygulandı.', 'success');
    else toast('⚠️ ' + (r.error || 'Kaydedilemedi.'), 'error');
  }

  // ---------------- Ana sayfa istatistik paneli (yalnız kurucu) ----------------
  // Welcome kutusunun hemen altına canlı istatistik kartları. Üye/maç
  // sayıları üretimde Yöncü MySQL'den (PHP), online/aktif oyun/devam eden
  // maç Render'ın canlı durumundan; ikisi istemcide birleştirilir.
  let statsSection = null;
  function statsTarget() {
    return isAdmin() && document.getElementById('pg-home');
  }
  function ensureStatsSection() {
    if (!statsTarget()) { removeStatsSection(); return null; }
    if (statsSection && statsSection.isConnected) return statsSection;
    statsSection = document.createElement('div');
    statsSection.id = 'adminStatsSection';
    const home = document.getElementById('pg-home');
    const welcome = home.querySelector('#welcomeHeading');
    const anchor = welcome ? welcome.closest('div') : home.firstChild;
    statsSection.innerHTML =
      '<div class="card mb" style="padding:14px">' +
        '<h4 style="margin-bottom:10px;font-size:.9em">📊 Yönetici İstatistikleri ' +
        '<span style="font-size:.7em;color:var(--text3);font-weight:400">(canlı, 30 sn&#39;de bir yenilenir)</span></h4>' +
        '<div class="stats" id="adminStatsGrid" style="margin-bottom:0"><div style="color:var(--text3);font-size:.85em">⏳ Yükleniyor...</div></div>' +
        // PUAN SIFIRLAMA — kullanıcının isteği: "İstatistikler başlığı
        // altında olsun." İki seçenek: (1) elle, (2) seçilen periyotta
        // otomatik. Sıfırlama veriyi SİLMEZ; yalnız yeni bir sayım
        // noktası koyar, geçmiş kayıt korunur.
        '<div id="adminScoreReset" style="margin-top:14px;border-top:1px solid var(--border);padding-top:12px">' +
          '<h4 style="margin-bottom:8px;font-size:.88em">🏆 Puan Tablosu Sıfırlama</h4>' +
          '<p style="color:var(--text3);font-size:.76em;margin-bottom:10px">' +
            'Sıfırlama kayıtları silmez: yeni bir sayım dönemi başlatır, ' +
            'eski veriler veritabanında korunur.</p>' +
          '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
            '<label style="font-size:.8em;color:var(--text2)">Otomatik dönem:</label>' +
            '<select id="adminScorePeriod" style="padding:7px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);color:var(--text);font-size:.82em"></select>' +
            '<button type="button" id="adminScorePeriodSave" class="btn btn-sm">💾 Dönemi Kaydet</button>' +
            '<button type="button" id="adminScoreResetNow" class="btn btn-sm btn-d">🧹 Şimdi Sıfırla</button>' +
          '</div>' +
          '<div id="adminScoreResetInfo" style="font-size:.75em;color:var(--text3);margin-top:8px"></div>' +
        '</div>' +
      '</div>';
    if (anchor && anchor.parentNode === home) home.insertBefore(statsSection, anchor.nextSibling);
    else home.insertBefore(statsSection, home.firstChild);
    return statsSection;
  }
  function removeStatsSection() {
    if (statsSection && statsSection.isConnected) statsSection.remove();
    statsSection = null;
  }
  // ---- Puan sıfırlama denetimleri (İstatistikler başlığı altında) ----
  // Kullanıcı raporu: "Şimdi Sıfırla → Üyelik sunucusundan boş cevap (HTTP 303)".
  // KÖK NEDEN: Render bu işlemi Yöncü PHP'ye sunucu-sunucu iletiyordu; Yöncü'nün
  // DDoS koruması Render'ın isteğini 303 ile engelleme sayfasına yönlendiriyor.
  // Yöncü sayfasında kurucunun tarayıcısı PHP'yi DOĞRUDAN, kendi oturumuyla
  // çağırır (social.php kurucu oturumunu kabul eder). Diğer ortamlarda Render.
  const PUAN_PERIYOT_ETIKET = { kapali: 'Kapalı (yalnız elle sıfırlanır)', haftalik: 'Haftalık',
    aylik: 'Aylık', ceyrek: '3 aylık', yarim: '6 aylık', yillik: 'Yıllık' };
  const PUAN_PHP = '/api/social.php?action=';
  function puanAyarOku() {
    if (!isYoncuPage()) return api(BACKEND + '/api/admin/scores/settings', null, 'GET');
    return api(PUAN_PHP + 'scoreSettings', null, 'GET');
  }
  function puanAyarYaz(periyot) {
    if (!isYoncuPage()) return api(BACKEND + '/api/admin/scores/settings', { periyot }, 'POST');
    return api(PUAN_PHP + 'scoreSettings', { periyot }, 'POST');
  }
  function puanSifirla() {
    if (!isYoncuPage()) return api(BACKEND + '/api/admin/scores/reset', {}, 'POST');
    return api(PUAN_PHP + 'scoreReset', { mode: 'manuel' }, 'POST');
  }
  let scoreUISetup = false;
  async function refreshScoreReset() {
    const sel = document.getElementById('adminScorePeriod');
    const info = document.getElementById('adminScoreResetInfo');
    if (!sel) return;
    let r = null;
    try { r = await puanAyarOku(); } catch (_) {}
    if (!r || !r.ok) { if (info) info.textContent = '⚠️ Puan ayarları okunamadı.'; return; }
    const sec = r.secenekler || PUAN_PERIYOT_ETIKET;
    sel.innerHTML = Object.keys(sec).map(k =>
      '<option value="' + k + '"' + (k === r.periyot ? ' selected' : '') + '>' + sec[k] + '</option>').join('');
    if (info) {
      info.textContent = r.sonSifirlama
        ? 'Son sıfırlama: ' + new Date(Number(r.sonSifirlama)).toLocaleString('tr-TR')
        : 'Henüz hiç sıfırlanmadı — tüm puanlar ilk günden beri sayılıyor.';
    }
    if (scoreUISetup) return;
    scoreUISetup = true;
    const kaydet = document.getElementById('adminScorePeriodSave');
    const simdi = document.getElementById('adminScoreResetNow');
    if (kaydet) kaydet.addEventListener('click', async () => {
      const r2 = await puanAyarYaz(sel.value);
      if (r2 && r2.ok) { toast('✅ Otomatik sıfırlama dönemi kaydedildi.', 'success'); refreshScoreReset(); }
      else toast('⚠️ ' + ((r2 && r2.error) || 'Kaydedilemedi.'), 'error');
    });
    if (simdi) simdi.addEventListener('click', async () => {
      // Geri alınamaz görünen bir işlem: tek tıkla olmasın.
      if (!window.confirm('Tüm oyuncuların puanları sıfırlanacak ve yeni bir dönem başlayacak.\n\nEski kayıtlar silinmez, yalnız sayım bu andan itibaren yapılır.\n\nOnaylıyor musunuz?')) return;
      const r2 = await puanSifirla();
      if (r2 && r2.ok) {
        toast('✅ Puanlar sıfırlandı; yeni dönem başladı.', 'success');
        refreshScoreReset();
        if (window.GVScores && GVScores.refresh) GVScores.refresh();
      } else toast('⚠️ ' + ((r2 && r2.error) || 'Sıfırlanamadı.'), 'error');
    });
  }

  async function refreshHeroStats() {
    if (!ensureStatsSection()) return;
    const grid = document.getElementById('adminStatsGrid');
    if (!grid) return;
    try {
      // Üye/maç: üretimde PHP'den, diğerinde Render'ın kendi DB'sinden.
      const userStatsP = isYoncuPage()
        ? api('/api/admin.php?action=stats', null, 'GET')
        : api(BACKEND + '/api/admin/stats', null, 'GET');
      // Canlı durum: her zaman Render'dan (online haritası + odalar).
      const liveP = api(BACKEND + '/api/admin/stats', null, 'GET');
      const [us, live] = await Promise.all([userStatsP, liveP]);
      const a = (us && us.ok && us.stats) ? us.stats : {};
      const b = (live && live.ok && live.stats) ? live.stats : {};
      const s = Object.assign({}, a, b); // canlı durum öncelikli (b)
      const fmt = n => (Number(n) || 0).toLocaleString('tr-TR');
      const cards = [
        ['🟢', fmt(s.onlineUsers), 'Online Kullanıcı'],
        ['👤', fmt(s.activeUsers), 'Aktif Kullanıcı (7 gün)'],
        ['🆕', fmt(s.newUsersToday), 'Bugün Yeni Üye'],
        ['📅', fmt(s.newUsersWeek), 'Haftalık Yeni Üye'],
        ['🗓️', fmt(s.newUsersMonth), 'Aylık Yeni Üye'],
        ['👥', fmt(s.totalUsers), 'Toplam Üye'],
        ['🎮', fmt(s.totalGames), 'Toplam Oyun'],
        ['⚡', fmt(s.activeGames), 'Aktif Oyun'],
        ['🕹️', fmt(s.gamesToday), 'Günlük Oyun'],
        ['🏟️', fmt(s.totalMatches), 'Toplam Maç'],
        ['🔄', fmt(s.ongoingMatches), 'Devam Eden Maç'],
        ['✅', fmt(s.completedMatches), 'Tamamlanan Maç']
      ];
      grid.innerHTML = cards.map(c =>
        '<div class="stat"><div class="stat-icon">' + c[0] + '</div>' +
        '<div class="stat-val">' + c[1] + '</div>' +
        '<div class="stat-label">' + c[2] + '</div></div>').join('');
    } catch (e) {
      grid.innerHTML = '<div style="color:#ff7675;font-size:.85em">⚠️ İstatistik alınamadı</div>';
    }
    refreshScoreReset();
  }

  // ---------------- üst bar butonu + giriş ----------------
  function ensurePanelButton() {
    if (!isAdmin()) return;
    if (document.getElementById('adminPanelBtn')) return;
    const container = document.getElementById('headerAuthContainer');
    if (!container) return;
    const b = document.createElement('button');
    b.id = 'adminPanelBtn';
    b.className = 'btn btn-sm';
    b.style.cssText = 'background:linear-gradient(135deg,#6c5ce7,#8f7bff);color:#fff;font-weight:800';
    b.textContent = '👑 Kurucu Paneli';
    b.addEventListener('click', () => {
      panelModal();
      window.GV && GV.showModal('adminPanelModal');
      renderPanel();
    });
    container.appendChild(b);
  }
  function dropPanelButton() {
    const b = document.getElementById('adminPanelBtn');
    if (b) b.remove();
  }

  // Üst bar, giriş/çıkışta yeniden yazıldığı için buton periyodik
  // kontrolle idare edilir (diğer modüllerle aynı desen): kurucu
  // oturumundayken buton var, değilse temizlenir.
  function tick() {
    if (!window.GV) return;
    if (isAdmin()) { ensurePanelButton(); ensureStatsSection(); }
    else { dropPanelButton(); removeStatsSection(); }
    if (!window.GV.openAdminPanel) {
      window.GV.openAdminPanel = function () {
        panelModal();
        window.GV.showModal('adminPanelModal');
        renderPanel();
      };
    }
  }
  setInterval(tick, 600);

  /* AYAR AKTARIMI — Render uyanırken Yöncü'ye ulaşamazsa masalar varsayılan
     (ör. 30 sn hamle) ile açılıyordu. Kurucu sitedeyken tarayıcı bunu fark
     eder ve Yöncü'deki kayıtlı ayarı Render'a aktarır; oynanan masalar dahil
     hepsi anında kurucunun değerlerine geçer. (Sunucu da kendisi 30 sn'de bir
     yeniden dener — bu ikinci, daha hızlı yol.) */
  let sonAktarim = 0;
  async function ayarAktarKontrol() {
    if (!isAdmin() || !isYoncuPage()) return;
    if (Date.now() - sonAktarim < 60000) return;
    sonAktarim = Date.now();
    try {
      const meta = await fetch(BACKEND + '/api/games-meta').then(r => r.json());
      if (!meta || meta.ayarSenkron !== false) return;
      const r = await api('/api/admin.php?action=gamesGet', null, 'GET');
      if (!r.ok || !r.settings || typeof r.settings !== 'object') return;
      await api(BACKEND + '/api/admin/tables-apply', { games: r.settings }, 'POST');
    } catch (_) {}
  }
  setInterval(ayarAktarKontrol, 15000);
  setTimeout(ayarAktarKontrol, 3000);
  // İstatistik verisi 30 sn'de bir tazelenir (yalnız kurucu oturumunda):
  setInterval(() => { if (statsTarget()) refreshHeroStats(); }, 30000);
  function boot() { tick(); if (statsTarget()) refreshHeroStats(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();

  // Yalnız testler için: Yöncü'de kayıtlı ayar bloğunun YENİ bir oyunu
  // (örn. battleship) içermediği durumu (kurucu panelinde "0 masa" hatası)
  // gerçek bir sayfa/hostname açmadan doğrulayabilmek için (bkz.
  // test/admin-panel-games-merge.test.js). Üretimde etkisi yoktur.
  window.__adminPanelTest = { mergeIntoDefault, defaultSettings };
})();
