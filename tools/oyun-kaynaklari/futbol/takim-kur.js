/* ============================================================================
 * FUTBOL 3D — "TAKIMINI OLUŞTUR" EKRANI
 * ============================================================================
 * Kullanıcı istekleri (06.12, 17.12): takım adı, oyuncu adları, forma
 * renkleri, diziliş, oyun stili ve kendi tuşları; "takımı oluştur ve
 * ayarları kaydet" ile isim verilerek hesaba kaydedilir; sonradan düzenlenir
 * ve silinir; hesap başına en çok 10 kayıt. Mevcut takımlardan oyuncu
 * alınabilir: HER TAKIMDAN EN ÇOK 1 oyuncu, yeri (mevkisi) seçilir ve
 * sonradan değiştirilebilir.
 *
 *   FutbolTakimKur.kur({ kap, M, formaHTML, yakala, sec(kayit), geri(), tik() })
 *   FutbolTakimKur.ac()            → listeyi yükleyip gösterir
 *   FutbolTakimKur.yukle()         → kayıtları yükler (Promise)
 *   FutbolTakimKur.liste()         → son yüklenen kayıtlar [{ id, ad, veri }]
 * Kayıt biçimi: { id, ad, veri: { takim: <motor ozelTakim>, tuslar } }.
 * Saklama: FutbolHesap (hesap.js). Maç kuralları: motorun ozelTakimTemizle'si.
 * ========================================================================= */
(function (kok) {
  'use strict';

  let S = null;              // kur() seçenekleri
  let kayitlar = [];         // son yüklenen liste
  let hesap = false;         // kayıtlar üyenin hesabında mı
  let taslak = null;         // düzenlenen kayıt: { id, takim, tuslar }
  let transfer = null;       // açık oyuncu seçici: { slot, lig, kulup }
  let mesaj = '';

  const RENK_AD = [['forma', 'Forma'], ['ikinci', 'Şerit'], ['sort', 'Şort'], ['corap', 'Çorap']];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function $(sec) { return S.kap.querySelector(sec); }

  function bosTakim() {
    const M = S.M;
    return { ad: '', kisa: '', dizilis: '4-3-3', stil: 'dengeli',
      renk: { forma: '#00cec9', ikinci: '#ffffff', sort: '#1d2a44', corap: '#00cec9' },
      oyuncular: M.kadroMevkileri('4-3-3').map((m, i) => ({ ad: '', no: [1, 2, 4, 5, 3, 8, 6, 10, 7, 9, 11, 12, 13, 14, 15, 16][i], kaynak: null })) };
  }
  /* Kulüp sekmeleri: kurgusal kulüpler + gerçek ligler. */
  function sekmeler() {
    const M = S.M;
    return [{ id: '', ad: 'Kurgusal', kulupler: M.KULUPLER.map((k, i) => i).filter(i => !M.KULUPLER[i].lig) }]
      .concat(M.LIGLER.map(l => ({ id: l.id, ad: l.ad.replace(/^Trendyol /, ''), kulupler: l.kulupler })));
  }
  function transferSayisi(t) { return t.oyuncular.filter(o => o.kaynak).length; }

  /* ------------------------------------------------------------ LİSTE */
  function yukle() {
    return FutbolHesap.takimlar().then(r => {
      kayitlar = (r.takimlar || []).filter(k => k && k.veri && k.veri.takim);
      hesap = !!r.hesap;
      return r;
    });
  }
  function ac() {
    taslak = null; transfer = null;
    S.kap.innerHTML = '<div class="kutu"><div class="tk-bos">Kayıtlar yükleniyor…</div></div>';
    return yukle().then(r => {
      if (!r.ok) mesaj = '⚠️ Kayıtlar alınamadı: ' + r.hata;
      cizListe();
    });
  }
  function cizListe() {
    const dolu = kayitlar.length >= FutbolHesap.SINIR;
    S.kap.innerHTML = '<div class="kutu">' +
      '<div class="baslik"><div class="logo">🛡️</div><div><h1>TAKIMINI <span>OLUŞTUR</span></h1><p>Kendi takımın: adı, oyuncuları, renkleri, taktiği ve tuşları</p></div></div>' +
      '<div class="tk-hesap ' + (hesap ? 'ok' : '') + '">' + (hesap ? '☁️ Kayıtların hesabında saklanır — her cihazda, çıkış yapsan da durur.'
        : '💾 Misafir: kayıtlar bu tarayıcıda saklanır. Üye girişi yaparsan hesabına kaydedilir.') + '</div>' +
      (mesaj ? '<div class="tk-mesaj">' + esc(mesaj) + '</div>' : '') +
      '<div class="tk-liste">' + (kayitlar.length ? kayitlar.map(k => {
        const t = k.veri.takim;
        return '<div class="tk-kart">' + S.formaHTML(t.renk) + '<span class="tk-bilgi"><b>' + esc(k.ad) + '</b><small>' + esc(t.dizilis) + ' · ' +
          esc((S.M.STILLER[t.stil] || {}).tr || t.stil) + ' · ' + transferSayisi(t) + ' transfer</small></span>' +
          '<button class="btn btn-p" data-tko-sec="' + k.id + '">▶ Seç</button><button class="btn" data-tko-duzenle="' + k.id + '">✏️</button>' +
          '<button class="btn" data-tko-sil="' + k.id + '" title="Sil">🗑</button></div>';
      }).join('') : '<div class="tk-bos">Henüz kayıtlı takımın yok. İlk takımını oluştur!</div>') + '</div>' +
      '<div class="kurulum-alt"><button class="btn" data-tko-geri>← Geri</button>' +
      '<button class="btn btn-p" data-tko-yeni' + (dolu ? ' disabled title="En çok ' + FutbolHesap.SINIR + ' kayıt"' : '') + '>＋ Yeni takım (' + kayitlar.length + '/' + FutbolHesap.SINIR + ')</button></div></div>';
    mesaj = '';
  }

  /* ---------------------------------------------------------- DÜZENLE */
  function duzenle(kayit) {
    const v = kayit && kayit.veri;
    taslak = { id: kayit ? kayit.id : null, takim: JSON.parse(JSON.stringify(v ? v.takim : bosTakim())), tuslar: v && v.tuslar ? v.tuslar : null };
    while (taslak.takim.oyuncular.length < S.M.OZEL_OYUNCU) taslak.takim.oyuncular.push({ ad: '', no: 0, kaynak: null });
    transfer = null;
    cizDuzenle();
  }
  function cizDuzenle() {
    const M = S.M, t = taslak.takim;
    const mevkiler = M.kadroMevkileri(t.dizilis);
    S.kap.innerHTML = '<div class="kutu tk-duzen">' +
      '<div class="baslik"><div class="logo">🛡️</div><div><h1>' + (taslak.id ? 'TAKIMI <span>DÜZENLE</span>' : 'YENİ <span>TAKIM</span>') + '</h1><p>Her takımdan en çok 1 oyuncu alabilirsin</p></div></div>' +
      '<div class="iki-sutun"><div><div class="etiket">Takım adı</div><input class="tk-girdi" data-tko-alan="ad" maxlength="32" placeholder="Örn. Yıldızlar FK" value="' + esc(t.ad) + '">' +
      '<div class="etiket">Kısa ad (skor tabelası)</div><input class="tk-girdi kisa" data-tko-alan="kisa" maxlength="3" placeholder="YLD" value="' + esc(t.kisa) + '"></div>' +
      '<div><div class="etiket">Forma renkleri</div><div class="tk-renkler">' + S.formaHTML(t.renk) +
      RENK_AD.map(([k, ad]) => '<label>' + ad + '<input type="color" data-tko-renk="' + k + '" value="' + esc(t.renk[k]) + '"></label>').join('') + '</div></div></div>' +
      '<div class="iki-sutun"><div><div class="etiket">Diziliş</div><div class="seg">' + M.DIZILIS_ADLARI.map(d => '<button data-tko-diz="' + d + '" class="' + (t.dizilis === d ? 'on' : '') + '">' + d + '</button>').join('') + '</div></div>' +
      '<div><div class="etiket">Oyun stili</div><div class="seg">' + M.STIL_ADLARI.map(s => '<button data-tko-stil="' + s + '" title="' + esc(M.STILLER[s].aciklama) + '" class="' + (t.stil === s ? 'on' : '') + '">' + M.STILLER[s].tr + '</button>').join('') + '</div></div></div>' +
      '<div class="etiket">Oyuncular — ilk 11 as, son 5 yedek (' + transferSayisi(t) + ' transfer)</div><div class="tk-oyuncular">' +
      mevkiler.map((m, i) => oyuncuSatiri(t, mevkiler, m, i)).join('') + '</div>' +
      (transfer ? transferHTML() : '') +
      '<details class="tk-tuslar"' + (taslak.tuslarAcik ? ' open' : '') + '><summary>🎮 Bu takımla kullanacağın tuşlar</summary><div id="tkoTuslar"></div></details>' +
      (mesaj ? '<div class="tk-mesaj">' + esc(mesaj) + '</div>' : '') +
      '<div class="kurulum-alt"><button class="btn" data-tko-vazgec>← Vazgeç</button><button class="btn btn-p" data-tko-kaydet>💾 Takımı oluştur ve ayarları kaydet</button></div></div>';
    mesaj = '';
    const td = $('#tkoTuslar');
    FutbolTusDuzenleyici.ciz(td, taslak.tuslar, { yakala: S.yakala, kaydet: tl => { taslak.tuslar = tl; } });
    $('details.tk-tuslar').addEventListener('toggle', e => { taslak.tuslarAcik = e.target.open; });
  }
  function oyuncuSatiri(t, mevkiler, m, i) {
    const o = t.oyuncular[i];
    const k = o.kaynak ? S.M.KULUPLER[o.kaynak.kulup] : null;
    return '<div class="tk-oyuncu' + (i === 11 ? ' yedek-bas' : '') + (transfer && transfer.slot === i ? ' secili' : '') + '">' +
      '<span class="tk-mevki">' + m + '</span>' +
      '<input class="tk-no" type="number" min="1" max="99" data-tko-no="' + i + '" value="' + (o.no || '') + '" aria-label="Forma no">' +
      '<input class="tk-ad" data-tko-ad="' + i + '" maxlength="24" placeholder="' + (k ? esc(S.M.kadroUret(o.kaynak.kulup)[o.kaynak.oyuncu].ad) : 'Oyuncu ' + (i + 1)) + '" value="' + esc(o.ad) + '">' +
      (k ? '<span class="tk-transfer" title="' + esc(k.ad) + ' kadrosundan">🔁 ' + esc(k.kisa) + '</span>' +
        '<select data-tko-yer="' + i + '" title="Yerini değiştir">' + mevkiler.map((mm, j) => '<option value="' + j + '"' + (j === i ? ' selected' : '') + '>' + (j + 1) + '. ' + mm + '</option>').join('') + '</select>' +
        '<button class="btn mini" data-tko-birak="' + i + '" title="Transferi geri al">✕</button>'
        : '<button class="btn mini" data-tko-al="' + i + '">⇄ Oyuncu al</button>') + '</div>';
  }
  function transferHTML() {
    const M = S.M, t = taslak.takim;
    const sk = sekmeler();
    const sekme = sk.find(s => s.id === transfer.lig) || sk[0];
    let s = '<div class="tk-secici"><div class="tk-secici-bas"><b>' + (transfer.slot + 1) + '. sıraya (' + M.kadroMevkileri(t.dizilis)[transfer.slot] + ') oyuncu seç</b>' +
      '<button class="btn mini" data-tko-kapat>✕ Kapat</button></div>' +
      '<div class="ligSekme">' + sk.map(x => '<button data-tko-lig="' + x.id + '"' + (x === sekme ? ' class="on"' : '') + '>' + esc(x.ad) + '</button>').join('') + '</div>';
    if (transfer.kulup == null) {
      const kullanilan = new Map(t.oyuncular.map((o, i) => [o.kaynak ? o.kaynak.kulup : -1, i]));
      s += '<div class="takimlar">' + sekme.kulupler.map(ki => {
        const k = M.KULUPLER[ki];
        const dolu = kullanilan.has(ki);
        return '<button class="takim' + (dolu ? ' alindi' : '') + '" data-tko-kulup="' + ki + '">' + S.formaHTML(k.ic) + '<span><b>' + esc(k.ad) + '</b><small>' +
          (dolu ? '✓ ' + (kullanilan.get(ki) + 1) + '. sırada oyuncun var' : 'Güç ' + k.guc) + '</small></span></button>';
      }).join('') + '</div>';
    } else {
      const k = M.KULUPLER[transfer.kulup];
      s += '<div class="tk-secici-kulup"><button class="btn mini" data-tko-kulup-geri>← Kulüpler</button> <b>' + esc(k.ad) + '</b> kadrosu</div><div class="tk-kadro">' +
        M.kadroUret(transfer.kulup).map((v, j) => '<button data-tko-oyuncu="' + j + '"><span class="tk-mevki">' + v.mevki + '</span><b>' + esc(v.tamAd || v.ad) + '</b><small>#' + v.no +
          ' · Hız ' + v.hiz + ' · Şut ' + v.sut + ' · Pas ' + v.pas + '</small></button>').join('') + '</div>';
    }
    return s + '</div>';
  }

  /* ------------------------------------------------------------ OLAYLAR */
  function tikla(e) {
    const d = e.target.closest('button, [data-tko-sec]');
    if (!d || !S.kap.contains(d)) return;
    const v = n => d.dataset[n];
    if (v('tkoGeri') != null) return S.geri();
    if (v('tkoYeni') != null) { S.tik(); return duzenle(null); }
    if (v('tkoDuzenle')) { S.tik(); return duzenle(kayitlar.find(k => String(k.id) === v('tkoDuzenle'))); }
    if (v('tkoSec')) { S.tik(); const k = kayitlar.find(x => String(x.id) === v('tkoSec')); if (k) S.sec(k); return; }
    if (v('tkoSil')) {
      const k = kayitlar.find(x => String(x.id) === v('tkoSil'));
      if (!k || !kok.confirm('"' + k.ad + '" silinsin mi? Bu geri alınamaz.')) return;
      return FutbolHesap.takimSil(k.id).then(r => { mesaj = r.ok ? '🗑 "' + k.ad + '" silindi.' : '⚠️ Silinemedi: ' + r.hata; return ac(); });
    }
    if (!taslak) return;
    const t = taslak.takim;
    if (v('tkoVazgec') != null) { S.tik(); return ac(); }
    if (v('tkoKaydet') != null) return kaydet();
    if (v('tkoDiz')) { t.dizilis = v('tkoDiz'); S.tik(); return cizDuzenle(); }
    if (v('tkoStil')) { t.stil = v('tkoStil'); S.tik(); return cizDuzenle(); }
    if (v('tkoAl')) { transfer = { slot: +v('tkoAl'), lig: (transfer && transfer.lig) || '', kulup: null }; S.tik(); return cizDuzenle(); }
    if (v('tkoBirak')) { t.oyuncular[+v('tkoBirak')].kaynak = null; S.tik(); return cizDuzenle(); }
    if (v('tkoKapat') != null) { transfer = null; return cizDuzenle(); }
    if (v('tkoLig') != null) { transfer.lig = v('tkoLig'); transfer.kulup = null; return cizDuzenle(); }
    if (v('tkoKulupGeri') != null) { transfer.kulup = null; return cizDuzenle(); }
    if (v('tkoKulup')) { transfer.kulup = +v('tkoKulup'); S.tik(); return cizDuzenle(); }
    if (v('tkoOyuncu')) return oyuncuAl(+v('tkoOyuncu'));
  }
  /* Kulüp başına bir oyuncu: aynı kulüpten başka bir oyuncu varsa onun yerini alır. */
  function oyuncuAl(j) {
    const t = taslak.takim, ki = transfer.kulup;
    const eski = t.oyuncular.findIndex((o, i) => o.kaynak && o.kaynak.kulup === ki && i !== transfer.slot);
    if (eski !== -1) {
      if (!kok.confirm(S.M.KULUPLER[ki].ad + ' kadrosundan zaten bir oyuncun var (' + (eski + 1) + '. sıra). Her takımdan yalnız 1 oyuncu alınabilir — onun yerine bu oyuncu gelsin mi?')) return;
      t.oyuncular[eski].kaynak = null;
    }
    const v = S.M.kadroUret(ki)[j];
    const o = t.oyuncular[transfer.slot];
    o.kaynak = { kulup: ki, oyuncu: j };
    o.ad = v.ad;
    if (!o.no) o.no = v.no;
    mesaj = '🔁 ' + (v.tamAd || v.ad) + ' (' + S.M.KULUPLER[ki].kisa + ') ' + (transfer.slot + 1) + '. sıraya yerleşti.';
    transfer = null;
    S.tik();
    cizDuzenle();
  }
  function girdi(e) {
    if (!taslak) return;
    const d = e.target, t = taslak.takim;
    if (d.dataset.tkoAlan) t[d.dataset.tkoAlan] = d.value;
    else if (d.dataset.tkoAd != null) t.oyuncular[+d.dataset.tkoAd].ad = d.value;
    else if (d.dataset.tkoNo != null) t.oyuncular[+d.dataset.tkoNo].no = Math.max(0, Math.min(99, Math.floor(+d.value) || 0));
    else if (d.dataset.tkoRenk) { t.renk[d.dataset.tkoRenk] = d.value; const f = S.kap.querySelector('.tk-renkler .forma'); if (f) f.outerHTML = S.formaHTML(t.renk); }
  }
  /* Yer değiştir: transfer oyuncusu seçilen sıraya geçer, oradaki oyuncu onun eski yerine. */
  function degisim(e) {
    const d = e.target;
    if (!taslak || d.dataset.tkoYer == null) return;
    const a = +d.dataset.tkoYer, b = +d.value, o = taslak.takim.oyuncular;
    [o[a], o[b]] = [o[b], o[a]];
    S.tik();
    cizDuzenle();
  }

  function kaydet() {
    const t = taslak.takim;
    const temiz = S.M.ozelTakimTemizle(t);
    if (!temiz) { mesaj = '⚠️ Takıma bir ad ver.'; return cizDuzenle(); }
    const dugme = $('[data-tko-kaydet]');
    if (dugme) { dugme.disabled = true; dugme.textContent = 'Kaydediliyor…'; }
    return FutbolHesap.takimKaydet({ id: taslak.id, ad: temiz.ad, veri: { takim: temiz, tuslar: taslak.tuslar } }).then(r => {
      if (!r.ok) { mesaj = '⚠️ Kaydedilemedi: ' + r.hata; return cizDuzenle(); }
      mesaj = '✅ "' + temiz.ad + '" kaydedildi' + (r.hesap ? ' (hesabında)' : ' (bu tarayıcıda)') + '. ▶ Seç ile maça çıkabilirsin.';
      return ac();
    });
  }

  function kur(secenek) {
    S = secenek;
    S.kap.addEventListener('click', tikla);
    S.kap.addEventListener('input', girdi);
    S.kap.addEventListener('change', degisim);
  }

  kok.FutbolTakimKur = { kur, ac, yukle, liste: () => kayitlar.slice() };
})(window);
