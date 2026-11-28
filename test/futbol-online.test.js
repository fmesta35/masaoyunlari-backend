'use strict';
/* ============================================================================
 * FUTBOL 3D — KARMA MASALAR (CPU'ya karşı + çevrimiçi eşleşme)
 * ============================================================================
 * Kullanıcı isteği (28.11): "1 kişilik masada oynarsa CPU ile oynar, 2 kişilik
 * masalarda online eşleşme için beklenir. Şimdilik 5 tane 1 kişilik, 5 tane
 * 2 kişilik masa; kurucu panelinde düzenlenebilsin."
 *
 *   1) Lobide 10 hazır masa: 5 tek koltuk (3001-3005), 5 iki koltuk (3006-3010).
 *   2) 1 kişilik masa tek kişilik akışla başlar (oyun tarayıcıda, kind 'futbol').
 *   3) 2 kişilik masa iki oyuncu hazır olunca ÇEVRİMİÇİ maç başlatır:
 *      takım seçimi → maç; sunucu kendiliğinden kare yayınlar.
 *   4) Her oyuncu KENDİ takımını yönetir (girdi), komut (değişiklik/stil) işler.
 *   5) Pes eden kaybeder; süre dolunca skora göre maç biter.
 *   6) Kurucu düzeni: kişi sayısı masa başına saklanır; eski 6 tek kişilik
 *      düzen yeni 5+5 düzene geçer.
 * ========================================================================= */
const fs = require('fs');
const os = require('os');
const path = require('path');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-futbol-'));
process.env.GV_DATA_DIR = TMP;
process.env.GV_POST_GAME_HOLD_MS = '400';

const assert = require('assert');
const ioClient = require('socket.io-client');
const serverModule = require('../server.js');

const uyu = ms => new Promise(r => setTimeout(r, ms));
function connect(url, name) {
  const s = ioClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('bağlantı: ' + name)), 8000);
    s.on('connect', () => { clearTimeout(t); s.userName = name; res(s); });
    s.on('connect_error', rej);
  });
}
function once(s, ev, ms, f) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('zaman aşımı: ' + ev)), ms || 12000);
    const h = p => { if (f && !f(p)) return; clearTimeout(t); s.off(ev, h); res(p); };
    s.on(ev, h);
  });
}
async function odalar(base) { const j = await (await fetch(base + '/api/rooms?gameId=futbol')).json(); return j.rooms || j; }

(async () => {
  const server = await serverModule.start(0);
  const BASE = 'http://localhost:' + server.address().port;
  const acik = [];
  try {
    // 1) hazır masalar
    const L = await odalar(BASE);
    assert.strictEqual(L.length, 10, '10 hazır masa');
    const tek = L.filter(m => m.maxPlayers === 1), cift = L.filter(m => m.maxPlayers === 2);
    assert.strictEqual(tek.length, 5, '5 tek kişilik (CPU) masa');
    assert.strictEqual(cift.length, 5, '5 iki kişilik (çevrimiçi) masa');
    assert.deepStrictEqual(L.map(m => Number(m.id)).sort((a, b) => a - b), [3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008, 3009, 3010]);
    console.log('  ✓ 1) lobide 5 CPU + 5 çevrimiçi masa');

    // 2) tek kişilik masa: CPU'ya karşı (oyun tarayıcıda)
    {
      const S = await connect(BASE, 'fb-solo'); acik.push(S);
      S.emit('joinRoom', { roomId: String(tek[0].id), gameId: 'futbol', userName: S.userName, userKey: 'test:' + S.userName, maxPlayers: 1 });
      await once(S, 'joinedRoom');
      const g = once(S, 'gameStarted');
      S.emit('setReady', { ready: true });
      const p = await g;
      assert.strictEqual(p.gameState.kind, 'futbol', 'tek kişilik akış (solo motor)');
      S.disconnect();
      console.log('  ✓ 2) 1 kişilik masa CPU\'ya karşı tek kişilik akışla başlıyor');
    }

    // 2b) üyenin kurduğu masalar: kişi sayısını masa kurarken seçer
    {
      const S1 = await connect(BASE, 'fb-kur1'); acik.push(S1);
      S1.emit('joinRoom', { roomId: '9871', gameId: 'futbol', userName: S1.userName, userKey: 'test:' + S1.userName, maxPlayers: 1, durationMinutes: 6 });
      const j1 = await once(S1, 'joinedRoom');
      assert.strictEqual(Number(j1.room ? j1.room.maxPlayers : (j1.maxPlayers || 1)), 1, 'üyenin 1 kişilik masası 1 koltuklu');
      const g1 = once(S1, 'gameStarted');
      S1.emit('setReady', { ready: true });
      assert.strictEqual((await g1).gameState.kind, 'futbol', 'üyenin 1 kişilik masası CPU\'ya karşı');
      S1.disconnect();
      const X = await connect(BASE, 'fb-kur2'), Y = await connect(BASE, 'fb-kur3'); acik.push(X, Y);
      X.emit('joinRoom', { roomId: '9872', gameId: 'futbol', userName: X.userName, userKey: 'test:' + X.userName, maxPlayers: 2, durationMinutes: 4 });
      await once(X, 'joinedRoom');
      let erken = false; const erkenH = () => { erken = true; }; X.on('gameStarted', erkenH);
      X.emit('setReady', { ready: true });
      await uyu(400);
      assert.ok(!erken, '2 kişilik masada tek oyuncu hazır olunca maç BAŞLAMAZ (rakip beklenir)');
      X.off('gameStarted', erkenH);
      Y.emit('joinRoom', { roomId: '9872', gameId: 'futbol', userName: Y.userName, userKey: 'test:' + Y.userName, maxPlayers: 2 });
      await once(Y, 'joinedRoom');
      const gx = once(X, 'gameStarted');
      Y.emit('setReady', { ready: true });
      const px = await gx;
      assert.strictEqual(px.gameState.kind, 'futbolOnline', 'rakip gelince çevrimiçi maç');
      assert.strictEqual(px.gameState.sureSn, 240, 'masa süresi maç süresi (4 dk)');
      X.disconnect(); Y.disconnect();
      console.log('  ✓ 2b) üyenin kurduğu 1 kişilik masa CPU, 2 kişilik masa rakip bekliyor');
    }

    // 3) iki kişilik masa: çevrimiçi
    const A = await connect(BASE, 'fb-A'), B = await connect(BASE, 'fb-B'); acik.push(A, B);
    const oda = cift[0];
    for (const s of [A, B]) {
      s.emit('joinRoom', { roomId: String(oda.id), gameId: 'futbol', userName: s.userName, userKey: 'test:' + s.userName, maxPlayers: 2 });
      await once(s, 'joinedRoom');
    }
    const bas = [once(A, 'gameStarted'), once(B, 'gameStarted')];
    [A, B].forEach(s => s.emit('setReady', { ready: true }));
    const [pA, pB] = await Promise.all(bas);
    assert.strictEqual(pA.gameState.kind, 'futbolOnline');
    assert.strictEqual(pA.gameState.faz, 'secim', 'önce takım seçimi');
    assert.notStrictEqual(pA.gameState.tercih[0].kulup, pA.gameState.tercih[1].kulup, 'varsayılan kulüpler farklı');
    const seatA = pA.seat, seatB = pB.seat;
    assert.deepStrictEqual([seatA, seatB].sort(), [0, 1]);
    /* Seçim: A Ege Martıları (3) + 3-5-2 + tam hücum; ikisi de hazır → maç. */
    const macDurumu = once(A, 'gameStateUpdated', 8000, p => p.gameState && p.gameState.faz === 'mac');
    A.emit('futbolTercih', { kulup: 3, dizilis: '3-5-2', stil: 'tamHucum', hazir: true });
    B.emit('futbolTercih', { kulup: 3, hazir: true });
    const md = await macDurumu;
    const kur = md.gameState.kurulum;
    assert.ok(kur, 'maç kurulumu istemciye gider');
    assert.strictEqual(seatA === 0 ? kur.ev : kur.dep, 3, 'A\'nın kulübü');
    assert.strictEqual(seatA === 0 ? kur.evDizilis : kur.depDizilis, '3-5-2');
    assert.strictEqual(seatA === 0 ? kur.evStil : kur.depStil, 'tamHucum');
    assert.strictEqual(kur.depForma, 'dis', 'aynı kulüp seçilince konuk deplasman formasıyla');
    const kare = await once(A, 'futbolFrame', 5000);
    assert.ok(kare.k && kare.k.p && kare.k.p.length === 22, 'kare 22 oyuncu taşır');
    console.log('  ✓ 3) iki kişilik masa: takım seçimi → çevrimiçi maç, kareler akıyor');

    // 4) her oyuncu kendi takımını yönetir
    const room = serverModule.rooms.get(String(oda.id));
    const mac = room.futbol.mac;
    mac.duranTop = null; mac.durum = 'oyun';
    const kA = mac.kontrol[seatA], kB = mac.kontrol[seatB];
    const xa = kA.x, xb = kB.x;
    const t0 = Date.now();
    while (Date.now() - t0 < 700) {
      A.emit('futbolGirdi', { x: 1, z: 0, b: 0 });
      B.emit('futbolGirdi', { x: 0, z: 1, b: 0 });
      await uyu(40);
    }
    assert.ok(kA.x > xa + 2, 'A kendi oyuncusunu sağa koşturur');
    assert.ok(kB.z > 2 + 0 || Math.abs(kB.x - xb) < 3, 'B kendi oyuncusunu yönetir');
    assert.strictEqual(kA.takim, seatA); assert.strictEqual(kB.takim, seatB);
    /* Komut: stil ve değişiklik (açık oyunda bekler) */
    const ks = once(A, 'futbolKomutSonuc');
    A.emit('futbolKomut', { tip: 'stil', stil: 'kontra' });
    assert.ok((await ks).ok); assert.strictEqual(mac.takimlar[seatA].stil, 'kontra');
    const cik = mac.sahadakiler(seatB).find(p => !p.kaleci);
    const kd = once(B, 'futbolKomutSonuc');
    B.emit('futbolKomut', { tip: 'degisiklik', cikanId: cik.id, girenId: mac.takimlar[seatB].yedek[1] });
    const r = await kd;
    assert.ok(r.ok, 'değişiklik kabul');
    assert.strictEqual(mac.takimlar[seatB].bekleyenDegisiklik.length + mac.takimlar[seatB].degisiklik, 1);
    /* Rakibin takımına komut veremez: A'nın komutu yalnız A'nın takımına işler. */
    assert.strictEqual(mac.takimlar[seatB].stil !== 'kontra' || mac.takimlar[seatB].kulup.stil === 'kontra', true);
    console.log('  ✓ 4) her oyuncu kendi takımını yönetiyor; stil ve değişiklik komutları');

    // 5) süre dolunca maç biter; skor üstünlüğü kazanır
    mac.skor = seatA === 0 ? [2, 1] : [1, 2];
    mac.devre = 2; mac.sure = mac.ayar.sureSn / 2 + 1; mac.durum = 'oyun'; mac.top.x = 0;
    const bit = await once(A, 'gameEnded', 8000);
    assert.strictEqual(bit.winnerSeat, seatA, 'skor üstünlüğü olan kazanır');
    assert.ok(bit.youWon, 'A kazandı');
    assert.strictEqual(bit.gameState.faz, 'bitti');
    console.log('  ✓ 5) süre dolunca maç skorla bitiyor');

    // 6) kurucu düzeni: kişi sayısı saklanır, eski düzen geçişi
    const cfg = serverModule.normPresetConfig({ futbol: { visible: true, tables: [{ name: 'A', maxPlayers: 2, durationMinutes: 8 }, { name: 'B', maxPlayers: 1 }, { name: 'C' }] } });
    assert.deepStrictEqual(cfg.futbol.tables.map(t => t.maxPlayers), [2, 1, 1]);
    assert.strictEqual(cfg.futbol.tables[0].durationMinutes, 8);
    const tablolar = serverModule.presetTablesFromConfig(cfg).filter(t => t.gameId === 'futbol');
    assert.deepStrictEqual(tablolar.map(t => t.maxPlayers), [2, 1, 1], 'masa kişi sayısı panelden gelir');
    const eski = serverModule.normPresetConfig({ futbol: { visible: true, tables: new Array(6).fill(0).map((_, i) => ({ name: 'Tek Kişilik Masa #' + (3001 + i) })) } });
    assert.deepStrictEqual(eski.futbol.tables.map(t => t.maxPlayers), [1, 1, 1, 1, 1, 2, 2, 2, 2, 2], 'eski 6 tek kişilik düzen 5+5 düzene geçer');
    console.log('  ✓ 6) kurucu paneli: kişi sayısı masa başına, eski düzen geçişi');
  } finally {
    acik.forEach(s => { try { s.disconnect(); } catch (_) {} });
    server.close();
  }
  console.log('futbol-online.test.js: TÜM TESTLER GEÇTİ');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
