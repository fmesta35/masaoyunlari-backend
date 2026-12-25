'use strict';
/* TEK KİŞİLİK OYUNLAR — motor, masa akışı, izleyici röle, arayüz bağları
   Apex Garage / Gölge Labirenti / AYLA: 1 koltuklu masa, "Hazırım" oyunu başlatır,
   izleyiciye özet + görüntü karesi iletilir, oyuncu çıkınca masa biter. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-solo-'));
process.env.GV_DATA_DIR = TMP;
process.env.GV_POST_GAME_HOLD_MS = '400';
process.env.GV_RECONNECT_GRACE_MS = '1500';   // kopan oyuncunun masası bu kadar tutulur (üretimde 45 sn)

const assert = require('assert');
const ioClient = require('socket.io-client');
const E = require('../solo-engine.js');
const serverModule = require('../server.js');
const KOK = path.join(__dirname, '..');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');

function connect(url, name) {
  const s = ioClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('bağlantı: ' + name)), 8000);
    s.on('connect', () => { clearTimeout(t); s.userName = name; res(s); });
    s.on('connect_error', rej);
  });
}
function once(s, ev, ms) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('zaman aşımı: ' + ev)), ms || 12000);
    s.once(ev, p => { clearTimeout(t); res(p); });
  });
}
const bekle = ms => new Promise(r => setTimeout(r, ms));
const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

function motorTesti() {
  assert.deepStrictEqual(E.OYUN_IDLERI.sort(), ['apexgarage', 'ayla', 'cevikkuvvet', 'futbol', 'golgelabirenti', 'restoran']);
  assert.ok(E.tekKisilikMi('ayla') && !E.tekKisilikMi('okey'));
  const s = E.macBaslat({ oyun: 'ayla', seat: 0, simdi: 1000 });
  assert.strictEqual(s.status, 'playing');
  assert.strictEqual(E.ozetKaydet(s, { durum: 'oynuyor', skor: 120, seviye: '2<b>', metin: 'x' }, 2000), true);
  assert.strictEqual(s.ozet.seviye, '2b', 'etiket karakterleri temizlenmeli');
  assert.strictEqual(E.ozetKaydet(s, { skor: 5 }, 2100), false, 'sık özet yoksayılmalı');
  assert.strictEqual(E.ozetKaydet(s, { skor: -9, durum: 'x' }, 3000), true);
  assert.strictEqual(s.ozet.skor, 0); assert.strictEqual(s.ozet.durum, 'oynuyor');
  assert.strictEqual(s.enYuksekSkor, 120, 'en yüksek skor korunmalı');
  assert.strictEqual(E.kareKabul(s, 'data:text/html;base64,AAAA', 5000), false, 'yalnız JPEG');
  assert.strictEqual(E.kareKabul(s, 'data:image/jpeg;base64,' + 'A'.repeat(100 * 1024), 5000), false, 'büyük kare reddedilir');
  assert.strictEqual(E.kareKabul(s, JPG, 5000), true);
  assert.strictEqual(E.kareKabul(s, JPG, 5100), false, 'hız sınırı');
  const g = E.gorunum(s, 0);
  assert.strictEqual(g.kind, 'ayla'); assert.strictEqual(g.solo, true); assert.strictEqual(g.seat, 0);
  assert.strictEqual(E.gorunum(s, null).seat, null);
  E.pesEt(s);
  assert.strictEqual(s.status, 'finished');
  assert.strictEqual(E.ozetKaydet(s, { skor: 1 }, 99999), false, 'biten oturum kabul etmez');
  console.log('  ✓ 1) solo motor: özet temizliği, hız sınırı, kare doğrulama, görünüm');
}

async function onlineTesti() {
  const server = await serverModule.start(0);
  const BASE = `http://localhost:${server.address().port}`;
  const acik = [];
  for (const oyun of ['apexgarage', 'golgelabirenti', 'ayla', 'cevikkuvvet', 'restoran']) {
    const r = await (await fetch(BASE + '/api/rooms?gameId=' + oyun)).json();
    const masalar = r.rooms || r;
    assert.strictEqual(masalar.length, 6, oyun + ': 6 hazır masa');
    assert.ok(masalar.every(m => m.maxPlayers === 1), oyun + ': masalar tek kişilik');
  }
  /* Futbol 3D artık KARMA: 5 CPU'ya karşı (1 kişilik) + 5 çevrimiçi (2 kişilik)
     masa (ayrıntı: test/futbol-online.test.js). */
  {
    const r = await (await fetch(BASE + '/api/rooms?gameId=futbol')).json();
    const masalar = r.rooms || r;
    assert.strictEqual(masalar.filter(m => m.maxPlayers === 1).length, 5, 'futbol: 5 CPU masası');
    assert.strictEqual(masalar.filter(m => m.maxPlayers === 2).length, 5, 'futbol: 5 çevrimiçi masa');
  }
  console.log('  ✓ 2) beş oyun için 6 şer tek kişilik hazır masa; futbol 5 CPU + 5 çevrimiçi');

  const oyun = 'golgelabirenti';
  const oda = ((await (await fetch(BASE + '/api/rooms?gameId=' + oyun)).json()).rooms || [])[0];
  const rid = String(oda.id);
  const P = await connect(BASE, 'solo-P');
  const W = await connect(BASE, 'solo-W');
  acik.push(P, W);
  P.emit('joinRoom', { roomId: rid, gameId: oyun, userName: 'solo-P', userKey: 'test:P', maxPlayers: 1, durationMinutes: oda.durationMinutes });
  await once(P, 'joinedRoom');
  const basladi = once(P, 'gameStarted', 12000);
  P.emit('setReady', { ready: true });
  const gs = await basladi;
  assert.strictEqual(gs.gameState.kind, oyun);
  assert.strictEqual(gs.gameState.solo, true);
  console.log('  ✓ 3) tek oyuncu "Hazırım" deyince oyun doğrudan başladı');

  W.emit('joinRoom', { roomId: rid, gameId: oyun, userName: 'solo-W', userKey: 'test:W', maxPlayers: 1, durationMinutes: oda.durationMinutes });
  const j = await once(W, 'joinedRoom');
  assert.strictEqual(j.role, 'spectator', 'ikinci kişi izleyici olmalı');

  const oz = once(W, 'soloOzet');
  P.emit('soloOzet', { ozet: { durum: 'oynuyor', skor: 77, seviye: '3', metin: 'Test' } });
  const o = await oz;
  assert.strictEqual(o.ozet.skor, 77);
  const kare = once(W, 'soloKare');
  P.emit('soloKare', { img: JPG });
  assert.strictEqual((await kare).img, JPG);
  console.log('  ✓ 4) izleyici oyuncunun özetini ve ekran karesini alıyor');

  // izleyici yollayamaz
  let sizdi = false;
  P.once('soloOzet', () => { sizdi = true; });
  W.emit('soloOzet', { ozet: { skor: 999 } });
  await bekle(500);
  assert.ok(!sizdi, 'izleyicinin özeti kabul edilmemeli');
  console.log('  ✓ 5) izleyici özet/kare yollayamıyor');

  /* KISA KOPMA (kullanıcı raporu, 25.12: "mobilde oynarken sunucu bağlantısı,
     hamle gönderilemedi dedi"): kopan oyuncunun masası hemen boşalmaz —
     araya giren masayı alamaz, oyuncu dönünce kaldığı oturuma bağlanır. */
  const kopan = String((((await (await fetch(BASE + '/api/rooms?gameId=' + oyun)).json()).rooms || [])[1]).id);
  const katil = (s, ad) => { const r = once(s, 'joinedRoom'); s.emit('joinRoom', { roomId: kopan, gameId: oyun, userName: ad, userKey: 'test:' + ad, maxPlayers: 1 }); return r; };
  const K1 = await connect(BASE, 'kopan'); acik.push(K1);
  await katil(K1, 'kopan');
  const kb = once(K1, 'gameStarted'); K1.emit('setReady', { ready: true }); await kb;
  K1.disconnect();
  await bekle(300);
  const Y = await connect(BASE, 'yabanci'); acik.push(Y);
  assert.strictEqual((await katil(Y, 'yabanci')).role, 'spectator', 'kopan oyuncunun masasına başkası oturamamalı');
  const K2 = await connect(BASE, 'kopan'); acik.push(K2);
  const donus = once(K2, 'gameStarted');
  assert.strictEqual((await katil(K2, 'kopan')).role, 'player', 'dönen oyuncu koltuğunda olmalı');
  assert.strictEqual((await donus).gameState.seat, 0);
  /* Dönmeyenin masası süre dolunca boşalır (masa kilitli kalmaz). */
  K2.disconnect();
  await bekle(2200);
  const Z = await connect(BASE, 'sonraki'); acik.push(Z);
  assert.strictEqual((await katil(Z, 'sonraki')).role, 'player', 'dönülmeyen masa boşalmalı');
  console.log('  ✓ 6) kısa kopmada masa tutuluyor, dönülmezse boşalıyor');

  acik.forEach(s => { try { s.close(); } catch (_) {} });
  server.close();
}

/* İSTEMCİ: bağlantı kopup dönerken oyun ekranı yeniden yüklenmez ve oyuncuya
   "hamle gönderilemedi" denmez (tek kişilik oyunda sunucuya hamle gitmez). */
function kopmaIstemciTesti() {
  const { JSDOM } = require('jsdom');
  const w = new JSDOM('<div id="pg-room"><div id="boardArea"></div></div>', { runScripts: 'outside-only', url: 'http://localhost/' }).window;
  const uyarilar = [], giden = [], dinleyen = {};
  w.GV = { toast: m => uyarilar.push(m) };
  w.fetch = () => new Promise(() => {});
  w.__gvActiveRoomId = '7';
  const soket = w.__gvRoomSocket = { connected: true, on: (o, f) => { dinleyen[o] = f; }, off: () => {}, emit: (o, v) => giden.push([o, v]) };
  w.eval(oku('js/online-arena.js'));
  w.eval(oku('js/tek-kisilik-online.js'));
  const paket = (izle) => ({ roomId: '7', seat: izle ? null : 0, isSpectator: !!izle, gameState: { kind: 'restoran', oyun: 'restoran', solo: true, status: 'playing', seat: izle ? null : 0, izleyici: 0 } });
  dinleyen.gameStarted(paket());
  const ilk = w.document.getElementById('tkFrame');
  assert.ok(ilk, 'oyun çerçevesi açılmalı');
  const ozet = () => w.dispatchEvent(new w.MessageEvent('message', { source: ilk.contentWindow, data: { src: 'tekkisilik', t: 'ozet', ozet: { skor: 5 } } }));

  ozet();
  assert.strictEqual(giden.length, 1, 'bağlıyken özet gider');
  soket.connected = false;
  ozet(); ozet();
  assert.deepStrictEqual(uyarilar, [], 'tek kişilik oyunda kopma uyarısı çıkmamalı');
  soket.connected = true;
  dinleyen.gameStarted(paket());
  assert.strictEqual(w.document.getElementById('tkFrame'), ilk, 'bağlantı dönünce oyun baştan yüklenmemeli');
  dinleyen.gameStarted(paket(true));
  assert.strictEqual(w.document.getElementById('tkFrame'), ilk, 'masa bu arada başkasına geçtiyse de süren oyun kapanmamalı');
  ozet();
  assert.strictEqual(giden.length, 2, 'dönüşten sonra özet yine gider');

  /* Masadan çıkıp yeniden oturunca oyun BAŞTAN açılır. */
  w.dispatchEvent(new w.Event('gv:roomLeft'));
  w.__gvActiveRoomId = '7';
  w.dispatchEvent(new w.Event('gv:roomReady'));
  dinleyen.gameStarted(paket());
  const yeni = w.document.getElementById('tkFrame');
  assert.ok(yeni && yeni !== ilk, 'yeni oturuşta oyun yeniden açılmalı');

  /* Çevrimiçi oyunda uyarı KALIR ama sürekli girdi yollayan oyunda yağmur gibi yağmaz. */
  w.GVArena.define({ id: 'deneme', kinds: ['deneme'], render: () => '<p>x</p>', bind: (_, m) => { w.__m = m; } });
  dinleyen.gameStarted({ roomId: '7', seat: 0, gameState: { kind: 'deneme', status: 'playing' } });
  soket.connected = false;
  for (let i = 0; i < 40; i++) w.__m.emit('girdi', {});
  assert.strictEqual(uyarilar.length, 1, 'çevrimiçi oyunda kopma bir kez bildirilmeli');
  w.close();
  console.log('  ✓ 7) kopup dönünce oyun ekranı aynı kalıyor, tek kişilikte uyarı yok');
}

function arayuzTesti() {
  const sayfa = oku('index.html');
  assert.ok(/apexgarage:\{name:/.test(sayfa) && /golgelabirenti:\{name:/.test(sayfa) && /ayla:\{name:/.test(sayfa) && /cevikkuvvet:\{name:/.test(sayfa) && /futbol:\{name:/.test(sayfa) && /restoran:\{name:/.test(sayfa), 'GAMES kayıtları');
  assert.ok(/js\/tek-kisilik-online\.js/.test(sayfa), 'adaptör bağlı');
  assert.ok(/homeSolo/.test(sayfa) && /Tek Kişilik Oyunlar/.test(sayfa), 'ana sayfa bölümü');
  /* Futbol tek kişilik listesinde değil, Popüler Oyunlar'da (karma oyun). */
  assert.ok(/const TEK_KISILIK = \['apexgarage', 'golgelabirenti', 'ayla', 'cevikkuvvet', 'restoran'\];/.test(sayfa), 'futbol tek kişilik listesinden çıktı');
  assert.ok(/futbol:\{name:'Futbol 3D',icon:'⚽',cat:'strategy'/.test(sayfa), 'futbol Popüler Oyunlar kategorisinde');
  assert.ok(/js\/futbol-online\.js/.test(sayfa), 'futbol çevrimiçi adaptörü bağlı');
  assert.ok(/\.tk-wrap\{/.test(sayfa) && /\.tk-frame\{/.test(sayfa), 'iframe stilleri');
  const ist = oku('js/tek-kisilik-online.js');
  assert.ok(/kinds: IDLER/.test(ist) && /e\.source !== frame\.contentWindow/.test(ist) && /damga: function/.test(ist));
  const sunucu = oku('server.js');
  assert.ok(/socket\.on\('soloOzet'/.test(sunucu) && /socket\.on\('soloKare'/.test(sunucu));
  const panel = oku('js/admin-panel.js');
  assert.ok(/apexgarage: 2801/.test(panel) && /golgelabirenti: 2851/.test(panel) && /ayla: 2901/.test(panel) && /cevikkuvvet: 2951/.test(panel) && /futbol: 3001/.test(panel) && /restoran: 3051/.test(panel), 'panel taban numaraları');
  for (const f of ['apexgarage', 'golgelabirenti', 'ayla', 'cevikkuvvet', 'futbol', 'restoran']) {
    assert.ok(fs.existsSync(path.join(KOK, 'assets/covers', f + '.jpg')), f + ' kapağı');
    const h = oku('assets/oyunlar/tek-' + f + '.html');
    assert.ok(/src:\s*'tekkisilik'|src:"tekkisilik"|tekkisilik/.test(h), f + ': köprü enjekte');
  }
  console.log('  ✓ 8) istemci, ana sayfa bölümü, panel, kapaklar ve oyun dosyaları bağlı');
}

(async () => {
  try {
    motorTesti();
    await onlineTesti();
    kopmaIstemciTesti();
    arayuzTesti();
    console.log('OK tek kişilik oyunlar: motor, masa akışı, izleyici rölesi, arayüz');
    process.exit(0);
  } catch (e) { console.error('TEK KİŞİLİK HATASI:', e); process.exit(1); }
})();
