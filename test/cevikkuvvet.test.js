'use strict';
/* ÇEVİK KUVVET — tek kişilik oyun: zorluk × 15 bölüm, 7 harita, seviyeyle açılan
   özellikler, destek çağrısı, ikmal sandığı, takviye dalgaları, ilerleme kaydı.
   Oyun gerçek dosyasından (assets/oyunlar/tek-cevikkuvvet.html) jsdom'da yüklenir;
   tuval sahte bir 2B bağlamdır, oyun döngüsü test tarafından adım adım sürülür. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const KOK = path.join(__dirname, '..');
const DOSYA = path.join(KOK, 'assets', 'oyunlar', 'tek-cevikkuvvet.html');
const HTML = fs.readFileSync(DOSYA, 'utf8');

function sahteBaglam() {
  const grad = { addColorStop() {} };
  const t = {};
  return new Proxy(t, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'roundRect') return undefined;          // özgün kod yoksa rect'e düşer
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => grad;
      return function () {};
    },
    set(o, k, v) { o[k] = v; return true; }
  });
}

function yukle(opts) {
  opts = opts || {};
  const dom = new JSDOM(HTML, {
    url: 'https://www.masaoyunlari.com.tr/assets/oyunlar/tek-cevikkuvvet.html',
    runScripts: 'dangerously', pretendToBeVisual: false,
    beforeParse(w) {
      w.HTMLCanvasElement.prototype.getContext = () => sahteBaglam();
      w.requestAnimationFrame = () => 0;
      if (opts.depoYok) Object.defineProperty(w, 'localStorage', { get() { throw new Error('erişim yok'); } });
      if (opts.kayit) w.localStorage.setItem('cevikkuvvet-v1', opts.kayit);
    }
  });
  const w = dom.window;
  assert.ok(w.__ck, 'oyun yüklenmeli (__ck kancası)');
  return w;
}

function tablolar() {
  const w = yukle(), ck = w.__ck;
  assert.strictEqual(Object.keys(ck.MAPS).length, 7, '7 harita');
  assert.deepStrictEqual(Object.keys(ck.MAPS).map(k => ck.MAPS[k].ad),
    ['Belediye Kavşağı', 'İskele Meydanı', 'Çarşı Yokuşu', 'Plaza Bulvarı', 'Valilik Meydanı', 'Kordon Boyu', 'Stadyum Çıkışı']);
  assert.strictEqual(ck.CAMPAIGN.length, 15, '15 bölüm');
  assert.deepStrictEqual(Object.keys(ck.DIFF), ['kolay', 'orta', 'zor']);
  // her özellik bir kez tanıtılır; tanıtım sırası tasarımla aynı
  const sira = [];
  ck.CAMPAIGN.forEach((C, i) => C.feats.forEach(f => sira.push([f, i + 1])));
  const polis = sira.filter(x => ck.FEAT[x[0]].side === 'p').map(x => x[0] + '@' + x[1]);
  assert.deepStrictEqual(polis, ['bariyer@3', 'toma@5', 'takviye@7', 'kule@9', 'zirhli@11', 'sestopu@13']);
  const gost = sira.filter(x => ck.FEAT[x[0]].side === 'g').map(x => x[0]);
  assert.deepStrictEqual(gost, ['provokator', 'sapan', 'molotof', 'barikat', 'fisek', 'lastik', 'silahli', 'dalga']);
  ck.CAMPAIGN.forEach(C => assert.ok(ck.MAPS[C.map], C.name + ': harita var'));
  // Kolay 1. bölüm = özgün "Barışçıl Gösteri"
  const L = ck.levelParams('kolay', 0);
  assert.deepStrictEqual([L.name, L.n, L.morale, L.tension, L.leaders, L.pow, L.mol, L.am, JSON.stringify(L.zones)],
    ['Barışçıl Gösteri', 120, 45, 8, 2, 2.4, 0, 1, '[[860,330,1140,800]]']);
  assert.strictEqual(L.calls + L.crate + L.waves + L.barikat + L.armed, 0, 'ilk bölümde ek yok');
  // zorluk kendi içinde ve zorluklar arası artar
  for (let i = 0; i < 15; i++) {
    const k = ck.levelParams('kolay', i), o = ck.levelParams('orta', i), z = ck.levelParams('zor', i);
    assert.ok(z.n >= o.n && o.n >= k.n, 'kalabalık zor ≥ orta ≥ kolay @' + (i + 1));
    assert.ok(z.pow <= o.pow && o.pow <= k.pow, 'saldırganlık artar @' + (i + 1));
    assert.ok(z.calls >= o.calls && o.calls >= k.calls, 'destek hakkı zorda fazla @' + (i + 1));
    assert.ok(z.n <= 460, 'kalabalık üst sınırı');
    if (i) { const p = ck.levelParams('zor', i - 1); assert.ok(z.n >= p.n && z.tension >= p.tension - 4, 'bölümler zorlaşır @' + (i + 1)); }
  }
  assert.ok(ck.levelParams('zor', 14).calls >= 3 && ck.levelParams('zor', 14).crate > 0, 'zor son bölümde bonuslar');
  console.log('  ✓ 1) tablolar: 7 harita, 3 zorluk × 15 bölüm, özellik sırası, Kolay 1 = özgün senaryo, zorluk artışı');
}

function haritalar() {
  const w = yukle(), ck = w.__ck;
  for (const id of Object.keys(ck.MAPS)) {
    ck.buildMap(id);
    const col = ck.col(), ex = ck.exits(), M = ck.map();
    const ici = (x, y) => col.some(b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1);
    assert.ok(!ici(1000, 1330), id + ': polis başlangıcı boş');
    assert.ok(ex.some(e => e.arm === 'S'), id + ': polis tarafı çıkışı');
    if (M.kapali && !M.iskele) assert.ok(!ex.some(e => e.arm === M.kapali), id + ': kapalı kol çıkış değil');
    assert.ok(ex.length >= 3, id + ': en az 3 kaçış yolu');
    assert.ok(ck.bld().length >= 8, id + ': binalar');
    assert.ok(ck.props().length > 10, id + ': süsler');
    if (M.su) ck.props().forEach(p => assert.ok(!M.su.some(s => p.x > s.x0 && p.x < s.x1 && p.y > s.y0 && p.y < s.y1), id + ': suda süs yok'));
  }
  // bölüm bölgeleri yürünebilir alanda
  for (let i = 0; i < 15; i++) {
    const L = ck.levelParams('zor', i); ck.buildMap(L.map); const col = ck.col();
    for (const z of L.zones) { const x = (z[0] + z[2]) / 2, y = (z[1] + z[3]) / 2;
      assert.ok(!col.some(b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1), L.name + ': kalabalık bölgesi açık alanda'); }
  }
  console.log('  ✓ 2) haritalar: başlangıç/çıkış/kapalı kol tutarlı, suda süs yok, kalabalık bölgeleri açık alanda');
}

function butunBolumler() {
  const w = yukle(), ck = w.__ck, G = ck.G;
  let n = 0;
  for (const d of ['kolay', 'orta', 'zor']) {
    for (let i = 0; i < 15; i++) {
      ck.start(d, i);
      const L = G.L;
      assert.strictEqual(G.state, 'play');
      assert.strictEqual(G.prot.length, L.n, d + ' ' + (i + 1) + ': kalabalık sayısı');
      assert.strictEqual(G.calls, L.calls);
      if (L.F.has('toma')) assert.ok(G.veh.some(v => v.type === 'toma'), 'TOMA sahada');
      if (L.F.has('zirhli')) assert.ok(G.veh.some(v => v.type === 'zirhli'), 'zırhlı sahada');
      if (L.barikat) assert.ok(G.obs.some(o => o.side === 'g'), d + ' ' + (i + 1) + ': barikat kuruldu');
      if (L.armed) assert.strictEqual(G.prot.filter(p => p.armed).length, L.armed, 'silahlı sayısı');
      if (L.prov) assert.ok(G.prot.some(p => p.prov), 'provokatör var');
      // menü: ilk bölüm özgün 8 emir; ileride araç/kur/ses/takviye
      const ids = Array.from(G.MI, x => x.id);
      if (i === 0) assert.deepStrictEqual(ids, ['follow', 'line', 'gun', 'launcher', 'charge', 'gas', 'regroup', 'intim']);
      if (i === 14) assert.deepStrictEqual(ids.slice(8), ['arac', 'kur', 'ses', 'takviye']);
      // 25 sn oynat + her 5 sn'de bir çiz
      for (let k = 0; k < 5 && G.state === 'play'; k++) { ck.step(5); ck.render(); }
      assert.ok(['play', 'end'].includes(G.state), 'durum geçerli');
      assert.ok(Number.isFinite(G.morale) && Number.isFinite(G.opinion) && Number.isFinite(G.cmd.x), 'sayılar sonlu');
      n++;
    }
  }
  console.log('  ✓ 3) ' + n + ' görevin hepsi açılıyor, 25 sn oynanıyor ve çiziliyor (hata yok)');
}

function emirlerVeAraclar() {
  const w = yukle(), ck = w.__ck, G = ck.G;
  ck.start('orta', 14);
  // radyal menü: 12 dilim, her dilimin ortasına gelen fare o dilimi seçer
  G.state = 'play';
  const MI = G.MI, N = MI.length, cx = 500, cy = 380;
  for (let i = 0; i < N; i++) {
    const a = (-90 + i * 360 / N) * Math.PI / 180;
    const sonuc = ck.menuProbe(cx, cy, cx + Math.cos(a) * 80, cy + Math.sin(a) * 80, -1);
    assert.strictEqual(sonuc[0], i, 'menü dilimi ' + MI[i].id);
  }
  // alt menü: Araçlar → Zırhlı
  const ai = MI.findIndex(x => x.id === 'arac'), aa = (-90 + ai * 360 / N) * Math.PI / 180 + 0.2;
  const alt = ck.menuProbe(cx, cy, cx + Math.cos(aa) * (134 + 35), cy + Math.sin(aa) * (134 + 35), ai);
  assert.deepStrictEqual(Array.from(alt), [ai, 1], 'Araçlar alt menüsünde ikinci dilim (Zırhlı)');
  console.log('  ✓ 4) 12 dilimli radyal menü ve alt menü doğru dilimi seçiyor');

  // bariyer + kule yerleştirme
  const c = G.cmd; c.face.x = 0; c.face.y = -1;
  const ob0 = G.obs.length;
  assert.ok(ck.extFire('bariyer', c.x, c.y - 120), 'bariyer kuruldu');
  assert.ok(ck.extFire('kule', c.x + 60, c.y - 60), 'kule kuruldu');
  assert.strictEqual(G.obs.length, ob0 + 2);
  assert.ok(!ck.extFire('bariyer', c.x - 205, c.y - 30), 'bina içine bariyer kurulamaz');
  const bar = G.obs[G.obs.length - 2];
  assert.ok(bar.x1 - bar.x0 > bar.y1 - bar.y0, 'kuzeye bakarken bariyer yatay kurulur');
  // TOMA ateşi söndürür
  const toma = G.veh.find(v => v.type === 'toma');
  G.fires.push({ x: toma.x, y: toma.y - 150, r: 38, t: 0, life: 7 });
  const su0 = G.ammo.toma;
  assert.ok(ck.extFire('toma', toma.x, toma.y - 150), 'TOMA sıktı');
  assert.strictEqual(G.ammo.toma, su0 - 1);
  ck.step(1.5);
  assert.ok(!G.fires.some(f => !f.ob && Math.abs(f.x - toma.x) < 1 && f.life === 7 && f.t < 6), 'yangın söndü');
  // zırhlı araç barikatı yıkar
  const br = G.obs.find(o => o.side === 'g') || (() => { return ck.addBarricade(1000, 1050, true, false); })();
  assert.ok(br, 'yıkılacak barikat var');
  const zr = G.veh.find(v => v.type === 'zirhli');
  zr.x = (br.x0 + br.x1) / 2; zr.y = br.y1 + 40;
  ck.extFire('zirhli', (br.x0 + br.x1) / 2, (br.y0 + br.y1) / 2);
  ck.step(3);
  assert.ok(!G.obs.includes(br), 'zırhlı araç barikatı yıktı');
  ck.applyOrder('follow');
  assert.strictEqual(zr.tx, null, 'Takip emriyle zırhlı geri döner');
  // takviye ekip
  const p0 = G.cops.length; ck.applyOrder('takviye');
  assert.strictEqual(G.cops.length, p0 + 4, 'takviye 4 kişi');
  ck.applyOrder('takviye');
  assert.strictEqual(G.cops.length, p0 + 4, 'bekleme süresi dolmadan ikinci takviye yok');
  console.log('  ✓ 5) bariyer/kule yerleşimi, TOMA yangın söndürme, zırhlı barikat yıkma, takviye ekip');
}

function destekVeSandik() {
  const w = yukle(), ck = w.__ck, G = ck.G;
  ck.start('zor', 5);
  assert.strictEqual(G.calls, 2, 'zor 6. bölüm: 2 destek hakkı');
  assert.strictEqual(w.document.getElementById('desBtn').hidden, false, 'DESTEK düğmesi görünür');
  ck.openSupp();
  assert.strictEqual(G.state, 'destek'); assert.strictEqual(w.document.getElementById('supp').hidden, false);
  const n0 = G.cops.length;
  w.document.querySelector('.sopt[data-s="ekip"]').click();
  assert.strictEqual(G.state, 'play'); assert.strictEqual(G.cops.length, n0 + 5); assert.strictEqual(G.calls, 1);
  G.cops[0].down = true; G.cops[0].hp = 0;
  ck.openSupp(); w.document.querySelector('.sopt[data-s="saglik"]').click();
  assert.strictEqual(G.cops[0].down, false, 'sağlık ekibi yaralıyı kaldırdı'); assert.strictEqual(G.calls, 0);
  ck.openSupp(); assert.strictEqual(G.state, 'play', 'hak bitince panel açılmaz');
  assert.strictEqual(w.document.getElementById('desBtn').hidden, true, 'hak bitince düğme gizlenir');
  // helikopter + ikmal sandığı
  ck.applySupport('heli', true); assert.ok(G.heli); ck.step(1); assert.ok(G.heli.t < 15);
  G.ammo.gas = 0;
  G.crates.push({ x: G.cmd.x + 10, y: G.cmd.y, z: 0, t: 0 });
  const once = JSON.stringify([G.calls, G.ammo.gas, G.cops.map(o => o.hp)]);
  ck.step(0.2);
  assert.strictEqual(G.crates.length, 0, 'sandık alındı');
  assert.notStrictEqual(JSON.stringify([G.calls, G.ammo.gas, G.cops.map(o => o.hp)]), once, 'sandık bir bonus verdi');
  // kendiliğinden sandık atılır
  G.crateT = 0.01; ck.step(0.2); assert.ok(G.crates.length >= 1, 'zamanı gelince sandık atılır');
  console.log('  ✓ 6) destek paneli (takviye/sağlık/helikopter), hak sayacı, ikmal sandığı');
}

function dalgalarVeOzel() {
  const w = yukle(), ck = w.__ck, G = ck.G;
  ck.start('zor', 13);
  assert.ok(G.wq >= 2, 'zor 14. bölümde takviye dalgaları');
  const n0 = G.prot.length, q0 = G.wq, N0 = G.N0;
  G.nextWave = 0; ck.step(0.3);
  assert.strictEqual(G.wq, q0 - 1); assert.ok(G.prot.length > n0 && G.N0 > N0, 'yeni kalabalık geldi');
  // dalga bekliyorken bölüm bitmez
  for (const p of G.prot) p.removed = true;
  G.wq = 1; G.nextWave = 1e9; ck.step(0.3);
  assert.strictEqual(G.state, 'play', 'bekleyen dalga varken görev bitmez');
  assert.strictEqual(G.wq, 0, 'kalabalık bitince sıradaki dalga hemen gelir');
  // silahlı provokatör ateş eder ve görünür olur
  ck.start('zor', 11);
  const a = G.prot.find(p => p.armed);
  a.st = 'riot'; a.wake = 0; a.x = G.cmd.x; a.y = G.cmd.y - 300; a.throwCd = 0;
  ck.step(0.2);
  assert.ok(a.reveal > 0, 'ateş eden silahlı görünür olur');
  assert.ok(G.tracers.some(t => t.col) || a.throwCd > 0, 'atış izi');
  // gözaltı: büyük ödül
  const op = G.opinion; a.st = 'riot'; a.x = G.cmd.x + 20; a.y = G.cmd.y; a.reveal = 3;
  ck.tryArrest(); ck.step(1.6);
  assert.strictEqual(G.stats.armed, 1, 'silahlı gözaltı sayıldı');
  // iskele: kaçan vapura biner
  ck.start('kolay', 1);
  const p = G.prot[0]; p.st = 'flee'; p.x = 1000; p.y = 290; p.exitT = 5; p.exit = ck.exits().findIndex(e => e.arm === 'N');
  ck.step(0.5);
  assert.ok(p.removed, 'iskele haritasında kaçan vapura binip dağılır');
  console.log('  ✓ 7) takviye dalgaları, dalga varken görev bitmez, silahlı provokatör, iskele çıkışı');
}

function ilerleme() {
  let w = yukle(), ck = w.__ck, G = ck.G;
  // menü: yalnız 1. bölüm açık
  const kart = w.document.querySelectorAll('#levels .lc');
  assert.strictEqual(kart.length, 15);
  assert.strictEqual([...kart].filter(b => !b.disabled).length, 1, 'başta yalnız 1. bölüm açık');
  ck.start('kolay', 0);
  ck.endGame(true, 'win');
  assert.strictEqual(G.state, 'end');
  assert.strictEqual(w.document.getElementById('eNext').hidden, false, 'Sonraki Bölüm düğmesi');
  const k = JSON.parse(w.localStorage.getItem('cevikkuvvet-v1'));
  assert.strictEqual(k.p.kolay.a, 1, '2. bölüm açıldı'); assert.ok(k.p.kolay.s[0] >= 1, 'yıldız kaydı');
  w.document.getElementById('eNext').click();
  assert.strictEqual(w.document.getElementById('brief').hidden, false, 'brifing açıldı');
  assert.ok(/Provokatör/.test(w.document.getElementById('bFeats').textContent), 'yeni özellik tanıtımı');
  w.document.getElementById('bGo').click();
  assert.strictEqual(G.state, 'play'); assert.strictEqual(G.level, 1);
  // kilitli bölüm açılamaz
  ck.toMenu(); ck.openBrief(9); assert.strictEqual(w.document.getElementById('brief').hidden, true, 'kilitli bölüm açılmaz');
  // kayıt yeniden yüklenir; bozuk kayıt sıfırlanır
  w = yukle({ kayit: JSON.stringify(k) });
  assert.strictEqual(w.__ck.save().p.kolay.a, 1, 'kayıt geri yüklendi');
  assert.strictEqual([...w.document.querySelectorAll('#levels .lc')].filter(b => !b.disabled).length, 2);
  w = yukle({ kayit: '{bozuk' });
  assert.strictEqual(w.__ck.save().p.kolay.a, 0, 'bozuk kayıt temiz başlar');
  // localStorage yok (gizli mod / çerçeve kısıtı): oyun yine açılır, ilerleme oturumda tutulur
  w = yukle({ depoYok: true });
  w.__ck.start('orta', 0); w.__ck.endGame(true, 'win');
  assert.strictEqual(w.__ck.save().p.orta.a, 1, 'depo yokken ilerleme bellekte');
  // rütbe
  assert.ok(/Rütbe/.test(w.document.getElementById('rank').textContent));
  console.log('  ✓ 8) ilerleme: kilitler, yıldız kaydı, sonraki bölüm + brifing, kayıt geri yükleme, depo yokken çalışma');
}

function siteKoprusu() {
  const w = yukle(), ck = w.__ck;
  ck.start('zor', 4);
  const o = w.__ckOzet();
  assert.strictEqual(o.durum, 'oynuyor'); assert.strictEqual(o.seviye, 'Bölüm 5 · ZOR');
  assert.ok(/Plaza Bulvarı · \d+ kişi sokakta/.test(o.metin), o.metin);
  assert.ok(/TEK-KOPRU-SON/.test(HTML) && /var OYUN = 'cevikkuvvet'/.test(HTML), 'site köprüsü');
  assert.ok(/gv-ses-kilidi/.test(HTML) && /TEK-KOPRU-BAS/.test(HTML), 'ses anahtarı + kare yakalama');
  const { uret } = require('../tools/cevikkuvvet-derle.js');
  assert.strictEqual(uret(), HTML, 'site dosyası kaynakla güncel (node tools/cevikkuvvet-derle.js)');
  // dokunmatik düğmeler
  for (const id of ['joy', 'bOrder', 'bCuff', 'bDes', 'bZi', 'bZo']) assert.ok(w.document.getElementById(id), id + ' düğmesi');
  assert.ok(/#bDes\{[^}]*width:58px;height:58px/.test(HTML), 'DESTEK düğmesi parmak boyunda');
  assert.ok(/\.lgrid\{display:grid/.test(HTML) && /@media \(max-width:760px\)\{\.card/.test(HTML), 'dar ekran düzeni');
  console.log('  ✓ 9) site köprüsü özeti, derleme güncel, dokunmatik düğmeler');
}

/* SERİ FİNALİ (kullanıcı isteği 29.11): Kolay / Orta / Zor için ayrı tebrik;
   oyuncu serinin bittiğini oyun sonunda anlar; "yeni bölümler yolda, takipte
   kal" duyurusu; menüde tamamlanan seri işaretlenir; sonraki seriye geçiş. */
function seriFinali() {
  const tamKayit = d => { const p = {}; for (const k of ['kolay', 'orta', 'zor']) p[k] = { a: 0, s: [], b: [] }; p[d] = { a: 14, s: new Array(14).fill(2), b: new Array(14).fill(1000) }; return JSON.stringify({ d, p, seen: {} }); };
  const metinler = {};
  for (const [d, sonraki] of [['kolay', 'orta'], ['orta', 'zor'], ['zor', null]]) {
    const w = yukle({ kayit: tamKayit(d) }), ck = w.__ck, $ = id => w.document.getElementById(id);
    /* final öncesi bölüm: final ekranı YOK */
    ck.start(d, 13); ck.endGame(true, 'win');
    assert.strictEqual($('eFinal').hidden, true, d + ': 14. bölümde final ekranı çıkmaz');
    assert.strictEqual($('eTitle').textContent, 'GÖREV BAŞARILI');
    assert.ok(!/SERİ/.test($('eTitle').textContent));
    /* 15. bölüm kazanıldı → o zorluğun finali */
    ck.start(d, 14); ck.endGame(true, 'win');
    assert.strictEqual($('eTitle').textContent, 'SERİ TAMAMLANDI', d + ': başlık');
    assert.strictEqual($('eFinal').hidden, false, d + ': final ekranı görünür');
    const f = $('eFinal').textContent;
    assert.ok(f.includes(ck.DIFF[d].ad + ' SERİ TAMAMLANDI'), d + ': zorluğa özel başlık');
    assert.ok(f.includes(ck.SERI_FINAL[d].metin), d + ': zorluğa özel tebrik metni');
    assert.ok(/yeni bölümler/i.test(f) && /Takipte kal/i.test(f), d + ': yeni bölümler duyurusu');
    assert.ok(/★ \d+ \/ 45/.test(f), d + ': seri yıldız özeti');
    assert.strictEqual($('eNext').hidden, true, d + ': sonraki bölüm yok');
    assert.strictEqual($('eDiff').hidden, !sonraki, d + ': sonraki seri düğmesi');
    metinler[d] = ck.SERI_FINAL[d].metin;
    /* menüde seri işaretli */
    ck.toMenu();
    assert.strictEqual($('seriBitti').hidden, false, d + ': menüde seri tamamlandı şeridi');
    assert.ok(/serisi tamamlandı/.test($('seriBitti').textContent) && /takipte kal/i.test($('seriBitti').textContent));
    assert.ok(/🏆/.test(w.document.querySelector('.dtab[data-d="' + d + '"]').textContent), d + ': sekmede kupa');
    if (sonraki) {
      ck.start(d, 14); ck.endGame(true, 'win');
      $('eDiff').click();
      assert.strictEqual(ck.G.diff, sonraki, d + ': sonraki seriye geçti');
      assert.strictEqual($('brief').hidden, false, 'sonraki serinin brifingi açıldı');
      assert.strictEqual(ck.save().d, sonraki, 'seçim kaydedildi');
    }
    /* başarısız final: final ekranı yok */
    ck.start(d, 14); ck.endGame(false, 'cmd');
    assert.strictEqual($('eFinal').hidden, true, d + ': kaybedilen finalde tebrik yok');
  }
  assert.strictEqual(new Set(Object.values(metinler)).size, 3, 'üç zorluğun metni birbirinden farklı');
  /* Üç seri de bitti: ek kutlama satırı */
  const p = {}; for (const k of ['kolay', 'orta', 'zor']) p[k] = { a: 14, s: new Array(15).fill(3), b: [] };
  const w = yukle({ kayit: JSON.stringify({ d: 'zor', p, seen: {} }) });
  w.__ck.start('zor', 14); w.__ck.endGame(true, 'win');
  const f = w.document.getElementById('eFinal').textContent;
  assert.ok(/Üç seriyi de tamamladın/.test(f), 'üç seri bitti kutlaması');
  assert.ok(/kusursuz seri/.test(f), '45/45 kusursuz seri');
  console.log('  ✓ 12) seri finali: Kolay/Orta/Zor ayrı tebrik, yeni bölümler duyurusu, menüde kupa, sonraki seriye geçiş');
}

function tuslarVeMenu() {
  const w = yukle(), ck = w.__ck, G = ck.G, cv = w.document.getElementById('game');
  const tus = (code, key) => w.dispatchEvent(new w.KeyboardEvent('keydown', { code, key, bubbles: true }));
  const isaret = (tip, button, x, y) => (tip === 'pointerup' ? w : cv).dispatchEvent(new w.PointerEvent(tip, { button, clientX: x, clientY: y, pointerType: 'mouse', pointerId: 1, bubbles: true }));
  ck.start('zor', 14);
  // TAKILMA: sağ tuşla açılan menünün bırakma olayı kaçarsa (çerçeve dışı / odak kaybı) menü kilitlenmemeli
  isaret('pointerdown', 2, 500, 380);
  assert.strictEqual(ck.menuState().open, true, 'sağ tık menüyü açar');
  w.dispatchEvent(new w.Event('blur'));
  assert.deepStrictEqual(Object.assign({}, ck.menuState()), { open: true, sticky: true }, 'odak gidince menü tıkla-seç kipine geçer');
  isaret('pointerdown', 0, 500, 380);
  assert.strictEqual(ck.menuState().open, false, 'sol tık menüyü kapatır (artık takılmaz)');
  // bırakma olayı hiç gelmese bile sol tık menüyü kapatır/seçer
  isaret('pointerdown', 2, 500, 380);
  isaret('pointerdown', 0, 500, 380);
  assert.strictEqual(ck.menuState().open, false, 'basılı kipte de sol tık işler');
  // hızlı sağ tık (ortada bırak): menü açık kalır, sol tıkla seçilir
  isaret('pointerdown', 2, 500, 380); isaret('pointerup', 2, 500, 380);
  assert.deepStrictEqual(Object.assign({}, ck.menuState()), { open: true, sticky: true }, 'hızlı sağ tıkta menü açık kalır');
  const a = (-90 + 1 * 360 / G.MI.length) * Math.PI / 180;
  isaret('pointerdown', 0, 500 + Math.cos(a) * 80, 380 + Math.sin(a) * 80);
  assert.strictEqual(G.order, 'line', 'sol tıkla "Kalkan Hattı" seçildi');
  isaret('pointerdown', 2, 500, 380); isaret('pointerup', 2, 500, 380); isaret('pointerdown', 2, 500, 380);
  assert.strictEqual(ck.menuState().open, false, 'açık menüde ikinci sağ tık kapatır');
  console.log('  ✓ 10) sağ tık menüsü takılmıyor: odak kaybı, kaçan bırakma, hızlı tık, ikinci sağ tık');

  // KISAYOLLAR: 1–9 özgün; yeni eklemeler 0/B/K/T/Z/G; destek R(+1–4) ve C/İ/Y/H
  tus('Digit7', '7'); assert.strictEqual(G.aim, 'gas', '7 = biber gazı (özgün)');
  tus('KeyB', 'b'); assert.strictEqual(G.aim, 'bariyer', 'B = bariyer');
  tus('KeyK', 'k'); assert.strictEqual(G.aim, 'kule', 'K = kule');
  tus('KeyT', 't'); assert.strictEqual(G.aim, 'toma', 'T = TOMA');
  tus('KeyG', 'g'); assert.strictEqual(G.aim, 'ses', 'G = ses topu');
  tus('KeyZ', 'z'); assert.strictEqual(G.aim, 'zirhli', 'Z = zırhlı');
  const c0 = G.cops.length; tus('Digit0', '0'); assert.strictEqual(G.cops.length, c0 + 4, '0 = takviye ekip');
  const h0 = G.calls;
  tus('KeyS', 'i');   // Türkçe F klavyede S tuşu "i" yazar: hareket tuşu, ikmal OLMAMALI
  assert.strictEqual(G.calls, h0, 'hareket tuşu (fiziksel S) destek harcamaz');
  tus('KeyR', 'r'); assert.strictEqual(G.state, 'destek', 'R destek panelini açar');
  G.ammo.gas = 0; tus('Digit2', '2');
  assert.strictEqual(G.state, 'play'); assert.strictEqual(G.calls, h0 - 1); assert.ok(G.ammo.gas > 0, 'panelde 2 = ikmal');
  G.heli = null; tus('KeyH', 'h'); assert.ok(G.heli && G.calls === h0 - 2, 'H = helikopter (doğrudan)');
  tus('Quote', 'i');  // Türkçe Q klavyede "i" tuşu
  assert.strictEqual(G.calls, h0 - 3, 'İ = ikmal (doğrudan)');
  // kilitli özellik: erken bölümde B bir şey yapmaz
  ck.start('kolay', 0); tus('KeyB', 'b'); assert.strictEqual(G.aim, null, 'açılmamış özelliğin kısayolu çalışmaz');
  // görünürlük: ipucu satırı ve çipler tuşları gösterir
  ck.start('zor', 14); ck.hud();
  const ip = w.document.getElementById('hintsExt').textContent;
  assert.ok(/0 takviye/.test(ip) && /B bariyer/.test(ip) && /T TOMA/.test(ip) && /R destek/.test(ip), 'ipucu satırında yeni tuşlar: ' + ip);
  assert.ok(/Bariyer \[B\]/.test(w.document.getElementById('ammo').textContent), 'çiplerde tuş');
  assert.ok(/<kbd>1<\/kbd> <kbd>C<\/kbd>/.test(HTML) && /<kbd>4<\/kbd> <kbd>H<\/kbd>/.test(HTML), 'destek panelinde tuşlar');
  console.log('  ✓ 11) kısayollar: 0/B/K/T/Z/G, R + 1–4, C/İ/Y/H; hareket tuşları etkilenmiyor; tuşlar ekranda');
}

/* 13) Halkın sesi: katmanlar göstericilerin hâlini izler; ses dosyaları yerinde; duraklatınca susar. */
function halkinSesi() {
  const w = yukle(), ck = w.__ck, G = ck.G, H = ck.HALK;
  const klasor = path.join(KOK, 'assets', 'sesler', 'cevikkuvvet');
  const adlar = /const SURE=\{([^}]*)\}/.exec(HTML)[1].split('],').map(x => x.split(':')[0]);
  assert.strictEqual(adlar.length, 18, '18 ses kaydı');
  let top = 0;
  adlar.forEach(a => { const n = fs.statSync(path.join(klasor, a + '.mp3')).size; assert.ok(n > 8000, a + '.mp3 dolu'); top += n; });
  assert.ok(top < 2.2 * 1024 * 1024, 'sesler telefonda da çabuk insin: ' + top);
  assert.ok(/SESYOL='\.\.\/sesler\/cevikkuvvet\/'/.test(HTML), 'ses yolu site dosyasına göre');
  assert.ok(!/setAmb/.test(HTML), 'eski gürültü (hışırtı) kaldırıldı');

  const par = () => ({ value: 0, setTargetAtTime(v) { this.value = v; } });
  const dugum = () => ({ gain: par(), pan: par(), threshold: par(), knee: par(), ratio: par(), attack: par(), release: par(), playbackRate: par(), connect() {}, start() { calan++; } });
  let calan = 0;
  const ac = { currentTime: 0, createGain: dugum, createDynamicsCompressor: dugum, createStereoPanner: dugum, createBufferSource: dugum };
  H.kur(ac, {});
  adlar.forEach(a => H.ver(a, {}));
  assert.strictEqual(calan, H.katmanlar.length, 'yalnız katmanlar sürekli çalar');
  ck.start('orta', 9);
  const olc = () => { H.tik(ac.currentTime += 5, ck.olc()); return Object.assign({}, H.hedef); };
  const hepsi = (st) => G.prot.forEach(p => { p.st = st; });
  G.tension = 5; hepsi('protest'); const sakin = olc();
  G.tension = 90; G.prot.forEach((p, i) => { p.st = i % 3 ? 'protest' : 'riot'; }); const isyan = olc();
  hepsi('flee'); const kacis = olc();
  G.prot.slice(6).forEach(p => { p.removed = true; }); G.tension = 5; hepsi('protest'); const az = olc();
  const kar = h => h.kargasa1 + h.kargasa2;
  assert.ok(sakin.ugultu_cok > 0.3 && kar(sakin) < 0.05, 'sakin kalabalık: yalnız uğultu');
  assert.ok(kar(isyan) > 0.6, 'taşkınlıkta kargaşa yükselir: ' + kar(isyan));
  assert.ok(kacis.kosu > 0.5 && isyan.kosu < 0.2, 'kaçan kalabalıkta koşuşturma duyulur');
  assert.ok(az.ugultu_az > 0.3 && az.ugultu_cok === 0, 'az kişide kahvehane uğultusu');

  const once = calan; H.olay('molotof', ac.currentTime += 1, ck.olc()); H.olay('molotof', ac.currentTime + 0.2, ck.olc());
  assert.strictEqual(calan, once + 1, 'aynı olay üst üste binmez');
  H.tik(ac.currentTime + 0.5, ck.olc()); assert.ok(kar(H.hedef) > 0, 'olay kalabalığı kabartır');
  H.sus(ac.currentTime + 1);
  assert.ok(Object.keys(H.hedef).every(k => H.hedef[k] === 0), 'duraklatınca bütün katmanlar susar');
  console.log('  ✓ 13) halkın sesi: ' + adlar.length + ' kayıt (' + Math.round(top / 1024) + ' KB), sakin/isyan/kaçış/az kişi karışımı, olaylar, susma');
}

try {
  tablolar();
  haritalar();
  butunBolumler();
  emirlerVeAraclar();
  destekVeSandik();
  dalgalarVeOzel();
  ilerleme();
  siteKoprusu();
  tuslarVeMenu();
  seriFinali();
  halkinSesi();
  console.log('OK çevik kuvvet: 3 zorluk × 15 bölüm, 7 harita, özellikler, destek, ilerleme, site köprüsü');
  process.exit(0);
} catch (e) { console.error('ÇEVİK KUVVET HATASI:', e); process.exit(1); }
