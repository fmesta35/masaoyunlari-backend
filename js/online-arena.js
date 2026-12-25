/* GameVerse — ONLINE OYUN ADAPTÖRLERİ İÇİN ORTAK YAŞAM DÖNGÜSÜ
 *
 *  GİDERİLEN HATA (kullanıcı raporu): "Pişti'den çıkıp Okey'e geçtiğimde Pişti
 *  hâlâ arka planda çalışıyor." Sebebi tek değil, YEDİ ayrı adaptörde aynı
 *  kalıptan geliyordu:
 *
 *   1) Kart istemcisi 500 ms'de bir çalışan bir setInterval ile #boardArea'yı
 *      koşulsuz yeniden yazıyordu; oda değişse de `state` hiç temizlenmediği
 *      için Okey masasının üstüne Pişti masasını basmaya devam ediyordu.
 *   2) Adaptörler PAYLAŞILAN sokete (window.__gvRoomSocket) dinleyici ekliyor
 *      ama ASLA kaldırmıyordu; her odaya girişte dinleyiciler üst üste binerdi.
 *   3) Adaptörler açılışta yakaladıkları roomId'yi tutup eski odaya hamle
 *      göndermeye devam edebiliyordu.
 *   4) `gv:roomGameStarted` dinleyicileri `e` parametresini ALMADAN `e.detail`
 *      okuyordu → ReferenceError; altı adaptör bu olayla hiç açılmıyordu.
 *   5) Adaptörler odaya HER SEFERİNDE rastgele bir misafir anahtarıyla yeniden
 *      katılıyordu (bekleme odası zaten katılmışken) → sunucuda ikinci kimlik.
 *   6) Kart masası her 500 ms'de yeniden çizildiği için tam o ana denk gelen
 *      tıklama öksüz düğüme gidiyor, hamle sunucuya ulaşmıyordu.
 *
 *  Bu katman adaptörlerin ortak işini tek yerde toplar: soket dinleyicilerini
 *  BİR KEZ bağlar, oda kimliğini sürekli doğrular, oda değişince/çıkışta her
 *  şeyi söker ve saat gibi ucuz güncellemeleri innerHTML'i yeniden yazmadan
 *  yapar. Adaptörler yalnız kendi çizimlerini ve tıklamalarını tanımlar.
 */
(function () {
  'use strict';
  if (window.GVArena) return;

  var defs = [];        // tanımlı adaptörler
  var active = null;    // tahtayı o an çizen adaptör örneği
  var bound = null;     // dinleyicilerin bağlı olduğu soket
  var handlers = null;  // {ev: fn} — sökmek için saklanır
  var tickTimer = null;
  var bitti = false;     // maç bitti: tahta donar, üzerine sonuç ekranı gelir

  function S() { try { return (typeof st !== 'undefined') ? st : null; } catch (_) { return null; } }
  function socketNow() { return window.__gvRoomSocket || window.__gvChessSocket || null; }

  function roomNow() {
    var s = S();
    var cand = [
      window.__gvActiveRoomId,
      window.__gvActiveRoom && window.__gvActiveRoom.id,
      s && s.roomWaitingState && s.roomWaitingState.room && s.roomWaitingState.room.id
    ];
    for (var i = 0; i < cand.length; i++) {
      if (cand[i] !== null && cand[i] !== undefined && String(cand[i]) !== '') return String(cand[i]);
    }
    // localStorage SON çare: oda terk edilince silinir, ama bazı akışlarda
    // geç silinebiliyor — bu yüzden yukarıdaki canlı kaynaklar önceliklidir.
    try { return String(localStorage.getItem('gv-room-id') || ''); } catch (_) { return ''; }
  }

  function boardEl() { return document.getElementById('boardArea'); }

  function findDef(kind) {
    for (var i = 0; i < defs.length; i++) {
      if (defs[i].kinds.indexOf(kind) !== -1) return defs[i];
    }
    return null;
  }

  /* Tahtayı yalnız BU katmanın bastığı içerik varsa temizle — okey/satranç/
     tavla istemcilerinin çizdiği masaya asla dokunma. */
  function clearBoard() {
    var a = boardEl();
    if (a && a.__gvArenaOwner) {
      a.innerHTML = '';
      a.__gvArenaOwner = null;
      a.__gvArenaHtml = null;
      a.__gvArenaDamga = null;
      a.__gvArenaNode = null;
    }
  }

  function paint(force) {
    if (!active || !active.state) return;
    // Oda değiştiyse (başka masaya geçildi ya da çıkıldı) ÇİZME ve bırak.
    if (String(active.roomId) !== roomNow()) { stop(); return; }
    var a = boardEl();
    if (!a) return;
    var html = active.def.render(active);
    /* İŞARETLEME (damga): bazı oyunların tahtası HTML'DE DEĞİL, TUVALDE
       yaşıyor (bilardo). Orada iki farklı oyun durumu birebir aynı HTML
       üretir ve yalnız HTML'e bakan bu karşılaştırma yeniden çizmeyi
       atlar — ÖLÇÜLEN HATA: rövanş kabul edilip yeni el başladığında
       skor 0-0 ve gruplar "Açık masa" olduğu için HUD metni eski maçın
       son hâliyle AYNI oluyordu; tuval hiç yeniden çizilmiyor ve oyuncu
       dağılmış eski topları görmeye devam ediyordu (kullanıcı raporu:
       "rövanş kabul edildi diyor ama oyun sıfırdan başlamıyor, ekran öyle
       kalıyor"). Adaptör isterse bir damga verir; damga değiştiyse tuval
       yeniden çizilir. */
    var damga = null;
    if (typeof active.def.damga === 'function') {
      try { damga = active.def.damga(active); } catch (_) { damga = null; }
    }
    if (force || a.__gvArenaHtml !== html || a.__gvArenaOwner !== active.def.id ||
        (damga != null && a.__gvArenaDamga !== damga)) {
      a.__gvArenaDamga = damga;
      a.innerHTML = html;
      a.__gvArenaHtml = html;
      a.__gvArenaOwner = active.def.id;
      // Sahiplik KANITI: yazdığımız düğümü sakla. Başka bir istemci
      // (okey/satranç/tavla) #boardArea'yı yeniden yazarsa bu düğüm DOM'dan
      // düşer ve bu katman kendini susturur — masaların üst üste binmesi
      // teknik olarak imkânsız hale gelir.
      a.__gvArenaNode = a.firstElementChild;
      if (active.def.bind) { try { active.def.bind(a, active); } catch (e) { console.error('[Arena] bind', e); } }
    }
    updateClock();
  }

  /* Saat metni innerHTML yeniden yazılmadan güncellenir: 500 ms'de bir tüm
     masayı basmak, tam o ana denk gelen tıklamayı öldürüyordu. */
  function updateClock() {
    if (!active || !active.state) return;
    var a = boardEl();
    if (!a || a.__gvArenaOwner !== active.def.id) return;
    var el = a.querySelector('.gv-arena-clock');
    if (!el) return;
    var sec = Math.max(0, Math.ceil((Number(active.state.turnRemainingMs) || 0) / 1000));
    var txt = sec + ' sn';
    if (el.textContent !== txt) el.textContent = txt;
  }

  /* ÜSTTEKİ SÜRE ŞERİDİ (#topTimers)
     Bu oyunlarda ANA saat yoktur — sunucu yalnız hamle süresini işletir.
     Şerit bu yüzden donmuş bir "10:00" gösteriyordu ve sıranın kimde
     olduğu yalnız tahtanın üstündeki yazıdan anlaşılıyordu. Artık şerit
     sıra bilgisini taşır: sırası gelen kart vurgulanır ve hamle geri
     sayımı DOĞRUDAN o kartın içinde işler (js/move-clock.js). */
  function seatCountOf(gs) {
    if (gs && Array.isArray(gs.handCounts) && gs.handCounts.length) return gs.handCounts.length;
    return 2;
  }
  function setName(card, txt) {
    var el = card && card.querySelector('.timer-name');
    if (el && el.textContent !== txt) el.textContent = txt;
  }
  function syncStrip() {
    if (!window.GVMoveClock) return;
    var gs = active && active.state;
    var strip = document.getElementById('topTimers');
    if (!gs || !strip) { if (window.GVMoveClock) GVMoveClock.clear(); return; }
    var cards = strip.querySelectorAll('.timer');
    if (cards.length < 2) return;

    var n = seatCountOf(gs);
    var me = (typeof active.seat === 'number') ? active.seat : null;
    var turn = (typeof gs.turnSeat === 'number') ? gs.turnSeat
             : (typeof gs.turn === 'number') ? gs.turn : null;
    var idx = 0;

    if (active.isSpectator || me === null) {
      if (n <= 2) {
        setName(cards[0], '🔵 Koltuk 1'); setName(cards[1], '🔴 Koltuk 2');
        idx = (turn === 1) ? 1 : 0;
      } else {
        setName(cards[0], '👁️ Sıradaki koltuk'); setName(cards[1], '⏳ Diğer koltuklar');
        idx = 0;
      }
    } else if (n <= 2) {
      setName(cards[0], '🔵 Siz'); setName(cards[1], '🔴 Rakip');
      idx = (turn === me) ? 0 : 1;
    } else {
      setName(cards[0], '🔵 Siz'); setName(cards[1], '🔴 Rakipler');
      idx = (turn === me) ? 0 : 1;
    }

    var kalan = gs.turnRemainingMs;
    if (gs.status === 'playing' && typeof kalan === 'number' && kalan >= 0) {
      GVMoveClock.set({
        activeIndex: idx,
        remainingMs: kalan,
        limitMs: gs.turnLimitMs,
        serverNow: gs.serverNow,
        mainClock: false,         // bu oyunlarda ana saat yok: sayaç BÜYÜK gösterilir
        // Hamle süresi uyarı tonu yalnız KENDİ sıramda çalar; izleyicinin
        // hamle süresi yoktur (bkz. js/move-clock.js).
        benim: !active.isSpectator && me !== null && turn === me,
        frozen: gs.turnFrozen === true
      });
    } else {
      GVMoveClock.clear();
    }
  }

  /* ======================= OYUN SESLERİ (ortak yedi oyun) =======================
     Kullanıcı isteği: "Oyunlarda ses açma ve kapatma hepsinde geçerli olsun."
     Ses anahtarı her odanın başlığında vardı ama bu yedi oyunun (dama, Türk
     daması, reversi, gomoku, 4 sıra, pişti, batak) HİÇ sesi yoktu: oyuncu
     düğmeye basıyor, hiçbir şey değişmiyordu. Artık hamle ve sıra sesleri
     buradan çalınır; hepsi GVDeniz.ses.cal yolundan geçer, yani anahtar
     kapalıysa duyulmaz. (Hamle süresi uyarısı ayrıdır — js/move-clock.js.) */
  var sonHamleImza = null, sonSiraSes = null;
  function ses(ad) {
    try { if (window.GVDeniz && GVDeniz.ses) GVDeniz.ses.cal(ad); } catch (_) {}
  }
  /* Tahtanın o anki özeti: paket her değiştiğinde değil, gerçekten bir HAMLE
     olduğunda ses çalsın (sunucu saat tazelemesi için ses çıkmamalı). */
  function hamleImzasi(gs) {
    if (!gs) return null;
    var p = [gs.moveCount, gs.turnCount, gs.ply, gs.lastMoveAt];
    for (var i = 0; i < p.length; i++) if (typeof p[i] === 'number') return 'n' + i + ':' + p[i];
    // Sayaç yollamayan oyunlarda tahtanın kendisinden imza çıkar.
    try {
      if (Array.isArray(gs.board)) return 'b:' + JSON.stringify(gs.board).length + ':' + JSON.stringify(gs.board);
      if (Array.isArray(gs.handCounts)) return 'h:' + gs.handCounts.join(',') + '/' + (gs.lastCard ? JSON.stringify(gs.lastCard) : '');
    } catch (_) {}
    return null;
  }
  function sesleriIsle(gs, yeniMac) {
    if (!gs) return;
    if (gs.status !== 'playing') { sonHamleImza = null; sonSiraSes = null; return; }
    var imza = hamleImzasi(gs);
    if (yeniMac || sonHamleImza === null) { sonHamleImza = imza; sonSiraSes = null; }
    else if (imza !== null && imza !== sonHamleImza) { sonHamleImza = imza; ses('tasKoy'); }
    // SIRA ZİLİ: sıra bana geçtiğinde bir kez (izleyicide hiç).
    var me = (active && typeof active.seat === 'number') ? active.seat : null;
    var turn = (typeof gs.turnSeat === 'number') ? gs.turnSeat
             : (typeof gs.turn === 'number') ? gs.turn : null;
    var benimSira = !(active && active.isSpectator) && me !== null && turn === me;
    var anahtar = benimSira ? ('t' + turn + ':' + (gs.round || 0)) : null;
    if (anahtar && anahtar !== sonSiraSes) { sonSiraSes = anahtar; ses('zil'); }
    if (!benimSira) sonSiraSes = null;
  }

  function onState(p, yeniMac) {
    if (!p || !p.gameState) return;
    var kind = p.gameState.kind;
    var def = findDef(kind);
    if (!def) return;                                   // okey/satranç/tavla kendi istemcisinde
    var rid = String(p.roomId == null ? '' : p.roomId);
    var cur = roomNow();
    if (!cur || rid !== cur) return;                    // BAŞKA/ESKİ odanın paketi — yoksay
    if (bitti && p.gameState.status === 'playing') { bitti = false; kapatBitis(); }
    if (bitti) return;                                   // bitmiş maçın geç paketi
    /* BAĞLANTI KOPUP DÖNDÜ (kopmadaSurer: oyun tarayıcıda çalışan tek kişilik
       oyunlar): sunucu dönen oyuncuya yeniden 'gameStarted' yollar. Oyun zaten
       ekranda sürüyor; baştan çizmek onu SIFIRLARDI. Masa bu arada başkasına
       geçtiyse de (izleyici paketi) süren oyun kapatılmaz. */
    var suruyor = !!(def.kopmadaSurer && active && active.def === def &&
                     String(active.roomId) === rid && !active.isSpectator);
    if (suruyor && p.isSpectator) return;
    if (!active || active.def.id !== def.id) {
      active = { def: def, state: null, seat: null, roomId: rid,
                 emit: emitFor(def), repaint: function () { paint(true); } };
    }
    active.state = p.gameState;
    active.roomId = rid;
    /* KOLTUK SEÇEREK İZLEME (pişti / batak / amiral battı — bkz.
       js/izleyici.js): izleyici bir oyuncu seçtiyse sunucu O KOLTUĞUN
       paketini ve seat'ini yollar; adaptör tahtayı o gözden çizer.
       İzleyicide seat NULL da anlamlıdır (izlenen oyuncu izni kaldırdı →
       tarafsız görünüm), bu yüzden izleyici için null DA yazılır; oyuncuda
       null yoksayılır (eski davranış: ara paketler koltuğu silmesin). */
    if (p.isSpectator) active.seat = (typeof p.seat === 'number') ? p.seat : null;
    else if (p.seat !== undefined && p.seat !== null) active.seat = p.seat;
    active.isSpectator = !!p.isSpectator;
    paint(!!yeniMac && !suruyor);
    syncStrip();
    sesleriIsle(p.gameState, !!yeniMac);
  }

  /* sessiz: oyuncunun hamlesi olmayan bildirim (ör. tek kişilik oyunun
     saniyelik skor özeti) — bağlantı yokken uyarı göstermeden atlanır.
     Uyarı 3 sn'de bir yinelenir: futbol / hava hokeyi gibi sürekli girdi
     yollayan oyunlarda ekranı doldurmasın. */
  var sonKopukUyari = 0;
  function emitFor(def) {
    return function (ev, data, sessiz) {
      var s = socketNow();
      if (!s || !s.connected) {
        if (sessiz || Date.now() - sonKopukUyari < 3000) return;
        sonKopukUyari = Date.now();
        if (window.GV && GV.toast) GV.toast('🔌 Sunucu bağlantısı yok — hamle gönderilemedi.', 'error');
        return;
      }
      var rid = roomNow();
      if (!rid || (active && String(active.roomId) !== rid)) return;   // eski odaya hamle GÖNDERME
      s.emit(ev, Object.assign({ roomId: rid }, data || {}));
    };
  }

  /* Reddedilen hamle: kullanıcıya KOD değil CÜMLE gösterilir.
     Eskiden ekranda "Hamle reddedildi: illegal_move" yazıyordu. */
  function onReject(p) {
    /* Adaptör reddi kendisi gösterebilir (ör. Adam Asmaca'da "sözlükte yok
       → Kelime Bildir"); true dönerse genel uyarı basılmaz. */
    try {
      if (active && active.def && typeof active.def.onReject === 'function' && active.def.onReject(p, active) === true) return;
    } catch (_) {}
    var metin = window.GVMsg ? GVMsg.red(p && p.reason) : 'Bu işlem şu anda yapılamıyor.';
    if (window.GV && GV.toast) GV.toast(metin, 'warning');
  }

  // ---------------------------------------------------- MAÇ SONU EKRANI
  // Bu yedi oyunda maç bitişi İSTEMCİDE HİÇ ELE ALINMIYORDU: kazanan da
  // kaybeden de donmuş bir tahtayla kalıyor, rakip masadan ayrıldığında
  // hiçbir bildirim gelmiyordu. Sonuç artık tahtanın üzerinde gösterilir
  // ve iki taraf da oyunun lobisine döner.
  function kapatBitis() {
    /* Maç sonu ekranı artık tahtanın İÇİNDE değil: js/rematch.js onu
       #gvEndSlot yuvasına taşıyor (tahtayı kapatmasın diye). Bu yüzden
       yalnız tahtanın içine bakmak yetmez — belge genelinde aranır,
       yoksa "Lobiye dön"den sonra panel ekranda asılı kalıyordu. */
    document.querySelectorAll('.gv-end').forEach(function (e) {
      if (e && e.parentNode) e.parentNode.removeChild(e);
    });
    var r = document.getElementById('pg-room');
    if (r) r.classList.remove('gv-bitis-acik');
  }

  function lobiyeDon() {
    var s2 = S();
    var gid = (s2 && s2.curGame) || null;
    try { if (window.GV && typeof GV.openLobby === 'function') return GV.openLobby(gid); } catch (_) {}
    try { if (window.GV && typeof GV.page === 'function') GV.page('home'); } catch (_) {}
  }

  function bitisEkrani(p) {
    var a = boardEl();
    bitti = true;
    active = null;                                   // tahta donar, silinmez
    try { if (window.GVMoveClock) GVMoveClock.clear(); } catch (_) {}
    if (!a) return;
    kapatBitis();

    var m = window.GVMsg ? GVMsg.bitis(p)
          : { ikon: '🏁', baslik: 'Maç bitti', metin: '' };
    var kutu = document.createElement('div');
    kutu.className = 'gv-end' + (p && p.youWon ? ' win' : '');
    kutu.innerHTML =
      '<div class="gv-end-card">' +
        '<div class="gv-end-ico">' + m.ikon + '</div>' +
        '<div class="gv-end-title">' + m.baslik + '</div>' +
        '<div class="gv-end-text">' + m.metin + '</div>' +
        // Kullanıcı isteği: "lobiye dön butonu yanında rövanş talep et
        // butonu da olsun" — rövanş mantığı ortak modülde (js/rematch.js).
        '<div class="gv-end-row">' +
          '<button class="btn btn-p gv-end-btn" type="button">🏠 Lobiye dön</button>' +
          (window.GVRematch && !p.isSpectator ? window.GVRematch.butonHtml() : '') +
        '</div>' +
        '<div class="gv-end-hint"><span class="gv-end-sec">30</span> sn içinde lobiye döneceksiniz</div>' +
      '</div>';
    a.appendChild(kutu);

    var gitti = false;
    function git() { if (gitti) return; gitti = true; clearInterval(sayac); kapatBitis(); lobiyeDon(); }
    var btn = kutu.querySelector('.gv-end-btn');
    if (btn) btn.addEventListener('click', git);
    // Kullanıcı isteği: 30 sn içinde tıklama olmazsa otomatik lobiye.
    var kalan = 30;
    var sayac = setInterval(function () {
      // Rövanş oylaması sürerken geri sayım duraklar (oyuncu karar veriyor).
      if (window.GVRematch && window.GVRematch.beklemede()) {
        var b = kutu.querySelector('.gv-end-hint');
        if (b) b.innerHTML = '🔄 Rövanş bekleniyor…';
        return;
      }
      kalan--;
      var el = kutu.querySelector('.gv-end-sec');
      if (el) el.textContent = String(Math.max(0, kalan));
      if (kalan <= 0) git();
    }, 1000);
  }

  function onEnded(p) {
    if (!p) return;
    var rid = String(p.roomId == null ? '' : p.roomId);
    var cur = roomNow();
    if (rid && cur && rid !== cur) return;            // başka odanın paketi
    // Bu katman yalnızca KENDİ çizdiği masaların bitişini üstlenir; okey,
    // satranç ve tavla kendi bitiş ekranlarını gösterir.
    var a = boardEl();
    if (!active && !(a && a.__gvArenaOwner)) return;
    bitisEkrani(p);
  }

  function onPlayerLeft(p) {
    // Bitiş paketi zaten geldiyse ekran duruyor; burada yalnız kısa bilgi.
    if (bitti) return;
    var ad = p && p.leftName ? String(p.leftName).slice(0, 24) : 'Bir oyuncu';
    if (window.GV && GV.toast) GV.toast('🚪 ' + ad + ' masadan ayrıldı.', 'info');
  }

  function attach() {
    var s = socketNow();
    if (s === bound) return;
    detach();
    if (!s) return;
    /* 'gameStarted' YENİ BİR MAÇ demektir (ilk başlangıç ya da rövanş):
       HTML aynı kalsa bile tahta mutlaka baştan çizilir. */
    handlers = { gameStarted: function (p) { onState(p, true); },
                 gameStateUpdated: onState,
                 gameEnded: onEnded, playerLeft: onPlayerLeft };
    defs.forEach(function (d) {
      (d.reject || []).forEach(function (ev) { handlers[ev] = onReject; });
      // Bazı adaptörler (ör. bilardo) durum güncellemesi DIŞINDA kendi özel
      // olaylarını da dinlemek isteyebilir (ör. bir vuruşun kare kare akışı).
      // Bu, sökme/yeniden bağlama döngüsüne aynı şekilde dahil olur — adaptör
      // KENDİ soketine asla doğrudan dinleyici eklemez (dosya başındaki hata 2).
      if (d.events) {
        Object.keys(d.events).forEach(function (ev) { handlers[ev] = d.events[ev]; });
      }
    });
    Object.keys(handlers).forEach(function (ev) { s.on(ev, handlers[ev]); });
    bound = s;
  }

  function detach() {
    if (bound && handlers) {
      Object.keys(handlers).forEach(function (ev) {
        try { bound.off(ev, handlers[ev]); } catch (_) {}
      });
    }
    bound = null;
    handlers = null;
  }

  /* Adaptörü durdur: çizim yok, durum yok, tahta bu katmana aitse temizlenir. */
  function stop() {
    active = null;
    bitti = false;
    kapatBitis();
    clearBoard();
    try { if (window.GVMoveClock) GVMoveClock.clear(); } catch (_) {}
  }

  /* Odadan çıkış / masa değişimi: her şeyi söker. */
  function reset() {
    sonHamleImza = null; sonSiraSes = null;
    stop();
    detach();
  }

  function tick() {
    attach();                       // soket değiştiyse yeniden bağlan
    if (!active) return;
    if (String(active.roomId) !== roomNow()) { stop(); return; }
    var a = boardEl();
    if (!a) return;
    // Masa başka bir istemci (okey/satranç/tavla) tarafından ele geçirildiyse
    // bu adaptör susar — üstüne yazmaz.
    if (a.__gvArenaOwner !== active.def.id) { active = null; return; }
    if (a.__gvArenaNode && !a.contains(a.__gvArenaNode)) {   // masa el değiştirdi
      a.__gvArenaOwner = null; a.__gvArenaHtml = null; a.__gvArenaNode = null;
      active = null;
      return;
    }
    if (active.state && Number(active.state.turnRemainingMs) > 0 && !active.state.turnFrozen) {
      active.state.turnRemainingMs = Math.max(0, Number(active.state.turnRemainingMs) - 500);
    }
    updateClock();   // tahta içindeki küçük saat (kart masası)
    // Kart içindeki büyük geri sayımı GVMoveClock kendi 250 ms'lik
    // döngüsünde sayar; burada yalnız vurgu/isim tazelenir.
  }

  window.GVArena = {
    define: function (def) {
      if (!def || !def.id || !Array.isArray(def.kinds) || typeof def.render !== 'function') return;
      if (defs.some(function (d) { return d.id === def.id; })) return;
      defs.push(def);
      detach();                     // yeni reject olayları için yeniden bağla
      attach();
    },
    reset: reset,
    stop: stop,
    /* Adaptörler seçim/vurgu değişince tahtayı yeniden çizdirir. */
    repaint: function () { paint(true); },
    /* Test/teşhis: maç sonu ekranı açık mı? */
    ended: function () { return bitti; },
    roomId: roomNow,
    activeId: function () { return active ? active.def.id : null; },
    /* Teşhis/test: tahtayı çizen adaptörün son sunucu durumu */
    state: function () { return active ? active.state : null; },
    seat: function () { return active ? active.seat : null; },
    /* Test/teşhis: dışarıdan durum enjekte etmek için */
    _onState: onState
  };

  // Adaptör dosyası arena'dan ÖNCE yüklenmiş olabilir (dinamik yükleme,
  // eski index.html, farklı önbellek): kuyrukta bekleyen tanımları al.
  var queued = window.__gvArenaQueue || [];
  window.__gvArenaQueue = { push: function (d) { window.GVArena.define(d); } };
  queued.forEach(function (d) { window.GVArena.define(d); });

  // Oda terk edildiğinde bekleme odası köprüsü burayı çağırır (ve olay yayar).
  window.__gvOnlineResets = window.__gvOnlineResets || [];
  window.__gvOnlineResets.push(reset);
  window.addEventListener('gv:roomLeft', reset);
  window.addEventListener('gv:roomGameStarted', attach);
  window.addEventListener('gv:roomReady', attach);

  tickTimer = setInterval(tick, 500);
  attach();
})();
