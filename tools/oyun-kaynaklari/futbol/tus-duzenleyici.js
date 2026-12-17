/* ============================================================================
 * FUTBOL 3D — TUŞ ATAMA DÜZENLEYİCİSİ (Ayarlar › Kontroller ve Takımını Oluştur)
 * ============================================================================
 * Kullanıcı isteği (06.12): her komutun tuşunun yanında bir DEĞİŞTİR simgesi;
 * tıklayınca mevcut tuş renk değiştirir (pembe), yeni tuşa basılır, yeşil ✓
 * ile onaylanınca sistemdeki tuşun yerine oyuncunun tuşu birebir çalışır.
 *
 *   FutbolTusDuzenleyici.ciz(kap, tuslar, { kaydet(tuslar), yakala })
 *     kap    : düzenleyicinin çizileceği öğe (bir kez bağlanır, yeniden çizilir)
 *     tuslar : FutbolTuslar biçiminde atama (null = varsayılan)
 *     kaydet : onaylanan her değişiklikte yeni atamayla çağrılır
 *     yakala : { aktif } — tuş beklenirken oyunun klavye dinleyicisi susar
 * Çakışma kuralı FutbolTuslar.ata'dadır: yeni tuş başka komuttaysa yer değiştirirler.
 * ========================================================================= */
(function (kok) {
  'use strict';
  const T = kok.FutbolTuslar;

  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function tusHTML(d, komut, sira, kod) {
    const b = d.bekleyen;
    const buMu = b && b.komut === komut && b.sira === sira;
    if (!buMu) {
      return '<span class="td-tus"><kbd>' + esc(T.tusAdi(kod)) + '</kbd><button class="td-kalem" data-td-duzenle="' + komut + '|' + sira +
        '" title="Bu tuşu değiştir" aria-label="' + esc(T.tusAdi(kod)) + ' tuşunu değiştir">✏️</button></span>';
    }
    if (!b.kod) return '<span class="td-tus bekliyor"><kbd>Tuşa bas…</kbd><button class="td-iptal" data-td-iptal title="Vazgeç">✕</button></span>';
    return '<span class="td-tus yeni"><kbd>' + esc(T.tusAdi(b.kod)) + '</kbd><button class="td-onay" data-td-onay title="Onayla">✓</button>' +
      '<button class="td-iptal" data-td-iptal title="Vazgeç">✕</button></span>';
  }

  function html(d) {
    const t = T.temizle(d.tuslar);
    let grup = null, s = '<div class="td">';
    for (const k of T.KOMUTLAR) {
      if (k.grup !== grup) { grup = k.grup; s += '<div class="td-grup">' + esc(grup) + '</div>'; }
      const kodlar = t[k.id];
      s += '<div class="td-satir"><span class="td-ad">' + esc(k.ad) + '</span><span class="td-tuslar">' +
        kodlar.map((kod, i) => tusHTML(d, k.id, i, kod)).join('') +
        (kodlar.length < 2 ? (d.bekleyen && d.bekleyen.komut === k.id && d.bekleyen.sira === kodlar.length
          ? tusHTML(d, k.id, kodlar.length, null)
          : '<button class="td-ekle" data-td-duzenle="' + k.id + '|' + kodlar.length + '" title="İkinci tuş ekle">＋</button>') : '') +
        '</span></div>';
    }
    return s + '</div><div class="td-alt"><button class="btn" data-td-sifirla>↺ Varsayılan tuşlar</button><span class="td-not" aria-live="polite">' + esc(d.not || '') + '</span></div>';
  }

  function ciz(kap, tuslar, secenek) {
    if (!kap._td) {
      kap._td = { tuslar: null, bekleyen: null, not: '', secenek: null };
      kap.addEventListener('click', e => tikla(kap, e));
      window.addEventListener('keydown', e => tusYakala(kap, e), true);
    }
    const d = kap._td;
    d.tuslar = T.temizle(tuslar);
    d.secenek = secenek || {};
    yenile(kap);
  }

  function yenile(kap) {
    const d = kap._td;
    if (d.secenek.yakala) d.secenek.yakala.aktif = !!d.bekleyen && kap.isConnected;
    kap.innerHTML = html(d);
  }

  function tikla(kap, e) {
    const d = kap._td;
    const duz = e.target.closest('[data-td-duzenle]');
    if (duz) {
      const [komut, sira] = duz.dataset.tdDuzenle.split('|');
      d.bekleyen = { komut, sira: Number(sira), kod: null };
      d.not = 'Yeni tuşa bas (Esc dahil her tuş atanabilir; vazgeçmek için ✕).';
      return yenile(kap);
    }
    if (e.target.closest('[data-td-iptal]')) { d.bekleyen = null; d.not = ''; return yenile(kap); }
    if (e.target.closest('[data-td-onay]')) return onayla(kap);
    if (e.target.closest('[data-td-sifirla]')) {
      d.bekleyen = null;
      d.tuslar = T.varsayilan();
      d.not = 'Varsayılan tuşlara dönüldü ✓';
      if (d.secenek.kaydet) d.secenek.kaydet(d.tuslar);
      return yenile(kap);
    }
  }

  function tusYakala(kap, e) {
    const d = kap._td;
    if (!d || !d.bekleyen || d.bekleyen.kod || !kap.isConnected) return;
    e.preventDefault();
    e.stopPropagation();
    if (!T.atanabilir(e.code)) { d.not = '"' + (e.key || e.code) + '" atanamaz, başka bir tuş dene.'; return yenile(kap); }
    d.bekleyen.kod = e.code;
    d.not = 'Doğruysa yeşil ✓ ile onayla.';
    yenile(kap);
  }

  function onayla(kap) {
    const d = kap._td, b = d.bekleyen;
    if (!b || !b.kod) return;
    const r = T.ata(d.tuslar, b.komut, b.sira, b.kod);
    if (r.hata) { d.not = r.hata; return yenile(kap); }
    d.tuslar = r.tuslar;
    d.bekleyen = null;
    const alinan = r.alinan && T.KOMUTLAR.find(k => k.id === r.alinan);
    d.not = alinan ? '"' + T.tusAdi(b.kod) + '" önce "' + alinan.ad + '" komutundaydı — tuşlar yer değiştirdi ✓' : 'Kaydedildi ✓';
    if (d.secenek.kaydet) d.secenek.kaydet(d.tuslar);
    yenile(kap);
  }

  kok.FutbolTusDuzenleyici = { ciz };
})(window);
