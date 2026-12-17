/* ============================================================================
 * FUTBOL 3D — MAÇ MOTORU (saf JavaScript; çizim yok, three.js'e bağlı değil)
 * ============================================================================
 * Kaynak oyun: tools/oyun-kaynaklari/futbol/orijinal.html ("Apex Pitch 3D").
 * Oradaki top fiziği, pas/şut/müdahale ve kaleci mantığı buraya taşındı ve
 * kullanıcı isteğiyle (28.11) genişletildi:
 *   · Şut ve pas OYUNCUNUN BASTIĞI YÖNE gider (tuş yoksa baktığı yöne);
 *     kaleye ya da rakip sahaya kendiliğinden yönlendirme YOK.
 *   · Ofsayt (pas anındaki konuma göre, topa ilk dokunan), faul, frikik,
 *     ceza sahasında faul → penaltı, sarı/kırmızı kart, sözlü uyarı,
 *     ikinci sarıdan kırmızı, hakemin arada bir HATALI kararı.
 *   · Maç başına 3 oyuncu değişikliği, değiştirilebilir diziliş (özel
 *     diziliş dahil), oyun stilleri: dengeli, kontra atak, tam savunma,
 *     tam hücum, top kontrolü, yüksek pres, otobüsü çek.
 *   · Her şey bir OLAY akışı üretir (gol, kurtarış, faul, kart …): spiker,
 *     seyirci sesleri, kamera ve arayüz bu akışı dinler.
 *
 * Koordinatlar: x saha boyu (−52.5…52.5), z saha eni (−34…34), y yukarı.
 * Takım 0 kullanıcının takımıdır (ev sahibi); ilk yarı +x yönüne hücum eder.
 *
 * Tarayıcıda window.FutbolMotor, Node'da module.exports (testler için).
 * ========================================================================= */
(function (kok) {
  'use strict';

  /* ------------------------------------------------------------ SABİTLER */
  const SAHA_BOY = 105, SAHA_EN = 68;
  const YB = SAHA_BOY / 2, YE = SAHA_EN / 2;          // yarı boy / yarı en
  const KALE_EN = 7.32, KALE_YUK = 2.44, KALE_DER = 2.4;
  const CEZA_BOY = 16.5, CEZA_EN = 40.32 / 2;         // ceza sahası (yarı en)
  const PENALTI_NOKTA = 11;
  const TOP_R = 0.28;
  const DEGISIKLIK_HAKKI = 3;

  function kis(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function ara(a, b, t) { return a + (b - a) * t; }
  function uzak(x1, z1, x2, z2) { return Math.hypot(x2 - x1, z2 - z1); }
  function aciFark(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

  /* Tohumlu rastgele (testler aynı maçı yeniden üretebilsin). */
  function rastgeleUret(tohum) {
    let s = (tohum >>> 0) || 0x9e3779b9;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------------------------------------------------- DİZİLİŞLER
     Koordinatlar "+x yönüne hücum eden takım" içindir (kale −48'de).
     Her dizilişte 11 yer: 0 kaleci, sonra savunmadan hücuma. */
  const DIZILISLER = {
    '4-4-2': [
      ['KL', -48, 0],
      ['SLB', -35, -22], ['STP', -38, -8], ['STP', -38, 8], ['SĞB', -35, 22],
      ['SLO', -19, -22], ['MO', -21, -7], ['MO', -21, 7], ['SĞO', -19, 22],
      ['FV', -4, -8], ['FV', -4, 8]
    ],
    '4-3-3': [
      ['KL', -48, 0],
      ['SLB', -34, -22], ['STP', -37, -8], ['STP', -37, 8], ['SĞB', -34, 22],
      ['MO', -18, -13], ['DOS', -23, 0], ['MO', -18, 13],
      ['SLK', -6, -21], ['FV', -3, 0], ['SĞK', -6, 21]
    ],
    '4-2-3-1': [
      ['KL', -48, 0],
      ['SLB', -35, -22], ['STP', -38, -8], ['STP', -38, 8], ['SĞB', -35, 22],
      ['DOS', -25, -8], ['DOS', -25, 8],
      ['SLK', -11, -21], ['OOS', -13, 0], ['SĞK', -11, 21],
      ['FV', -3, 0]
    ],
    '4-1-4-1': [
      ['KL', -48, 0],
      ['SLB', -35, -22], ['STP', -38, -8], ['STP', -38, 8], ['SĞB', -35, 22],
      ['DOS', -28, 0],
      ['SLO', -16, -22], ['MO', -18, -7], ['MO', -18, 7], ['SĞO', -16, 22],
      ['FV', -3, 0]
    ],
    '3-5-2': [
      ['KL', -48, 0],
      ['STP', -37, -15], ['STP', -39, 0], ['STP', -37, 15],
      ['SLKB', -21, -25], ['MO', -23, -9], ['OOS', -14, 0], ['MO', -23, 9], ['SĞKB', -21, 25],
      ['FV', -4, -8], ['FV', -4, 8]
    ],
    '3-4-3': [
      ['KL', -48, 0],
      ['STP', -37, -15], ['STP', -39, 0], ['STP', -37, 15],
      ['SLO', -20, -24], ['MO', -22, -7], ['MO', -22, 7], ['SĞO', -20, 24],
      ['SLK', -6, -19], ['FV', -3, 0], ['SĞK', -6, 19]
    ],
    '5-3-2': [
      ['KL', -48, 0],
      ['SLKB', -32, -25], ['STP', -38, -13], ['STP', -40, 0], ['STP', -38, 13], ['SĞKB', -32, 25],
      ['MO', -20, -12], ['MO', -23, 0], ['MO', -20, 12],
      ['FV', -4, -8], ['FV', -4, 8]
    ],
    '4-5-1': [
      ['KL', -48, 0],
      ['SLB', -35, -22], ['STP', -38, -8], ['STP', -38, 8], ['SĞB', -35, 22],
      ['SLO', -17, -23], ['MO', -21, -10], ['DOS', -24, 0], ['MO', -21, 10], ['SĞO', -17, 23],
      ['FV', -4, 0]
    ],
    '4-4-1-1': [
      ['KL', -48, 0],
      ['SLB', -35, -22], ['STP', -38, -8], ['STP', -38, 8], ['SĞB', -35, 22],
      ['SLO', -19, -22], ['MO', -22, -7], ['MO', -22, 7], ['SĞO', -19, 22],
      ['OOS', -10, 0], ['FV', -3, 0]
    ],
    '4-3-2-1': [
      ['KL', -48, 0],
      ['SLB', -35, -22], ['STP', -38, -8], ['STP', -38, 8], ['SĞB', -35, 22],
      ['MO', -22, -13], ['DOS', -25, 0], ['MO', -22, 13],
      ['OOS', -11, -9], ['OOS', -11, 9],
      ['FV', -3, 0]
    ],
    '4-2-2-2': [
      ['KL', -48, 0],
      ['SLB', -35, -22], ['STP', -38, -8], ['STP', -38, 8], ['SĞB', -35, 22],
      ['DOS', -25, -8], ['DOS', -25, 8],
      ['SLK', -13, -18], ['SĞK', -13, 18],
      ['FV', -4, -7], ['FV', -4, 7]
    ],
    '5-4-1': [
      ['KL', -48, 0],
      ['SLKB', -33, -25], ['STP', -38, -13], ['STP', -40, 0], ['STP', -38, 13], ['SĞKB', -33, 25],
      ['SLO', -20, -19], ['MO', -23, -6], ['MO', -23, 6], ['SĞO', -20, 19],
      ['FV', -5, 0]
    ],
    '3-4-2-1': [
      ['KL', -48, 0],
      ['STP', -37, -15], ['STP', -39, 0], ['STP', -37, 15],
      ['SLKB', -21, -25], ['MO', -23, -7], ['MO', -23, 7], ['SĞKB', -21, 25],
      ['OOS', -10, -9], ['OOS', -10, 9],
      ['FV', -3, 0]
    ]
  };
  const DIZILIS_ADLARI = Object.keys(DIZILISLER);

  /* Kaba mevki sınıfı (yapay zekâ ve değişiklik önerisi için). */
  function mevkiSinifi(m) {
    if (m === 'KL') return 'kaleci';
    if (/^(STP|SLB|SĞB|SLKB|SĞKB)$/.test(m)) return 'savunma';
    if (/^(FV|SLK|SĞK)$/.test(m)) return 'forvet';
    return 'orta';
  }

  /* --------------------------------------------------------- OYUN STİLLERİ
     ileri: topa sahipken hat kayması (m), geri: savunmada hat kayması,
     genislik: hücumda yayılma, pres: baskı mesafesi, presSayisi: aynı anda
     baskıya çıkan oyuncu, tempo: karar başına pas olasılığı, direkt: ara pas
     eğilimi, uzakSut: şut mesafesi, kontra: top kazanınca hızlı ileri koşu,
     sertlik: faul riski çarpanı, hucumcu: ileri çıkan oyuncu payı. */
  /* kompakt: hatlar arası mesafe çarpanı (dizilişin derinliği; < 1 sıkı
     blok, > 1 açık takım). aciklama: oyuncuya gösterilen kısa tanım. */
  const STILLER = {
    dengeli:     { tr: 'Dengeli',        en: 'Balanced',        ileri: 12, geri: -4,  genislik: 1.0,  kompakt: 1.0,  pres: 13, presSayisi: 1, tempo: 0.30, direkt: 0.25, uzakSut: 22, kontra: 0,   sertlik: 1.0, hucumcu: 0.5,
      aciklama: 'Hücum ve savunma dengede; diziliş olduğu gibi korunur.' },
    kontra:      { tr: 'Kontra Atak',    en: 'Counter-Attack',  ileri: 9,  geri: -11, genislik: 0.9,  kompakt: 0.9,  pres: 10, presSayisi: 1, tempo: 0.42, direkt: 0.55, uzakSut: 24, kontra: 1,   sertlik: 1.0, hucumcu: 0.4,
      aciklama: 'Geride bekle, topu kazanınca hızla ve ara paslarla çık.' },
    tamSavunma:  { tr: 'Tam Savunma',    en: 'Full Defence',    ileri: 4,  geri: -15, genislik: 0.75, kompakt: 0.8,  pres: 9,  presSayisi: 1, tempo: 0.45, direkt: 0.35, uzakSut: 25, kontra: 0.3, sertlik: 1.1, hucumcu: 0.2,
      aciklama: 'Takım geri çekilir, hatlar sıkışır; az adamla hücum.' },
    tamHucum:    { tr: 'Tam Hücum',      en: 'All-Out Attack',  ileri: 22, geri: 4,   genislik: 1.15, kompakt: 1.12, pres: 16, presSayisi: 2, tempo: 0.34, direkt: 0.35, uzakSut: 26, kontra: 0.5, sertlik: 1.1, hucumcu: 0.85,
      aciklama: 'Bekler bile ileri çıkar; saha geniş ve derin kullanılır.' },
    topKontrol:  { tr: 'Top Kontrolü',   en: 'Possession',      ileri: 13, geri: -3,  genislik: 1.12, kompakt: 1.05, pres: 12, presSayisi: 1, tempo: 0.48, direkt: 0.08, uzakSut: 18, kontra: 0,   sertlik: 0.85, hucumcu: 0.5,
      aciklama: 'Kısa paslarla topu tut; saha genişletilir, sabırla oyun kurulur.' },
    yuksekPres:  { tr: 'Yüksek Pres',    en: 'High Press',      ileri: 15, geri: 6,   genislik: 1.0,  kompakt: 0.85, pres: 20, presSayisi: 2, tempo: 0.34, direkt: 0.3,  uzakSut: 22, kontra: 0.3, sertlik: 1.35, hucumcu: 0.6,
      aciklama: 'Savunma hattı önde, iki oyuncu topu rakip yarı sahada boğar.' },
    /* "Otobüsü çekmek" (park the bus) halk ağzıydı; kullanıcı isteğiyle
       (06.12) futbol terimi: Katenaçyo — bütün takım ceza sahası önüne kapanır. */
    otobus:      { tr: 'Katenaçyo',      en: 'Catenaccio',      ileri: 0,  geri: -20, genislik: 0.6,  kompakt: 0.55, pres: 7,  presSayisi: 1, tempo: 0.5,  direkt: 0.45, uzakSut: 28, kontra: 0.2, sertlik: 1.2, hucumcu: 0.1,
      aciklama: 'Bütün takım kalesinin önüne kapanır (halk arasında "otobüsü çekmek").' }
  };
  const STIL_ADLARI = Object.keys(STILLER);

  const ZORLUK = {
    kolay: { tepki: 0.55, isabet: 0.70, kaleci: 0.70, hiz: 0.92, presMesafe: 0.8, hakemHata: 0.05 },
    orta:  { tepki: 0.32, isabet: 0.84, kaleci: 0.85, hiz: 1.0,  presMesafe: 1.0, hakemHata: 0.04 },
    zor:   { tepki: 0.17, isabet: 0.94, kaleci: 0.97, hiz: 1.06, presMesafe: 1.2, hakemHata: 0.03 }
  };

  /* ------------------------------------------------------------- TAKIMLAR
     Kurgusal kulüpler ve oyuncular (gerçek kulüp/oyuncu adı kullanılmaz). */
  const SOYADLAR = ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Öztürk', 'Aydın', 'Özdemir', 'Arslan',
    'Doğan', 'Kılıç', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek', 'Polat', 'Erdem', 'Korkmaz', 'Özer',
    'Güneş', 'Aksoy', 'Tekin', 'Bulut', 'Uçar', 'Ateş', 'Bozkurt', 'Karaca', 'Tunç', 'Altun', 'Duman', 'Ekinci',
    'Coşkun', 'Akın', 'Kaplan', 'Taş', 'Turan', 'Uysal', 'Keskin', 'Eren', 'Avcı', 'Sezer', 'Toprak', 'Uslu',
    'Akbaş', 'Karakaya', 'Durmaz', 'Işık', 'Ayhan', 'Soylu', 'Önal', 'Bayram', 'Tuna', 'Esen', 'Ilgaz', 'Oral',
    'Sönmez', 'Yazıcı', 'Erol', 'Kalkan', 'Başar', 'Gökçe', 'Ünal', 'Savaş', 'Kahraman', 'Yalçın', 'Duran', 'Boz',
    'Mensah', 'Novak', 'Moreau', 'Silvano', 'Okoye', 'Lindgren', 'Petrov', 'Costa', 'Diallo', 'Varga',
    'Acar', 'Akgül', 'Alp', 'Altıntaş', 'Arıkan', 'Aslanoğlu', 'Baran', 'Bilgin', 'Bircan', 'Cansız', 'Çakır', 'Çınar',
    'Demirel', 'Dinç', 'Dündar', 'Efe', 'Ergin', 'Erkoç', 'Gezer', 'Gök', 'Gümüş', 'Güven', 'Hızlı', 'İnce', 'Karabulut',
    'Karataş', 'Kocaman', 'Kuzu', 'Mutlu', 'Oktay', 'Orhan', 'Özbek', 'Özgür', 'Öztaş', 'Sağlam', 'Sarıkaya', 'Seçkin',
    'Serin', 'Sevim', 'Solmaz', 'Şen', 'Tanrıverdi', 'Taşkın', 'Tekeli', 'Temiz', 'Tosun', 'Türkmen', 'Uğur', 'Yavuz',
    'Yeşil', 'Yiğit', 'Yüksel', 'Zengin', 'Aktaş', 'Balcı', 'Cömert', 'Dağ', 'Ekici', 'Ertürk', 'Ferah', 'Kandemir',
    'Bakker', 'Ferreira', 'Kovač', 'Haddad', 'Nkosi', 'Rossi'];
  const ILKHARF = ['A.', 'B.', 'C.', 'D.', 'E.', 'F.', 'G.', 'H.', 'İ.', 'K.', 'M.', 'O.', 'S.', 'T.', 'U.', 'Y.', 'Z.', 'R.', 'N.', 'L.'];

  const KULUPLER = [
    { id: 'halic',    ad: 'Haliç Spor',          kisa: 'HAL', guc: 82, dizilis: '4-3-3',   stil: 'dengeli',    ic: { forma: '#d7263d', ikinci: '#ffffff', sort: '#ffffff', corap: '#d7263d' }, dis: { forma: '#1d2a44', ikinci: '#f2c14e', sort: '#1d2a44', corap: '#1d2a44' } },
    { id: 'kadikoy',  ad: 'Kadıköy Rüzgârı',     kisa: 'KDR', guc: 83, dizilis: '4-2-3-1', stil: 'topKontrol', ic: { forma: '#1c2d6b', ikinci: '#f6d32d', sort: '#1c2d6b', corap: '#f6d32d' }, dis: { forma: '#f4f4f4', ikinci: '#1c2d6b', sort: '#f4f4f4', corap: '#1c2d6b' } },
    { id: 'ankara',   ad: 'Ankara Kartalları',   kisa: 'ANK', guc: 80, dizilis: '4-4-2',   stil: 'kontra',     ic: { forma: '#f4f4f4', ikinci: '#111827', sort: '#111827', corap: '#f4f4f4' }, dis: { forma: '#111827', ikinci: '#f4f4f4', sort: '#111827', corap: '#111827' } },
    { id: 'ege',      ad: 'Ege Martıları',       kisa: 'EGE', guc: 78, dizilis: '4-3-3',   stil: 'tamHucum',   ic: { forma: '#4aa3df', ikinci: '#ffffff', sort: '#ffffff', corap: '#4aa3df' }, dis: { forma: '#ffffff', ikinci: '#4aa3df', sort: '#0f3b5f', corap: '#ffffff' } },
    { id: 'karadeniz',ad: 'Karadeniz Fırtınası', kisa: 'KRD', guc: 81, dizilis: '4-1-4-1', stil: 'yuksekPres', ic: { forma: '#7b1e3a', ikinci: '#7cc4f0', sort: '#7b1e3a', corap: '#7cc4f0' }, dis: { forma: '#7cc4f0', ikinci: '#7b1e3a', sort: '#7cc4f0', corap: '#7b1e3a' } },
    { id: 'anadolu',  ad: 'Anadolu Yiğitleri',   kisa: 'AND', guc: 77, dizilis: '5-3-2',   stil: 'tamSavunma', ic: { forma: '#1f8a4c', ikinci: '#ffffff', sort: '#ffffff', corap: '#1f8a4c' }, dis: { forma: '#f2efe6', ikinci: '#1f8a4c', sort: '#1f8a4c', corap: '#f2efe6' } },
    { id: 'akdeniz',  ad: 'Akdeniz Güneşi',      kisa: 'AKD', guc: 79, dizilis: '3-5-2',   stil: 'kontra',     ic: { forma: '#f07b1d', ikinci: '#111827', sort: '#111827', corap: '#f07b1d' }, dis: { forma: '#111827', ikinci: '#f07b1d', sort: '#111827', corap: '#f07b1d' } },
    { id: 'kapadokya',ad: 'Kapadokya Atları',    kisa: 'KPD', guc: 76, dizilis: '3-4-3',   stil: 'dengeli',    ic: { forma: '#6d3fa8', ikinci: '#f5e6c8', sort: '#f5e6c8', corap: '#6d3fa8' }, dis: { forma: '#f5e6c8', ikinci: '#6d3fa8', sort: '#6d3fa8', corap: '#f5e6c8' } }
  ];

  /* ---------------------------------------------------- GERÇEK LİGLER
     ligler.js (tools/futbol-ligler-derle.js üretir: Süper Lig, 1. Lig ve
     Avrupa'nın 5 büyük ligi) yüklüyse kulüpleri kurgusal kulüplerin
     ARKASINA eklenir; böylece kurgusal kulüplerin dizinleri (0…7) değişmez.
     LIGLER[i].kulupler: o ligin KULUPLER dizinleri (puan sırasıyla). */
  const LIG_VERI = kok.FutbolLigler ||
    (typeof module !== 'undefined' && module.exports ? require('./ligler.js') : null);
  const LIGLER = [];
  if (LIG_VERI) {
    for (const l of LIG_VERI.ligler) {
      const lig = { id: l.id, ad: l.ad, ulke: l.ulke, kademe: l.kademe, tarih: l.tarih, kulupler: [] };
      for (const k of l.kulupler) {
        const [a, b] = k.renk;
        lig.kulupler.push(KULUPLER.length);
        KULUPLER.push({ id: l.id + '-' + k.sira, ad: k.ad, kisa: k.kisa, guc: k.guc, dizilis: k.dizilis, stil: k.stil,
          lig: l.id, sira: k.sira, oyn: k.oyn, puan: k.puan,
          ic: { forma: a, ikinci: b, sort: b, corap: a }, dis: { forma: b, ikinci: a, sort: a, corap: b },
          gercekKadro: k.kadro });
      }
      LIGLER.push(lig);
    }
  }

  /* İki forma rengi sahada karışır mı (RGB uzaklığı)? */
  function renkYakin(a, b) {
    const c = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
    const x = c(a), y = c(b);
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 110;
  }

  /* Oyuncu özellikleri: takım gücü t ve mevki sınıfına göre (j: küçük oynama). */
  function ozellikler(t, sinif, j) {
    return {
      hiz: kis(t + (sinif === 'forvet' ? 5 : sinif === 'kaleci' ? -16 : 0) + j(), 45, 97),
      sut: kis(t + (sinif === 'forvet' ? 6 : sinif === 'savunma' ? -14 : sinif === 'kaleci' ? -30 : -2) + j(), 35, 97),
      pas: kis(t + (sinif === 'kaleci' ? -10 : 2) + j(), 45, 97),
      top: kis(t + (sinif === 'forvet' ? 5 : sinif === 'kaleci' ? -22 : -2) + j(), 40, 97),
      sav: kis(t + (sinif === 'savunma' ? 6 : sinif === 'forvet' ? -25 : sinif === 'kaleci' ? 5 : -4) + j(), 35, 97),
      fiz: kis(t + (sinif === 'savunma' ? 4 : 0) + j(), 50, 96),
      kal: kis(t + (sinif === 'kaleci' ? 6 : -40) + j(), 20, 97)
    };
  }
  function gorunum(rnd) { return { ten: Math.floor(rnd() * 6), sac: Math.floor(rnd() * 5), boy: 0.94 + rnd() * 0.12 }; }
  /* Kadro mevkileri: dizilişin 11'i + 5 yedek (KL, savunma, 2 orta, forvet). */
  function kadroMevkileri(dizilis) { return DIZILISLER[dizilis].map(s => s[0]).concat(['KL', 'STP', 'MO', 'OOS', 'FV']); }

  /* Kadro: 11 as + 5 yedek. Adlar ve güçler kulübe göre SABİT (her
     açılışta aynı kadro). */
  /* Soyadları bütün kulüpler arasında da çakışmasın (aynı maçta iki
     "K. Bulut" olmasın): kadrolar sırayla, ortak kümeyle üretilir. */
  const KADRO_ONBELLEK = [];
  const KULLANILAN_SOYAD = new Set();
  function kadroUret(kulupIdx) {
    for (let i = KADRO_ONBELLEK.length; i <= kulupIdx; i++) {
      KADRO_ONBELLEK.push(KULUPLER[i].gercekKadro ? gercekKadroUret(i) : _kadroUret(i));
    }
    return KADRO_ONBELLEK[kulupIdx].map(v => Object.assign({}, v));
  }
  function _kadroUret(kulupIdx) {
    const k = KULUPLER[kulupIdx];
    const rnd = rastgeleUret(7919 * (kulupIdx + 1));
    const kullanilan = KULLANILAN_SOYAD.size + 16 <= SOYADLAR.length ? KULLANILAN_SOYAD : new Set();
    const isim = (i) => {
      let s;
      for (let d = 0; d < 200; d++) {
        s = SOYADLAR[(kulupIdx * 13 + i * 7 + d + Math.floor(rnd() * SOYADLAR.length)) % SOYADLAR.length];
        if (!kullanilan.has(s)) break;
      }
      kullanilan.add(s);
      return ILKHARF[Math.floor(rnd() * ILKHARF.length)] + ' ' + s;
    };
    const numaralar = [1, 3, 4, 5, 2, 8, 6, 10, 11, 9, 7, 12, 15, 16, 18, 19];
    return kadroMevkileri(k.dizilis).map((m, i) => {
      const sinif = mevkiSinifi(m);
      const t = k.guc - (i >= 11 ? 4 : 0);
      return Object.assign({ id: k.id + '-' + i, no: numaralar[i], ad: isim(i), mevki: m },
        ozellikler(t, sinif, () => Math.floor((rnd() - 0.5) * 8)), gorunum(rnd));
    });
  }

  /* Gerçek kadro: her mevkiye o sınıftaki en uygun oyuncu. Öncelik: '*'
     ile işaretli kilit oyuncular, sonra forma no 1–11; listedeki ilk
     kaleci as kalecidir. Sınıfta oyuncu kalmazsa en yakın sınıftan
     alınır. Ad ekranda "B. Saka". */
  const KAYNAK_SINIF = { GK: 'kaleci', DF: 'savunma', MF: 'orta', FW: 'forvet' };
  const YEDEK_SINIF = {
    kaleci: ['kaleci', 'savunma', 'orta', 'forvet'], savunma: ['savunma', 'orta', 'forvet', 'kaleci'],
    orta: ['orta', 'forvet', 'savunma', 'kaleci'], forvet: ['forvet', 'orta', 'savunma', 'kaleci']
  };
  function kisaAd(tam) { const p = tam.split(' '); return p.length < 2 ? tam : p[0][0] + '. ' + p.slice(1).join(' '); }
  function gercekKadroUret(kulupIdx) {
    const k = KULUPLER[kulupIdx];
    const rnd = rastgeleUret(7919 * (kulupIdx + 1));
    const havuz = k.gercekKadro.split(';').map((s, sira) => {
      const [no, isim, m] = s.split('|');
      const n = Number(no) || 0;
      const kilit = isim[0] === '*';
      const as = m === 'GK' ? -sira * 4 : kilit ? 10 : (n >= 1 && n <= 11 ? 3 : n > 25 ? -3 : 0);
      return { no: n, ad: kilit ? isim.slice(1) : isim, sinif: KAYNAK_SINIF[m], deger: as + (rnd() - 0.5) * 6, alindi: false };
    });
    const al = (sinif) => {
      for (const s of YEDEK_SINIF[sinif]) {
        let en = null;
        for (const o of havuz) if (!o.alindi && o.sinif === s && (!en || o.deger > en.deger)) en = o;
        if (en) { en.alindi = true; return en; }
      }
      return null;
    };
    /* Santrafor önce seçilir: en iyi forvet kanata değil ortaya geçer. */
    const mevkiler = kadroMevkileri(k.dizilis);
    const secilen = [];
    const sira = mevkiler.map((m, i) => i).sort((a, b) => (b < 11 && mevkiler[b] === 'FV') - (a < 11 && mevkiler[a] === 'FV'));
    for (const i of sira) secilen[i] = al(mevkiSinifi(mevkiler[i]));
    /* Kısaltma çakışırsa (A. Öztürk / A. Öztürk) tam ad yazılır. */
    const kisaSay = {};
    secilen.forEach(o => { const a = kisaAd(o.ad); kisaSay[a] = (kisaSay[a] || 0) + 1; });
    const numara = new Set();
    return mevkiler.map((m, i) => {
      const sinif = mevkiSinifi(m);
      const o = secilen[i];
      const ad = kisaSay[kisaAd(o.ad)] > 1 ? o.ad : kisaAd(o.ad);
      let no = o.no;
      if (!no || numara.has(no)) { no = 1; while (numara.has(no)) no++; }
      numara.add(no);
      const t = k.guc - (i >= 11 ? 4 : 0) + Math.round(kis(o.deger, -4, 4) / 2);
      return Object.assign({ id: k.id + '-' + i, no, ad, tamAd: o.ad, mevki: m },
        ozellikler(t, sinif, () => Math.floor((rnd() - 0.5) * 6)), gorunum(rnd));
    });
  }

  /* --------------------------------------------------- KENDİ TAKIMIN
     "Takımını Oluştur" ekranında kurulan takım (kullanıcı hesabında
     saklanır, çevrimiçi maçta sunucuya da gider). Biçim:
       { ad, kisa, renk: { forma, ikinci, sort, corap }, dizilis, stil,
         oyuncular: [16 × { ad, no, kaynak?: { kulup, oyuncu } }] }
     Oyuncu sırası kadroMevkileri(dizilis) sırasıdır (11 as + 5 yedek).
     kaynak: başka bir kulüpten alınan oyuncu (KULUPLER dizini + kadro
     sırası) — HER KULÜPTEN EN ÇOK BİR oyuncu; özellikleri o oyuncunun. */
  const OZEL_GUC = 78, OZEL_OYUNCU = 16;
  function ozelMetin(v, uz) {
    return String(v == null ? '' : v).replace(/[<>"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, uz);
  }
  function ozelRenk(v, yedek) { return /^#[0-9a-f]{6}$/i.test(String(v)) ? String(v).toLowerCase() : yedek; }
  /* Gelen kaydı doğrula/temizle (tarayıcı ve sunucu aynı kuralı kullanır).
     Geçersizse null. Eksik ad "Oyuncu N" olur, bozuk transfer atılır. */
  function ozelTakimTemizle(h) {
    if (!h || typeof h !== 'object') return null;
    const ad = ozelMetin(h.ad, 32);
    if (!ad) return null;
    const r = h.renk || {};
    const dizilis = DIZILISLER[h.dizilis] ? h.dizilis : '4-3-3';
    const ham = Array.isArray(h.oyuncular) ? h.oyuncular : [];
    const kulupAlindi = new Set(), no = new Set();
    const oyuncular = [];
    for (let i = 0; i < OZEL_OYUNCU; i++) {
      const o = ham[i] && typeof ham[i] === 'object' ? ham[i] : {};
      let kaynak = null;
      const kk = o.kaynak && Number(o.kaynak.kulup), ko = o.kaynak && Number(o.kaynak.oyuncu);
      if (Number.isInteger(kk) && kk >= 0 && kk < KULUPLER.length && Number.isInteger(ko) && ko >= 0 && ko < OZEL_OYUNCU && !kulupAlindi.has(kk)) {
        kaynak = { kulup: kk, oyuncu: ko };
        kulupAlindi.add(kk);
      }
      let n = Math.floor(Number(o.no));
      if (!(n >= 1 && n <= 99) || no.has(n)) { n = 1; while (no.has(n)) n++; }
      no.add(n);
      oyuncular.push({ ad: ozelMetin(o.ad, 24) || (kaynak ? kadroUret(kaynak.kulup)[kaynak.oyuncu].ad : 'Oyuncu ' + (i + 1)), no: n, kaynak });
    }
    return {
      ad, kisa: (ozelMetin(h.kisa, 3) || ad.slice(0, 3)).toUpperCase(), dizilis,
      stil: STILLER[h.stil] ? h.stil : 'dengeli',
      renk: { forma: ozelRenk(r.forma, '#00cec9'), ikinci: ozelRenk(r.ikinci, '#ffffff'), sort: ozelRenk(r.sort, '#1d2a44'), corap: ozelRenk(r.corap, '#00cec9') },
      oyuncular
    };
  }
  /* Temiz kayıttan motorun kulüp nesnesi ve kadrosu. */
  function ozelKulup(t) {
    const r = t.renk;
    return { id: 'ozel', ad: t.ad, kisa: t.kisa, guc: OZEL_GUC, dizilis: t.dizilis, stil: t.stil, ozel: true,
      ic: { forma: r.forma, ikinci: r.ikinci, sort: r.sort, corap: r.corap },
      dis: { forma: r.ikinci, ikinci: r.forma, sort: r.forma, corap: r.ikinci } };
  }
  function ozelKadro(t) {
    const rnd = rastgeleUret(4049 + t.ad.length * 31);
    return kadroMevkileri(t.dizilis).map((m, i) => {
      const o = t.oyuncular[i];
      const temel = { id: 'ozel-' + i, no: o.no, ad: o.ad, mevki: m };
      if (o.kaynak) {
        const kaynak = kadroUret(o.kaynak.kulup)[o.kaynak.oyuncu];
        return Object.assign({}, kaynak, temel, { tamAd: kaynak.tamAd || kaynak.ad });
      }
      return Object.assign(temel, ozellikler(OZEL_GUC - (i >= 11 ? 4 : 0), mevkiSinifi(m), () => Math.floor((rnd() - 0.5) * 8)), gorunum(rnd));
    });
  }

  /* ================================================================ MAÇ */
  class Mac {
    /* ayar: { ev: kulüpIdx, dep: kulüpIdx, zorluk, sureSn (gerçek saniye =
       90 dk), tohum, evDizilis, depDizilis, evStil, depStil,
       evForma: 'ic'|'dis', depForma, kullaniciTakim (0 | null = iki YZ) } */
    constructor(ayar) {
      const a = Object.assign({ ev: 0, dep: 1, zorluk: 'orta', sureSn: 300, tohum: (Date.now() & 0xffff) || 1,
        evStil: null, depStil: null, evDizilis: null, depDizilis: null, kullaniciTakim: 0,
        hakemHata: null }, ayar || {});
      this.ayar = a;
      this.r = rastgeleUret(a.tohum);
      this.zorluk = ZORLUK[a.zorluk] || ZORLUK.orta;
      this.hakemHataOrani = a.hakemHata != null ? a.hakemHata : this.zorluk.hakemHata;
      this.kullanici = a.kullaniciTakim;
      /* ÇEVRİMİÇİ (iki insan): insanTakimlar [0,1]; girdi adim()'a [g0, g1] dizisi olarak verilir. */
      this.insanTakimlar = Array.isArray(a.insanTakimlar) ? new Set(a.insanTakimlar) : null;
      this.olaylar = [];
      this.skor = [0, 0];
      this.devre = 1;
      this.sure = 0;                 // bu devrede geçen GERÇEK saniye
      this.durum = 'baslama';        // baslama | oyun | gol | duranTop | devreArasi | bitti
      this.durumZaman = 0;
      /* UZATMA: her devrenin normal süresi dolunca dördüncü hakemin
         gösterdiği ek dakika (devrede olan gol, kart, değişiklik, faule
         göre). Ek süre de dolunca son düdük ATAĞIN BİTMESİNİ bekler. */
      this.uzatma = [null, null];
      this.devreSayac = { gol: 0, kart: 0, degisiklik: 0, faul: 0 };
      this.sonDuduk = null;          // ek süre doldu, son düdük bekleniyor: { takim, bas }
      this.istat = { sut: [0, 0], isabet: [0, 0], pas: [0, 0], faul: [0, 0], sari: [0, 0], kirmizi: [0, 0], ofsayt: [0, 0], korner: [0, 0], sahip: [1, 1] };
      /* evOzel / depOzel: "Takımını Oluştur" kaydı (ozelTakimTemizle'den geçer). */
      const ozel = [ozelTakimTemizle(a.evOzel), ozelTakimTemizle(a.depOzel)];
      a.evOzel = ozel[0]; a.depOzel = ozel[1];
      this.takimlar = [0, 1].map(t => {
        const ki = t === 0 ? a.ev : a.dep;
        const k = ozel[t] ? ozelKulup(ozel[t]) : KULUPLER[ki];
        let forma = (t === 0 ? a.evForma : a.depForma) || (t === 1 && a.ev === a.dep ? 'dis' : 'ic');
        /* Deplasman forması ev sahibininkine çok benziyorsa ikinci forma. */
        const evRenk = ozel[0] ? ozel[0].renk.forma : KULUPLER[a.ev].ic.forma;
        if (t === 1 && forma === 'ic' && renkYakin(evRenk, k.ic.forma)) forma = 'dis';
        const kadro = ozel[t] ? ozelKadro(ozel[t]) : kadroUret(ki);
        return {
          kulup: k, kulupIdx: ki, forma: k[forma] || k.ic,
          dizilis: (t === 0 ? a.evDizilis : a.depDizilis) || k.dizilis,
          ozelDizilis: null,
          stil: (t === 0 ? a.evStil : a.depStil) || k.stil,
          kadro, yedek: kadro.slice(11).map(v => v.id), degisiklik: 0, bekleyenDegisiklik: []
        };
      });
      /* Kaleci formaları çakışmasın. */
      this.takimlar[0].kaleciForma = '#f5d90a';
      this.takimlar[1].kaleciForma = '#24c46b';
      this.oyuncular = [];
      for (let t = 0; t < 2; t++) {
        for (let i = 0; i < 11; i++) this.oyuncular.push(this._oyuncuOlustur(t, this.takimlar[t].kadro[i], i));
      }
      this.top = { x: 0, y: TOP_R, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, sahip: null, sonDokunan: null, sonTakim: 0,
        bekleme: 0, ofsayt: null, sut: null, havada: false };
      this.hakem = { x: -6, z: 8, yon: 0, kartGoster: 0, kartRenk: null };
      this.yanHakem = [{ x: 0, z: -YE - 1.2, bayrak: 0 }, { x: 0, z: YE + 1.2, bayrak: 0 }];
      this.kontrol = [null, null];
      this.sutGucu = [0, 0];
      this.onceki = [{}, {}];
      this.karar = 0;
      this.duranTop = null;
      this.avantaj = null;
      this.sonGolTakim = null;
      this.kutlama = 0;
      this.baslamaVurusu(0);
    }

    _oyuncuOlustur(takim, veri, slot) {
      return {
        id: veri.id, takim, slot, veri,
        kaleci: veri.mevki === 'KL' && slot === 0,
        x: 0, z: 0, vx: 0, vz: 0, yon: 0,
        kondisyon: 100, sari: 0, kirmizi: false, sahada: true, uyari: 0,
        vurus: 0, mudahale: 0, mudahaleBekle: 0, sersem: 0, dalis: 0, dalisYon: 0, kutla: 0, giris: 0,
        hedefX: 0, hedefZ: 0
      };
    }

    /* --------------------------------------------------- OLAY & YARDIMCI */
    olay(tur, ek) {
      const o = Object.assign({ tur, dk: this.dakika(), devre: this.devre }, ek || {});
      const dkEk = this.uzatmaDakikasi();
      if (dkEk) o.dkEk = dkEk;
      const say = { gol: 'gol', sari: 'kart', kirmizi: 'kart', degisiklik: 'degisiklik', faul: 'faul' }[tur];
      if (say) this.devreSayac[say]++;
      this.olaylar.push(o);
      if (this.olaylar.length > 400) this.olaylar.splice(0, 100);
      return o;
    }
    olaylariAl() { const o = this.olaylar; this.olaylar = []; return o; }

    dakika() {
      const yari = this.ayar.sureSn / 2;
      return Math.min(this.devre === 1 ? 45 : 90, (this.devre === 1 ? 0 : 45) + Math.floor((this.sure / yari) * 45));
    }
    /* Bir oyun dakikası kaç gerçek saniye. */
    dakikaSn() { return this.ayar.sureSn / 90; }
    /* Uzatmadaysa kaçıncı ek dakika (90+2 → 2), değilse 0. */
    uzatmaDakikasi() {
      const yari = this.ayar.sureSn / 2;
      return this.sure > yari ? Math.floor((this.sure - yari) / this.dakikaSn()) + 1 : 0;
    }
    /* Dakika yazısı: "67" ya da uzatmada "90+2". */
    dakikaMetni() { const e = this.uzatmaDakikasi(); return this.dakika() + (e ? '+' + e : ''); }
    saatMetni() {
      const yari = this.ayar.sureSn / 2;
      const iki = v => String(v).padStart(2, '0');
      if (this.sure > yari) {
        /* Uzatma: "90+01:23" (saat 45/90'da durur, ek süre ayrıca sayılır). */
        const e = (this.sure - yari) / this.dakikaSn(), m = Math.floor(e), s = Math.floor((e - m) * 60);
        return (this.devre === 1 ? 45 : 90) + '+' + iki(m) + ':' + iki(s);
      }
      const d = (this.devre === 1 ? 0 : 45) + (this.sure / yari) * 45;
      const m = Math.floor(d), s = Math.floor((d - m) * 60);
      return iki(m) + ':' + iki(s);
    }
    yon(takim) { const f = this.devre === 2 ? -1 : 1; return takim === 0 ? f : -f; }
    sahadakiler(takim) { return this.oyuncular.filter(p => p.takim === takim && p.sahada); }
    rakip(takim) { return 1 - takim; }
    kaleci(takim) { return this.oyuncular.find(p => p.takim === takim && p.sahada && p.kaleci) || null; }
    insan(t) { return this.insanTakimlar ? this.insanTakimlar.has(t) : this.kullanici === t; }
    insanMi(p) { return this.insan(p.takim) && this.kontrol[p.takim] === p; }
    _girdiAl(girdi, t) {
      if (!girdi) return null;
      if (Array.isArray(girdi)) return girdi[t] || null;
      return this.insanTakimlar ? (this.insanTakimlar.size === 1 && this.insanTakimlar.has(t) ? girdi : null) : (t === this.kullanici ? girdi : null);
    }

    /* Oyuncunun dizilişteki temel yeri (+x hücum koordinatında). */
    dizilisYeri(takim, slot) {
      const T = this.takimlar[takim];
      const dz = T.ozelDizilis || DIZILISLER[T.dizilis] || DIZILISLER['4-4-2'];
      const s = dz[slot] || dz[dz.length - 1];
      return { mevki: s[0], x: s[1], z: s[2] };
    }

    /* Dizilişin (kaleci hariç) x ortalaması: stil bloğu buna göre sıkışır. */
    _dizilisMerkezi(takim) {
      const T = this.takimlar[takim];
      const dz = T.ozelDizilis || DIZILISLER[T.dizilis] || DIZILISLER['4-4-2'];
      if (T._merkezDz === dz) return T._merkez;
      let t = 0; for (let i = 1; i < dz.length; i++) t += dz[i][1];
      T._merkezDz = dz; T._merkez = t / Math.max(1, dz.length - 1);
      return T._merkez;
    }

    /* Ceza sahası içinde mi? (taraf: o kaleyi savunan takım) */
    cezaSahasinda(x, z, savunanTakim) {
      const kaleX = -this.yon(savunanTakim) * YB;
      return Math.abs(z) < CEZA_EN && Math.abs(x - kaleX) < CEZA_BOY && Math.sign(x) === Math.sign(kaleX);
    }

    /* --------------------------------------------------------- BAŞLAMA */
    baslamaVurusu(takim) {
      const f = this.yon(0);
      for (const p of this.oyuncular) {
        if (!p.sahada) continue;
        const d = this.yon(p.takim);
        const y = this.dizilisYeri(p.takim, p.slot);
        let x = d * Math.min(y.x, -2.5);
        let z = d * y.z;
        if (Math.abs(x) < 9.5 && Math.abs(z) < 9.5 && p.takim !== takim) x = d * -10;  // orta yuvarlak dışında
        p.x = x; p.z = z; p.vx = p.vz = 0; p.yon = d > 0 ? 0 : Math.PI;
        p.vurus = p.mudahale = p.sersem = p.dalis = 0; p.kutla = 0;
      }
      this.topSifirla(0, 0);
      /* Başlama vuruşunu yapan: takımın en ileri forveti topun başında. */
      const vuran = this.sahadakiler(takim).filter(p => !p.kaleci)
        .sort((a, b) => (b.x * this.yon(takim)) - (a.x * this.yon(takim)))[0];
      if (vuran) { vuran.x = -this.yon(takim) * 0.6; vuran.z = 0.4; vuran.yon = this.yon(takim) > 0 ? 0 : Math.PI; }
      this.top.sahip = null;
      this.kontrol = [null, null];
      for (let t = 0; t < 2; t++) this.kontrolSec(t, t === takim ? vuran : this.enYakin(t, 0, 0, true));
      this.durum = 'baslama';
      this.durumZaman = 0;
      this.baslamaTakim = takim;
      this.duranTop = { tur: 'baslama', takim, x: 0, z: 0, vuran, bekle: 1.2, ofsaytYok: true };
      this.hakem.x = -this.yon(0) * 6; this.hakem.z = 10;
      void f;
    }

    topSifirla(x, z) {
      Object.assign(this.top, { x, y: TOP_R, z, vx: 0, vy: 0, vz: 0, spin: 0, sahip: null, bekleme: 0, ofsayt: null, sut: null, alici: null });
    }

    kontrolSec(takim, p) {
      if (p && (!p.sahada)) p = null;
      this.kontrol[takim] = p || null;
    }

    enYakin(takim, x, z, kaleciHaric, haric) {
      let en = null, ed = 1e9;
      for (const p of this.oyuncular) {
        if (p.takim !== takim || !p.sahada || p === haric || (kaleciHaric && p.kaleci)) continue;
        const d = uzak(p.x, p.z, x, z);
        if (d < ed) { ed = d; en = p; }
      }
      return en;
    }

    oyuncuDegistirTusu(takim) {
      const adaylar = this.sahadakiler(takim).filter(p => !p.kaleci && p !== this.kontrol[takim]);
      adaylar.sort((a, b) => uzak(a.x, a.z, this.top.x, this.top.z) - uzak(b.x, b.z, this.top.x, this.top.z));
      if (adaylar[0]) this.kontrolSec(takim, adaylar[0]);
    }

    /* ============================================================ ADIM
       girdi: { mx, mz, pas, sut, ara, orta, kos, degistir, mudahale, falso }
       mx/mz dünya ekseninde (kamera yanından bakar: sağ = +x, yukarı = −z). */
    adim(dt, girdi) {
      dt = Math.min(dt, 0.05);
      if (this.durum === 'bitti' || this.durum === 'devreArasi') return;
      this.durumZaman += dt;

      if (this.durum === 'gol') {
        this.kutlama -= dt;
        this.topFizik(dt);
        for (const p of this.oyuncular) this._sonumle(p, dt, 0.08);
        this._kutlamaKos(dt);
        if (this.kutlama <= 0) {
          if (this._sureDoldu()) return this._devreSonu();
          this.baslamaVurusu(1 - this.sonGolTakim);
        }
        return;
      }

      /* Saat: duran toplarda da işler (gerçek maç gibi); başlama vuruşu
         beklenirken ve gol kutlamasında durur. */
      if (this.durum !== 'baslama') this.sure += dt;
      if (this.uzatma[this.devre - 1] == null && this.sure >= this.ayar.sureSn / 2) this._uzatmaBelirle();
      if (this._sureDoldu() && (this.durum === 'oyun' || this.durum === 'duranTop') && !this._sonDudukBekle()) return this._devreSonu();

      this._bekleyenDegisiklikler();

      if (this.durum === 'baslama' || this.durum === 'duranTop') {
        this._duranTopAdim(dt, girdi);
      } else {
        this._oyunAdim(dt, girdi);
      }
      this._hakemAdim(dt);
      if (this.top.sahip) this.istat.sahip[this.top.sahip.takim] += dt;
    }

    /* Normal süre + gösterilen uzatma doldu mu? */
    _sureDoldu() {
      const uz = this.uzatma[this.devre - 1];
      return this.sure >= this.ayar.sureSn / 2 + (uz || 0) * this.dakikaSn();
    }

    /* Dördüncü hakem tabelayı kaldırır: devrede ne kadar oyun durduysa o
       kadar ek dakika (ilk yarı 1–4, ikinci yarı 1–6). */
    _uzatmaBelirle() {
      const c = this.devreSayac;
      const ham = 1 + c.gol * 0.6 + c.kart * 0.45 + c.degisiklik * 0.4 + c.faul * 0.12 + this.r() * 0.8;
      const dk = Math.round(kis(ham, 1, this.devre === 1 ? 4 : 6));
      this.uzatma[this.devre - 1] = dk;
      this.olay('uzatma', { dakika: dk });
    }

    /* EK SÜRE DOLDU — son düdük çalınsın mı? (kullanıcı isteği 06.12:
       "penaltı atılırken maç bitti; ek süre bitse bile atağa kalkan takım
       rakip ceza sahasına yakınsa hakem maçı devam ettirmeli. Top out
       olduysa veya rakibin eline geçtiyse son düdük.")
       Dönüş: true = oyun sürsün (atak/penaltı devam ediyor). */
    _sonDudukBekle() {
      const b = this.top, D = this.duranTop;
      const sinir = this.ayar.sureSn / 2 + (this.uzatma[this.devre - 1] || 0) * this.dakikaSn();
      const ilerleme = t => b.x * this.yon(t);           // > 0: o takımın hücum yarısı
      if (!this.sonDuduk) this.sonDuduk = { takim: null, penalti: false };
      const S = this.sonDuduk;
      /* Sonsuza dek sürmesin: atakta en çok ~3 oyun dakikası, penaltıda 25 sn. */
      const tavan = S.penalti ? 25 : Math.max(12, this.dakikaSn() * 3);
      if (this.sure - sinir > tavan) return false;
      if (this.durum === 'duranTop' && D) {
        /* Verilmiş penaltı MUTLAKA kullanılır. */
        if (D.tur === 'penalti') { S.takim = D.takim; S.penalti = true; return true; }
        /* Ceza sahası önündeki frikik de kullanılır (atak sayılır). */
        const kaleUzak = uzak(D.x, D.z, this.yon(D.takim) * YB, 0);
        if (D.tur === 'frikik' && kaleUzak < 30 && (S.takim == null || S.takim === D.takim)) { S.takim = D.takim; return true; }
        return false;                                    // top out oldu / oyun durdu → son düdük
      }
      if (b.sut) return true;                            // şut havada: sonucu beklenir
      const s = b.sahip;
      if (S.takim == null) {
        /* Süre dolduğu an: kimde top, rakip kaleye ne kadar yakın? */
        const t = s ? s.takim : b.sonTakim;
        if (t == null || ilerleme(t) < 15) return false;  // atak yok → son düdük
        S.takim = t;
        return true;
      }
      if (s && s.takim !== S.takim) return false;        // top rakibe (ya da kaleciye) geçti
      if (!s && b.sonTakim !== S.takim && ilerleme(S.takim) < 20) return false;  // savunma uzaklaştırdı
      if (ilerleme(S.takim) < 0) return false;           // atak kendi yarısına döndü
      return true;
    }

    _devreSonu() {
      this.sonDuduk = null;
      if (this.devre === 1) {
        this.durum = 'devreArasi';
        this.olay('devre', { skor: this.skor.slice() });
      } else {
        this.durum = 'bitti';
        const k = this.skor[0] > this.skor[1] ? 0 : (this.skor[1] > this.skor[0] ? 1 : null);
        this.olay('bitis', { skor: this.skor.slice(), kazanan: k });
      }
    }

    ikinciYari() {
      if (this.durum !== 'devreArasi') return false;
      this.devre = 2; this.sure = 0;
      this.devreSayac = { gol: 0, kart: 0, degisiklik: 0, faul: 0 };
      for (const p of this.oyuncular) p.kondisyon = Math.min(100, p.kondisyon + 25);
      this._bekleyenDegisiklikler(true);
      this.baslamaVurusu(1);
      this.olay('ikinciYari', {});
      return true;
    }

    /* ---------------------------------------------------- AÇIK OYUN */
    _oyunAdim(dt, girdi) {
      /* Kullanıcı: top takım arkadaşındaysa kontrol ona geçer. */
      for (let t = 0; t < 2; t++) {
        const s = this.top.sahip;
        if (s && s.takim === t && !s.kaleci && this.kontrol[t] !== s) this.kontrolSec(t, s);
        if (!this.kontrol[t] || !this.kontrol[t].sahada) this.kontrolSec(t, this.enYakin(t, this.top.x, this.top.z, true));
      }
      for (let t = 0; t < 2; t++) { if (!this.insan(t)) continue; const g = this._girdiAl(girdi, t); if (g) this._insanGirdi(t, g, dt); }

      this.karar -= dt;
      const kararVar = this.karar <= 0;
      if (kararVar) this.karar = this.zorluk.tepki * (0.8 + this.r() * 0.4);

      const presler = [this._presciler(0), this._presciler(1)];
      for (const p of this.oyuncular) {
        if (!p.sahada) continue;
        this._zamanlayicilar(p, dt);
        if (p.kaleci) this._kaleciYZ(p, dt);
        else if (!this.insanMi(p)) this._sahaYZ(p, dt, presler[p.takim].includes(p), kararVar);
        this._hareket(p, dt);
      }
      this._carpisma();
      this._topKontrol(dt);
      this.topFizik(dt);
      this._sinirlar();
      this._sutTakibi(dt);
    }

    _zamanlayicilar(p, dt) {
      if (p.vurus > 0) p.vurus -= dt;
      if (p.mudahale > 0) p.mudahale -= dt;
      if (p.mudahaleBekle > 0) p.mudahaleBekle -= dt;
      if (p.sersem > 0) p.sersem -= dt;
      if (p.dalis > 0) p.dalis -= dt;
      const v = Math.hypot(p.vx, p.vz);
      /* Kondisyon: koşu düşürür, yürüyüş yavaşça toplar. */
      p.kondisyon = kis(p.kondisyon - (v > 6.5 ? (v - 6) * 0.11 : -0.05) * dt * 3.2, 5, 100);
    }

    _hizSiniri(p, kosu) {
      const yorgun = 0.78 + 0.22 * (p.kondisyon / 100);
      const yz = this.insan(p.takim) ? 1 : this.zorluk.hiz;
      const yuru = (5.6 + (p.veri.hiz / 99) * 2.4) * yorgun * yz;
      return kosu ? yuru * 1.34 : yuru;
    }

    _hareket(p, dt) {
      p.x += p.vx * dt; p.z += p.vz * dt;
      p.x = kis(p.x, -YB - 1.5, YB + 1.5);
      p.z = kis(p.z, -YE - 1.5, YE + 1.5);
    }

    _sonumle(p, dt, k) { p.vx *= Math.pow(k, dt); p.vz *= Math.pow(k, dt); this._hareket(p, dt); }

    _carpisma() {
      const L = this.oyuncular;
      for (let i = 0; i < L.length; i++) {
        const a = L[i]; if (!a.sahada) continue;
        for (let j = i + 1; j < L.length; j++) {
          const b = L[j]; if (!b.sahada) continue;
          const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
          if (d > 0.001 && d < 0.95) {
            const it = (0.95 - d) * 0.5, nx = dx / d, nz = dz / d;
            a.x -= nx * it; a.z -= nz * it; b.x += nx * it; b.z += nz * it;
          }
        }
      }
    }

    /* ---------------------------------------------------- İNSAN GİRDİSİ */
    _insanGirdi(t, g, dt) {
      const p = this.kontrol[t];
      const on = this.onceki[t];
      if (!p) return;
      if (g.degistir && !on.degistir && this.top.sahip !== p) this.oyuncuDegistirTusu(t);
      const q = this.kontrol[t];
      const kos = !!g.kos && q.kondisyon > 8;
      const hiz = this._hizSiniri(q, kos);
      const mL = Math.hypot(g.mx || 0, g.mz || 0);
      if (q.sersem <= 0 && q.mudahale <= 0) {
        if (mL > 0.08) {
          const mx = g.mx / Math.max(1, mL), mz = g.mz / Math.max(1, mL);
          q.vx = ara(q.vx, mx * hiz, Math.min(1, dt * 10));
          q.vz = ara(q.vz, mz * hiz, Math.min(1, dt * 10));
          q.yon += aciFark(Math.atan2(mz, mx), q.yon) * Math.min(1, dt * 13);
        } else {
          q.vx *= Math.pow(0.02, dt); q.vz *= Math.pow(0.02, dt);
        }
      }
      const topBende = this._topBendeMi(q);
      /* ŞUT: basılı tutuldukça güç dolar, bırakınca BASILAN YÖNE vurur. */
      if (g.sut && topBende) this.sutGucu[t] = Math.min(1, this.sutGucu[t] + dt * 1.45);
      else if (!g.sut && on.sut && this.sutGucu[t] > 0.02) {
        if (topBende) this.sutCek(q, this.sutGucu[t], g.mx || 0, g.mz || 0, !!g.falso);
        this.sutGucu[t] = 0;
      } else if (!g.sut) this.sutGucu[t] = 0;

      if (topBende) {
        if (g.pas && !on.pas) this.pasVer(q, 'kisa', g.mx || 0, g.mz || 0);
        else if (g.ara && !on.ara) this.pasVer(q, 'ara', g.mx || 0, g.mz || 0);
        else if (g.orta && !on.orta) this.pasVer(q, 'orta', g.mx || 0, g.mz || 0);
      } else if ((g.mudahale && !on.mudahale) && q.mudahaleBekle <= 0) {
        this.mudahaleEt(q, kos);
      }
      this.onceki[t] = { pas: !!g.pas, sut: !!g.sut, ara: !!g.ara, orta: !!g.orta, degistir: !!g.degistir, mudahale: !!g.mudahale };
    }

    _topBendeMi(p) {
      const b = this.top;
      return b.sahip === p || (b.bekleme <= 0 && uzak(p.x, p.z, b.x, b.z) < 1.55 && b.y < 1.9);
    }

    /* Basılan yön; yoksa oyuncunun baktığı yön. Kaleye/rakip sahaya
       KENDİLİĞİNDEN yönlendirme yapılmaz (kullanıcı isteği). */
    _yonVektoru(p, mx, mz) {
      const L = Math.hypot(mx, mz);
      if (L > 0.15) return { x: mx / L, z: mz / L };
      return { x: Math.cos(p.yon), z: Math.sin(p.yon) };
    }

    /* ------------------------------------------------------ VURUŞLAR */
    vur(p, vx, vy, vz, spin, tur) {
      const b = this.top;
      b.sahip = null;
      b.vx = vx; b.vy = vy; b.vz = vz; b.spin = spin || 0;
      b.bekleme = 0.16;
      b.sonDokunan = p; b.sonTakim = p.takim;
      p.vurus = 0.26;
      /* OFSAYT: vuruş anında ofsayt konumundaki takım arkadaşları kaydedilir;
         topa ilk dokunan bunlardan biriyse ofsayt. Taç, korner ve kale
         vuruşundan ofsayt olmaz. */
      if (this.duranTop && this.duranTop.ofsaytYok) b.ofsayt = null;
      else b.ofsayt = { takim: p.takim, liste: this._ofsayttakiler(p), pasci: p, x: b.x, z: b.z };
      this.olay(tur || 'vurus', { oyuncu: p.veri.ad, oyuncuId: p.id, takim: p.takim, guc: Math.hypot(vx, vz) });
    }

    _ofsayttakiler(pasci) {
      const d = this.yon(pasci.takim);
      const rakipX = this.sahadakiler(1 - pasci.takim).map(o => o.x * d).sort((a, b) => b - a);
      const ikinciSon = rakipX[1] !== undefined ? rakipX[1] : YB;
      const topX = this.top.x * d;
      const sinir = Math.max(ikinciSon, topX);
      const liste = [];
      for (const m of this.sahadakiler(pasci.takim)) {
        if (m === pasci) continue;
        const mx = m.x * d;
        if (mx > 0 && mx > sinir + 0.25) liste.push(m.id);
      }
      return liste;
    }

    pasVer(p, tur, mx, mz) {
      const y = this._yonVektoru(p, mx, mz);
      const b = this.top;
      /* Basılan yöndeki koni içinde en uygun arkadaş (dar koni: tuşa
         sadık kalsın). Koni boşsa top o yöne BOŞLUĞA gider. */
      const koniEsik = tur === 'orta' ? 0.72 : 0.80;
      let en = null, enPuan = -1e9;
      for (const m of this.sahadakiler(p.takim)) {
        if (m === p) continue;
        const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz);
        if (d < 2.5 || d > (tur === 'orta' ? 50 : 40)) continue;
        const hiza = (dx / d) * y.x + (dz / d) * y.z;
        if (hiza < koniEsik) continue;
        const puan = hiza * 30 - d * 0.3 - (m.kaleci ? 12 : 0);
        if (puan > enPuan) { enPuan = puan; en = m; }
      }
      let tx, tz;
      if (en) {
        const ileri = tur === 'ara' ? 6.5 : (tur === 'orta' ? 2.5 : 1.2);
        /* Ara pas: alıcının KOŞU YÖNÜNE değil, basılan yöne doğru önüne. */
        tx = en.x + en.vx * 0.45 + y.x * ileri;
        tz = en.z + en.vz * 0.45 + y.z * ileri;
      } else {
        const mesafe = tur === 'orta' ? 28 : (tur === 'ara' ? 22 : 14);
        tx = p.x + y.x * mesafe; tz = p.z + y.z * mesafe;
      }
      const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz) || 1;
      const hata = (1 - p.veri.pas / 115) * (this.r() - 0.5) * 2.0 * (this.insan(p.takim) ? 1 : (1.4 - this.zorluk.isabet));
      /* Yer pası: varışta ~8 m/sn kalacak hız (v0² = v1² + 2·a·d, a≈4.5). */
      const hiz = tur === 'orta' ? kis(d * 0.68, 14, 25) : kis(Math.sqrt(64 + 9 * d), 10, 25);
      const vy = tur === 'orta' ? kis(d * 0.24, 6.5, 11.5) : (tur === 'ara' ? 1.6 : 0.45);
      const nx = dx / d, nz = dz / d;
      this.vur(p, nx * hiz - nz * hata, vy, nz * hiz + nx * hata, tur === 'orta' ? Math.sign(-nz || 1) * 1.2 : 0, 'pas');
      /* Spiker için: pasın türü ve kime atıldığı ("Kaya... Yılmaz..."). */
      const po = this.olaylar[this.olaylar.length - 1];
      if (po && po.tur === 'pas') { po.pasTur = tur; po.alici = en ? en.veri.ad : null; }
      this.istat.pas[p.takim]++;
      this.top.pasTur = tur;
      this.top.alici = en || null;
      if (en && this.insan(p.takim) && !en.kaleci) this.kontrolSec(p.takim, en);
      return en;
    }

    /* ŞUT: yön = basılan yön (yoksa bakış). Yükseklik güce bağlı; falso
       topu döndürür. Kaleye nişan YOK — yön oyuncunun elinde. */
    sutCek(p, guc, mx, mz, falso) {
      const y = this._yonVektoru(p, mx, mz);
      const b = this.top;
      const havada = b.y > 0.75;
      const kuvvet = 17 + guc * 18 + (p.veri.sut / 99) * 5;
      const sapma = (1 - p.veri.sut / 110) * (this.r() - 0.5) * 0.12 * (0.6 + guc);
      const c = Math.cos(sapma), s = Math.sin(sapma);
      const dx = y.x * c - y.z * s, dz = y.x * s + y.z * c;
      const vy = havada ? (1.4 + guc * 4) : (guc < 0.25 ? 1.1 : 2.6 + guc * 6.6);
      this.vur(p, dx * kuvvet, vy, dz * kuvvet, falso ? (this.r() < 0.5 ? -2.2 : 2.2) : 0, 'sut');
      this.istat.sut[p.takim]++;
      /* Kaleye doğru gidiyor mu? (isabet istatistiği + kurtarış/kaçırma) */
      const hedefKaleX = this.yon(p.takim) * YB;
      const kaleyeDogru = Math.sign(dx) === Math.sign(hedefKaleX - b.x) && Math.abs(dx) > 0.2;
      let cizgiZ = null;
      if (kaleyeDogru) cizgiZ = b.z + (dz / dx) * (hedefKaleX - b.x);
      b.sut = { takim: p.takim, oyuncu: p, zaman: 0, kaleyeDogru, cizgiZ, mesafe: Math.abs(hedefKaleX - b.x) };
      if (kaleyeDogru && Math.abs(cizgiZ) < KALE_EN / 2 + 0.2) this.istat.isabet[p.takim]++;
    }

    /* AI şutu: kaleye nişan alır (YZ için normal futbol). */
    _yzSut(p) {
      const d = this.yon(p.takim);
      const kx = d * YB;
      const k = this.kaleci(1 - p.takim);
      let hedefZ = (this.r() < 0.5 ? -1 : 1) * (KALE_EN / 2 - 0.6 - this.r() * 1.2);
      if (k && Math.abs(k.z - hedefZ) < 1) hedefZ = -hedefZ;
      const hata = (1 - this.zorluk.isabet) * (this.r() - 0.5) * 7;
      const dx = kx - p.x, dz = hedefZ + hata - p.z, L = Math.hypot(dx, dz);
      this.sutCek(p, 0.45 + this.r() * 0.45, dx / L, dz / L, this.r() < 0.3);
    }

    _yzPas(p, hedef, tur) {
      const dx = hedef.x - p.x, dz = hedef.z - p.z, L = Math.hypot(dx, dz) || 1;
      return this.pasVer(p, tur, dx / L, dz / L);
    }

    /* ------------------------------------------------------ MÜDAHALE */
    mudahaleEt(p, kayarak) {
      p.mudahaleBekle = 1.1;
      p.mudahale = kayarak ? 0.44 : 0.24;
      const atilim = kayarak ? 12 : 8.5;
      p.vx = Math.cos(p.yon) * atilim; p.vz = Math.sin(p.yon) * atilim;
      const b = this.top;
      const rakipSahip = b.sahip && b.sahip.takim !== p.takim ? b.sahip : null;
      const dTop = uzak(p.x, p.z, b.x, b.z);
      const T = this.takimlar[p.takim];
      const sert = STILLER[T.stil] ? STILLER[T.stil].sertlik : 1;
      if (!rakipSahip) {
        if (dTop < 2.2 && b.y < 1.2) this.vur(p, Math.cos(p.yon) * 9, 1.0, Math.sin(p.yon) * 9, 0, 'mudahale');
        return 'bos';
      }
      const dRakip = uzak(p.x, p.z, rakipSahip.x, rakipSahip.z);
      if (dRakip > (kayarak ? 2.6 : 2.0)) return 'uzak';
      /* Arkadan mı geliyor? (rakibin baktığı yön ile müdahale yönü aynı) */
      const arkadan = Math.cos(aciFark(p.yon, rakipSahip.yon)) > 0.55;
      const temiz = kis(0.42 + (p.veri.sav - rakipSahip.veri.top) / 140 + (kayarak ? 0.12 : 0) - (arkadan ? 0.3 : 0), 0.08, 0.9);
      if (this.r() < temiz) {
        /* Temiz müdahale — ama hakem nadiren yine de faul çalar. */
        if (this.r() < this.hakemHataOrani * 0.8) {
          return this._faul(p, rakipSahip, { siddet: 0.2, kayarak, arkadan, hakemHatasi: true });
        }
        rakipSahip.sersem = 0.35;
        b.sahip = null;
        this.vur(p, Math.cos(p.yon) * 9.5, 1.1, Math.sin(p.yon) * 9.5, 0, 'mudahale');
        this.olay('topKapti', { oyuncu: p.veri.ad, takim: p.takim, rakip: rakipSahip.veri.ad });
        return 'temiz';
      }
      /* Topu alamadı: faul mü? Kayarak/arkadan → büyük ihtimal. */
      const faulOlas = kis((kayarak ? 0.5 : 0.22) + (arkadan ? 0.22 : 0), 0, 0.9) * sert;
      if (this.r() < faulOlas) {
        const siddet = kis((kayarak ? 0.32 : 0.12) + (arkadan ? 0.2 : 0) + this.r() * 0.38 * sert, 0, 1);
        return this._faul(p, rakipSahip, { siddet, kayarak, arkadan });
      }
      return 'kacti';
    }

    /* FAUL — kart kararı ve duran top. */
    _faul(faulcu, magdur, f) {
      const T = faulcu.takim;
      const bx = magdur.x, bz = magdur.z;
      /* Hakem görmedi (nadiren): oyun devam, seyirci tepki verir. */
      if (!f.hakemHatasi && this.r() < this.hakemHataOrani * 1.5) {
        magdur.sersem = 0.6;
        if (this.top.sahip === magdur) this.top.sahip = null;
        this.olay('hakemGormedi', { oyuncu: faulcu.veri.ad, takim: T, magdur: magdur.veri.ad, magdurTakim: magdur.takim });
        return 'gormedi';
      }
      this.istat.faul[T]++;
      magdur.sersem = 0.8;
      const ceza = this.cezaSahasinda(bx, bz, T);
      /* Gol pozisyonunu engelleme: kaleye 25 m içinde, aradaki tek kişi kaleci. */
      const kaleX = -this.yon(T) * YB;
      const golFirsati = !ceza && this.top.sahip === magdur && Math.abs(kaleX - bx) < 25 && Math.abs(bz) < 18 &&
        this.sahadakiler(T).filter(o => !o.kaleci && o !== faulcu && Math.abs(o.x - kaleX) < Math.abs(bx - kaleX)).length === 0;
      let kart = null;
      if (f.siddet > 0.95 || golFirsati) kart = 'kirmizi';
      else if (f.siddet > 0.64 || (ceza && f.siddet > 0.5)) kart = 'sari';
      else if (f.siddet > 0.3 || faulcu.uyari > 0) kart = faulcu.uyari > 0 && f.siddet > 0.3 ? 'sari' : 'uyari';
      this.olay('faul', { oyuncu: faulcu.veri.ad, oyuncuId: faulcu.id, takim: T, magdur: magdur.veri.ad, magdurTakim: magdur.takim,
        ceza, hakemHatasi: !!f.hakemHatasi, kayarak: !!f.kayarak });
      if (f.hakemHatasi) this.olay('hakemHatasi', { hata: 'faul', aleyhine: T, oyuncu: faulcu.veri.ad });
      if (kart && !f.hakemHatasi) this.kartGoster(faulcu, kart, golFirsati ? 'golFirsati' : null);
      this.duranTopBaslat(ceza ? 'penalti' : 'frikik', magdur.takim, bx, bz);
      return 'faul';
    }

    kartGoster(p, kart, neden) {
      if (kart === 'uyari') {
        p.uyari++;
        this.olay('uyari', { oyuncu: p.veri.ad, oyuncuId: p.id, takim: p.takim });
        return;
      }
      this.hakem.kartGoster = 2.2; this.hakem.kartRenk = kart;
      if (kart === 'sari') {
        p.sari++;
        this.istat.sari[p.takim]++;
        if (p.sari >= 2) {
          this.olay('sari', { oyuncu: p.veri.ad, oyuncuId: p.id, takim: p.takim, ikinci: true });
          this.hakem.kartRenk = 'kirmizi';
          return this._oyundanAt(p, 'ikinciSari');
        }
        this.olay('sari', { oyuncu: p.veri.ad, oyuncuId: p.id, takim: p.takim });
        return;
      }
      this._oyundanAt(p, neden || 'direkt');
    }

    _oyundanAt(p, neden) {
      p.kirmizi = true; p.sahada = false;
      this.istat.kirmizi[p.takim]++;
      this.olay('kirmizi', { oyuncu: p.veri.ad, oyuncuId: p.id, takim: p.takim, neden });
      if (this.top.sahip === p) this.top.sahip = null;
      if (this.kontrol[p.takim] === p) this.kontrolSec(p.takim, this.enYakin(p.takim, this.top.x, this.top.z, true));
      /* Kaleci atıldıysa: değişiklik hakkı ve yedek kaleci varsa bir forvet
         çıkar, yedek kaleci girer; yoksa bir savunmacı kaleye geçer. */
      if (p.kaleci) {
        const T = this.takimlar[p.takim];
        const yedekKL = T.yedek.map(id => T.kadro.find(v => v.id === id)).find(v => v && v.mevki === 'KL');
        const cikacak = this.sahadakiler(p.takim).filter(o => !o.kaleci)
          .sort((a, b) => (mevkiSinifi(this.dizilisYeri(b.takim, b.slot).mevki) === 'forvet') - (mevkiSinifi(this.dizilisYeri(a.takim, a.slot).mevki) === 'forvet'))[0];
        if (yedekKL && T.degisiklik < DEGISIKLIK_HAKKI && cikacak) {
          this._degistir(p.takim, cikacak, yedekKL.id, 0);
        } else {
          const yeniKL = this.sahadakiler(p.takim).sort((a, b) => Math.abs(a.x - (-this.yon(a.takim) * YB)) - Math.abs(b.x - (-this.yon(b.takim) * YB)))[0];
          if (yeniKL) { yeniKL.kaleci = true; yeniKL.slot = 0; this.olay('kaleciDegisti', { oyuncu: yeniKL.veri.ad, takim: p.takim }); }
        }
      }
      this._slotlariDuzenle(p.takim);
    }

    /* Sahadaki oyuncu sayısı azalınca dizilişte boş kalan yerler: en öndeki
       yer (forvet) feda edilir — takım geri çekilir. */
    _slotlariDuzenle(takim) {
      const L = this.sahadakiler(takim);
      const T = this.takimlar[takim];
      const dz = T.ozelDizilis || DIZILISLER[T.dizilis];
      const kullan = dz.map((s, i) => i);
      const eksik = 11 - L.length;
      /* Feda sırası: en yüksek x (en önde) olan saha yerleri. */
      const feda = kullan.slice(1).sort((a, b) => dz[b][1] - dz[a][1]).slice(0, Math.max(0, eksik));
      const bos = kullan.filter(i => !feda.includes(i));
      const kl = L.find(p => p.kaleci);
      const saha = L.filter(p => p !== kl).sort((a, b) => a.slot - b.slot);
      if (kl) kl.slot = 0;
      const sahaSlot = bos.filter(i => i !== 0);
      saha.forEach((p, i) => { p.slot = sahaSlot[i] != null ? sahaSlot[i] : sahaSlot[sahaSlot.length - 1]; });
    }

    /* ------------------------------------------------- DURAN TOPLAR */
    duranTopBaslat(tur, takim, x, z) {
      const d = this.yon(takim);
      let bx = kis(x, -YB + 1.2, YB - 1.2), bz = kis(z, -YE + 1.2, YE - 1.2);
      let ofsaytYok = false;
      if (tur === 'korner') { bx = d * (YB - 0.6); bz = Math.sign(z || 1) * (YE - 0.6); ofsaytYok = true; this.istat.korner[takim]++; }
      else if (tur === 'aut') { bx = -d * (YB - 5.5); bz = Math.sign(z || 1) * 4.5; ofsaytYok = true; }
      else if (tur === 'tac') { bz = Math.sign(z || 1) * (YE + 0.2); ofsaytYok = true; }
      else if (tur === 'penalti') { bx = d * (YB - PENALTI_NOKTA); bz = 0; }
      this.topSifirla(bx, bz);
      this.top.y = TOP_R;
      const vuranlar = this.sahadakiler(takim).filter(p => tur === 'aut' ? p.kaleci : !p.kaleci);
      vuranlar.sort((a, b) => uzak(a.x, a.z, bx, bz) - uzak(b.x, b.z, bx, bz));
      let vuran = vuranlar[0] || null;
      if (tur === 'penalti') {
        /* Penaltıyı takımın en iyi şutörü kullanır. */
        vuran = this.sahadakiler(takim).filter(p => !p.kaleci).sort((a, b) => b.veri.sut - a.veri.sut)[0] || vuran;
      }
      this.duranTop = { tur, takim, x: bx, z: bz, vuran, bekle: tur === 'penalti' ? 1.6 : 1.1, ofsaytYok, sure: 0 };
      this.durum = 'duranTop';
      this.durumZaman = 0;
      if (this.insan(takim) && vuran) this.kontrolSec(takim, vuran);
      else if (vuran) this.kontrolSec(takim, vuran);
      this._duranTopDizil();
      this.olay(tur, { takim, x: bx, z: bz, oyuncu: vuran ? vuran.veri.ad : '', oyuncuId: vuran ? vuran.id : null });
    }

    /* Oyuncuları duran topa göre konuma koy (anında; görüntü yumuşatır). */
    _duranTopDizil() {
      const dt = this.duranTop;
      if (!dt) return;
      const d = this.yon(dt.takim);
      const vuran = dt.vuran;
      if (vuran) {
        const arka = dt.tur === 'tac' ? 0 : 0.8;
        /* Vuran topun arkasında, kaleye doğru bakar. */
        const kaleX = d * YB;
        const ang = dt.tur === 'tac' ? (dt.z > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.atan2(0 - dt.z, kaleX - dt.x);
        vuran.x = dt.x - Math.cos(ang) * arka; vuran.z = dt.z - Math.sin(ang) * arka;
        if (dt.tur === 'tac') { vuran.x = dt.x; vuran.z = dt.z + (dt.z > 0 ? 0.6 : -0.6); }
        vuran.yon = ang; vuran.vx = vuran.vz = 0;
      }
      if (dt.tur === 'penalti') {
        const kaleX = d * YB;
        for (const p of this.oyuncular) {
          if (!p.sahada || p === vuran) continue;
          if (p.kaleci && p.takim !== dt.takim) { p.x = kaleX - d * 0.3; p.z = 0; p.yon = d > 0 ? Math.PI : 0; continue; }
          if (p.kaleci) continue;
          /* Ceza sahası dışı, yay arkası. */
          const sira = (p.slot * 2 + p.takim) % 10;
          p.x = kaleX - d * (CEZA_BOY + 2 + (sira % 3) * 1.5);
          p.z = (sira - 4.5) * 3.2;
          p.vx = p.vz = 0;
        }
        return;
      }
      /* Rakipler 9.15 m geri. Kaleye yakın frikiklerde baraj kurulur. */
      const rakip = 1 - dt.takim;
      const kaleX = d * YB;
      const kaleUzak = uzak(dt.x, dt.z, kaleX, 0);
      let baraj = [];
      if (dt.tur === 'frikik' && kaleUzak < 32) {
        const n = kaleUzak < 22 ? 4 : 3;
        baraj = this.sahadakiler(rakip).filter(p => !p.kaleci)
          .sort((a, b) => uzak(a.x, a.z, dt.x, dt.z) - uzak(b.x, b.z, dt.x, dt.z)).slice(0, n);
        const ux = (kaleX - dt.x) / kaleUzak, uz = (0 - dt.z) / kaleUzak;
        baraj.forEach((p, i) => {
          const yan = (i - (n - 1) / 2) * 0.62;
          p.x = dt.x + ux * 9.15 - uz * yan; p.z = dt.z + uz * 9.15 + ux * yan;
          p.vx = p.vz = 0; p.yon = Math.atan2(-uz, -ux);
          p.baraj = true;
        });
        dt.baraj = baraj.map(p => p.id);
      }
      for (const p of this.oyuncular) {
        if (!p.sahada || p === vuran || baraj.includes(p)) continue;
        p.baraj = false;
        if (p.takim === rakip) {
          const dd = uzak(p.x, p.z, dt.x, dt.z);
          if (dd < 9.3) {
            const a = Math.atan2(p.z - dt.z, p.x - dt.x);
            p.x = kis(dt.x + Math.cos(a) * 9.5, -YB + 1, YB - 1); p.z = kis(dt.z + Math.sin(a) * 9.5, -YE + 1, YE - 1);
          }
        }
        /* Kornerde: hücumcular ceza sahasına, savunmacılar adam adama. */
        if (dt.tur === 'korner' && !p.kaleci) {
          const sinif = mevkiSinifi(this.dizilisYeri(p.takim, p.slot).mevki);
          const ceza = kaleX - d * (4 + ((p.slot * 7) % 9));
          if (p.takim === dt.takim && sinif !== 'savunma') { p.x = ceza; p.z = ((p.slot * 5) % 11 - 5) * 1.6; }
          if (p.takim === rakip) { p.x = kaleX - d * (3 + ((p.slot * 3) % 8)); p.z = ((p.slot * 7) % 13 - 6) * 1.4; }
        }
      }
    }

    _duranTopAdim(dt, girdi) {
      const D = this.duranTop;
      if (!D) { this.durum = 'oyun'; return; }
      D.sure = (D.sure || 0) + dt;
      /* Diğerleri yerlerine yavaşça yürür (görüntü için). */
      for (const p of this.oyuncular) {
        if (!p.sahada) continue;
        this._zamanlayicilar(p, dt);
        if (p === D.vuran) { p.vx = p.vz = 0; continue; }
        if (D.tur === 'baslama' || D.tur === 'penalti' || p.baraj) { p.vx *= 0.5; p.vz *= 0.5; continue; }
        if (p.kaleci) { this._kaleciYZ(p, dt); this._hareket(p, dt); continue; }
        this._sahaYZ(p, dt, false, false, true);
        p.vx *= 0.45; p.vz *= 0.45;
        this._hareket(p, dt);
        /* Rakip 9.15 m kuralı korunur. */
        if (p.takim !== D.takim && D.tur !== 'tac') {
          const dd = uzak(p.x, p.z, D.x, D.z);
          if (dd < 9.15) { const a = Math.atan2(p.z - D.z, p.x - D.x); p.x = D.x + Math.cos(a) * 9.2; p.z = D.z + Math.sin(a) * 9.2; }
        }
      }
      this.top.x = D.x; this.top.z = D.z; this.top.y = D.tur === 'tac' ? 2.0 : TOP_R;
      this.top.vx = this.top.vy = this.top.vz = 0;
      if (D.sure < D.bekle) return;
      const v = D.vuran;
      if (!v || !v.sahada) { D.vuran = this.enYakin(D.takim, D.x, D.z, D.tur !== 'aut'); return; }
      const insan = this.insan(D.takim) && this.kontrol[D.takim] === v && !v.kaleci;
      const dg = this._girdiAl(girdi, D.takim);
      if (insan && dg) {
        /* Kullanıcı: yönünü seçip pas/şut/orta ile oyunu başlatır; 8 sn
           içinde basmazsa kısa pas kendiliğinden atılır. */
        const g = dg, on = this.onceki[D.takim];
        const L = Math.hypot(g.mx || 0, g.mz || 0);
        if (L > 0.15) v.yon = Math.atan2(g.mz, g.mx);
        let basladi = false;
        if (D.tur === 'penalti' || D.tur === 'frikik') {
          if (g.sut) this.sutGucu[D.takim] = Math.min(1, this.sutGucu[D.takim] + dt * 1.45);
          else if (on.sut && this.sutGucu[D.takim] > 0.02) { this._duranTopBitir(); this.sutCek(v, this.sutGucu[D.takim], g.mx || 0, g.mz || 0, !!g.falso); this.sutGucu[D.takim] = 0; basladi = true; }
        }
        if (!basladi && D.tur !== 'penalti') {
          if (g.pas && !on.pas) { this._duranTopBitir(); this.pasVer(v, 'kisa', g.mx || 0, g.mz || 0); basladi = true; }
          else if (g.ara && !on.ara) { this._duranTopBitir(); this.pasVer(v, 'ara', g.mx || 0, g.mz || 0); basladi = true; }
          else if (g.orta && !on.orta) { this._duranTopBitir(); this.pasVer(v, 'orta', g.mx || 0, g.mz || 0); basladi = true; }
        }
        if (!basladi && D.sure > D.bekle + 8 && D.tur !== 'penalti') { this._duranTopBitir(); this._yzDuranTop(v, D); basladi = true; }
        if (!basladi && D.sure > D.bekle + 12 && D.tur === 'penalti') { this._duranTopBitir(); this._yzSut(v); }
        this.onceki[D.takim] = { pas: !!g.pas, sut: !!g.sut, ara: !!g.ara, orta: !!g.orta, degistir: !!g.degistir, mudahale: !!g.mudahale };
        return;
      }
      if (D.sure > D.bekle + 0.6 + this.r() * 0.6) {
        this._duranTopBitir();
        this._yzDuranTop(v, D);
      }
    }

    _duranTopBitir() {
      const D = this.duranTop;
      this.durum = 'oyun';
      this.durumZaman = 0;
      /* Vuruş anında ofsayt muafiyeti vur() içinde okunur, sonra temizlenir. */
      this._duranTopSonra = D;
      Promise.resolve && 0;
      for (const p of this.oyuncular) p.baraj = false;
    }

    _yzDuranTop(v, D) {
      const d = this.yon(D.takim);
      this.duranTop = D;            // vur() ofsayt muafiyetini görsün
      if (D.tur === 'penalti') this._yzSut(v);
      else if (D.tur === 'korner') {
        const hedef = { x: d * (YB - 8 - this.r() * 4), z: (this.r() - 0.5) * 10 };
        this._yzPas(v, hedef, 'orta');
      } else if (D.tur === 'frikik' && uzak(D.x, D.z, d * YB, 0) < 27 && this.r() < 0.65) this._yzSut(v);
      else if (D.tur === 'aut') {
        const hedef = this._acikArkadas(v, true) || { x: v.x + d * 35, z: (this.r() - 0.5) * 30 };
        this._yzPas(v, hedef, hedef.veri ? 'kisa' : 'orta');
      } else {
        const hedef = this._acikArkadas(v, false) || { x: v.x + d * 12, z: v.z * 0.6 };
        this._yzPas(v, hedef, D.tur === 'baslama' ? 'kisa' : 'kisa');
      }
      this.duranTop = null;
    }

    /* ---------------------------------------------------- TOP KONTROLÜ */
    _topKontrol(dt) {
      const b = this.top;
      if (b.bekleme > 0) b.bekleme -= dt;
      if (b.bekleme > 0) return;
      if (b.sahip) {
        const p = b.sahip;
        const d = uzak(p.x, p.z, b.x, b.z);
        if (!p.sahada || d > 2.0 || b.y > 1.35 || p.sersem > 0) b.sahip = null;
        else {
          const on = 0.72 + Math.hypot(p.vx, p.vz) * 0.035;
          const tx = p.x + Math.cos(p.yon) * on, tz = p.z + Math.sin(p.yon) * on;
          const k = 9 + (p.veri.top / 99) * 8;
          b.vx = ara(b.vx, (tx - b.x) * k, Math.min(1, dt * 14));
          b.vz = ara(b.vz, (tz - b.z) * k, Math.min(1, dt * 14));
        }
      }
      for (const p of this.oyuncular) {
        if (!p.sahada || p.sersem > 0) continue;
        const d = uzak(p.x, p.z, b.x, b.z);
        const uzanma = p.kaleci ? (p.dalis > 0 ? 2.3 : 1.55) : 1.05;
        if (d < uzanma && b.y < (p.kaleci ? (p.dalis > 0 ? 2.6 : 2.2) : 1.25)) {
          if (!b.sahip) {
            if (this._ofsaytKontrol(p)) return;
            const hiz = Math.hypot(b.vx, b.vz);
            /* KALECİ KURTARIŞI: hızlı rakip topunu çeler ya da tutar. */
            if (p.kaleci && hiz > 11 && b.sonTakim !== p.takim) {
              const tutar = hiz < 21 && Math.abs(b.z - p.z) < 0.9 && this.r() < (p.veri.kal / 110);
              const sut = b.sut;
              if (tutar) {
                b.sahip = p; b.vx = b.vz = b.vy = 0; b.sonDokunan = p; b.sonTakim = p.takim; b.ofsayt = null; b.sut = null;
                this.olay('kurtaris', { oyuncu: p.veri.ad, takim: p.takim, tutti: true, sutcu: sut && sut.oyuncu ? sut.oyuncu.veri.ad : '' });
                return;
              }
              const d2 = this.yon(p.takim);
              this.vur(p, d2 * (9 + this.r() * 5), 3.5 + this.r() * 3, (this.r() - 0.5) * 16, 0, 'kurtarisSeker');
              b.ofsayt = null;
              p.dalis = 0.55; p.dalisYon = Math.sign(b.z - p.z) || 1;
              this.olay('kurtaris', { oyuncu: p.veri.ad, takim: p.takim, tutti: false, sutcu: sut && sut.oyuncu ? sut.oyuncu.veri.ad : '' });
              b.sut = null;
              return;
            }
            if (p.kaleci && b.sut && b.sonTakim !== p.takim) {
              this.olay('kurtaris', { oyuncu: p.veri.ad, takim: p.takim, tutti: true, sutcu: b.sut.oyuncu ? b.sut.oyuncu.veri.ad : '' });
              b.sut = null;
            }
            const onceki = b.sonTakim;
            b.sahip = p; b.sonDokunan = p; b.sonTakim = p.takim; b.ofsayt = null; b.alici = null;
            if (b.sut && b.sut.takim !== p.takim) b.sut = null;
            if (onceki !== p.takim) this.olay('topKazandi', { oyuncu: p.veri.ad, takim: p.takim });
            return;
          } else if (b.sahip.takim !== p.takim && !p.kaleci && this.r() < dt * (0.7 + (p.veri.sav / 99) * 1.3) * (this.insan(p.takim) ? 1 : this.zorluk.isabet)) {
            /* Omuz omuza mücadeleyle top kapma. */
            b.sahip.sersem = 0.3;
            const eski = b.sahip;
            b.sahip = p; b.sonDokunan = p; b.sonTakim = p.takim; b.ofsayt = null;
            this.olay('topKapti', { oyuncu: p.veri.ad, takim: p.takim, rakip: eski.veri.ad });
            return;
          }
        }
      }
    }

    /* Topa ilk dokunan ofsayt listesindeyse → ofsayt (rakip dokunursa
       liste silinir). Yan hakem nadiren yanlış bayrak kaldırır. */
    _ofsaytKontrol(p) {
      const b = this.top;
      const o = b.ofsayt;
      if (!o) return false;
      if (p.takim !== o.takim) { b.ofsayt = null; return false; }
      if (p === o.pasci) return false;
      let ofsayt = o.liste.includes(p.id);
      let hata = false;
      if (ofsayt && this.r() < this.hakemHataOrani * 0.6) { ofsayt = false; hata = 'gormedi'; }
      else if (!ofsayt && p.x * this.yon(p.takim) > 8 && this.r() < this.hakemHataOrani * 0.25) { ofsayt = true; hata = 'yanlisBayrak'; }
      b.ofsayt = null;
      if (hata === 'gormedi') this.olay('hakemHatasi', { hata: 'ofsaytGormedi', aleyhine: 1 - p.takim, oyuncu: p.veri.ad });
      if (!ofsayt) return false;
      this.istat.ofsayt[p.takim]++;
      const yh = this.yanHakem[p.z < 0 ? 0 : 1]; yh.bayrak = 2.0; yh.x = p.x;
      this.olay('ofsayt', { oyuncu: p.veri.ad, takim: p.takim, hakemHatasi: hata === 'yanlisBayrak' });
      if (hata === 'yanlisBayrak') this.olay('hakemHatasi', { hata: 'yanlisOfsayt', aleyhine: p.takim, oyuncu: p.veri.ad });
      this.duranTopBaslat('frikik', 1 - p.takim, p.x, p.z);
      return true;
    }

    /* --------------------------------------------------- TOP FİZİĞİ */
    topFizik(dt) {
      const b = this.top;
      if (Math.abs(b.spin) > 0.05) {
        const s = Math.hypot(b.vx, b.vz);
        if (s > 2) { b.vx += (-b.vz / s) * b.spin * dt * 5.2; b.vz += (b.vx / s) * b.spin * dt * 5.2; b.spin *= Math.pow(0.45, dt); }
      }
      if (b.y > TOP_R || b.vy > 0) b.vy -= 19.5 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y <= TOP_R) {
        b.y = TOP_R;
        b.vy = b.vy < -1.8 ? -b.vy * 0.56 : 0;
        /* Çimde yuvarlanma: sabit yavaşlama + hızla orantılı sürtünme
           (paslar zamanında varsın, top sonsuza kadar kaymasın). */
        const v = Math.hypot(b.vx, b.vz);
        if (v > 0) { const yeni = Math.max(0, v - (3.2 + 0.35 * v) * dt); b.vx *= yeni / v; b.vz *= yeni / v; }
      } else { const s = Math.pow(0.86, dt); b.vx *= s; b.vz *= s; }
      b.havada = b.y > 0.9;
      this._direkCarpma();
      if (!isFinite(b.x) || !isFinite(b.z) || !isFinite(b.y)) this.topSifirla(0, 0);
    }

    _direkCarpma() {
      const b = this.top, yk = KALE_EN / 2;
      for (const gx of [-YB, YB]) {
        const yon = gx < 0 ? -1 : 1;
        for (const gz of [-yk, yk]) {
          const dx = b.x - gx, dz = b.z - gz, d = Math.hypot(dx, dz);
          if (d < TOP_R + 0.14 && b.y < KALE_YUK + 0.1) {
            const nx = dx / (d || 1), nz = dz / (d || 1);
            b.x = gx + nx * (TOP_R + 0.15); b.z = gz + nz * (TOP_R + 0.15);
            const n = b.vx * nx + b.vz * nz;
            b.vx = (b.vx - 1.85 * n * nx) * 0.78; b.vz = (b.vz - 1.85 * n * nz) * 0.78;
            this.olay('direk', { takim: b.sonTakim, oyuncu: b.sonDokunan ? b.sonDokunan.veri.ad : '' });
          }
        }
        if (Math.abs(b.z) < yk) {
          const dx = b.x - gx, dy = b.y - KALE_YUK, d = Math.hypot(dx, dy);
          if (d < TOP_R + 0.14) {
            const nx = dx / (d || 1), ny = dy / (d || 1);
            b.x = gx + nx * (TOP_R + 0.15); b.y = KALE_YUK + ny * (TOP_R + 0.15);
            const n = b.vx * nx + b.vy * ny;
            b.vx = (b.vx - 1.85 * n * nx) * 0.75; b.vy = (b.vy - 1.85 * n * ny) * 0.75;
            this.olay('direk', { takim: b.sonTakim, ust: true, oyuncu: b.sonDokunan ? b.sonDokunan.veri.ad : '' });
          }
        }
        /* Ağ içinde sönümlen. */
        const icerde = yon === 1 ? (b.x > YB && b.x < YB + KALE_DER + 0.4) : (b.x < -YB && b.x > -YB - KALE_DER - 0.4);
        if (icerde && Math.abs(b.z) < yk && b.y < KALE_YUK) {
          if (Math.abs(b.x) > YB + KALE_DER - 0.3) { b.x = yon * (YB + KALE_DER - 0.32); b.vx *= -0.18; b.vz *= 0.35; b.vy *= 0.35; this.agSalla = { taraf: yon, z: b.z, t: 1 }; }
          if (Math.abs(b.z) > yk - 0.3) { b.z = Math.sign(b.z) * (yk - 0.32); b.vz *= -0.2; }
        }
      }
    }

    /* ---------------------------------------- SAHA DIŞI, GOL, KAÇIRMA */
    _sinirlar() {
      const b = this.top;
      if (Math.abs(b.z) < KALE_EN / 2 - 0.15 && b.y < KALE_YUK && Math.abs(b.x) > YB + 0.22) {
        const taraf = b.x > 0 ? 1 : -1;
        /* O kaleye hücum eden takım golü atar (kendi kalesine de olabilir). */
        const atan = this.yon(0) === taraf ? 0 : 1;
        return this._gol(atan);
      }
      if (Math.abs(b.z) > YE + 0.35) {
        this._kacirmaKontrol();
        return this.duranTopBaslat('tac', 1 - b.sonTakim, b.x, b.z);
      }
      if (Math.abs(b.x) > YB + 0.45) {
        const taraf = b.x > 0 ? 1 : -1;
        const savunan = this.yon(0) === taraf ? 1 : 0;
        this._kacirmaKontrol();
        if (b.sonTakim === savunan) return this.duranTopBaslat('korner', 1 - savunan, b.x, b.z);
        return this.duranTopBaslat('aut', savunan, b.x, b.z);
      }
    }

    _kacirmaKontrol() {
      const s = this.top.sut;
      if (!s) return;
      const b = this.top;
      const kaleCizgi = Math.abs(b.x) > YB - 0.5;
      const yakin = kaleCizgi && Math.abs(b.z) < KALE_EN / 2 + 3.5 && b.y < KALE_YUK + 2.5;
      this.olay('kacirdi', { oyuncu: s.oyuncu ? s.oyuncu.veri.ad : '', takim: s.takim, yakin, ust: b.y > KALE_YUK });
      this.top.sut = null;
    }

    _sutTakibi(dt) {
      const s = this.top.sut;
      if (!s) return;
      s.zaman += dt;
      if (s.zaman > 4 || Math.hypot(this.top.vx, this.top.vz) < 2) this.top.sut = null;
    }

    _gol(takim) {
      const b = this.top;
      this.skor[takim]++;
      this.sonGolTakim = takim;
      this.durum = 'gol';
      this.kutlama = 4.2;
      const atan = b.sonDokunan;
      const kendi = atan && atan.takim !== takim;
      this.olay('gol', { takim, oyuncu: atan ? atan.veri.ad : '', oyuncuId: atan ? atan.id : null, kendiKalesine: !!kendi,
        skor: this.skor.slice(), asist: null, uzak: b.sut ? b.sut.mesafe > 20 : false });
      b.sut = null; b.ofsayt = null; b.sahip = null;
      if (atan) atan.kutla = 4;
      this.golcu = kendi ? null : atan;
    }

    _kutlamaKos(dt) {
      const g = this.golcu;
      if (!g) return;
      /* Golcü köşe bayrağına koşar, arkadaşları peşinden. */
      const hx = Math.sign(g.x || 1) * (YB - 4), hz = Math.sign(g.z || 1) * (YE - 4);
      for (const p of this.sahadakiler(g.takim)) {
        if (p.kaleci) continue;
        const tx = p === g ? hx : hx - Math.sign(hx) * (2 + (p.slot % 4) * 1.2);
        const tz = p === g ? hz : hz - Math.sign(hz) * (1 + (p.slot % 3) * 1.2);
        const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
        if (d > 1) { p.vx = ara(p.vx, dx / d * 6.5, dt * 4); p.vz = ara(p.vz, dz / d * 6.5, dt * 4); p.yon = Math.atan2(dz, dx); }
        p.kutla = Math.max(p.kutla, 0.5);
      }
    }

    /* ======================================================= YAPAY ZEKÂ */
    _presciler(takim) {
      const T = this.takimlar[takim];
      const st = STILLER[T.stil] || STILLER.dengeli;
      const b = this.top;
      if (b.sahip && b.sahip.takim === takim) return [];
      const L = this.sahadakiler(takim).filter(p => !p.kaleci && !(this.insan(takim) && this.kontrol[takim] === p));
      L.sort((a, c) => uzak(a.x, a.z, b.x, b.z) - uzak(c.x, c.z, b.x, b.z));
      return L.slice(0, b.sahip ? st.presSayisi : 1);
    }

    _acikArkadas(p, uzun) {
      const d = this.yon(p.takim);
      let en = null, ep = -1e9;
      for (const m of this.sahadakiler(p.takim)) {
        if (m === p || m.kaleci) continue;
        const dd = uzak(p.x, p.z, m.x, m.z);
        if (dd < 5 || dd > (uzun ? 55 : 32)) continue;
        let bos = 99, hat = 99;
        const sx = m.x - p.x, sz = m.z - p.z, s2 = sx * sx + sz * sz;
        for (const o of this.sahadakiler(1 - p.takim)) {
          bos = Math.min(bos, uzak(o.x, o.z, m.x, m.z));
          /* Pas hattına yakın rakip (kesme riski). */
          const t = kis(((o.x - p.x) * sx + (o.z - p.z) * sz) / s2, 0, 1);
          hat = Math.min(hat, uzak(o.x, o.z, p.x + sx * t, p.z + sz * t));
        }
        if (hat < 1.6) continue;
        const ileri = (m.x - p.x) * d;
        const puan = Math.min(bos, 8) * 2.0 + Math.min(hat, 6) * 1.2 + ileri * (uzun ? 0.6 : 0.5) - (ileri < -3 ? 6 : 0) - dd * (uzun ? 0.15 : 0.32) + this.r() * 3;
        if (puan > ep) { ep = puan; en = m; }
      }
      return en;
    }

    _sahaYZ(p, dt, presci, kararVar, sadeceYer) {
      const t = p.takim, d = this.yon(t), b = this.top;
      const T = this.takimlar[t];
      const st = STILLER[T.stil] || STILLER.dengeli;
      const takimdaTop = b.sahip && b.sahip.takim === t;
      const hizMax = this._hizSiniri(p, false);

      /* 1) Top bende */
      if (b.sahip === p && !sadeceYer) {
        const kx = d * YB;
        const kaleUzak = uzak(p.x, p.z, kx, 0);
        let mx = kx - p.x, mz = -p.z * 0.4;
        /* Önüne rakip gelirse yan kaç. */
        for (const o of this.sahadakiler(1 - t)) {
          const ox = (o.x - p.x) * d, oz = o.z - p.z;
          if (ox > 0 && ox < 5 && Math.abs(oz) < 2.2) mz += (oz > 0 ? -1 : 1) * 6;
        }
        const L = Math.hypot(mx, mz) || 1;
        const onAcik = !this.sahadakiler(1 - t).some(o => { const ox = (o.x - p.x) * d; return ox > 0 && ox < 7 && Math.abs(o.z - p.z) < 3; });
        const kos = st.kontra > 0.5 || kaleUzak < 32 || onAcik;
        const sp = this._hizSiniri(p, kos) * 0.92;
        p.vx = ara(p.vx, (mx / L) * sp, dt * 7); p.vz = ara(p.vz, (mz / L) * sp, dt * 7);
        p.yon = Math.atan2(p.vz, p.vx);
        if (!kararVar) return;
        const baski = this.sahadakiler(1 - t).some(o => uzak(o.x, o.z, p.x, p.z) < 5.5);
        if (kaleUzak < st.uzakSut + 3 && Math.abs(p.z) < 19 && (kaleUzak < 18 || this.r() < 0.5)) return this._yzSut(p);
        if (kaleUzak < 30 && Math.abs(p.z) > 18 && this.r() < 0.6) {
          return this._yzPas(p, { x: kx - d * (7 + this.r() * 5), z: (this.r() - 0.5) * 9 }, 'orta');
        }
        /* Önü boşsa sür; baskı altında ya da tempo gereği pas. */
        const onuBos = !this.sahadakiler(1 - t).some(o => { const ox = (o.x - p.x) * d; return ox > 0 && ox < 9 && Math.abs(o.z - p.z) < 4; });
        if ((baski && this.r() < 0.75) || (!onuBos && this.r() < st.tempo) || this.r() < st.tempo * 0.25) {
          const h = this._acikArkadas(p, this.r() < st.direkt);
          if (h) {
            const ileri = (h.x - p.x) * d;
            return this._yzPas(p, h, (ileri > 8 && this.r() < st.direkt + 0.15) ? 'ara' : 'kisa');
          }
        }
        return;
      }

      /* 2) Diziliş yeri + stil + top konumu (kullanıcı isteği 06.12:
         "oyuncular dizilişlerini korusun, topun gelişine göre kaysın, sonra
         bölgelerine dönsün; stil dizilişle birlikte uyarlansın").
         Önce stilin BLOĞU uygulanır: diziliş merkezine göre hatlar arası
         mesafe (kompakt) ölçeklenir; sonra bütün takım topa göre kayar. Her
         karede yeniden hesaplandığı için baskıdan/koşudan sonra oyuncu
         kendiliğinden bölgesine döner; stil/diziliş değişince anında uyar. */
      const yer = this.dizilisYeri(t, p.slot);
      const sinif = mevkiSinifi(yer.mevki);
      const topRelX = b.x * d, topRelZ = b.z * d;
      const merkez = this._dizilisMerkezi(t);
      const blokX = merkez + (yer.x - merkez) * (st.kompakt || 1);
      yer.x = blokX;
      let rx = yer.x, rz = yer.z;
      if (takimdaTop) {
        const ileriCik = sinif === 'forvet' ? 1 : sinif === 'orta' ? 0.85 : (st.hucumcu > 0.7 ? 0.7 : 0.45);
        rx = yer.x + topRelX * 0.5 + st.ileri * ileriCik + (st.kontra && sinif === 'forvet' ? 6 : 0);
        rz = yer.z * st.genislik + topRelZ * 0.3;
        /* Hücumcular ofsayta düşmemeye çalışır (zorlukla değişen dikkat). */
        if (sinif !== 'savunma') {
          const savX = this.sahadakiler(1 - t).map(o => o.x * d).sort((a, c) => c - a);
          const cizgi = Math.max(savX[1] !== undefined ? savX[1] : YB, topRelX);
          if (rx > cizgi - 0.6 && this.r() > 0.02) rx = cizgi - 0.6;
        }
      } else {
        rx = yer.x + topRelX * 0.45 + st.geri;
        rz = yer.z * Math.min(1, st.genislik + 0.05) * 0.85 + topRelZ * 0.42;
        /* Savunma stillerinde forvet biraz geri gelir; blok zaten sıkıştığı
           için az (orta sahanın arkasına düşüp dizilişi bozmasın). */
        if (sinif === 'forvet' && st.hucumcu < 0.3) rx -= 3;
      }
      rx = kis(rx, -YB + 4, YB - 3); rz = kis(rz, -YE + 2.5, YE - 2.5);
      let tx = rx * d, tz = rz * d;

      /* 3) Baskı: en yakın(lar) topa/top sahibine koşar. */
      const presMesafe = st.pres * (this.insan(t) ? 1 : this.zorluk.presMesafe) + 14;
      let kos = false;
      /* Pasın alıcısı topa koşar (topun duracağı yere doğru). */
      if (!sadeceYer && !b.sahip && b.alici === p) {
        /* Topu karşılamaya gel: topun 0.35 sn sonraki yerine koş. */
        tx = b.x + b.vx * 0.35; tz = b.z + b.vz * 0.35; kos = true;
      } else if (!sadeceYer && presci && (uzak(p.x, p.z, b.x, b.z) < presMesafe || !b.sahip)) {
        tx = b.x; tz = b.z; kos = true;
        if (kararVar && b.sahip && b.sahip.takim !== t && uzak(p.x, p.z, b.x, b.z) < 2.3 && p.mudahaleBekle <= 0) {
          const isabet = this.insan(t) ? 0.6 : this.zorluk.isabet;
          if (this.r() < isabet * 0.3) {
            p.yon = Math.atan2(b.z - p.z, b.x - p.x);
            this.mudahaleEt(p, this.r() < 0.18 * st.sertlik);
            return;
          }
        }
      } else if (!sadeceYer && !b.sahip && !takimdaTop) {
        /* Sahipsiz top: o tarafa en yakın 1 kişi gider (presci zaten). */
      }
      const dx = tx - p.x, dz = tz - p.z, dd = Math.hypot(dx, dz);
      if (dd > 1.1) {
        const sp = kos ? this._hizSiniri(p, true) * (b.sahip ? 0.84 : 0.95) : Math.min(hizMax, 3 + dd * 0.6);
        p.vx = ara(p.vx, (dx / dd) * sp, dt * 6.5); p.vz = ara(p.vz, (dz / dd) * sp, dt * 6.5);
        p.yon = Math.atan2(p.vz, p.vx);
      } else {
        p.vx *= Math.pow(0.05, dt); p.vz *= Math.pow(0.05, dt);
        p.yon += aciFark(Math.atan2(b.z - p.z, b.x - p.x), p.yon) * Math.min(1, dt * 6);
      }
      p.hedefX = tx; p.hedefZ = tz;
    }

    _kaleciYZ(k, dt) {
      const d = this.yon(k.takim), b = this.top;
      const kaleX = -d * (YB - 1.6);
      if (b.sahip === k) {
        k.yon = d > 0 ? 0 : Math.PI;
        k.vx *= 0.5; k.vz *= 0.5;
        if (this.durum === 'oyun' && this.r() < dt * 1.6) {
          const h = this._acikArkadas(k, true);
          if (h) this._yzPas(k, h, uzak(k.x, k.z, h.x, h.z) > 30 ? 'orta' : 'kisa');
          else this.pasVer(k, 'orta', d, (this.r() - 0.5) * 0.8);
        }
        return;
      }
      const beceri = (this.insan(k.takim) ? 0.9 : this.zorluk.kaleci) * (0.7 + k.veri.kal / 330);
      let tz = kis(b.z * 0.34, -KALE_EN * 0.44, KALE_EN * 0.44);
      const topUzak = uzak(kaleX, 0, b.x, b.z);
      /* Kaleye gelen şut: topun kale çizgisini keseceği noktaya kaydır. */
      const gelen = (b.vx * -d) > 6;
      if (gelen && Math.abs(b.vx) > 0.5) {
        const t = (kaleX - b.x) / b.vx;
        if (t > 0 && t < 1.6) {
          const cz = b.z + b.vz * t;
          tz = kis(cz, -KALE_EN / 2 - 0.5, KALE_EN / 2 + 0.5);
          if (Math.abs(cz - k.z) > 1.1 && Math.abs(cz) < KALE_EN / 2 + 0.6 && k.dalis <= 0 && t < 0.55 && this.r() < beceri) {
            k.dalis = 0.6; k.dalisYon = Math.sign(cz - k.z);
            k.vz = k.dalisYon * 9 * beceri;
          }
        }
      }
      const disari = topUzak < 15 && !b.sahip && !gelen && this.durum === 'oyun';
      const tx = disari ? b.x : kaleX + d * kis((28 - topUzak) * 0.14, 0, 3.6);
      if (disari) tz = b.z;
      const dx = tx - k.x, dz = tz - k.z, dd = Math.hypot(dx, dz);
      const hz = (6 + 3.4 * beceri);
      if (k.dalis > 0) { k.vx *= 0.9; }
      else if (dd > 0.25) { k.vx = ara(k.vx, (dx / dd) * hz, dt * 10); k.vz = ara(k.vz, (dz / dd) * hz, dt * 10); }
      else { k.vx *= 0.8; k.vz *= 0.8; }
      k.yon = Math.atan2(b.z - k.z, b.x - k.x);
    }

    /* ---------------------------------------------------------- HAKEM */
    _hakemAdim(dt) {
      const h = this.hakem, b = this.top;
      if (h.kartGoster > 0) h.kartGoster -= dt;
      for (const y of this.yanHakem) {
        if (y.bayrak > 0) y.bayrak -= dt;
        /* Yan hakemler kendi yarı sahalarında ikinci son savunmacıyı izler. */
        const solYari = y === this.yanHakem[0];
        const hedefX = solYari ? Math.min(0, b.x) : Math.max(0, b.x);
        y.x = ara(y.x, kis(hedefX, -YB, YB), dt * 1.5);
      }
      /* Hakem topu çapraz izler (topa 12-15 m mesafede, oyunu kapatmadan). */
      const tx = b.x - 8 * Math.sign(b.x || 1), tz = b.z * 0.4 + (b.z > 0 ? -9 : 9);
      const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz);
      if (d > 2) { h.x += (dx / d) * Math.min(d, 6.5) * dt; h.z += (dz / d) * Math.min(d, 6.5) * dt; h.yon = Math.atan2(dz, dx); }
      else h.yon += aciFark(Math.atan2(b.z - h.z, b.x - h.x), h.yon) * Math.min(1, dt * 3);
    }

    /* ======================================================== YÖNETİM */
    /* Oyuncu değişikliği: maç başına 3. Açık oyunda istenirse ilk duran
       topta yapılır; duran topta/devre arasında hemen. */
    degisiklikIste(takim, cikanId, girenId) {
      const T = this.takimlar[takim];
      const cikan = this.oyuncular.find(p => p.id === cikanId && p.takim === takim);
      if (!cikan || !cikan.sahada) return { ok: false, neden: 'cikan_sahada_degil' };
      if (cikan.kirmizi) return { ok: false, neden: 'kirmizi' };
      if (!T.yedek.includes(girenId)) return { ok: false, neden: 'giren_yedekte_degil' };
      const bekleyen = T.bekleyenDegisiklik.length;
      if (T.degisiklik + bekleyen >= DEGISIKLIK_HAKKI) return { ok: false, neden: 'hak_bitti' };
      if (T.bekleyenDegisiklik.some(x => x.cikanId === cikanId || x.girenId === girenId)) return { ok: false, neden: 'zaten_bekliyor' };
      T.bekleyenDegisiklik.push({ cikanId, girenId });
      if (this.durum !== 'oyun') this._bekleyenDegisiklikler(true);
      return { ok: true, bekliyor: this.durum === 'oyun' };
    }

    _bekleyenDegisiklikler(simdi) {
      if (!simdi && this.durum === 'oyun') return;
      for (let t = 0; t < 2; t++) {
        const T = this.takimlar[t];
        while (T.bekleyenDegisiklik.length) {
          const x = T.bekleyenDegisiklik.shift();
          const cikan = this.oyuncular.find(p => p.id === x.cikanId);
          if (!cikan || !cikan.sahada || T.degisiklik >= DEGISIKLIK_HAKKI) continue;
          this._degistir(t, cikan, x.girenId);
        }
      }
      /* Rakip YZ: 60' ve 75' civarında yorgun oyuncuyu değiştirir. */
      for (let t = 0; t < 2; t++) {
        if (this.insan(t)) continue;
        const T = this.takimlar[t];
        const dk = this.dakika();
        const plan = T.degisiklik === 0 ? 58 : T.degisiklik === 1 ? 70 : T.degisiklik === 2 ? 80 : 999;
        if (dk >= plan && this.durum !== 'oyun' && this.durum !== 'gol') {
          const yorgun = this.sahadakiler(t).filter(p => !p.kaleci).sort((a, b) => a.kondisyon - b.kondisyon)[0];
          if (!yorgun) continue;
          const sinif = mevkiSinifi(this.dizilisYeri(t, yorgun.slot).mevki);
          const aday = T.yedek.map(id => T.kadro.find(v => v.id === id))
            .filter(v => v && v.mevki !== 'KL')
            .sort((a, b) => (mevkiSinifi(b.mevki) === sinif) - (mevkiSinifi(a.mevki) === sinif))[0];
          if (aday) this._degistir(t, yorgun, aday.id);
        }
      }
    }

    /* kaleSlot === 0: giren oyuncu KALECİ olarak girer (atılan kalecinin
       yerine; çıkan saha oyuncusunun yeri boş kalır). */
    _degistir(t, cikan, girenId, kaleSlot) {
      const T = this.takimlar[t];
      const veri = T.kadro.find(v => v.id === girenId);
      if (!veri) return false;
      const kaleye = kaleSlot === 0;
      const yeni = this._oyuncuOlustur(t, veri, kaleye ? 0 : cikan.slot);
      yeni.kaleci = kaleye || cikan.kaleci;
      /* Giren oyuncu çıkanın yerinden (kaleciyse kalesinden) başlar. */
      if (kaleye) { yeni.x = -this.yon(t) * (YB - 1.5); yeni.z = 0; }
      else { yeni.x = cikan.x; yeni.z = cikan.z; }
      yeni.yon = cikan.yon; yeni.giris = 2;
      cikan.sahada = false; cikan.cikti = true;
      this.oyuncular.push(yeni);
      T.yedek = T.yedek.filter(id => id !== girenId);
      T.degisiklik++;
      if (this.kontrol[t] === cikan) this.kontrolSec(t, yeni.kaleci ? this.enYakin(t, this.top.x, this.top.z, true) : yeni);
      if (this.duranTop && this.duranTop.vuran === cikan) this.duranTop.vuran = yeni;
      this.olay('degisiklik', { takim: t, cikan: cikan.veri.ad, giren: veri.ad, cikanId: cikan.id, girenId: veri.id, kalan: DEGISIKLIK_HAKKI - T.degisiklik });
      return true;
    }

    /* Diziliş değiştir (ör. '4-3-3'); özel: 11 [mevki,x,z] dizisi. */
    dizilisAyarla(takim, dizilis, ozel) {
      const T = this.takimlar[takim];
      if (ozel) {
        if (!Array.isArray(ozel) || ozel.length !== 11) return false;
        T.ozelDizilis = ozel.map((s, i) => [String(s[0] || (i ? 'MO' : 'KL')), kis(Number(s[1]) || 0, -50, -1), kis(Number(s[2]) || 0, -32, 32)]);
        T.ozelDizilis[0] = ['KL', -48, 0];
        T.dizilis = 'ozel';
      } else {
        if (!DIZILISLER[dizilis]) return false;
        T.dizilis = dizilis; T.ozelDizilis = null;
      }
      this._slotlariDuzenle(takim);
      this.olay('taktik', { takim, dizilis: T.dizilis });
      return true;
    }

    stilAyarla(takim, stil) {
      if (!STILLER[stil]) return false;
      this.takimlar[takim].stil = stil;
      this.olay('stil', { takim, stil });
      return true;
    }

    /* Kullanıcı arayüzü için özet. */
    ozet() {
      return {
        durum: this.durum, devre: this.devre, saat: this.saatMetni(), dakika: this.dakika(), skor: this.skor.slice(),
        takimlar: this.takimlar.map(T => ({ ad: T.kulup.ad, kisa: T.kulup.kisa, dizilis: T.dizilis, stil: T.stil, degisiklik: T.degisiklik }))
      };
    }
  }

  /* ============================================================ AĞ
     ÇEVRİMİÇİ MAÇ: motor SUNUCUDA koşar (server.js → futbol), istemci aynı
     ayarlarla bir Mac kurar ama adım atmaz; sunucunun ~20 Hz "kare"lerini
     uygular ve arayı yumuşatır. Kadro ve kimlikler ayarlardan aynen
     türediği için yalnız değişen değerler gönderilir. */
  const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
  function idler(mac) {
    if (!mac._idler) {
      mac._idler = mac.takimlar[0].kadro.map(v => v.id).concat(mac.takimlar[1].kadro.map(v => v.id));
      mac._idIdx = new Map(mac._idler.map((id, i) => [id, i]));
    }
    return mac._idler;
  }
  const AG = {
    kurulum(mac) {
      const a = mac.ayar;
      return { ev: a.ev, dep: a.dep, sureSn: a.sureSn, zorluk: a.zorluk, tohum: a.tohum, evForma: a.evForma || null, depForma: a.depForma || null,
        evDizilis: mac.takimlar[0].dizilis === 'ozel' ? null : mac.takimlar[0].dizilis, depDizilis: mac.takimlar[1].dizilis === 'ozel' ? null : mac.takimlar[1].dizilis,
        evStil: mac.takimlar[0].stil, depStil: mac.takimlar[1].stil, evOzel: a.evOzel || null, depOzel: a.depOzel || null };
    },
    /* İstemci tarafı: sunucuyla AYNI kadroyu kuran, adım atmayan maç. */
    istemciMaci(kurulum, koltuk) {
      const m = new Mac(Object.assign({}, kurulum, { kullaniciTakim: koltuk, insanTakimlar: [0, 1] }));
      m.istemci = true;
      return m;
    },
    kare(mac, olaylar) {
      idler(mac);
      const ix = p => (p ? mac._idIdx.get(p.id) : -1);
      const b = mac.top, D = mac.duranTop, h = mac.hakem;
      return {
        d: mac.durum, dv: mac.devre, s: r1(mac.sure), sk: mac.skor.slice(), dz: r1(mac.durumZaman), uz: mac.uzatma.slice(),
        top: [r2(b.x), r2(b.y), r2(b.z), r1(b.vx), r1(b.vy), r1(b.vz), ix(b.sahip), b.sonTakim],
        p: mac.oyuncular.filter(p => p.sahada || p.kirmizi).map(p => [ix(p), r2(p.x), r2(p.z), r2(p.yon), r1(p.vx), r1(p.vz),
          r2(Math.max(0, p.vurus)), r2(Math.max(0, p.mudahale)), r2(Math.max(0, p.dalis)), p.dalisYon || 0, r1(Math.max(0, p.sersem)), r1(Math.max(0, p.kutla)),
          Math.round(p.kondisyon), p.slot, (p.kaleci ? 1 : 0) | (p.sahada ? 2 : 0) | (p.kirmizi ? 4 : 0), p.sari, p.uyari]),
        h: [r1(h.x), r1(h.z), r2(h.yon || 0), h.kartGoster > 0 ? 1 : 0, h.kartRenk === 'kirmizi' ? 1 : 0],
        yh: mac.yanHakem.map(y => [r1(y.x), r1(y.z), y.bayrak > 0 ? 1 : 0]),
        k: [ix(mac.kontrol[0]), ix(mac.kontrol[1])], g: [r2(mac.sutGucu[0]), r2(mac.sutGucu[1])],
        dt: D ? { t: D.tur, k: D.takim, x: r1(D.x), z: r1(D.z), v: ix(D.vuran), s: r1(D.sure || 0), b: D.bekle } : null,
        tk: mac.takimlar.map(T => ({ d: T.dizilis, oz: T.ozelDizilis, st: T.stil, dg: T.degisiklik, y: T.yedek.slice(), bk: T.bekleyenDegisiklik.length })),
        ist: mac.istat,
        ag: (() => { const x = mac.agSalla || null; mac.agSalla = null; return x; })(),
        ol: olaylar || []
      };
    },
    /* İstemci: kareyi uygula. Konumlar HEDEF olarak yazılır; yumusat()
       ekranda arayı doldurur (ilk karede doğrudan atlar). */
    uygula(mac, k) {
      idler(mac);
      const tum = mac.takimlar[0].kadro.concat(mac.takimlar[1].kadro);
      const ilk = !mac._kareSay;
      mac._kareSay = (mac._kareSay || 0) + 1;
      mac._kareZaman = 0;
      mac.durum = k.d; mac.devre = k.dv; mac.sure = k.s; mac.skor = k.sk; mac.durumZaman = k.dz;
      if (Array.isArray(k.uz)) mac.uzatma = k.uz.slice();
      const gorulen = new Set();
      for (const a of k.p) {
        const veri = tum[a[0]]; if (!veri) continue;
        const takim = a[0] < mac.takimlar[0].kadro.length ? 0 : 1;
        let p = mac.oyuncular.find(o => o.id === veri.id);
        if (!p) { p = mac._oyuncuOlustur(takim, veri, a[13]); p.x = a[1]; p.z = a[2]; mac.oyuncular.push(p); }
        gorulen.add(p);
        if (ilk || Math.hypot(a[1] - p.x, a[2] - p.z) > 8) { p.x = a[1]; p.z = a[2]; }
        p.hx = a[1]; p.hz = a[2]; p.yonH = a[3]; p.vx = a[4]; p.vz = a[5];
        p.vurus = a[6]; p.mudahale = a[7]; p.dalis = a[8]; p.dalisYon = a[9]; p.sersem = a[10]; p.kutla = a[11];
        p.kondisyon = a[12]; p.slot = a[13]; p.kaleci = !!(a[14] & 1); p.sahada = !!(a[14] & 2); p.kirmizi = !!(a[14] & 4); p.sari = a[15]; p.uyari = a[16];
        if (ilk) p.yon = a[3];
      }
      for (const p of mac.oyuncular) if (!gorulen.has(p)) p.sahada = false;
      const t = k.top, b = mac.top;
      if (ilk || Math.hypot(t[0] - b.x, t[2] - b.z) > 6) { b.x = t[0]; b.y = t[1]; b.z = t[2]; }
      b.hx = t[0]; b.hy = t[1]; b.hz = t[2]; b.vx = t[3]; b.vy = t[4]; b.vz = t[5];
      b.sahip = t[6] >= 0 ? mac.oyuncular.find(o => o.id === tum[t[6]].id) || null : null; b.sonTakim = t[7];
      const h = mac.hakem; h.hx = k.h[0]; h.hz = k.h[1]; h.yon = k.h[2]; h.kartGoster = k.h[3] ? 1 : 0; h.kartRenk = k.h[4] ? 'kirmizi' : 'sari';
      if (ilk) { h.x = h.hx; h.z = h.hz; }
      k.yh.forEach((y, i) => { const o = mac.yanHakem[i]; o.hx = y[0]; o.z = y[1]; o.bayrak = y[2] ? 1 : 0; if (ilk) o.x = y[0]; });
      const bul = i => (i >= 0 && tum[i] ? mac.oyuncular.find(o => o.id === tum[i].id) || null : null);
      mac.kontrol = [bul(k.k[0]), bul(k.k[1])]; mac.sutGucu = k.g.slice();
      mac.duranTop = k.dt ? { tur: k.dt.t, takim: k.dt.k, x: k.dt.x, z: k.dt.z, vuran: bul(k.dt.v), sure: k.dt.s, bekle: k.dt.b } : null;
      k.tk.forEach((x, i) => { const T = mac.takimlar[i]; T.dizilis = x.d; T.ozelDizilis = x.oz; T.stil = x.st; T.degisiklik = x.dg; T.yedek = x.y; T.bekleyenDegisiklik = new Array(x.bk).fill({}); });
      mac.istat = k.ist;
      if (k.ag) mac.agSalla = k.ag;
      for (const o of k.ol) mac.olaylar.push(o);
    },
    /* İstemci: iki kare arası yumuşatma (hedefe doğru + hızla öngörü). */
    yumusat(mac, dt) {
      mac._kareZaman = (mac._kareZaman || 0) + dt;
      const on = Math.min(mac._kareZaman, 0.12);
      const k = Math.min(1, dt * 14);
      for (const p of mac.oyuncular) {
        if (p.hx == null) continue;
        p.x += (p.hx + p.vx * on - p.x) * k; p.z += (p.hz + p.vz * on - p.z) * k;
        if (p.yonH != null) p.yon += aciFark(p.yonH, p.yon) * Math.min(1, dt * 12);
      }
      const b = mac.top;
      if (b.hx != null) {
        b.x += (b.hx + b.vx * on - b.x) * Math.min(1, dt * 18); b.z += (b.hz + b.vz * on - b.z) * Math.min(1, dt * 18);
        b.y += (Math.max(TOP_R, b.hy + b.vy * on) - b.y) * Math.min(1, dt * 18);
      }
      const h = mac.hakem; if (h.hx != null) { h.x += (h.hx - h.x) * k; h.z += (h.hz - h.z) * k; }
      for (const y of mac.yanHakem) if (y.hx != null) y.x += (y.hx - y.x) * k;
    },
    /* Girdi paketi: düğmeler tek sayıya (bit) sıkıştırılır. */
    girdiPaketle(g) {
      const B = ['pas', 'sut', 'ara', 'orta', 'kos', 'degistir', 'mudahale', 'falso'];
      let b = 0; B.forEach((k, i) => { if (g[k]) b |= (1 << i); });
      return { x: r2(kis(g.mx || 0, -1, 1)), z: r2(kis(g.mz || 0, -1, 1)), b };
    },
    girdiAc(p) {
      const B = ['pas', 'sut', 'ara', 'orta', 'kos', 'degistir', 'mudahale', 'falso'];
      const g = { mx: kis(Number(p && p.x) || 0, -1, 1), mz: kis(Number(p && p.z) || 0, -1, 1) };
      const b = Number(p && p.b) | 0;
      B.forEach((k, i) => { g[k] = !!(b & (1 << i)); });
      return g;
    }
  };

  const M = {
    Mac, AG, KULUPLER, LIGLER, DIZILISLER, DIZILIS_ADLARI, STILLER, STIL_ADLARI, ZORLUK, kadroUret, mevkiSinifi,
    kadroMevkileri, ozelTakimTemizle, OZEL_OYUNCU,
    SABIT: { SAHA_BOY, SAHA_EN, YB, YE, KALE_EN, KALE_YUK, KALE_DER, CEZA_BOY, CEZA_EN, PENALTI_NOKTA, TOP_R, DEGISIKLIK_HAKKI },
    yardim: { kis, ara, uzak, aciFark, rastgeleUret }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
  else kok.FutbolMotor = M;
})(typeof window !== 'undefined' ? window : globalThis);
