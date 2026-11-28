#!/usr/bin/env node
'use strict';
/* ============================================================================
 * FUTBOL 3D — site dosyasını üretir (assets/oyunlar/tek-futbol.html)
 * ============================================================================
 * Kaynak: tools/oyun-kaynaklari/futbol/
 *   oyun.html  → iskelet + arayüz (yer tutucular: MOTOR, YORUM, SAHNE)
 *   motor.js   → maç motoru (Node testleri de bunu kullanır)
 *   yorum.js   → spiker (TR/EN)
 *   sahne.js   → three.js sahnesi (ES modülü)
 *   kopru-bas.html / kopru-son.html → diğer tek kişilik oyunlarla aynı site köprüsü
 * Modeller: assets/oyunlar/futbol/oyuncu.glb, agac.glb (OKUBENI.md).
 *
 *   node tools/futbol-derle.js            → dosyayı yazar
 *   node tools/futbol-derle.js --denetle  → yalnız güncel mi diye bakar (test)
 * ========================================================================= */
const fs = require('fs');
const path = require('path');

const KOK = path.join(__dirname, '..');
const KAYNAK = path.join(KOK, 'tools', 'oyun-kaynaklari', 'futbol');
const HEDEF = path.join(KOK, 'assets', 'oyunlar', 'tek-futbol.html');

function oku(ad) { return fs.readFileSync(path.join(KAYNAK, ad), 'utf8'); }
/* Satır içi betikte "</script" dizgesi betiği erken kapatmasın. */
function guvenli(js) { return js.replace(/<\/script/gi, '<\\/script'); }

function uret() {
  let s = oku('oyun.html');
  const yerler = { '<script>/*MOTOR*/</script>': ['motor.js', false], '<script>/*YORUM*/</script>': ['yorum.js', false], '<script type="module">/*SAHNE*/</script>': ['sahne.js', true] };
  for (const [yer, [dosya, modul]] of Object.entries(yerler)) {
    if (s.indexOf(yer) === -1) throw new Error('oyun.html içinde yer tutucu yok: ' + yer);
    s = s.replace(yer, () => '<script' + (modul ? ' type="module"' : '') + '>\n' + guvenli(oku(dosya)) + '\n</script>');
  }
  const META = '<meta charset="UTF-8">\n';
  if (s.indexOf(META) === -1 || s.lastIndexOf('</body>') === -1) throw new Error('oyun.html beklenen iskelette değil');
  s = s.replace(META, () => META + oku('kopru-bas.html'));
  const i = s.lastIndexOf('</body>');
  return s.slice(0, i) + oku('kopru-son.html') + s.slice(i);
}

if (require.main === module) {
  const s = uret();
  if (process.argv.includes('--denetle')) {
    const mevcut = fs.existsSync(HEDEF) ? fs.readFileSync(HEDEF, 'utf8') : '';
    if (mevcut !== s) { console.error('tek-futbol.html güncel değil — node tools/futbol-derle.js çalıştırın'); process.exit(1); }
    console.log('tek-futbol.html güncel');
  } else {
    fs.writeFileSync(HEDEF, s);
    console.log('yazıldı:', path.relative(KOK, HEDEF), s.length, 'bayt');
  }
}
module.exports = { uret, HEDEF };
