'use strict';
/* KURUCU PANELİ PHP UCU — kurucu.php
 * Kullanıcı raporu: "Kullanıcı ve roller gözükmüyor, tüm istatistikler silindi?"
 * Veri yerindeydi (gv_users 11, gv_matches 47). Sunucudaki /api klasörü yeniden
 * yüklenirken admin.php kaybolmuştu; panel JSON yerine 404 alıp "Boş cevap"
 * gösteriyordu. Uçlar kurucu.php'ye taşındı (bot taramalarının hedefi olan addan da
 * uzak); admin.php ince bir sarmalayıcı, panel ikisini de dener.
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const KOK = path.join(__dirname, '..');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');

const kurucu = oku('yoncu-api/kurucu.php');
assert.ok(/action=users/.test(kurucu) && /gamesGet/.test(kurucu) && /require_once __DIR__ \. '\/bootstrap\.php'/.test(kurucu), 'kurucu.php asıl kodu taşıyor');
const eski = oku('yoncu-api/admin.php');
assert.ok(/require __DIR__ \. '\/kurucu\.php'/.test(eski) && eski.length < 400, 'admin.php yalnız uyumluluk sarmalayıcısı');
console.log('  ✓ 1) kurucu.php asıl uç, admin.php sarmalayıcı');

const panel = oku('js/admin-panel.js');
/* www.masaoyunlari.com.tr Render'dan sunulur; Yöncü'ye YALNIZ auth.php, social.php
   ve admin.php geçer — kurucu.php dışarıdan erişilemez, admin.php onu içeri alır. */
['users', 'gamesGet', 'gamesSave', 'stats'].forEach(a =>
  assert.ok(panel.includes("'/api/admin.php?action=" + a), 'panel ' + a + ' için admin.php (Yöncü\'ye geçen ad) kullanıyor'));
assert.ok(/r\.status === 404 && path\.indexOf\('\/api\/admin\.php'\)/.test(panel), 'admin.php yoksa kurucu.php denenir');
assert.ok(/admin\.php ve kurucu\.php dosyalarını \/public_html\/api\/ klasörüne yükleyin/.test(panel), 'ikisi de yoksa ne yapılacağını söyler ("Boş cevap" değil)');
console.log('  ✓ 2) panel admin.php (asıl kod kurucu.php) kullanıyor, yedek ve anlaşılır hata var');

const sayfa = oku('index.html');
assert.ok(/u\.indexOf\('\/api\/kurucu\.php'\) !== -1/.test(sayfa), 'index.html kurucu.php isteğini Render\'a çevirmemeli (isPhpApi)');
const sunucu = oku('server.js');
assert.ok(/async function kurucuPhpGetir\(base, ms\)/.test(sunucu) && sunucu.indexOf("'/admin.php?action=gamesGet'") < sunucu.indexOf("'/kurucu.php?action=gamesGet'"),
  'Render ayarları önce admin.php, yoksa kurucu.php\'den çeker');
console.log('  ✓ 3) sayfa yönlendirmesi ve Render ayar çekimi kurucu.php\'yi tanıyor');
console.log('OK kurucu.php: kurucu paneli PHP ucu (admin.php yedekli)');
