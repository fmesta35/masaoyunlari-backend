#!/usr/bin/env node
'use strict';
/* ============================================================================
 * ÇEVİK KUVVET — site dosyasını üretir
 * ============================================================================
 * Kaynak: tools/oyun-kaynaklari/cevikkuvvet/oyun.html (tek başına da açılıp
 * oynanabilen oyun). Site sürümü (assets/oyunlar/tek-cevikkuvvet.html) bu
 * kaynağın, diğer tek kişilik oyunlarla AYNI site köprüleriyle sarılmış hâlidir:
 *   · kopru-bas.html → ses anahtarı + TEK-KOPRU-BAS (izleyici için kare yakalama)
 *                       + uzun basmada seçim/kopyala menüsünü engelleyen kilit
 *   · kopru-son.html → TEK-KOPRU-SON (özet: skor/bölüm/durum → masa izleyicileri)
 *
 *   node tools/cevikkuvvet-derle.js            → dosyayı yazar
 *   node tools/cevikkuvvet-derle.js --denetle  → yalnız güncel mi diye bakar (test)
 * ========================================================================= */
const fs = require('fs');
const path = require('path');

const KOK = path.join(__dirname, '..');
const KAYNAK = path.join(KOK, 'tools', 'oyun-kaynaklari', 'cevikkuvvet');
const HEDEF = path.join(KOK, 'assets', 'oyunlar', 'tek-cevikkuvvet.html');

function uret() {
  const oyun = fs.readFileSync(path.join(KAYNAK, 'oyun.html'), 'utf8');
  const bas = fs.readFileSync(path.join(KAYNAK, 'kopru-bas.html'), 'utf8');
  const son = fs.readFileSync(path.join(KAYNAK, 'kopru-son.html'), 'utf8');
  const META = '<meta charset="UTF-8">\n';
  if (oyun.indexOf(META) === -1 || oyun.lastIndexOf('</body>') === -1) throw new Error('oyun.html beklenen iskelette değil');
  let s = oyun.replace(META, META + bas);
  const i = s.lastIndexOf('</body>');
  s = s.slice(0, i) + son + s.slice(i);
  return s;
}

if (require.main === module) {
  const s = uret();
  if (process.argv.includes('--denetle')) {
    const mevcut = fs.existsSync(HEDEF) ? fs.readFileSync(HEDEF, 'utf8') : '';
    if (mevcut !== s) { console.error('tek-cevikkuvvet.html güncel değil — node tools/cevikkuvvet-derle.js çalıştırın'); process.exit(1); }
    console.log('tek-cevikkuvvet.html güncel');
  } else {
    fs.writeFileSync(HEDEF, s);
    console.log('yazıldı:', path.relative(KOK, HEDEF), s.length, 'bayt');
  }
}
module.exports = { uret, HEDEF };
