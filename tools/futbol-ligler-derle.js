#!/usr/bin/env node
'use strict';
/* ============================================================================
 * FUTBOL 3D — gerçek lig verisini üretir (tools/oyun-kaynaklari/futbol/ligler.js)
 * ============================================================================
 * Kaynak: tools/oyun-kaynaklari/futbol/lig-verisi/<lig>.txt (elle derlenen,
 * insan okur biçim). Her dosya:
 *   # <Lig adı> | <ülke> | kademe <n> | puan durumu: <tarih> | kadrolar: <kaynak>
 *   @<sıra>|<kulüp>|<kısa>|<forma rengi>|<ikinci renk>|<oynanan>|<puan>
 *   <no>|<ad soyad>|<GK|DF|MF|FW>;<no>|…            (bir satır, ';' ayraçlı)
 *   Adın başındaki '*' kulübün kilit (as) oyuncusunu işaretler.
 * Kulübün GÜCÜ puan durumundan hesaplanır: ligin taban gücü (aşağıda) ±
 * maç başı puanın ligdeki yeri. Diziliş ve oyun stili de güce göre seçilir.
 *
 *   node tools/futbol-ligler-derle.js            → ligler.js'i yazar
 *   node tools/futbol-ligler-derle.js --denetle  → yalnız güncel mi diye bakar
 * ========================================================================= */
const fs = require('fs');
const path = require('path');

const KAYNAK = path.join(__dirname, 'oyun-kaynaklari', 'futbol');
const VERI = path.join(KAYNAK, 'lig-verisi');
const HEDEF = path.join(KAYNAK, 'ligler.js');

/* Ligler, menüdeki sırasıyla. taban: ligin ortalama kulüp gücü. */
const LIGLER = [
  { id: 'tur1', taban: 73 },
  { id: 'tur2', taban: 66 },
  { id: 'eng1', taban: 80 },
  { id: 'esp1', taban: 79 },
  { id: 'ita1', taban: 78 },
  { id: 'ger1', taban: 78 },
  { id: 'fra1', taban: 76 }
];
const MEVKI = new Set(['GK', 'DF', 'MF', 'FW']);
const RENK = /^#[0-9a-f]{6}$/i;

function basligiCoz(satir, dosya) {
  const p = satir.replace(/^#\s*/, '').split('|').map(s => s.trim());
  const kademe = Number((p[2] || '').replace(/\D/g, ''));
  if (p.length < 5 || !kademe) throw new Error(dosya + ': başlık satırı eksik');
  return { ad: p[0], ulke: p[1], kademe, tarih: p[3].replace(/^puan durumu:\s*/, ''), kaynak: p[4].replace(/^kadrolar:\s*/, '') };
}

function kulupCoz(satir, dosya) {
  const p = satir.slice(1).split('|').map(s => s.trim());
  const [sira, ad, kisa, renk1, renk2, oyn, puan] = p;
  if (p.length !== 7 || !ad || !kisa || !RENK.test(renk1) || !RENK.test(renk2)) throw new Error(dosya + ': kulüp satırı hatalı → ' + satir);
  return { sira: Number(sira), ad, kisa, renk: [renk1.toLowerCase(), renk2.toLowerCase()], oyn: Number(oyn), puan: Number(puan) };
}

function kadroCoz(satir, kulup, dosya) {
  const oyuncular = satir.split(';').map(s => s.trim()).filter(Boolean).map(s => {
    const [no, ad, mevki] = s.split('|').map(x => (x || '').trim());
    if (!ad || !MEVKI.has(mevki)) throw new Error(dosya + ' / ' + kulup.ad + ': oyuncu hatalı → ' + s);
    return (Number(no) || 0) + '|' + ad + '|' + mevki;
  });
  const say = m => oyuncular.filter(o => o.endsWith('|' + m)).length;
  if (oyuncular.length < 16 || say('GK') < 1 || say('DF') < 4 || say('MF') < 3 || say('FW') < 1) {
    throw new Error(dosya + ' / ' + kulup.ad + ': kadro yetersiz (en az 16 oyuncu, 1 KL, 4 DF, 3 MF, 1 FW)');
  }
  return oyuncular.join(';');
}

/* Güç: maç başı puanın ligdeki yeri (0…1) → taban −4 … taban +6. */
function gucHesapla(kulupler, taban) {
  const mbp = kulupler.map(k => k.oyn ? k.puan / k.oyn : 0);
  const en = Math.min(...mbp), ust = Math.max(...mbp);
  kulupler.forEach((k, i) => {
    const yer = ust > en ? (mbp[i] - en) / (ust - en) : 0.5;
    k.guc = Math.max(55, Math.min(92, Math.round(taban - 4 + yer * 10)));
  });
}

/* Güçlü takım topa sahip olur ve önde basar; zayıf takım derin oynar. */
function dizilisVeStil(sira, adet) {
  const oran = sira / adet;
  if (oran <= 0.2) return { dizilis: sira % 2 ? '4-3-3' : '4-2-3-1', stil: sira % 3 === 0 ? 'yuksekPres' : 'topKontrol' };
  if (oran <= 0.55) return { dizilis: ['4-2-3-1', '4-3-3', '4-4-2', '3-4-3'][sira % 4], stil: 'dengeli' };
  if (oran <= 0.8) return { dizilis: ['4-4-2', '4-1-4-1', '3-5-2'][sira % 3], stil: 'kontra' };
  return { dizilis: ['5-3-2', '4-5-1', '5-4-1'][sira % 3], stil: sira % 2 ? 'tamSavunma' : 'kontra' };
}

function ligOku(lig) {
  const dosya = lig.id + '.txt';
  const satirlar = fs.readFileSync(path.join(VERI, dosya), 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const baslik = basligiCoz(satirlar[0], dosya);
  const kulupler = [];
  for (let i = 1; i < satirlar.length; i++) {
    if (!satirlar[i].startsWith('@')) throw new Error(dosya + ': kulüp satırı bekleniyordu → ' + satirlar[i].slice(0, 40));
    const k = kulupCoz(satirlar[i], dosya);
    k.kadro = kadroCoz(satirlar[++i] || '', k, dosya);
    kulupler.push(k);
  }
  kulupler.sort((a, b) => a.sira - b.sira);
  gucHesapla(kulupler, lig.taban);
  kulupler.forEach(k => Object.assign(k, dizilisVeStil(k.sira, kulupler.length)));
  return Object.assign({ id: lig.id }, baslik, { kulupler });
}

function uret() {
  const ligler = LIGLER.map(ligOku);
  const veri = { guncel: '2026-12-14', ligler };
  return '/* FUTBOL 3D — gerçek ligler: kulüpler, kadrolar, puan durumu ve güç.\n' +
    '   OTOMATİK ÜRETİLİR: tools/futbol-ligler-derle.js (kaynak: lig-verisi/*.txt).\n' +
    '   Elle değiştirmeyin; lig-verisi/ altındaki dosyayı düzeltip yeniden derleyin.\n' +
    '   Kadro biçimi: "no|ad soyad|GK/DF/MF/FW;…" (* = kilit oyuncu) */\n' +
    '(function (kok) {\n  \'use strict\';\n  const L = ' + JSON.stringify(veri) + ';\n' +
    '  if (typeof module !== \'undefined\' && module.exports) module.exports = L;\n' +
    '  if (kok) kok.FutbolLigler = L;\n' +
    '})(typeof window !== \'undefined\' ? window : null);\n';
}

if (require.main === module) {
  const yeni = uret();
  if (process.argv.includes('--denetle')) {
    const eski = fs.existsSync(HEDEF) ? fs.readFileSync(HEDEF, 'utf8') : '';
    if (eski !== yeni) { console.error('ligler.js güncel değil: node tools/futbol-ligler-derle.js'); process.exit(1); }
    console.log('ligler.js güncel');
  } else {
    fs.writeFileSync(HEDEF, yeni);
    const L = require(HEDEF);
    console.log('ligler.js yazıldı: ' + L.ligler.map(l => l.id + ' ' + l.kulupler.length).join(', ') + ' · ' + Math.round(yeni.length / 1024) + ' KB');
  }
}
module.exports = { uret };
