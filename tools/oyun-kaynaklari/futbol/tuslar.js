/* ============================================================================
 * FUTBOL 3D — ATANABİLİR TUŞLAR (klavye komutları)
 * ============================================================================
 * Kullanıcı isteği (06.12): "tanımlı tuşları kullanıcı kendi atadığı tuşlarla
 * oynayabilsin; işlevler birebir aynı çalışsın; ayarlar hesabında kalsın" ve
 * "oyun stilleri kısayol tuşlarından ayarlanabilsin, oyun akışı bozulmadan".
 *
 * Her komutun bir kimliği, adı, türü ve varsayılan tuşları (en çok 2) vardır:
 *   tur 'tut' → basılı tutuldukça etkin (hareket, pas, şut, koşu…)
 *   tur 'bas' → bir kez tetiklenir (duraklat, kamera, stil seçimi…)
 * Kullanıcının ataması { komut: [kod, kod?] } biçiminde saklanır; burada
 * eksik/bozuk kayıtlar varsayılanla tamamlanır, aynı tuş iki komutta olmaz.
 * Kodlar KeyboardEvent.code değerleridir (klavye düzeninden bağımsız).
 * ========================================================================= */
(function (kok) {
  'use strict';

  const STIL_TUSLARI = [
    ['dengeli', 'Dengeli'], ['kontra', 'Kontra Atak'], ['tamSavunma', 'Tam Savunma'], ['tamHucum', 'Tam Hücum'],
    ['topKontrol', 'Top Kontrolü'], ['yuksekPres', 'Yüksek Pres'], ['otobus', 'Katenaçyo']
  ];

  /* Sıra = Kontroller ekranındaki sıra. grup: ekranda başlık. */
  const KOMUTLAR = [
    { id: 'y', ad: 'Yukarı', tur: 'tut', grup: 'Hareket', tus: ['KeyW', 'ArrowUp'] },
    { id: 'a', ad: 'Aşağı', tur: 'tut', grup: 'Hareket', tus: ['KeyS', 'ArrowDown'] },
    { id: 'sol', ad: 'Sol', tur: 'tut', grup: 'Hareket', tus: ['KeyA', 'ArrowLeft'] },
    { id: 'sag', ad: 'Sağ', tur: 'tut', grup: 'Hareket', tus: ['KeyD', 'ArrowRight'] },
    { id: 'pas', ad: 'Pas (basılan yöne)', tur: 'tut', grup: 'Top', tus: ['KeyJ'] },
    { id: 'sut', ad: 'Şut (basılı tut = güç)', tur: 'tut', grup: 'Top', tus: ['KeyK'] },
    { id: 'ara', ad: 'Ara pas', tur: 'tut', grup: 'Top', tus: ['KeyL'] },
    { id: 'orta', ad: 'Orta', tur: 'tut', grup: 'Top', tus: ['KeyU', 'KeyI'] },
    { id: 'falso', ad: 'Falso (+ şut)', tur: 'tut', grup: 'Top', tus: ['KeyQ'] },
    { id: 'kos', ad: 'Koş', tur: 'tut', grup: 'Oyuncu', tus: ['ShiftLeft', 'ShiftRight'] },
    { id: 'degistir', ad: 'Oyuncu değiştir', tur: 'tut', grup: 'Oyuncu', tus: ['Space'] },
    { id: 'mudahale', ad: 'Müdahale (Koş + Müdahale = kayarak)', tur: 'tut', grup: 'Oyuncu', tus: ['KeyE'] },
    { id: 'duraklat', ad: 'Duraklat / menü', tur: 'bas', grup: 'Maç', tus: ['Escape', 'KeyP'] },
    { id: 'taktik', ad: 'Taktik paneli', tur: 'bas', grup: 'Maç', tus: ['KeyT'] },
    { id: 'degisiklik', ad: 'Oyuncu değişikliği', tur: 'bas', grup: 'Maç', tus: ['KeyY'] },
    { id: 'kamera', ad: 'Kamera açısı', tur: 'bas', grup: 'Maç', tus: ['KeyC'] },
    { id: 'spiker', ad: 'Spiker sesi', tur: 'bas', grup: 'Maç', tus: ['KeyM'] },
    { id: 'isimler', ad: 'Oyuncu isimleri', tur: 'bas', grup: 'Maç', tus: ['KeyN'] },
    { id: 'dizilisSonraki', ad: 'Sonraki diziliş', tur: 'bas', grup: 'Taktik kısayolları', tus: ['KeyF'] },
    { id: 'dizilisOnceki', ad: 'Önceki diziliş', tur: 'bas', grup: 'Taktik kısayolları', tus: ['KeyG'] }
  ].concat(STIL_TUSLARI.map(([st, ad], i) => ({ id: 'stil:' + st, ad: 'Stil: ' + ad, tur: 'bas', grup: 'Taktik kısayolları', tus: ['Digit' + (i + 1)] })));

  const KOMUT = new Map(KOMUTLAR.map(k => [k.id, k]));
  /* Atanamaz tuşlar: tarayıcı/işletim sistemi işlevleri. */
  const YASAK = new Set(['Tab', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight', 'ContextMenu', 'CapsLock', 'NumLock']);
  const KOD_RE = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9A-Za-z]+|Arrow(Up|Down|Left|Right)|F([1-9]|1[0-9]|2[0-4])|Shift(Left|Right)|Control(Left|Right)|Alt(Left|Right)|Space|Enter|Escape|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Minus|Equal|Bracket(Left|Right)|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash|IntlBackslash)$/;

  function atanabilir(kod) { return typeof kod === 'string' && KOD_RE.test(kod) && !YASAK.has(kod); }

  function varsayilan() {
    const o = {};
    for (const k of KOMUTLAR) o[k.id] = k.tus.slice();
    return o;
  }

  /* Kayıtlı atamayı temizle: bilinmeyen komut/geçersiz tuş atılır, eksik
     komut varsayılanını alır, bir tuş YALNIZ bir komutta kalır (ilk gelen). */
  function temizle(kayit) {
    const v = varsayilan();
    const o = {};
    const kullanilan = new Set();
    const kaynak = kayit && typeof kayit === 'object' ? kayit : {};
    for (const k of KOMUTLAR) {
      const ham = Array.isArray(kaynak[k.id]) ? kaynak[k.id] : v[k.id];
      o[k.id] = [];
      for (const kod of ham.slice(0, 2)) {
        if (atanabilir(kod) && !kullanilan.has(kod)) { o[k.id].push(kod); kullanilan.add(kod); }
      }
    }
    /* Kayıtta hiç tuşu kalmayan komut varsayılanını (boştaysa) geri alır. */
    for (const k of KOMUTLAR) {
      if (o[k.id].length) continue;
      for (const kod of v[k.id]) if (!kullanilan.has(kod)) { o[k.id].push(kod); kullanilan.add(kod); break; }
    }
    return o;
  }

  /* Tek tuş değişikliği. Yeni tuş başka komuttaysa oradan alınır (boşalan
     komut eski tuşu devralır — "yer değiştirme"). Dönüş: { tuslar, alinan }. */
  function ata(tuslar, komutId, sira, kod) {
    if (!KOMUT.has(komutId)) throw new Error('bilinmeyen komut: ' + komutId);
    if (!atanabilir(kod)) return { tuslar, hata: 'Bu tuş atanamaz' };
    const t = temizle(tuslar);
    const eski = t[komutId][sira] || null;
    let alinan = null;
    for (const k of KOMUTLAR) {
      if (k.id === komutId) continue;
      const i = t[k.id].indexOf(kod);
      if (i === -1) continue;
      alinan = k.id;
      if (eski && t[komutId].indexOf(eski) !== -1) t[k.id][i] = eski;   // yer değiştir
      else t[k.id].splice(i, 1);
    }
    const liste = t[komutId].filter(x => x !== kod);
    if (sira >= liste.length) liste.push(kod); else liste[sira] = kod;
    t[komutId] = liste.slice(0, 2);
    return { tuslar: temizle(t), alinan };
  }

  /* kod → komut kimliği haritası (oyun döngüsü bunu okur). */
  function harita(tuslar) {
    const t = temizle(tuslar), h = {};
    for (const k of KOMUTLAR) for (const kod of t[k.id]) h[kod] = k.id;
    return h;
  }

  const OZEL_AD = {
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Sol Shift', ShiftRight: 'Sağ Shift',
    ControlLeft: 'Sol Ctrl', ControlRight: 'Sağ Ctrl', AltLeft: 'Sol Alt', AltRight: 'Sağ Alt', Space: 'Boşluk', Escape: 'Esc',
    Enter: 'Enter', Backspace: '⌫', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';',
    Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/', IntlBackslash: '<', PageUp: 'PgUp', PageDown: 'PgDn', Delete: 'Del', Insert: 'Ins'
  };
  function tusAdi(kod) {
    if (!kod) return '—';
    if (OZEL_AD[kod]) return OZEL_AD[kod];
    if (/^Key[A-Z]$/.test(kod)) return kod.slice(3);
    if (/^Digit\d$/.test(kod)) return kod.slice(5);
    if (/^Numpad/.test(kod)) return 'Num ' + kod.slice(6);
    return kod;
  }
  /* "W / ↑" gibi kısa gösterim. */
  function komutTuslari(tuslar, id) { return (temizle(tuslar)[id] || []).map(tusAdi).join(' / ') || '—'; }

  /* Stil kısayollarının kısa özeti: varsayılan "1–7", değiştirilmişse ilk tuşlar. */
  function stilOzeti(tuslar) {
    const t = temizle(tuslar);
    const ilk = STIL_TUSLARI.map(([st]) => (t['stil:' + st] || [])[0]);
    const ard = ilk.every((k, i) => k === 'Digit' + (i + 1));
    return ard ? '1–' + ilk.length : ilk.map(tusAdi).join(',');
  }

  const T = { KOMUTLAR, STIL_TUSLARI, varsayilan, temizle, ata, harita, tusAdi, komutTuslari, stilOzeti, atanabilir };
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
  if (kok) kok.FutbolTuslar = T;
})(typeof window !== 'undefined' ? window : null);
