'use strict';
/* FUTBOL 3D — maç motoru (tools/oyun-kaynaklari/futbol/motor.js).
   Kullanıcı isteğindeki kurallar doğrulanır: yönlü şut/pas (kaleye
   kendiliğinden yönlendirme yok), ofsayt, faul → frikik / ceza sahasında
   penaltı, sarı/kırmızı kart, uyarı, hakem hatası, 3 değişiklik, diziliş ve
   oyun stilleri, tam maç YZ'ye karşı YZ. */
const assert = require('assert');
const M = require('../tools/oyun-kaynaklari/futbol/motor.js');
const { YB, YE, PENALTI_NOKTA } = M.SABIT;

const yeniMac = (ek) => new M.Mac(Object.assign({ ev: 0, dep: 1, tohum: 42, sureSn: 300, hakemHata: 0 }, ek || {}));
const bos = { mx: 0, mz: 0 };
function oyunaBasla(m) {
  /* Başlama vuruşunu geç: durumu doğrudan oyuna al. */
  m.duranTop = null; m.durum = 'oyun';
}
function topuVer(m, p) {
  m.top.x = p.x + Math.cos(p.yon) * 0.7; m.top.z = p.z + Math.sin(p.yon) * 0.7; m.top.y = M.SABIT.TOP_R;
  m.top.vx = m.top.vy = m.top.vz = 0; m.top.sahip = p; m.top.sonDokunan = p; m.top.sonTakim = p.takim; m.top.bekleme = 0;
  m.kontrol[p.takim] = p;
}
function yerlestir(p, x, z, yon) { p.x = x; p.z = z; p.vx = p.vz = 0; if (yon != null) p.yon = yon; }
function adimlar(m, n, girdi) { for (let i = 0; i < n; i++) m.adim(1 / 60, girdi || bos); }
function bas(m, tus, yon, kare) {
  /* Tuşa bas (kare kadar), sonra bırak. */
  for (let i = 0; i < (kare || 1); i++) m.adim(1 / 60, Object.assign({}, yon, { [tus]: true }));
  m.adim(1 / 60, Object.assign({}, yon));
}
function olayVar(m, tur, f) { return m._kayit.some(o => o.tur === tur && (!f || f(o))); }
function kaydet(m) {
  m._kayit = [];
  const asil = m.olay.bind(m);
  m.olay = (t, e) => { const o = asil(t, e); m._kayit.push(o); return o; };
}

// ---------- 1) başlangıç: 22 oyuncu, kendi yarı sahalarında, top ortada ----------
{
  const m = yeniMac();
  assert.strictEqual(m.oyuncular.length, 22);
  assert.ok(m.oyuncular.filter(p => p.takim === 0).every(p => p.x <= 0.01), 'ev sahibi kendi yarısında');
  assert.ok(m.oyuncular.filter(p => p.takim === 1).every(p => p.x >= -0.01), 'deplasman kendi yarısında');
  assert.deepStrictEqual([m.top.x, m.top.z], [0, 0]);
  assert.strictEqual(m.durum, 'baslama');
  /* Kadrolar: 16 kişi, adlar benzersiz ve gerçek değil (kurgusal). */
  for (let k = 0; k < M.KULUPLER.length; k++) {
    const kadro = M.kadroUret(k);
    assert.strictEqual(kadro.length, 16);
    assert.strictEqual(new Set(kadro.map(v => v.ad)).size, 16, 'adlar benzersiz: ' + M.KULUPLER[k].ad);
    assert.strictEqual(kadro.filter(v => v.mevki === 'KL').length, 2, 'iki kaleci (biri yedek)');
  }
  assert.deepStrictEqual(M.kadroUret(3).map(v => v.ad), M.kadroUret(3).map(v => v.ad), 'kadro her açılışta aynı');
  const hepsi = M.KULUPLER.flatMap((_, k) => M.kadroUret(k).map(v => v.ad.split(' ').slice(1).join(' ')));
  assert.strictEqual(new Set(hepsi).size, hepsi.length, 'soyadları kulüpler arasında da benzersiz (aynı maçta iki "K. Bulut" olmasın)');
  console.log('  ✓ 1) başlangıç dizilimi ve kurgusal kadrolar');
}

// ---------- 2) şut BASILAN YÖNE gider (kaleye yönlendirme yok) ----------
{
  const m = yeniMac(); oyunaBasla(m);
  const p = m.oyuncular.find(o => o.takim === 0 && o.slot === 9);
  yerlestir(p, 20, 0, 0); topuVer(m, p);
  assert.strictEqual(m.yon(0), 1, 'ilk yarı ev sahibi +x\'e hücum eder');
  /* Sola (geriye, kendi kalesine doğru) basılı şut: top −x'e gitmeli. */
  bas(m, 'sut', { mx: -1, mz: 0 }, 20);
  assert.ok(m.top.vx < -10, 'şut basılan yöne (−x) gitmeli, vx=' + m.top.vx.toFixed(1));
  assert.ok(Math.abs(m.top.vz) < Math.abs(m.top.vx) * 0.25, 'yana sapma küçük olmalı');

  const m2 = yeniMac(); oyunaBasla(m2);
  const q = m2.oyuncular.find(o => o.takim === 0 && o.slot === 9);
  yerlestir(q, 30, 0, 0); topuVer(m2, q);
  bas(m2, 'sut', { mx: 0, mz: 1 }, 15);           // aşağı (taça doğru)
  assert.ok(m2.top.vz > 10 && Math.abs(m2.top.vx) < 4, 'şut aşağı yöne gitmeli');

  /* Hiç yön yoksa oyuncunun BAKTIĞI yöne. */
  const m3 = yeniMac(); oyunaBasla(m3);
  const r = m3.oyuncular.find(o => o.takim === 0 && o.slot === 9);
  yerlestir(r, 0, 0, Math.PI / 2); topuVer(m3, r);
  bas(m3, 'sut', bos, 10);
  assert.ok(m3.top.vz > 10, 'tuşsuz şut bakılan yöne (+z) gitmeli');
  console.log('  ✓ 2) şut basılan yöne / bakış yönüne gider');
}

// ---------- 3) pas: basılan yöndeki arkadaşa; koni boşsa boşluğa ----------
{
  const m = yeniMac(); oyunaBasla(m);
  const L = m.oyuncular.filter(o => o.takim === 0 && !o.kaleci);
  const [p, yukari, sag] = L;
  /* Diğer herkes uzakta. */
  L.slice(3).forEach((o, i) => yerlestir(o, -40, -30 + i * 2));
  m.oyuncular.filter(o => o.takim === 1).forEach((o, i) => yerlestir(o, 45, -30 + i * 5));
  yerlestir(p, 0, 0, 0); yerlestir(yukari, 0, -15); yerlestir(sag, 15, 0);
  topuVer(m, p);
  bas(m, 'pas', { mx: 0, mz: -1 });
  assert.ok(m.top.vz < -8 && Math.abs(m.top.vx) < 3, 'yukarı pas yukarıdaki arkadaşa gitmeli');
  assert.strictEqual(m.kontrol[0], yukari, 'kontrol pası alacak oyuncuya geçmeli');

  const m2 = yeniMac(); oyunaBasla(m2);
  const L2 = m2.oyuncular.filter(o => o.takim === 0 && !o.kaleci);
  L2.forEach((o, i) => yerlestir(o, -40, -30 + i * 3));
  m2.oyuncular.filter(o => o.takim === 1).forEach((o, i) => yerlestir(o, 45, -30 + i * 5));
  yerlestir(L2[0], 0, 0, 0); topuVer(m2, L2[0]);
  bas(m2, 'pas', { mx: 0, mz: 1 });               // aşağıda kimse yok
  assert.ok(m2.top.vz > 8 && Math.abs(m2.top.vx) < 3, 'koni boşsa top basılan yöne boşluğa gitmeli');
  console.log('  ✓ 3) pas basılan yöndeki arkadaşa ya da boşluğa');
}

// ---------- 4) ofsayt: vuruş anındaki konum, topa ilk dokunan ----------
{
  const kur = (forvetX) => {
    const m = yeniMac(); oyunaBasla(m); kaydet(m);
    const ev = m.oyuncular.filter(o => o.takim === 0 && !o.kaleci);
    const dep = m.oyuncular.filter(o => o.takim === 1);
    ev.forEach((o, i) => yerlestir(o, -20, -30 + i * 6));
    dep.forEach((o, i) => yerlestir(o, o.kaleci ? 51 : 10, (i % 2 ? 1 : -1) * (5 + i * 2.4)));   // savunma çizgisi x=10, pas hattı açık
    const pasci = ev[0], forvet = ev[1];
    yerlestir(pasci, 0, 0, 0); yerlestir(forvet, forvetX, 0);
    topuVer(m, pasci);
    bas(m, 'pas', { mx: 1, mz: 0 });
    /* Kontrol pası alacak forvete geçti: topa doğru koşsun. */
    for (let i = 0; i < 240 && !olayVar(m, 'ofsayt') && m.top.sahip !== forvet; i++) m.adim(1 / 60, { mx: -1, mz: 0 });
    return { m, forvet };
  };
  const a = kur(20);
  assert.ok(olayVar(a.m, 'ofsayt'), 'savunmanın arkasındaki forvet ofsayt olmalı');
  assert.strictEqual(a.m.durum, 'duranTop'); assert.strictEqual(a.m.duranTop.tur, 'frikik');
  assert.strictEqual(a.m.duranTop.takim, 1, 'frikik rakibe');
  const b = kur(6);
  assert.ok(!olayVar(b.m, 'ofsayt'), 'savunma önündeki forvet ofsayt değil');
  /* Taçtan ofsayt olmaz. */
  const m = yeniMac(); kaydet(m);
  m.duranTopBaslat('tac', 0, 10, YE + 1);
  const ev = m.oyuncular.filter(o => o.takim === 0 && !o.kaleci);
  m.oyuncular.filter(o => o.takim === 1 && !o.kaleci).forEach((o, i) => yerlestir(o, 15, -30 + i * 6));
  const f = ev.find(o => o !== m.duranTop.vuran); yerlestir(f, 30, YE - 6);
  m.duranTop.sure = 5;
  const v = m.duranTop.vuran; m.kontrol[0] = v;
  bas(m, 'pas', { mx: 1, mz: -0.3 });
  for (let i = 0; i < 240; i++) m.adim(1 / 60, bos);
  assert.ok(!olayVar(m, 'ofsayt'), 'taçtan ofsayt olmamalı');
  console.log('  ✓ 4) ofsayt kuralı (vuruş anı, ilk dokunuş, taç muafiyeti)');
}

// ---------- 5) faul: dışarıda frikik, ceza sahasında penaltı ----------
{
  const m = yeniMac(); oyunaBasla(m); kaydet(m);
  const fv = m.oyuncular.find(o => o.takim === 0 && o.slot === 9);
  const df = m.oyuncular.find(o => o.takim === 1 && o.slot === 3);
  yerlestir(fv, 20, 5, 0); topuVer(m, fv);
  m._faul(df, fv, { siddet: 0.1 });
  assert.ok(olayVar(m, 'faul'));
  assert.strictEqual(m.duranTop.tur, 'frikik'); assert.strictEqual(m.duranTop.takim, 0);
  assert.deepStrictEqual([m.duranTop.x, m.duranTop.z], [20, 5]);

  const m2 = yeniMac(); oyunaBasla(m2); kaydet(m2);
  const fv2 = m2.oyuncular.find(o => o.takim === 0 && o.slot === 9);
  const df2 = m2.oyuncular.find(o => o.takim === 1 && o.slot === 3);
  yerlestir(fv2, YB - 8, 3, 0); topuVer(m2, fv2);
  m2._faul(df2, fv2, { siddet: 0.1 });
  assert.strictEqual(m2.duranTop.tur, 'penalti', 'ceza sahasındaki faul penaltı');
  assert.strictEqual(m2.top.x, YB - PENALTI_NOKTA); assert.strictEqual(m2.top.z, 0);
  const kl = m2.kaleci(1);
  assert.ok(Math.abs(kl.x - YB) < 1, 'kaleci çizgide');
  assert.ok(m2.oyuncular.filter(o => o.sahada && !o.kaleci && o !== m2.duranTop.vuran)
    .every(o => !m2.cezaSahasinda(o.x, o.z, 1)), 'diğerleri ceza sahası dışında');
  /* Yakın frikikte baraj kurulur. */
  const m3 = yeniMac(); oyunaBasla(m3);
  m3.duranTopBaslat('frikik', 0, YB - 22, 0);
  assert.ok(m3.duranTop.baraj && m3.duranTop.baraj.length >= 3, 'baraj kurulmalı');
  console.log('  ✓ 5) faul → frikik / penaltı, baraj');
}

// ---------- 6) kartlar: uyarı, sarı, ikinci sarıdan kırmızı, oyundan atılma ----------
{
  const m = yeniMac(); oyunaBasla(m); kaydet(m);
  const fv = m.oyuncular.find(o => o.takim === 0 && o.slot === 9);
  const df = m.oyuncular.find(o => o.takim === 1 && o.slot === 3);
  yerlestir(fv, -10, 20, 0); yerlestir(df, -9, 20, 0);
  m._faul(df, fv, { siddet: 0.35 });
  assert.ok(olayVar(m, 'uyari'), 'orta sertlik → sözlü uyarı');
  oyunaBasla(m);
  m._faul(df, fv, { siddet: 0.4 });
  assert.ok(olayVar(m, 'sari'), 'uyarılmış oyuncunun tekrar faulü → sarı');
  oyunaBasla(m);
  m._faul(df, fv, { siddet: 0.7 });
  assert.ok(olayVar(m, 'kirmizi', o => o.neden === 'ikinciSari'), 'ikinci sarı → kırmızı');
  assert.strictEqual(df.sahada, false);
  assert.strictEqual(m.sahadakiler(1).length, 10, 'takım 10 kişi kalmalı');
  assert.ok(m.degisiklikIste(1, df.id, m.takimlar[1].yedek[2]).ok === false, 'kırmızı gören değiştirilemez');
  /* Gol fırsatını faulle engelleme → direkt kırmızı. */
  const m2 = yeniMac(); oyunaBasla(m2); kaydet(m2);
  const f2 = m2.oyuncular.find(o => o.takim === 0 && o.slot === 9);
  m2.oyuncular.filter(o => o.takim === 1 && !o.kaleci).forEach((o, i) => yerlestir(o, 0, -30 + i * 5));
  const d2 = m2.oyuncular.find(o => o.takim === 1 && o.slot === 2);
  yerlestir(f2, YB - 20, 0, 0); yerlestir(d2, YB - 21, 0, 0); topuVer(m2, f2);
  m2._faul(d2, f2, { siddet: 0.2 });
  assert.ok(olayVar(m2, 'kirmizi'), 'son adam faulü kırmızı');
  /* Kaleci atılınca yedek kaleci girer. */
  const m3 = yeniMac(); oyunaBasla(m3); kaydet(m3);
  const k3 = m3.kaleci(1);
  m3.kartGoster(k3, 'kirmizi');
  const yeniKL = m3.kaleci(1);
  assert.ok(yeniKL && yeniKL !== k3, 'yeni kaleci olmalı');
  assert.ok(olayVar(m3, 'degisiklik'), 'yedek kaleci değişiklikle girer');
  console.log('  ✓ 6) uyarı, sarı, kırmızı, kaleci atılması');
}

// ---------- 7) değişiklik: maç başına 3, kurallar ----------
{
  const m = yeniMac(); kaydet(m);
  m.durum = 'duranTop';
  const T = m.takimlar[0];
  const cikanlar = m.sahadakiler(0).filter(p => !p.kaleci).slice(0, 4);
  const yedek = T.yedek.slice();
  cikanlar[0].kondisyon = 30;
  for (let i = 0; i < 3; i++) assert.ok(m.degisiklikIste(0, cikanlar[i].id, yedek[i + 1]).ok, (i + 1) + '. değişiklik');
  assert.strictEqual(T.degisiklik, 3);
  assert.strictEqual(m.sahadakiler(0).length, 11);
  const giren = m.oyuncular.find(p => p.id === yedek[1]);
  assert.ok(giren.sahada && giren.kondisyon === 100, 'giren oyuncu sahada ve dinç');
  assert.strictEqual(m.degisiklikIste(0, cikanlar[3].id, yedek[4]).neden, 'hak_bitti', '4. değişiklik yok');
  assert.ok(!m.degisiklikIste(0, giren.id, cikanlar[0].id).ok, 'çıkan oyuncu geri giremez');
  /* Açık oyunda istenen değişiklik ilk duran topta yapılır. */
  const m2 = yeniMac(); oyunaBasla(m2);
  const c = m2.sahadakiler(0).find(p => p.slot === 5);
  const r = m2.degisiklikIste(0, c.id, m2.takimlar[0].yedek[2]);
  assert.ok(r.ok && r.bekliyor, 'açık oyunda beklemeye alınır');
  assert.ok(c.sahada, 'hemen çıkmaz');
  m2.duranTopBaslat('tac', 1, 0, YE + 1);
  m2.adim(1 / 60, bos);
  assert.ok(!c.sahada, 'duran topta değişiklik yapılır');
  console.log('  ✓ 7) oyuncu değişikliği (3 hak, beklemeli)');
}

// ---------- 8) diziliş ve oyun stilleri ----------
{
  const m = yeniMac(); oyunaBasla(m);
  assert.ok(m.dizilisAyarla(0, '3-5-2'));
  const yerler = m.sahadakiler(0).map(p => m.dizilisYeri(0, p.slot).mevki);
  assert.strictEqual(yerler.filter(x => x === 'STP').length, 3, '3-5-2: üç stoper');
  /* Özel diziliş: birebir uygulanır. */
  const ozel = M.DIZILISLER['4-4-2'].map(s => s.slice()); ozel[10] = ['FV', -2, 20];
  assert.ok(m.dizilisAyarla(0, null, ozel));
  const fv = m.sahadakiler(0).find(p => p.slot === 10);
  assert.deepStrictEqual([m.dizilisYeri(0, fv.slot).x, m.dizilisYeri(0, fv.slot).z], [-2, 20]);
  assert.strictEqual(m.takimlar[0].dizilis, 'ozel');
  /* Stil: tam hücum takımı, tam savunma takımından daha önde konumlanır. */
  const ortalamaX = (stil) => {
    const k = yeniMac({ evStil: stil, depStil: 'dengeli', tohum: 9 }); oyunaBasla(k);
    const ev = k.sahadakiler(0).find(p => p.slot === 6);
    yerlestir(ev, 0, 0, 0); topuVer(k, ev);
    k.kullanici = null;                              // herkes YZ
    let toplam = 0, n = 0;
    for (let i = 0; i < 120; i++) {
      k.adim(1 / 60, bos);
      if (k.top.sahip && k.top.sahip.takim === 0) { k.top.sahip.vx = k.top.sahip.vz = 0; }
      k.sahadakiler(0).filter(p => !p.kaleci).forEach(p => { toplam += p.hedefX || p.x; n++; });
    }
    return toplam / n;
  };
  const h = ortalamaX('tamHucum'), s = ortalamaX('tamSavunma'), o = ortalamaX('otobus');
  assert.ok(h > s + 8, 'tam hücum daha önde: ' + h.toFixed(1) + ' > ' + s.toFixed(1));
  assert.ok(s > o, 'otobüsü çek en geride');
  assert.ok(M.STIL_ADLARI.length >= 7);
  for (const k of M.STIL_ADLARI) assert.ok(M.STILLER[k].tr && M.STILLER[k].en, 'stil adı TR/EN');
  console.log('  ✓ 8) diziliş (hazır + özel) ve oyun stilleri');
}

// ---------- 9) hakem hatası ----------
{
  const m = yeniMac({ hakemHata: 1 }); oyunaBasla(m); kaydet(m);
  const fv = m.oyuncular.find(o => o.takim === 0 && o.slot === 9);
  const df = m.oyuncular.find(o => o.takim === 1 && o.slot === 3);
  yerlestir(fv, 0, 0, 0); topuVer(m, fv);
  m._faul(df, fv, { siddet: 0.2 });
  assert.ok(olayVar(m, 'hakemGormedi'), 'hata oranı yüksekken faul görülmeyebilir');
  assert.strictEqual(m.durum, 'oyun', 'oyun devam eder');
  console.log('  ✓ 9) hakem hatası (görmedi) olayı');
}

// ---------- 10) tam maç: YZ'ye karşı YZ, hata yok, devre ve bitiş ----------
{
  for (const tohum of [1, 7, 2026]) {
    const m = yeniMac({ tohum, sureSn: 120, kullaniciTakim: null, hakemHata: 0.04, ev: tohum % 8, dep: (tohum + 3) % 8 });
    const turler = new Map();
    let kare = 0;
    while (m.durum !== 'bitti' && kare < 60 * 400) {
      m.adim(1 / 60, null);
      if (m.durum === 'devreArasi') m.ikinciYari();
      for (const o of m.olaylariAl()) turler.set(o.tur, (turler.get(o.tur) || 0) + 1);
      kare++;
      assert.ok(isFinite(m.top.x) && isFinite(m.top.z) && isFinite(m.top.y), 'top konumu sayı olmalı');
      for (const p of m.oyuncular) if (p.sahada) assert.ok(Math.abs(p.x) <= YB + 1.6 && Math.abs(p.z) <= YE + 1.6, 'oyuncu saha içinde');
    }
    assert.strictEqual(m.durum, 'bitti', 'maç bitmeli (tohum ' + tohum + ')');
    assert.ok(turler.get('devre') === 1 && turler.get('bitis') === 1, 'devre ve bitiş olayları');
    assert.ok((turler.get('pas') || 0) > 20, 'pas yapılmalı');
    assert.ok((turler.get('sut') || 0) >= 1, 'şut çekilmeli');
    assert.ok(m.skor[0] >= 0 && m.skor[1] >= 0 && m.skor[0] + m.skor[1] < 15, 'skor makul: ' + m.skor);
    console.log('    tohum ' + tohum + ': ' + m.takimlar[0].kulup.kisa + ' ' + m.skor[0] + '-' + m.skor[1] + ' ' + m.takimlar[1].kulup.kisa +
      ' · şut ' + m.istat.sut.join('/') + ' · pas ' + m.istat.pas.join('/') + ' · faul ' + m.istat.faul.join('/') +
      ' · olay: ' + ['gol', 'kurtaris', 'kacirdi', 'faul', 'ofsayt', 'korner', 'tac', 'aut', 'sari', 'degisiklik'].map(k => k + ' ' + (turler.get(k) || 0)).join(', '));
  }
  console.log('  ✓ 10) tam maç YZ vs YZ (3 tohum)');
}

// ---------- 11) çevrimiçi: iki insan takım + ağ karesi gidiş-dönüş ----------
{
  const sv = new M.Mac({ ev: 2, dep: 5, tohum: 77, sureSn: 120, insanTakimlar: [0, 1], kullaniciTakim: null, hakemHata: 0 });
  oyunaBasla(sv);
  /* Her iki taraf da kendi girdisiyle oynar: iki tarafın kontrol ettiği oyuncu sağa/sola koşar. */
  const a0 = sv.kontrol[0], a1 = sv.kontrol[1];
  const x0 = a0.x, x1 = a1.x;
  for (let i = 0; i < 30; i++) sv.adim(1 / 60, [{ mx: 1, mz: 0 }, { mx: -1, mz: 0 }]);
  assert.ok(a0.x > x0 + 1 && a1.x < x1 - 1, 'iki insan oyuncu da kendi girdisine göre koşmalı');
  /* Girdi paketi sıkıştırma */
  const pk = M.AG.girdiPaketle({ mx: 0.5, mz: -1, pas: true, kos: true });
  assert.deepStrictEqual(M.AG.girdiAc(pk), { mx: 0.5, mz: -1, pas: true, sut: false, ara: false, orta: false, kos: true, degistir: false, mudahale: false, falso: false });
  /* İstemci maçı: aynı kurulumdan aynı kadro; kare uygulanınca durum eşleşir. */
  const ist = M.AG.istemciMaci(M.AG.kurulum(sv), 1);
  assert.deepStrictEqual(ist.oyuncular.map(p => p.veri.ad), sv.oyuncular.map(p => p.veri.ad), 'istemci kadrosu sunucuyla aynı');
  for (let i = 0; i < 200; i++) sv.adim(1 / 60, [{ mx: 0.3, mz: 0.2, kos: true }, null]);
  const k = M.AG.kare(sv, [{ tur: 'gol', takim: 0, oyuncu: 'X' }]);
  const json = JSON.stringify(k);
  assert.ok(json.length < 4000, 'kare küçük olmalı (' + json.length + ' bayt)');
  M.AG.uygula(ist, JSON.parse(json));
  for (let i = 0; i < 30; i++) M.AG.yumusat(ist, 1 / 60);
  assert.strictEqual(ist.durum, sv.durum); assert.deepStrictEqual(ist.skor, sv.skor);
  for (const p of sv.oyuncular.filter(o => o.sahada)) {
    const q = ist.oyuncular.find(o => o.id === p.id);
    assert.ok(q && q.sahada && Math.hypot(q.x - p.x, q.z - p.z) < 2.0, 'oyuncu konumu eşleşmeli (öngörü payı): ' + p.veri.ad);
  }
  assert.ok(Math.hypot(ist.top.x - sv.top.x, ist.top.z - sv.top.z) < 1.5, 'top konumu eşleşmeli');
  assert.strictEqual(ist.kontrol[0].id, sv.kontrol[0].id);
  assert.deepStrictEqual(ist.olaylariAl().map(o => o.tur), ['gol'], 'kare olayları istemciye geçer');
  /* Değişiklik ve kırmızı kart karede görünür. */
  sv.durum = 'duranTop';
  const cik = sv.sahadakiler(0).find(p => p.slot === 7);
  assert.ok(sv.degisiklikIste(0, cik.id, sv.takimlar[0].yedek[3]).ok);
  sv.kartGoster(sv.sahadakiler(1).find(p => p.slot === 4), 'kirmizi');
  M.AG.uygula(ist, JSON.parse(JSON.stringify(M.AG.kare(sv, []))));
  assert.strictEqual(ist.sahadakiler(0).length, 11); assert.strictEqual(ist.sahadakiler(1).length, 10);
  assert.ok(ist.oyuncular.some(p => p.id === sv.takimlar[0].kadro.find(v => !sv.takimlar[0].yedek.includes(v.id) && v.id.endsWith('-14')).id && p.sahada) || ist.takimlar[0].degisiklik === 1);
  assert.strictEqual(ist.takimlar[0].degisiklik, 1);
  console.log('  ✓ 11) çevrimiçi: iki insan takım, ağ karesi gidiş-dönüş');
}

console.log('futbol-motor.test.js: TÜM TESTLER GEÇTİ');
