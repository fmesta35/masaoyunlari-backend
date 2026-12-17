/* ============================================================================
 * FUTBOL 3D — HESAP KÖPRÜSÜ ("Takımını Oluştur" kayıtları ve tuş atamaları)
 * ============================================================================
 * Kullanıcı isteği (06.12): kayıtlar ve atanan tuşlar ÜYENİN HESABINDA kalsın
 * (çıkış yapıp yeniden girince de), düzenlenip silinebilsin, en çok 10 kayıt.
 *
 * Oyun sitenin kendi kökeninde bir iframe'de açılır; oturum jetonu sitenin
 * localStorage'ındadır (js/scores.js ile aynı anahtar). Site masaoyunlari.com.tr
 * üzerinden açıldıysa ve üye girişi varsa veri Yöncü'deki social.php →
 * futbol.php uçlarına yazılır (MySQL). Misafirde ya da başka bir adreste
 * (yerel geliştirme, Render kopyası) aynı veri bu tarayıcıda (localStorage)
 * tutulur. Her istek Promise döner: { ok, ..., hesap: true|false, hata? }.
 * ========================================================================= */
(function (kok) {
  'use strict';

  const SINIR = 10;
  const JETON = 'gv-auth-token';
  const YEREL_TAKIM = 'futbol3d-takimlar', YEREL_AYAR = 'futbol3d-hesap-ayar';
  const YONCU = /(^|\.)masaoyunlari\.com\.tr$/i.test(location.hostname);

  function jeton() { try { return localStorage.getItem(JETON); } catch (_) { return null; } }
  function hesapVar() { return YONCU && !!jeton(); }
  function yerelOku(anahtar, yedek) { try { return JSON.parse(localStorage.getItem(anahtar) || 'null') || yedek; } catch (_) { return yedek; } }
  function yerelYaz(anahtar, v) { try { localStorage.setItem(anahtar, JSON.stringify(v)); return true; } catch (_) { return false; } }

  /* social.php?action=futbol… (Bearer + X-GV-Token: FastCGI Authorization'ı geçirmeyebilir). */
  function istek(eylem, govde) {
    const t = jeton();
    const ayar = { cache: 'no-store', headers: { Authorization: 'Bearer ' + t, 'X-GV-Token': t } };
    if (govde) { ayar.method = 'POST'; ayar.headers['Content-Type'] = 'application/json'; ayar.body = JSON.stringify(govde); }
    return fetch('/api/social.php?action=' + eylem + '&token=' + encodeURIComponent(t), ayar)
      .then(r => r.json())
      .then(d => { if (!d || !d.ok) throw new Error((d && d.error) || 'Sunucu yanıt vermedi'); return d; });
  }

  /* ---- takımlar ---- */
  function takimlar() {
    if (!hesapVar()) return Promise.resolve({ ok: true, hesap: false, takimlar: yerelOku(YEREL_TAKIM, []) });
    return istek('futbolTakimlar').then(d => ({ ok: true, hesap: true, takimlar: d.takimlar || [] }))
      .catch(e => ({ ok: false, hesap: true, hata: e.message, takimlar: [] }));
  }
  function takimKaydet(kayit) {
    if (!hesapVar()) {
      const liste = yerelOku(YEREL_TAKIM, []);
      const simdi = Date.now();
      let t = kayit.id ? liste.find(x => x.id === kayit.id) : null;
      if (!t) {
        if (liste.length >= SINIR) return Promise.resolve({ ok: false, hesap: false, hata: 'En çok ' + SINIR + ' takım kaydedebilirsiniz; önce birini silin.' });
        t = { id: simdi };
        liste.push(t);
      }
      Object.assign(t, { ad: kayit.ad, veri: kayit.veri, guncelleme: simdi });
      liste.sort((a, b) => b.guncelleme - a.guncelleme);
      return Promise.resolve(yerelYaz(YEREL_TAKIM, liste) ? { ok: true, hesap: false, takim: t } : { ok: false, hesap: false, hata: 'Tarayıcı kaydı engelledi' });
    }
    return istek('futbolTakimKaydet', { id: kayit.id || 0, ad: kayit.ad, veri: kayit.veri })
      .then(d => ({ ok: true, hesap: true, takim: d.takim }))
      .catch(e => ({ ok: false, hesap: true, hata: e.message }));
  }
  function takimSil(id) {
    if (!hesapVar()) {
      yerelYaz(YEREL_TAKIM, yerelOku(YEREL_TAKIM, []).filter(x => x.id !== id));
      return Promise.resolve({ ok: true, hesap: false });
    }
    return istek('futbolTakimSil', { id }).then(() => ({ ok: true, hesap: true })).catch(e => ({ ok: false, hesap: true, hata: e.message }));
  }

  /* ---- hesap ayarları (tuş atamaları) ---- */
  function ayarAl() {
    if (!hesapVar()) return Promise.resolve({ ok: true, hesap: false, veri: yerelOku(YEREL_AYAR, null) });
    return istek('futbolAyar').then(d => ({ ok: true, hesap: true, veri: d.veri || null }))
      .catch(e => ({ ok: false, hesap: true, hata: e.message, veri: null }));
  }
  function ayarKaydet(veri) {
    if (!hesapVar()) return Promise.resolve({ ok: yerelYaz(YEREL_AYAR, veri), hesap: false });
    return istek('futbolAyarKaydet', { veri }).then(() => ({ ok: true, hesap: true })).catch(e => ({ ok: false, hesap: true, hata: e.message }));
  }

  kok.FutbolHesap = { SINIR, hesapVar, takimlar, takimKaydet, takimSil, ayarAl, ayarKaydet };
})(window);
