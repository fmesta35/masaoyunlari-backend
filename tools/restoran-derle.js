#!/usr/bin/env node
'use strict';
/* ============================================================================
 * RESTAURANT RUSH 3D — site dosyasını üretir
 * ============================================================================
 * Kaynak: tools/oyun-kaynaklari/restoran/oyun.html — oyunun kendi deposunda
 * (React + three.js, Desktop\Asil\Web\Diner Dash) `bash build.sh` ile üretilen
 * tek dosyalık sürüm; tek başına da açılıp oynanır. Site sürümü
 * (assets/oyunlar/tek-restoran.html) bu dosyanın diğer tek kişilik oyunlarla
 * AYNI site köprüleriyle sarılmış hâlidir:
 *   · kopru-bas.html → ses anahtarı + TEK-KOPRU-BAS (izleyici için kare yakalama)
 *                       + uzun basmada seçim/kopyala menüsünü engelleyen kilit
 *   · kopru-son.html → TEK-KOPRU-SON (özet: window.__rrOzet → masa izleyicileri)
 *
 *   node tools/restoran-derle.js            → dosyayı yazar
 *   node tools/restoran-derle.js --denetle  → yalnız güncel mi diye bakar (test)
 * ========================================================================= */
const fs = require('fs');
const path = require('path');

const KOK = path.join(__dirname, '..');
const KAYNAK = path.join(KOK, 'tools', 'oyun-kaynaklari', 'restoran');
const HEDEF = path.join(KOK, 'assets', 'oyunlar', 'tek-restoran.html');

function uret() {
  const oyun = fs.readFileSync(path.join(KAYNAK, 'oyun.html'), 'utf8');
  const bas = fs.readFileSync(path.join(KAYNAK, 'kopru-bas.html'), 'utf8');
  const son = fs.readFileSync(path.join(KAYNAK, 'kopru-son.html'), 'utf8');
  const m = /<meta charset="utf-8">\n?/i.exec(oyun);
  if (!m || oyun.lastIndexOf('</body>') === -1) throw new Error('oyun.html beklenen iskelette değil');
  const at = m.index + m[0].length;
  let s = oyun.slice(0, at) + (m[0].endsWith('\n') ? '' : '\n') + bas + oyun.slice(at);
  const i = s.lastIndexOf('</body>');
  s = s.slice(0, i) + son + s.slice(i);
  return s;
}

if (require.main === module) {
  const s = uret();
  if (process.argv.includes('--denetle')) {
    const mevcut = fs.existsSync(HEDEF) ? fs.readFileSync(HEDEF, 'utf8') : '';
    if (mevcut !== s) { console.error('tek-restoran.html güncel değil — node tools/restoran-derle.js çalıştırın'); process.exit(1); }
    console.log('tek-restoran.html güncel');
  } else {
    fs.writeFileSync(HEDEF, s);
    console.log('yazıldı:', path.relative(KOK, HEDEF), s.length, 'bayt');
  }
}
module.exports = { uret, HEDEF };
