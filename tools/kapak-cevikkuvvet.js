#!/usr/bin/env node
'use strict';
/* ============================================================================
 * ÇEVİK KUVVET KAPAĞI — oyunun kendi sahnesinden üretilir
 * ============================================================================
 * Kapak, oyunun gerçek çiziminden alınır (Derbi Gecesi: kalkan hattı, TOMA su
 * topu, barikatlar ve kalabalık). HUD gizlenir; 1000×558 JPEG, ≤120 KB.
 * Güvenli alan (tools/kapak-ortak.py): kartta yalnız ortadaki %68 görünür; birlik
 * ve kalabalık o banda düşecek biçimde kamera ortalanır.
 *
 * Gerekli: playwright + Chrome.   Kullanım: node tools/kapak-cevikkuvvet.js
 * ========================================================================= */
const path = require('path');
let pw;
try { pw = require('playwright'); } catch (_) { pw = require('/opt/npm-tools/node_modules/playwright'); }

(async () => {
  const KOK = path.join(__dirname, '..');
  const b = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await (await b.newContext({ viewport: { width: 1000, height: 558 }, deviceScaleFactor: 1 })).newPage();
  await p.goto('file://' + path.join(KOK, 'assets', 'oyunlar', 'tek-cevikkuvvet.html'));
  await p.waitForTimeout(500);
  await p.evaluate(() => {
    Math.random = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const ck = __ck, G = ck.G;
    ck.start('zor', 12);
    G.cmd.x = 1000; G.cmd.y = 1010; G.cmd.face.x = 0; G.cmd.face.y = -1; G.heading.x = 0; G.heading.y = -1;
    ck.applyOrder('line');
    ck.step(7);
    G.cmd.x = 1000; G.cmd.y = 990; G.cmd.face.x = 0; G.cmd.face.y = -1;
    ck.extFire('toma', 1000, 700);
    ck.step(0.8);
    G.tension = 70;
    document.getElementById('hud').hidden = true;
    document.querySelectorAll('.toast').forEach(t => t.remove());
  });
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(KOK, 'assets', 'covers', 'cevikkuvvet.jpg'), type: 'jpeg', quality: 72 });
  await b.close();
  console.log('yazıldı: assets/covers/cevikkuvvet.jpg');
})();
