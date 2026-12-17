#!/usr/bin/env node
'use strict';
/* ============================================================================
 * FUTBOL 3D — site dosyasını üretir (assets/oyunlar/tek-futbol.html)
 * ============================================================================
 * Kaynak: tools/oyun-kaynaklari/futbol/
 *   oyun.html  → iskelet + arayüz (yer tutucular: PARCALAR listesi)
 *   ligler.js  → gerçek lig takımları, kadroları, puan durumu (veri)
 *   motor.js   → maç motoru (Node testleri de bunu kullanır)
 *   tuslar.js  → atanabilir klavye komutları
 *   hesap.js   → "Takımını Oluştur" kayıtları ve tuşlar: üye hesabı / tarayıcı
 *   tus-duzenleyici.js → Kontroller'deki tuş atama düzenleyicisi
 *   takim-kur.js → "Takımını Oluştur" ekranı
 *   yorum.js   → spiker (TR/EN)
 *   tribun.js  → stadyum atmosferi: davul, trampet, alkış, korna, ıslık, adla tezahürat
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
/* oyun.html'deki yer tutucular → kaynak dosyalar (sıra = yüklenme sırası
   oyun.html'de; burada yalnız eşleme). [ad, dosya, ES modülü mü] */
const PARCALAR = [
  ['LIGLER', 'ligler.js', false],
  ['MOTOR', 'motor.js', false],
  ['TUSLAR', 'tuslar.js', false],
  ['HESAP', 'hesap.js', false],
  ['TUSDUZ', 'tus-duzenleyici.js', false],
  ['TAKIMKUR', 'takim-kur.js', false],
  ['YORUM', 'yorum.js', false],
  ['TRIBUN', 'tribun.js', false],
  ['SAHNE', 'sahne.js', true]
];
/* Satır içi betikte "</script" dizgesi betiği erken kapatmasın. */
function guvenli(js) { return js.replace(/<\/script/gi, '<\\/script'); }

function uret() {
  let s = oku('oyun.html');
  for (const [ad, dosya, modul] of PARCALAR) {
    const yer = '<script' + (modul ? ' type="module"' : '') + '>/*' + ad + '*/</script>';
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
