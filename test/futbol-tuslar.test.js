'use strict';
/* FUTBOL 3D — atanabilir tuşlar, gerçek lig verisi, tribün heceleri ve hesap uçları.
 * Kullanıcı istekleri (06.12, 17.12): kendi tuşlarıyla oynama (✏️ → pembe →
 * yeşil ✓), hesapta kalan "Takımını Oluştur" kayıtları (en çok 10), gerçek
 * ligler (5 büyük lig + Süper Lig + 1. Lig) puan ve güçle, adla tezahürat. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const KOK = path.join(__dirname, '..');
const T = require('../tools/oyun-kaynaklari/futbol/tuslar.js');
const Tribun = require('../tools/oyun-kaynaklari/futbol/tribun.js');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');

// ---------- 1) tuş atama kuralları ----------
{
  const v = T.varsayilan();
  assert.deepStrictEqual(v.pas, ['KeyJ']);
  let r = T.ata(v, 'pas', 0, 'KeyH');
  assert.deepStrictEqual(r.tuslar.pas, ['KeyH'], 'yeni tuş komutun yerine geçer');
  assert.strictEqual(T.harita(r.tuslar).KeyH, 'pas', 'harita yeni tuşla aynı işlevi verir');
  assert.strictEqual(T.harita(r.tuslar).KeyJ, undefined, 'eski tuş boşa çıkar');
  r = T.ata(r.tuslar, 'pas', 0, 'KeyK');
  assert.strictEqual(r.alinan, 'sut', 'başka komutun tuşu alınınca bildirilir');
  assert.deepStrictEqual(r.tuslar.sut, ['KeyH'], 'boşalan komut eski tuşu devralır (yer değiştirme)');
  assert.ok(T.ata(v, 'pas', 0, 'Tab').hata, 'tarayıcı tuşları atanamaz');
  r = T.ata(v, 'sut', 1, 'KeyO');
  assert.deepStrictEqual(r.tuslar.sut, ['KeyK', 'KeyO'], 'ikinci tuş eklenebilir');
  const bozuk = T.temizle({ pas: ['KeyJ', 'KeyJ'], sut: ['KeyJ'], uydurma: ['KeyZ'] });
  assert.deepStrictEqual(bozuk.pas, ['KeyJ']);
  assert.deepStrictEqual(bozuk.sut, ['KeyK'], 'çakışan kayıt varsayılana döner');
  assert.strictEqual(T.stilOzeti(v), '1–7');
  console.log('  ✓ 1) tuş atama: yer değiştirme, ikinci tuş, yasak tuşlar, bozuk kayıt');
}

// ---------- 2) gerçek lig verisi güncel ve geçerli ----------
{
  execFileSync(process.execPath, [path.join(KOK, 'tools/futbol-ligler-derle.js'), '--denetle'], { stdio: 'pipe' });
  const L = require('../tools/oyun-kaynaklari/futbol/ligler.js');
  const adlar = L.ligler.map(l => l.ad);
  ['Premier League', 'LaLiga', 'Serie A', 'Bundesliga', 'Ligue 1', 'Trendyol Süper Lig', 'Trendyol 1. Lig'].forEach(a => assert.ok(adlar.includes(a), a));
  for (const l of L.ligler) {
    assert.ok(l.tarih && /2026/.test(l.tarih), l.ad + ' puan durumu tarihi');
    for (const k of l.kulupler) {
      assert.ok(Number.isInteger(k.puan) && k.oyn > 0, k.ad + ' puan/oynanan');
      assert.ok(k.kadro.split(';').length >= 16, k.ad + ' kadro');
    }
  }
  console.log('  ✓ 2) ligler.js lig-verisi/ ile güncel; 7 lig, puan ve kadrolar geçerli');
}

// ---------- 3) tezahürat heceleri ----------
{
  assert.deepStrictEqual(Tribun.heceler('Galatasaray'), ['GA', 'LA', 'TA', 'SA', 'RAY']);
  assert.deepStrictEqual(Tribun.heceler('Fenerbahçe'), ['FE', 'NER', 'BAH', 'ÇE']);
  assert.deepStrictEqual(Tribun.heceler('Beşiktaş'), ['BE', 'ŞİK', 'TAŞ']);
  assert.deepStrictEqual(Tribun.heceler('Mbappé'), ['MBAP', 'PE'], 'aksanlı harfler');
  assert.deepStrictEqual(Tribun.heceler('Yıldızlar FK'), ['YIL', 'DIZ', 'LAR'], 'ünlüsüz kısaltma söylenmez');
  console.log('  ✓ 3) adla tezahürat hecelere bölünüyor');
}

// ---------- 4) hesap uçları: social.php → futbol.php, tablolar, istemci ----------
{
  const sosyal = oku('yoncu-api/social.php'), futbol = oku('yoncu-api/futbol.php'), boot = oku('yoncu-api/bootstrap.php');
  assert.ok(/strpos\(\$action, 'futbol'\) === 0\) \{ require __DIR__ \. '\/futbol\.php'; \}/.test(sosyal),
    'Yöncü yönlendirmesi yalnız social.php\'yi geçirir: futbol işlemleri oradan futbol.php\'ye');
  ['futbolTakimlar', 'futbolTakimKaydet', 'futbolTakimSil', 'futbolAyar', 'futbolAyarKaydet'].forEach(a =>
    assert.ok(futbol.includes("$action === '" + a + "'"), a));
  assert.ok(/FUTBOL_TAKIM_SINIRI = 10/.test(futbol) && /gv_require_user\(\)/.test(futbol), 'en çok 10 kayıt, giriş zorunlu');
  assert.ok(/WHERE id = \? AND user_id = \?/.test(futbol), 'kayıt yalnız sahibince değişir/silinir');
  assert.ok(/CREATE TABLE IF NOT EXISTS gv_futbol_takimlar/.test(boot) && /CREATE TABLE IF NOT EXISTS gv_futbol_ayar/.test(boot));
  const hesap = oku('tools/oyun-kaynaklari/futbol/hesap.js');
  assert.ok(hesap.includes("'/api/social.php?action=' + eylem") && hesap.includes("'gv-auth-token'"), 'istemci social.php ve sitenin jetonunu kullanır');
  assert.ok(/SINIR = 10/.test(hesap) && /localStorage/.test(hesap), 'misafirde tarayıcıda, en çok 10');
  console.log('  ✓ 4) hesap uçları social.php üzerinden, tablolar ve istemci köprüsü');
}

console.log('futbol-tuslar.test.js: TÜM TESTLER GEÇTİ');
