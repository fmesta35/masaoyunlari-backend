/* ============================================================================
 * FUTBOL 3D — TRİBÜN (stadyum atmosferi: davul, trampet, alkış, korna,
 * ıslık ve TAKIM / OYUNCU ADIYLA tezahürat)
 * ============================================================================
 * Kullanıcı raporu (06.12): "spiker ve seyirci çok sönük; arka planda sadece
 * bağırış çağırış gürültü var. Gerçek ritim, trampet, gerçek futbolda
 * kullanılan ne varsa uyarla; tezahürat yapan taraftarlar isimlere göre yapsın."
 *
 * Her ses Web Audio ile üretilir (dosya yok):
 *   davul   : büyük tribün davulu (60 Hz gövde + vuruş tıkı), tempo coşkuyla artar
 *   trampet : kısa gürültü + gövde tonu; gol ve kornerde trampet trileni
 *   alkış   : ritmik ("ta-ta-ta, ta-ta-ta-ta") ve dağınık alkış
 *   korna   : taraftar kornası (iki ses, titreşimli), gol ve büyük fırsatta
 *   ıslık   : rakip topla tehlikeli geldiğinde ve aleyhe kararlarda
 *   tezahürat: takımın ya da golcünün adı HECELERİNE göre ritimlenir
 *              ("GA-LA-TA-SA-RAY!"): kalabalık "ses" formant süzgeçli gürültüyle
 *              hece hece söylenir, aynı anda ekranda yazısı görünür.
 *
 *   FutbolTribun.kur(ctx, cikis, gurultu, { goster(metin) })
 *   FutbolTribun.mac({ ev, dep })      → takım adları (tezahürat için)
 *   FutbolTribun.adim(dt, { cosku, oyunda, evAtakta, depAtakta })
 *   FutbolTribun.olay(o)                → motor olayı (gol, korner, kart, bitiş…)
 * ========================================================================= */
(function (kok) {
  'use strict';

  let c = null, cikis = null, gurultu = null, goster = () => {};
  let adlar = ['', ''];
  let davulZaman = 0, davulAdim = 0, sonrakiTezahurat = 0, islikBekle = 0;
  let cosku = 0;

  /* ---------------------------------------------------------- SES ÖĞELERİ */
  function zarf(g, t, tepe, atak, sure) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(tepe, t + atak);
    g.gain.exponentialRampToValueAtTime(0.0008, t + sure);
  }
  function gurultuKaynak(t, sure, filtre) {
    const n = c.createBufferSource(); n.buffer = gurultu; n.playbackRate.value = 0.9 + Math.random() * 0.25;
    const g = c.createGain();
    n.connect(filtre); filtre.connect(g); g.connect(cikis);
    n.start(t, Math.random() * 3); n.stop(t + sure + 0.05);
    return g;
  }
  function davul(t, guc) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.22);
    zarf(g, t, 0.55 * guc, 0.005, 0.42);
    o.connect(g); g.connect(cikis); o.start(t); o.stop(t + 0.45);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
    zarf(gurultuKaynak(t, 0.05, f), t, 0.18 * guc, 0.002, 0.05);       // tokmak tıkı
  }
  function trampet(t, guc) {
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1900;
    zarf(gurultuKaynak(t, 0.16, f), t, 0.3 * guc, 0.002, 0.15);
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.06);
    zarf(g, t, 0.12 * guc, 0.002, 0.08);
    o.connect(g); g.connect(cikis); o.start(t); o.stop(t + 0.1);
  }
  function trampetTrileni(t, sure, guc) {
    for (let x = 0; x < sure; x += 0.055) trampet(t + x, guc * (0.55 + 0.45 * x / sure));
  }
  function alkis(t, guc) {
    for (let i = 0; i < 6; i++) {                                     // birkaç el birden
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300 + Math.random() * 1400; f.Q.value = 1.2;
      zarf(gurultuKaynak(t + Math.random() * 0.03, 0.12, f), t, 0.07 * guc, 0.004, 0.11);
    }
  }
  function daginikAlkis(t, sure, guc) { for (let x = 0; x < sure; x += 0.03) alkis(t + x + Math.random() * 0.03, guc * 0.35 * (1 - x / sure * 0.6)); }
  function korna(t, sure, guc) {
    for (const [fr, ses] of [[466, 1], [587, 0.7]]) {
      const o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = fr * (0.98 + Math.random() * 0.04);
      l.frequency.value = 6; lg.gain.value = 7; l.connect(lg); lg.connect(o.frequency);
      f.type = 'lowpass'; f.frequency.value = 2400;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09 * guc * ses, t + 0.05);
      g.gain.setValueAtTime(0.09 * guc * ses, t + sure - 0.08); g.gain.linearRampToValueAtTime(0.0001, t + sure);
      o.connect(f); f.connect(g); g.connect(cikis); o.start(t); l.start(t); o.stop(t + sure + 0.02); l.stop(t + sure + 0.02);
    }
  }
  function islik(t, guc) {
    for (let i = 0; i < 5; i++) {                                     // dağınık parmak ıslıkları
      const b = t + Math.random() * 0.6, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      const f0 = 2300 + Math.random() * 1300;
      o.frequency.setValueAtTime(f0, b); o.frequency.linearRampToValueAtTime(f0 * (1.15 + Math.random() * 0.2), b + 0.25);
      o.frequency.linearRampToValueAtTime(f0 * 0.92, b + 0.7);
      zarf(g, b, 0.045 * guc, 0.03, 0.8);
      o.connect(g); g.connect(cikis); o.start(b); o.stop(b + 0.85);
    }
  }
  /* Kalabalığın bir heceyi bağırması: gürültü iki formant süzgecinden ("a/o" sesi). */
  const FORMANT = { A: [800, 1200], E: [500, 1800], I: [330, 2000], İ: [300, 2300], O: [500, 900], Ö: [430, 1500], U: [350, 800], Ü: [300, 1600] };
  function heceBagir(t, sure, hece, guc) {
    const unlu = (hece.match(/[AEIİOÖUÜ]/) || ['A'])[0];
    for (const fr of FORMANT[unlu]) {
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fr; f.Q.value = 5;
      const g = gurultuKaynak(t, sure, f);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5 * guc, t + 0.04);
      g.gain.setValueAtTime(0.42 * guc, t + sure * 0.7); g.gain.exponentialRampToValueAtTime(0.0008, t + sure);
    }
  }

  /* ------------------------------------------------------------ HECELER */
  /* Türkçe kuralı (çoğu yabancı ada da uyar): her hecede bir ünlü; iki
     ünlü arasındaki tek ünsüz sonraki heceye, birden çoksa sonuncusu geçer. */
  function heceler(ad) {
    const s = String(ad || '').toLocaleUpperCase('tr-TR').replace(/[ÉÈÊËĘĚ]/g, 'E').replace(/[ÁÀÂÄÃÅĄ]/g, 'A').replace(/[ÍÌÎÏ]/g, 'I')
      .replace(/[ÓÒÔÕØŐ]/g, 'O').replace(/[ÚÙÛŰŮ]/g, 'U').replace(/[ÑŃŇ]/g, 'N').replace(/[ĆČ]/g, 'C').replace(/[ŠŚ]/g, 'S').replace(/[ŽŹŻ]/g, 'Z')
      .replace(/Ł/g, 'L').replace(/Ð|Đ/g, 'D').replace(/[^A-ZÇĞİÖŞÜ ]/g, '');
    const kelimeler = s.split(/\s+/).filter(Boolean);
    const sonuc = [];
    for (const k of kelimeler) {
      const unlu = ch => /[AEIİOÖUÜ]/.test(ch);
      const yer = [];
      for (let i = 0; i < k.length; i++) if (unlu(k[i])) yer.push(i);
      if (!yer.length) continue;              // "FK", "SK" gibi kısaltmalar söylenmez
      let bas = 0;
      for (let v = 0; v < yer.length; v++) {
        let son = k.length;
        if (v + 1 < yer.length) { const ara = yer[v + 1] - yer[v] - 1; son = ara <= 1 ? yer[v] + 1 : yer[v + 1] - 1; }
        sonuc.push(k.slice(bas, son));
        bas = son;
      }
    }
    return sonuc.slice(0, 8);
  }

  /* ---------------------------------------------------------- TEZAHÜRAT */
  function tezahurat(metin, tekrar, guc) {
    if (!c || !metin) return;
    const h = heceler(metin);
    if (!h.length) return;
    const vurus = 0.36;
    let t = c.currentTime + 0.1;
    goster('🎵 ' + h.join('-') + '!');
    for (let r = 0; r < tekrar; r++) {
      h.forEach((hc, i) => {
        const son = i === h.length - 1;
        heceBagir(t, son ? vurus * 1.6 : vurus * 0.85, hc, guc);
        davul(t, 0.9);
        t += son ? vurus * 2 : vurus;
      });
      for (let k = 0; k < 3; k++) { alkis(t, guc); t += vurus * (k === 2 ? 1.5 : 0.5); }   // "ta-ta-ta"
    }
  }
  function takimTezahurati(takim, guc) { if (adlar[takim]) tezahurat(adlar[takim], 2, guc); }

  /* ------------------------------------------------------------ ARAYÜZ */
  function kur(ctx, hedef, gurultuTampon, secenek) {
    c = ctx; cikis = c.createGain(); cikis.gain.value = 0.9; cikis.connect(hedef);
    gurultu = gurultuTampon;
    goster = (secenek && secenek.goster) || goster;
    davulZaman = c.currentTime + 2; sonrakiTezahurat = c.currentTime + 8;
  }
  function mac(t) { adlar = [t.ev || '', t.dep || '']; sonrakiTezahurat = c ? c.currentTime + 6 : 0; }

  /* Sürekli atmosfer: davul deseni ("güm . güm . güm-güm-güm"), coşkuya göre
     hızlanır; ara ara iki takımın adıyla tezahürat; rakip atakta ıslık. */
  const DESEN = [1, 0, 1, 0, 1, 1, 1, 0];
  function adim(dt, d) {
    if (!c) return;
    cosku += ((d.cosku || 0) - cosku) * Math.min(1, dt * 1.5);
    const t = c.currentTime;
    if (d.oyunda && cosku > 0.12 && t >= davulZaman) {
      const aralik = 0.42 - cosku * 0.16;
      if (DESEN[davulAdim % DESEN.length]) davul(davulZaman, 0.45 + cosku * 0.5);
      if (cosku > 0.55 && davulAdim % 2 === 1) trampet(davulZaman, 0.35 + cosku * 0.4);
      davulAdim++;
      davulZaman = Math.max(t, davulZaman) + aralik;
    }
    if (d.oyunda && t >= sonrakiTezahurat) {
      takimTezahurati(Math.random() < 0.65 ? 0 : 1, 0.7 + cosku * 0.4);
      sonrakiTezahurat = t + 18 + Math.random() * 22 - cosku * 8;
    }
    islikBekle -= dt;
    if (d.depAtakta && cosku > 0.5 && islikBekle <= 0) { islik(t, 0.8); islikBekle = 9 + Math.random() * 6; }
  }

  function olay(o) {
    if (!c || !o) return;
    const t = c.currentTime;
    switch (o.tur) {
      case 'gol': {
        korna(t + 0.2, 1.4, 1); korna(t + 1.8, 0.9, 0.9); korna(t + 2.9, 1.6, 1);
        trampetTrileni(t + 0.4, 2.2, 1);
        daginikAlkis(t + 0.3, 4, 1);
        const golcu = o.kendiKalesine ? null : o.oyuncu;
        setTimeout(() => {
          if (golcu) tezahurat(golcu.replace(/^\p{L}\.\s+/u, ''), 3, 1.1);
          setTimeout(() => takimTezahurati(o.takim, 1.1), 6500);
        }, 3200);
        sonrakiTezahurat = t + 40;
        break;
      }
      case 'korner': trampetTrileni(t + 0.2, 1.4, 0.7); for (let i = 0; i < 6; i++) alkis(t + 0.4 + i * 0.36, 0.9); break;
      case 'penalti': trampetTrileni(t + 0.2, 2.6, 0.9); break;
      case 'kurtaris': case 'kacirdi': daginikAlkis(t + 0.5, 1.6, 0.6); break;
      case 'direk': korna(t + 0.3, 0.7, 0.7); break;
      case 'sari': case 'kirmizi': if (o.takim === 0) islik(t + 0.2, 1); else daginikAlkis(t + 0.2, 1.5, 0.7); break;
      case 'faul': if (o.takim === 1 && Math.random() < 0.5) islik(t + 0.1, 0.6); break;
      case 'devre': case 'bitis': daginikAlkis(t + 0.4, 5, 1); korna(t + 0.6, 1.2, 0.8); break;
      case 'baslama': case 'ikinciYari': trampetTrileni(t + 0.2, 1.6, 0.8); daginikAlkis(t + 0.2, 2.5, 0.8); break;
    }
  }

  const T = { kur, mac, adim, olay, heceler, tezahurat };
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
  if (kok) kok.FutbolTribun = T;
})(typeof window !== 'undefined' ? window : null);
