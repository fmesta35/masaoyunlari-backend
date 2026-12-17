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
 *
 * CANLI ANLATIM (kullanıcı raporu 28.11: "ses spiker aktif olarak konuşmuyor,
 * pozisyonlara göre otomatik gaz verici spikerlik yapsın, aktif ve canlı
 * olsun"). Eskiden spiker YALNIZ olaylarda (gol, faul, şut…) konuşuyordu; açık
 * oyunda dakikalarca susuyordu. Artık Spiker.canli(mac) her karede oyunu
 * izler ve spiker bir cümleyi bitirir bitirmez pozisyona göre yenisini söyler:
 * kim topla buluştu, paslaşma zinciri ("Kaya... Yılmaz..."), kanat akını,
 * kontra atak, ceza sahasına giriş, karambol, uzun top; sakin anlarda dakika
 * ve skor. Tempo ve ses tonu HEYECANLA yükselir: top kaleye yaklaştıkça
 * cümleler sıklaşır, konuşma hızlanır ve ses incelir (gol anında en üstte).
 * ========================================================================= */
(function (kok) {
  'use strict';

  /* Her olay türü için birkaç cümle; {o} oyuncu, {t} takım, {r} rakip
     takım, {m} mağdur, {g} giren, {c} çıkan, {s} skor, {k} kaleci. */
  const C = {
    tr: {
      baslama: ['Ve hakemin düdüğüyle maç başlıyor!', '{t} santrayı yaptı, top oyunda.'],
      ikinciYari: ['İkinci yarı başladı!', 'Takımlar sahada, ikinci 45 dakika başlıyor.'],
      uzatma: ['Dördüncü hakem tabelayı kaldırdı: {u} dakika uzatma!', 'Uzatma {u} dakika! Son dakikalara giriyoruz!', 'Ek süre: {u} dakika. Nefesler tutuldu!'],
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
      uzatma: ['The fourth official shows {u} added minutes!', '{u} minutes of stoppage time!', 'We will have {u} minutes added on.'],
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

  /* CANLI ANLATIM cümleleri. {o} topu tutan, {a} pası veren, {t} topa sahip
     takım, {r} rakip, {dk} dakika, {s} skor, {y} topa sahip olma yüzdesi.
     Adların SONUNA ek bitiştirilmez (Türkçede "Kaya'dan / Yılmaz'a" ünlü
     uyumu gerektirir) — canlı yayın üslubu: "Kaya... Yılmaz... ve şut!" */
  const CANLI = {
    tr: {
      pas: ['{a}... {o}...', '{a} pasını verdi, topla buluşan {o}.', 'Paslaşma sürüyor: {a}, {o}.', '{a} ile {o} paslaşıyor.', 'Güzel pas {a}, kontrol {o}.'],
      uzunPas: ['Uzun pas {a}, {o} yakaladı!', '{a} uzun oynadı, {o} topla buluştu!', 'Harika bir uzun top! {o} kontrol etti!'],
      kapti: ['{o} topu kaptı, şimdi {t} hücumda!', 'Top el değiştirdi, {o} kazandı!', 'Araya giren {o}! Top {t} oyuncularında.'],
      kontra: ['Kontra atak! {t} hızlı çıkıyor!', 'Hızlı hücum! {o} önünde koca bir boşluk var!', 'Kontrada {t}! {o} sürüyor, sürüyor!', '{t} rakibini yakaladı, kontra!'],
      ceza: ['{o} ceza sahasında! Tehlike!', 'Ceza sahası içinde {o}! Vurabilir!', '{o} kaleye çok yakın! Şut gelebilir!', 'Pozisyon! {o} ceza sahasında, dikkat!'],
      tehlike: ['{t} rakip kaleye yaklaşıyor!', '{o} ceza sahasına yaklaşıyor!', '{o} tehlikeli bölgede!', '{t} kapıya dayandı!', '{o} ileri çıkıyor, kale çizgisine bakıyor!'],
      kanat: ['{o} kanattan ilerliyor!', '{o} çizgiye iniyor!', '{o} kanatta hızlandı, orta açabilir!', 'Kanatta {o}, içeride arkadaşları bekliyor.'],
      surus: ['{o} topu sürüyor, hızlanıyor!', '{o} hızla ileri!', '{o} topla koşuyor, önü açık!', 'Hızlı adam {o}, depara kalktı!'],
      geride: ['{t} geriden oyun kuruyor.', '{o} geride topla, sakin.', '{t} topu kendi yarı alanında çeviriyor.', '{o} ileriye bakıyor, pas arıyor.'],
      orta: ['Top {t} oyuncularında, orta sahada.', '{o} topla, oyunu yönlendiriyor.', '{o} kontrol ediyor, sağına soluna bakıyor.', '{t} sabırla oyunu kuruyor.', 'Orta sahada {o}, pas seçeneği arıyor.'],
      uzunTop: ['Uzun top!', 'Havadan bir top, kim alacak?', 'Uzun vuruş, top havada!'],
      karambol: ['Ceza sahasında karambol!', 'Top ceza sahası içinde sahipsiz! Tehlike!', 'Karambol! Top bir türlü uzaklaştırılamıyor!'],
      serbest: ['Top boşta!', 'Sahipsiz top, kim kazanacak?', 'Top ortada kaldı!'],
      dakika: ['{dk}. dakika, skor {s}.', 'Maçın {dk}. dakikasındayız, durum {s}.', '{dk}. dakikada skor {s}.'],
      sahiplik: ['Topa sahip olmada {t} önde: yüzde {y}.', '{t} oyunun kontrolünü elinde tutuyor, yüzde {y} topla oynuyor.'],
      duran_frikik: ['{o} topun başında, frikiği kullanacak.', 'Frikik için {o} hazırlanıyor.', '{t} serbest vuruşta, top {o} önünde.'],
      duran_frikikYakin: ['{o} topun başında... Bu mesafeden doğrudan kaleyi deneyebilir!', 'Baraj kuruldu, {o} kaleye bakıyor... Tehlikeli bir frikik!', 'Herkes nefesini tuttu, {o} topun başında!'],
      duran_korner: ['{o} korner için topun başında.', 'Korner atışı, ceza sahasında itiş kakış var.', '{t} kornerde, {o} ortayı yapacak.'],
      duran_tac: ['{o} taç atışını kullanacak.', 'Taç atışı {t} lehine, top {o} elinde.'],
      duran_aut: ['Kaleci {o} topu oyuna sokacak.', 'Kale vuruşu, {o} topun başında.'],
      duran_penalti: ['{o} penaltı noktasında... Kaleciyle karşı karşıya!', 'Tüm stat ayakta! {o} penaltıyı kullanacak!', 'Büyük an! {o} topu beyaz noktaya koydu!'],
      duran_baslama: ['{t} santrayı yapacak.', 'Oyun santrayla yeniden başlıyor.']
    },
    en: {
      pas: ['{a}... {o}...', '{a} plays it to {o}.', '{a} finds {o}.', 'Nice ball from {a}, {o} takes it.', '{a} and {o} exchanging passes.'],
      uzunPas: ['Long ball from {a}, {o} collects!', '{a} goes long, {o} brings it down!', 'Superb long pass, {o} has it!'],
      kapti: ['{o} wins it, {t} on the attack now!', 'Turnover! {o} comes away with it!', '{o} steps in and takes it!'],
      kontra: ['Counter-attack! {t} break at pace!', 'They are away! {o} has acres of space!', '{t} on the break, {o} driving forward!', 'Here comes the counter!'],
      ceza: ['{o} is in the box! Danger!', '{o} inside the area, can he shoot?', '{o} right in front of goal!', 'Big chance! {o} in the box!'],
      tehlike: ['{t} pushing forward!', '{o} approaching the box!', '{o} in a dangerous position!', '{t} knocking on the door!'],
      kanat: ['{o} down the flank!', '{o} goes to the byline!', '{o} flying down the wing, a cross coming?', '{o} out wide, bodies in the middle.'],
      surus: ['{o} drives forward!', '{o} picks up speed!', '{o} running at the defence!', '{o} accelerates away!'],
      geride: ['{t} building from the back.', '{o} on the ball, no hurry.', '{t} keep it in their own half.', '{o} looking for a forward pass.'],
      orta: ['{t} in possession in midfield.', '{o} on the ball, dictating play.', '{o} has a look around.', '{t} probing patiently.', '{o} in the middle of the park.'],
      uzunTop: ['Long ball!', 'Up in the air, who wins it?', 'A long one, the ball is in the air!'],
      karambol: ['Scramble in the box!', 'Loose ball in the area! Danger!', 'Chaos in the box, nobody can clear it!'],
      serbest: ['Loose ball!', 'Fifty-fifty, who gets there?', 'The ball is up for grabs!'],
      dakika: ['{dk} minutes played, it is {s}.', 'We are into minute {dk}, {s}.', 'Minute {dk}, the score: {s}.'],
      sahiplik: ['{t} have had {y} percent of the ball.', '{t} dominating possession, {y} percent.'],
      duran_frikik: ['{o} stands over the free kick.', '{o} gets ready to take the free kick.', 'Free kick for {t}, {o} on the ball.'],
      duran_frikikYakin: ['{o} over the ball... he could go for goal from here!', 'The wall is set, {o} eyes up the target!', 'Everyone holds their breath, {o} over this one!'],
      duran_korner: ['{o} goes over to take the corner.', 'Corner kick, plenty of bodies in the box.', '{t} with a corner, {o} to deliver.'],
      duran_tac: ['{o} takes the throw.', 'Throw-in for {t}, {o} with it.'],
      duran_aut: ['{o} to restart with a goal kick.', 'Goal kick, {o} over the ball.'],
      duran_penalti: ['{o} steps up... one on one with the keeper!', 'The whole stadium on its feet, {o} to take it!', 'Huge moment! {o} places the ball on the spot!'],
      duran_baslama: ['{t} to kick off.', 'We restart with the kick-off.']
    }
  };
  /* Olay türünün heyecanı (0..1): konuşma hızı ve ses tonu buna göre. */
  const HEYECAN = { gol: 1, uzatma: 0.7, penalti: 0.95, kirmizi: 0.9, direk: 0.9, kurtaris: 0.85, kacirdi: 0.75, sut: 0.75, bitis: 0.8, devre: 0.5, hakemHatasi: 0.7, hakemGormedi: 0.7, sari: 0.6, ofsayt: 0.45, faul: 0.45, frikik: 0.45, korner: 0.45 };

  const ONCELIK = { gol: 3, kirmizi: 3, penalti: 3, bitis: 3, devre: 2, uzatma: 2, sari: 2, kurtaris: 2, direk: 2, kacirdi: 2, hakemHatasi: 2, hakemGormedi: 2, ofsayt: 1, faul: 1 };
  /* Sıradan olaylarda her seferinde konuşmasın. */
  const SEYREK = { topKapti: 0.25, frikik: 0.6, korner: 0.7, tac: 0.15, aut: 0.25, faul: 0.8, ofsayt: 0.9 };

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
      o: soyad(o.oyuncu), t: ad(o.takim != null ? o.takim : 0), r: ad(1 - (o.takim || 0)), m: soyad(o.magdur),
      g: soyad(o.giren), c: soyad(o.cikan), s: skor, kazanan, u: o.dakika != null ? o.dakika : '',
      stil: o.stil && b.stilAdi ? b.stilAdi(o.stil, dil) : (o.stil || ''), dizilis: o.dizilis === 'ozel' ? (dil === 'en' ? 'a custom shape' : 'özel diziliş') : (o.dizilis || '')
    };
    return doldur(sec(liste, b.r), d);
  }

  /* Konuşma kuyruğu. konusucu: { konus(metin, dil, secenek), iptal(), mesgul()? }
     secenek: { kes, oncelik, heyecan } — tarayıcıda speechSynthesis; testlerde sahte.
     mesgul() yoksa (sahte konuşucu) eski kural geçerli: sıradan anlar en çok
     2.4 sn'de bir sesli okunur. */
  function kis(v, a, b) { return v < a ? a : (v > b ? b : v); }
  /* Spikerin söylediği ad: "B. Saka" → "Saka", "V. van Dijk" → "van Dijk",
     "Bukayo Saka" → "Saka", tek kelime ("Rodri") olduğu gibi. */
  function soyad(ad) {
    const s = String(ad || '').trim();
    const kisa = s.match(/^\p{L}\.\s+(.+)$/u);
    return kisa ? kisa[1] : (s.split(/\s+/).pop() || '');
  }

  class Spiker {
    constructor(ayar) {
      const a = ayar || {};
      this.dil = a.dil || 'tr';             // 'tr' | 'en' | 'kapali'
      this.sesAcik = a.ses !== false;
      this.yaz = a.yaz || function () {};
      this.konusucu = a.konusucu !== undefined ? a.konusucu : tarayiciKonusucu();
      this.baglam = a.baglam || {};
      this.sonKonusma = -1e9;
      this.sonOlay = -1e9;
      this.saat = a.saat || (() => Date.now() / 1000);
      this.rnd = a.rnd || Math.random;
      this.canliAcik = a.canli !== false;
      this._c = null;
    }
    dilAyarla(dil) { this.dil = dil; if (dil === 'kapali' && this.konusucu) this.konusucu.iptal(); }
    _sesli() {
      if (this.dil === 'kapali' || !this.sesAcik || !this.konusucu) return false;
      if (typeof this.konusucu.kullanilabilir === 'function' && !this.konusucu.kullanilabilir(this.dil)) return false;
      try { if (typeof window !== 'undefined' && window.__gvSesKapali && window.__gvSesKapali()) return false; } catch (_) {}
      return true;
    }
    _mesgul() { return !!(this.konusucu && typeof this.konusucu.mesgul === 'function' && this.konusucu.mesgul()); }
    /* Bir cümleyi sese ver. oncelik 3 → o an konuşulanı keser; 2 → konuşma
       bitince sıradaki olur; 0–1 → spiker boşsa söylenir, değilse düşer. */
    _soyle(s, oncelik, heyecan) {
      if (!this._sesli()) return false;
      const t = this.saat();
      const k = this.konusucu;
      const sec = { kes: oncelik >= 3, oncelik, heyecan: heyecan == null ? 0.3 : heyecan };
      if (typeof k.mesgul !== 'function') {
        if (oncelik >= 3 || t - this.sonKonusma > (oncelik >= 2 ? 1.2 : 2.4)) { k.konus(s, this.dil, sec); this.sonKonusma = t; return true; }
        return false;
      }
      if (oncelik >= 3 || !k.mesgul() || oncelik >= 2) {
        const ok = k.konus(s, this.dil, sec);
        if (ok !== false) this.sonKonusma = t;
        return ok !== false;
      }
      return false;
    }
    olay(o) {
      const t = this.saat();
      if (this.dil === 'kapali') {
        /* Yazı yine görünür (Türkçe) — yalnız ses kapalı. */
        const s = metin(o, 'tr', Object.assign({ r: this.rnd() }, this.baglam));
        if (s) { this.yaz(s, o); this.sonOlay = t; }
        return s;
      }
      const seyrek = SEYREK[o.tur];
      if (seyrek != null && this.rnd() > seyrek) return null;
      const s = metin(o, this.dil, Object.assign({ r: this.rnd() }, this.baglam));
      if (!s) return null;
      this.yaz(s, o);
      this.sonOlay = t;
      if (this._c) { this._c.sonSoz = t; if (o.tur === 'topKapti') this._c.kaptiSoylendi = t; }
      this._soyle(s, ONCELIK[o.tur] || 0, HEYECAN[o.tur]);
      return s;
    }

    /* CANLI ANLATIM: her karede çağrılır. Spiker boşaldığında (ya da ses
       kapalıyken belli aralıklarla yazıya) pozisyona uygun bir cümle söyler.
       mac: motor Mac (ya da çevrimiçi istemci maçı). Dönüş: söylenen cümle. */
    canli(mac, dt) {
      if (!this.canliAcik || !mac || !mac.top) return null;
      const t = this.saat();
      const c = this._c || (this._c = { sahip: null, sonBirakan: null, birakmaX: 0, birakmaZ: 0, sahipBas: t, takimSahip: null, degisim: -1e9,
        sonSoz: t - 1, sonAnahtar: '', sonSahipSoz: null, yeniAlim: false, pasVeren: null, uzun: false, kontra: -1e9, sonDolgu: t, kaptiSoylendi: -1e9, h: 0 });
      void dt;
      const b = mac.top;
      /* Duran top: kim kullanıyor, nereden? (insan oyuncu vuruşu beklerken
         spiker susmasın.) Aynı duran top için bir kez; uzarsa dolgu. */
      if (mac.durum === 'duranTop' || mac.durum === 'baslama') {
        c.sahip = null; c.sonBirakan = null;
        const D = mac.duranTop;
        if (!D || !D.vuran) return null;
        const yonD = typeof mac.yon === 'function' ? mac.yon(D.takim) : 1;
        const yakin = D.tur === 'frikik' && (D.x != null ? D.x * yonD : 0) > 24 && Math.abs(D.z || 0) < 24;
        let an = 'duran_' + (yakin ? 'frikikYakin' : D.tur);
        c.h = D.tur === 'penalti' ? 0.95 : (yakin ? 0.7 : 0.25);
        const imzaD = an + ':' + (D.vuran.id || '');
        if (imzaD === c.sonAnahtar || !CANLI.tr[an]) {
          if (!(t - c.sonDolgu > 14 && t - c.sonSoz > 5)) return null;
          an = (this.rnd() < 0.6 || !mac.istat) ? 'dakika' : 'sahiplik';
        }
        return this._canliSoyle(an, D.vuran, c, mac, t, an.indexOf('duran_') === 0 ? imzaD : an + ':' + t);
      }
      if (mac.durum !== 'oyun') { c.sahip = null; c.sonBirakan = null; c.h *= 0.9; return null; }
      const sahip = b.sahip || null;
      /* Sahiplik değişimi: pas zinciri, top kapma, kontra. */
      if (sahip !== c.sahip) {
        if (!sahip && c.sahip) { c.sonBirakan = c.sahip; c.birakmaX = b.x; c.birakmaZ = b.z; c.birakma = t; }
        if (sahip) {
          const veren = c.sonBirakan;
          c.pasVeren = (veren && veren !== sahip && veren.takim === sahip.takim) ? veren : null;
          c.uzun = !!(c.pasVeren && Math.hypot(b.x - c.birakmaX, b.z - c.birakmaZ) > 26);
          if (c.takimSahip !== null && c.takimSahip !== sahip.takim) c.degisim = t;
          c.takimSahip = sahip.takim; c.sahipBas = t; c.yeniAlim = true;
        }
        c.sahip = sahip;
      }
      /* Top yoldayken (pas, sürtme) anlatım son dokunanın pozisyonuyla
         sürer: pasların arasında spiker susmasın. */
      const yolda = !sahip && c.sonBirakan && t - (c.birakma || 0) < 1.6 && (b.y || 0) < 1.6;
      const p = sahip || (yolda ? c.sonBirakan : null);
      /* Heyecan: top kaleye ne kadar yakın, ne kadar hızlı? */
      const yonOf = tk => (typeof mac.yon === 'function' ? mac.yon(tk) : (tk === 0 ? 1 : -1));
      let h, anahtar = null;
      const hiz = sahip ? Math.hypot(sahip.vx || 0, sahip.vz || 0) : Math.hypot(b.vx || 0, b.vz || 0);
      if (p) {
        const ilerleme = b.x * yonOf(p.takim);          // -52.5 (kendi kalesi) … 52.5 (rakip kale)
        const ceza = ilerleme > 36 && Math.abs(b.z) < 20;
        h = Math.pow(kis((ilerleme + 12) / 52, 0, 1), 1.3);
        if (ceza) h = Math.max(h, 0.88);
        const kontraVar = t - c.degisim < 5 && ilerleme > -8 && (sahip ? hiz > 5.2 : hiz > 9);
        if (kontraVar) h = Math.min(1, h + 0.25);
        if (sahip && c.yeniAlim && c.pasVeren && t - c.sahipBas < 1.6) anahtar = c.uzun ? 'uzunPas' : 'pas';
        else if (sahip && c.yeniAlim && t - c.degisim < 1.6 && t - c.kaptiSoylendi > 3) anahtar = 'kapti';
        else if (kontraVar && t - c.kontra > 8) anahtar = 'kontra';
        else if (ceza) anahtar = 'ceza';
        else if (ilerleme > 25) anahtar = 'tehlike';
        else if (Math.abs(b.z) > 21 && ilerleme > -5) anahtar = 'kanat';
        else if (sahip && hiz > 6.3) anahtar = 'surus';
        else if (ilerleme < -22) anahtar = 'geride';
        else anahtar = 'orta';
      } else {
        const havada = (b.y || 0) > 1.6 && hiz > 13;
        const cezada = Math.abs(b.x) > 37 && Math.abs(b.z) < 20;
        h = cezada ? 0.8 : (havada ? 0.45 : 0.3);
        if (cezada && hiz < 9) anahtar = 'karambol';
        else if (havada) anahtar = 'uzunTop';
        else if (hiz < 3) anahtar = 'serbest';
      }
      c.h += (h - c.h) * 0.25;
      /* Sakin anlarda ara ara dakika / skor / topa sahip olma. */
      if (c.h < 0.4 && t - c.sonDolgu > 32 && (anahtar === 'orta' || anahtar === 'geride' || !anahtar)) {
        anahtar = (this.rnd() < 0.6 || !mac.istat) ? 'dakika' : 'sahiplik';
      }
      if (!anahtar) return null;
      const imza = anahtar + ':' + (p ? (p.id || (p.veri && p.veri.ad)) : '');
      /* Aynı durum (aynı oyuncu, aynı bölge) hemen tekrar anlatılmaz; ama
         top 4.5 sn aynı ayakta kalırsa spiker yeni bir cümleyle sürdürür. */
      if (imza === c.sonAnahtar && anahtar !== 'ceza' && anahtar !== 'karambol' && t - c.sonSoz < 4.5) return null;
      return this._canliSoyle(anahtar, p, c, mac, t, imza);
    }
    /* Tempo. Sesliyken spiker cümlesini BİTİRİNCE kısa bir nefes arası
       verip devam eder: sakin oyunda ~2 sn, ceza sahasında ~0.3 sn.
       Ses yoksa (yalnız yazı) şerit okunabilsin diye en az 2.2 sn. */
    _canliSoyle(anahtar, p, c, mac, t, imza) {
      const sesli = this._sesli() && typeof this.konusucu.mesgul === 'function';
      if (t - this.sonOlay < 1.1) return null;
      if (sesli) {
        const mesgul = this._mesgul();
        if (mesgul) { c.konusuyor = true; return null; }
        if (c.konusuyor) { c.konusuyor = false; c.bitis = t; }
        const nefes = 0.25 + 1.8 * (1 - c.h);
        if (t - Math.max(c.bitis || -1e9, c.sonSoz) < nefes) return null;
      } else if (t - c.sonSoz < Math.max(2.2, 3.4 - 2.6 * c.h)) return null;
      const s = this._canliCumle(anahtar, p, c, mac);
      if (!s) return null;
      c.sonSoz = t; c.sonAnahtar = imza; c.yeniAlim = false;
      if (anahtar === 'kontra') c.kontra = t;
      if (anahtar === 'kapti') c.kaptiSoylendi = t;
      if (anahtar === 'dakika' || anahtar === 'sahiplik') c.sonDolgu = t;
      this.yaz(s, { tur: 'canli', anahtar, heyecan: c.h });
      this._soyle(s, anahtar === 'ceza' || anahtar === 'kontra' || anahtar === 'duran_penalti' ? 1 : 0, Math.max(0.25, c.h));
      return s;
    }
    _canliCumle(anahtar, p, c, mac) {
      const dil = this.dil === 'en' ? 'en' : 'tr';
      const liste = CANLI[dil][anahtar];
      if (!liste) return null;
      const b = this.baglam;
      const ad = tk => (b.takimAdi ? b.takimAdi(tk) : (tk === 0 ? 'Ev sahibi' : 'Konuk'));
      const tk = p ? p.takim : (c.takimSahip != null ? c.takimSahip : 0);
      let y = 50, tY = tk;
      if (anahtar === 'sahiplik' && mac.istat && mac.istat.sahip) {
        const s0 = mac.istat.sahip[0] || 0, s1 = mac.istat.sahip[1] || 0, top = s0 + s1;
        if (top <= 0) return null;
        tY = s0 >= s1 ? 0 : 1; y = Math.round(Math.max(s0, s1) / top * 100);
      }
      const sk = mac.skor || [0, 0];
      const d = {
        o: p && p.veri ? soyad(p.veri.ad) : '', a: c.pasVeren && c.pasVeren.veri ? soyad(c.pasVeren.veri.ad) : '',
        t: ad(anahtar === 'sahiplik' ? tY : tk), r: ad(1 - tk), y,
        dk: typeof mac.dakika === 'function' ? mac.dakika() : '', s: ad(0) + ' ' + sk[0] + ' - ' + sk[1] + ' ' + ad(1)
      };
      return doldur(sec(liste, this.rnd()), d);
    }
  }

  /* Konuşma metni: BÜYÜK HARFLİ kelimeler ("GOOOL", "DİREK") bazı ses
     motorlarında harf harf okunuyordu; konuşmada normal yazıma çevrilir. */
  function konusmaMetni(s, dil) {
    const loc = dil === 'en' ? 'en' : 'tr';
    return String(s).replace(/[A-ZÇĞİÖŞÜ]{3,}/g, w => w[0] + w.slice(1).toLocaleLowerCase(loc));
  }

  /* Tarayıcı konuşma motoru: dile uyan sesi seçer; ses yoksa sessiz kalır.
     · Tek cümle konuşulur; biterken sıradaki (öncelikli) cümle başlar.
     · Öncelikli an konuşulanı keser (Chrome'da cancel()+speak() aynı anda
       yeni cümleyi de yutabildiği için kısa bir aradan sonra konuşulur).
     · Chrome'un "sessizce takılı kalma" hatasına karşı bekçi: 9 sn biten
       konuşma gelmezse kilit açılır; duraklamışsa resume() edilir.
     · Tarayıcılar ilk kullanıcı dokunuşundan önce konuşmaya izin vermez
       (iframe'de üst sayfadaki tıklama da sayılmaz): kilitAc() ilk dokunuşta
       boş bir cümleyle izni alır; izin yoksa izinYok() true döner. */
  function tarayiciKonusucu() {
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return null;
    const ss = window.speechSynthesis;
    let sesler = [];
    const yukle = () => { try { sesler = ss.getVoices() || []; } catch (_) { sesler = []; } };
    yukle();
    if (ss.addEventListener) ss.addEventListener('voiceschanged', yukle);
    else ss.onvoiceschanged = yukle;
    const sesSec = dil => {
      const kod = dil === 'en' ? 'en' : 'tr';
      const uygun = sesler.filter(v => String(v.lang || '').toLowerCase().replace('_', '-').indexOf(kod) === 0);
      /* Öncelik: doğal/online sesler (Edge "Natural", Google), İngilizcede en-GB. */
      const puan = v => (/natural|neural|online/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (kod === 'en' && /GB/i.test(v.lang) ? 1 : 0);
      uygun.sort((a, b) => puan(b) - puan(a));
      return uygun[0] || null;
    };
    let aktif = null, aktifBas = 0, bekleyen = null, izinYok = false, kilitli = true, kesZaman = null;
    const dinleyiciler = [];
    function sesle(metin, dil, s) {
      const u = new SpeechSynthesisUtterance(konusmaMetni(metin, dil));
      const v = sesSec(dil);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = dil === 'en' ? 'en-GB' : 'tr-TR';
      const h = kis(s && s.heyecan != null ? s.heyecan : 0.3, 0, 1);
      u.rate = kis(0.98 + h * 0.4, 0.9, 1.45);
      u.pitch = kis(0.95 + h * 0.5, 0.8, 1.6);
      u.volume = 1;
      const bitti = e => {
        if (e && e.error === 'not-allowed') { izinYok = true; dinleyiciler.forEach(f => { try { f('izin'); } catch (_) {} }); }
        if (aktif !== u) return;
        aktif = null;
        if (bekleyen) { const x = bekleyen; bekleyen = null; sesle(x[0], x[1], x[2]); }
      };
      u.onend = bitti; u.onerror = bitti;
      u.onstart = () => { izinYok = false; kilitli = false; };
      aktif = u; aktifBas = Date.now();
      try { ss.speak(u); } catch (_) { aktif = null; }
    }
    setInterval(() => {
      try {
        if (aktif && Date.now() - aktifBas > 9000) { aktif = null; ss.cancel(); }
        if (ss.paused) ss.resume();
      } catch (_) {}
    }, 2500);
    return {
      konus(metin, dil, s) {
        s = (s && typeof s === 'object') ? s : { kes: !!s, oncelik: s ? 3 : 0 };
        /* Sitenin ses anahtarı kapalıysa spiker de susar (yazı sürer). */
        try { if (window.__gvSesKapali && window.__gvSesKapali()) return false; } catch (_) {}
        /* Cihazda bu dilde ses yoksa (liste yüklendiyse) başka dilin sesiyle
           Türkçe okutmak yerine susulur; yorum yazıyla akar. */
        if (sesler.length && !sesSec(dil)) return false;
        try {
          if (s.kes) {
            bekleyen = null; aktif = null; ss.cancel();
            const tut = Date.now(); aktifBas = tut;
            aktif = { bekliyor: true };
            clearTimeout(kesZaman);
            kesZaman = setTimeout(() => { aktif = null; sesle(metin, dil, s); }, 70);
            return true;
          }
          if (aktif) {
            if ((s.oncelik || 0) >= 2) { bekleyen = [metin, dil, s]; return true; }
            return false;
          }
          sesle(metin, dil, s);
          return true;
        } catch (_) { return false; }
      },
      mesgul() { if (aktif && Date.now() - aktifBas > 9000) aktif = null; return !!aktif; },
      iptal() { bekleyen = null; aktif = null; try { ss.cancel(); } catch (_) {} },
      sesVarMi(dil) { return !!sesSec(dil); },
      /* Ses listesi henüz gelmediyse (bazı tarayıcılarda geç gelir) dene. */
      kullanilabilir(dil) { return !sesler.length || !!sesSec(dil); },
      sesAdi(dil) { const v = sesSec(dil); return v ? v.name : ''; },
      izinYok() { return izinYok; },
      /* Kullanıcı dokunuşu içinde çağrılmalı (pointerdown/keydown). */
      kilitAc() {
        if (!kilitli && !izinYok) return;
        try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.onstart = () => { kilitli = false; izinYok = false; }; ss.speak(u); kilitli = false; izinYok = false; } catch (_) {}
      },
      dinle(f) { dinleyiciler.push(f); }
    };
  }

  const Y = { Spiker, metin, CUMLELER: C, CANLI, tarayiciKonusucu, konusmaMetni };
  if (typeof module !== 'undefined' && module.exports) module.exports = Y;
  else kok.FutbolYorum = Y;
})(typeof window !== 'undefined' ? window : globalThis);
