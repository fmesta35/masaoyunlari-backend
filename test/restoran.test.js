'use strict';
/* Restaurant Rush 3D — site entegrasyonu (tek kişilik oyun).
   Oyunun kendisi kendi deposunda test edilir (React + three.js, 281 birim testi);
   burada sitenin onu doğru sardığı ve kaydettiği denetlenir. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const KOK = path.join(__dirname, '..');
const oku = (f) => fs.readFileSync(path.join(KOK, f), 'utf8');

// 1) site dosyası kaynak + köprülerden güncel üretilmiş
execFileSync(process.execPath, [path.join(KOK, 'tools', 'restoran-derle.js'), '--denetle'], { stdio: 'pipe' });
const h = oku('assets/oyunlar/tek-restoran.html');
assert.ok(h.indexOf('id="gv-ses-kilidi"') !== -1 && h.indexOf('TEK-KOPRU-BAS') !== -1, 'baş köprüsü (ses + kare yakalama)');
assert.ok(h.indexOf('TEK-KOPRU-SON') !== -1 && /var OYUN = 'restoran'/.test(h), 'son köprüsü restoran özetini yollar');
assert.ok(h.indexOf('TEK-KOPRU-BAS') < h.indexOf('<script type="module"') || h.indexOf('TEK-KOPRU-BAS') < h.search(/<script>[^<]{2000}/), 'köprü oyun kodundan önce');
assert.ok(/__rrOzet/.test(h), 'oyun özet kancasını kurar');
assert.ok(!/(src|href)="https?:\/\//.test(h), 'dış kaynak yok (çevrimdışı tek dosya)');
console.log('  ✓ 1) tek-restoran.html güncel, köprüler sarılı, dış kaynak yok');

// 2) site kayıtları
const sayfa = oku('index.html');
assert.ok(/restoran:\{name:'Restaurant Rush 3D',icon:'🍽️',cat:'solo'/.test(sayfa), 'GAMES kaydı (Tek Kişilik)');
assert.ok(/const TEK_KISILIK = \[[^\]]*'restoran'\]/.test(sayfa) && /const ONLINE_GAMES = \[[^\]]*'restoran'\]/.test(sayfa), 'oyun listeleri');
assert.ok(/restoran:\[\]/.test(sayfa) && /restoran:`<div class="rules-content">/.test(sayfa), 'ROOMS + kurallar');
assert.ok(/oyun\/restaurant-rush-3d\//.test(sayfa), 'ana sayfa yapısal veri');
assert.ok(/restoran:\s+\{ ad: 'Restaurant Rush 3D'/.test(oku('solo-engine.js')), 'solo-engine');
assert.ok(/'restoran'\];/.test(oku('server.js')) && /restoran: 3051/.test(oku('server.js')), 'sunucu: ALL_GAMES + masa tabanı');
assert.ok(/restoran:\s+\{ ad: 'Restaurant Rush 3D', ikon: '🍽️', dosya: 'assets\/oyunlar\/tek-restoran\.html' \}/.test(oku('js/tek-kisilik-online.js')), 'istemci adaptörü');
assert.ok(/restoran: 3051/.test(oku('js/admin-panel.js')), 'kurucu paneli');
assert.ok(fs.statSync(path.join(KOK, 'assets/covers/restoran.jpg')).size < 70 * 1024, 'kapak ≤70 KB');
assert.ok(fs.existsSync(path.join(KOK, 'oyun/restaurant-rush-3d/index.html')) && /restaurant-rush-3d/.test(oku('sitemap.xml')), 'SEO sayfası + site haritası');
console.log('  ✓ 2) ana sayfa, sunucu, adaptör, panel, kapak ve SEO kayıtları');

// 3) telefon ve Android uygulaması
const oyunHtml = oku('assets/oyunlar/tek-restoran.html');
assert.ok(/rr-hud/.test(oyunHtml) && /data-play-hint/.test(oyunHtml), 'mobil uyarlamalı derleme (sıkışık gösterge + yan çevir / tam ekran önerisi)');
assert.ok(/hud-status/.test(oyunHtml) && /rr-hud-stats/.test(oyunHtml), 'hedef, kombo, süre ve kalp göstergeleri alt çubukta');
assert.ok(/data-pick/.test(oyunHtml) && /data-check-label/.test(oyunHtml), 'etiketler (HESAP, #numara, yemek) tıklanabilir');
assert.ok(/data-chair/.test(oyunHtml) && /seatCushions/.test(oyunHtml), 'renk kombosu sandalyelerde: boyanan minderler ve etikette renk noktaları');
assert.ok(/requestFullscreen = function \(\) \{ post\(\{ t: 'tamekran' \}\)/.test(oyunHtml), 'oyunun Tam Ekran düğmesi sitenin tam ekranını ister');
const adaptor = oku('js/tek-kisilik-online.js');
assert.ok(/d\.t === 'tamekran'[\s\S]{0,120}window\.toggleFullscreen\(\)/.test(adaptor), 'site tamekran iletisini toggleFullscreen ile karşılar');
assert.ok(/t: 'tamekran', on:/.test(adaptor) && /__rrSiteFullscreen = !!d\.on/.test(oyunHtml), 'site tam ekran durumunu oyuna bildirir (öneri tam ekrandayken çıkmaz)');
assert.ok(/function toggleFullscreen\(\)/.test(sayfa), 'toggleFullscreen sayfada genel işlev');
console.log('  ✓ 3) telefon uyarlaması + Tam Ekran düğmesi siteye (uygulamada yataya) bağlı');
console.log('restoran.test.js: tamam');
