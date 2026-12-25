'use strict';
/* TDK CANLI DOĞRULAMA — modül testi (TDK taklit edilir; ağa çıkılmaz).
   Kurallar: madde başı eşleşmesi (şapka farkı yok sayılır), özel ad ve
   kısaltma/simge reddi, 30 günlük "yok" önbelleği, hız sınırı, zaman aşımı,
   devre kesici, sonra-yeniden-dene kuyruğu, gece denetimi ve "kalsın". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tdk = require('../tdk-dogrula');

/* Gerçek TDK cevaplarından kısaltılmış örnekler (28.11 tarayıcıyla bakıldı). */
const CEVAP = {
  kelime: [{ madde: 'kelime', ozel_mi: '0', anlamlarListe: [{ anlam: 'Bir veya birkaç heceden oluşan…', ozelliklerListe: [{ tam_adi: 'isim' }] }] }],
  ankara: [{ madde: 'Ankara', ozel_mi: '1', anlamlarListe: [{ anlam: 'Türkiye\'nin başkenti' }] }],
  hala: [{ madde: 'hala', ozel_mi: '0', anlamlarListe: [{ anlam: 'Babanın kız kardeşi' }] },
         { madde: 'hâlâ', ozel_mi: '0', anlamlarListe: [{ anlam: 'Şimdiye kadar' }] }],
  kar: [{ madde: 'kâr', ozel_mi: '0', anlamlarListe: [{ anlam: 'Kazanç' }] }],
  kg: [{ madde: 'kg', ozel_mi: '0', anlamlarListe: [{ anlam: 'Kilogram kısaltması', ozelliklerListe: [{ tam_adi: 'kısaltma' }] }] }],
  fe: [{ madde: 'Fe', ozel_mi: '0', anlamlarListe: [{ anlam: 'Demir elementinin simgesi.' }] }],
  'göz': [{ madde: 'göz', ozel_mi: '0', anlamlarListe: [{ anlam: 'Görme organı' }] },
          { madde: 'göz açıp kapayıncaya kadar', ozel_mi: '0', anlamlarListe: [{ anlam: '…' }] }],
  'ışık': [{ madde: 'ışık', ozel_mi: '0', anlamlarListe: [{ anlam: '…' }] }],
  'iyi': [{ madde: 'iyi', ozel_mi: '0', anlamlarListe: [{ anlam: '…' }] }]
};

function sahteTdk(ayar) {
  const a = Object.assign({ gecikme: 0, hata: false, cagri: [] }, ayar || {});
  const f = async (url, opt) => {
    const k = decodeURIComponent(url.split('ara=')[1]);
    a.cagri.push(k);
    if (a.hata === 'ag') throw new TypeError('fetch failed');
    if (a.gecikme) {
      await new Promise((ok, no) => {
        const t = setTimeout(ok, a.gecikme);
        if (opt && opt.signal) opt.signal.addEventListener('abort', () => { clearTimeout(t); const e = new Error('aborted'); e.name = 'AbortError'; no(e); });
      });
    }
    if (a.hata === 'http') return { ok: false, status: 503, json: async () => ({}) };
    const govde = CEVAP[k] || { error: 'Sonuç bulunamadı' };
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(govde)) };
  };
  f.a = a;
  return f;
}

async function main() {
  // ---------- 1) kural süzgeci ----------
  {
    assert.deepStrictEqual(tdk.maddeUygun('KELİME', CEVAP.kelime), { uygun: true, madde: 'kelime' });
    assert.strictEqual(tdk.maddeUygun('ANKARA', CEVAP.ankara).neden, 'ozel_ad', 'özel ad reddedilmeli');
    assert.strictEqual(tdk.maddeUygun('KG', CEVAP.kg).neden, 'kisaltma', 'kısaltma reddedilmeli');
    assert.strictEqual(tdk.maddeUygun('FE', CEVAP.fe).neden, 'kisaltma', 'element simgesi reddedilmeli');
    assert.ok(tdk.maddeUygun('KAR', CEVAP.kar).uygun, 'kâr → KAR (şapka farkı yok sayılır)');
    assert.ok(tdk.maddeUygun('HALA', CEVAP.hala).uygun);
    assert.ok(tdk.maddeUygun('GÖZ', CEVAP['göz']).uygun, 'deyim maddeleri arasında tek kelimelik madde bulunmalı');
    assert.ok(!tdk.maddeUygun('GÖZAÇIP', CEVAP['göz']).uygun, 'çok kelimeli madde birleştirilip kabul edilmemeli');
    assert.strictEqual(tdk.maddeUygun('A', CEVAP.kelime).neden, 'harf', 'tek harf geçersiz');
    assert.strictEqual(tdk.normal('ışık'), 'IŞIK');
    assert.strictEqual(tdk.normal('iyi'), 'İYİ');
    assert.strictEqual(tdk.normal('kâr'), 'KAR');
    assert.strictEqual(tdk.normal('îmâ'), 'İMA', 'î büyütülünce İ olmalı');
  }

  // ---------- 2) sorgu: var / yok / önbellek ----------
  {
    const f = sahteTdk();
    const d = tdk.olustur({ fetch: f, aralikMs: 0 });
    let r = await d.sorgula('kelime');
    assert.strictEqual(r.durum, 'var'); assert.strictEqual(r.kaynak, 'tdk');
    assert.strictEqual(f.a.cagri[0], 'kelime', 'TDK\'ye küçük harfle sorulmalı');
    r = await d.sorgula('IŞIK');
    assert.strictEqual(r.durum, 'var'); assert.strictEqual(f.a.cagri[1], 'ışık', 'I → ı küçültülmeli');
    r = await d.sorgula('İYİ');
    assert.strictEqual(r.durum, 'var'); assert.strictEqual(f.a.cagri[2], 'iyi', 'İ → i küçültülmeli');
    r = await d.sorgula('XQZW');
    assert.strictEqual(r.durum, 'gecersiz', 'Türkçe olmayan harf TDK\'ye hiç gitmemeli');
    r = await d.sorgula('KEDİLER');
    assert.strictEqual(r.durum, 'yok');
    const once = f.a.cagri.length;
    r = await d.sorgula('kediler');
    assert.strictEqual(r.durum, 'yok'); assert.strictEqual(r.kaynak, 'onbellek', '"yok" önbellekten gelmeli');
    assert.strictEqual(f.a.cagri.length, once, 'önbellekteki kelime için TDK\'ye tekrar gidilmemeli');
    r = await d.sorgula('ANKARA');
    assert.strictEqual(r.durum, 'yok'); assert.strictEqual(r.neden, 'ozel_ad');
    const s = d.durum();
    assert.strictEqual(s.erisim, 'ok');
    assert.strictEqual(s.sayac.var, 3); assert.strictEqual(s.sayac.onbellek, 1);
  }

  // ---------- 3) önbellek 30 gün sonra düşer ----------
  {
    let t = 1e12;
    const f = sahteTdk();
    const d = tdk.olustur({ fetch: f, aralikMs: 0, simdi: () => t });
    await d.sorgula('KEDİLER');
    t += 29 * 864e5;
    assert.strictEqual((await d.sorgula('KEDİLER')).kaynak, 'onbellek');
    t += 2 * 864e5;
    assert.strictEqual((await d.sorgula('KEDİLER')).kaynak, 'tdk', '30 gün sonra yeniden sorulmalı');
  }

  // ---------- 4) aynı kelimeye eşzamanlı tek sorgu + hız sınırı ----------
  {
    const f = sahteTdk({ gecikme: 30 });
    const d = tdk.olustur({ fetch: f, aralikMs: 200 });
    const [a, b] = await Promise.all([d.sorgula('kelime'), d.sorgula('KELİME')]);
    assert.strictEqual(a.durum, 'var'); assert.strictEqual(b.durum, 'var');
    assert.strictEqual(f.a.cagri.length, 1, 'aynı anda gelen iki istek tek sorguya inmeli');
    const t0 = Date.now();
    await d.sorgula('hala');
    await d.sorgula('kar');
    assert.ok(Date.now() - t0 >= 300, 'iki sorgu arasında en az aralık beklenmeli');
    /* Sıra çok uzunsa oyuncu bekletilmez: */
    d.sorgula('göz');                       // sırayı doldur
    const r = await d.sorgula('ışık', { enCokBekleMs: 10 });
    assert.strictEqual(r.durum, 'erisilemedi'); assert.strictEqual(r.neden, 'mesgul');
  }

  // ---------- 5) zaman aşımı ve ağ hatası "yok" sayılmaz ----------
  {
    const f = sahteTdk({ gecikme: 300 });
    const d = tdk.olustur({ fetch: f, aralikMs: 0, zamanAsimiMs: 50 });
    let r = await d.sorgula('kelime');
    assert.strictEqual(r.durum, 'erisilemedi'); assert.strictEqual(r.neden, 'zaman aşımı');
    assert.ok(!d._onbellek.has('KELİME'), 'erişilemeyen kelime "yok" diye önbelleğe yazılmamalı');
    f.a.gecikme = 0; f.a.hata = 'http';
    r = await d.sorgula('kelime');
    assert.strictEqual(r.durum, 'erisilemedi');
    assert.strictEqual(d.durum().erisim, 'hata');
  }

  // ---------- 6) devre kesici: üst üste hata → mola ----------
  {
    let t = 1e12;
    const f = sahteTdk({ hata: 'ag' });
    const d = tdk.olustur({ fetch: f, aralikMs: 0, devreHataSiniri: 3, devreMolaMs: 60000, simdi: () => t });
    for (const w of ['AAA', 'BBB', 'CCC']) await d.sorgula(w);
    assert.strictEqual(f.a.cagri.length, 3);
    const r = await d.sorgula('kelime');
    assert.strictEqual(r.neden, 'mola'); assert.strictEqual(f.a.cagri.length, 3, 'molada TDK\'ye gidilmemeli');
    assert.strictEqual(d.durum().erisim, 'mola');
    t += 61000; f.a.hata = false;
    assert.strictEqual((await d.sorgula('kelime')).durum, 'var', 'mola bitince yeniden denenmeli');
    assert.strictEqual(d.durum().erisim, 'ok');
  }

  // ---------- 7) kapalıyken hiç sorgu yok ----------
  {
    const f = sahteTdk();
    const d = tdk.olustur({ fetch: f, etkin: false });
    assert.strictEqual((await d.sorgula('kelime')).durum, 'kapali');
    assert.strictEqual(f.a.cagri.length, 0);
    assert.strictEqual(d.durum().erisim, 'kapali');
  }

  // ---------- 8) hepsiniSorgula: biri yoksa kalanı sorulmaz ----------
  {
    const f = sahteTdk();
    const d = tdk.olustur({ fetch: f, aralikMs: 0 });
    const r = await d.hepsiniSorgula(['KELİME', 'KEDİLER', 'GÖZ']);
    assert.strictEqual(r['KELİME'].durum, 'var');
    assert.strictEqual(r['KEDİLER'].durum, 'yok');
    assert.ok(!r['GÖZ'], '"yok" çıkınca sonraki kelime sorulmamalı');
  }

  // ---------- 9) erişilemeyenler sonra yeniden denenir ----------
  {
    const f = sahteTdk({ hata: 'ag' });
    const d = tdk.olustur({ fetch: f, aralikMs: 0, devreHataSiniri: 99 });
    const onaylanan = [];
    d.onaylaninca((k, m, kaynak) => onaylanan.push([k, m, kaynak]));
    const r = await d.sorgula('kelime');
    assert.strictEqual(r.durum, 'erisilemedi');
    d.tekrarEkle('kelime', 'kelimelik'); d.tekrarEkle('KEDİLER', 'kelimelik');
    assert.deepStrictEqual(d.tekrarListesi().sort(), ['KEDİLER', 'KELİME']);
    f.a.hata = false;
    const n = await d.tekrarDene();
    assert.strictEqual(n, 1);
    assert.deepStrictEqual(onaylanan, [['KELİME', 'kelime', 'tekrar']]);
    assert.deepStrictEqual(d.tekrarListesi(), [], 'var/yok kesinleşen kelimeler kuyruktan çıkmalı');
  }

  // ---------- 10) gece denetimi: şüpheliler, kalsın, kalıcı kayıt ----------
  {
    const dosya = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tdk-')), 'tdk.json');
    const f = sahteTdk();
    const d = tdk.olustur({ fetch: f, aralikMs: 0, dosya });
    const liste = ['KELİME', 'HALA', 'PODCAST', 'ANKARA', 'GÖZ'];
    const r = await d.geceDenetimi(liste, { adet: 3, gun: '2026-11-29' });
    assert.deepStrictEqual(r, { kontrol: 3, yeni: 1 });
    assert.deepStrictEqual(d.supheliListesi().map(x => x.kelime), ['PODCAST']);
    assert.strictEqual(d.durum().gece.imlec, 3, 'ertesi gece kaldığı yerden devam etmeli');
    await d.geceDenetimi(liste, { adet: 3, gun: '2026-11-30' });
    assert.deepStrictEqual(d.supheliListesi().map(x => x.kelime).sort(), ['ANKARA', 'PODCAST']);
    assert.ok(d.supheliKarar('ANKARA', 'kalsin'));
    assert.ok(!d.supheliKarar('YOKBÖYLE', 'kalsin'));
    /* Kalıcı kayıt: yeni örnek aynı dosyadan şüpheli + kalsın + imleci okur. */
    await new Promise(ok => setTimeout(ok, 1200));
    const d2 = tdk.olustur({ fetch: f, aralikMs: 0, dosya });
    assert.deepStrictEqual(d2.supheliListesi().map(x => x.kelime), ['PODCAST']);
    const cagriOnce = f.a.cagri.length;
    await d2.geceDenetimi(['ANKARA'], { adet: 1 });
    assert.strictEqual(f.a.cagri.length, cagriOnce, '"kalsın" denen kelime bir daha sorulmamalı');
    assert.strictEqual((await d2.sorgula('KEDİLER')).durum, 'yok');
    assert.ok(d2._onbellek.has('PODCAST'), '"yok" önbelleği dosyadan geri yüklenmeli');
  }

  // ---------- 11) TDK SINIRI (25.12 kurucu raporu: "TDK'ye son denemede ulaşılamadı") ----------
  /* Gerçek TDK gibi: önceki istekten SINIR geçmeden gelen istek cevapsız kalır
     ve süreyi baştan başlatır. (Burada zaman 1/100: 10 sn → 100 ms.) */
  {
    const SINIR = 100;
    let sonIstek = 0, cevapsiz = 0;
    const asil = sahteTdk();
    const f = (url, ayar) => {
      const t = Date.now(), erken = t - sonIstek < SINIR;
      sonIstek = t;
      if (!erken) return asil(url, ayar);
      cevapsiz++;
      return new Promise((_, no) => ayar.signal.addEventListener('abort', () => no(Object.assign(new Error('kesildi'), { name: 'AbortError' }))));
    };
    const varsayilan = tdk.olustur({ fetch: f }).ayarlar;
    assert.ok(varsayilan.aralikMs >= 12000 && varsayilan.hataAraMs >= 20000, 'gerçek ayar TDK sınırının (12 sn) üstünde kalmalı');

    const d = tdk.olustur({ fetch: f, aralikMs: 150, hataAraMs: 300, zamanAsimiMs: 25 });
    const liste = ['KELİME', 'HALA', 'KAR', 'GÖZ', 'IŞIK', 'İYİ'];
    assert.deepStrictEqual(await d.geceDenetimi(liste, { adet: 6 }), { kontrol: 6, yeni: 0 }, 'gece denetimi sınıra takılmadan bitmeli');
    assert.strictEqual(cevapsiz, 0, 'hiçbir sorgu engellenmemeli');

    /* Araya başka bir istek girip sorgu engellenirse beklenir ve toparlanır. */
    await new Promise(ok => setTimeout(ok, 160));
    sonIstek = Date.now();
    d.tekrarEkle('kelime', 'kelimelik'); d.tekrarEkle('göz', 'kelimelik');
    assert.strictEqual(await d.tekrarDene(), 0);
    assert.strictEqual(cevapsiz, 1); assert.strictEqual(d.durum().erisim, 'hata');
    assert.strictEqual(await d.tekrarDene(), 2, 'sonraki turda ikisi de doğrulanmalı');
    assert.strictEqual(cevapsiz, 1); assert.strictEqual(d.durum().erisim, 'ok');

    /* Oyuncu bekletilmez: sırası uzaksa hemen döner. Arka plan işi sırayı
       önceden kapatmaz: vakti gelen oyuncu sorgusu araya girebilir. */
    const t0 = Date.now();
    assert.strictEqual((await d.sorgula('hala', { enCokBekleMs: 20 })).neden, 'mesgul');
    assert.ok(Date.now() - t0 < 50);
    const gece = d.geceDenetimi(['KAR', 'IŞIK'], { adet: 2 });
    assert.strictEqual((await d.sorgula('hala', { enCokBekleMs: 200 })).durum, 'var', 'oyuncu gece denetiminin önüne geçebilmeli');
    assert.strictEqual((await gece).kontrol, 2);
    assert.strictEqual(cevapsiz, 1);
  }

  // ---------- 12) gece denetimi: kayıt yoksa günün dilimi, süre dolunca durur ----------
  {
    const f = sahteTdk();
    const d = tdk.olustur({ fetch: f, aralikMs: 0 });
    let kalan = 2;
    const r = await d.geceDenetimi(['KELİME', 'HALA', 'KAR', 'GÖZ', 'IŞIK'], { adet: 5, baslangic: 13, dur: () => kalan-- <= 0 });
    assert.strictEqual(r.kontrol, 2, 'süre dolunca durmalı');
    assert.deepStrictEqual(f.a.cagri, ['göz', 'ışık'], 'kayıt yoksa günün diliminden başlamalı');
    await d.geceDenetimi(['KELİME', 'HALA', 'KAR', 'GÖZ', 'IŞIK'], { adet: 1, baslangic: 13 });
    assert.strictEqual(f.a.cagri[2], 'kelime', 'kayıt varsa kaldığı yerden sürmeli');
  }

  console.log('tdk-dogrula.test.js: TÜM TESTLER GEÇTİ');
}

main().catch(e => { console.error(e); process.exit(1); });
