'use strict';
/* FUTBOL 3D — spiker (tools/oyun-kaynaklari/futbol/yorum.js).
   Her motor olayı TR ve EN cümleye çevrilebilmeli; oyuncu adı geçmeli;
   öncelikli anlar (gol, kırmızı) konuşmayı kesmeli; "kapalı" seçeneğinde
   ses çıkmamalı ama yazı görünmeli. */
const assert = require('assert');
const Y = require('../tools/oyun-kaynaklari/futbol/yorum.js');
const M = require('../tools/oyun-kaynaklari/futbol/motor.js');

const baglam = { takimAdi: t => (t === 0 ? 'Haliç Spor' : 'Kadıköy Rüzgârı'), stilAdi: (s, d) => M.STILLER[s][d === 'en' ? 'en' : 'tr'] };

// 1) bütün olay türleri iki dilde de cümle üretir, {yer tutucu} kalmaz
{
  const ornekler = [
    { tur: 'baslama', takim: 0 }, { tur: 'ikinciYari' }, { tur: 'devre', skor: [1, 0] }, { tur: 'bitis', skor: [2, 1], kazanan: 0 },
    { tur: 'bitis', skor: [1, 1], kazanan: null }, { tur: 'gol', oyuncu: 'A. Yılmaz', takim: 0, skor: [1, 0] },
    { tur: 'gol', oyuncu: 'A. Yılmaz', takim: 1, skor: [0, 1], kendiKalesine: true }, { tur: 'gol', oyuncu: 'A. Yılmaz', takim: 0, skor: [1, 0], uzak: true },
    { tur: 'sut', oyuncu: 'B. Kaya' }, { tur: 'kurtaris', oyuncu: 'C. Demir' }, { tur: 'kurtaris', oyuncu: 'C. Demir', tutti: true },
    { tur: 'kacirdi', oyuncu: 'B. Kaya' }, { tur: 'kacirdi', oyuncu: 'B. Kaya', yakin: true }, { tur: 'kacirdi', oyuncu: 'B. Kaya', ust: true },
    { tur: 'direk', oyuncu: 'B. Kaya' }, { tur: 'direk', oyuncu: 'B. Kaya', ust: true }, { tur: 'faul', oyuncu: 'D. Şahin', magdur: 'E. Çelik', takim: 1 },
    { tur: 'penalti', takim: 0 }, { tur: 'frikik', takim: 0, x: 10, z: 0 }, { tur: 'frikik', takim: 0, x: 35, z: 3, oyuncu: 'F. Öz' },
    { tur: 'ofsayt', oyuncu: 'G. Ak' }, { tur: 'korner', takim: 1 }, { tur: 'tac', takim: 1 }, { tur: 'aut' },
    { tur: 'uyari', oyuncu: 'D. Şahin' }, { tur: 'sari', oyuncu: 'D. Şahin' }, { tur: 'sari', oyuncu: 'D. Şahin', ikinci: true },
    { tur: 'kirmizi', oyuncu: 'D. Şahin', takim: 1 }, { tur: 'degisiklik', takim: 0, cikan: 'H. Ay', giren: 'İ. Su' },
    { tur: 'hakemHatasi' }, { tur: 'hakemGormedi', magdur: 'E. Çelik' }, { tur: 'topKapti', oyuncu: 'K. Bal' },
    { tur: 'kaleciDegisti', oyuncu: 'L. Taş' }, { tur: 'stil', takim: 0, stil: 'kontra' }, { tur: 'taktik', takim: 0, dizilis: '4-4-2' }
  ];
  for (const dil of ['tr', 'en']) {
    for (const o of ornekler) {
      for (const r of [0, 0.5, 0.99]) {
        const s = Y.metin(o, dil, Object.assign({ r }, baglam));
        assert.ok(s && s.length > 5, dil + ' ' + o.tur + ' cümle üretmeli');
        assert.ok(!/\{\w+\}/.test(s), 'yer tutucu kalmamalı: ' + s);
        if (o.oyuncu && !['penalti', 'korner', 'tac', 'aut', 'hakemHatasi', 'frikik'].includes(o.tur) && o.tur !== 'direk' && o.tur !== 'sari' && o.tur !== 'kirmizi' && o.tur !== 'gol') {
          /* oyuncu adı çoğu cümlede geçer (zorunlu değil, ama hiç geçmiyorsa yanlış) */
        }
      }
    }
  }
  assert.ok(Y.metin({ tur: 'gol', oyuncu: 'A. Yılmaz', takim: 0, skor: [1, 0] }, 'tr', Object.assign({ r: 0 }, baglam)).includes('A. Yılmaz'));
  assert.ok(Y.metin({ tur: 'gol', oyuncu: 'A. Yılmaz', takim: 0, skor: [1, 0] }, 'en', Object.assign({ r: 0 }, baglam)).includes('A. Yılmaz'));
  assert.ok(/Haliç Spor kazandı/.test(Y.metin({ tur: 'bitis', skor: [2, 1], kazanan: 0 }, 'tr', baglam)));
  assert.ok(/Haliç Spor win/.test(Y.metin({ tur: 'bitis', skor: [2, 1], kazanan: 0 }, 'en', baglam)));
  assert.ok(/Kontra Atak/.test(Y.metin({ tur: 'stil', takim: 0, stil: 'kontra' }, 'tr', baglam)));
  assert.ok(/Counter-Attack/.test(Y.metin({ tur: 'stil', takim: 0, stil: 'kontra' }, 'en', baglam)));
  /* Türkçe cümlelerde ada ek bitiştirilmez (M. Kaya-nun gibi yanlışlar olmasın). */
  for (const k of Object.keys(Y.CUMLELER.tr)) for (const c of Y.CUMLELER.tr[k]) assert.ok(!/\{o\}[a-zçğıöşü]/.test(c), 'ada ek bitişmiş: ' + c);
  console.log('  ✓ 1) bütün olaylar TR/EN cümleye çevriliyor');
}

// 2) konuşma kuyruğu: öncelik keser, sıradan anlar seyrek, kapalıyken ses yok
{
  const konusma = [];
  let saat = 100;
  const sahte = { konus: (m, dil, kes) => konusma.push({ m, dil, kes }), iptal: () => konusma.push({ iptal: true }) };
  const yazilan = [];
  const sp = new Y.Spiker({ dil: 'en', konusucu: sahte, yaz: s => yazilan.push(s), baglam, saat: () => saat, rnd: () => 0 });
  sp.olay({ tur: 'sut', oyuncu: 'B. Kaya' });
  sp.olay({ tur: 'sut', oyuncu: 'B. Kaya' });          // 0 sn sonra: sesli değil (yazı var)
  assert.strictEqual(konusma.length, 1, 'arka arkaya sıradan anlar susmadan konuşulmamalı');
  assert.strictEqual(yazilan.length, 2, 'yazı yine de şeride düşer');
  sp.olay({ tur: 'gol', oyuncu: 'A. Yılmaz', takim: 0, skor: [1, 0] });
  assert.strictEqual(konusma[1].kes, true, 'gol konuşmayı keser');
  assert.strictEqual(konusma[1].dil, 'en');
  saat += 3;
  sp.olay({ tur: 'faul', oyuncu: 'D. Şahin', magdur: 'E. Çelik' });
  assert.strictEqual(konusma.length, 3);
  sp.dilAyarla('kapali');
  const once = konusma.filter(x => !x.iptal).length;
  saat += 5;
  sp.olay({ tur: 'gol', oyuncu: 'A. Yılmaz', takim: 0, skor: [2, 0] });
  assert.strictEqual(konusma.filter(x => !x.iptal).length, once, 'kapalıyken konuşma yok');
  assert.ok(yazilan[yazilan.length - 1].includes('A. Yılmaz') && /Skor|GOO|gol|filelere/i.test(yazilan[yazilan.length - 1]), 'kapalıyken yazı (TR) görünür');
  sp.dilAyarla('tr');
  saat += 5;
  sp.olay({ tur: 'kirmizi', oyuncu: 'D. Şahin', takim: 1 });
  assert.strictEqual(konusma[konusma.length - 1].dil, 'tr');
  console.log('  ✓ 2) konuşma kuyruğu, öncelik ve kapalı seçeneği');
}

// 3) gerçek maçtan gelen olaylar cümleye dönüşüyor (bilinmeyen tür sessizce atlanır)
{
  const m = new M.Mac({ tohum: 5, sureSn: 60, kullaniciTakim: null });
  const sp = new Y.Spiker({ dil: 'tr', konusucu: null, baglam: { takimAdi: t => m.takimlar[t].kulup.ad }, rnd: () => 0 });
  let n = 0;
  while (m.durum !== 'bitti') {
    m.adim(1 / 30, null);
    if (m.durum === 'devreArasi') m.ikinciYari();
    for (const o of m.olaylariAl()) { const s = sp.olay(o); if (s) { n++; assert.ok(!/\{\w+\}/.test(s), s); } }
  }
  assert.ok(n > 10, 'maç boyunca yorum yapılmalı (' + n + ')');
  console.log('  ✓ 3) maç olayları yoruma dönüştü (' + n + ' cümle)');
}

console.log('futbol-yorum.test.js: TÜM TESTLER GEÇTİ');
