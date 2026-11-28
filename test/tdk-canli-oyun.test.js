'use strict';
/* TDK CANLI DOĞRULAMA — oyun akışı (Kelimelik + Adam Asmaca).
   Sahte bir TDK sunucusu (yerel HTTP) kurulur; server.js ona TDK_URL ile
   bağlanır. Doğrulanır:
     1) Yerel sözlükte olmayan ama TDK'de bulunan kelime: hamle KABUL edilir,
        kelime sözlüğe ve bildirim kaydına ("TDK" kaynaklı, eklendi) girer.
     2) TDK'de de olmayan kelime: hamle reddedilir, payload'da tdk:'yok'.
     3) Kurucunun REDDETTİĞİ kelime TDK'de olsa da kabul edilmez (TDK'ye
        sorulmaz bile).
     4) TDK cevap vermezse (zaman aşımı) kelime "yok" sayılmaz: tdk:'erisilemedi',
        kelime yeniden-dene kuyruğuna girer.
     5) Adam Asmaca: gizleyenin TDK'den doğrulanan kelimesi kilitlenir.
     6) /api/tdk/durum herkese açık özet döner (kelime listesi içermez). */
const os = require('os');
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');
const io = require('socket.io-client');

const TDK = {
  'selfi': [{ madde: 'selfi', ozel_mi: '0', anlamlarListe: [{ anlam: 'Özçekim' }] }],
  'tıvıt': [{ madde: 'tıvıt', ozel_mi: '0', anlamlarListe: [{ anlam: '…' }] }],
  'podcast': [{ madde: 'podcast', ozel_mi: '0', anlamlarListe: [{ anlam: '…' }] }],
  'yavaş': null      // aşağıda yavaş cevap
};
const cagrilar = [];
let yavasMs = 0;
const tdkSunucu = http.createServer((req, res) => {
  const k = decodeURIComponent(String(req.url).split('ara=')[1] || '');
  cagrilar.push(k);
  const gonder = () => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(TDK[k] || { error: 'Sonuç bulunamadı' }));
  };
  if (yavasMs) setTimeout(gonder, yavasMs); else gonder();
});

function conn(url, name) {
  const s = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  return new Promise((ok, no) => { s.once('connect', () => { s.name = name; ok(s); }); s.once('connect_error', no); });
}
const once = (s, e, ms) => new Promise((ok, no) => {
  const t = setTimeout(() => no(Error('timeout ' + e)), ms || 6000);
  s.once(e, x => { clearTimeout(t); ok(x); });
});

async function masaAc(url, id, oyun) {
  const a = await conn(url, id + 'A'), b = await conn(url, id + 'B');
  const ja = once(a, 'joinedRoom'), jb = once(b, 'joinedRoom');
  const ortak = { roomId: id, gameId: oyun, maxPlayers: 2, durationMinutes: 15 };
  a.emit('joinRoom', Object.assign({ userName: a.name, userKey: 'test:' + a.name }, ortak));
  b.emit('joinRoom', Object.assign({ userName: b.name, userKey: 'test:' + b.name }, ortak));
  await Promise.all([ja, jb]);
  const ga = once(a, 'gameStarted'), gb = once(b, 'gameStarted');
  a.emit('setReady', { ready: true }); b.emit('setReady', { ready: true });
  await Promise.all([ga, gb]);
  return { a, b };
}

/* Sıradaki oyuncunun soketini bul ve ıstakasını verilen harflerle doldur. */
function siradaki(room, a, b) {
  const seat = room.kelimelik.turn;
  const p = room.players.find(x => x.seat === seat);
  return { s: p.id === a.id ? a : b, seat };
}
const yatay = kelime => [...kelime].map((h, i) => ({ r: 7, c: 7 - Math.floor([...kelime].length / 2) + i, harf: h }));

async function main() {
  await new Promise(ok => tdkSunucu.listen(0, '127.0.0.1', ok));
  process.env.GV_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tdk-oyun-'));
  process.env.TDK_CANLI = '1';
  process.env.TDK_URL = 'http://127.0.0.1:' + tdkSunucu.address().port + '/gts?ara=';
  process.env.TDK_ARALIK_MS = '0';
  process.env.TDK_ZAMAN_ASIMI_MS = '400';
  process.env.TDK_GECE = '0';

  const srv = require('../server');
  const kl = require('../kelimelik-engine');
  const bildirim = require('../kelimelik-bildirim');
  await srv.start(0);
  const url = 'http://127.0.0.1:' + srv.server.address().port;
  const rooms = srv.rooms;

  assert.ok(!kl.sozluktekiMi('SELFİ'), 'ön koşul: SELFİ yerel sözlükte olmamalı');
  assert.ok(!kl.sozluktekiMi('TIVIT'), 'ön koşul: TIVIT yerel sözlükte olmamalı');

  // ---------- 1) TDK'de var → hamle kabul, sözlüğe eklendi ----------
  {
    const { a, b } = await masaAc(url, 'tdk-kl1', 'kelimelik');
    const room = rooms.get('tdk-kl1');
    const { s, seat } = siradaki(room, a, b);
    room.kelimelik.racks[seat] = ['S', 'E', 'L', 'F', 'İ', 'A', 'B'];
    const kontrol = once(s, 'kelimelikTdkKontrol');
    const eklendi = once(s, 'kelimelikTdkEklendi');
    const guncel = once(s, 'gameStateUpdated');
    s.emit('kelimelikMove', { roomId: 'tdk-kl1', konumlar: yatay('SELFİ') });
    assert.deepStrictEqual((await kontrol).kelimeler, ['SELFİ']);
    assert.deepStrictEqual((await eklendi).kelimeler, ['SELFİ']);
    const st = await guncel;
    assert.strictEqual(st.gameState.board[7][7].harf, 'L', 'kelime tahtaya yerleşmeli');
    assert.ok(st.gameState.scores[seat] > 0, 'hamle puan almalı');
    assert.ok(kl.sozluktekiMi('SELFİ'), 'kelime sözlüğe eklenmeli (Adam Asmaca da kullanır)');
    const kayit = bildirim.liste({ durum: 'eklendi' }).find(x => x.kelime === 'SELFİ');
    assert.ok(kayit && kayit.kaynak === 'tdk' && kayit.kim === 'TDK', 'kayıt TDK kaynaklı eklendi olmalı');
    assert.ok(bildirim.eklenenler().some(x => x.kelime === 'SELFİ'), 'Yöncü\'ye yazılacak listede olmalı');
    assert.deepStrictEqual(cagrilar, ['selfi'], 'TDK\'ye küçük harfle tek sorgu gitmeli');

    // ---------- 2) TDK'de de yok → ret, tdk:'yok' ----------
    const { s: s2, seat: seat2 } = siradaki(room, a, b);
    room.kelimelik.racks[seat2] = ['B', 'A', 'L', 'İ', 'K', 'Ç', 'Z'];
    const ret = once(s2, 'kelimelikRejected');
    /* L(7,7) üzerinden dikey: Ç L Z → yerel sözlükte yok, TDK'de de yok */
    s2.emit('kelimelikMove', { roomId: 'tdk-kl1', konumlar: [{ r: 6, c: 7, harf: 'Ç' }, { r: 8, c: 7, harf: 'Z' }] });
    const r = await ret;
    assert.strictEqual(r.reason, 'sozlukte_yok');
    assert.deepStrictEqual(r.kelimeler, ['ÇLZ']);
    assert.strictEqual(r.tdk, 'yok', 'TDK cevabı istemciye iletilmeli');
    assert.strictEqual(room.kelimelik.turn, seat2, 'ret sonrası sıra aynı oyuncuda kalmalı');
    a.disconnect(); b.disconnect();
  }

  // ---------- 3) kurucunun reddettiği kelime TDK'ye sorulmaz ----------
  {
    bildirim.ekle({ kelimeler: ['TIVIT'], oyun: 'kelimelik', ts: Date.now() });
    assert.ok(bildirim.durumAta('TIVIT', 'reddedildi'));
    const { a, b } = await masaAc(url, 'tdk-kl3', 'kelimelik');
    const room = rooms.get('tdk-kl3');
    const { s, seat } = siradaki(room, a, b);
    room.kelimelik.racks[seat] = ['T', 'I', 'V', 'I', 'T', 'A', 'B'];
    const n = cagrilar.length;
    const ret = once(s, 'kelimelikRejected');
    s.emit('kelimelikMove', { roomId: 'tdk-kl3', konumlar: yatay('TIVIT') });
    const r = await ret;
    assert.strictEqual(r.tdk, 'yok');
    assert.strictEqual(cagrilar.length, n, 'reddedilmiş kelime için TDK\'ye gidilmemeli');
    assert.ok(!kl.sozluktekiMi('TIVIT'));
    a.disconnect(); b.disconnect();
  }

  // ---------- 4) TDK cevap vermezse "yok" sayılmaz ----------
  {
    const { a, b } = await masaAc(url, 'tdk-kl4', 'kelimelik');
    const room = rooms.get('tdk-kl4');
    const { s, seat } = siradaki(room, a, b);
    room.kelimelik.racks[seat] = ['P', 'O', 'D', 'C', 'A', 'S', 'T'];
    yavasMs = 1500;
    const ret = once(s, 'kelimelikRejected');
    s.emit('kelimelikMove', { roomId: 'tdk-kl4', konumlar: yatay('PODCAST') });
    const r = await ret;
    yavasMs = 0;
    assert.strictEqual(r.tdk, 'erisilemedi');
    const d = await (await fetch(url + '/api/tdk/durum')).json();
    assert.strictEqual(d.ok, true);
    assert.strictEqual(d.etkin, true);
    assert.strictEqual(d.erisim, 'hata', 'zaman aşımı durumda görünmeli');
    assert.ok(!('supheliler' in d) && !('eklenenler' in d), 'açık özet kelime listesi içermemeli');
    a.disconnect(); b.disconnect();
  }

  // ---------- 5) Adam Asmaca: TDK'den doğrulanan kelime kilitlenir ----------
  {
    const { a, b } = await masaAc(url, 'tdk-aa1', 'adamasmaca');
    const room = rooms.get('tdk-aa1');
    const gp = room.players.find(x => x.seat === room.adamasmaca.gizleyen);
    const g = gp.id === a.id ? a : b;
    const kilit = once(g, 'adamasmacaWordLocked');
    g.emit('adamasmacaWord', { roomId: 'tdk-aa1', kelime: 'podcast', ipucu: 'yayın' });
    const k = await kilit;
    assert.strictEqual(k.harfSayisi, 7);
    assert.strictEqual(room.adamasmaca.kelime, 'PODCAST');
    assert.ok(kl.sozluktekiMi('PODCAST'), 'Adam Asmaca\'da doğrulanan kelime ortak sözlüğe girmeli');
    const d = await (await fetch(url + '/api/tdk/durum')).json();
    assert.strictEqual(d.erisim, 'ok', 'başarılı sorgudan sonra erişim ok olmalı');
    assert.ok(d.sayac.eklenen >= 2);
    a.disconnect(); b.disconnect();
  }

  // ---------- 6) ayrıntılı durum kurucuya özel ----------
  {
    const r = await fetch(url + '/api/tdk/durum?ayrinti=1');
    assert.ok(r.status === 401 || r.status === 403, 'ayrıntı yetkisiz okunamamalı (' + r.status + ')');
    const r2 = await fetch(url + '/api/tdk/dene', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"kelime":"selfi"}' });
    assert.ok(r2.status === 401 || r2.status === 403, 'TDK deneme ucu yetkisiz kullanılamamalı');
  }

  console.log('tdk-canli-oyun.test.js: TÜM TESTLER GEÇTİ');
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
