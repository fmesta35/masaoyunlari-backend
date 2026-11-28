'use strict';
/* KURUCU PANELİ PHP UCU — kurucu.php
 * Kullanıcı raporu: "Kullanıcı ve roller gözükmüyor, tüm istatistikler silindi?"
 * Veri yerindeydi (gv_users 11, gv_matches 47). Yöncü'nün güvenlik katmanı adresi
 * '/admin.php' ile biten istekleri (admin.php, admin.php.bak…) sunucuya ulaştırmadan
 * kendi HTML 404 sayfasıyla kesiyor; panel JSON yerine bunu alıp "Boş cevap"
 * gösteriyordu. Uçlar kurucu.php'ye taşındı; admin.php ince bir sarmalayıcı. */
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
assert.ok(!/'\/api\/admin\.php\?action=/.test(panel), 'panel artık doğrudan admin.php çağırmıyor');
['users', 'gamesGet', 'gamesSave', 'stats'].forEach(a =>
  assert.ok(panel.includes("'/api/kurucu.php?action=" + a), 'panel ' + a + ' için kurucu.php kullanıyor'));
assert.ok(/r\.status === 404 && path\.indexOf\('\/api\/kurucu\.php'\)/.test(panel), 'kurucu.php yüklenmemişse eski ada düşer');
assert.ok(/kurucu\.php dosyasını \/api\/ klasörüne yükleyin/.test(panel), 'ikisi de yoksa ne yapılacağını söyler ("Boş cevap" değil)');
console.log('  ✓ 2) panel kurucu.php kullanıyor, yedek ve anlaşılır hata var');

const sayfa = oku('index.html');
assert.ok(/u\.indexOf\('\/api\/kurucu\.php'\) !== -1/.test(sayfa), 'index.html kurucu.php isteğini Render\'a çevirmemeli (isPhpApi)');
const sunucu = oku('server.js');
assert.ok(/async function kurucuPhpGetir\(base, ms\)/.test(sunucu) && /'\/kurucu\.php\?action=gamesGet'/.test(sunucu) && /'\/admin\.php\?action=gamesGet'/.test(sunucu),
  'Render ayarları önce kurucu.php, yoksa admin.php\'den çeker');
assert.ok(!/fetch\(base \+ '\/admin\.php\?action=gamesGet', \{/.test(sunucu), 'eski doğrudan admin.php çağrısı kalmadı');
console.log('  ✓ 3) sayfa yönlendirmesi ve Render ayar çekimi kurucu.php\'yi tanıyor');
console.log('OK kurucu.php: Yöncü güvenlik katmanının engellediği admin.php adresinden taşındı');
