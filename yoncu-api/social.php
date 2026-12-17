<?php
/*
 * GameVerse — Sosyal API (Yöncü / MySQL):
 *    GET  ?action=profile&id=N            → {ok,user,stats,recent}   (herkese açık)
 *    GET  ?action=search&q=               → {ok,users[]}             (Bearer zorunlu)
 *    GET  ?action=userPublic&id=N         → {ok,user:{id,name}}      (herkese açık)
 *    GET  ?action=friends                 → {ok,friends[]}           (Bearer)
 *    GET  ?action=friendRequests          → {ok,incoming[],outgoing[]} (Bearer)
 *    POST ?action=friendRequest{friendId} → {ok,requested|accepted}  (Bearer)
 *    POST ?action=friendAdd   {friendId}  → (= friendRequest, eski istemciler) (Bearer)
 *    POST ?action=friendAccept{friendId}  → {ok,friends[]}           (Bearer)
 *    POST ?action=friendDecline{friendId} → {ok} (reddet VEYA iptal)  (Bearer)
 *    POST ?action=friendRemove{friendId}  → {ok,friends[]}           (Bearer)
 *    GET  ?action=hasRequest&a&b          → {ok,has:bool}            (X-GV-Key: Render)
 *    GET  ?action=isFriendPair&a&b        → {ok,friend:bool}         (X-GV-Key: Render)
 *    POST ?action=recordMatch {...}       → {ok}                     (X-GV-Key: Render)
 *    POST ?action=chatLog {...}           → {ok}                     (X-GV-Key: Render)
 *    GET  ?action=chatHistory&scope&roomId→ {ok,messages[]}          (herkese açık)
 *    POST ?action=sanctionApply {...}     → {ok,yaptirim}           (X-GV-Key: Render)
 *    POST ?action=sanctionLift  {uid}     → {ok,kaldirilan}          (X-GV-Key: Render)
 *    GET  ?action=sanctionActive&uid&tur  → {ok,yaptirim|null}       (X-GV-Key: Render)
 *    GET  ?action=sanctionList            → {ok,liste[]}             (X-GV-Key: Render)
 *    futbolTakimlar / futbolTakimKaydet / futbolTakimSil / futbolAyar /
 *    futbolAyarKaydet                     → futbol.php                (Bearer)
 *
 *  Çevrimiçi/çevrimdışı bilgisi Render'da tutulur (socket); buradaki
 *  "friends" yanıtı online bayrağı OLMADAN döner — bayrağı ISTEMCİ
 *  Render'dan /api/online-status ile alıp birleştirir (DDoS'a dayanıklı yol).
 */

require_once __DIR__ . '/bootstrap.php';

$action = $_GET['action'] ?? '';
$in = gv_input();
$now = round(microtime(true) * 1000);

/* FUTBOL 3D hesap verisi ("Takımını Oluştur" kayıtları, tuş atamaları):
   futbol.php'de. Yönlendirme yeni PHP adlarını geçirmediği için buradan. */
if (strpos($action, 'futbol') === 0) { require __DIR__ . '/futbol.php'; }

/* ==========================================================================
 * İMZALI KÖPRÜ (röle) — kullanıcı raporu: "maç geçmişi olduğu hâlde toplam
 * puan 0, toplam maç 0; liderlik ve istatistiklerde veri yok".
 * KÖK NEDEN: Yöncü DDoS koruması, Render'ın bu dosyaya yaptığı sunucu-sunucu
 * isteklerine "Yoncu DDoS Protection" sayfası (303) döndürüyor; puan, maç ve
 * turnuva yazımları HİÇ ulaşmıyordu. Tarayıcılar ise korumayı sorunsuz
 * geçiyor. Render artık her yazımı GV_SERVER_KEY ile İMZALAYIP tarayıcıya
 * veriyor; tarayıcı buraya iletiyor:
 *   POST ?action=relay  { r: { id, a, ts, b, sig } }
 *     a   : işlem (izin listesinde olmalı)
 *     b   : işlemin JSON gövdesi (METİN olarak — imza bu metin üzerinden)
 *     sig : hmac_sha256('relay|id|a|ts|b', GV_SERVER_KEY)
 * İmza tutarsa kayıt Render'dan gelmiş gibi işlenir. Aynı kimlik ikinci kez
 * gelirse işlenmez ("dup") — birden çok tarayıcı aynı kaydı iletebilir.
 * Yanıttaki "fis" (hmac 'relayok|id') Render'a geri verilir; Render kaydı
 * ancak bu fişle kuyruğundan düşer (sahte "ilettim" bildirimi işe yaramaz).
 * ========================================================================== */
if ($action === 'relay') {
    $r = isset($in['r']) && is_array($in['r']) ? $in['r'] : null;
    $izinli = array('scoreWrite', 'recordMatch', 'tournamentSave', 'tournamentDelete', 'chatLog', 'wordsSave');
    if (!$r) gv_json(array('ok' => false, 'error' => 'kayıt yok'));
    $rid = substr(strval($r['id'] ?? ''), 0, 64);
    $ra = strval($r['a'] ?? '');
    $rts = intval($r['ts'] ?? 0);
    $rb = strval($r['b'] ?? '');
    $rsig = strval($r['sig'] ?? '');
    if ($rid === '' || !in_array($ra, $izinli, true)) gv_json(array('ok' => false, 'error' => 'geçersiz kayıt'));
    if (abs($now - $rts) > 14 * 24 * 3600 * 1000) gv_json(array('ok' => false, 'error' => 'süresi dolmuş kayıt'));
    $beklenen = hash_hmac('sha256', 'relay|' . $rid . '|' . $ra . '|' . $rts . '|' . $rb, GV_SERVER_KEY);
    if (!hash_equals($beklenen, $rsig)) gv_json(array('ok' => false, 'error' => 'imza geçersiz'), 403);
    $fis = hash_hmac('sha256', 'relayok|' . $rid, GV_SERVER_KEY);
    $pdo = gv_pdo();
    $ins = $pdo->prepare("INSERT IGNORE INTO gv_relay(id, ts) VALUES(?, ?)");
    $ins->execute(array($rid, $now));
    if ($ins->rowCount() === 0) gv_json(array('ok' => true, 'dup' => true, 'id' => $rid, 'fis' => $fis));
    $govde = json_decode($rb, true);
    if (!is_array($govde)) $govde = array();
    // İşlem başarısız olursa kimlik geri alınır ki kayıt tekrar denenebilsin.
    $GLOBALS['gv_relay_id'] = $rid;
    $GLOBALS['gv_relay_fis'] = $fis;
    ob_start(function ($cikti) {
        $d = json_decode($cikti, true);
        if (!is_array($d) || empty($d['ok'])) {
            try { gv_pdo()->prepare("DELETE FROM gv_relay WHERE id = ?")->execute(array($GLOBALS['gv_relay_id'])); } catch (Exception $e) {}
            return $cikti;
        }
        $d['id'] = $GLOBALS['gv_relay_id'];
        $d['fis'] = $GLOBALS['gv_relay_fis'];
        return json_encode($d, JSON_UNESCAPED_UNICODE);
    });
    // Eski kimlikleri arada bir temizle (30 gün).
    if (mt_rand(1, 50) === 1) {
        try { $pdo->prepare("DELETE FROM gv_relay WHERE ts < ?")->execute(array($now - 30 * 24 * 3600 * 1000)); } catch (Exception $e) {}
    }
    define('GV_RELAY_OK', 1);
    $action = $ra;
    $in = $govde;
}

function gv_friends_of($pdo, $uid) {
    $s = $pdo->prepare("
        SELECT u.id, u.name, f.created_at AS since FROM gv_friends f
        JOIN gv_users u ON u.id = f.friend_id WHERE f.user_id = ?
        UNION
        SELECT u.id, u.name, f.created_at AS since FROM gv_friends f
        JOIN gv_users u ON u.id = f.user_id WHERE f.friend_id = ?
        ORDER BY name");
    $s->execute(array($uid, $uid));
    return array_map(function ($r) {
        return array('id' => intval($r['id']), 'name' => $r['name'], 'since' => intval($r['since']));
    }, $s->fetchAll());
}

if ($action === 'profile') {
    $id = intval($_GET['id'] ?? 0);
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT id, name, created_at FROM gv_users WHERE id = ?");
    $s->execute(array($id));
    $u = $s->fetch();
    if (!$u) gv_json(array('ok' => false, 'error' => 'Oyuncu bulunamadı.'), 404);
    $like1 = '%"id":' . $id . ',%';
    $like2 = '%"id":' . $id . '}%' ;
    $s = $pdo->prepare("SELECT game_id, room_id, players, winner, reason, ts FROM gv_matches
                        WHERE players LIKE ? OR players LIKE ? ORDER BY ts DESC LIMIT 20");
    $s->execute(array($like1, $like2));
    $rows = $s->fetchAll();
    $recent = array(); $stats = array();
    foreach ($rows as $r) {
        $players = json_decode($r['players'], true);
        if (!is_array($players)) $players = array();
        $won = false;
        foreach ($players as $p) { if (intval($p['id'] ?? 0) === $id && !empty($p['won'])) { $won = true; break; } }
        $recent[] = array(
            'gameId' => $r['game_id'], 'roomId' => $r['room_id'], 'winner' => $r['winner'],
            'reason' => $r['reason'], 'ts' => intval($r['ts']), 'players' => $players, 'won' => $won
        );
        $g = $r['game_id'];
        if (!isset($stats[$g])) $stats[$g] = array('played' => 0, 'won' => 0);
        $stats[$g]['played']++;
        if ($won) $stats[$g]['won']++;
    }
    gv_json(array(
        'ok' => true,
        'user' => array('id' => intval($u['id']), 'name' => $u['name'], 'createdAt' => intval($u['created_at'])),
        'online' => false, // Istemci Render /api/online-status ile gerçek bayrağı alır
        'stats' => (object)$stats,
        'recent' => $recent
    ));
}

if ($action === 'search') {
    gv_require_user();
    $q = gv_clean_name($_GET['q'] ?? '');
    if (strlen($q) < 2) gv_json(array('ok' => true, 'users' => array()));
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT id, name FROM gv_users WHERE verified = 1 AND name LIKE ? COLLATE utf8mb4_general_ci ORDER BY name LIMIT 8");
    $s->execute(array('%' . $q . '%'));
    $users = array_map(function ($r) {
        return array('id' => intval($r['id']), 'name' => $r['name'], 'online' => false);
    }, $s->fetchAll());
    gv_json(array('ok' => true, 'users' => $users));
}

// ---- Arkadaşlık isteği yardımcıları ----
function gv_req_pending($pdo, $a, $b) { // a -> b bekleyen istek var mı?
    $s = $pdo->prepare("SELECT 1 FROM gv_friend_requests WHERE from_id = ? AND to_id = ? LIMIT 1");
    $s->execute(array(intval($a), intval($b)));
    return (bool)$s->fetch();
}
function gv_are_friends($pdo, $a, $b) {
    $s = $pdo->prepare("SELECT 1 FROM gv_friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?) LIMIT 1");
    $s->execute(array(intval($a), intval($b), intval($b), intval($a)));
    return (bool)$s->fetch();
}
function gv_make_friends($pdo, $a, $b, $now) {
    $pdo->prepare("INSERT IGNORE INTO gv_friends(user_id,friend_id,created_at) VALUES(?,?,?)")
        ->execute(array(intval($a), intval($b), $now));
    $pdo->prepare("DELETE FROM gv_friend_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)")
        ->execute(array(intval($a), intval($b), intval($b), intval($a)));
}

if ($action === 'userPublic') {
    $id = intval($_GET['id'] ?? 0);
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT id, name FROM gv_users WHERE id = ?");
    $s->execute(array($id));
    $u = $s->fetch();
    if (!$u) gv_json(array('ok' => false, 'error' => 'Oyuncu bulunamadı.'), 404);
    gv_json(array('ok' => true, 'user' => array('id' => intval($u['id']), 'name' => $u['name'])));
}

if ($action === 'friends') {
    $u = gv_require_user();
    $pdo = gv_pdo();
    gv_json(array('ok' => true, 'friends' => gv_friends_of($pdo, intval($u['id']))));
}

if ($action === 'friendRequests') {
    // Bekleyen istekler: gelen (bana) + giden (benim gönderdiklerim)
    $u = gv_require_user();
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT u.id, u.name, r.created_at AS since FROM gv_friend_requests r
                        JOIN gv_users u ON u.id = r.from_id WHERE r.to_id = ? ORDER BY r.created_at DESC");
    $s->execute(array(intval($u['id'])));
    $incoming = array_map(function ($r) {
        return array('id' => intval($r['id']), 'name' => $r['name'], 'since' => intval($r['since']));
    }, $s->fetchAll());
    $s = $pdo->prepare("SELECT u.id, u.name, r.created_at AS since FROM gv_friend_requests r
                        JOIN gv_users u ON u.id = r.to_id WHERE r.from_id = ? ORDER BY r.created_at DESC");
    $s->execute(array(intval($u['id'])));
    $outgoing = array_map(function ($r) {
        return array('id' => intval($r['id']), 'name' => $r['name'], 'since' => intval($r['since']));
    }, $s->fetchAll());
    gv_json(array('ok' => true, 'incoming' => $incoming, 'outgoing' => $outgoing));
}

// İstek gönderme — ARTIK DİREKT EKLEME YOK: karşı taraf kabul edince arkadaş olunur.
// (friendAdd eski istemciler için aynı davranışa bağlıdır.)
if ($action === 'friendRequest' || $action === 'friendAdd') {
    $u = gv_require_user();
    $uid = intval($u['id']);
    $fid = intval($in['friendId'] ?? 0);
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT id, name FROM gv_users WHERE id = ?");
    $s->execute(array($fid));
    $t = $s->fetch();
    if (!$t) gv_json(array('ok' => false, 'error' => 'Oyuncu bulunamadı.'), 404);
    if ($fid === $uid) gv_json(array('ok' => false, 'error' => 'Kendinize istek gönderemezsiniz.'), 400);
    if (gv_are_friends($pdo, $uid, $fid)) gv_json(array('ok' => false, 'error' => 'Zaten arkadaşsınız. ️'), 409);
    if (gv_req_pending($pdo, $fid, $uid)) {
        // Karşı taraf bana zaten istek göndermiş → ikisi de kabul etmiş sayılır.
        gv_make_friends($pdo, $uid, $fid, $now);
        gv_json(array('ok' => true, 'accepted' => true, 'toName' => $t['name'], 'friends' => gv_friends_of($pdo, $uid)));
    }
    if (gv_req_pending($pdo, $uid, $fid)) gv_json(array('ok' => false, 'error' => 'İstek zaten gönderildi — yanıt bekleniyor.'), 409);
    $pdo->prepare("INSERT IGNORE INTO gv_friend_requests(from_id,to_id,created_at) VALUES(?,?,?)")
        ->execute(array($uid, $fid, $now));
    gv_json(array('ok' => true, 'requested' => true, 'toName' => $t['name']));
}

if ($action === 'friendAccept') {
    // Gelen isteği KABUL: friendId = isteği gönderen kişi
    $u = gv_require_user();
    $uid = intval($u['id']);
    $fid = intval($in['friendId'] ?? 0);
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT id, name FROM gv_users WHERE id = ?");
    $s->execute(array($fid));
    $t = $s->fetch();
    if (!$t) gv_json(array('ok' => false, 'error' => 'Oyuncu bulunamadı.'), 404);
    if (!gv_req_pending($pdo, $fid, $uid)) gv_json(array('ok' => false, 'error' => 'Bekleyen istek bulunamadı.'), 404);
    gv_make_friends($pdo, $uid, $fid, $now);
    gv_json(array('ok' => true, 'accepted' => true, 'fromName' => $t['name'], 'friends' => gv_friends_of($pdo, $uid)));
}

if ($action === 'friendDecline') {
    // Gelen isteği REDDET veya kendi gönderdiğin isteği İPTAL ET
    $u = gv_require_user();
    $uid = intval($u['id']);
    $fid = intval($in['friendId'] ?? 0);
    $pdo = gv_pdo();
    if (!gv_req_pending($pdo, $fid, $uid) && !gv_req_pending($pdo, $uid, $fid))
        gv_json(array('ok' => false, 'error' => 'Bekleyen istek bulunamadı.'), 404);
    $pdo->prepare("DELETE FROM gv_friend_requests WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)")
        ->execute(array($uid, $fid, $fid, $uid));
    gv_json(array('ok' => true));
}

if ($action === 'hasRequest') {
    // Render soket katmanı anlık bildirimden önce bekleyen isteği buradan doğrular.
    gv_require_server_key();
    $a = intval($_GET['a'] ?? 0); $b = intval($_GET['b'] ?? 0);
    gv_json(array('ok' => true, 'has' => gv_req_pending(gv_pdo(), $a, $b)));
}

if ($action === 'friendRemove') {
    $u = gv_require_user();
    $fid = intval($in['friendId'] ?? 0);
    $pdo = gv_pdo();
    $pdo->prepare("DELETE FROM gv_friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)")
        ->execute(array($u['id'], $fid, $fid, $u['id']));
    gv_json(array('ok' => true, 'friends' => gv_friends_of($pdo, intval($u['id']))));
}

if ($action === 'isFriendPair') {
    gv_require_server_key();
    $a = intval($_GET['a'] ?? 0); $b = intval($_GET['b'] ?? 0);
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT 1 FROM gv_friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?) LIMIT 1");
    $s->execute(array($a, $b, $b, $a));
    gv_json(array('ok' => true, 'friend' => (bool)$s->fetch()));
}

// Kısa ömürlü "arkadaşız" belgesi (HMAC-SHA256, GV_SERVER_KEY): üye kendi
// Bearer oturumuyla çalar; Render davet anında imzayı yerinde doğrular —
// DDoS koruması Render→PHP yolunu kapattığı için arkadaşlık kuralı yine
// SUNUCU tarafında zorunlu kalır (istemci kanıtı sahtesizdir).
// Çıktı: {ok, proof:{a,kurucuId, b,hedefId, ts, exp, sig}}
if ($action === 'friendProof') {
    $u = gv_user_by_token(gv_bearer());
    if (!$u) gv_json(array('ok' => false, 'error' => 'Oturum geçersiz.'), 401);
    $a = intval($u['id']);
    $b = intval($in['friendId'] ?? 0);
    if ($b <= 0 || $b === $a) gv_json(array('ok' => false, 'error' => 'Geçersiz hedef.'), 400);
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT 1 FROM gv_friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?) LIMIT 1");
    $s->execute(array($a, $b, $b, $a));
    if (!$s->fetch()) gv_json(array('ok' => false, 'error' => 'Bu oyuncu arkadaş listenizde değil.'), 403);
    $ts  = $now;
    $exp = $now + 10 * 60 * 1000; // 10 dk
    $sig = hash_hmac('sha256', 'friend|' . $a . '|' . $b . '|' . $ts . '|' . $exp, GV_SERVER_KEY);
    gv_json(array('ok' => true, 'proof' => array('a' => $a, 'b' => $b, 'ts' => $ts, 'exp' => $exp, 'sig' => $sig)));
}

if ($action === 'recordMatch') {
    gv_require_server_key();
    $players = $in['players'] ?? array();
    if (!is_array($players) || !count($players)) gv_json(array('ok' => true)); // kayıt edilecek üye yok
    $hasMember = false;
    foreach ($players as $p) { if (($p['id'] ?? null) !== null) { $hasMember = true; break; } }
    if (!$hasMember) gv_json(array('ok' => true)); // tamamı misafirse kaydetme
    $pdo = gv_pdo();
    $pdo->prepare("INSERT INTO gv_matches(game_id,room_id,players,winner,reason,ts) VALUES(?,?,?,?,?,?)")
        ->execute(array(
            strval($in['gameId'] ?? ''), strval($in['roomId'] ?? ''),
            json_encode($players, JSON_UNESCAPED_UNICODE),
            ($in['winnerName'] ?? null) !== null ? strval($in['winnerName']) : null,
            isset($in['reason']) ? strval($in['reason']) : null, $now
        ));
    gv_json(array('ok' => true));
}

/* ==========================================================================
 * PUAN SİSTEMİ (kalıcılık)
 * --------------------------------------------------------------------------
 * Kurallar Render tarafındadır (scoring.js); burada YALNIZ kayıt ve
 * toplama yapılır. Tüm uçlar sunucu anahtarıyla korunur — tarayıcı
 * doğrudan puan yazamaz (hile önleme).
 * ========================================================================== */

/* Render maç bitişinde/terkte puan olaylarını toplu gönderir. */
if ($action === 'scoreWrite') {
    gv_require_server_key();
    $olaylar = $in['olaylar'] ?? array();
    if (!is_array($olaylar) || !count($olaylar)) gv_json(array('ok' => true));
    $pdo = gv_pdo();
    $st = $pdo->prepare("INSERT INTO gv_score_events(user_id,game_id,kind,points,room_id,ts) VALUES(?,?,?,?,?,?)");
    $pdo->beginTransaction();
    try {
        foreach ($olaylar as $o) {
            $uid = intval($o['uid'] ?? 0);
            if ($uid <= 0) continue;                       // misafir: puan yok
            $st->execute(array($uid, strval($o['gameId'] ?? ''), strval($o['tur'] ?? ''),
                intval($o['puan'] ?? 0), strval($o['roomId'] ?? ''), $now));
        }
        $pdo->commit();
    } catch (Exception $e) {
        $pdo->rollBack();
        gv_json(array('ok' => false, 'error' => 'puan yazılamadı'));
    }
    gv_json(array('ok' => true));
}

/* Bir üyenin puan özeti — OYUN TÜRÜNE GÖRE AYRI. */
if ($action === 'scoreSummary') {
    /* Render (sunucu anahtarı) HERHANGİ bir üyenin özetini; tarayıcı ise
       (Bearer oturumu) YALNIZ KENDİ özetini alır. Tarayıcı yolu, DDoS
       korumasının Render'ı engellediği durumda profil/istatistik ekranının
       gerçek veriyi gösterebilmesi içindir. */
    $kk = $_SERVER['HTTP_X_GV_KEY'] ?? '';
    if (hash_equals(strval(GV_SERVER_KEY), strval($kk))) {
        $uid = intval($_GET['uid'] ?? 0);
    } else {
        $ben = gv_user_by_token(gv_bearer());
        if (!$ben) gv_json(array('ok' => false, 'error' => 'Üye girişi gerekli.'), 401);
        $uid = intval($ben['id']);
    }
    if ($uid <= 0) gv_json(array('ok' => false, 'error' => 'uid yok'));
    $pdo = gv_pdo();
    $t0 = gv_score_reset_at();
    $st = $pdo->prepare("SELECT game_id, kind, COUNT(*) adet, SUM(points) puan
                           FROM gv_score_events WHERE user_id = ? AND ts >= ?
                          GROUP BY game_id, kind");
    $st->execute(array($uid, $t0));
    $harita = array();
    foreach ($st->fetchAll() as $r) {
        $g = $r['game_id'];
        if (!isset($harita[$g])) {
            $harita[$g] = array('gameId' => $g, 'puan' => 0, 'mac' => 0, 'galibiyet' => 0,
                                'beraberlik' => 0, 'maglubiyet' => 0, 'terk' => 0, 'donus' => 0);
        }
        $adet = intval($r['adet']);
        $harita[$g]['puan'] += intval($r['puan']);
        $k = $r['kind'];
        if ($k === 'win' || $k === 'win_left') { $harita[$g]['galibiyet'] += $adet; $harita[$g]['mac'] += $adet; }
        elseif ($k === 'draw') { $harita[$g]['beraberlik'] += $adet; $harita[$g]['mac'] += $adet; }
        elseif ($k === 'loss' || $k === 'timeout' || $k === 'resign') { $harita[$g]['maglubiyet'] += $adet; $harita[$g]['mac'] += $adet; }
        elseif ($k === 'leave') $harita[$g]['terk'] += $adet;
        elseif ($k === 'rejoin') $harita[$g]['donus'] += $adet;
    }
    $oyunlar = array_values($harita);
    usort($oyunlar, function ($a, $b) { return $b['puan'] - $a['puan']; });
    $toplam = 0;
    $genel = array('mac' => 0, 'galibiyet' => 0, 'beraberlik' => 0, 'maglubiyet' => 0, 'terk' => 0);
    foreach ($oyunlar as $g) {
        $toplam += $g['puan'];
        $genel['mac'] += $g['mac']; $genel['galibiyet'] += $g['galibiyet'];
        $genel['beraberlik'] += $g['beraberlik']; $genel['maglubiyet'] += $g['maglubiyet'];
        $genel['terk'] += $g['terk'];
    }
    // TABAN: toplam puan eksiye düşmez (tek tek olaylar eksi kalabilir).
    $toplam = max(0, $toplam);
    // GERÇEK küresel sıra (kullanıcının isteği: "puan veri istatistikleri
    // gerçeği yansıtsın, rastgele değerler olmasın" — profildeki sıra
    // numarası önceden puan aralığına göre UYDURULMUŞ bir tablodandı).
    // Kendisinden daha yüksek toplam puanlı kaç üye varsa sıra ondan bir
    // fazlasıdır. Aynı sorgu zaten burada çalıştığı için ayrı bir çağrı
    // gerekmez (bkz. yerelde aynısı server-auth.js puanSira()).
    $posSt = $pdo->prepare(
        "SELECT COUNT(*) + 1 pos FROM (
           SELECT user_id, SUM(points) puan FROM gv_score_events
            WHERE ts >= ? GROUP BY user_id HAVING SUM(points) > ?
         ) t");
    $posSt->execute(array($t0, $toplam));
    $sira = intval($posSt->fetchColumn());
    gv_json(array('ok' => true, 'ozet' => array(
        'toplam' => $toplam, 'oyunlar' => $oyunlar, 'genel' => $genel, 'sifirlandi' => $t0, 'sira' => $sira)));
}

/* Sıralama tablosu. */
if ($action === 'scoreBoard') {
    /* Sıralama tablosu HERKESE AÇIK (liderlik sayfası) — tarayıcı doğrudan
       okur; Render'ın DDoS engeline takılmaz. */
    gv_score_auto_reset($now);
    $limit = max(1, min(100, intval($_GET['limit'] ?? 20)));
    $game = isset($_GET['game']) && $_GET['game'] !== '' ? strval($_GET['game']) : null;
    $pdo = gv_pdo();
    $t0 = gv_score_reset_at();
    if ($game !== null) {
        $st = $pdo->prepare("SELECT u.id, u.name, SUM(e.points) puan
                               FROM gv_score_events e JOIN gv_users u ON u.id = e.user_id
                              WHERE e.ts >= ? AND e.game_id = ?
                              GROUP BY u.id, u.name ORDER BY puan DESC LIMIT " . $limit);
        $st->execute(array($t0, $game));
    } else {
        $st = $pdo->prepare("SELECT u.id, u.name, SUM(e.points) puan
                               FROM gv_score_events e JOIN gv_users u ON u.id = e.user_id
                              WHERE e.ts >= ?
                              GROUP BY u.id, u.name ORDER BY puan DESC LIMIT " . $limit);
        $st->execute(array($t0));
    }
    $out = array();
    foreach ($st->fetchAll() as $r) {
        $out[] = array('id' => intval($r['id']), 'name' => $r['name'], 'puan' => max(0, intval($r['puan'])));
    }
    gv_json(array('ok' => true, 'siralama' => $out));
}

/* Kurucu: sıfırla. Veri SİLİNMEZ — yeni sıfırlama noktası işaretlenir. */
/* Yetki: Render'ın sunucu anahtarı VEYA kurucunun kendi oturumu (Bearer).
   Kurucu paneli artık bu ucu tarayıcıdan DOĞRUDAN çağırır: Render → Yöncü
   çağrısı DDoS korumasına takılıp "boş cevap (HTTP 303)" dönüyordu. */
if ($action === 'scoreReset') {
    gv_require_server_key_or_admin();
    $pdo = gv_pdo();
    $by = isset($in['by']) ? intval($in['by']) : null;
    if ($by === null) { $u = gv_user_by_token(gv_bearer()); if ($u) $by = intval($u['id']); }
    $mode = strval($in['mode'] ?? 'manuel');
    if (!in_array($mode, array('manuel', 'otomatik'), true)) $mode = 'manuel';
    $pdo->prepare("INSERT INTO gv_score_resets(ts,by_user,mode) VALUES(?,?,?)")
        ->execute(array($now, $by, $mode));
    gv_json(array('ok' => true, 'ts' => $now));
}

/* Kurucu: otomatik sıfırlama periyodu (oku/yaz). */
if ($action === 'scoreSettings') {
    gv_require_server_key_or_admin();
    $pdo = gv_pdo();
    if (isset($in['periyot'])) {
        $p = strval($in['periyot']);
        $izin = array('kapali', 'haftalik', 'aylik', 'ceyrek', 'yarim', 'yillik');
        if (!in_array($p, $izin, true)) gv_json(array('ok' => false, 'error' => 'Geçersiz periyot.'));
        $pdo->prepare("INSERT INTO gv_settings(skey,value,updated_at) VALUES('score_reset_period',?,?)
                       ON DUPLICATE KEY UPDATE value = VALUES(value), updated_at = VALUES(updated_at)")
            ->execute(array($p, $now));
        gv_json(array('ok' => true, 'periyot' => $p));
    }
    gv_score_auto_reset($now);
    $r = $pdo->query("SELECT value FROM gv_settings WHERE skey = 'score_reset_period'")->fetch();
    gv_json(array('ok' => true, 'periyot' => $r ? strval($r['value']) : 'kapali',
                  'sonSifirlama' => gv_score_reset_at()));
}

/* ==========================================================================
 * ÜYE YAPTIRIMLARI (kalıcılık)
 * --------------------------------------------------------------------------
 * Kalıcı kayıt burada tutulur. Yetki: Render'ın sunucu anahtarı (X-GV-Key)
 * VEYA tarayıcının kurucu oturumu (Bearer) — gv_require_server_key_or_admin().
 * İkinci yol, kurucu panelinin bu uçları PHP'ye Render ÜZERİNDEN GEÇMEDEN
 * doğrudan çağırabilmesi içindir: Yöncü'nün DDoS koruması Render'ın
 * sunucu-sunucu X-GV-Key'li çağrısını engelleyebiliyor ("boş cevap" hatası),
 * tarayıcı isteği ise sorunsuz geçer. Render, kalıcı yazma tarayıcıdan PHP'ye
 * doğrudan gittikten SONRA yalnız anlık önbellek/bildirim için ayrıca
 * çağrılır (bkz. server.js /api/admin/sanctions/sync).
 *
 *  * expires_at NULL → SÜRESİZ,  lifted_at NULL → hâlâ yürürlükte
 *  * Kayıt SİLİNMEZ; kaldırma lifted_at ile işaretlenir (denetim izi).
 * ========================================================================== */
function gv_sanction_row($r) {
    if (!$r) return null;
    return array(
        'id' => intval($r['id']), 'userId' => intval($r['user_id']),
        'tur' => strval($r['kind']), 'sebep' => strval($r['reason'] === null ? '' : $r['reason']),
        'byUid' => $r['by_user'] === null ? null : intval($r['by_user']),
        'baslangic' => intval($r['created_at']),
        'bitis' => $r['expires_at'] === null ? null : intval($r['expires_at']),
        'kaldirildi' => $r['lifted_at'] === null ? null : intval($r['lifted_at'])
    );
}

function gv_sanction_active($pdo, $uid, $tur, $now) {
    $s = $pdo->prepare("SELECT * FROM gv_sanctions
                         WHERE user_id = ? AND kind = ? AND lifted_at IS NULL
                           AND (expires_at IS NULL OR expires_at > ?)
                         ORDER BY id DESC LIMIT 1");
    $s->execute(array($uid, $tur, $now));
    return gv_sanction_row($s->fetch());
}

if ($action === 'sanctionApply') {
    gv_require_server_key_or_admin();
    $uid = intval($in['uid'] ?? 0);
    if ($uid <= 0) gv_json(array('ok' => false, 'error' => 'Kullanıcı bulunamadı.'));
    $tur = strval($in['tur'] ?? 'chat');
    $sureMs = isset($in['sureMs']) ? floatval($in['sureMs']) : 0;
    $bitis = ($sureMs > 0) ? intval($now + round($sureMs)) : null;   // 0/boş → süresiz
    $sebep = strval($in['sebep'] ?? '');
    if (function_exists('mb_substr')) $sebep = mb_substr($sebep, 0, 240, 'UTF-8'); else $sebep = substr($sebep, 0, 240);
    $by = isset($in['byUid']) ? intval($in['byUid']) : null;
    $pdo = gv_pdo();
    // Tek aktif yaptırım kuralı: öncekiler kapatılır.
    $pdo->prepare("UPDATE gv_sanctions SET lifted_at = ?, lifted_by = ? WHERE user_id = ? AND kind = ? AND lifted_at IS NULL")
        ->execute(array($now, $by, $uid, $tur));
    $pdo->prepare("INSERT INTO gv_sanctions(user_id,kind,reason,by_user,created_at,expires_at) VALUES(?,?,?,?,?,?)")
        ->execute(array($uid, $tur, $sebep, $by, $now, $bitis));
    gv_json(array('ok' => true, 'yaptirim' => gv_sanction_active($pdo, $uid, $tur, $now)));
}

if ($action === 'sanctionLift') {
    gv_require_server_key_or_admin();
    $uid = intval($in['uid'] ?? 0);
    if ($uid <= 0) gv_json(array('ok' => false, 'error' => 'Kullanıcı bulunamadı.'));
    $tur = strval($in['tur'] ?? 'chat');
    $by = isset($in['byUid']) ? intval($in['byUid']) : null;
    $pdo = gv_pdo();
    $st = $pdo->prepare("UPDATE gv_sanctions SET lifted_at = ?, lifted_by = ? WHERE user_id = ? AND kind = ? AND lifted_at IS NULL");
    $st->execute(array($now, $by, $uid, $tur));
    gv_json(array('ok' => true, 'kaldirilan' => $st->rowCount()));
}

if ($action === 'sanctionActive') {
    gv_require_server_key_or_admin();
    $uid = intval($_GET['uid'] ?? 0);
    $tur = strval($_GET['tur'] ?? 'chat');
    if ($uid <= 0) gv_json(array('ok' => true, 'yaptirim' => null));
    gv_json(array('ok' => true, 'yaptirim' => gv_sanction_active(gv_pdo(), $uid, $tur, $now)));
}

if ($action === 'sanctionList') {
    gv_require_server_key_or_admin();
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT s.*, u.name AS uname, u.email AS uemail
                          FROM gv_sanctions s LEFT JOIN gv_users u ON u.id = s.user_id
                         WHERE s.lifted_at IS NULL AND (s.expires_at IS NULL OR s.expires_at > ?)
                         ORDER BY s.created_at DESC LIMIT 500");
    $s->execute(array($now));
    $liste = array();
    foreach ($s->fetchAll() as $r) {
        $row = gv_sanction_row($r);
        $row['ad'] = strval($r['uname'] === null ? '' : $r['uname']);
        $row['eposta'] = strval($r['uemail'] === null ? '' : $r['uemail']);
        $liste[] = $row;
    }
    gv_json(array('ok' => true, 'liste' => $liste));
}

/* Uyarı GEÇMİŞİ: kaldırılmış ve süresi dolmuş kayıtlar DAHİL.
   Kurucu panelindeki "Uyarılar → Notlar" penceresi bunu kullanır; amaç
   kaçıncı uyarı olduğunu ve ne kadar süre verildiğini görüp KATLAMALI
   ceza uygulayabilmektir. uid verilmezse tüm üyelerin geçmişi döner. */
if ($action === 'sanctionHistory') {
    gv_require_server_key_or_admin();
    $pdo = gv_pdo();
    $uid = intval($_GET['uid'] ?? 0);
    $limit = intval($_GET['limit'] ?? 2000);
    if ($limit < 1) $limit = 1; if ($limit > 5000) $limit = 5000;
    $sql = "SELECT s.*, u.name AS uname, u.email AS uemail
              FROM gv_sanctions s LEFT JOIN gv_users u ON u.id = s.user_id";
    if ($uid > 0) $sql .= " WHERE s.user_id = ?";
    $sql .= " ORDER BY s.user_id ASC, s.created_at ASC LIMIT " . $limit;
    $s = $pdo->prepare($sql);
    $s->execute($uid > 0 ? array($uid) : array());
    $liste = array();
    foreach ($s->fetchAll() as $r) {
        $row = gv_sanction_row($r);
        $row['ad'] = strval($r['uname'] === null ? '' : $r['uname']);
        $row['eposta'] = strval($r['uemail'] === null ? '' : $r['uemail']);
        $liste[] = $row;
    }
    gv_json(array('ok' => true, 'liste' => $liste));
}

/* ŞİKAYET KAYDI — Render (X-GV-Key) yazar; sohbet dökümü JSON olarak
   dondurulmuş hâlde gelir. */
if ($action === 'reportAdd') {
    gv_require_server_key();
    $scope = (($in['scope'] ?? 'room') === 'global') ? 'global' : 'room';
    $reason = substr(strval($in['reason'] ?? ''), 0, 40);
    if ($reason === '') gv_json(array('ok' => false, 'error' => 'Gerekçe gerekli.'), 400);
    $dokum = isset($in['transcript']) && is_array($in['transcript']) ? array_slice($in['transcript'], -200) : array();
    $pdo = gv_pdo();
    $st = $pdo->prepare("INSERT INTO gv_reports(scope,reporter_uid,reporter_name,reported_uid,reported_name,
                                                reason,note,room_id,game_id,transcript,created_at,status)
                         VALUES(?,?,?,?,?,?,?,?,?,?,?,'open')");
    $st->execute(array(
        $scope,
        intval($in['reporterUid'] ?? 0) ?: null, substr(strval($in['reporterName'] ?? ''), 0, 60),
        intval($in['reportedUid'] ?? 0) ?: null, substr(strval($in['reportedName'] ?? ''), 0, 60),
        $reason, substr(strval($in['note'] ?? ''), 0, 500),
        isset($in['roomId']) ? substr(strval($in['roomId']), 0, 40) : null,
        isset($in['gameId']) ? substr(strval($in['gameId']), 0, 30) : null,
        json_encode($dokum, JSON_UNESCAPED_UNICODE),
        $now
    ));
    gv_json(array('ok' => true, 'id' => intval($pdo->lastInsertId())));
}

if ($action === 'reportList') {
    gv_require_server_key_or_admin();
    $pdo = gv_pdo();
    $scope = ($_GET['scope'] ?? '');
    $limit = intval($_GET['limit'] ?? 200);
    if ($limit < 1) $limit = 1; if ($limit > 500) $limit = 500;
    $sql = "SELECT * FROM gv_reports";
    $params = array();
    if ($scope === 'room' || $scope === 'global') { $sql .= " WHERE scope = ?"; $params[] = $scope; }
    $sql .= " ORDER BY created_at DESC LIMIT " . $limit;
    $s = $pdo->prepare($sql);
    $s->execute($params);
    $liste = array();
    foreach ($s->fetchAll() as $r) {
        $dokum = json_decode(strval($r['transcript'] === null ? '[]' : $r['transcript']), true);
        $liste[] = array(
            'id' => intval($r['id']),
            'scope' => strval($r['scope']),
            'sikayetEdenUid' => $r['reporter_uid'] === null ? null : intval($r['reporter_uid']),
            'sikayetEden' => strval($r['reporter_name'] === null ? '' : $r['reporter_name']),
            'sikayetEdilenUid' => $r['reported_uid'] === null ? null : intval($r['reported_uid']),
            'sikayetEdilen' => strval($r['reported_name'] === null ? '' : $r['reported_name']),
            'gerekce' => strval($r['reason']),
            'not' => strval($r['note'] === null ? '' : $r['note']),
            'odaId' => $r['room_id'] === null ? null : strval($r['room_id']),
            'oyunId' => $r['game_id'] === null ? null : strval($r['game_id']),
            'dokum' => is_array($dokum) ? $dokum : array(),
            'tarih' => intval($r['created_at']),
            'durum' => strval($r['status'])
        );
    }
    gv_json(array('ok' => true, 'liste' => $liste));
}

if ($action === 'chatLog') {
    gv_require_server_key();
    $scope = ($in['scope'] ?? 'room') === 'global' ? 'global' : 'room';
    $text = trim(strval($in['text'] ?? ''));
    if ($text === '') gv_json(array('ok' => false, 'error' => 'boş mesaj'));
    if (function_exists('mb_substr')) $text = mb_substr($text, 0, 240, 'UTF-8'); else $text = substr($text, 0, 240);
    $pdo = gv_pdo();
    $pdo->prepare("INSERT INTO gv_chat(scope,room_id,uid,name,text,ts) VALUES(?,?,?,?,?,?)")
        ->execute(array($scope, strval($in['roomId'] ?? ''), ($in['uid'] ?? null) !== null ? intval($in['uid']) : null,
            gv_clean_name($in['name'] ?? 'Oyuncu'), $text, $now));
    gv_json(array('ok' => true));
}

if ($action === 'chatHistory') {
    $scope = ($_GET['scope'] ?? 'room') === 'global' ? 'global' : 'room';
    $roomId = strval($_GET['roomId'] ?? '');
    $pdo = gv_pdo();
    if ($scope === 'global') {
        $s = $pdo->prepare("SELECT id, name, text, ts, uid, scope, room_id FROM gv_chat WHERE scope='global' ORDER BY id DESC LIMIT 100");
        $s->execute();
    } else {
        $s = $pdo->prepare("SELECT id, name, text, ts, uid, scope, room_id FROM gv_chat WHERE scope='room' AND room_id = ? ORDER BY id DESC LIMIT 100");
        $s->execute(array($roomId));
    }
    $rows = array_reverse($s->fetchAll());
    $messages = array_map(function ($r) {
        return array(
            'id' => 'db-' . $r['id'], 'scope' => $r['scope'], 'roomId' => $r['room_id'],
            'uid' => $r['uid'] !== null ? intval($r['uid']) : null,
            'name' => $r['name'], 'text' => $r['text'], 'ts' => intval($r['ts'])
        );
    }, $rows);
    gv_json(array('ok' => true, 'messages' => $messages));
}

/* ==========================================================================
   TURNUVALAR — Render mantığı kurar, burası yalnız saklar.
   Katılımcı listesi ve braket "data" alanında JSON olarak durur; kayıt
   bir bütün olarak okunur ve yazılır.
   ========================================================================== */
if ($action === 'tournamentList' || $action === 'tournamentListSigned') {
    /* tournamentListSigned: HERKESE AÇIK + İMZALI. Tarayıcı bu listeyi alıp
       Render'a iletir; Render imzayı doğrulayıp turnuvaları belleğine yükler
       (DDoS koruması Render'ın kendisinin okumasını engelliyor). Katılımcı
       adları zaten herkese açık braket tablosunda görünür. */
    if ($action === 'tournamentList') gv_require_server_key();
    $pdo = gv_pdo();
    $st = $pdo->query("SELECT * FROM gv_tournaments ORDER BY start_at DESC, created_at DESC LIMIT 200");
    $liste = array();
    foreach ($st->fetchAll() as $r) {
        $d = json_decode($r['data'] ? $r['data'] : '{}', true);
        if (!is_array($d)) $d = array();
        $liste[] = array(
            'id' => strval($r['id']),
            'gameId' => strval($r['game_id']),
            'ad' => strval($r['name']),
            'durum' => strval($r['status']),
            'kayitAcilis' => $r['register_open_at'] !== null ? intval($r['register_open_at']) : null,
            'kayitKapanis' => $r['register_close_at'] !== null ? intval($r['register_close_at']) : null,
            'baslangic' => $r['start_at'] !== null ? intval($r['start_at']) : null,
            'bitis' => $r['end_at'] !== null ? intval($r['end_at']) : null,
            'kapasite' => intval($r['capacity']),
            'not' => strval($r['note']),
            'olusturanUid' => $r['created_by'] !== null ? intval($r['created_by']) : null,
            'olusturma' => intval($r['created_at']),
            'guncelleme' => intval($r['updated_at']),
            'katilimcilar' => isset($d['katilimcilar']) && is_array($d['katilimcilar']) ? $d['katilimcilar'] : array(),
            'braket' => isset($d['braket']) ? $d['braket'] : null,
            'duyurular' => isset($d['duyurular']) && is_array($d['duyurular']) ? $d['duyurular'] : array()
        );
    }
    if ($action === 'tournamentListSigned') {
        $veri = json_encode($liste, JSON_UNESCAPED_UNICODE);
        $tsl = $now;
        gv_json(array('ok' => true, 'veri' => $veri, 'ts' => $tsl,
            'sig' => hash_hmac('sha256', 'tlist|' . $tsl . '|' . $veri, GV_SERVER_KEY)));
    }
    gv_json(array('ok' => true, 'liste' => $liste));
}

/* ==========================================================================
   KELİME SÖZLÜĞÜ EKLERİ — Kurucu Paneli'nde onaylanan kelimeler
   (Kelimelik + Adam Asmaca ortak). Render'ın diski geçici olabildiği için
   kalıcı kopya burada (gv_settings / 'kelime_ek') durur.
     wordsSave        : Render (imzalı köprü) — listenin tamamını yazar;
                        yalnız daha yeni (ts) liste eskisinin yerini alır.
     wordsListSigned  : HERKESE AÇIK + İMZALI; tarayıcı Render'a iletir.
   ========================================================================== */
if ($action === 'wordsSave') {
    gv_require_server_key();
    $pdo = gv_pdo();
    $liste = isset($in['kelimeler']) && is_array($in['kelimeler']) ? $in['kelimeler'] : array();
    $ts = intval($in['ts'] ?? $now);
    $temiz = array();
    foreach ($liste as $x) {
        $k = is_array($x) ? strval($x['kelime'] ?? '') : strval($x);
        if (!preg_match('/^[A-ZÇĞİÖŞÜ]{2,15}$/u', $k)) continue;
        $temiz[] = array('kelime' => $k, 'hedef' => is_array($x) ? strval($x['hedef'] ?? 'ortak') : 'ortak',
                         'ts' => is_array($x) ? intval($x['ts'] ?? 0) : 0);
        if (count($temiz) >= 5000) break;
    }
    $r = $pdo->query("SELECT value FROM gv_settings WHERE skey = 'kelime_ek'")->fetch();
    if ($r && $r['value']) {
        $eski = json_decode(strval($r['value']), true);
        if (is_array($eski) && intval($eski['ts'] ?? 0) > $ts) gv_json(array('ok' => true, 'eski' => true));
    }
    $json = json_encode(array('ts' => $ts, 'kelimeler' => $temiz), JSON_UNESCAPED_UNICODE);
    $pdo->prepare("INSERT INTO gv_settings(skey, value, updated_at) VALUES('kelime_ek', ?, ?)
                   ON DUPLICATE KEY UPDATE value = VALUES(value), updated_at = VALUES(updated_at)")
        ->execute(array($json, $now));
    gv_json(array('ok' => true, 'adet' => count($temiz)));
}
if ($action === 'wordsListSigned') {
    $pdo = gv_pdo();
    $r = $pdo->query("SELECT value FROM gv_settings WHERE skey = 'kelime_ek'")->fetch();
    $d = ($r && $r['value']) ? json_decode(strval($r['value']), true) : null;
    $liste = (is_array($d) && isset($d['kelimeler']) && is_array($d['kelimeler'])) ? $d['kelimeler'] : array();
    $veri = json_encode($liste, JSON_UNESCAPED_UNICODE);
    $tsl = $now;
    gv_json(array('ok' => true, 'veri' => $veri, 'ts' => $tsl,
        'sig' => hash_hmac('sha256', 'klist|' . $tsl . '|' . $veri, GV_SERVER_KEY)));
}

if ($action === 'tournamentSave') {
    gv_require_server_key();
    $t = isset($in['turnuva']) && is_array($in['turnuva']) ? $in['turnuva'] : null;
    if (!$t || empty($t['id'])) gv_json(array('ok' => false, 'error' => 'Turnuva kimliği yok.'));
    $pdo = gv_pdo();
    $veri = json_encode(array(
        'katilimcilar' => isset($t['katilimcilar']) ? $t['katilimcilar'] : array(),
        'braket' => isset($t['braket']) ? $t['braket'] : null,
        'duyurular' => isset($t['duyurular']) ? $t['duyurular'] : array()
    ), JSON_UNESCAPED_UNICODE);
    $pdo->prepare("INSERT INTO gv_tournaments
        (id,game_id,name,status,register_open_at,register_close_at,start_at,end_at,
         capacity,note,created_by,created_at,updated_at,data)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE
          game_id=VALUES(game_id), name=VALUES(name), status=VALUES(status),
          register_open_at=VALUES(register_open_at), register_close_at=VALUES(register_close_at),
          start_at=VALUES(start_at), end_at=VALUES(end_at), capacity=VALUES(capacity),
          note=VALUES(note), updated_at=VALUES(updated_at), data=VALUES(data)")
        ->execute(array(
            strval($t['id']), strval($t['gameId'] ?? ''), strval($t['ad'] ?? ''),
            strval($t['durum'] ?? 'taslak'),
            isset($t['kayitAcilis']) ? intval($t['kayitAcilis']) : null,
            isset($t['kayitKapanis']) ? intval($t['kayitKapanis']) : null,
            isset($t['baslangic']) ? intval($t['baslangic']) : null,
            isset($t['bitis']) ? intval($t['bitis']) : null,
            intval($t['kapasite'] ?? 0), strval($t['not'] ?? ''),
            isset($t['olusturanUid']) ? intval($t['olusturanUid']) : null,
            intval($t['olusturma'] ?? $now), $now, $veri));
    gv_json(array('ok' => true));
}

if ($action === 'tournamentDelete') {
    gv_require_server_key();
    $id = strval($in['id'] ?? '');
    if ($id === '') gv_json(array('ok' => false, 'error' => 'Kimlik yok.'));
    gv_pdo()->prepare("DELETE FROM gv_tournaments WHERE id = ?")->execute(array($id));
    gv_json(array('ok' => true));
}

gv_json(array('ok' => false, 'error' => 'Bilinmeyen işlem.'), 404);
