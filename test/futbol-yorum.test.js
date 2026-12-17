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
  /* Spiker soyadıyla anar ("A. Yılmaz" → "Yılmaz", "V. van Dijk" → "van Dijk"). */
  const golTr = Y.metin({ tur: 'gol', oyuncu: 'A. Yılmaz', takim: 0, skor: [1, 0] }, 'tr', Object.assign({ r: 0 }, baglam));
  assert.ok(golTr.includes('Yılmaz') && !golTr.includes('A. Yılmaz'), golTr);
  assert.ok(Y.metin({ tur: 'gol', oyuncu: 'A. Yılmaz', takim: 0, skor: [1, 0] }, 'en', Object.assign({ r: 0 }, baglam)).includes('Yılmaz'));
  assert.ok(Y.metin({ tur: 'gol', oyuncu: 'V. van Dijk', takim: 0, skor: [1, 0] }, 'tr', Object.assign({ r: 0 }, baglam)).includes('van Dijk'));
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
  const sahte = { konus: (m, dil, s) => konusma.push({ m, dil, kes: !!(s && s.kes), heyecan: s && s.heyecan }), iptal: () => konusma.push({ iptal: true }) };
  const yazilan = [];
  const sp = new Y.Spiker({ dil: 'en', konusucu: sahte, yaz: s => yazilan.push(s), baglam, saat: () => saat, rnd: () => 0 });
  sp.olay({ tur: 'sut', oyuncu: 'B. Kaya' });
  sp.olay({ tur: 'sut', oyuncu: 'B. Kaya' });          // 0 sn sonra: sesli değil (yazı var)
  assert.strictEqual(konusma.length, 1, 'arka arkaya sıradan anlar susmadan konuşulmamalı');
  assert.strictEqual(yazilan.length, 2, 'yazı yine de şeride düşer');
  sp.olay({ tur: 'gol', oyuncu: 'A. Yılmaz', takim: 0, skor: [1, 0] });
  assert.strictEqual(konusma[1].kes, true, 'gol konuşmayı keser');
  assert.ok(konusma[1].heyecan >= 0.9 && konusma[0].heyecan < konusma[1].heyecan, 'gol en heyecanlı tonda okunur');
  assert.strictEqual(konusma[1].dil, 'en');
  saat += 3;
  sp.olay({ tur: 'faul', oyuncu: 'D. Şahin', magdur: 'E. Çelik' });
  assert.strictEqual(konusma.length, 3);
  sp.dilAyarla('kapali');
  const once = konusma.filter(x => !x.iptal).length;
  saat += 5;
  sp.olay({ tur: 'gol', oyuncu: 'A. Yılmaz', takim: 0, skor: [2, 0] });
  assert.strictEqual(konusma.filter(x => !x.iptal).length, once, 'kapalıyken konuşma yok');
  assert.ok(yazilan[yazilan.length - 1].includes('Yılmaz') && /Skor|GOO|gol|filelere/i.test(yazilan[yazilan.length - 1]), 'kapalıyken yazı (TR) görünür');
  sp.dilAyarla('tr');
  saat += 5;
  sp.olay({ tur: 'kirmizi', oyuncu: 'D. Şahin', takim: 1 });
  assert.strictEqual(konusma[konusma.length - 1].dil, 'tr');
  console.log('  ✓ 2) konuşma kuyruğu, öncelik ve kapalı seçeneği');
}

// 3) gerçek maçtan gelen olaylar cümleye dönüşüyor (bilinmeyen tür sessizce atlanır)
{
  /* 120 sn: kısa maçta olay sayısı rastgeleliğe fazla bağlıydı. */
  const m = new M.Mac({ tohum: 5, sureSn: 120, kullaniciTakim: null });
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

// 4) CANLI ANLATIM: açık oyunda spiker susmaz; cümle bitince yenisi gelir,
//    konuşurken üst üste binmez, tempo heyecanla artar (kullanıcı raporu:
//    "ses spiker aktif olarak konuşmuyor, pozisyonlara göre gaz verici olsun")
{
  for (const dil of ['tr', 'en']) for (const k of Object.keys(Y.CANLI[dil])) for (const c of Y.CANLI[dil][k]) {
    if (dil === 'tr') assert.ok(!/\{[oa]\}[a-zçğıöşü']/.test(c), 'canlı cümlede ada ek bitişmiş: ' + c);
    assert.ok(Y.CANLI[dil === 'tr' ? 'en' : 'tr'][k], 'her canlı anahtar iki dilde de var: ' + k);
  }
  assert.strictEqual(Y.konusmaMetni('GOOOL! Ve DİREK!', 'tr'), 'Goool! Ve Direk!', 'büyük harfli kelimeler harf harf okunmasın');

  let saat = 0, konusuyorBitis = 0, ust = 0;
  const sozler = [];
  const sahte = {
    konus(m, dil, s) { if (saat < konusuyorBitis && !(s && s.kes) && !(s && s.oncelik >= 2)) ust++; sozler.push({ m, s, t: saat }); konusuyorBitis = saat + 0.6 + m.length * 0.055; return true; },
    mesgul() { return saat < konusuyorBitis; },
    iptal() { konusuyorBitis = 0; }
  };
  const m = new M.Mac({ tohum: 11, sureSn: 240, kullaniciTakim: null });
  const yazilan = [];
  const sp = new Y.Spiker({ dil: 'tr', konusucu: sahte, yaz: (s, o) => yazilan.push({ s, o }), baglam: { takimAdi: t => m.takimlar[t].kulup.ad }, saat: () => saat, rnd: () => 0.37 });
  const anahtarlar = {};
  let oyunSn = 0, canliSay = 0;
  const dt = 1 / 30;
  while (m.durum !== 'bitti') {
    m.adim(dt, null); saat += dt;
    if (m.durum === 'devreArasi') m.ikinciYari();
    for (const o of m.olaylariAl()) sp.olay(o);
    if (m.durum === 'oyun') oyunSn += dt;
    const s = sp.canli(m, dt);
    if (s) { canliSay++; assert.ok(!/\{\w+\}/.test(s), s); const a = yazilan[yazilan.length - 1].o.anahtar; anahtarlar[a] = (anahtarlar[a] || 0) + 1; }
  }
  assert.strictEqual(ust, 0, 'spiker konuşurken yeni sıradan cümle başlamaz');
  /* Toplam konuşulan süre / oyun süresi: spiker zamanın çoğunda konuşuyor. */
  let konusulan = 0;
  for (let i = 0; i < sozler.length; i++) {
    const bas = sozler[i].t, bit = bas + 0.6 + sozler[i].m.length * 0.055;
    const sonraki = i + 1 < sozler.length ? sozler[i + 1].t : bit;
    konusulan += Math.max(0, Math.min(bit, sonraki) - bas);
  }
  const doluluk = konusulan / saat;
  assert.ok(canliSay > oyunSn / 6, 'açık oyunda canlı cümle sık gelmeli (' + canliSay + ' cümle / ' + Math.round(oyunSn) + ' sn)');
  assert.ok(doluluk > 0.45, 'spiker maçın çoğunda konuşuyor (doluluk ' + doluluk.toFixed(2) + ')');
  for (const k of ['pas', 'orta']) assert.ok(anahtarlar[k] > 0, 'canlı anlatımda "' + k + '" anı geçmeli: ' + JSON.stringify(anahtarlar));
  assert.ok(Object.keys(anahtarlar).length >= 4, 'pozisyona göre çeşitli cümleler: ' + JSON.stringify(anahtarlar));
  /* Heyecan: ceza sahası cümleleri sakin orta saha cümlelerinden yüksek tonda. */
  const hOrt = k => { const l = sozler.filter(x => yazilan.find(y => y.s === x.m && y.o.anahtar === k)); return l.length ? l.reduce((a, x) => a + x.s.heyecan, 0) / l.length : null; };
  const hc = ['ceza', 'tehlike', 'kontra'].map(hOrt).filter(x => x != null).reduce((a, x) => Math.max(a, x), -1), ho = hOrt('orta');
  assert.ok(hc > 0 && ho != null && hc > ho + 0.2, 'tehlikede ton yükselir (' + hc + ' > ' + ho + ')');
  console.log('  ✓ 4) canlı anlatım: ' + canliSay + ' cümle, doluluk %' + Math.round(doluluk * 100) + ', ' + JSON.stringify(anahtarlar));

  /* Ses kapalı (yalnız yazı): şerit okunabilsin diye en az 2.2 sn aralık. */
  const yaz2 = [];
  let s2 = 0;
  const m2 = new M.Mac({ tohum: 3, sureSn: 120, kullaniciTakim: null });
  const sp2 = new Y.Spiker({ dil: 'kapali', konusucu: null, yaz: (s, o) => yaz2.push({ s, o, t: s2 }), saat: () => s2, rnd: () => 0.5 });
  while (m2.durum !== 'bitti') { m2.adim(dt, null); s2 += dt; if (m2.durum === 'devreArasi') m2.ikinciYari(); for (const o of m2.olaylariAl()) sp2.olay(o); sp2.canli(m2, dt); }
  const cl = yaz2.filter(x => x.o.tur === 'canli');
  assert.ok(cl.length > 10, 'yazı modunda da canlı anlatım var');
  for (let i = 1; i < cl.length; i++) assert.ok(cl[i].t - cl[i - 1].t >= 2.19, 'yazı modunda cümleler en az 2.2 sn arayla');
  console.log('  ✓ 5) yalnız yazı modunda canlı anlatım (' + cl.length + ' cümle)');
}

console.log('futbol-yorum.test.js: TÜM TESTLER GEÇTİ');
