# Çevik Kuvvet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kullanıcının "Çevik Kuvvet" simülatörünü, 3 zorluk × 15 bölüm, 7 kurgusal harita, seviyeyle açılan özellikler ve bonus destekle tek kişilik oyun olarak siteye eklemek.

**Architecture:** Oyun tek HTML (`assets/oyunlar/tek-cevikkuvvet.html`), AYLA'nın baş/son köprü betikleriyle sarılı. Oyun içi veri tabloları (`DIFF`, `MAPS`, `CAMPAIGN`, `FEAT`) motoru yönetir; özgün motor kodu korunur. Site tarafı mevcut tek kişilik kalıbına (solo-engine, tek-kisilik-online.js, PRESET_GAME_BASES) bir kayıt ekler.

**Tech Stack:** Vanilla JS + Canvas 2D, Node test takımı (jsdom + playwright/google-chrome).

**Spec:** `docs/superpowers/specs/2026-11-28-cevik-kuvvet-design.md`

## Global Constraints
- Oyun kimliği `cevikkuvvet`, görünen ad "Çevik Kuvvet", ikon 🛡️, kategori `solo`, masa tabanı **2951**.
- Harita adları kurgusal: Belediye Kavşağı, İskele Meydanı, Çarşı Yokuşu, Plaza Bulvarı, Valilik Meydanı, Kordon Boyu, Stadyum Çıkışı.
- Zorluklar `kolay|orta|zor`, her birinde 15 bölüm; kayıt anahtarı `cevikkuvvet-v1`.
- Harici kütüphane yok; dosya çevrimdışı çalışır.
- Dokunmatikte her yeni eylem yapılabilir; düğmeler ≥ 44 px.

## Review Focus
- localStorage erişilemez (gizli mod/çerçeve) → oyun yine açılır, ilerleme oturum içinde tutulur.
- Dikey telefon (375×812) → menü kaydırılabilir, HUD panelleri üst üste binmez, joystick/düğmeler erişilebilir.
- Kapalı kollu haritada (deniz) kaçan gösterici kapalı yöne yönelmez, kalabalık sonsuza dek takılı kalmaz → bölüm bitebilir.
- Barikat polis/komutanı sıkıştırır → çarpışma itmesi kişiyi kutudan dışarı atar, kilitlenme yok.
- Bölüm 15 / Zor'da 400+ kişi → kare hızı kabul edilebilir (gridle sorgu, araç/bariyer sayısı sınırlı).

---

### Task 1: Site kaydı
**Files:** Modify `solo-engine.js`, `server.js` (ALL_GAMES, PRESET_GAME_BASES), `index.html` (ONLINE_GAMES, TEK_KISILIK, GAMES, ROOMS, RULES), `js/admin-panel.js` (STANDARD, BASE), `js/tek-kisilik-online.js` (OYUNLAR), tests `tek-kisilik-online`, `gezinti-ve-masa-koprusu`, `hamle-suresi-ayari`.
- [ ] Testlere `cevikkuvvet` beklentisi ekle (OYUN_IDLERI, panel tabanı `cevikkuvvet: 2951`, GAMES kaydı) → kırmızı.
- [ ] Kayıtları ekle → yeşil.

### Task 2: Oyun çekirdeği — veri tabloları, harita soyutlaması, ilerleme, menüler
**Files:** Create `assets/oyunlar/tek-cevikkuvvet.html`, `tools/oyun-kaynaklari/cevikkuvvet/` (özgün + OKUBENI), Test `test/cevikkuvvet.test.js`.
**Interfaces (test kancası `window.__ck`):** `DIFF`, `MAPS`, `CAMPAIGN`, `levelParams(diff, n) -> L`, `startLevel(diff, n)`, `step(sec)`, `G`, `progress()`, `win()`.
- [ ] Test: 7 harita, 15 bölüm, 3 zorluk; her (zorluk,bölüm) için startLevel + 20 sn simülasyon hatasız; Zor ≥ Orta ≥ Kolay kalabalık; bölüm 1 Kolay = özgün "Barışçıl Gösteri" değerleri; kazanınca sonraki açılır; localStorage yokken çalışır.
- [ ] Uygula.

### Task 3: Özellikler + bonus + mobil
- [ ] Test: özellik bölümü açılınca nesneler oluşur (bariyer, barikat, TOMA, zırhlı, kule, ses topu, havai fişek, silahlı provokatör, takviye dalgası); destek çağrısı hak sayısı ve etkisi; ikmal sandığı alınınca bonus.
- [ ] Uygula; dokunmatik düğmeler.

### Task 4: Köprüler, kapak, kurallar, sürüm damgası
- [ ] Baş/son köprü + `cevikkuvvet` okuyucusu; kapak `assets/covers/cevikkuvvet.jpg` (`tools/kapak-cevikkuvvet.py`); RULES metni; `node tools/surum-damgasi.js`.

### Task 5: Doğrulama ve yayın
- [ ] Tam `npm test`; Chrome (playwright) ile masaüstü + 375×812 ekran görüntüleri, birkaç haritada oynanış; commit + push; Render kopyasında gerçek tarayıcı denemesi; Yöncü yükleme listesi.
