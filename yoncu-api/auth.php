<?php
/*
 * GameVerse — Üyelik API'si (Yöncü / MySQL kalıcı kayıt + PHP mail())
 *  Node tarafındaki /api/auth/* uçlarıyla BİREBİR aynı sözleşme:
 *    POST ?action=register   {name,email,password}         → {ok,userId,mailSent,message}
 *    POST ?action=verify     {token}                       → {ok[,error]}
 *    GET  ?action=verify&token=... (mail linki HTML sayfası)
 *    POST ?action=login      {email,password}              → {ok,token,user} / 403 {needVerify}
 *    POST ?action=resend     {email}                       → {ok[,mailSent]} (429: 1 dk sınır)
 *    POST ?action=forgot     {email}                       → {ok,message} (enumeration yok)
 *    POST ?action=reset      {token,password}              → {ok,message}
 *    GET  ?action=me         (Bearer)                      → {ok,user} / 401
 *    POST ?action=logout     (Bearer)                      → {ok}
 *    POST ?action=deleteAccount (Bearer) {password}        → {ok,message}
 *    GET  ?action=mail-status                              → {configured,lastError}
 *    GET  ?action=selftest                                  → tablo/mail adım adım teşhis
 */

require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/mailer.inc.php';

$action = $_GET['action'] ?? '';

// En hafif nabız: DB'ye hiç dokunmaz. 503 ise PHP bile çalışmıyor demektir;
// ok:true gelirse sorun yalnızca config.php/MySQL ayarındadır.
if ($action === 'ping') {
    gv_json(array('ok' => true, 'php' => PHP_VERSION, 'time' => time()));
}

$in = gv_input();
$now = round(microtime(true) * 1000);

// Yönetici (kurucu) hesabı teminatı: admin.php hiç çağrılmamış olsa bile
// ilk kimlik işlemi sırasında kurucu@kurucu.com hesabı hazır olsun —
// Kurucu Paneli'ne kurucu123 şifresiyle giriş yapılabilsin.
try { gv_ensure_admin(gv_pdo(), $now); } catch (Exception $e) {}

// isFounder: Kurucu Paneli yetkisi. Render (oyun sunucusu) da bu alana
// bakarak /api/admin/* uçlarını korur — bkz. server.js requireAdmin.
function gv_user_public($u) { return array('id' => intval($u['id']), 'name' => $u['name'], 'email' => $u['email'], 'isFounder' => gv_is_founder($u)); }

if ($action === 'register') {
    $name = gv_clean_name($in['name'] ?? '');
    $email = strtolower(trim(strval($in['email'] ?? '')));
    $password = strval($in['password'] ?? '');
    if (strlen($name) < 2) gv_json(array('ok' => false, 'error' => 'Kullanıcı adı en az 2 karakter olmalı.'), 400);
    if (!gv_email_ok($email)) gv_json(array('ok' => false, 'error' => 'Geçerli bir e-posta adresi girin.'), 400);
    if (strlen($password) < 6) gv_json(array('ok' => false, 'error' => 'Şifre en az 6 karakter olmalı.'), 400);
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT id FROM gv_users WHERE name = ? COLLATE utf8mb4_general_ci");
    $s->execute(array($name));
    if ($s->fetch()) gv_json(array('ok' => false, 'error' => 'Bu kullanıcı adı alınmış.'), 409);
    $s = $pdo->prepare("SELECT id FROM gv_users WHERE email = ?");
    $s->execute(array($email));
    if ($s->fetch()) gv_json(array('ok' => false, 'error' => 'Bu e-posta ile zaten bir hesap var. Giriş yapmayı deneyin.'), 409);
    $token = gv_token();
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $pdo->prepare("INSERT INTO gv_users(name,email,pass_hash,verified,verify_token,verify_sent_at,created_at) VALUES(?,?,?,0,?,?,?)")
        ->execute(array($name, $email, $hash, $token, $now, $now));
    $id = intval($pdo->lastInsertId());
    $sent = gv_send_verify_mail($email, $name, $token);
    gv_json(array(
        'ok' => true, 'userId' => $id, 'mailSent' => (bool)$sent,
        'message' => $sent
            ? 'Onay bağlantısı e-postanıza gönderildi. Onaylamadan giriş yapamazsınız.'
            : 'Onay e-postası GÖNDERİLEMEDİ — "Tekrar Gönder" ile yeniden deneyin.'
    ));
}

if ($action === 'verify') {
    $token = strval($in['token'] ?? ($_GET['token'] ?? ''));
    $pdo = gv_pdo();
    $ok = false; $err = '';
    if ($token !== '') {
        $s = $pdo->prepare("SELECT id FROM gv_users WHERE verify_token = ?");
        $s->execute(array($token));
        $row = $s->fetch();
        if ($row) {
            $pdo->prepare("UPDATE gv_users SET verified = 1, verify_token = NULL WHERE id = ?")->execute(array($row['id']));
            $ok = true;
        } else $err = 'Bağlantı geçersiz veya zaten kullanılmış.';
    } else $err = 'Geçersiz onay bağlantısı.';
    if (($_GET['format'] ?? '') === 'html' || ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['token']))) {
        header('Content-Type: text/html; charset=utf-8');
        $site = GV_SITE_URL;
        $icon = $ok ? '✅' : '⚠️';
        $title = $ok ? 'Üyeliğiniz onaylandı!' : 'Onay yapılamadı';
        $desc = $ok ? 'Artık giriş yapabilirsiniz. 5 sn içinde siteye yönlendiriliyorsunuz...' : $err;
        echo "<!DOCTYPE html><html lang=\"tr\"><head><meta charset=\"utf-8\"><title>GameVerse Üyelik Onayı</title>"
           . "<meta http-equiv=\"refresh\" content=\"5;url=$site\"></head>"
           . "<body style=\"font-family:Arial;background:#0d0d22;color:#fff;display:flex;min-height:100vh;align-items:center;justify-content:center\">"
           . "<div style=\"background:#12122b;padding:34px;border-radius:16px;text-align:center;max-width:420px\">"
           . "<div style=\"font-size:2.4em\">$icon</div><h2>$title</h2><p style=\"color:#c6c9db\">" . gv_esc($desc) . "</p>"
           . "<p><a style=\"color:#8f7bff\" href=\"$site\">🎮 GameVerse'e git</a></p></div></body></html>";
        exit;
    }
    gv_json($ok ? array('ok' => true) : array('ok' => false, 'error' => $err));
}

if ($action === 'login') {
    $ident = strtolower(trim(strval($in['email'] ?? ($in['user'] ?? ''))));
    $password = strval($in['password'] ?? '');
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT * FROM gv_users WHERE email = ? OR name = ? COLLATE utf8mb4_general_ci LIMIT 1");
    $s->execute(array($ident, $ident));
    $u = $s->fetch();
    if (!$u || !password_verify($password, $u['pass_hash'])) {
        gv_json(array('ok' => false, 'error' => 'E-posta/kullanıcı adı veya şifre hatalı.'), 401);
    }
    if (!intval($u['verified'])) {
        gv_json(array('ok' => false, 'needVerify' => true, 'email' => $u['email'],
            'error' => 'E-posta adresiniz henüz onaylanmadı. Gelen kutunuzu kontrol edin veya tekrar gönderin.'), 403);
    }
    $token = gv_token();
    $pdo->prepare("INSERT INTO gv_sessions(token,user_id,created_at) VALUES(?,?,?)")->execute(array($token, $u['id'], $now));
    gv_json(array('ok' => true, 'token' => $token, 'user' => gv_user_public($u)));
}

if ($action === 'resend') {
    $email = strtolower(trim(strval($in['email'] ?? '')));
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT * FROM gv_users WHERE email = ?");
    $s->execute(array($email));
    $u = $s->fetch();
    if (!$u || intval($u['verified'])) gv_json(array('ok' => true, 'message' => 'Hesap için onay e-postası gerekirse gönderildi.'));
    if ($u['verify_sent_at'] && ($now - intval($u['verify_sent_at'])) < 60000) {
        gv_json(array('ok' => false, 'error' => 'Az önce gönderildi; 1 dakika sonra tekrar deneyin.'), 429);
    }
    $token = gv_token();
    $pdo->prepare("UPDATE gv_users SET verify_token = ?, verify_sent_at = ? WHERE id = ?")->execute(array($token, $now, $u['id']));
    $sent = gv_send_verify_mail($email, $u['name'], $token);
    gv_json(array('ok' => true, 'mailSent' => (bool)$sent, 'message' => 'Onay bağlantısı yeniden gönderildi.'));
}

if ($action === 'forgot') {
    $email = strtolower(trim(strval($in['email'] ?? '')));
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT * FROM gv_users WHERE email = ?");
    $s->execute(array($email));
    $u = $s->fetch();
    // Bağlantı 30 dk geçerli; son 1 dk içinde yollandıysa yeniden yollanmaz
    // (bir üyenin kutusu art arda isteklerle doldurulamasın). Yanıt aynıdır.
    $yeniYollandi = $u && $u['reset_expires'] && intval($u['reset_expires']) - $now > 29 * 60 * 1000;
    if ($u && !$yeniYollandi) { // enumeration önlemi: hesap yoksa da aynı yanıt
        $token = gv_token();
        $pdo->prepare("UPDATE gv_users SET reset_token = ?, reset_expires = ? WHERE id = ?")
            ->execute(array($token, $now + 30 * 60 * 1000, $u['id']));
        gv_send_reset_mail($email, $u['name'], $token);
    }
    gv_json(array('ok' => true, 'message' => 'Bu e-posta kayıtlıysa sıfırlama bağlantısı gönderildi (30 dk geçerli).'));
}

if ($action === 'reset') {
    $token = strval($in['token'] ?? '');
    $password = strval($in['password'] ?? '');
    if (strlen($password) < 6) gv_json(array('ok' => false, 'error' => 'Yeni şifre en az 6 karakter olmalı.'), 400);
    $pdo = gv_pdo();
    $s = $pdo->prepare("SELECT id, reset_expires FROM gv_users WHERE reset_token = ?");
    $s->execute(array($token));
    $u = $s->fetch();
    if (!$u || !$u['reset_expires'] || intval($u['reset_expires']) < $now) {
        gv_json(array('ok' => false, 'error' => 'Sıfırlama bağlantısı geçersiz veya süresi dolmuş. Yeniden isteyin.'), 400);
    }
    $pdo->prepare("UPDATE gv_users SET pass_hash = ?, reset_token = NULL, reset_expires = NULL WHERE id = ?")
        ->execute(array(password_hash($password, PASSWORD_DEFAULT), $u['id']));
    $pdo->prepare("DELETE FROM gv_sessions WHERE user_id = ?")->execute(array($u['id'])); // eski oturumlar kapanır
    gv_json(array('ok' => true, 'message' => 'Şifreniz güncellendi. Yeni şifrenizle giriş yapabilirsiniz.'));
}

if ($action === 'me') {
    $u = gv_user_by_token(gv_bearer());
    if (!$u) gv_json(array('ok' => false, 'error' => 'Oturum geçersiz.'), 401);
    gv_json(array('ok' => true, 'user' => gv_user_public($u)));
}

// Kısa ömürlü, İMZA'LI kimlik belgesi (HMAC-SHA256, GV_SERVER_KEY).
// Tarayıcı bu belgeyi Render soket katmanına (authHello / joinRoom) taşır;
// Render imzayı GV_SERVER_KEY ile yerinde doğrular — Yöncü DDoS koruması
// Render'ın sunucu-sunucu isteklerini engellediği için kimlik doğrulaması
// PHP'ye ULAŞMAYA GEREK KALMAZ. Belge 10 dk geçerlidir, yeniden kullanımı
// (ts/exp/sig) imza ile sabitlenmiştir.
// "founder" bayrağı da İMZAYA dahildir (taklit edilemez) — Render bunu
// requireAdmin() içinde kullanır: Kurucu Paneli uçları da artık
// Render'ın PHP'ye ULAŞMASINA gerek kalmadan (auth.php?action=me
// olmadan) doğrulanabilir. Bkz. server.js requireAdmin().
if ($action === 'attest') {
    $u = gv_user_by_token(gv_bearer());
    if (!$u) gv_json(array('ok' => false, 'error' => 'Oturum geçersiz.'), 401);
    $uid = intval($u['id']);
    $nm  = gv_clean_name($u['name']);
    $fo  = gv_is_founder($u) ? 1 : 0;
    $ts  = $now;
    $exp = $now + 10 * 60 * 1000; // 10 dk
    $sig = hash_hmac('sha256', $uid . '|' . $nm . '|' . $fo . '|' . $ts . '|' . $exp, GV_SERVER_KEY);
    gv_json(array(
        'ok' => true,
        'user' => gv_user_public($u),
        'attest' => array('id' => $uid, 'name' => $nm, 'founder' => $fo, 'ts' => $ts, 'exp' => $exp, 'sig' => $sig)
    ));
}

if ($action === 'logout') {
    $t = gv_bearer();
    if ($t) {
        $pdo = gv_pdo();
        $pdo->prepare("DELETE FROM gv_sessions WHERE token = ?")->execute(array($t));
    }
    gv_json(array('ok' => true));
}

/* ---- HESAP SİLME (üyenin kendisi siler) --------------------------------
 * POST ?action=deleteAccount  (Bearer)  {password}  → {ok,message}
 *
 * Node tarafındaki POST /api/auth/delete-account ucuyla BİREBİR aynı
 * sözleşme (bkz. server-auth.js). Silme ANINDA ve KALICIDIR; geri alma
 * yoktur. İki kapı: geçerli oturum + hesabın parolası yeniden yazılmalı
 * (açık kalmış bir oturumu ele geçiren hesabı sildiremesin).
 *
 * gv_matches tek satırda İKİ oyuncuyu birden tutar; satırı silmek rakibin
 * geçmişini de silerdi. Bu yüzden satır KALIR, yalnız silinen üyenin
 * kimliği (id ve ad) satırdan çıkarılır; satırda tanımlı başka üye
 * kalmazsa satır tamamen silinir. Aynı mantık gv_reports için de geçerli:
 * bir BAŞKASI hakkındaki inceleme kaybolmasın, kimlik düşsün.
 */
if ($action === 'deleteAccount') {
    $tok = gv_bearer();
    $u = gv_user_by_token($tok);
    if (!$u) gv_json(array('ok' => false, 'error' => 'Oturum geçersiz. Yeniden giriş yapın.'), 401);

    $password = strval($in['password'] ?? '');
    if ($password === '' || !password_verify($password, $u['pass_hash'])) {
        gv_json(array('ok' => false, 'error' => 'Parola hatalı. Hesap silinmedi.'), 403);
    }
    // Kurucu hesabı silinemez: silinirse Kurucu Paneli'ne giriş kalmaz.
    if (gv_is_founder($u)) {
        gv_json(array('ok' => false, 'error' => 'Kurucu hesabı bu yoldan silinemez.'), 403);
    }

    $uid = intval($u['id']);
    $pdo = gv_pdo();
    $pdo->beginTransaction();
    try {
        // Maç kayıtları: satır kalır, kimlik düşer.
        $q = $pdo->prepare("SELECT id, players FROM gv_matches WHERE players LIKE ?");
        $q->execute(array('%"id":' . $uid . '%'));
        $yaz = $pdo->prepare("UPDATE gv_matches SET players = ? WHERE id = ?");
        $silSatir = $pdo->prepare("DELETE FROM gv_matches WHERE id = ?");
        foreach ($q->fetchAll() as $m) {
            $dizi = json_decode($m['players'], true);
            if (!is_array($dizi)) continue;
            $bulundu = false;
            foreach ($dizi as $p) { if (isset($p['id']) && intval($p['id']) === $uid) { $bulundu = true; break; } }
            if (!$bulundu) continue;   // LIKE yanlış eşleşmesi (örn. 7 ararken 17)
            $yeni = array(); $kalanVar = false;
            foreach ($dizi as $p) {
                if (isset($p['id']) && intval($p['id']) === $uid) {
                    $yeni[] = array('id' => null, 'name' => 'Silinmiş kullanıcı',
                                    'won' => !empty($p['won']));
                } else {
                    $yeni[] = $p;
                    if (isset($p['id']) && $p['id'] !== null) $kalanVar = true;
                }
            }
            if ($kalanVar) $yaz->execute(array(json_encode($yeni, JSON_UNESCAPED_UNICODE), $m['id']));
            else $silSatir->execute(array($m['id']));
        }
        // Şikayetler: satır kalır, kimlik düşer.
        $pdo->prepare("UPDATE gv_reports SET reporter_uid = NULL, reporter_name = 'Silinmiş kullanıcı' WHERE reporter_uid = ?")->execute(array($uid));
        $pdo->prepare("UPDATE gv_reports SET reported_uid = NULL, reported_name = 'Silinmiş kullanıcı' WHERE reported_uid = ?")->execute(array($uid));
        // Yalnız bu üyeye ait olan her şey: tamamen silinir.
        $pdo->prepare("DELETE FROM gv_score_events WHERE user_id = ?")->execute(array($uid));
        $pdo->prepare("DELETE FROM gv_sanctions WHERE user_id = ?")->execute(array($uid));
        $pdo->prepare("DELETE FROM gv_friends WHERE user_id = ? OR friend_id = ?")->execute(array($uid, $uid));
        $pdo->prepare("DELETE FROM gv_friend_requests WHERE from_id = ? OR to_id = ?")->execute(array($uid, $uid));
        $pdo->prepare("DELETE FROM gv_chat WHERE uid = ?")->execute(array($uid));
        $pdo->prepare("DELETE FROM gv_sessions WHERE user_id = ?")->execute(array($uid));
        $pdo->prepare("DELETE FROM gv_users WHERE id = ?")->execute(array($uid));
        $pdo->commit();
    } catch (Exception $e) {
        $pdo->rollBack();
        gv_json(array('ok' => false, 'error' => 'Silme sırasında sunucu hatası. Lütfen tekrar deneyin.'), 500);
    }
    gv_json(array('ok' => true, 'message' => 'Hesabınız ve verileriniz kalıcı olarak silindi.'));
}

if ($action === 'mail-status') {
    gv_json(array(
        'ok' => true,
        'configured' => function_exists('mail'),
        'host' => 'Yöncü yerel sendmail (PHP mail)',
        'user' => GV_MAIL_FROM_ADDR,
        'lastError' => gv_mail_last_error()
    ));
}

if ($action === 'selftest') {
    /* Kurulum teşhisi: tarayıcıdan açıp adım adım kontrol edin.
       Ayrıntılar (veritabanı adı, kayıt sayıları, anahtarın başı) ve deneme
       e-postası YALNIZ kurucu oturumuyla (Bearer) çalışır. 25.12.2026'ya kadar
       herkese açıktı: isteyen herkes site adına e-posta yollatabiliyordu. */
    $kurucu = false;
    try { $kurucu = gv_is_founder(gv_user_by_token(gv_bearer())); } catch (Exception $e) {}
    $steps = array();
    $steps[] = array('adım' => 'PHP sürümü', 'ok' => true, 'detay' => PHP_VERSION);
    try {
        $pdo = gv_pdo();
        $steps[] = array('adım' => 'Veritabanı bağlantısı', 'ok' => true, 'detay' => GV_DB_NAME . ' @ ' . GV_DB_HOST);
        foreach (array('gv_users', 'gv_sessions', 'gv_friends', 'gv_matches', 'gv_chat') as $t) {
            $c = $pdo->query("SELECT COUNT(*) c FROM $t")->fetch();
            $steps[] = array('adım' => "Tablo $t", 'ok' => true, 'detay' => intval($c['c']) . ' kayıt');
        }
    } catch (Exception $e) {
        error_log('GameVerse selftest: ' . $e->getMessage());   // asıl sebep sunucunun hata kaydında
        $steps[] = array('adım' => 'Veritabanı', 'ok' => false, 'detay' => 'Veritabanına ulaşılamadı → config.php bilgilerini kontrol edin');
        gv_json(array('ok' => false, 'steps' => $steps), 500);
    }
    $steps[] = array('adım' => 'mail() fonksiyonu', 'ok' => function_exists('mail'));
    // GV_SERVER_KEY: kimlik belgesi (attest) imzalarının anahtarı. Render'daki
    // GV_SERVER_KEY ortam değişkeniyle BİREBİR aynı olmalı; farklıysa soket
    // kimliği doğrulanamaz ("PHP cevap vermedi"). Değerin tamamı YAZILMAZ —
    // uzunluk + ilk 4 karakter ile Render'daki değer karşılaştırılır.
    $gvKey = defined('GV_SERVER_KEY') ? strval(GV_SERVER_KEY) : '';
    $gvKeyOk = (strlen($gvKey) >= 16) && ($gvKey !== 'BURAYA_UZUN_RASTGELE_ANAHTAR');
    $steps[] = array('adım' => 'GV_SERVER_KEY (Render ile birebir aynı olmalı)', 'ok' => $gvKeyOk,
        'detay' => $gvKeyOk
            ? ('uzunluk ' . strlen($gvKey) . ', başlangıç: ' . substr($gvKey, 0, 4) . '… — Render Environment\'daki GV_SERVER_KEY ile aynı mı kontrol edin')
            : 'tanımsız veya şablon değer — Render\'daki GV_SERVER_KEY ile aynı değeri config.php\'ye yazın');
    if (!$kurucu) {
        foreach ($steps as &$adim) unset($adim['detay']);
        unset($adim);
        $steps[] = array('adım' => 'Ayrıntılar ve test maili', 'ok' => true, 'detay' => 'Kurucu oturumu gerekir (YONCU-DEPLOY.md, Adım 4).');
        gv_json(array('ok' => true, 'steps' => $steps));
    }
    if (!empty($_GET['send']) && gv_email_ok($_GET['send'])) {
        $sent = gv_send_mail(strval($_GET['send']), 'GameVerse SMTP Testi', 'Bu bir GameVerse kurulum test e-postasıdır.', '<b>Bu bir GameVerse kurulum test e-postasıdır.</b>');
        $steps[] = array('adım' => 'Test maili gönderimi', 'ok' => (bool)$sent, 'detay' => $sent ? ('Gönderildi → ' . strval($_GET['send'])) : ('BAŞARISIZ: ' . gv_mail_last_error()));
    } else {
        $steps[] = array('adım' => 'Test maili', 'ok' => true, 'detay' => 'Göndermek için: auth.php?action=selftest&send=posta@adresiniz.com');
    }
    gv_json(array('ok' => true, 'steps' => $steps));
}

gv_json(array('ok' => false, 'error' => 'Bilinmeyen işlem.'), 404);
