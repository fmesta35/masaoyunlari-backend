'use strict';
/* FUTBOL 3D — site dosyası (assets/oyunlar/tek-futbol.html) ve gerçek tarayıcı.
   1) Derleme güncel, köprü/modeller/vendor dosyaları yerinde.
   2) Playwright + Chrome varsa (yoksa atlanır): masaüstü, telefon yatay ve
      dikey ekranda maç açılır; HUD öğeleri üst üste binmez, sayfa kaymaz
      (eski oyunda "sahanın aşağısında kayma ve kapanma"), kontroller paneli
      ekrana sığar, olay şeridi sahanın üstünde kalır, şut basılan yöne gider,
      değişiklik arayüzden yapılır, top yan çizgideyken de görünür. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');

const KOK = path.join(__dirname, '..');
const DOSYA = path.join(KOK, 'assets', 'oyunlar', 'tek-futbol.html');
const HTML = fs.readFileSync(DOSYA, 'utf8');

// ---------- 1) statik denetimler ----------
{
  const { uret } = require('../tools/futbol-derle.js');
  assert.ok(uret() === HTML, 'site dosyası kaynakla güncel (node tools/futbol-derle.js)');
  assert.ok(/TEK-KOPRU-SON/.test(HTML) && /var OYUN = 'futbol'/.test(HTML), 'site köprüsü');
  assert.ok(/"three": "\.\/vendor\/three\.module\.min\.js"/.test(HTML), 'three sitenin vendor kopyasından yüklenir (CDN yok)');
  assert.ok(!/cdn\.tailwindcss|cdnjs\.cloudflare|fonts\.googleapis/.test(HTML), 'dış CDN bağımlılığı yok');
  for (const f of ['futbol/oyuncu.glb', 'futbol/agac.glb']) {
    const b = fs.readFileSync(path.join(KOK, 'assets', 'oyunlar', f));
    assert.strictEqual(b.slice(0, 4).toString(), 'glTF', f + ' geçerli GLB');
  }
  for (const f of ['loaders/GLTFLoader.js', 'utils/SkeletonUtils.js', 'utils/BufferGeometryUtils.js']) {
    assert.ok(fs.existsSync(path.join(KOK, 'assets', 'oyunlar', 'vendor', 'three-addons', f)), f);
  }
  /* Kullanıcı isteklerinin arayüzde karşılığı */
  for (const [desen, ad] of [[/data-is="degisiklik"/, 'değişiklik düğmesi'], [/data-is="taktik"/, 'taktik düğmesi'], [/id="tahta"/, 'taktik tahtası'],
    [/data-a="dil"/, 'spiker dili seçimi'], [/🇬🇧 English/, 'İngilizce spiker'], [/id="joyAlan"/, 'dokunmatik joystick'], [/id="olay"/, 'olay şeridi']]) {
    assert.ok(desen.test(HTML), ad);
  }
  console.log('  ✓ 1) derleme, köprü, modeller ve vendor dosyaları');
}

// ---------- 2) gerçek tarayıcı ----------
let pw = null;
try { pw = require('playwright'); } catch (_) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (__) { pw = null; } }
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

function ortusur(a, b) { return a && b && a.width > 0 && b.width > 0 && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; }

async function senaryo(b, base, W, H, ad) {
  const mobil = W < 1000;
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: mobil, hasTouch: mobil, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const hatalar = [];
  p.on('pageerror', e => hatalar.push(e.message));
  await p.goto(base + '/assets/oyunlar/tek-futbol.html');
  await p.waitForFunction(() => window.__fb && window.__fb.sahne, null, { timeout: 90000 });
  assert.ok(await p.isVisible('#ekMenu'), ad + ': ana menü görünür');
  await p.evaluate(() => { __fb.ayar.dil = 'kapali'; __fb.EYLEM.hizli(); const d = document.getElementById('dondur'); if (d) d.style.display = 'none'; });
  await p.waitForTimeout(1500);
  assert.ok(await p.isVisible('#hud'), ad + ': HUD açık');

  /* HUD öğeleri birbirine binmez. */
  const kutular = await p.evaluate(() => {
    const r = s => { const e = document.querySelector(s); if (!e) return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; };
    document.getElementById('yorum').classList.remove('bos'); document.getElementById('yorum').textContent = 'Deneme yorumu: oyuncu topu aldı ve ilerliyor.';
    return { sol: r('#aracSol'), skor: r('#skor'), sag: r('.arac.sag'), yorum: r('#yorum'), kart: r('#kart'), radar: r('#radar'), joy: r('#joy'), tuslar: r('#tuslar'), sut: r('#tSut') };
  });
  const ciftler = [['sol', 'skor'], ['skor', 'sag'], ['sol', 'sag'], ['yorum', 'kart'], ['yorum', 'radar'], ['yorum', 'joy'], ['yorum', 'tuslar'], ['yorum', 'skor'], ['kart', 'radar'], ['joy', 'tuslar'], ['skor', 'tuslar']];
  for (const [a, c] of ciftler) assert.ok(!ortusur(kutular[a], kutular[c]), ad + ': ' + a + ' ile ' + c + ' üst üste binmemeli ' + JSON.stringify([kutular[a], kutular[c]]));
  for (const k of Object.keys(kutular)) {
    const x = kutular[k]; if (!x) continue;
    assert.ok(x.left >= -1 && x.top >= -1 && x.right <= W + 1 && x.bottom <= H + 1, ad + ': ' + k + ' ekran içinde');
  }
  if (mobil) assert.ok(kutular.joy && kutular.sut, ad + ': dokunmatik kontroller görünür');

  /* Sayfa kaymaz: ok/space/aşağı tuşları ve dokunuş sayfayı oynatmaz. */
  for (const t of ['ArrowDown', 'ArrowDown', 'Space', 'PageDown', 'End']) await p.keyboard.press(t);
  await p.mouse.wheel(0, 900);
  const kayma = await p.evaluate(() => [scrollY, document.documentElement.scrollTop, document.body.scrollTop, document.getElementById('kap').getBoundingClientRect().top]);
  assert.deepStrictEqual(kayma, [0, 0, 0, 0], ad + ': sayfa kaymamalı');

  /* Top alt yan çizgideyken bile görünür (kamera tribüne girmez). */
  const gorus = await p.evaluate(async () => {
    const m = __fb.mac; m.durum = 'oyun'; m.duranTop = null;
    m.top.x = 20; m.top.z = 33.5; m.top.vx = m.top.vz = 0; m.top.sahip = null;
    await new Promise(r => setTimeout(r, 1800));
    const s = __fb.sahne; const e = s.ekranKonumu(m.top.x, 0.2, m.top.z);
    return { e, kamY: s.camera.position.y, W: innerWidth, H: innerHeight };
  });
  assert.ok(gorus.e.gorunur && gorus.e.y < gorus.H * 0.97 && gorus.e.y > 0, ad + ': yan çizgideki top ekranda ' + JSON.stringify(gorus));
  assert.ok(gorus.kamY > 15, ad + ': kamera tribünün üstünde');

  /* KAMERA AÇILARI (kullanıcı raporu 29.11: "mobil uygulamada kamera açısı
     değişmiyor — yayın, uzak bakış, yakın…"). Dikey telefonda Yayın ile
     Yakın aynı konumdan çekiyordu. 🎥 düğmesine DOKUNARAK beş açı dolaşılır;
     her biri ayrı konumdan çekmeli, adı ekranda görünmeli, "Oyuncu"
     açısında kontrol edilen futbolcu ekranın orta bölümünde olmalı. */
  const kameralar = [];
  await p.evaluate(() => { window.__toast = []; new MutationObserver(() => { for (const e of document.querySelectorAll('#olay .olay')) if (!window.__toast.includes(e)) window.__toast.push(e); }).observe(document.getElementById('olay'), { childList: true }); });
  for (let i = 0; i < 5; i++) {
    const tus = await p.$('[data-is="kamera"]');
    if (mobil) { const bb = await tus.boundingBox(); await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); } else await tus.click();
    const k = await p.evaluate(async () => {
      const toast = window.__toast.map(e => e.textContent).filter(t => /Kamera:/.test(t)).pop() || '';
      const s = __fb.sahne, m = __fb.mac, c = s.camera.position;
      m.durum = 'oyun'; m.duranTop = null; m.top.x = 5; m.top.z = 4; m.top.vx = m.top.vz = 0;
      let once = null;
      for (let j = 0; j < 60; j++) { await new Promise(r => setTimeout(r, 120)); const n = [c.x, c.y, c.z]; if (once && Math.hypot(n[0] - once[0], n[1] - once[1], n[2] - once[2]) < 0.04) break; once = n; }
      const kp = m.kontrol[0];
      return { mod: s.kamera.mod, poz: [c.x, c.y, c.z], toast, oyuncu: s.ekranKonumu(kp.x, 1, kp.z), H: innerHeight };
    });
    kameralar.push(k);
  }
  assert.deepStrictEqual(kameralar.map(k => k.mod), ['uzak', 'yakin', 'oyuncu', 'taktik', 'yayin'], ad + ': 🎥 dokunuşu açıları sırayla değiştirir');
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
    const a = kameralar[i].poz, c = kameralar[j].poz;
    assert.ok(Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) > 4, ad + ': ' + kameralar[i].mod + ' ile ' + kameralar[j].mod + ' farklı konumdan çekmeli ' + JSON.stringify([a, c]));
  }
  assert.ok(kameralar.every(k => /Kamera:/.test(k.toast)), ad + ': açı değişince adı ekranda görünür');
  assert.deepStrictEqual(kameralar.map(k => k.toast.replace(/^.*Kamera:\s*/, '')), ['Uzak', 'Yakın', 'Oyuncu', 'Taktik', 'Yayın'], ad + ': ekranda doğru açı adı');
  const oy = kameralar[2].oyuncu;
  assert.ok(oy.gorunur && oy.y > kameralar[2].H * 0.3 && oy.y < kameralar[2].H * 0.8, ad + ': "Oyuncu" açısında futbolcu ekranın orta bölümünde ' + JSON.stringify(oy));

  /* Olay şeridi sahanın üstünde (ekranın üst bölümünde). */
  await p.evaluate(() => { __fb.mac.olay('kurtaris', { oyuncu: 'Deneme Kaleci', takim: 1, tutti: false }); });
  await p.waitForTimeout(400);
  const olay = await p.evaluate(() => { const e = document.querySelector('#olay .olay'); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
  assert.ok(olay && olay.bottom < H * 0.32, ad + ': "kurtarış" uyarısı ekranın üst bölümünde ' + JSON.stringify(olay));

  /* Şut basılan yöne: oyuncu +x'e hücum ederken sola basılı şut → top −x. */
  const sut = await p.evaluate(async () => {
    const m = __fb.mac, G = __fb.Girdi;
    const k = m.oyuncular.find(o => o.takim === 0 && !o.kaleci && o.sahada);
    m.durum = 'oyun'; m.duranTop = null;
    k.x = 10; k.z = 0; k.yon = 0; k.vx = k.vz = 0;
    m.top.x = 10.7; m.top.z = 0; m.top.y = 0.28; m.top.vx = m.top.vz = 0; m.top.sahip = k; m.top.bekleme = 0; m.kontrol[0] = k;
    for (const o of m.oyuncular) if (o.takim === 1) { o.x = 45; o.z = (o.slot - 5) * 5; }
    /* Ekran yönü "sol": kamera nereden bakarsa baksın dünyada ekranın solu. */
    const y = __fb.sahne.kameraYonleri();
    G.tus.add('sol'); G.tus.add('sut');
    await new Promise(r => setTimeout(r, 450));
    G.tus.delete('sut');
    await new Promise(r => setTimeout(r, 120));
    G.tus.delete('sol');
    const v = { x: m.top.vx, z: m.top.vz };
    const ekranSol = { x: -y.sag.x, z: -y.sag.z };
    return { v, ekranSol, dot: (v.x * ekranSol.x + v.z * ekranSol.z) / (Math.hypot(v.x, v.z) || 1), sut: m.istat.sut[0] };
  });
  assert.ok(sut.sut >= 1 && sut.dot > 0.85, ad + ': şut basılan yöne gitmeli ' + JSON.stringify(sut));

  /* Kontroller paneli ekrana sığar, kendi içinde kayar. */
  await p.evaluate(() => __fb.EYLEM.kontroller());
  await p.waitForTimeout(300);
  const panel = await p.evaluate(() => { const k = document.querySelector('.pkutu').getBoundingClientRect(); const g = document.getElementById('pgovde'); return { top: k.top, bottom: k.bottom, left: k.left, right: k.right, kayar: getComputedStyle(g).overflowY }; });
  assert.ok(panel.top >= 0 && panel.bottom <= H + 0.5 && panel.left >= 0 && panel.right <= W + 0.5, ad + ': kontroller paneli ekrana sığmalı ' + JSON.stringify(panel));
  assert.strictEqual(panel.kayar, 'auto', ad + ': panel kendi içinde kayar');

  /* Oyuncu değişikliği arayüzden. */
  await p.evaluate(() => __fb.EYLEM.degisiklik());
  await p.waitForTimeout(200);
  await p.click('#pgovde [data-cikan]');
  await p.click('#pgovde [data-giren]');
  await p.click('#pgovde [data-is="degistir"]');
  await p.waitForTimeout(200);
  const dg = await p.evaluate(() => { const T = __fb.mac.takimlar[0]; return T.degisiklik + T.bekleyenDegisiklik.length; });
  assert.strictEqual(dg, 1, ad + ': değişiklik yapıldı/bekliyor');
  await p.evaluate(() => __fb.EYLEM.panelKapat());

  const ozet = await p.evaluate(() => window.__fbOzet());
  assert.ok(ozet.durum === 'oynuyor' && /HAL|KDR|[A-Z]{3}/.test(ozet.seviye), ad + ': köprü özeti ' + JSON.stringify(ozet));
  assert.deepStrictEqual(hatalar, [], ad + ': sayfa hatası olmamalı');
  await ctx.close();
  console.log('  ✓ 2) ' + ad + ' (' + W + '×' + H + ')');
}

(async () => {
  if (!pw || !fs.existsSync(CHROME)) { console.log('  · 2) tarayıcı testi atlandı (playwright/Chrome yok)'); console.log('futbol.test.js: TÜM TESTLER GEÇTİ'); return; }
  const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg' };
  const sunucu = http.createServer((q, r) => {
    const yol = path.join(KOK, decodeURIComponent(q.url.split('?')[0]));
    if (!yol.startsWith(KOK) || !fs.existsSync(yol) || fs.statSync(yol).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('Content-Type', TUR[path.extname(yol)] || 'application/octet-stream');
    fs.createReadStream(yol).pipe(r);
  }).listen(0, '127.0.0.1');
  await new Promise(ok => sunucu.once('listening', ok));
  const base = 'http://127.0.0.1:' + sunucu.address().port;
  const b = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    await senaryo(b, base, 1280, 720, 'masaüstü');
    await senaryo(b, base, 844, 390, 'telefon yatay');
    await senaryo(b, base, 776, 862, 'dar pencere');
    await senaryo(b, base, 390, 844, 'telefon dikey');
  } finally { await b.close(); sunucu.close(); }
  console.log('futbol.test.js: TÜM TESTLER GEÇTİ');
})().catch(e => { console.error(e); process.exit(1); });
