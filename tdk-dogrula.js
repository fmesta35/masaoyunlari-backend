'use strict';

/*
 * TDK CANLI DOĞRULAMA — Kelimelik ve Adam Asmaca.
 *
 * Kullanıcı isteği (28.11): "Kelimelik ve Adam Asmaca, TDK'nin yayınladığı
 * güncel kelimelerle sürekli hafızasını yenileyen bir sistemle çalışsın."
 *
 * İŞLEYİŞ
 *  · Yerel sözlük (kelimelik-sozluk.txt + kurucunun ekledikleri) ASIL
 *    kaynaktır; her hamlede önce ona bakılır, TDK'ye gidilmez.
 *  · Yerel sözlükte OLMAYAN bir kelime gelince sunucu, TDK Güncel Türkçe
 *    Sözlük'e (sozluk.gov.tr/gts?ara=…) TEK bir sorgu atar. Kelime orada bir
 *    madde başı olarak varsa (özel ad, kısaltma, simge değilse) oyun onu
 *    kabul eder ve sözlüğe kalıcı olarak ekler (Yöncü'ye de yazılır).
 *  · TDK "yok" derse bu cevap 30 gün hatırlanır: aynı kelime için TDK'ye
 *    tekrar tekrar gidilmez.
 *  · TDK'ye ULAŞILAMAZSA (zaman aşımı, ağ hatası) kelime "yok" sayılmaz;
 *    hamle her zamanki gibi yerel sözlüğe göre reddedilir, kelime ise
 *    "sonra yeniden dene" kuyruğuna girer. TDK sonradan doğrularsa sözlüğe
 *    eklenir; oyuncu bir sonraki denemesinde kelimeyi kullanabilir.
 *  · TDK SINIRI (25.12.2026'da Render'dan ölçüldü): aynı sunucudan ~10 sn'de
 *    BİR sorguya cevap veriyor; daha sık sorulursa cevap hiç gelmiyor ve her
 *    yeni deneme süreyi baştan başlatıyor (12 sn ara geçti, 8 sn takıldı).
 *    Bu yüzden sorgular 15 sn arayla, hatadan sonra 30 sn bekleyerek gider.
 *    Sırası uzak olan kelime oyuncuyu bekletmez: arka planda sorulur.
 *    Üst üste hatalarda 5 dk mola verilir (devre kesici).
 *  · GECE DENETİMİ: her gece sözlüğün bir dilimi (varsayılan 1000 kelime)
 *    TDK'ye sorulur; artık bulunamayanlar KURUCUYA "şüpheli" olarak
 *    gösterilir. Hiçbir kelime kendiliğinden SİLİNMEZ.
 *
 * NOT: TDK'nin bu adresi resmî/belgelenmiş bir API değildir; biçimi
 * değişirse doğrulama "erişilemedi"ye düşer, oyun yerel sözlükle sürer.
 * Tanımlar KOPYALANMAZ — yalnız "kelime var mı" bilgisi kullanılır.
 */

const fs = require('fs');
const path = require('path');

/* Türk alfabesi (Q, W, X yok — Kelimelik torbasında da yok). */
const HARF_RE = /^[ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ]{2,15}$/;
const GUN = 24 * 60 * 60 * 1000;

function trBuyuk(s) {
  try { return String(s).toLocaleUpperCase('tr-TR'); }
  catch (_) { return String(s).replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase(); }
}
/* TDK madde başlarında şapkalı harf olabilir (hâlâ, kâr, rüzgâr); oyun
   sözlüğü şapkasız yazar. Î büyütülünce noktasız kalır → İ'ye çevrilir. */
const SAPKA = { 'Â': 'A', 'Î': 'İ', 'Û': 'U' };
function normal(s) {
  return trBuyuk(String(s == null ? '' : s).trim()).replace(/[ÂÎÛ]/g, h => SAPKA[h]);
}

/* Bir anlam kısaltma ya da simge mi? (TBMM, Fe, kg …) */
function kisaltmaMi(anlam) {
  const metin = String((anlam && anlam.anlam) || '');
  const ozellik = (anlam && Array.isArray(anlam.ozelliklerListe) ? anlam.ozelliklerListe : [])
    .map(x => String((x && x.tam_adi) || '').toLocaleLowerCase('tr-TR'));
  if (ozellik.some(x => x.includes('kısaltma'))) return true;
  return /(kısaltması|simgesi)\.?\s*$/i.test(metin.trim());
}

/* TDK cevabı bu kelimeyi oyuna uygun bir madde olarak içeriyor mu?
   Dönüş: { uygun: true, madde } | { uygun: false, neden } */
function maddeUygun(kelime, yanit) {
  const k = normal(kelime);
  if (!HARF_RE.test(k)) return { uygun: false, neden: 'harf' };
  if (!Array.isArray(yanit) || !yanit.length) return { uygun: false, neden: 'bulunamadi' };
  let neden = 'bulunamadi';
  for (const m of yanit) {
    if (!m || normal(m.madde) !== k) continue;
    if (String(m.ozel_mi) === '1') { neden = 'ozel_ad'; continue; }
    const anlamlar = Array.isArray(m.anlamlarListe) ? m.anlamlarListe : [];
    if (anlamlar.length && anlamlar.every(kisaltmaMi)) { neden = 'kisaltma'; continue; }
    return { uygun: true, madde: String(m.madde) };
  }
  return { uygun: false, neden };
}

/* ------------------------------------------------------------- DOĞRULAYICI */
function olustur(secenek) {
  const o = Object.assign({
    url: 'https://sozluk.gov.tr/gts?ara=',
    etkin: true,
    aralikMs: 15000,            // iki TDK sorgusu arası en az (TDK sınırı ~10 sn)
    hataAraMs: 30000,           // cevapsız kalan sorgudan sonra en az
    zamanAsimiMs: 2500,         // tek sorgunun süresi (olağan cevap ~0,5 sn)
    negatifMs: 30 * GUN,        // "yok" cevabı bu kadar hatırlanır
    devreHataSiniri: 5,         // üst üste bu kadar hata → mola
    devreMolaMs: 5 * 60 * 1000,
    tekrarOmruMs: 2 * 60 * 60 * 1000,   // erişilemeyen kelimeden bu kadar sonra vazgeçilir
    dosya: null,                // önbellek/denetim kaydı (JSON)
    fetch: (typeof fetch === 'function') ? fetch : null,
    simdi: Date.now
  }, secenek || {});

  const onbellek = new Map();      // KELİME → { s: 'yok', ts, n }
  const surenler = new Map();      // aynı kelimeye eşzamanlı tek sorgu
  const tekrar = new Map();        // KELİME → { ts, deneme, oyun }
  const supheliler = new Map();    // gece denetiminde TDK'de bulunamayan
  const kalsinlar = new Set();     // kurucu "kalsın" dedi → bir daha işaretleme
  const sayac = { sorgu: 0, var: 0, yok: 0, hata: 0, onbellek: 0, mesgul: 0, eklenen: 0 };
  let sonBasari = 0, sonHata = null, ardisikHata = 0, devreTil = 0;
  let sonrakiSlot = 0;
  let onaylaninca = null;          // (kelime, madde, kaynak) → void
  const gece = { sonGun: null, sonTs: 0, kontrol: 0, supheli: 0, calisiyor: false, imlec: 0 };

  /* --- kalıcı kayıt (Render diski geçici olabilir; kayıp olursa yalnız
         önbellek ısınır, doğruluk etkilenmez) --- */
  if (o.dosya) {
    try {
      const ham = JSON.parse(fs.readFileSync(o.dosya, 'utf8'));
      const t = o.simdi();
      (ham.onbellek || []).forEach(x => { if (x && x.k && t - x.ts < o.negatifMs) onbellek.set(x.k, { s: 'yok', ts: x.ts, n: x.n || '' }); });
      (ham.supheliler || []).forEach(x => { if (x && x.kelime) supheliler.set(x.kelime, x); });
      (ham.kalsinlar || []).forEach(k => kalsinlar.add(k));
      (ham.tekrar || []).forEach(x => { if (x && x.k) tekrar.set(x.k, { ts: x.ts, deneme: x.deneme || 0, oyun: x.oyun || null }); });
      if (ham.gece) Object.assign(gece, ham.gece, { calisiyor: false });
    } catch (_) { /* ilk açılış */ }
  }
  let yazZaman = null;
  function kaydet() {
    if (!o.dosya || yazZaman) return;
    yazZaman = setTimeout(() => {
      yazZaman = null;
      try {
        fs.mkdirSync(path.dirname(o.dosya), { recursive: true });
        const onb = [...onbellek].slice(-20000).map(([k, v]) => ({ k, ts: v.ts, n: v.n }));
        fs.writeFileSync(o.dosya, JSON.stringify({
          onbellek: onb, supheliler: [...supheliler.values()], kalsinlar: [...kalsinlar],
          tekrar: [...tekrar].map(([k, v]) => ({ k, ts: v.ts, deneme: v.deneme, oyun: v.oyun })),
          gece: { sonGun: gece.sonGun, sonTs: gece.sonTs, kontrol: gece.kontrol, supheli: gece.supheli, imlec: gece.imlec }
        }), 'utf8');
      } catch (e) { console.error('[tdk] kayıt yazılamadı:', e && e.message); }
    }, 1000);
    if (yazZaman.unref) yazZaman.unref();
  }

  const uyu = ms => new Promise(r => setTimeout(r, ms));

  /* Ağdan tek sorgu: { durum: 'var'|'yok'|'hata', madde?, neden? } */
  async function agdanSor(k) {
    if (!o.fetch) return { durum: 'hata', neden: 'fetch_yok' };
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const zaman = setTimeout(() => { if (ac) ac.abort(); }, o.zamanAsimiMs);
    sayac.sorgu++;
    try {
      const cevap = await o.fetch(o.url + encodeURIComponent(k.toLocaleLowerCase('tr-TR')), {
        signal: ac ? ac.signal : undefined,
        headers: { 'Accept': 'application/json', 'User-Agent': 'masaoyunlari.com.tr kelime-dogrulama/1.0' }
      });
      if (!cevap || !cevap.ok) throw new Error('HTTP ' + (cevap && cevap.status));
      const govde = await cevap.json();
      let sonuc;
      if (Array.isArray(govde)) {
        const u = maddeUygun(k, govde);
        sonuc = u.uygun ? { durum: 'var', madde: u.madde } : { durum: 'yok', neden: u.neden };
      } else if (govde && typeof govde === 'object' && 'error' in govde) {
        sonuc = { durum: 'yok', neden: 'bulunamadi' };
      } else {
        throw new Error('beklenmeyen cevap biçimi');
      }
      sonBasari = o.simdi(); ardisikHata = 0;
      return sonuc;
    } catch (e) {
      sayac.hata++; ardisikHata++;
      sonHata = { ts: o.simdi(), mesaj: (e && e.name === 'AbortError') ? 'zaman aşımı' : String((e && e.message) || e).slice(0, 120) };
      if (ardisikHata >= o.devreHataSiniri) devreTil = o.simdi() + o.devreMolaMs;
      if (o.aralikMs > 0) sonrakiSlot = Math.max(sonrakiSlot, o.simdi() + o.hataAraMs);
      return { durum: 'hata', neden: sonHata.mesaj };
    } finally { clearTimeout(zaman); }
  }

  /*
   * sorgula(kelime, { enCokBekleMs }) → Promise<{ durum, madde?, neden?, kaynak }>
   *   durum: 'var' | 'yok' | 'erisilemedi' | 'gecersiz' | 'kapali'
   * enCokBekleMs: sıra (hız sınırı) bundan uzun sürecekse sorgu atılmaz,
   * 'erisilemedi' (neden 'mesgul') döner — oyuncu saniyelerce beklemesin.
   */
  async function sorgula(kelime, ayar) {
    const k = normal(kelime);
    if (!HARF_RE.test(k)) return { durum: 'gecersiz', kaynak: 'kural' };
    if (!o.etkin) return { durum: 'kapali', kaynak: 'ayar' };
    const t0 = o.simdi();
    const onb = onbellek.get(k);
    if (onb && t0 - onb.ts < o.negatifMs) { sayac.onbellek++; return { durum: 'yok', neden: onb.n, kaynak: 'onbellek' }; }
    if (surenler.has(k)) return surenler.get(k);
    if (devreTil > t0) return { durum: 'erisilemedi', neden: 'mola', kaynak: 'devre' };
    const enCok = ayar && ayar.enCokBekleMs != null ? ayar.enCokBekleMs : Infinity;
    const slot = Math.max(t0, sonrakiSlot);
    if (slot - t0 > enCok) { sayac.mesgul++; return { durum: 'erisilemedi', neden: 'mesgul', kaynak: 'sira' }; }
    sonrakiSlot = slot + o.aralikMs;
    const is = (async () => {
      if (slot > t0) await uyu(slot - t0);
      const r = await agdanSor(k);
      if (r.durum === 'var') { sayac.var++; onbellek.delete(k); return { durum: 'var', madde: r.madde, kaynak: 'tdk' }; }
      if (r.durum === 'yok') {
        sayac.yok++;
        onbellek.set(k, { s: 'yok', ts: o.simdi(), n: r.neden || '' });
        tekrar.delete(k);
        kaydet();
        return { durum: 'yok', neden: r.neden, kaynak: 'tdk' };
      }
      return { durum: 'erisilemedi', neden: r.neden, kaynak: 'tdk' };
    })();
    surenler.set(k, is);
    try { return await is; } finally { surenler.delete(k); }
  }

  /* Birden çok kelime (Kelimelik hamlesi): sırayla, toplam bekleme sınırlı.
     Biri 'yok' çıkarsa kalanlar sorulmaz. */
  async function hepsiniSorgula(kelimeler, ayar) {
    const sonuc = {};
    const bas = o.simdi();
    const butce = ayar && ayar.enCokBekleMs != null ? ayar.enCokBekleMs : 4000;
    for (const w of kelimeler) {
      const kalan = Math.max(0, butce - (o.simdi() - bas));
      const r = await sorgula(w, { enCokBekleMs: kalan });
      sonuc[normal(w)] = r;
      if (r.durum === 'yok' || r.durum === 'gecersiz' || r.durum === 'kapali') break;
    }
    return sonuc;
  }

  /* Arka plan işleri (yeniden deneme, gece denetimi) sırayı ÖNCEDEN ayırmaz:
     vakti gelene kadar bekler, sonra sorar. Böylece o arada gelen oyuncu
     sorgusu sıradaki boşluğu alabilir. */
  async function siraBekle() {
    for (let ms; (ms = Math.max(sonrakiSlot, devreTil) - o.simdi()) > 0;) await uyu(ms);
  }

  /* --- erişilemeyenler: sonra yeniden dene --- */
  function tekrarEkle(kelime, oyun) {
    const k = normal(kelime);
    if (!HARF_RE.test(k) || !o.etkin) return;
    const v = tekrar.get(k) || { ts: o.simdi(), deneme: 0, oyun: oyun || null };
    tekrar.set(k, v);
    if (tekrar.size > 500) tekrar.delete(tekrar.keys().next().value);
    kaydet();
  }
  let tekrarSuruyor = false;
  async function tekrarDene() {
    if (!o.etkin || tekrarSuruyor || !tekrar.size || devreTil > o.simdi()) return 0;
    tekrarSuruyor = true;
    let n = 0;
    try {
      for (const [k, v] of [...tekrar]) {
        await siraBekle();
        const r = await sorgula(k);
        if (r.durum === 'var') {
          tekrar.delete(k); n++;
          if (onaylaninca) { try { onaylaninca(k, r.madde, 'tekrar'); } catch (_) {} }
        } else if (r.durum === 'yok' || r.durum === 'gecersiz') {
          tekrar.delete(k);
        } else {
          v.deneme++;
          if (o.simdi() - v.ts > o.tekrarOmruMs) tekrar.delete(k);
          break;                               // TDK cevap vermiyor → kalanlar sonraki tura
        }
      }
    } finally { tekrarSuruyor = false; kaydet(); }
    return n;
  }

  /* --- gece denetimi: sözlüğün bir dilimi ---
     ayar: { adet, gun, baslangic, dur }
       baslangic: kalıcı kayıt yoksa (Render diski her dağıtımda sıfırlanır)
                  dilimin başlayacağı yer; yoksa hep sözlüğün başı sorulurdu.
       dur()    : true dönünce denetim o gecelik biter (gündüz sıra oyuncuların). */
  async function geceDenetimi(liste, ayar) {
    if (!o.etkin || gece.calisiyor || !Array.isArray(liste) || !liste.length) return null;
    const adet = Math.max(1, Math.min(liste.length, (ayar && ayar.adet) || 1000));
    const dur = (ayar && typeof ayar.dur === 'function') ? ayar.dur : () => false;
    if (!gece.sonTs && ayar && Number(ayar.baslangic) > 0) gece.imlec = Number(ayar.baslangic);
    gece.calisiyor = true;
    let kontrol = 0, yeni = 0, mola = 0;
    try {
      let i = gece.imlec % liste.length;
      for (let n = 0; n < adet; n++, i = (i + 1) % liste.length) {
        if (devreTil > o.simdi() && ++mola > 3) break;   // üç moladan sonra da cevap yok → bu gecelik bırak
        const k = normal(liste[i]);
        if (kalsinlar.has(k)) continue;
        await siraBekle();                             // gece, acele yok
        if (dur()) break;
        const r = await sorgula(k);
        if (r.durum === 'erisilemedi') continue;
        kontrol++;
        if (r.durum === 'yok' && !supheliler.has(k)) {
          supheliler.set(k, { kelime: k, ts: o.simdi(), neden: r.neden || 'bulunamadi' });
          yeni++;
        } else if (r.durum === 'var' && supheliler.has(k)) {
          supheliler.delete(k);                        // TDK yeniden yayınladı
        }
        /* Gece denetimi 'yok' cevabını önbelleğe yazdı; oyuncu hamlesinde
           bu kelime zaten yerel sözlükte olduğu için önbelleğe bakılmaz. */
      }
      gece.imlec = i;
      gece.sonTs = o.simdi(); gece.kontrol = kontrol; gece.supheli = yeni;
      gece.sonGun = (ayar && ayar.gun) || null;
    } finally { gece.calisiyor = false; kaydet(); }
    return { kontrol, yeni };
  }

  function supheliKarar(kelime, karar) {
    const k = normal(kelime);
    if (!supheliler.has(k)) return false;
    supheliler.delete(k);
    if (karar === 'kalsin') kalsinlar.add(k);
    kaydet();
    return true;
  }

  function durum() {
    const t = o.simdi();
    const erisim = !o.etkin ? 'kapali'
      : devreTil > t ? 'mola'
      : (sonBasari && (!sonHata || sonBasari >= sonHata.ts)) ? 'ok'
      : sonHata ? 'hata' : 'bilinmiyor';
    return {
      etkin: !!o.etkin, erisim, sonBasari: sonBasari || null, sonHata,
      ardisikHata, molaBitis: devreTil > t ? devreTil : null,
      sayac: Object.assign({}, sayac), onbellek: onbellek.size, tekrarKuyrugu: tekrar.size,
      gece: { sonGun: gece.sonGun, sonTs: gece.sonTs || null, kontrol: gece.kontrol, yeniSupheli: gece.supheli,
              calisiyor: gece.calisiyor, imlec: gece.imlec },
      supheliSayisi: supheliler.size
    };
  }

  return {
    sorgula, hepsiniSorgula, tekrarEkle, tekrarDene, geceDenetimi, supheliKarar, durum,
    supheliListesi: () => [...supheliler.values()].sort((a, b) => b.ts - a.ts),
    tekrarListesi: () => [...tekrar.keys()],
    onaylaninca: fn => { onaylaninca = typeof fn === 'function' ? fn : null; },
    eklendiSay: () => { sayac.eklenen++; },
    etkin: () => !!o.etkin,
    ayarlar: { aralikMs: o.aralikMs, hataAraMs: o.hataAraMs, zamanAsimiMs: o.zamanAsimiMs },
    _onbellek: onbellek
  };
}

module.exports = { olustur, maddeUygun, normal, kisaltmaMi };
