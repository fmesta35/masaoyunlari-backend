'use strict';
/* SEO — oyunların açılış sayfaları, site haritası, robots.txt ve ana sayfa.
 * Kullanıcı isteği (18.12): "hangi oyun yazılırsa yazılsın Google'da üst
 * sırada görünsün". Bunun önkoşulu her oyunun Google'ın JavaScript
 * çalıştırmadan okuyabileceği kendi sayfasının olması. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const KOK = path.join(__dirname, '..');
const SEO = require('../tools/seo-sayfalari.js');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');

// ---------- 1) üretilen dosyalar güncel ----------
execFileSync(process.execPath, [path.join(KOK, 'tools/seo-sayfalari.js'), '--denetle'], { stdio: 'pipe' });
console.log('  ✓ 1) oyun/, sitemap.xml, robots.txt tools/seo/oyunlar.js ile güncel');

// ---------- 2) her oyunun sayfası: tek başlık, açıklama, kanonik, H1, yapısal veri ----------
{
  const siteOyunlari = (oku('server.js').match(/const ALL_GAMES = \[([\s\S]*?)\];/)[1].match(/'([a-z0-9]+)'/g) || []).map(s => s.slice(1, -1));
  assert.deepStrictEqual(SEO.OYUNLAR.map(o => o.id).sort(), siteOyunlari.slice().sort(), 'sitedeki her oyunun bir SEO sayfası var');
  const basliklar = new Set(), aciklamalar = new Set();
  for (const o of SEO.OYUNLAR) {
    const h = oku('oyun/' + o.adres + '/index.html');
    const baslik = h.match(/<title>([^<]+)<\/title>/)[1];
    const aciklama = h.match(/<meta name="description" content="([^"]+)">/)[1];
    assert.ok(baslik.length <= 65 && /oyna|oyunu/i.test(baslik), o.id + ' başlık: ' + baslik);
    assert.ok(aciklama.length >= 110 && aciklama.length <= 165, o.id + ' açıklama uzunluğu ' + aciklama.length);
    assert.ok(!basliklar.has(baslik) && !aciklamalar.has(aciklama), o.id + ' başlık/açıklama benzersiz');
    basliklar.add(baslik); aciklamalar.add(aciklama);
    assert.strictEqual((h.match(/<h1>/g) || []).length, 1, o.id + ' tek H1');
    assert.ok(h.includes('<link rel="canonical" href="' + SEO.SITE + '/oyun/' + o.adres + '/">'), o.id + ' kanonik');
    assert.ok(h.includes('href="/?game=' + o.id + '"'), o.id + ' "Hemen Oyna" oyunu açar');
    assert.ok(h.includes('Nasıl Oynanır?') && h.includes('class="kural"'), o.id + ' kural metni');
    assert.ok(!/<img(?![^>]*alt=")/.test(h), o.id + ' her görselin alt metni var');
    const turler = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1])['@type']);
    assert.deepStrictEqual(turler, ['VideoGame', 'BreadcrumbList', 'FAQPage'], o.id + ' yapısal veri');
    const baglantilar = (h.match(/href="\/oyun\/[a-z0-9-]+\/"/g) || []).length;
    assert.ok(baglantilar >= SEO.OYUNLAR.length - 1, o.id + ' diğer oyunlara iç bağlantı');
  }
  console.log('  ✓ 2) ' + SEO.OYUNLAR.length + ' oyun sayfası: benzersiz başlık/açıklama, H1, kanonik, kural, SSS, yapısal veri');
}

// ---------- 3) site haritası, robots.txt, ana sayfa ----------
{
  const sm = oku('sitemap.xml');
  for (const o of SEO.OYUNLAR) assert.ok(sm.includes('<loc>' + SEO.SITE + '/oyun/' + o.adres + '/</loc>'), o.id + ' site haritasında');
  assert.ok(sm.includes('<loc>' + SEO.SITE + '/</loc>'));
  const rb = oku('robots.txt');
  assert.ok(/User-agent: \*\nAllow: \//.test(rb) && rb.includes('Sitemap: ' + SEO.SITE + '/sitemap.xml') && rb.includes('Disallow: /api/'));
  assert.ok(!/Disallow: \/(assets|js|css)\b/.test(rb), 'Google sayfayı çizebilsin: varlıklar engellenmez');
  const ix = oku('index.html');
  const t = ix.match(/<title>([^<]+)<\/title>/)[1];
  assert.ok(t.length <= 65 && /Okey/.test(t) && /Tavla/.test(t), 'ana sayfa başlığı: ' + t);
  const ld = JSON.parse(ix.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.deepStrictEqual(ld['@graph'].map(g => g['@type']), ['WebSite', 'Organization', 'ItemList']);
  assert.strictEqual(ld['@graph'][2].itemListElement.length, SEO.OYUNLAR.length);
  assert.ok(ix.includes('<a href="/oyun/">'), 'alt bilgide tüm oyunlar bağlantısı (taranabilir <a>)');
  console.log('  ✓ 3) site haritası, robots.txt, ana sayfa başlığı ve yapısal verisi');
}

// ---------- 4) sunucu dosyaları doğru türle verir ----------
(async () => {
  process.env.GV_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-seo-'));
  const sunucu = require('../server.js');
  const s = await sunucu.start(0);
  const B = 'http://127.0.0.1:' + s.address().port;
  try {
    const rb = await fetch(B + '/robots.txt');
    assert.strictEqual(rb.status, 200); assert.ok(rb.headers.get('content-type').startsWith('text/plain'));
    const sm = await fetch(B + '/sitemap.xml');
    assert.strictEqual(sm.status, 200); assert.ok(sm.headers.get('content-type').includes('xml'));
    const sayfa = await fetch(B + '/oyun/tavla/');
    assert.strictEqual(sayfa.status, 200); assert.ok((await sayfa.text()).includes('<h1>Tavla Oyna</h1>'));
    assert.strictEqual((await fetch(B + '/oyun/')).status, 200);
    assert.strictEqual((await fetch(B + '/oyun/yok-boyle-oyun/')).status, 404);
    console.log('  ✓ 4) sunucu: /robots.txt, /sitemap.xml, /oyun/<adres>/ (bilinmeyen adres 404)');
    console.log('seo.test.js: TÜM TESTLER GEÇTİ');
  } finally { s.close(); process.exit(process.exitCode || 0); }
})().catch(e => { console.error(e); process.exit(1); });
