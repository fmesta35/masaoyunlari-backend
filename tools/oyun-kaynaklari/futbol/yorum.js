/* ============================================================================
 * FUTBOL 3D — SPİKER (Türkçe / İngilizce yorum + seslendirme)
 * ============================================================================
 * Kullanıcı isteği (28.11): "Tercihe göre İngilizce ve Türkçe seslendirme
 * spiker olsun oyunda." Motorun olay akışı (motor.js → olay) cümleye çevrilir;
 * cümle alttaki yorum şeridine yazılır ve tarayıcının konuşma motoruyla
 * (speechSynthesis) okunur. Ses cihaza göre değişir; Türkçe ses yoksa yazı
 * yine görünür.
 *
 * Öncelik: gol, kırmızı kart, penaltı gibi anlar o an konuşulanı keser;
 * sıradan anlar en çok 2.4 sn'de bir konuşulur (spiker susmadan konuşmasın).
 * ========================================================================= */
(function (kok) {
  'use strict';

  /* Her olay türü için birkaç cümle; {o} oyuncu, {t} takım, {r} rakip
     takım, {m} mağdur, {g} giren, {c} çıkan, {s} skor, {k} kaleci. */
  const C = {
    tr: {
      baslama: ['Ve hakemin düdüğüyle maç başlıyor!', '{t} santrayı yaptı, top oyunda.'],
      ikinciYari: ['İkinci yarı başladı!', 'Takımlar sahada, ikinci 45 dakika başlıyor.'],
      devre: ['Hakem ilk yarıyı bitiriyor. Skor {s}.', 'Devre arası! Soyunma odasına {s} ile gidiliyor.'],
      bitis: ['Ve maç sona eriyor! {kazanan}', 'Son düdük! {kazanan}'],
      gol: ['GOOOL! {o} ağları sarsıyor! {t} için harika bir gol!', 'Ve gol! {o}! Skor {s}!', 'İnanılmaz! {o} topu filelere gönderiyor!'],
      golUzak: ['Uzaktan müthiş bir şut ve GOL! {o}!', 'Ne vuruş! {o} uzaktan köşeye bıraktı!'],
      kendiKalesine: ['Eyvah! Kendi kalesine gol! {o} talihsiz.', 'Kendi kalesine! {t} beklemediği bir hediye aldı.'],
      sut: ['{o} şutunu çekiyor!', '{o} kaleyi yokluyor!', '{o} vurdu!'],
      kurtaris: ['Ve {o} kurtarıyor! Muhteşem refleks!', 'Kaleci {o} gole izin vermiyor!', 'Harika kurtarış, {o}!'],
      kurtarisTut: ['{o} topu güvenle kontrol ediyor.', 'Kaleci {o} sağlam, topu kucakladı.'],
      kacirdi: ['{o} şutunda isabet yok, top dışarıda.', 'Az farkla auta çıktı! {o} üzgün.'],
      kacirdiYakin: ['Kıl payı! {o} az farkla kaçırdı, top direğin yanından dışarıda!', 'Ah! Çok yakındı, {o} gol fırsatını kaçırdı!'],
      kacirdiUst: ['{o} topu tribünlere gönderdi, çok yüksek.', 'Üstten auta! {o} iyi vurmadı.'],
      direk: ['DİREK! {o} çok şanssız, top direkten döndü!', 'Direkten döndü! Ne şanssızlık!'],
      direkUst: ['Üst direk! Top ağlara girmedi!', 'Topu üst direk çıkardı!'],
      faul: ['{o} faul yaptı, hakem düdüğünü çaldı.', 'Faul! {m} yerde kaldı.', '{o} rakibini indirdi, faul.'],
      penalti: ['PENALTI! Hakem beyaz noktayı gösteriyor!', 'Ceza sahasında faul, penaltı kararı!'],
      frikik: ['{t} serbest vuruş kullanacak.', 'Frikik {t} lehine.'],
      frikikYakin: ['Tehlikeli bölgede frikik! Baraj kuruluyor.', 'Kaleye çok yakın bir frikik, {o} topun başında.'],
      ofsayt: ['Ofsayt! Yan hakem bayrağını kaldırdı.', '{o} ofsaytta yakalandı.'],
      korner: ['Korner {t} lehine.', 'Top kornere çıktı.'],
      tac: ['Taç atışı {t} lehine.'],
      aut: ['Kale vuruşu.'],
      uyari: ['Hakem, {o} ile konuşup sözlü uyarıda bulunuyor.', '{o} uyarıldı, bir dahakine kart gelebilir.'],
      sari: ['Sarı kart! {o} kartla cezalandırıldı.', '{o} sarı kart gördü.'],
      sariIkinci: ['İkinci sarı! {o} oyundan atılıyor!'],
      kirmizi: ['KIRMIZI KART! {o} oyundan atıldı! {t} 10 kişi kaldı!', 'Direkt kırmızı! {o} soyunma odasına gidiyor!'],
      degisiklik: ['Oyuncu değişikliği {t}: {c} çıkıyor, {g} giriyor.', '{t} değişiklik yaptı: {g} oyunda, {c} kenara geliyor.'],
      hakemHatasi: ['Tribünler hakemi protesto ediyor! Tartışmalı bir karar.', 'Bu kararı tekrarlarda tartışacağız, seyirci hiç memnun değil!'],
      hakemGormedi: ['Hakem görmedi! {m} yerde kaldı ama oyun devam ediyor.', 'Faul yok mu? Seyirciler çıldırdı!'],
      topKapti: ['{o} topu kaptı!', 'Güzel müdahale, {o}!'],
      kaleciDegisti: ['{o} kaleye geçiyor!'],
      stil: ['{t} oyun planını değiştirdi: {stil}.'],
      taktik: ['{t} dizilişini değiştirdi: {dizilis}.']
    },
    en: {
      baslama: ['And we are under way!', '{t} get us started.'],
      ikinciYari: ['The second half is under way!', 'Here we go again, second half.'],
      devre: ['The referee blows for half-time. It is {s}.', 'Half-time, and it is {s}.'],
      bitis: ['And that is full-time! {kazanan}', 'The final whistle goes! {kazanan}'],
      gol: ['GOAL! {o} finds the back of the net! What a goal for {t}!', 'It is in! {o}! {s}!', 'Incredible! {o} buries it!'],
      golUzak: ['Spectacular strike from distance! {o}!', 'What a hit! {o} curls it into the corner!'],
      kendiKalesine: ['Oh no! An own goal by {o}.', 'Own goal! A gift for {t}.'],
      sut: ['{o} lets fly!', '{o} tries his luck!', '{o} shoots!'],
      kurtaris: ['Great save by {o}!', 'Denied! {o} with a fantastic stop!', 'What a save from {o}!'],
      kurtarisTut: ['{o} gathers it comfortably.', 'Safe hands from {o}.'],
      kacirdi: ['{o} is off target.', 'Wide of the post from {o}.'],
      kacirdiYakin: ['So close! {o} drags it just wide!', 'Inches away! {o} will be kicking himself!'],
      kacirdiUst: ['{o} blazes it over the bar.', 'Over the top from {o}.'],
      direk: ['Off the post! {o} so unlucky!', 'It hits the woodwork!'],
      direkUst: ['Off the crossbar!', 'The bar comes to the rescue!'],
      faul: ['Foul by {o}.', 'The referee blows for a foul on {m}.', '{o} brings him down.'],
      penalti: ['PENALTY! The referee points to the spot!', 'Foul in the box, it is a penalty!'],
      frikik: ['Free kick to {t}.', '{t} have a free kick.'],
      frikikYakin: ['Free kick in a dangerous area! The wall is being set.', '{o} stands over a free kick within range.'],
      ofsayt: ['Offside! The flag is up.', '{o} is caught offside.'],
      korner: ['Corner kick to {t}.', 'Behind for a corner.'],
      tac: ['Throw-in to {t}.'],
      aut: ['Goal kick.'],
      uyari: ['The referee has a word with {o}.', '{o} is warned, next time it will be a card.'],
      sari: ['Yellow card! {o} goes into the book.', '{o} is booked.'],
      sariIkinci: ['Second yellow! {o} is sent off!'],
      kirmizi: ['RED CARD! {o} is sent off! {t} are down to ten!', 'Straight red for {o}!'],
      degisiklik: ['Substitution for {t}: {g} replaces {c}.', '{t} make a change, {g} on for {c}.'],
      hakemHatasi: ['The crowd is furious with that decision!', 'A very controversial call, the fans are not happy!'],
      hakemGormedi: ['The referee waves play on! {m} is down!', 'No foul given? The crowd cannot believe it!'],
      topKapti: ['{o} wins it back!', 'Good tackle from {o}!'],
      kaleciDegisti: ['{o} goes in goal!'],
      stil: ['{t} change their approach: {stil}.'],
      taktik: ['{t} switch to {dizilis}.']
    }
  };

  const ONCELIK = { gol: 3, kirmizi: 3, penalti: 3, bitis: 3, devre: 2, sari: 2, kurtaris: 2, direk: 2, kacirdi: 2, hakemHatasi: 2, hakemGormedi: 2, ofsayt: 1, faul: 1 };
  /* Sıradan olaylarda her seferinde konuşmasın. */
  const SEYREK = { sut: 0.7, topKapti: 0.25, frikik: 0.6, korner: 0.7, tac: 0.15, aut: 0.25, faul: 0.8, ofsayt: 0.9 };

  function sec(liste, r) { return liste[Math.floor((r != null ? r : Math.random()) * liste.length) % liste.length]; }
  function doldur(s, d) { return s.replace(/\{(\w+)\}/g, (_, k) => (d[k] != null ? d[k] : '')); }

  /* Olay → cümle. baglam: { takimAdi(t), skorMetni(), stilAdi(id, dil), r } */
  function metin(o, dil, baglam) {
    const L = C[dil] || C.tr;
    const b = baglam || {};
    const ad = t => (b.takimAdi ? b.takimAdi(t) : (t === 0 ? 'Ev sahibi' : 'Konuk'));
    const skor = o.skor ? (ad(0) + ' ' + o.skor[0] + ' - ' + o.skor[1] + ' ' + ad(1)) : (b.skorMetni ? b.skorMetni() : '');
    let anahtar = o.tur;
    if (o.tur === 'gol' && o.kendiKalesine) anahtar = 'kendiKalesine';
    else if (o.tur === 'gol' && o.uzak) anahtar = (b.r != null ? b.r : Math.random()) < 0.6 ? 'golUzak' : 'gol';
    else if (o.tur === 'kurtaris' && o.tutti) anahtar = 'kurtarisTut';
    else if (o.tur === 'kacirdi') anahtar = o.ust ? 'kacirdiUst' : (o.yakin ? 'kacirdiYakin' : 'kacirdi');
    else if (o.tur === 'direk' && o.ust) anahtar = 'direkUst';
    else if (o.tur === 'sari' && o.ikinci) anahtar = 'sariIkinci';
    else if (o.tur === 'frikik' && o.x != null && Math.abs(o.x) > 26 && Math.abs(o.z) < 22) anahtar = 'frikikYakin';
    const liste = L[anahtar];
    if (!liste) return null;
    let kazanan = '';
    if (o.tur === 'bitis') {
      kazanan = o.kazanan == null ? (dil === 'en' ? 'It ends all square, ' : 'Beraberlik, ') + skor + '.'
        : (dil === 'en' ? ad(o.kazanan) + ' win, ' : ad(o.kazanan) + ' kazandı, ') + skor + '.';
    }
    const d = {
      o: o.oyuncu || '', t: ad(o.takim != null ? o.takim : 0), r: ad(1 - (o.takim || 0)), m: o.magdur || '',
      g: o.giren || '', c: o.cikan || '', s: skor, kazanan,
      stil: o.stil && b.stilAdi ? b.stilAdi(o.stil, dil) : (o.stil || ''), dizilis: o.dizilis === 'ozel' ? (dil === 'en' ? 'a custom shape' : 'özel diziliş') : (o.dizilis || '')
    };
    return doldur(sec(liste, b.r), d);
  }

  /* Konuşma kuyruğu. konusucu: { konus(metin, dil, kes) , iptal() }
     — tarayıcıda speechSynthesis; testlerde sahte. */
  class Spiker {
    constructor(ayar) {
      const a = ayar || {};
      this.dil = a.dil || 'tr';             // 'tr' | 'en' | 'kapali'
      this.sesAcik = a.ses !== false;
      this.yaz = a.yaz || function () {};
      this.konusucu = a.konusucu || tarayiciKonusucu();
      this.baglam = a.baglam || {};
      this.sonKonusma = -1e9;
      this.saat = a.saat || (() => Date.now() / 1000);
      this.rnd = a.rnd || Math.random;
    }
    dilAyarla(dil) { this.dil = dil; if (dil === 'kapali' && this.konusucu) this.konusucu.iptal(); }
    olay(o) {
      if (this.dil === 'kapali') {
        /* Yazı yine görünür (Türkçe) — yalnız ses kapalı. */
        const s = metin(o, 'tr', Object.assign({ r: this.rnd() }, this.baglam));
        if (s) this.yaz(s, o);
        return s;
      }
      const seyrek = SEYREK[o.tur];
      if (seyrek != null && this.rnd() > seyrek) return null;
      const s = metin(o, this.dil, Object.assign({ r: this.rnd() }, this.baglam));
      if (!s) return null;
      this.yaz(s, o);
      const on = ONCELIK[o.tur] || 0;
      const t = this.saat();
      if (!this.sesAcik || !this.konusucu) return s;
      if (on >= 3) { this.konusucu.konus(s, this.dil, true); this.sonKonusma = t; }
      else if (t - this.sonKonusma > (on >= 2 ? 1.2 : 2.4)) { this.konusucu.konus(s, this.dil, false); this.sonKonusma = t; }
      return s;
    }
  }

  /* Tarayıcı konuşma motoru: dile uyan sesi seçer; ses yoksa sessiz kalır. */
  function tarayiciKonusucu() {
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return null;
    const ss = window.speechSynthesis;
    let sesler = [];
    const yukle = () => { try { sesler = ss.getVoices() || []; } catch (_) { sesler = []; } };
    yukle();
    if (ss.addEventListener) ss.addEventListener('voiceschanged', yukle);
    const sesSec = dil => {
      const kod = dil === 'en' ? 'en' : 'tr';
      const uygun = sesler.filter(v => String(v.lang || '').toLowerCase().indexOf(kod) === 0);
      /* Öncelik: İngilizcede İngiliz spiker havası (en-GB), sonra doğal/online sesler. */
      uygun.sort((a, b) => ((/GB/i.test(b.lang) && kod === 'en') - (/GB/i.test(a.lang) && kod === 'en')) ||
        ((/natural|online|google/i.test(b.name)) - (/natural|online|google/i.test(a.name))));
      return uygun[0] || null;
    };
    return {
      konus(metin, dil, kes) {
        try {
          if (kes) ss.cancel();
          else if (ss.pending) return;              // biri sırada bekliyorsa üst üste yığma
          const u = new SpeechSynthesisUtterance(metin);
          const v = sesSec(dil);
          if (v) u.voice = v;
          u.lang = dil === 'en' ? 'en-GB' : 'tr-TR';
          u.rate = kes ? 1.12 : 1.05; u.pitch = kes ? 1.1 : 1.0; u.volume = 1;
          ss.speak(u);
        } catch (_) {}
      },
      iptal() { try { ss.cancel(); } catch (_) {} },
      sesVarMi(dil) { return !!sesSec(dil); }
    };
  }

  const Y = { Spiker, metin, CUMLELER: C, tarayiciKonusucu };
  if (typeof module !== 'undefined' && module.exports) module.exports = Y;
  else kok.FutbolYorum = Y;
})(typeof window !== 'undefined' ? window : globalThis);
