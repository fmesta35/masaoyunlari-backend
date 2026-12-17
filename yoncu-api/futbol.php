<?php
/*
 * GameVerse — Futbol 3D hesap verisi (Yöncü / MySQL). Kullanıcı isteği
 * (06.12): "Takımını Oluştur" kayıtları ve atanan tuşlar ÜYENİN HESABINDA
 * kalsın; çıkış yapıp yeniden girince de dursun; düzenlenip silinebilsin;
 * hesap başına en çok 10 kayıt.
 *
 *    GET  ?action=futbolTakimlar                  → {ok,takimlar[{id,ad,veri,guncelleme}]} (Bearer)
 *    POST ?action=futbolTakimKaydet {id?,ad,veri} → {ok,takim}  (id yoksa yeni; en çok 10) (Bearer)
 *    POST ?action=futbolTakimSil    {id}          → {ok}                                    (Bearer)
 *    GET  ?action=futbolAyar                → {ok,veri|null}  (tuş atamaları vb.)     (Bearer)
 *    POST ?action=futbolAyarKaydet  {veri}        → {ok}                                    (Bearer)
 *
 *  Dışarıdan YALNIZ social.php üzerinden çağrılır (Yöncü yönlendirmesi
 *  yeni PHP adlarını geçirmez): social.php "futbol…" işlemlerini buraya devreder.
 *
 *  "veri" oyunun kendi JSON'udur (takım: ad, renkler, diziliş, stil,
 *  oyuncular, tuşlar). Burada yalnız boyutu ve JSON oluşu denetlenir;
 *  içerik maçta motorun ozelTakimTemizle() kuralından geçer.
 */

require_once __DIR__ . '/bootstrap.php';

$action = $action ?? ($_GET['action'] ?? '');
$in = $in ?? gv_input();
$now = $now ?? round(microtime(true) * 1000);

const FUTBOL_TAKIM_SINIRI = 10;
const FUTBOL_VERI_SINIRI = 60000;   // bayt

function futbol_veri($v) {
    $j = is_string($v) ? $v : json_encode($v, JSON_UNESCAPED_UNICODE);
    if (!is_string($j) || strlen($j) > FUTBOL_VERI_SINIRI || !is_array(json_decode($j, true))) {
        gv_json(array('ok' => false, 'error' => 'Geçersiz veri.'));
    }
    return $j;
}

function futbol_ad($v) {
    $v = preg_replace('/[<>"\'`\\\\]/u', '', strval($v));
    $v = trim(preg_replace('/\s+/u', ' ', $v));
    return function_exists('mb_substr') ? mb_substr($v, 0, 32, 'UTF-8') : substr($v, 0, 32);
}

function futbol_takim($r) {
    return array('id' => intval($r['id']), 'ad' => $r['ad'], 'veri' => json_decode($r['veri'], true),
                 'guncelleme' => intval($r['updated_at']));
}

if ($action === 'futbolTakimlar') {
    $u = gv_require_user();
    $s = gv_pdo()->prepare("SELECT id, ad, veri, updated_at FROM gv_futbol_takimlar WHERE user_id = ? ORDER BY updated_at DESC");
    $s->execute(array($u['id']));
    gv_json(array('ok' => true, 'takimlar' => array_map('futbol_takim', $s->fetchAll())));
}

if ($action === 'futbolTakimKaydet') {
    $u = gv_require_user();
    $pdo = gv_pdo();
    $ad = futbol_ad($in['ad'] ?? '');
    if ($ad === '') gv_json(array('ok' => false, 'error' => 'Takıma bir ad verin.'));
    $veri = futbol_veri($in['veri'] ?? null);
    $id = intval($in['id'] ?? 0);
    if ($id > 0) {
        $s = $pdo->prepare("UPDATE gv_futbol_takimlar SET ad = ?, veri = ?, updated_at = ? WHERE id = ? AND user_id = ?");
        $s->execute(array($ad, $veri, $now, $id, $u['id']));
        if (!$s->rowCount()) {
            $var = $pdo->prepare("SELECT id FROM gv_futbol_takimlar WHERE id = ? AND user_id = ?");
            $var->execute(array($id, $u['id']));
            if (!$var->fetch()) gv_json(array('ok' => false, 'error' => 'Kayıt bulunamadı.'), 404);
        }
    } else {
        $say = $pdo->prepare("SELECT COUNT(*) AS n FROM gv_futbol_takimlar WHERE user_id = ?");
        $say->execute(array($u['id']));
        if (intval($say->fetch()['n']) >= FUTBOL_TAKIM_SINIRI) {
            gv_json(array('ok' => false, 'error' => 'En çok ' . FUTBOL_TAKIM_SINIRI . ' takım kaydedebilirsiniz; önce birini silin.'));
        }
        $pdo->prepare("INSERT INTO gv_futbol_takimlar(user_id, ad, veri, created_at, updated_at) VALUES(?,?,?,?,?)")
            ->execute(array($u['id'], $ad, $veri, $now, $now));
        $id = intval($pdo->lastInsertId());
    }
    gv_json(array('ok' => true, 'takim' => array('id' => $id, 'ad' => $ad, 'veri' => json_decode($veri, true), 'guncelleme' => $now)));
}

if ($action === 'futbolTakimSil') {
    $u = gv_require_user();
    gv_pdo()->prepare("DELETE FROM gv_futbol_takimlar WHERE id = ? AND user_id = ?")
        ->execute(array(intval($in['id'] ?? 0), $u['id']));
    gv_json(array('ok' => true));
}

if ($action === 'futbolAyar') {
    $u = gv_require_user();
    $s = gv_pdo()->prepare("SELECT veri FROM gv_futbol_ayar WHERE user_id = ?");
    $s->execute(array($u['id']));
    $r = $s->fetch();
    gv_json(array('ok' => true, 'veri' => $r ? json_decode($r['veri'], true) : null));
}

if ($action === 'futbolAyarKaydet') {
    $u = gv_require_user();
    $veri = futbol_veri($in['veri'] ?? null);
    gv_pdo()->prepare("INSERT INTO gv_futbol_ayar(user_id, veri, updated_at) VALUES(?,?,?)
                       ON DUPLICATE KEY UPDATE veri = VALUES(veri), updated_at = VALUES(updated_at)")
        ->execute(array($u['id'], $veri, $now));
    gv_json(array('ok' => true));
}

gv_json(array('ok' => false, 'error' => 'Bilinmeyen işlem.'), 404);
