'use strict';
/* ============================================================================
 * GEREKSİZ KİMLİK TRAFİĞİ + DIŞARIYA AÇIK KALAN BİLGİLER (25.12.2026 taraması)
 *   1) Masada oturan üye ve ziyaretçi, kimliği onaylandıktan sonra sunucuya
 *      her saniye yeniden authHello yollamaz (eskiden 20 sn'de 115 / 76).
 *   2) Bağlantı kopup yeni soket açılınca kimlik yeniden bildirilir.
 *   3) Yöncü /api: kayıt, ayar ve yedek dosyaları dışarıdan açılamaz.
 *   4) auth.php?action=selftest ayrıntıları ve deneme e-postası yalnız kurucuya.
 * ========================================================================= */
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
process.env.GV_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-kimlik-'));
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');
const S = require('../server.js');
const KOK = path.join(__dirname, '..');
const uyu = ms => new Promise(r => setTimeout(r, ms));
async function bekle(fn, ms, ne) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch (_) {} await uyu(100); }
  throw new Error('zaman aşımı: ' + ne);
}

async function trafik() {
  const srv = await S.start(0), BASE = 'http://127.0.0.1:' + srv.address().port;
  const pencere = async () => {
    const dom = await JSDOM.fromURL(BASE + '/index.html', {
      resources: 'usable', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(),
      beforeParse(w) { w.GV_BACKEND_URL = BASE; w.fetch = (...a) => fetch(...a); w.confirm = () => true; }
    });
    const w = dom.window;
    await bekle(() => w.st && w.GV && w.GVAuth && typeof w.__gvStartRealRoomWaiting === 'function', 20000, 'sayfa');
    return w;
  };
  const uye = await pencere(), ziy = await pencere(), oda = 'kimlik-' + Date.now();
  for (const w of [uye, ziy]) { w.st.curGame = 'gomoku'; w.GV.joinRoom(oda); }
  for (const w of [uye, ziy]) (await bekle(() => w.document.querySelector('#gv-real-chess-wait .gv-ready'), 15000, 'HAZIRIM')).click();
  for (const w of [uye, ziy]) await bekle(() => w.document.querySelector('#boardArea .gm-board'), 20000, 'tahta');
  const J = (p, b) => fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  const kayit = await J('/api/auth/register', { name: 'KimlikUye', email: 'uye@kimlik.test', password: 'sifre1234' });
  await J('/api/auth/verify', { token: require('../db').db.prepare('SELECT verify_token FROM users WHERE id = ?').get(kayit.userId).verify_token });
  uye.document.getElementById('loginUser').value = 'uye@kimlik.test';
  uye.document.getElementById('loginPass').value = 'sifre1234';
  await uye.GVAuth.login();
  const oyuncu = () => { for (const s of S.io.sockets.sockets.values()) if (s.userId && s.roomId === oda) return s; };
  await bekle(oyuncu, 5000, 'masadaki soket kimlik almalı');
  await uyu(2500);
  let sayi = 0;
  const say = s => s.onAny(ev => { if (ev === 'authHello') sayi++; });
  for (const s of S.io.sockets.sockets.values()) say(s);
  await uyu(8000);
  assert.ok(sayi <= 4, 'onaylanmış kimlik saniyede bir yeniden yollanmamalı (8 sn\'de ' + sayi + ')');
  console.log('  ✓ 1) kimlik onaylanınca tekrar tekrar yollanmıyor (8 sn\'de ' + sayi + ')');

  const eski = oyuncu().id;
  uye.__gvRoomSocket.io.engine.close();
  await bekle(() => { const s = oyuncu(); return s && s.id !== eski; }, 10000, 'yeni bağlantıda kimlik yeniden bildirilmeli');
  console.log('  ✓ 2) bağlantı kopup dönünce kimlik yeniden bildiriliyor');
  try { uye.close(); ziy.close(); } catch (_) {}
}

function yoncu() {
  const ht = fs.readFileSync(path.join(KOK, 'yoncu-api/.htaccess'), 'utf8');
  const kural = (ht.match(/RewriteRule (\S+) - \[F,L,NC\]/) || [])[1];
  assert.ok(kural, 'yasak kuralı .htaccess\'te');
  const re = new RegExp(kural, 'i');
  for (const f of ['gv-mail.log', 'gv-mail-last-error.txt', 'config.php', 'config.ornek.php', 'mailer.inc.php', 'auth.php.yedek-20261225'])
    assert.ok(re.test(f), f + ' kapalı olmalı');
  for (const f of ['auth.php', 'social.php', 'kurucu.php', 'admin.php', 'futbol.php']) assert.ok(!re.test(f), f + ' açık kalmalı');
  console.log('  ✓ 3) Yöncü /api: kayıt, ayar ve yedek dosyaları kapalı, uçlar açık');

  if (spawnSync('php', ['-v']).status !== 0) { console.log('  – 4) php yok, teşhis ucu denemesi atlandı'); return; }
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-php-'));
  fs.copyFileSync(path.join(KOK, 'yoncu-api/auth.php'), path.join(d, 'auth.php'));
  fs.writeFileSync(path.join(d, 'bootstrap.php'), `<?php
    const GV_DB_NAME='gizli_db'; const GV_DB_HOST='yerel'; const GV_SERVER_KEY='GIZLIANAHTAR1234567'; const GV_MAIL_FROM_ADDR='x@y.z';
    class S0 { function fetch(){ return array('c'=>7); } } class P0 { function query($q){ return new S0; } }
    function gv_pdo(){ return new P0; } function gv_input(){ return array(); } function gv_ensure_admin($p,$n){}
    function gv_bearer(){ return getenv('JETON') ?: ''; } function gv_user_by_token($t){ return $t ? array('t'=>$t) : null; }
    function gv_is_founder($u){ return $u && $u['t']==='kurucu'; } function gv_email_ok($e){ return true; }
    function gv_json($a,$k=200){ echo json_encode($a, JSON_UNESCAPED_UNICODE); exit; }`);
  fs.writeFileSync(path.join(d, 'mailer.inc.php'), `<?php function gv_send_mail(){ echo 'MAIL-GITTI '; return true; } function gv_mail_last_error(){ return null; }`);
  const cagir = jeton => spawnSync('php', ['-r', "$_GET=array('action'=>'selftest','send'=>'a@b.c'); require 'auth.php';"], { cwd: d, env: { ...process.env, JETON: jeton }, encoding: 'utf8' }).stdout;
  for (const j of ['', 'siradan-uye']) {
    const c = cagir(j);
    assert.ok(/"ok":true/.test(c), 'genel sonuç görünür: ' + c.slice(0, 200));
    assert.ok(!/MAIL-GITTI|gizli_db|GIZL|7 kayıt/.test(c), 'yetkisiz kişi ayrıntı göremez, mail yollatamaz');
  }
  const k = cagir('kurucu');
  assert.ok(/MAIL-GITTI/.test(k) && /gizli_db/.test(k), 'kurucu ayrıntıyı görür ve deneme maili yollar');
  console.log('  ✓ 4) teşhis ayrıntıları ve deneme e-postası yalnız kurucuya');
}

(async () => {
  try { yoncu(); await trafik(); console.log('OK kimlik trafiği ve dışarıya kapalı bilgiler'); process.exit(0); }
  catch (e) { console.error('KİMLİK/GİZLİLİK HATASI:', e); process.exit(1); }
})();
