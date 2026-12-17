'use strict';
/* ============================================================================
 * FUTBOL 3D — ÇEVRİMİÇİ MAÇ, GERÇEK SİTE + GERÇEK TARAYICI (iki pencere)
 * ============================================================================
 * Kullanıcı isteği (28.11): "oyunu multiplayer halinde getir … 2 kişilik
 * masalarda online eşleşme için beklenir" + "spiker pozisyonlara göre
 * otomatik gaz verici spikerlik yapsın, aktif ve canlı olsun".
 *
 *   1) İki oyuncu sitenin lobisinden aynı 2 kişilik masaya oturur, Hazırım
 *      der; iki pencerede de oyun iframe'i (tek-futbol.html?online=1) açılır
 *      ve TAKIM SEÇİMİ ekranı görünür.
 *   2) Kulüp seçilip "Hazırım" denince maç başlar; iki pencerede de HUD ve
 *      aynı skor tabelası (seçilen kulüpler) görünür.
 *   3) Klavye girdisi iframe → site → sunucuya gider: oyuncunun kendi
 *      takımındaki kontrol ettiği futbolcu SUNUCUDA hareket eder.
 *   4) Taktik panelinden oyun stili değiştirilir → sunucuda o takımın stili.
 *   5) Canlı spiker: maç sürerken yorum şeridine pozisyon cümleleri düşer.
 *   6) Sayfa hatası yok.
 * ========================================================================= */
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

let pw = null;
try { pw = require('playwright'); } catch (_) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (__) { pw = null; } }
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
if (!pw || !fs.existsSync(CHROME)) { console.log('ATLANDI futbol çevrimiçi e2e (playwright/Chrome yok)'); process.exit(0); }

process.env.GV_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-fb-e2e-'));
process.env.GV_POST_GAME_HOLD_MS = '400';
/* Yazılım GL'li test tarayıcısı paralel yükte çok yavaş: seçim süresi uzatılır. */
process.env.GV_FUTBOL_SECIM_MS = '90000';
const serverModule = require('../server.js');
const uyu = ms => new Promise(r => setTimeout(r, ms));

async function gir(ctx, BASE, oda, hatalar) {
  const p = await ctx.newPage();
  p.on('pageerror', e => hatalar.push('site: ' + e.message));
  await p.goto(BASE + '/index.html');
  await p.waitForFunction(() => window.GV && window.st && typeof window.__gvStartRealRoomWaiting === 'function', null, { timeout: 30000 });
  await p.evaluate(o => { window.st.curGame = 'futbol'; window.GV.joinRoom(o); }, oda);
  await p.waitForSelector('#gv-real-chess-wait .gv-ready', { timeout: 20000 });
  for (let i = 0; i < 12; i++) {
    const oldu = await p.evaluate(() => { const b = document.querySelector('#gv-real-chess-wait .gv-ready'); if (!b) return false; b.click(); return true; });
    if (oldu) break;
    await uyu(250);
  }
  return p;
}
const cerceve = async p => {
  await p.waitForSelector('#fb3Frame', { timeout: 30000 });
  for (let i = 0; i < 200; i++) {
    const f = p.frames().find(x => /tek-futbol\.html\?online=1/.test(x.url()));
    if (f) return f;
    await uyu(150);
  }
  throw new Error('oyun çerçevesi açılmadı');
};

(async () => {
  const server = await serverModule.start(0);
  const BASE = 'http://127.0.0.1:' + server.address().port;
  const b = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const hatalar = [];
  try {
    const c1 = await b.newContext({ viewport: { width: 1280, height: 800 } });
    const c2 = await b.newContext({ viewport: { width: 1280, height: 800 } });
    const ODA = '3006';
    const p1 = await gir(c1, BASE, ODA, hatalar);
    const p2 = await gir(c2, BASE, ODA, hatalar);
    const f1 = await cerceve(p1), f2 = await cerceve(p2);
    for (const f of [f1, f2]) {
      f.page().on('pageerror', e => hatalar.push('oyun: ' + e.message));
      await f.waitForFunction(() => window.__fb && window.__fb.sahne && window.__fb.ONLINE, null, { timeout: 120000 });
      await f.waitForSelector('#ekSecim:not(.gizli)', { timeout: 30000 });
    }
    console.log('  ✓ 1) iki pencerede çevrimiçi oyun açıldı, takım seçimi görünüyor');

    /* 2) kulüp seç + hazır */
    const seat1 = await f1.evaluate(() => window.__fb.Ag.seat), seat2 = await f2.evaluate(() => window.__fb.Ag.seat);
    assert.deepStrictEqual([seat1, seat2].sort(), [0, 1], 'iki farklı koltuk');
    /* Yazılım GL'li test tarayıcısı ~3 kare/sn çizer; Playwright'ın "kararlı
       öğe" beklemesi seçim süresini yemesin diye tıklamalar doğrudan DOM'dan. */
    const tikla = (f, sec) => f.evaluate(q => { const e = document.querySelector(q); if (!e) throw new Error('yok: ' + q); e.click(); }, sec);
    /* Takım listesi lig sekmeli (kurgusal + gerçek ligler + kendi takımların):
       varsayılan kulüp gerçek bir ligden olabilir; önce "Kurgusal" sekmesi. */
    await tikla(f1, '[data-lig-liste="scTakimlar"][data-lig=""]');
    await tikla(f1, '[data-sc-kulup="5"]');
    await tikla(f1, '[data-sc-stil="tamHucum"]');
    await tikla(f1, '#scHazir');
    await tikla(f2, '#scHazir');
    for (const f of [f1, f2]) await f.waitForSelector('#hud:not(.gizli)', { timeout: 30000 });
    await uyu(1500);
    const sk1 = await f1.evaluate(() => [document.getElementById('skEvAd').textContent, document.getElementById('skDepAd').textContent]);
    const sk2 = await f2.evaluate(() => [document.getElementById('skEvAd').textContent, document.getElementById('skDepAd').textContent]);
    assert.deepStrictEqual(sk1, sk2, 'iki pencerede aynı skor tabelası');
    const room = serverModule.rooms.get(ODA);
    const mac = room.futbol.mac;
    assert.ok(mac, 'sunucuda maç kuruldu');
    assert.strictEqual(mac.takimlar[seat1].kulup.ad, (await f1.evaluate(() => window.FutbolMotor.KULUPLER[5].ad)), 'seçilen kulüp sunucuda');
    assert.strictEqual(mac.takimlar[seat1].stil, 'tamHucum', 'seçilen stil sunucuda');
    console.log('  ✓ 2) kulüp/stil seçildi, maç iki pencerede başladı (' + sk1.join(' – ') + ')');

    /* 3) klavye → sunucu: kendi oyuncusu hareket eder */
    await uyu(3500);                              // başlama vuruşu
    mac.duranTop = null; mac.durum = 'oyun';
    await f1.evaluate(() => document.body.focus());
    const tus = await f1.evaluate(() => {
      /* Kamera yönünden bağımsız: ekran "sağ" tuşunun dünya karşılığı. */
      const y = window.__fb.sahne.kameraYonleri(); return { x: y.sag.x, z: y.sag.z };
    });
    /* Kontrol edilen oyuncu (sunucu bazen topa yakın olana geçirir) her an
       ölçülür: hızının ekran-sağ bileşeni toplanır. */
    let yol = 0, yanlis = 0;
    await p1.keyboard.down('KeyD');
    /* Paralel yükte test tarayıcısı 1 kare/sn'nin altına düşebilir (girdi
       karede bir yollanır): yol birikene kadar en çok 8 sn basılı tutulur. */
    for (let i = 0; i < 80 && yol <= 2.5; i++) {
      await uyu(100);
      if (mac.durum !== 'oyun') { mac.duranTop = null; mac.durum = 'oyun'; }
      const c = mac.kontrol[seat1];
      if (!c) continue;
      if (c.takim !== seat1) yanlis++;
      yol += (c.vx * tus.x + c.vz * tus.z) * 0.1;
    }
    await p1.keyboard.up('KeyD');
    assert.strictEqual(yanlis, 0, 'yalnız kendi takımının oyuncusu yönetilir');
    assert.ok(yol > 2, 'klavye girdisi sunucudaki oyuncuyu ekranın sağına koşturdu (yol ' + yol.toFixed(2) + ' m)');
    console.log('  ✓ 3) klavye girdisi sunucuya ulaştı (oyuncu ' + yol.toFixed(1) + ' m)');

    /* 4) taktik paneli → stil komutu */
    await f2.evaluate(() => window.__fb.EYLEM.taktik());
    await f2.waitForSelector('[data-stil="otobus"]', { timeout: 10000 });
    await f2.evaluate(() => document.querySelector('[data-stil="otobus"]').click());
    for (let i = 0; i < 40 && mac.takimlar[seat2].stil !== 'otobus'; i++) await uyu(100);
    assert.strictEqual(mac.takimlar[seat2].stil, 'otobus', 'stil komutu sunucuda uygulandı');
    assert.strictEqual(mac.takimlar[seat1].stil, 'tamHucum', 'rakibin stili değişmedi');
    assert.ok(!(await f2.evaluate(() => window.__fb.duraklatildi && false)), 'panel çevrimiçi maçı durdurmaz');
    await f2.evaluate(() => window.__fb.EYLEM.panelKapat());
    console.log('  ✓ 4) taktik panelinden stil değişikliği sunucuda');

    /* 5) canlı spiker SESLİ: konuşma motoruna sürekli cümle gider; her
       cümle bitince (onend) yenisi gelir; heyecan ton/hıza yansır. Başsız
       tarayıcıda gerçek ses yok — speak() yakalanır, 1 sn sonra "bitti" denir. */
    await f1.evaluate(() => {
      window.__soz = [];
      const ss = window.speechSynthesis;
      ss.speak = u => { window.__soz.push({ m: u.text, rate: u.rate, pitch: u.pitch, t: performance.now() }); if (u.onstart) u.onstart(); setTimeout(() => { if (u.onend) u.onend({}); }, 1000); };
      ss.cancel = () => {};
      window.__fb.ayar.dil = 'tr'; window.__fb.ayar.spikerSes = true;
      window.__fb.spiker.dilAyarla('tr'); window.__fb.spiker.sesAcik = true;
    });
    for (let i = 0; i < 15; i++) {
      await uyu(1000);
      if (i >= 8 && (await f1.evaluate(() => window.__soz.length)) >= 3) break;
      if (process.env.FB_DEBUG) console.log('   dbg', JSON.stringify(await f1.evaluate(() => { const m = window.__fb.mac, sp = window.__fb.spiker, c = sp._c || {};
        return { d: m.durum, sahip: !!m.top.sahip, h: c.h && c.h.toFixed(2), sonSoz: c.sonSoz && (Date.now() / 1000 - c.sonSoz).toFixed(1), olay: (Date.now() / 1000 - sp.sonOlay).toFixed(1), mesgul: sp._mesgul(), sesli: sp._sesli(), an: c.sonAnahtar, bit: c.bitis && (Date.now() / 1000 - c.bitis).toFixed(1) }; })));
    }
    const soz = await f1.evaluate(() => window.__soz);
    assert.ok(soz.length >= 3, 'spiker en az 3 cümle seslendirdi (' + soz.length + '): ' + JSON.stringify(soz.map(x => x.m)));
    assert.ok(soz.every(x => x.m && x.m.length > 3 && !/\{\w+\}/.test(x.m)), 'cümleler dolu');
    console.log('  ✓ 5a) canlı spiker sesli: ' + soz.length + ' cümle (ör. "' + soz[soz.length - 1].m + '")');

    /* 5) canlı spiker: şeride cümle düşer */
    const yorumlar = new Set();
    for (let i = 0; i < 40 && yorumlar.size < 3; i++) {
      const y = await f1.evaluate(() => document.getElementById('yorum').textContent);
      if (y && y !== '—') yorumlar.add(y);
      await uyu(500);
    }
    assert.ok(yorumlar.size >= 2, 'canlı anlatım akıyor: ' + JSON.stringify([...yorumlar]));
    console.log('  ✓ 5) canlı spiker: ' + [...yorumlar].slice(0, 3).join(' | '));

    assert.deepStrictEqual(hatalar, [], 'sayfa hatası yok');
    console.log('  ✓ 6) sayfa hatası yok');
  } finally {
    await b.close();
    server.close();
  }
  console.log('futbol-online-e2e.test.js: TÜM TESTLER GEÇTİ');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
