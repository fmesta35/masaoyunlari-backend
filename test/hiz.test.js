'use strict';
/* ============================================================================
 * SAYFA HIZI — 18.12.2026 iyileştirmelerinin korunması
 * ============================================================================
 * Mobil Lighthouse puanı 40'tan ~73'e bu adımlarla çıktı. Biri geri alınırsa
 * puan sessizce düşer; bu test onu yakalar.
 *   1) Kök .htaccess metinleri gzip'le sıkıştırıyor (index.html 521 KB → ~150 KB).
 *   2) Üst bar ve alt bilgi küçük logoyu kullanıyor (logo.png 512px / 287 KB).
 *   3) Oyun kapakları küçük (≤ 70 KB) ve kartlarda <img loading="lazy">.
 *   4) İlk satır kapakları önceden yükleniyor; ilk açılış animasyonsuz
 *      (opaklığı 0'dan başlayan animasyon LCP'yi geciktiriyordu).
 *   5) Kartlar çizilene kadar alttaki öğeler görünmez (kayma/CLS olmasın).
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const KOK = path.join(__dirname, '..');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');
const html = oku('index.html');

const ht = oku('.htaccess');
assert.ok(/<IfModule mod_deflate\.c>[\s\S]*DEFLATE[^\n]*text\/html[^\n]*javascript/.test(ht),
  '.htaccess html ve js dosyalarını gzip ile sıkıştırmalı (mod_deflate)');
console.log('  ✓ 1) .htaccess gzip sıkıştırması açık');

const logo = fs.statSync(path.join(KOK, 'assets/logo-64.png')).size;
assert.ok(logo < 15 * 1024, 'assets/logo-64.png küçük kalmalı — ' + Math.round(logo / 1024) + ' KB');
assert.ok(!/<img src="assets\/logo\.png"/.test(html),
  'index.html görünen logolarda büyük logo.png yerine logo-64.png kullanmalı');
assert.ok(oku('tools/seo-sayfalari.js').includes('/assets/logo-64.png'),
  'SEO sayfaları da küçük logoyu kullanmalı');
console.log('  ✓ 2) görünen logolar küçük kopyayı (' + Math.round(logo / 1024) + ' KB) kullanıyor');

const kapaklar = [...html.matchAll(/cover:'(assets\/covers\/[^'?]+)/g)].map(m => m[1]);
assert.ok(kapaklar.length >= 20, 'kapak listesi bulunamadı');
for (const k of kapaklar) {
  const kb = fs.statSync(path.join(KOK, k)).size / 1024;
  assert.ok(kb <= 70, k + ' çok büyük: ' + Math.round(kb) + ' KB (üst sınır 70 KB)');
}
assert.ok(/class="gt-img"[^`]*loading="lazy"/.test(html), 'kart kapakları <img class="gt-img" loading="lazy"> olmalı');
console.log('  ✓ 3) ' + kapaklar.length + ' kapak 70 KB altında, kartlarda tembel yükleme var');

assert.ok(/<link rel="preload" as="image" href="assets\/covers\/chess\.jpg"/.test(html), 'ilk kapak önceden yüklenmeli');
assert.ok(/\.page\.ilk\{animation:none\}/.test(html) && html.includes('class="page active ilk" id="pg-home"'),
  'ilk açılışta ana sayfa animasyonsuz gelmeli');
console.log('  ✓ 4) ilk kapak preload, ilk açılış animasyonsuz');

assert.ok(html.includes("html:not(.gv-ana-hazir) .gv-footer") && html.includes("classList.add('gv-ana-hazir')"),
  'kartlar çizilene kadar alt bilgi görünmez kalmalı (CLS)');
console.log('  ✓ 5) kayma koruması yerinde');
console.log('hiz.test.js: TÜM TESTLER GEÇTİ');
