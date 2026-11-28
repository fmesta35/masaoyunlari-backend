#!/usr/bin/env node
'use strict';
/* ============================================================================
 * FUTBOL 3D KAPAĞI — oyunun kendi sahnesinden üretilir
 * ============================================================================
 * Kapak oyunun gerçek çiziminden alınır: yayın kamerası, dolu tribün, reklam
 * panoları ve iki takım. HUD ve isimler gizlenir; 1000×558 JPEG.
 * Oyun ES modülü (three.js) kullandığı için file:// yerine küçük bir yerel
 * HTTP sunucusu açılır.
 *
 * Gerekli: playwright + Chrome.   Kullanım: node tools/kapak-futbol.js
 * ========================================================================= */
const path = require('path');
const http = require('http');
const fs = require('fs');
let pw;
try { pw = require('playwright'); } catch (_) { pw = require('/opt/npm-tools/node_modules/playwright'); }

const KOK = path.join(__dirname, '..');
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json' };

(async () => {
  const sunucu = http.createServer((q, r) => {
    const yol = path.join(KOK, decodeURIComponent(q.url.split('?')[0]));
    if (!yol.startsWith(KOK) || !fs.existsSync(yol) || fs.statSync(yol).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('Content-Type', TUR[path.extname(yol)] || 'application/octet-stream');
    fs.createReadStream(yol).pipe(r);
  }).listen(0, '127.0.0.1');
  await new Promise(ok => sunucu.once('listening', ok));
  const b = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1000, height: 558 }, deviceScaleFactor: 1 })).newPage();
  await p.goto('http://127.0.0.1:' + sunucu.address().port + '/assets/oyunlar/tek-futbol.html');
  await p.waitForFunction(() => window.__fb && window.__fb.sahne, null, { timeout: 90000 });
  await p.evaluate(() => {
    Math.random = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    __fb.ayar.saat = 'aksam'; __fb.ayar.isimler = 'kapali'; __fb.ayar.radar = false; __fb.ayar.kamera = 'yayin';
    __fb.ayar.takim = 0; __fb.ayar.rakip = 1;
    __fb.EYLEM.hizli();
    __fb.mac.kullanici = null;
    __fb.sahne.kamera.zoom = 0.92;
  });
  await p.waitForTimeout(5000);
  await p.evaluate(() => {
    document.getElementById('hud').classList.add('gizli');
    document.getElementById('fb-ust').style.display = 'none';
  });
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(KOK, 'assets', 'covers', 'futbol.jpg'), type: 'jpeg', quality: 74 });
  await b.close();
  sunucu.close();
  console.log('yazıldı: assets/covers/futbol.jpg');
})();
