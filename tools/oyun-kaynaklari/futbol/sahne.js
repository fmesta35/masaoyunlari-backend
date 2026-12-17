/* ============================================================================
 * FUTBOL 3D — SAHNE (three.js r160; site vendor/ klasöründen yüklenir)
 * ============================================================================
 * Kullanıcı isteği (28.11): "Görüntü ve 3D karakteristik yapıyı tamamen
 * oyuncularda, sahalarda ve tribünlerde düzelt" — hedef Football Manager'ın
 * maç motoru görünümü (yüksek yayın kamerası, katlı tribünler, seyirci,
 * reklam panoları, çatı, dışarıda ağaçlar ve şehir).
 *
 *   · Oyuncular: Mixamo "X Bot" insan modeli (three.js örnek modeli,
 *     gltfpack ile ~7 bin üçgene sadeleştirildi → futbol/oyuncu.glb).
 *     Formalar KEMİĞE GÖRE boyanır (gövde+üst kol = forma, kalça+uyluk =
 *     şort, baldır = tozluk, ayak = krampon, baş/ön kol = ten, tepe = saç).
 *     Koşu/yürüyüş/bekleme modelin kendi animasyonları; şut, kayarak
 *     müdahale, kaleci uçuşu ve gol sevinci iskelet üzerinde elle eklenir.
 *   · Seyirci: tek InstancedMesh; zıplama, kol kaldırma (gol), "ooh" ve
 *     yuhalama hareketi gölgelendiricide (işlemciye yük yok).
 *   · Ağaçlar: Pascal Editor (MIT) "tree" modeli → futbol/agac.glb.
 *   · Kamera: yayın (yandan, yüksek), yakın, taktik (üstten). Kamera yakın
 *     tribünün İÇİNE girmez (eski oyunda "sahanın aşağısında kayma ve
 *     kapanma" bu yüzdendi).
 * ========================================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const YB = 52.5, YE = 34, KALE_EN = 7.32, KALE_YUK = 2.44, KALE_DER = 2.4;
const PANO = 4.2;                 // reklam panosu çizgiden uzaklık
const TRIBUN_ON = 9;              // tribünün ilk sırası çizgiden uzaklık
const kis = (v, a, b) => v < a ? a : (v > b ? b : v);
const ara = (a, b, t) => a + (b - a) * t;

/* Bölge renk indeksleri (gölgelendiricide). */
const B = { FORMA: 0, SORT: 1, TOZLUK: 2, KRAMPON: 3, TEN: 4, SAC: 5, ELDIVEN: 6 };
const TENLER = [0xf1c9a5, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac, 0x6f4324];
const SACLAR = [0x1b1410, 0x3b2a1e, 0x6b4423, 0xb98b4e, 0x2a2a2a];

function mobilMi() { return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || Math.min(innerWidth, innerHeight) < 560; }

/* ------------------------------------------------------------ DOKULAR */
function tuval(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

function gurultuDokusu(boy) {
  const [c, g] = tuval(boy, boy);
  const im = g.createImageData(boy, boy);
  for (let i = 0; i < boy * boy; i++) {
    const v = 200 + Math.random() * 55;
    im.data[i * 4] = v; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  /* Hafif lekeler (çim homojen görünmesin). */
  for (let i = 0; i < boy / 6; i++) {
    g.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (0.02 + Math.random() * 0.04) + ')';
    g.beginPath(); g.arc(Math.random() * boy, Math.random() * boy, 2 + Math.random() * boy / 18, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* Saha: biçilmiş çim şeritleri + çizgiler (tek büyük doku). */
function sahaDokusu(kalite) {
  const W = kalite === 'dusuk' ? 2048 : 4096, H = W / 2;
  const [c, g] = tuval(W, H);
  const KENAR = 8;                                      // çizgi dışı çim payı (m)
  const TB = 105 + KENAR * 2, TE = 68 + KENAR * 2;
  const px = W / TB, pz = H / TE;
  const X = x => (x + TB / 2) * px, Z = z => (z + TE / 2) * pz;
  /* FM'deki gibi doğal, biraz soluk yeşil; şeritler belirgin ama sert değil. */
  g.fillStyle = '#356428'; g.fillRect(0, 0, W, H);
  const serit = 105 / 18;
  for (let i = -3; i < 22; i++) {
    const x0 = -52.5 + i * serit;
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    g.fillRect(X(x0), 0, serit * px + 1, H);
  }
  /* Kale ağızları ve orta alan daha yıpranmış. */
  const yipran = (x, z, r) => {
    const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * px);
    gr.addColorStop(0, 'rgba(120,100,60,0.22)'); gr.addColorStop(1, 'rgba(120,100,60,0)');
    g.fillStyle = gr; g.fillRect(X(x) - r * px, Z(z) - r * pz, r * 2 * px, r * 2 * pz);
  };
  yipran(-50, 0, 6); yipran(50, 0, 6); yipran(0, 0, 10);
  g.strokeStyle = 'rgba(245,248,240,0.92)'; g.lineWidth = Math.max(2, 0.12 * px); g.lineCap = 'round';
  const cizgi = (x1, z1, x2, z2) => { g.beginPath(); g.moveTo(X(x1), Z(z1)); g.lineTo(X(x2), Z(z2)); g.stroke(); };
  const kutu = (x1, z1, x2, z2) => { g.strokeRect(X(Math.min(x1, x2)), Z(Math.min(z1, z2)), Math.abs(x2 - x1) * px, Math.abs(z2 - z1) * pz); };
  const yay = (x, z, r, a1, a2) => { g.beginPath(); g.ellipse(X(x), Z(z), r * px, r * pz, 0, a1, a2); g.stroke(); };
  kutu(-52.5, -34, 52.5, 34);
  cizgi(0, -34, 0, 34);
  yay(0, 0, 9.15, 0, Math.PI * 2);
  g.fillStyle = 'rgba(245,248,240,0.95)';
  const nokta = (x, z) => { g.beginPath(); g.ellipse(X(x), Z(z), 0.22 * px, 0.22 * pz, 0, 0, 7); g.fill(); };
  nokta(0, 0);
  for (const s of [-1, 1]) {
    kutu(s * 52.5, -20.16, s * (52.5 - 16.5), 20.16);
    kutu(s * 52.5, -9.16, s * (52.5 - 5.5), 9.16);
    nokta(s * (52.5 - 11), 0);
    const a = Math.acos(5.5 / 9.15);
    if (s < 0) yay(-52.5 + 11, 0, 9.15, -a, a); else yay(52.5 - 11, 0, 9.15, Math.PI - a, Math.PI + a);
    for (const k of [-1, 1]) {
      const st = s < 0 ? (k < 0 ? 0 : -Math.PI / 2) : (k < 0 ? Math.PI / 2 : Math.PI);
      yay(s * 52.5, k * 34, 1, st, st + Math.PI / 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return { doku: t, boy: TB, en: TE };
}

/* Reklam panoları: sitenin oyunları (kurgusal sponsor yok). */
function panoDokusu(kucuk) {
  const W = kucuk ? 1024 : 2048, H = 64;
  const [c, g] = tuval(W, H);
  const reklamlar = [
    ['MASAOYUNLARI.COM.TR', '#0a0a1a', '#a29bfe'], ['OKEY · TAVLA · BATAK', '#6c5ce7', '#ffffff'], ['KELİMELİK', '#00cec9', '#0a0a1a'],
    ['ÜCRETSİZ OYNA', '#0a0a1a', '#55efc4'], ['ÇEVİK KUVVET', '#d7263d', '#ffffff'], ['ADAM ASMACA', '#f9ca24', '#0a0a1a'],
    ['MASAOYUNLARI.COM.TR', '#1a1a3e', '#ffffff'], ['PİŞTİ · 101 OKEY', '#0a0a1a', '#f9ca24']
  ];
  const w = W / reklamlar.length;
  reklamlar.forEach((r, i) => {
    g.fillStyle = r[1]; g.fillRect(i * w, 0, w, H);
    g.fillStyle = r[2]; g.font = '800 ' + Math.round(H * 0.5) + 'px "Segoe UI", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(r[0], i * w + w / 2, H / 2 + 1, w * 0.92);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

function agDokusu() {
  const [c, g] = tuval(128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2.2;
  for (let i = 0; i <= 128; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function topDokusu() {
  const [c, g] = tuval(512, 256);
  g.fillStyle = '#f7f7f7'; g.fillRect(0, 0, 512, 256);
  /* Klasik siyah beşgenler (eşdikdörtgen izdüşümde yaklaşık). */
  g.fillStyle = '#16181d';
  const besgen = (x, y, r) => { g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; g.lineTo(x + Math.cos(a) * r * 1.6, y + Math.sin(a) * r); } g.closePath(); g.fill(); };
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) besgen(i * 85 + (row % 2) * 42 + 20, 40 + row * 88, 17);
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2;
  for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(i * 43, 0); g.lineTo(i * 43 + 30, 256); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* Formanın sırtı: üstte soyadı (kavisli değil, sığacak kadar küçülür),
   altta numara. Kullanıcı isteği (06.12): "forma arkalarında isimler gözüksün". */
function sirtAdi(ad) {
  const s = String(ad || '').trim();
  const kisa = s.match(/^\p{L}\.\s+(.+)$/u);
  const soy = kisa ? kisa[1] : s.split(/\s+/).pop();
  return soy.toLocaleUpperCase('tr-TR').slice(0, 16);
}
function sirtDokusu(no, ad, renk, zemin) {
  const [c, g] = tuval(128, 112);
  g.clearRect(0, 0, 128, 112);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const yazi = sirtAdi(ad);
  if (yazi) {
    let boy = 22;
    do { g.font = '800 ' + boy + 'px "Segoe UI", system-ui, sans-serif'; } while (g.measureText(yazi).width > 122 && --boy > 9);
    g.lineWidth = 4; g.strokeStyle = zemin; g.strokeText(yazi, 64, 16);
    g.fillStyle = renk; g.fillText(yazi, 64, 16);
  }
  g.font = '900 70px "Segoe UI", system-ui, sans-serif';
  g.lineWidth = 6; g.strokeStyle = zemin; g.strokeText(String(no), 64, 70);
  g.fillStyle = renk; g.fillText(String(no), 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* Bir rengin parlaklığı (forma numarası siyah mı beyaz mı olsun). */
function acikMi(hex) { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.55; }

/* ================================================================ SAHNE */
export async function sahneOlustur(ayar) {
  const a = Object.assign({ kalite: mobilMi() ? 'orta' : 'yuksek', saat: 'gunduz', modelYolu: 'futbol/oyuncu.glb', agacYolu: 'futbol/agac.glb' }, ayar);
  const kap = a.kap;
  const mobil = mobilMi();
  const renderer = new THREE.WebGLRenderer({ antialias: a.kalite !== 'dusuk', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, a.kalite === 'yuksek' ? 1.75 : (a.kalite === 'orta' ? 1.35 : 1)));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = a.kalite !== 'dusuk';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.id = 'fb-3d';
  kap.insertBefore(renderer.domElement, kap.firstChild);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 900);
  camera.position.set(0, 40, 75);

  /* Ortam ışığı yansımaları için basit oda ortamı (indirme yok). */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const ortamSahne = new THREE.Scene();
  const ortamKure = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  {
    const g = ortamKure.geometry, pos = g.attributes.position, renk = [];
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 10; const v = 0.35 + Math.max(0, y) * 0.9; renk.push(v * 0.9, v * 0.95, v); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(renk, 3));
  }
  ortamSahne.add(ortamKure);
  scene.environment = pmrem.fromScene(ortamSahne, 0.04).texture;

  /* ------------------------------------------------------------ IŞIK */
  const hemi = new THREE.HemisphereLight(0xdfe9ff, 0x4a5a3a, 1.1);
  scene.add(hemi);
  const gunes = new THREE.DirectionalLight(0xfff1dc, 2.4);
  gunes.position.set(-40, 90, -55);
  gunes.castShadow = renderer.shadowMap.enabled;
  gunes.shadow.mapSize.set(a.kalite === 'yuksek' ? 4096 : 2048, a.kalite === 'yuksek' ? 4096 : 2048);
  Object.assign(gunes.shadow.camera, { left: -78, right: 78, top: 60, bottom: -60, near: 10, far: 260 });
  gunes.shadow.bias = -0.0004; gunes.shadow.normalBias = 0.03;
  scene.add(gunes); scene.add(gunes.target);

  /* Gökyüzü: dikey renk geçişi (saat dilimine göre). */
  const gokMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uUst: { value: new THREE.Color(0x6f95c8) }, uAlt: { value: new THREE.Color(0xd9e2ea) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uUst; uniform vec3 uAlt; varying vec3 vP; void main(){ float t = clamp(vP.y*1.6+0.05,0.0,1.0); gl_FragColor = vec4(mix(uAlt,uUst,t),1.0); }'
  });
  const gok = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), gokMat);
  scene.add(gok);
  scene.fog = new THREE.Fog(0xcfd8e0, 220, 700);

  /* ------------------------------------------------------------ ZEMİN */
  const zemin = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({ color: 0x4b5a44, roughness: 1 }));
  zemin.rotation.x = -Math.PI / 2; zemin.position.y = -0.6; zemin.receiveShadow = true;
  scene.add(zemin);

  const sd = sahaDokusu(a.kalite);
  const detay = gurultuDokusu(256);
  const sahaMat = new THREE.MeshStandardMaterial({ map: sd.doku, roughness: 0.92, metalness: 0 });
  sahaMat.onBeforeCompile = sh => {
    sh.uniforms.uDetay = { value: detay };
    sh.fragmentShader = 'uniform sampler2D uDetay;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n  vec3 dty = texture2D(uDetay, vMapUv * vec2(70.0, 35.0)).rgb; diffuseColor.rgb *= mix(vec3(1.0), dty * 1.1, 0.28);');
  };
  const saha = new THREE.Mesh(new THREE.PlaneGeometry(sd.boy, sd.en), sahaMat);
  saha.rotation.x = -Math.PI / 2; saha.receiveShadow = true;
  scene.add(saha);
  /* Saha çevresi (pist / beton). */
  const cevre = new THREE.Mesh(new THREE.PlaneGeometry(105 + 2 * TRIBUN_ON + 6, 68 + 2 * TRIBUN_ON + 6), new THREE.MeshStandardMaterial({ color: 0x3a6630, roughness: 1 }));
  cevre.rotation.x = -Math.PI / 2; cevre.position.y = -0.02; cevre.receiveShadow = true;
  scene.add(cevre);

  /* ----------------------------------------------------------- KALELER */
  const direkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.1 });
  const agMat = new THREE.MeshBasicMaterial({ map: agDokusu(), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const aglar = {};
  for (const taraf of [-1, 1]) {
    const g = new THREE.Group();
    const gx = taraf * YB;
    const dGeo = new THREE.CylinderGeometry(0.07, 0.07, KALE_YUK, 12);
    for (const z of [-KALE_EN / 2, KALE_EN / 2]) { const d = new THREE.Mesh(dGeo, direkMat); d.position.set(gx, KALE_YUK / 2, z); d.castShadow = true; g.add(d); }
    const ust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, KALE_EN + 0.14, 12), direkMat);
    ust.rotation.x = Math.PI / 2; ust.position.set(gx, KALE_YUK, 0); ust.castShadow = true; g.add(ust);
    /* Arka destek çubukları */
    for (const z of [-KALE_EN / 2, KALE_EN / 2]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, KALE_DER * 1.2, 6), direkMat);
      c.position.set(gx + taraf * KALE_DER / 2, KALE_YUK / 2 + 0.3, z); c.rotation.z = taraf * 1.1; g.add(c);
    }
    const arka = new THREE.Mesh(new THREE.PlaneGeometry(KALE_EN, KALE_YUK, 16, 6), agMat.clone());
    arka.material.map = arka.material.map.clone(); arka.material.map.repeat.set(5, 2); arka.material.map.needsUpdate = true;
    arka.rotation.y = Math.PI / 2; arka.position.set(gx + taraf * KALE_DER, KALE_YUK / 2, 0);
    g.add(arka);
    const tavan = new THREE.Mesh(new THREE.PlaneGeometry(KALE_DER, KALE_EN), agMat);
    tavan.rotation.x = -Math.PI / 2; tavan.position.set(gx + taraf * KALE_DER / 2, KALE_YUK, 0); g.add(tavan);
    for (const z of [-KALE_EN / 2, KALE_EN / 2]) { const y = new THREE.Mesh(new THREE.PlaneGeometry(KALE_DER, KALE_YUK), agMat); y.position.set(gx + taraf * KALE_DER / 2, KALE_YUK / 2, z); g.add(y); }
    scene.add(g);
    aglar[taraf] = { mesh: arka, taban: Float32Array.from(arka.geometry.attributes.position.array), salla: 0, z: 0 };
  }
  /* Köşe bayrakları */
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 6), direkMat); s.position.set(sx * YB, 0.75, sz * YE); scene.add(s);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.3), new THREE.MeshStandardMaterial({ color: 0xf9ca24, side: THREE.DoubleSide }));
    f.position.set(sx * YB + 0.22, 1.35, sz * YE); scene.add(f);
  }

  /* ------------------------------------------------------ PANOLAR */
  const panoTex = panoDokusu(a.kalite === 'dusuk');
  const panoMat = new THREE.MeshBasicMaterial({ map: panoTex, toneMapped: false });
  const panoArka = new THREE.MeshStandardMaterial({ color: 0x15151f, roughness: 0.8 });
  const panoYap = (uz, x, z, ry) => {
    const t = panoTex.clone(); t.repeat.set(uz / 70, 1); t.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.BoxGeometry(uz, 0.95, 0.12), [panoArka, panoArka, panoArka, panoArka, new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), panoArka]);
    m.position.set(x, 0.5, z); m.rotation.y = ry; m.castShadow = true; scene.add(m);
  };
  panoYap(105 + 6, 0, -(YE + PANO), 0);
  panoYap(105 + 6, 0, (YE + PANO), Math.PI);
  panoYap(68 + 4, -(YB + PANO + 1), 0, Math.PI / 2);
  panoYap(68 + 4, (YB + PANO + 1), 0, -Math.PI / 2);
  void panoMat;

  /* Yedek kulübeleri (uzak taraf, orta çizginin iki yanı). */
  const kulubeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a3e, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.85 });
  for (const sx of [-1, 1]) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(7, 1.5, 1.4), kulubeMat);
    k.position.set(sx * 9, 0.75, -(YE + 2.4)); k.castShadow = true; scene.add(k);
  }

  /* -------------------------------------------------------- TRİBÜNLER
     Her kenar: alt kat (basamaklı), ara koridor, üst kat, arka duvar ve
     çatı. Basamaklar tek geometri; koltuk/seyirci ayrı instanced. */
  const tribunGrup = new THREE.Group();
  scene.add(tribunGrup);
  const betonMat = new THREE.MeshStandardMaterial({ color: 0x6a1d26, roughness: 0.85 });   // koltuk sıraları (bordo)
  const koltukMat = new THREE.MeshStandardMaterial({ color: 0x5a1218, roughness: 0.8 });
  const catiMat = new THREE.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide });
  const catiAltMat = new THREE.MeshStandardMaterial({ color: 0x7b1c26, roughness: 0.7, side: THREE.DoubleSide });
  const seyirciYerleri = [];               // {x,y,z,ry,taraf}
  const KOLTUK_SIRA = { alt: 16, ust: 18 };
  /* tribün kenarı: uzunluk L, merkez (cx,cz), içe bakış yönü (nx,nz),
     yakin: kameranın olduğu taraf (alçak, çatısız — görüşü kapatmaz). */
  function tribun(L, cx, cz, nx, nz, yakin, ad) {
    const g = new THREE.Group();
    const ry = Math.atan2(nx, nz);        // yerel +z içeriye (sahaya) bakar
    g.position.set(cx, 0, cz); g.rotation.y = ry;
    const altSira = yakin ? 10 : KOLTUK_SIRA.alt, ustSira = yakin ? 0 : KOLTUK_SIRA.ust;
    const basamaklar = [];
    const D = 0.82, Hs = 0.5;
    for (let i = 0; i < altSira; i++) {
      const b = new THREE.BoxGeometry(L, Hs * (i + 1), D);
      b.translate(0, Hs * (i + 1) / 2, -(i * D + D / 2));
      basamaklar.push(b);
      seyirciSirasi(L, i * D + D / 2, Hs * (i + 1), ad, i);
    }
    const altDerin = altSira * D, altYuk = altSira * Hs;
    if (ustSira) {
      /* Ara koridor + reklam şeridi */
      const kor = new THREE.BoxGeometry(L, altYuk + 0.4, 2.4); kor.translate(0, (altYuk + 0.4) / 2, -(altDerin + 1.2)); basamaklar.push(kor);
      const ustBas = altDerin + 2.4, ustTaban = altYuk + 2.6, Hu = 0.6;
      for (let i = 0; i < ustSira; i++) {
        const b = new THREE.BoxGeometry(L + 4, ustTaban + Hu * (i + 1), D);
        b.translate(0, (ustTaban + Hu * (i + 1)) / 2, -(ustBas + i * D + D / 2));
        basamaklar.push(b);
        seyirciSirasi(L + 4, ustBas + i * D + D / 2, ustTaban + Hu * (i + 1), ad, altSira + i);
      }
      const derin = ustBas + ustSira * D, yuk = ustTaban + ustSira * Hu;
      const duvar = new THREE.BoxGeometry(L + 6, yuk + 6, 1.2); duvar.translate(0, (yuk + 6) / 2, -(derin + 0.6)); basamaklar.push(duvar);
      /* Koridordaki reklam şeridi */
      const serit = new THREE.Mesh(new THREE.PlaneGeometry(L, 1.6), new THREE.MeshBasicMaterial({ map: (() => { const t = panoTex.clone(); t.repeat.set(L / 90, 1); t.needsUpdate = true; return t; })(), toneMapped: false }));
      serit.position.set(0, altYuk + 1.6, -altDerin - 0.02); g.add(serit);
      /* Çatı: arkadan sahaya doğru hafif eğik; altı kulüp renginde. */
      const catiDerin = derin + 4;
      const cati = new THREE.Mesh(new THREE.PlaneGeometry(L + 8, catiDerin), catiMat);
      cati.rotation.x = -Math.PI / 2 + 0.1; cati.position.set(0, yuk + 7.5, -(derin - catiDerin / 2) - 0.5); cati.castShadow = true;
      g.add(cati);
      const catiAlt = new THREE.Mesh(new THREE.PlaneGeometry(L + 8, catiDerin), catiAltMat);
      catiAlt.rotation.x = Math.PI / 2 + 0.1; catiAlt.position.copy(cati.position); catiAlt.position.y -= 0.35; g.add(catiAlt);
      /* Çatı ön kirişi ve ışık şeridi */
      const kiris = new THREE.Mesh(new THREE.BoxGeometry(L + 8, 1.2, 0.6), catiMat);
      kiris.position.set(0, yuk + 7.5 + Math.sin(0.1) * catiDerin / 2 - 0.4, 3.4); g.add(kiris);
      const isikSerit = new THREE.Mesh(new THREE.BoxGeometry(L + 6, 0.25, 0.3), new THREE.MeshBasicMaterial({ color: 0xfff6dd, toneMapped: false }));
      isikSerit.position.copy(kiris.position); isikSerit.position.y -= 0.7; isikSerit.position.z += 0.1; g.add(isikSerit);
      projektorSeritleri.push(isikSerit);
      /* Kolonlar */
      for (let i = -2; i <= 2; i++) {
        const k = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, yuk + 8, 8), catiMat);
        k.position.set(i * L / 5, (yuk + 8) / 2, -(derin + 0.2)); g.add(k);
      }
    } else {
      /* Yakın taraf: alçak tribün, arka duvar */
      const duvar = new THREE.BoxGeometry(L, altYuk + 1.5, 1); duvar.translate(0, (altYuk + 1.5) / 2, -(altDerin + 0.5)); basamaklar.push(duvar);
    }
    const geo = mergeGeometries(basamaklar, false);
    basamaklar.forEach(b => b.dispose());
    const m = new THREE.Mesh(geo, betonMat); m.receiveShadow = a.kalite === 'yuksek'; m.castShadow = false;
    g.add(m);
    tribunGrup.add(g);
    g.updateMatrixWorld(true);
    /* Bu tribündeki seyirci yerlerini dünya koordinatına çevir. */
    const v = new THREE.Vector3();
    for (const s of yerelSiralar.splice(0)) {
      v.set(s.x, s.y, s.z).applyMatrix4(g.matrixWorld);
      seyirciYerleri.push({ x: v.x, y: v.y, z: v.z, ry, ad, sira: s.sira, yx: s.x });
    }
  }
  const yerelSiralar = [];
  const projektorSeritleri = [];
  function seyirciSirasi(L, derinlik, y, ad, sira) {
    const ara = 0.56;
    const n = Math.floor(L / ara);
    for (let i = 0; i < n; i++) yerelSiralar.push({ x: -L / 2 + (i + 0.5) * ara + (Math.random() - 0.5) * 0.08, y, z: -derinlik + 0.1, sira });
  }
  const uzakZ = YE + TRIBUN_ON, uzakX = YB + TRIBUN_ON;
  tribun(118, 0, -uzakZ, 0, 1, false, 'kuzey');
  tribun(118, 0, uzakZ, 0, -1, true, 'guney');
  tribun(76, -uzakX, 0, 1, 0, false, 'bati');
  tribun(76, uzakX, 0, -1, 0, false, 'dogu');
  /* Köşe tribünleri (45°): boşluk kalmasın, seyirci köşelere de dolsun. */
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const L = Math.SQRT2 * TRIBUN_ON * 1.6 + 8;
    const nx = -sx / Math.SQRT2, nz = -sz / Math.SQRT2;
    tribun(L, sx * (YB + TRIBUN_ON * 0.55), sz * (YE + TRIBUN_ON * 0.55), nx, nz, sz > 0, sz > 0 ? 'guneyKose' : 'kose');
  }

  /* ---------------------------------------------------------- SEYİRCİ */
  let seyirciMesh = null, seyirciUni = null;
  function seyirciGeometrisi() {
    /* Gövde + baş + iki kol (kol köşelerinde aKol=1 → gölgelendirici kaldırır) */
    const parcalar = [];
    const govde = new THREE.BoxGeometry(0.42, 0.62, 0.26); govde.translate(0, 0.31, 0); parcalar.push([govde, 0, 0]);
    const bas = new THREE.OctahedronGeometry(0.14, 0); bas.translate(0, 0.79, 0); parcalar.push([bas, 0, 1]);
    for (const s of [-1, 1]) { const k = new THREE.BoxGeometry(0.11, 0.42, 0.11); k.translate(0, -0.18, 0); k.translate(s * 0.27, 0.58, 0); parcalar.push([k, s, 0]); }
    const geos = parcalar.map(([g, kol, bas]) => {
      const n = g.attributes.position.count;
      g.setAttribute('aKol', new THREE.Float32BufferAttribute(new Array(n).fill(kol), 1));
      g.setAttribute('aBas', new THREE.Float32BufferAttribute(new Array(n).fill(bas), 1));
      g.deleteAttribute('uv');
      return g.index ? g.toNonIndexed() : g;
    });
    return mergeGeometries(geos, false);
  }
  function seyirciKur(evRenk, depRenk) {
    if (seyirciMesh) { scene.remove(seyirciMesh); seyirciMesh.geometry.dispose(); seyirciMesh.material.dispose(); }
    const doluluk = a.kalite === 'yuksek' ? 0.8 : (a.kalite === 'orta' ? 0.5 : 0.28);
    const yerler = seyirciYerleri.filter(() => Math.random() < doluluk);
    const n = yerler.length;
    const geo = seyirciGeometrisi();
    const faz = new Float32Array(n), taraf = new Float32Array(n);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    seyirciUni = { uZaman: { value: 0 }, uMod: { value: 0 }, uGuc: { value: 0 }, uTaraf: { value: -1 } };
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, seyirciUni);
      sh.vertexShader = `attribute float aKol; attribute float aBas; attribute float aFaz; attribute float aTaraf;
        uniform float uZaman; uniform float uMod; uniform float uGuc; uniform float uTaraf;\n` + sh.vertexShader.replace('#include <begin_vertex>', `
        vec3 transformed = vec3(position);
        float ilgili = (uTaraf < -0.5 || abs(aTaraf - uTaraf) < 0.5) ? 1.0 : 0.0;
        float g = uGuc * ilgili;
        float h = 0.0;
        // 0: oturuş/hafif sallanma, 1: GOL (zıpla, kollar havada), 2: OOH (eller başa), 3: YUH (kollar öne, sallan)
        if (uMod > 0.5 && uMod < 1.5) { h = abs(sin(uZaman * 9.0 + aFaz * 6.28)) * 0.35 * g; }
        else if (uMod > 2.5) { transformed.x += sin(uZaman * 7.0 + aFaz * 6.28) * 0.06 * g; }
        else { h = sin(uZaman * 1.7 + aFaz * 6.28) * 0.015; }
        if (abs(aKol) > 0.5) {
          float kalk = 0.0;
          if (uMod > 0.5 && uMod < 1.5) kalk = g * (0.85 + 0.15 * sin(uZaman * 10.0 + aFaz * 9.0));
          else if (uMod > 1.5 && uMod < 2.5) kalk = g * 0.75;
          else if (uMod > 2.5) kalk = g * (0.45 + 0.25 * sin(uZaman * 12.0 + aFaz * 5.0));
          // kolu omuzdan (y=0.58) döndür: aşağıdan yukarı
          vec3 p = transformed - vec3(aKol * 0.27, 0.58, 0.0);
          float aci = kalk * 2.6;
          vec3 r = vec3(p.x, p.y * cos(aci) - p.z * sin(aci), p.y * sin(aci) + p.z * cos(aci));
          if (uMod > 1.5 && uMod < 2.5) r.x -= aKol * kalk * 0.12;
          transformed = r + vec3(aKol * 0.27, 0.58, 0.0);
        }
        transformed.y += h;
      `).replace('#include <color_vertex>', '#include <color_vertex>\n vColor.xyz = mix(vColor.xyz, vec3(0.80, 0.62, 0.49) * (0.75 + 0.45 * aFaz), aBas);');
    };
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const renk = new THREE.Color();
    /* Deplasman tribünü: doğu tribününün kuzey yarısı. */
    const evPalet = [evRenk.forma, evRenk.forma, evRenk.forma, evRenk.ikinci, evRenk.ikinci, '#f2f2f2', '#3a3d4a', '#c9c9d1', evRenk.forma];
    const depPalet = [depRenk.forma, depRenk.forma, depRenk.ikinci, '#f2f2f2', '#1d1d24'];
    const notr = ['#2d3142', '#4f5d75', '#bfc0c0', '#ef8354', '#1d1d24', '#e8e8e8', '#6c757d'];
    yerler.forEach((y, i) => {
      const dep = y.ad === 'dogu' && y.yx > 4;
      taraf[i] = dep ? 1 : 0;
      faz[i] = Math.random();
      q.setFromAxisAngle(up, y.ry + Math.PI);
      const olc = 1.1 + Math.random() * 0.16; s.set(olc * 1.3, olc, olc);
      p.set(y.x, y.y - 0.05, y.z);
      m4.compose(p, q, s);
      mesh.setMatrixAt(i, m4);
      const palet = dep ? depPalet : (Math.random() < 0.8 ? evPalet : notr);
      renk.set(palet[Math.floor(Math.random() * palet.length)]);
      renk.offsetHSL(0, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.12);
      mesh.setColorAt(i, renk);
    });
    geo.setAttribute('aFaz', new THREE.InstancedBufferAttribute(faz, 1));
    geo.setAttribute('aTaraf', new THREE.InstancedBufferAttribute(taraf, 1));
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.castShadow = false; mesh.receiveShadow = a.kalite === 'yuksek';
    scene.add(mesh);
    seyirciMesh = mesh;
    /* Boş koltuklar: seyircisi olmayan yerler koltuk rengiyle. */
    const bos = seyirciYerleri.filter(() => Math.random() < 0.25).slice(0, 6000);
    const kg = new THREE.BoxGeometry(0.45, 0.3, 0.4); kg.translate(0, 0.15, 0);
    const km = new THREE.InstancedMesh(kg, koltukMat, bos.length);
    bos.forEach((y, i) => { q.setFromAxisAngle(up, y.ry); p.set(y.x, y.y, y.z - 0.05); s.set(1, 1, 1); m4.compose(p, q, s); km.setMatrixAt(i, m4); });
    km.frustumCulled = false; scene.add(km);
  }
  const seyirciDurum = { mod: 0, guc: 0, sure: 0, taraf: -1 };
  function seyirciTepki(mod, taraf, sure) {
    seyirciDurum.mod = mod; seyirciDurum.sure = sure || 3; seyirciDurum.guc = 1; seyirciDurum.taraf = taraf == null ? -1 : taraf;
  }

  /* --------------------------------------------- DIŞ ÇEVRE: ŞEHİR + AĞAÇ */
  const binaMat = new THREE.MeshStandardMaterial({ color: 0x8c8f99, roughness: 0.9 });
  const binaGeo = [];
  for (let i = 0; i < 40; i++) {
    const aci = Math.random() * Math.PI * 2, r = 170 + Math.random() * 140;
    const w = 14 + Math.random() * 26, h = 18 + Math.random() * 45, d = 14 + Math.random() * 20;
    const b = new THREE.BoxGeometry(w, h, d); b.rotateY(Math.random() * Math.PI); b.translate(Math.cos(aci) * r, h / 2 - 0.6, Math.sin(aci) * r * 0.8);
    binaGeo.push(b);
  }
  const binalar = new THREE.Mesh(mergeGeometries(binaGeo, false), binaMat);
  scene.add(binalar);

  async function agacKur(yol) {
    try {
      const gltf = await new GLTFLoader().loadAsync(yol);
      let geo = null;
      gltf.scene.updateMatrixWorld(true);
      const parca = [];
      gltf.scene.traverse(o => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); parca.push(g.index ? g.toNonIndexed() : g); } });
      geo = mergeGeometries(parca, false);
      geo.computeBoundingBox();
      const yuk = geo.boundingBox.max.y - geo.boundingBox.min.y || 1;
      geo.scale(1 / yuk, 1 / yuk, 1 / yuk);
      const n = a.kalite === 'dusuk' ? 40 : 110;
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), n);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
      const renkler = ['#c76b29', '#d98a3a', '#a8541e', '#8f6b2e', '#5b7a33', '#c9a23f', '#b4472a'];   // sonbahar
      for (let i = 0; i < n; i++) {
        const aci = Math.random() * Math.PI * 2, r = 95 + Math.random() * 60;
        const h = 9 + Math.random() * 9;
        p.set(Math.cos(aci) * r * 1.15, -0.6, Math.sin(aci) * r * 0.85);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28); s.set(h, h, h);
        m4.compose(p, q, s); mesh.setMatrixAt(i, m4);
        c.set(renkler[i % renkler.length]); mesh.setColorAt(i, c);
      }
      mesh.castShadow = false; scene.add(mesh);
    } catch (e) { /* ağaçsız da olur */ }
  }

  /* -------------------------------------------------------------- TOP */
  /* Görsel top gerçek boyda (Ø 22 cm); fizik yarıçapı motorda 0.28. */
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), new THREE.MeshStandardMaterial({ map: topDokusu(), roughness: 0.45 }));
  top.castShadow = true; scene.add(top);
  const topGolge = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  topGolge.rotation.x = -Math.PI / 2; topGolge.position.y = 0.02; scene.add(topGolge);

  /* Kontrol halkası (kullanıcının oyuncusu) */
  const halka = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 32), new THREE.MeshBasicMaterial({ color: 0x00cec9, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
  halka.rotation.x = -Math.PI / 2; halka.position.y = 0.03; scene.add(halka);
  const gucHalka = new THREE.Mesh(new THREE.RingGeometry(0.76, 0.86, 32, 1, 0, 0.01), new THREE.MeshBasicMaterial({ color: 0xf9ca24, transparent: true, depthWrite: false, toneMapped: false }));
  gucHalka.rotation.x = -Math.PI / 2; gucHalka.position.y = 0.035; scene.add(gucHalka);
  /* Yön oku (şut/pas yönü) */
  const okGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.9, 0, -0.22), new THREE.Vector3(1.6, 0, 0), new THREE.Vector3(0.9, 0, 0.22)]);
  okGeo.setIndex([0, 1, 2]);
  const ok = new THREE.Mesh(okGeo, new THREE.MeshBasicMaterial({ color: 0x00cec9, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
  ok.position.y = 0.04; scene.add(ok);

  /* --------------------------------------------------------- OYUNCULAR */
  let sablon = null;              // { sahne, klipler, bolge: Map(geo→attr) }
  async function modelYukle(yol) {
    const gltf = await new GLTFLoader().loadAsync(yol);
    const s = gltf.scene;
    let iskelet = null;
    s.traverse(o => { if (o.isSkinnedMesh) { iskelet = o.skeleton; } });
    s.updateMatrixWorld(true);
    /* Bağlama pozunda diz yüksekliği ve boy. */
    const kemikAd = n => String(n || '').replace(/^mixamorig:?/, '');
    const kemik = ad => iskelet.bones.find(b => kemikAd(b.name) === ad);
    const wp = b => b.getWorldPosition(new THREE.Vector3());
    const dizY = (wp(kemik('LeftLeg')).y + wp(kemik('RightLeg')).y) / 2;
    const ayakY = wp(kemik('LeftFoot')).y;
    const tepeY = wp(kemik('HeadTop_End')).y;
    const basY = wp(kemik('Head')).y;
    const boy = tepeY;
    s.traverse(o => {
      if (!o.isSkinnedMesh) return;
      o.skeleton.update();
      const g = o.geometry;
      const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position;
      const bolge = new Float32Array(pos.count);
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        let en = 0, ei = 0;
        for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > en) { en = w; ei = si.getComponent(i, k); } }
        const ad = kemikAd(o.skeleton.bones[ei] ? o.skeleton.bones[ei].name : '');
        /* gltfpack nicemlemesi: konumlar ters bağlama matrislerinde ölçeklenir;
           gerçek konum için iskelet dönüşümü uygulanır. */
        v.fromBufferAttribute(pos, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld);
        let r = B.FORMA;
        if (/Head|Neck|Eye/.test(ad)) r = v.y > tepeY - (tepeY - basY) * 0.55 && v.y > basY ? B.SAC : B.TEN;
        else if (/Hand|Thumb|Index|Middle|Ring|Pinky/.test(ad)) r = B.ELDIVEN;
        else if (/ForeArm/.test(ad)) r = B.TEN;
        else if (/Spine|Shoulder|Arm/.test(ad)) r = B.FORMA;
        else if (/Hips/.test(ad)) r = B.SORT;
        else if (/UpLeg/.test(ad)) r = v.y < dizY + (boy * 0.09) ? B.TEN : B.SORT;
        else if (/Leg/.test(ad)) r = v.y > dizY - boy * 0.03 ? B.TEN : B.TOZLUK;
        else if (/Foot|Toe/.test(ad)) r = v.y > ayakY + boy * 0.035 ? B.TOZLUK : B.KRAMPON;
        bolge[i] = r;
      }
      g.setAttribute('aBolge', new THREE.BufferAttribute(bolge, 1));
      o.castShadow = true; o.receiveShadow = false;
      o.frustumCulled = false;
    });
    const klip = ad => gltf.animations.find(c => c.name === ad);
    sablon = { sahne: s, klipler: { bekle: klip('idle'), yuru: klip('walk'), kos: klip('run'), onay: klip('agree'), bas: klip('headShake') }, boy };
  }

  function oyuncuMalzeme(renkler) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.0 });
    const uRenk = { value: renkler.map(c => new THREE.Color(c)) };
    m.onBeforeCompile = sh => {
      sh.uniforms.uRenk = uRenk;
      sh.vertexShader = 'attribute float aBolge; varying float vBolge;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBolge = aBolge;');
      sh.fragmentShader = 'uniform vec3 uRenk[7]; varying float vBolge;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        `int bi = int(vBolge + 0.5); vec3 rk = uRenk[0];
         if (bi == 1) rk = uRenk[1]; else if (bi == 2) rk = uRenk[2]; else if (bi == 3) rk = uRenk[3];
         else if (bi == 4) rk = uRenk[4]; else if (bi == 5) rk = uRenk[5]; else if (bi == 6) rk = uRenk[6];
         vec4 diffuseColor = vec4( rk, opacity );`);
    };
    m.customProgramCacheKey = () => 'fb-oyuncu';
    m.userData.uRenk = uRenk;
    return m;
  }

  const avatarlar = new Map();    // oyuncu.id → avatar
  function avatarYap(renkler, numara, numaraRenk, olcek, ad) {
    const kok = SkeletonUtils.clone(sablon.sahne);
    const mat = oyuncuMalzeme(renkler);
    const kemikler = {};
    kok.traverse(o => {
      if (o.isSkinnedMesh) { o.material = mat; o.castShadow = renderer.shadowMap.enabled; o.frustumCulled = false; }
      if (o.isBone) kemikler[o.name.replace(/^mixamorig:?/, '')] = o;
    });
    const grup = new THREE.Group();
    grup.add(kok);
    grup.scale.setScalar(olcek || 1);
    /* Sırt: soyadı + numara, Spine2 kemiğine bağlı küçük düzlem. */
    if (numara != null && kemikler.Spine2) {
      const zemin = numaraRenk === '#ffffff' ? '#00000066' : '#ffffff55';
      const n = new THREE.Mesh(new THREE.PlaneGeometry(30, 26), new THREE.MeshBasicMaterial({ map: sirtDokusu(numara, ad, numaraRenk, zemin), transparent: true, depthWrite: false }));
      n.position.set(0, 6, -15.5); n.rotation.y = Math.PI;
      kemikler.Spine2.add(n);
    }
    const mixer = new THREE.AnimationMixer(kok);
    const ak = {
      bekle: mixer.clipAction(sablon.klipler.bekle), yuru: mixer.clipAction(sablon.klipler.yuru), kos: mixer.clipAction(sablon.klipler.kos)
    };
    for (const k of Object.keys(ak)) { ak[k].play(); ak[k].setEffectiveWeight(k === 'bekle' ? 1 : 0); ak[k].time = Math.random() * 1; }
    scene.add(grup);
    return { grup, kok, mat, kemikler, mixer, ak, eskiPos: null, hiz: 0, yon: 0 };
  }

  function takimRenkleri(takim, kaleci, kaleciForma, veri) {
    const f = takim.forma;
    const ten = TENLER[veri.ten % TENLER.length], sac = SACLAR[veri.sac % SACLAR.length];
    if (kaleci) return [kaleciForma, '#1d1d24', kaleciForma, '#111111', ten, sac, '#f2f2f2'];
    return [f.forma, f.sort, f.corap, '#141414', ten, sac, ten];
  }

  let hakemAv = null, yanAv = [];
  function macKur(mac) {
    for (const av of avatarlar.values()) { scene.remove(av.grup); av.mat.dispose(); }
    avatarlar.clear();
    if (hakemAv) scene.remove(hakemAv.grup);
    yanAv.forEach(y => scene.remove(y.grup)); yanAv = [];
    if (!sablon) return;
    for (const p of mac.oyuncular) avatarIcin(mac, p);
    const hk = ['#111111', '#111111', '#111111', '#111111', TENLER[1], SACLAR[0], TENLER[1]];
    hakemAv = avatarYap(hk, null, null, 1);
    for (let i = 0; i < 2; i++) {
      const y = avatarYap(['#f2c14e', '#111111', '#111111', '#111111', TENLER[i + 2], SACLAR[i], TENLER[i + 2]], null, null, 1);
      const bayrak = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), new THREE.MeshBasicMaterial({ color: 0xff3b30, side: THREE.DoubleSide }));
      bayrak.position.set(0, 45, 12);
      if (y.kemikler.RightHand) y.kemikler.RightHand.add(bayrak);
      y.bayrak = bayrak;
      yanAv.push(y);
    }
    /* Kart: hakemin sağ eline bağlı, normalde gizli. */
    const kart = new THREE.Mesh(new THREE.PlaneGeometry(9, 12), new THREE.MeshBasicMaterial({ color: 0xf9ca24, side: THREE.DoubleSide, toneMapped: false }));
    kart.position.set(0, 14, 4); kart.visible = false;
    if (hakemAv.kemikler.RightHand) hakemAv.kemikler.RightHand.add(kart);
    hakemAv.kart = kart;
    seyirciKur(mac.takimlar[0].forma, mac.takimlar[1].forma);
  }

  function avatarIcin(mac, p) {
    let av = avatarlar.get(p.id);
    if (av) return av;
    const T = mac.takimlar[p.takim];
    const renk = takimRenkleri(T, p.kaleci, T.kaleciForma, p.veri);
    const no = acikMi(p.kaleci ? T.kaleciForma : T.forma.forma) ? '#111111' : '#ffffff';
    av = avatarYap(renk, p.veri.no, no, p.veri.boy || 1, p.veri.ad);
    av.kaleci = p.kaleci;
    avatarlar.set(p.id, av);
    return av;
  }

  /* Animasyon karışımı + iskelet üzerine elle hareketler. */
  const qTmp = new THREE.Quaternion(), eTmp = new THREE.Euler();
  function kemikDondur(k, x, y, z) { if (!k) return; eTmp.set(x, y, z); qTmp.setFromEuler(eTmp); k.quaternion.multiply(qTmp); }

  function avatarGuncelle(av, durum, dt, uzakKamera) {
    const { x, z, yon, vx, vz } = durum;
    const hiz = Math.hypot(vx || 0, vz || 0);
    av.hiz = ara(av.hiz, hiz, Math.min(1, dt * 8));
    const h = av.hiz;
    const wB = kis(1 - h / 1.6, 0, 1), wK = kis((h - 4.2) / 2.4, 0, 1), wY = Math.max(0, 1 - wB - wK);
    av.ak.bekle.setEffectiveWeight(wB); av.ak.yuru.setEffectiveWeight(wY); av.ak.kos.setEffectiveWeight(wK);
    av.ak.yuru.timeScale = kis(h / 1.6, 0.6, 1.6); av.ak.kos.timeScale = kis(h / 6.2, 0.8, 1.45);
    /* Uzaktakiler daha seyrek güncellenir (mobilde rahatlatır). */
    av.birikim = (av.birikim || 0) + dt;
    const aralik = uzakKamera ? 1 / 20 : 0;
    if (av.birikim >= aralik) { av.mixer.update(av.birikim); av.birikim = 0; }
    av.grup.position.set(x, 0, z);
    av.yon = durum.yon;
    av.grup.rotation.set(0, Math.PI / 2 - yon, 0);
    const K = av.kemikler;
    /* Şut/pas: sağ bacak öne savrulur. */
    if (durum.vurus > 0) {
      const t = 1 - durum.vurus / 0.26;
      const sav = Math.sin(t * Math.PI) * 1.4;
      kemikDondur(K.RightUpLeg, -sav, 0, 0);
      kemikDondur(K.RightLeg, sav * 0.6 * (t < 0.5 ? 1 : 0.2), 0, 0);
      kemikDondur(K.Spine, 0.15 * sav, 0, 0);
    }
    /* Kayarak müdahale: gövde yana yatar, bacaklar öne. */
    if (durum.mudahale > 0.05 && durum.kayarak) {
      av.grup.rotation.x = 0; av.kok.rotation.z = 0;
      av.kok.rotation.x = -1.15; av.kok.position.y = 0.35 / (av.grup.scale.x || 1);
      kemikDondur(K.LeftUpLeg, -0.6, 0, 0); kemikDondur(K.RightUpLeg, -0.3, 0, 0);
    } else if (durum.dalis > 0) {
      /* Kaleci uçuşu: yana yatar ve yükselir, kollar uzanır. */
      const t = 1 - durum.dalis / 0.6;
      av.kok.rotation.z = -durum.dalisYon * Math.min(1.3, t * 2.6) * (Math.cos(yon) > 0 ? 1 : -1) * 0;
      av.kok.rotation.x = 0;
      av.grup.rotation.z = durum.dalisYon * Math.min(1.25, t * 2.6) * -1;
      av.grup.position.y = Math.sin(Math.min(1, t * 1.6) * Math.PI) * 0.7;
      kemikDondur(K.LeftArm, 0, 0, -1.2); kemikDondur(K.RightArm, 0, 0, 1.2);
    } else {
      av.kok.rotation.x = 0; av.kok.rotation.z = 0; av.kok.position.y = 0; av.grup.rotation.z = 0;
    }
    if (durum.sersem > 0.3) { av.kok.rotation.x = 0.25; }
    /* Gol sevinci: kollar havada, zıplama. */
    if (durum.kutla > 0) {
      kemikDondur(K.LeftArm, 0, 0, -1.9); kemikDondur(K.RightArm, 0, 0, 1.9);
      av.grup.position.y = Math.abs(Math.sin(performance.now() / 150 + x)) * 0.25;
    }
    /* Kart gösteren hakem: sağ kol yukarı. */
    if (durum.kart) kemikDondur(K.RightArm, 0, 0, 2.3);
    if (durum.bayrak) kemikDondur(K.RightArm, 0, 0, 2.5);
  }

  /* ------------------------------------------------------------ KAMERA */
  const kam = { mod: 'yayin', hedef: new THREE.Vector3(), poz: new THREE.Vector3(0, 40, 75), sars: 0, zoom: 1, dikey: false, yonIsaret: 1 };
  function kameraGuncelle(dt, mac, menu) {
    const W = renderer.domElement.clientWidth || innerWidth, H = renderer.domElement.clientHeight || innerHeight;
    kam.dikey = H > W * 1.05;
    const b = mac ? mac.top : { x: 0, y: 0, z: 0 };
    let px, py, pz, lx, ly = 0, lz;
    if (menu) {
      const t = performance.now() * 0.00008;
      px = Math.sin(t) * 70; py = 38; pz = Math.cos(t) * 95; lx = 0; lz = 0;
    } else if (kam.mod === 'oyuncu') {
      /* OYUNCU: kontrol ettiğin futbolcunun arkasından, hücum yönüne bakar
         (izleyicide topu tutanın / topun arkasından). */
      const tk = mac.kullanici == null ? (b.sahip ? b.sahip.takim : 0) : mac.kullanici;
      const d = mac.yon(tk);
      const o = (mac.kullanici != null && mac.kontrol && mac.kontrol[mac.kullanici]) || b.sahip || null;
      const ox = o ? o.x : b.x, oz = o ? o.z : b.z;
      const geri = kam.dikey ? 15 : 13;
      px = kis(ox - d * geri, -YB - 6, YB + 6); py = (kam.dikey ? 9 : 7.5) / kam.zoom; pz = kis(oz, -YE - 6, YE + 6);
      lx = ox + d * 9; lz = kis(oz + (b.z - oz) * 0.15, -YE, YE);   // futbolcu ekranın ~%60 yüksekliğinde (düğmelerin üstünde)
    } else if (kam.dikey) {
      /* Dikey ekran (telefon): kamera kullanıcının kendi kalesi tarafından,
         hücum yönü ekranın yukarısı. Her açı AYRI konumdan çeker (eskiden
         dikeyde "Yayın" ile "Yakın" aynıydı — kullanıcı raporu 29.11). */
      const d = mac.yon(mac.kullanici == null ? 0 : mac.kullanici);
      /* Dikeyde yatay görüş dar: kamera topu yanlamasına tam izler. */
      const z0 = kis(b.z * 0.9, -30, 30);
      lz = kis(b.z, -33, 33);
      if (kam.mod === 'taktik') { px = kis(b.x - d * 14, -YB - 10, YB + 10); py = 78 / kam.zoom; pz = z0 * 0.6; lx = b.x + d * 4; lz = lz * 0.6; }
      else if (kam.mod === 'uzak') { px = kis(b.x - d * 50, -YB - 34, YB + 34); py = 52 / kam.zoom; pz = z0 * 0.7; lx = b.x + d * 20; }
      else if (kam.mod === 'yakin') { px = kis(b.x - d * 17, -YB - 12, YB + 12); py = 15 / kam.zoom; pz = z0; lx = b.x + d * 9; }
      else { px = kis(b.x - d * 34, -YB - 22, YB + 22); py = 33 / kam.zoom; pz = z0; lx = b.x + d * 14; }
    } else if (kam.mod === 'taktik') {
      px = kis(b.x * 0.7, -30, 30); py = 88; pz = 38; lx = kis(b.x * 0.75, -32, 32); lz = 0;
    } else if (kam.mod === 'uzak') {
      /* UZAK: sahanın tamamına yakınını gören geniş açı (yüksek, geride). */
      px = kis(b.x * 0.45, -24, 24); py = 60 / kam.zoom; pz = 92 / kam.zoom; lx = kis(b.x * 0.6, -30, 30); lz = kis(b.z * 0.4, -10, 12) - 4;
    } else if (kam.mod === 'yakin') {
      px = kis(b.x, -YB, YB); py = 17 / kam.zoom; pz = kis(b.z + 30 / kam.zoom, -10, YE + 14); lx = b.x; lz = b.z;
    } else {
      /* YAYIN (FM): yüksek, sahanın yanından; kamera yakın tribünün üstünde
         kalır, asla içine girmez. Topun z'si yalnız bakış noktasını oynatır. */
      px = kis(b.x * 0.78, -40, 40);
      py = 34 / kam.zoom;
      /* Top yakın yan çizgiye inince kamera hafif geri çekilir ve bakış
         noktası topla birlikte iner: top ekranın altından KAÇMAZ. */
      pz = 56 / kam.zoom + 4 + Math.max(0, b.z) * 0.25;
      lx = kis(b.x * 0.9, -45, 45);
      lz = kis(b.z * 0.7, -16, 21) - 3;
    }
    const k = menu ? 1 : Math.min(1, dt * 3.2);
    kam.poz.x = ara(kam.poz.x, px, k); kam.poz.y = ara(kam.poz.y, py, k); kam.poz.z = ara(kam.poz.z, pz, k);
    kam.hedef.x = ara(kam.hedef.x, lx, Math.min(1, dt * 4)); kam.hedef.y = ara(kam.hedef.y, ly, Math.min(1, dt * 4)); kam.hedef.z = ara(kam.hedef.z, lz, Math.min(1, dt * 4));
    camera.position.copy(kam.poz);
    if (kam.sars > 0) { kam.sars -= dt; camera.position.x += (Math.random() - 0.5) * kam.sars * 0.6; camera.position.y += (Math.random() - 0.5) * kam.sars * 0.4; }
    camera.fov = menu ? (kam.dikey ? 50 : 32) : ({ oyuncu: kam.dikey ? 62 : 55, yakin: kam.dikey ? 56 : 36, uzak: kam.dikey ? 52 : 36 }[kam.mod] || (kam.dikey ? 50 : 32));
    camera.lookAt(kam.hedef);
  }

  /* Ekran yönlerinden dünya yönü (girdi eşlemesi): sağ ve ileri vektörleri
     yere izdüşürülmüş hâlde. Kamera nereden bakarsa baksın, joystick
     "yukarı" = ekranın yukarısı. */
  function kameraYonleri() {
    const f = new THREE.Vector3(); camera.getWorldDirection(f);
    f.y = 0; f.normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    return { sag: { x: r.x, z: r.z }, ileri: { x: f.x, z: f.z } };
  }

  /* --------------------------------------------------------- SAAT DİLİMİ */
  function saatAyarla(s) {
    a.saat = s;
    const gece = s === 'gece', aksam = s === 'aksam';
    gokMat.uniforms.uUst.value.set(gece ? 0x070b1a : aksam ? 0x2c3e74 : 0x6f95c8);
    gokMat.uniforms.uAlt.value.set(gece ? 0x1a1f33 : aksam ? 0xf0a868 : 0xdae3ec);
    scene.fog.color.set(gece ? 0x0d1120 : aksam ? 0xb98a72 : 0xcfd8e0);
    hemi.intensity = gece ? 0.5 : aksam ? 0.75 : 0.9;
    hemi.color.set(gece ? 0xbfd3ff : aksam ? 0xffd0a8 : 0xdfe9ff);
    gunes.intensity = gece ? 1.7 : aksam ? 1.6 : 2.0;
    gunes.color.set(gece ? 0xe8f0ff : aksam ? 0xffb37a : 0xfff1dc);
    /* Gece: ışık tepeden (projektör); akşam: alçak güneş. */
    if (gece) gunes.position.set(10, 110, 30); else if (aksam) gunes.position.set(-90, 40, -60); else gunes.position.set(-40, 90, -55);
    renderer.toneMappingExposure = gece ? 1.1 : 1.0;
    binaMat.color.set(gece ? 0x2a2d38 : 0x8c8f99);
    projektorSeritleri.forEach(p => { p.material.color.set(gece ? 0xffffff : 0xfff6dd); });
  }
  saatAyarla(a.saat);

  /* ------------------------------------------------------------ BOYUT */
  function boyut() {
    const w = kap.clientWidth || innerWidth, h = kap.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  boyut();

  const vEkran = new THREE.Vector3();
  function ekranKonumu(x, y, z) {
    vEkran.set(x, y, z).project(camera);
    const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
    return { x: (vEkran.x * 0.5 + 0.5) * w, y: (-vEkran.y * 0.5 + 0.5) * h, gorunur: vEkran.z < 1 && Math.abs(vEkran.x) < 1.05 && Math.abs(vEkran.y) < 1.05 };
  }

  /* ---------------------------------------------------- ANA GÜNCELLEME */
  let zaman = 0;
  function guncelle(dt, mac, ek) {
    zaman += dt;
    const e = ek || {};
    kameraGuncelle(dt, mac, e.menu);
    if (seyirciUni) {
      seyirciUni.uZaman.value = zaman;
      if (seyirciDurum.sure > 0) { seyirciDurum.sure -= dt; if (seyirciDurum.sure <= 0) seyirciDurum.mod = 0; }
      seyirciDurum.guc = seyirciDurum.mod ? Math.min(1, seyirciDurum.guc) : 0;
      seyirciUni.uMod.value = seyirciDurum.mod; seyirciUni.uGuc.value = seyirciDurum.sure > 0.6 ? 1 : Math.max(0, seyirciDurum.sure / 0.6);
      seyirciUni.uTaraf.value = seyirciDurum.taraf;
    }
    for (const t of [-1, 1]) {
      const ag = aglar[t];
      if (ag.salla <= 0) continue;
      ag.salla = Math.max(0, ag.salla - dt * 1.3);
      const p = ag.mesh.geometry.attributes.position, tb = ag.taban, tt = zaman * 22;
      for (let i = 0; i < p.count; i++) {
        const bx = tb[i * 3], by = tb[i * 3 + 1];
        const yakin = Math.exp(-Math.pow((bx - ag.z * t), 2) * 0.15);
        p.setZ(i, tb[i * 3 + 2] + Math.sin(tt + bx * 1.4 + by * 1.2) * 0.4 * ag.salla * yakin);
      }
      p.needsUpdate = true;
    }
    if (!mac || !sablon) { halka.visible = gucHalka.visible = ok.visible = false; return; }
    if (mac.agSalla) { const s = mac.agSalla; aglar[s.taraf].salla = 1; aglar[s.taraf].z = s.z; mac.agSalla = null; }
    const b = mac.top;
    top.position.set(b.x, Math.max(0.17, b.y - 0.11), b.z);
    const tHiz = Math.hypot(b.vx, b.vz);
    if (tHiz > 0.05) { top.rotation.z -= (b.vx * dt) / 0.17; top.rotation.x += (b.vz * dt) / 0.17; }
    topGolge.position.set(b.x, 0.02, b.z);
    const gs = kis(1.1 - b.y * 0.08, 0.35, 1.1); topGolge.scale.set(gs, gs, 1);
    const kp = mac.kullanici != null ? mac.kontrol[mac.kullanici] : null;
    halka.visible = !!kp && kp.sahada && (mac.durum === 'oyun' || mac.durum === 'duranTop' || mac.durum === 'baslama');
    if (halka.visible) {
      halka.position.set(kp.x, 0.03, kp.z);
      const g = mac.sutGucu[mac.kullanici] || 0;
      gucHalka.visible = g > 0.01;
      if (gucHalka.visible) { gucHalka.geometry.dispose(); gucHalka.geometry = new THREE.RingGeometry(0.76, 0.9, 32, 1, Math.PI / 2, -g * Math.PI * 2); gucHalka.position.set(kp.x, 0.035, kp.z); }
      const yv = e.yonVektoru;
      ok.visible = !!yv;
      if (yv) { ok.position.set(kp.x, 0.04, kp.z); ok.rotation.y = -Math.atan2(yv.z, yv.x); }
    } else { gucHalka.visible = false; ok.visible = false; }
    const camX = camera.position.x, camZ = camera.position.z;
    for (const p of mac.oyuncular) {
      let av = avatarlar.get(p.id);
      if (!p.sahada) { if (av) av.grup.visible = false; continue; }
      if (!av) av = avatarIcin(mac, p);
      av.grup.visible = true;
      const uzak = Math.hypot(p.x - camX, p.z - camZ) > 70;
      avatarGuncelle(av, { x: p.x, z: p.z, yon: p.yon, vx: p.vx, vz: p.vz, vurus: p.vurus, mudahale: p.mudahale, kayarak: p.mudahale > 0.25, dalis: p.kaleci ? p.dalis : 0, dalisYon: p.dalisYon, sersem: p.sersem, kutla: mac.durum === 'gol' ? p.kutla : 0 }, dt, uzak);
    }
    if (hakemAv) {
      const h = mac.hakem;
      const oz = hakemAv.oncekiPoz || { x: h.x, z: h.z };
      const vx = (h.x - oz.x) / Math.max(dt, 1e-3), vz = (h.z - oz.z) / Math.max(dt, 1e-3);
      hakemAv.oncekiPoz = { x: h.x, z: h.z };
      avatarGuncelle(hakemAv, { x: h.x, z: h.z, yon: h.yon || 0, vx, vz, kart: h.kartGoster > 0 }, dt, false);
      hakemAv.kart.visible = h.kartGoster > 0;
      if (hakemAv.kart.visible) hakemAv.kart.material.color.set(h.kartRenk === 'kirmizi' ? 0xe02424 : 0xf9ca24);
      mac.yanHakem.forEach((y, i) => {
        const av = yanAv[i];
        const oz2 = av.oncekiPoz || { x: y.x, z: y.z };
        const vx2 = (y.x - oz2.x) / Math.max(dt, 1e-3);
        av.oncekiPoz = { x: y.x, z: y.z };
        avatarGuncelle(av, { x: y.x, z: y.z, yon: i === 0 ? Math.PI / 2 : -Math.PI / 2, vx: vx2, vz: 0, bayrak: y.bayrak > 0 }, dt, true);
      });
    }
  }

  function ciz() { renderer.render(scene, camera); }

  /* Model ve ağaçları yükle (ilerleme bildirimiyle). */
  await modelYukle(a.modelYolu);
  agacKur(a.agacYolu);
  /* Menüde de tribünler dolu görünsün. */
  seyirciKur({ forma: '#d7263d', ikinci: '#ffffff' }, { forma: '#1c2d6b', ikinci: '#f6d32d' });
  halka.visible = false; gucHalka.visible = false; ok.visible = false;

  return {
    renderer, scene, camera, macKur, guncelle, ciz, boyut, ekranKonumu, kameraYonleri, saatAyarla, seyirciTepki,
    kamera: kam, kameraSars: s => { kam.sars = Math.max(kam.sars, s); },
    kaliteAyarla: k => {
      a.kalite = k;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, k === 'yuksek' ? 1.75 : (k === 'orta' ? 1.35 : 1)));
      renderer.shadowMap.enabled = k !== 'dusuk';
      scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
      boyut();
    },
    mobil
  };
}

window.FutbolSahne = { sahneOlustur };
window.dispatchEvent(new Event('futbolsahne'));
