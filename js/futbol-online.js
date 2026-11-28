/* ============================================================================
 * FUTBOL 3D — ÇEVRİMİÇİ İSTEMCİ (ortak yaşam döngüsü adaptörü)
 * ============================================================================
 * Kullanıcı isteği (28.11): "oyunu multiplayer halinde getir — 1 kişilik
 * masada CPU ile oynar, 2 kişilik masalarda online eşleşme için beklenir."
 *
 *   · 1 kişilik masa → js/tek-kisilik-online.js (oyun tarayıcıda, CPU'ya karşı).
 *   · 2 kişilik masa → BU dosya. Maçı SUNUCU oynatır (tools/oyun-kaynaklari/
 *     futbol/motor.js, sabit 60 Hz); saniyede ~20 'futbolFrame' paketi gelir.
 *     Maç ekranı tek kişilik oyunla AYNI dosyadır (assets/oyunlar/
 *     tek-futbol.html?online=1): 3B stadyum, seyirci, spiker, HUD, taktik ve
 *     değişiklik panelleri. iframe kareleri yumuşatarak çizer.
 *
 * KÖPRÜ
 *   sayfa → iframe : {dst:'futbol', t:'init'|'state'|'frame'|'komutSonuc'|'key'}
 *   iframe → sayfa : {src:'futbol', t:'ready'|'girdi'|'tercih'|'komut'}
 *   Soket: futbolGirdi {x,z,b} · futbolTercih {kulup,dizilis,stil,hazir} ·
 *          futbolKomut {tip:'degisiklik'|'dizilis'|'stil', …} → futbolKomutSonuc
 *
 * Akış: iki oyuncu "Hazırım" der → 15 sn takım seçimi (kulüp, diziliş, stil)
 * → maç. Devre arası 8 sn. Maç sonu ve rövanş sitenin ortak katmanındadır.
 * Tahta HTML'i ve damga maç boyunca AYNI kalır; iframe yeniden yüklenmez.
 * ========================================================================= */
(function () {
  'use strict';
  if (window.__gvFutbolLoaded) return;
  window.__gvFutbolLoaded = true;

  var SRC = 'assets/oyunlar/tek-futbol.html?online=1&v=20261129a';

  /* OYUN DOSYASI KAYNAĞI: önce site ile aynı yerden (Yöncü) denenir; dosya
     orada yoksa (yüklenmemiş, ya da host 404/ana sayfa döndürüyor) Render'daki
     kopyaya düşülür. Böylece eksik yükleme iç içe site/404 göstermez. */
  var kaynakSonuc = null, kaynakBekleyen = [];
  function kaynakBul(cb) {
    if (kaynakSonuc) { cb(kaynakSonuc); return; }
    kaynakBekleyen.push(cb);
    if (kaynakBekleyen.length > 1) return;
    var bitir = function (u) { kaynakSonuc = u; var q = kaynakBekleyen; kaynakBekleyen = []; q.forEach(function (f) { f(u); }); };
    var yedek = function () {
      var b = (window.GV_BACKEND_URL || '').replace(/\/$/, '');
      bitir(b ? b + '/' + SRC : SRC);
    };
    try {
      fetch(SRC).then(function (r) {
        return r.ok ? r.text() : Promise.reject(new Error('http ' + r.status));
      }).then(function (t) {
        if (t.length > 50000 && t.indexOf('id="pg-room"') === -1) bitir(SRC); else yedek();
      }).catch(yedek);
    } catch (_) { yedek(); }
  }

  var frame = null, hazir = false, mCur = null, dinleyici = null, sonKare = null, sonDurumImza = '';

  function adOf(seat) {
    try {
      var r = window.__gvActiveRoom || (window.st && st.roomWaitingState && st.roomWaitingState.room);
      var p = r && (r.players || []).find(function (x) { return x.seat === seat; });
      if (p && p.name) return String(p.name);
    } catch (_) {}
    return 'Oyuncu ' + (seat + 1);
  }
  function gonder(msg) {
    if (!frame || !frame.contentWindow) return;
    try { frame.contentWindow.postMessage(msg, '*'); } catch (_) {}
  }
  function koltuk() {
    var s = (mCur && mCur.state) || {};
    if (mCur && mCur.isSpectator) return null;
    if (s.seat === 0 || s.seat === 1) return s.seat;
    if (mCur && (mCur.seat === 0 || mCur.seat === 1)) return mCur.seat;
    return null;
  }
  function initGonder() {
    var s = (mCur && mCur.state) || {};
    hazir = true;
    sonDurumImza = '';
    gonder({ dst: 'futbol', t: 'init', seat: koltuk(), names: [adOf(0), adOf(1)], state: s, frame: sonKare && sonKare.k });
  }
  /* Durum paketi iframe'e: seçim ekranı (tercih/hazır/sayaç) ve maç kurulumu. */
  function durumIlet(s) {
    if (!hazir || !s) return;
    var imza = '';
    try { imza = JSON.stringify([s.faz, s.tercih, s.hazir, s.yukleniyor, s.kurulum && [s.kurulum.ev, s.kurulum.dep, s.kurulum.tohum], Math.round((s.secimKalanMs || 0) / 1000)]); } catch (_) {}
    if (imza && imza === sonDurumImza) return;
    sonDurumImza = imza;
    gonder({ dst: 'futbol', t: 'state', state: s });
  }
  function iframdenGelen(e) {
    if (!frame || e.source !== frame.contentWindow) return;
    var d = e.data;
    if (!d || d.src !== 'futbol') return;
    if (d.t === 'ready') { initGonder(); return; }
    if (!mCur || typeof mCur.emit !== 'function' || mCur.isSpectator) return;
    if (d.t === 'girdi' && d.g) {
      mCur.emit('futbolGirdi', { x: Number(d.g.x) || 0, z: Number(d.g.z) || 0, b: Number(d.g.b) | 0 });
    } else if (d.t === 'tercih' && d.tercih) {
      var t = d.tercih;
      mCur.emit('futbolTercih', { kulup: Number(t.kulup), dizilis: t.dizilis || null, stil: t.stil || null, hazir: !!t.hazir, yuklendi: !!t.yuklendi });
    } else if (d.t === 'komut' && d.k && typeof d.k.tip === 'string') {
      var k = d.k, veri = { tip: k.tip };
      if (k.tip === 'degisiklik') { veri.cikanId = String(k.cikanId || ''); veri.girenId = String(k.girenId || ''); }
      else if (k.tip === 'dizilis') {
        if (Array.isArray(k.ozel)) veri.ozel = k.ozel.slice(0, 11);
        else veri.dizilis = String(k.dizilis || '');
      } else if (k.tip === 'stil') veri.stil = String(k.stil || '');
      else return;
      mCur.emit('futbolKomut', veri);
    }
  }
  /* Tuşlar: odak üst sayfadaysa (iframe'e hiç tıklanmadıysa) iframe tuşları
     almaz. Burada yakalayıp iframe'e iletiriz; yazı alanlarında (sohbet) dokunmayız.
     iframe odaktayken olaylar zaten onun içindedir → çift işlem olmaz. */
  var KODLAR = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, KeyJ: 1, KeyK: 1, KeyL: 1, KeyU: 1, KeyI: 1,
                 ShiftLeft: 1, ShiftRight: 1, Space: 1, KeyE: 1, KeyQ: 1, Escape: 1, KeyP: 1, KeyT: 1, KeyY: 1, KeyC: 1, KeyM: 1, KeyN: 1 };
  function tusIlet(ev) {
    if (!frame || !hazir || !mCur) return;
    var t = ev.target, tag = t && t.tagName ? t.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (!KODLAR[ev.code]) return;
    var r = frame.getBoundingClientRect();
    if (r.width < 50 || r.bottom < 0 || r.top > window.innerHeight) return;
    if (mCur.isSpectator && !/^Key[CMN]$|^Escape$/.test(ev.code)) return;
    if (ev.code !== 'ShiftLeft' && ev.code !== 'ShiftRight') ev.preventDefault();
    gonder({ dst: 'futbol', t: 'key', type: ev.type, code: ev.code, key: ev.key, shiftKey: ev.shiftKey, repeat: ev.repeat });
  }
  var tusBagli = false;
  function tusBagla() {
    if (tusBagli) return; tusBagli = true;
    window.addEventListener('keydown', tusIlet, true);
    window.addEventListener('keyup', tusIlet, true);
  }
  function sok() {
    var pr = document.getElementById('pg-room');
    if (pr) pr.classList.remove('fb-online');
    if (dinleyici) window.removeEventListener('message', dinleyici);
    dinleyici = null; frame = null; hazir = false; mCur = null; sonKare = null; sonDurumImza = '';
  }

  if (!window.GVArena && !window.__gvArenaQueue) window.__gvArenaQueue = { push: function () {} };
  var define = (window.GVArena && window.GVArena.define) || function (d) { window.__gvArenaQueue.push(d); };

  define({
    id: 'futbol',
    kinds: ['futbolOnline'],
    reject: [],
    events: {
      futbolFrame: function (p) {
        if (!p || !p.k) return;
        sonKare = p;
        if (hazir) gonder({ dst: 'futbol', t: 'frame', k: p.k });
      },
      futbolKomutSonuc: function (p) {
        if (p && hazir) gonder({ dst: 'futbol', t: 'komutSonuc', r: p });
      }
    },

    /* Maç boyunca sabit: iframe yeniden yüklenmez. */
    damga: function () { return 'futbol3d'; },

    /* Her durum paketinde çağrılır (arena katmanı): HTML aynı kalır, durum
       (seçim ekranı, kurulum) iframe'e iletilir. */
    render: function (m) {
      if (m && m.state) setTimeout(function () { if (mCur === m || !mCur) durumIlet(m.state); }, 0);
      return '<div class="lg3-wrap fb3-wrap"><iframe class="lg3-frame" id="fb3Frame" title="Futbol 3D" allow="fullscreen; autoplay; gamepad" scrolling="no"></iframe></div>';
    },

    bind: function (root, m) {
      sok();
      mCur = m;
      var pr = document.getElementById('pg-room');
      if (pr) pr.classList.add('fb-online');
      frame = root.querySelector('#fb3Frame');
      if (frame && !frame.getAttribute('src')) {
        var hedef = frame;
        kaynakBul(function (u) { if (hedef.isConnected && !hedef.getAttribute('src')) hedef.setAttribute('src', u + (u.indexOf('?') === -1 ? '?' : '&') + 'gvSes=' + ((window.GVDeniz && GVDeniz.ses && GVDeniz.ses.acik && !GVDeniz.ses.acik()) ? '0' : '1')); });
      }
      dinleyici = iframdenGelen;
      window.addEventListener('message', dinleyici);
      tusBagla();
    }
  });

  window.addEventListener('gv:roomLeft', sok);

  window.__gvFutbol = {
    hazir: function () { return hazir; },
    iframe: function () { return frame; },
    kare: function () { return sonKare; }
  };
})();
