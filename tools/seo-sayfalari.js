#!/usr/bin/env node
'use strict';
/* ============================================================================
 * SEO — Google'ın tarayabildiği sayfaları üretir
 * ============================================================================
 * Site tek sayfalık bir uygulama (index.html): oyunlar JavaScript ile açılır,
 * her oyunun Google'da listelenebilecek kendi adresi yoktu. Bu araç her oyun
 * için düz HTML bir açılış sayfası yazar ve arama motoru dosyalarını üretir:
 *
 *   oyun/<adres>/index.html  → oyunun sayfası: başlık, açıklama, "Nasıl
 *                              oynanır" (sitenin kendi kural metni, index.html
 *                              RULES), SSS, diğer oyunlara bağlantılar,
 *                              yapısal veri (VideoGame, SSS, içerik haritası)
 *   oyun/index.html          → tüm oyunlar
 *   sitemap.xml, robots.txt  → arama motorları için
 * "Hemen Oyna" düğmesi oyunu sitede açar (/?game=<id>, js/webview.js).
 *
 *   node tools/seo-sayfalari.js            → dosyaları yazar
 *   node tools/seo-sayfalari.js --denetle  → yalnız güncel mi diye bakar
 * İçerik: tools/seo/oyunlar.js. Oyun eklenince oraya bir kayıt eklenir.
 * ========================================================================= */
const fs = require('fs');
const path = require('path');

const KOK = path.join(__dirname, '..');
const SITE = 'https://www.masaoyunlari.com.tr';
const GUNCELLEME = '2026-12-18';
const PLAY = 'https://play.google.com/store/apps/details?id=tr.com.masaoyunlari.oyun';
const OYUNLAR = require('./seo/oyunlar.js');

function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function jsonLd(v) { return '<script type="application/ld+json">' + JSON.stringify(v).replace(/</g, '\\u003c') + '</script>'; }

/* index.html'deki RULES nesnesi (oyunların kural metinleri) — sitenin tek kaynağı. */
function kurallariOku() {
  const h = fs.readFileSync(path.join(KOK, 'index.html'), 'utf8');
  const bas = h.indexOf('const RULES={');
  if (bas < 0) throw new Error('index.html içinde RULES bulunamadı');
  let d = 0, j = bas + 12;
  for (; j < h.length; j++) { if (h[j] === '{') d++; else if (h[j] === '}' && --d === 0) break; }
  return Function('"use strict";return (' + h.slice(bas + 12, j + 1) + ')')();
}
/* Kural metnini sayfaya uygun hâle getir: başlıklar h3, satır içi stil ve olay yok. */
function kuralHTML(ham) {
  return ham.replace(/\s(style|onclick|class)="[^"]*"/g, '').replace(/<div>|<\/div>/g, '').trim();
}
function sss(o) {
  const tek = /Tek kişilik/.test(o.kisi);
  return [
    [o.ad + ' ücretsiz mi?', 'Evet. Masa Oyunları\'nda ' + o.ad + ' tamamen ücretsizdir; gerçek para, bahis ya da zorunlu satın alma yoktur.'],
    [o.ad + ' kaç kişiyle oynanır?', tek ? o.ad + ' tek kişilik bir oyundur; masaya oturup "Hazırım" demen yeterli.'
      : o.ad + ' ' + o.kisi + ' ile oynanır. Lobide uygun masayı seçip otur; masa dolunca oyun başlar.'],
    [o.ad + ' telefonda oynanır mı?', 'Evet. Telefon ve tabletin tarayıcısından ya da Google Play\'deki Masa Oyunları uygulamasından, indirme gerektirmeden oynayabilirsin.'],
    ['Üye olmadan ' + o.ad + ' oynayabilir miyim?', 'Evet, misafir olarak hemen oynayabilirsin. Ücretsiz üye olursan puanların, rütben ve sıralamadaki yerin kaydedilir.']
  ];
}

const STIL = `*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Segoe UI',system-ui,sans-serif;background:#0a0a1a;color:#e8e8ff;line-height:1.65}
a{color:#a29bfe}
.ust{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:14px;padding:10px 18px;background:#111128;border-bottom:1px solid rgba(255,255,255,.08)}
.ust .marka{display:flex;align-items:center;gap:8px;font-weight:800;font-size:1.1rem;color:#fff;text-decoration:none}
.ust .marka img{width:30px;height:30px}
.ust nav{margin-left:auto;display:flex;gap:16px;font-size:.92rem}
main{max-width:980px;margin:0 auto;padding:18px 18px 40px}
.iz{font-size:.82rem;color:#9898cc;margin-bottom:14px}.iz a{color:#9898cc}
.kahraman{display:grid;grid-template-columns:1.1fr 1fr;gap:22px;align-items:center;margin-bottom:26px}
.kahraman img{width:100%;height:auto;border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.4)}
h1{font-size:2rem;line-height:1.2;margin-bottom:10px}
h2{font-size:1.35rem;margin:30px 0 12px}
h3{font-size:1.05rem;margin:16px 0 6px;color:#c9c3ff}
p{margin-bottom:10px;color:#d4d4f5}
.oyna{display:inline-block;margin:8px 0 12px;padding:14px 28px;border-radius:14px;background:linear-gradient(135deg,#6c5ce7,#a29bfe);color:#fff;font-weight:800;font-size:1.1rem;text-decoration:none;box-shadow:0 0 20px rgba(108,92,231,.35)}
.bilgi{display:flex;flex-wrap:wrap;gap:8px;list-style:none;margin-top:6px}
.bilgi li{padding:6px 12px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);font-size:.85rem}
.kural{padding:6px 18px 12px;border-radius:16px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}
.kural ul,.kural ol{margin:6px 0 10px 20px;color:#d4d4f5}
details{margin-bottom:8px;padding:12px 16px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}
summary{cursor:pointer;font-weight:700}
details p{margin:8px 0 0}
.diger{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}
.diger a{display:flex;align-items:center;gap:10px;padding:8px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);color:#e8e8ff;text-decoration:none;font-weight:600;font-size:.92rem}
.diger img{width:64px;height:38px;object-fit:cover;border-radius:7px}
.diger small{display:block;color:#9898cc;font-weight:400;font-size:.76rem}
.alt{border-top:1px solid rgba(255,255,255,.08);background:#111128;padding:22px 18px;text-align:center;font-size:.85rem;color:#9898cc}
.alt a{margin:0 8px}
@media(max-width:720px){.kahraman{grid-template-columns:1fr}h1{font-size:1.6rem}.ust nav{gap:10px;font-size:.82rem}}`;

function kabuk({ baslik, aciklama, yol, gorsel, govde, veriler }) {
  const url = SITE + yol;
  return '<!DOCTYPE html>\n<html lang="tr">\n<head>\n<meta charset="UTF-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '<title>' + esc(baslik) + '</title>\n' +
    '<meta name="description" content="' + esc(aciklama) + '">\n' +
    '<meta name="robots" content="index, follow, max-image-preview:large">\n' +
    '<link rel="canonical" href="' + url + '">\n' +
    '<meta property="og:type" content="website">\n<meta property="og:site_name" content="Masa Oyunları">\n<meta property="og:locale" content="tr_TR">\n' +
    '<meta property="og:title" content="' + esc(baslik) + '">\n<meta property="og:description" content="' + esc(aciklama) + '">\n' +
    '<meta property="og:url" content="' + url + '">\n<meta property="og:image" content="' + SITE + gorsel + '">\n' +
    '<meta name="twitter:card" content="summary_large_image">\n' +
    '<link rel="icon" type="image/png" sizes="32x32" href="/assets/icons/favicon-32x32.png">\n' +
    '<link rel="apple-touch-icon" sizes="180x180" href="/assets/icons/apple-touch-icon.png">\n' +
    '<meta name="theme-color" content="#0a0a1a">\n' +
    '<style>' + STIL + '</style>\n' + veriler.map(jsonLd).join('\n') + '\n</head>\n<body>\n' +
    '<header class="ust"><a class="marka" href="/"><img src="/assets/logo-64.png" alt="Masa Oyunları logosu" width="30" height="30">Masa Oyunları</a>' +
    '<nav><a href="/oyun/">Tüm Oyunlar</a><a href="/">Ana Sayfa</a></nav></header>\n<main>\n' + govde + '\n</main>\n' +
    '<footer class="alt"><a href="/">Masa Oyunları</a>·<a href="/oyun/">Tüm Oyunlar</a>·<a href="/gizlilik-politikasi.html">Gizlilik Politikası</a>·' +
    '<a href="mailto:info@masaoyunlari.com.tr">İletişim</a>·<a href="' + PLAY + '" rel="noopener">Google Play</a>' +
    '<p style="margin-top:10px">© 2026 Masa Oyunları — Ücretsiz online masa oyunları.</p></footer>\n</body>\n</html>\n';
}

function digerOyunlar(haric) {
  return '<div class="diger">' + OYUNLAR.filter(o => o.id !== haric).map(o =>
    '<a href="/oyun/' + o.adres + '/"><img src="/assets/covers/' + o.id + '.jpg" alt="' + esc(o.ad) + '" width="64" height="38" loading="lazy" decoding="async"><span>' +
    esc(o.ad) + '<small>' + esc(o.tur) + ' · ' + esc(o.kisi) + '</small></span></a>').join('') + '</div>';
}

function oyunSayfasi(o, kurallar) {
  if (!kurallar[o.id]) throw new Error(o.id + ': index.html RULES içinde kural metni yok');
  const yol = '/oyun/' + o.adres + '/';
  const gorsel = '/assets/covers/' + o.id + '.jpg';
  const sorular = sss(o);
  const tek = /Tek kişilik/.test(o.kisi);
  const govde =
    '<nav class="iz" aria-label="İçerik haritası"><a href="/">Ana Sayfa</a> › <a href="/oyun/">Oyunlar</a> › ' + esc(o.ad) + '</nav>\n' +
    '<section class="kahraman"><div><h1>' + esc(o.ad) + ' Oyna</h1><p>' + esc(o.giris) + '</p>' +
    '<a class="oyna" href="/?game=' + o.id + '">▶ Hemen ' + esc(o.ad) + ' Oyna</a>' +
    '<ul class="bilgi"><li>👥 ' + esc(o.kisi) + '</li><li>🏷️ ' + esc(o.tur) + '</li><li>💸 Ücretsiz</li><li>📱 Tarayıcı ve Android</li><li>🇹🇷 Türkçe</li></ul></div>' +
    '<img src="' + gorsel + '" alt="' + esc(o.ad) + ' oyun ekranı" width="640" height="360" fetchpriority="high"></section>\n' +
    '<h2>' + esc(o.ad) + ' Nasıl Oynanır?</h2>\n<div class="kural">' + kuralHTML(kurallar[o.id]) + '</div>\n' +
    '<h2>Sık Sorulan Sorular</h2>\n' + sorular.map(([s, c]) => '<details><summary>' + esc(s) + '</summary><p>' + esc(c) + '</p></details>').join('\n') + '\n' +
    '<p style="margin-top:14px;color:#9898cc">Bu oyunu şöyle de arayabilirsin: ' + o.aramalar.map(esc).join(', ') + '.</p>\n' +
    '<h2>Diğer Ücretsiz Oyunlar</h2>\n' + digerOyunlar(o.id) + '\n' +
    '<p style="margin-top:22px;text-align:center"><a class="oyna" href="/?game=' + o.id + '">▶ ' + esc(o.ad) + ' Oynamaya Başla</a></p>';
  const veriler = [
    { '@context': 'https://schema.org', '@type': 'VideoGame', name: o.ad, url: SITE + yol, image: SITE + gorsel, description: o.aciklama,
      genre: o.tur, inLanguage: 'tr-TR', gamePlatform: ['Web tarayıcı', 'Android'], applicationCategory: 'Game', operatingSystem: 'Web, Android',
      playMode: tek ? 'SinglePlayer' : 'MultiPlayer', offers: { '@type': 'Offer', price: '0', priceCurrency: 'TRY', availability: 'https://schema.org/InStock' },
      publisher: { '@type': 'Organization', name: 'Masa Oyunları', url: SITE + '/' } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Ana Sayfa', item: SITE + '/' },
      { '@type': 'ListItem', position: 2, name: 'Oyunlar', item: SITE + '/oyun/' },
      { '@type': 'ListItem', position: 3, name: o.ad, item: SITE + yol }] },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: sorular.map(([s, c]) => ({ '@type': 'Question', name: s, acceptedAnswer: { '@type': 'Answer', text: c } })) }
  ];
  return kabuk({ baslik: o.baslik, aciklama: o.aciklama, yol, gorsel, govde, veriler });
}

function oyunlarSayfasi() {
  const yol = '/oyun/';
  const govde =
    '<nav class="iz" aria-label="İçerik haritası"><a href="/">Ana Sayfa</a> › Oyunlar</nav>\n' +
    '<h1>Ücretsiz Online Oyunlar</h1>\n<p>Masa Oyunları\'nda ' + OYUNLAR.length + ' oyunu indirmeden, tarayıcında ve telefonunda ücretsiz oynayabilirsin: ' +
    'Okey, 101 Okey, Tavla, Satranç, Pişti, Batak ve Bilardo gibi klasiklerin yanında kelime, bulmaca, spor ve tek kişilik macera oyunları. ' +
    'Gerçek rakiplerle oyna, sohbet et, puanını sıralamada yükselt.</p>\n' +
    '<p><a class="oyna" href="/">▶ Hemen Oynamaya Başla</a></p>\n<h2>Tüm Oyunlar</h2>\n' + digerOyunlar(null);
  const veriler = [{ '@context': 'https://schema.org', '@type': 'ItemList', name: 'Masa Oyunları — tüm oyunlar',
    itemListElement: OYUNLAR.map((o, i) => ({ '@type': 'ListItem', position: i + 1, name: o.ad, url: SITE + '/oyun/' + o.adres + '/' })) }];
  return kabuk({ baslik: 'Ücretsiz Online Oyunlar – Okey, Tavla, 101, Satranç | Masa Oyunları',
    aciklama: 'Okey, 101 Okey, Tavla, Satranç, Pişti, Batak, Bilardo ve ' + (OYUNLAR.length - 7) + ' oyun daha: hepsi ücretsiz, Türkçe, indirmeden tarayıcıda ve mobilde.',
    yol, gorsel: '/assets/og-kapak.jpg', govde, veriler });
}

function siteHaritasi() {
  const adresler = ['/', '/oyun/'].concat(OYUNLAR.map(o => '/oyun/' + o.adres + '/'), ['/gizlilik-politikasi.html']);
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    adresler.map(a => '  <url><loc>' + SITE + a + '</loc><lastmod>' + GUNCELLEME + '</lastmod></url>').join('\n') + '\n</urlset>\n';
}

function robots() {
  return '# Masa Oyunları — arama motoru kuralları (tools/seo-sayfalari.js üretir)\n' +
    'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /socket.io/\n\nSitemap: ' + SITE + '/sitemap.xml\n';
}

/* Üretilecek dosyalar: göreli yol → içerik */
function dosyalar() {
  const kurallar = kurallariOku();
  const adresler = new Set();
  const d = { 'oyun/index.html': oyunlarSayfasi(), 'sitemap.xml': siteHaritasi(), 'robots.txt': robots() };
  for (const o of OYUNLAR) {
    if (adresler.has(o.adres)) throw new Error('aynı adres iki kez: ' + o.adres);
    adresler.add(o.adres);
    d['oyun/' + o.adres + '/index.html'] = oyunSayfasi(o, kurallar);
  }
  return d;
}

if (require.main === module) {
  const d = dosyalar();
  const eski = Object.keys(d).filter(f => !fs.existsSync(path.join(KOK, f)) || fs.readFileSync(path.join(KOK, f), 'utf8') !== d[f]);
  if (process.argv.includes('--denetle')) {
    if (eski.length) { console.error('SEO sayfaları güncel değil (' + eski.length + ' dosya): node tools/seo-sayfalari.js'); process.exit(1); }
    console.log('SEO sayfaları güncel (' + Object.keys(d).length + ' dosya)');
  } else {
    for (const f of Object.keys(d)) {
      fs.mkdirSync(path.dirname(path.join(KOK, f)), { recursive: true });
      fs.writeFileSync(path.join(KOK, f), d[f]);
    }
    console.log('SEO dosyaları yazıldı: ' + Object.keys(d).length + ' (' + eski.length + ' değişti)');
  }
}
module.exports = { dosyalar, OYUNLAR, SITE };
