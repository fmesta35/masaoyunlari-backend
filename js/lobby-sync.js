/* GameVerse - lobi senkronu
 * Masa listesi sunucudan yayınlanır; dolu / oynanan masalar izlenebilir.
 */
(function () {
  'use strict';
  const BACKEND = window.GV_BACKEND_URL || 'https://masaoyunlari-backend.onrender.com';
  const POLL_MS = 2000;
  let socket = null;
  let currentGame = null;
  let lastRooms = {};
  let hooked = false;
  let pollTimer = null;

  function toast(msg, type) {
    if (window.GV && typeof window.GV.toast === 'function') {
      try { window.GV.toast(msg, type || 'info'); return; } catch (_) {}
    }
    console.log('[Lobby]', msg);
  }

  /* Lobi başlığındaki OYUN ADINDAN oyun kimliği.
     HATA: bu eşleme ELLE yazılmıştı; Tombala, Adam Asmaca, Passaparola,
     Cenga ve Langırt listede olmadığı için başlıkta "Cenga" yazarken
     lobi 'chess' masalarını çekiyordu (kullanıcı raporu: yeni oyunlar
     eşleşme lobisini bulamıyor). Artık eşleme window.GAMES'ten üretiliyor;
     yeni oyun eklemek için burada yapılacak bir şey yok. */
  const EL_ESLEME = {
    satranç: 'chess', satranc: 'chess', chess: 'chess',
    'ingiliz daması': 'dama', 'türk daması': 'turkdamasi',
    'amiral battı': 'battleship', battleship: 'battleship',
    pisti: 'pisti', '101 okey': 'okey101'
  };
  function oyunEslemesi() {
    const m = Object.assign({}, EL_ESLEME);
    try {
      const G = window.GAMES || {};
      Object.keys(G).forEach(id => {
        const ad = String((G[id] && G[id].name) || '').toLowerCase().trim();
        if (ad) m[ad] = id;
        m[id] = id;                       // kimlikle de bulunabilsin
      });
    } catch (_) {}
    return m;
  }
  function gameFromDom() {
    const name = (document.getElementById('lobbyName')?.textContent || '').toLowerCase().trim();
    return oyunEslemesi()[name] || currentGame || 'chess';
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>'"]/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[c]));
  }

  function paint(gameId, rooms, opts) {
    const list = document.getElementById('roomList');
    if (!list) return;
    const rows = Array.isArray(rooms) ? rooms : [];
    lastRooms[gameId] = rows;

    if (!rows.length) {
      const loading = opts && opts.loading;
      list.innerHTML = `<div class="room" style="justify-content:center;padding:28px 18px;text-align:center;color:var(--text2);">
        ${loading
          ? '⏳ Masalar yükleniyor...'
          : 'Henüz açık masa yok. <b>Masa Oluştur</b> veya <b>Hızlı Eşleş</b> ile ilk masayı sen aç.'}
      </div>`;
      return;
    }

    list.innerHTML = rows.map(r => {
      const maxP = Number(r.maxPlayers || 2);
      const currentP = Number(r.players || 0);
      const playing = r.status === 'playing';
      const done = r.status === 'finished' || r.status === 'aborted';
      const full = currentP >= maxP; // GERÇEK koltuk sayısı (izleyiciler dahil değil)
      const specs = Number(r.spectatorCount || 0);
      const statusLabel = playing ? '▶ Oynanıyor' : done ? '☑ Oyun Bitti' : (full ? 'Dolu' : 'Bekliyor');
      const statusColor = playing ? 'var(--accent)' : done ? 'var(--text3)' : (full ? 'var(--warning)' : 'var(--success)');
      // Boş koltuğu olan bitmiş odaya normal KATILINABİLİR (sunucu odayı
      // beklemeye alıp koltuk verir); oynanan / dolu odaya yalnızca İZLEYİCİ.
      const canTakeSeat = !playing && !full;
      /* Oyundan düşen ÜYE kendi koltuğuna "Devam Et" ile döner (izleyici değil). */
      const benimUid = (window.st && st.user && !st.isGuest) ? Number(st.user.id) || 0 : 0;
      const benimKoltugum = playing && benimUid > 0 && Array.isArray(r.playerList) &&
        r.playerList.some(p => Number(p.uid) === benimUid);
      const izleyiciKapali = r.spectatorsAllowed === false;
      const action = benimKoltugum
        ? `<button class="btn btn-sm btn-p" onclick="GV.joinRoom('${esc(r.id)}')">▶ Devam Et</button>`
        : (!canTakeSeat && izleyiciKapali)
        ? `<button class="btn btn-sm btn-o" disabled title="Oyuncu izleyici iznini kapattı">🔒 İzlemeye Kapalı</button>`
        : !canTakeSeat
        ? `<button class="btn btn-sm btn-o" onclick="GV.joinRoom('${esc(r.id)}',{spectate:true})">👁️ İzle</button>`
        : (r.sifreli && window.GVOdaSifre
          ? `<button class="btn btn-sm btn-a" onclick="GVOdaSifre.sor('${esc(r.id)}','${esc(r.gameId||'')}')">🔐 Şifreyle Katıl</button>`
          : `<button class="btn btn-sm ${r.isPrivate ? 'btn-a' : 'btn-p'}" onclick="GV.joinRoom('${esc(r.id)}')">${r.isPrivate ? '🔒 Katıl' : 'Katıl'}</button>`);
      const names = Array.isArray(r.playerList) && r.playerList.length
        ? r.playerList.map(p => Number(p.uid) > 0
            ? `<span data-uid="${Number(p.uid)}" class="gv-u">${esc(p.name || 'Oyuncu')}</span>`
            : esc(p.name || 'Oyuncu')).join(' · ')
        : '';
      const dur = Number(r.duration || r.durationMinutes || 0);
      return `<div class="room" style="display:flex;justify-content:space-between;align-items:center;padding:12px 18px;margin-bottom:8px;background:var(--card);border-radius:10px;border:1px solid var(--border);flex-wrap:wrap;gap:10px;">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span style="color:var(--accent);font-weight:bold;">#${esc(r.id)}</span>
          <span class="room-name">${r.isPrivate ? '🔒' : '🌐'} ${esc(r.name || ('Masa #' + r.id))}</span>
          <span style="font-size:0.8em;color:var(--text2);">${(window.KARMA_OYUNLAR || []).indexOf(gameId) !== -1
            ? (maxP === 1 ? '(🤖 CPU\'ya karşı)' : '(🌐 Online · 2 Kişilik)')
            : '(' + maxP + ' Kişilik)'}</span>
          ${r.rounds ? `<span style="font-size:0.78em;color:var(--text2);">🀄 ${Number(r.rounds)} El</span>` : ''}
          ${dur ? `<span style="font-size:0.78em;color:var(--text2);">⏱️ ${dur} dk</span>` : ''}
          ${names ? `<span style="font-size:0.78em;color:var(--text3);">${names}</span>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <span style="font-size:0.78em;font-weight:700;color:${statusColor};">${statusLabel}</span>
          <span style="font-size:0.9em;font-weight:700;color:${full ? 'var(--danger)' : 'var(--success)'};">👥 ${currentP}/${maxP}</span>
          ${specs ? `<span style="font-size:0.78em;color:var(--text3);">👁️ ${specs}</span>` : ''}
          ${action}
        </div>
      </div>`;
    }).join('');
  }

  function attach(sock) {
    if (!sock || sock.__gvLobbySync) return;
    sock.__gvLobbySync = true;
    sock.on('roomsUpdated', payload => {
      if (!payload) return;
      const gid = payload.gameId || currentGame;
      if (!gid) return;
      // Zaten F5'te tazelenir: görünürde olmayan / farklı oyunun listesini
      // ekrana BASMA (eskiden satranç listesi tavla lobisine çizilebiliyordu
      // — "odalar senkron eşleşmiyor" şikayetinin istemci tarafı). Önbellek
      // yine de güncel tutulur.
      lastRooms[gid] = payload.rooms || [];
      if (currentGame && gid !== currentGame) return;
      if (!lobbyVisible()) return;
      paint(gid, payload.rooms || []);
    });
    sock.on('connect', () => {
      if (currentGame) sock.emit('subscribeLobby', { gameId: currentGame });
    });
  }

  function getSocket(done) {
    const existing = window.__gvRoomSocket || window.__gvLobbySocket || window.__gvChessSocket;
    if (existing) {
      socket = existing;
      window.__gvLobbySocket = existing;
      attach(socket);
      if (socket.connected) return done(socket);
      socket.once('connect', () => done(socket));
      return;
    }
    if (!window.io) {
      const sources = ['js/socket.io.min.js', 'socket.io.min.js', 'https://cdn.socket.io/4.7.5/socket.io.min.js'];
      (function tryNext(i) {
        if (i >= sources.length) return console.error('[Lobby] Socket.IO yüklenemedi');
        const s = document.createElement('script');
        s.src = sources[i];
        s.onload = () => getSocket(done);
        s.onerror = () => tryNext(i + 1);
        document.head.appendChild(s);
      })(0);
      return;
    }
    socket = window.io(BACKEND, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800
    });
    window.__gvLobbySocket = socket;
    attach(socket);
    if (socket.connected) done(socket);
    else socket.once('connect', () => done(socket));
  }

  // Lobi görünürken 2 sn'de bir REST ile de tazele: soket gecikse / kopsa bile
  // "2/2 Dolu / Oynanıyor / İzle" durumu doğru kalsın.
  function lobbyVisible() {
    const pg = document.getElementById('pg-lobby');
    return !!(pg && pg.classList.contains('active'));
  }

  function pollOnce() {
    const gid = currentGame;
    if (!gid || !lobbyVisible()) return;
    const url = BACKEND.replace(/\/+$/, '') + '/api/rooms?gameId=' + encodeURIComponent(gid);
    fetch(url, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!data || data.ok !== true) return;
        if ((data.gameId || gid) !== currentGame) return;
        if (!lobbyVisible()) return;
        paint(currentGame, data.rooms || []);
      })
      .catch(() => {});
  }

  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(pollOnce, POLL_MS);
  }

  function subscribe(gameId) {
    if (!gameId) return;
    currentGame = gameId;
    window.__gvLobbyGameId = gameId;
    paint(gameId, lastRooms[gameId] || [], { loading: !lastRooms[gameId] });
    pollOnce();
    startPolling();
    getSocket(sock => {
      sock.emit('subscribeLobby', { gameId });
    });
  }

  function hook() {
    if (!window.GV || hooked) return;
    const GV = window.GV;
    hooked = true;

    if (typeof GV.genRooms === 'function' && !GV.genRooms.__gvLobbyPatch) {
      const orig = GV.genRooms;
      GV.genRooms = function (gid) {
        const gameId = gid || currentGame || gameFromDom();
        currentGame = gameId;
        subscribe(gameId);
      };
      GV.genRooms.__gvLobbyPatch = true;
      GV.genRooms.__gvOriginal = orig;
    }

    if (typeof GV.openLobby === 'function' && !GV.openLobby.__gvLobbyPatch) {
      const origOpen = GV.openLobby;
      GV.openLobby = function (gid) {
        if (gid) currentGame = gid;
        const ret = origOpen.apply(this, arguments);
        subscribe(gid || currentGame || gameFromDom());
        return ret;
      };
      GV.openLobby.__gvLobbyPatch = true;
    }

    if (typeof GV.joinRoom === 'function' && !GV.joinRoom.__gvSpecPatch) {
      const origJoin = GV.joinRoom;
      GV.joinRoom = function (rid, opts) {
        const spectate = !!(opts && (opts.spectate || opts.asSpectator));
        // Bayrağı HER katılımda kesin olarak yaz (stale true kalmasın),
        // ayrıca opts'u da ilet.
        window.__gvJoinAsSpectator = spectate;
        window.__gvIsSpectator = spectate;
        return origJoin.call(this, rid, opts);
      };
      GV.joinRoom.__gvSpecPatch = true;
    }

    if (typeof GV.quickMatch === 'function' && !GV.quickMatch.__gvLobbyPatch) {
      const origQm = GV.quickMatch;
      GV.quickMatch = function () {
        const gid = currentGame || gameFromDom() || 'chess';
        const waiting = (lastRooms[gid] || []).find(r =>
          r.status === 'waiting' && Number(r.players) < Number(r.maxPlayers || 2));
        if (waiting) {
          toast('⚡ Açık masa bulundu, bağlanılıyor...', 'success');
          window.__gvJoinAsSpectator = false;
          return GV.joinRoom(String(waiting.id));
        }
        toast('⚡ Yeni masa açılıyor, rakip bekleniyor...', 'info');
        window.__gvJoinAsSpectator = false;
        const rid = String(1000 + Math.floor(Math.random() * 9000));
        return GV.joinRoom(rid);
      };
      GV.quickMatch.__gvLobbyPatch = true;
      GV.quickMatch.__gvOriginal = origQm;
    }
  }

  function boot() {
    hook();
    // Her sayfada lobi soketi kur: genel sohbet (okuma/yazma) ve gerçek
    // zamanlı oda listesi ana sayfada da çalışsın — önceden soket yalnızca
    // lobi sayfasındayken açılıyordu, bu yüzden genel sohbete yazılamıyordu.
    const lobby = document.getElementById('pg-lobby');
    subscribe((lobby && lobby.classList.contains('active')) ? gameFromDom() : (gameFromDom() || 'chess'));
  }

  setInterval(hook, 400);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
