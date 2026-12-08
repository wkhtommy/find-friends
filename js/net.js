'use strict';
/* =========================================================
 * 找朋友 — 網上多人（PeerJS / WebRTC 點對點）
 * 開房嗰部機做主機：行晒成個遊戲（發牌、AI、計分），
 * 其他人連入嚟，每人只會收到自己嘅手牌同公開資訊。
 * ========================================================= */
const NET = {
  mode: 'local',            // 'local' | 'host' | 'client'
  peer: null, code: null, name: '',
  // 主機
  seatConn: [null, null, null, null, null], lobbyNames: [null, null, null, null, null],
  started: false, speed: 750, lastSeen: new Map(), queued: false, hostSeat: 0,
  // 客人
  hostConn: null, seat: null, hostSeen: 0, lost: false, inGame: false, welcomeTimer: null
};
const PEER_PREFIX = 'zhaopengyou-hk-';
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function newCode() { let s = ''; for (let i = 0; i < 4; i++) s += CODE_CHARS[rand(CODE_CHARS.length)]; return s; }
function netSend(conn, msg) { try { if (conn && conn.open) conn.send(msg); } catch (e) { /* 斷咗線就算 */ } }
function isRemote(p) { return NET.mode === 'host' && !!(G.players[p] && G.players[p].remote); }
function netSendSeat(p, msg) { if (NET.mode === 'host') netSend(NET.seatConn[p], msg); }
function netBroadcast(msg) { if (NET.mode === 'host') NET.seatConn.forEach(c => c && netSend(c, msg)); }
function roomLink() {
  if (location.protocol === 'file:') return null;
  return location.origin + location.pathname + '?room=' + NET.code;
}
function peerReady() {
  if (typeof Peer === 'undefined') {
    netFail({ k: 'net.peerFail' });
    return false;
  }
  return true;
}

// 熄晒所有連線，返去本機模式
function netReset() {
  if (NET.mode === 'host') netBroadcast({ t: 'closed' });
  NET.lost = true;   // 等啲 close 事件唔好彈「斷線」
  const peer = NET.peer;
  setTimeout(() => { try { if (peer) peer.destroy(); } catch (e) { /* */ } }, 300);
  clearTimeout(NET.welcomeTimer);
  Object.assign(NET, {
    mode: 'local', peer: null, code: null, seatConn: [null, null, null, null, null],
    lobbyNames: [null, null, null, null, null], started: false, lastSeen: new Map(), queued: false, hostSeat: 0,
    hostConn: null, seat: null, hostSeen: 0, inGame: false
  });
}

// e：錯誤訊息 {k, a}
function netFail(e) {
  const wasClient = NET.mode === 'client';
  const name = NET.name, code = NET.code;
  netReset();
  G.phase = 'setup';
  showNetFail(e, wasClient && code ? { name, code } : null);
}
function showNetFail(e, retry) {
  showModal(`<h2>${t('net.problem')}</h2><p>${tx(e)}</p>
    <div class="btnrow">${retry ? `<button id="nRetry">${t('btn.retry')}</button>` : ''}<button id="nBack" class="sec">${t('btn.back')}</button></div>`, () => showNetFail(e, retry));
  $('#nBack').onclick = () => showSetup();
  const r = $('#nRetry'); if (r) r.onclick = () => clientJoin(retry.name, retry.code);
}

/* ================= 主機 ================= */
function hostOpen(name, speed, tries = 0) {
  if (!peerReady()) return;
  netReset();
  NET.mode = 'host'; NET.lost = false; NET.name = name; NET.speed = speed;
  NET.lobbyNames[0] = name;
  NET.code = newCode();
  G.phase = 'lobby';
  showModal(`<h2>${t('net.opening')}</h2><p class="dim">${t('net.signal')}</p>`);
  const peer = new Peer(PEER_PREFIX + NET.code);
  NET.peer = peer;
  peer.on('open', () => { if (NET.peer === peer) showHostLobby(); });
  peer.on('connection', conn => { if (NET.peer === peer) hostAccept(conn); });
  peer.on('disconnected', () => { if (NET.peer === peer && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* */ } } });
  peer.on('error', err => {
    if (NET.peer !== peer) return;
    if (err.type === 'unavailable-id' && tries < 5) { hostOpen(name, speed, tries + 1); return; }
    if (err.type === 'peer-unavailable' || err.type === 'network' && NET.started) return;
    if (!NET.started) netFail({ k: 'net.openFail', a: { e: String(err.type) } });
  });
}

function hostAccept(conn) {
  conn.on('open', () => NET.lastSeen.set(conn, Date.now()));
  conn.on('data', d => hostRecv(conn, d));
  conn.on('close', () => hostDrop(conn));
  conn.on('error', () => hostDrop(conn));
}

function hostRecv(conn, d) {
  if (NET.mode !== 'host') return;
  NET.lastSeen.set(conn, Date.now());
  if (!d || typeof d !== 'object') return;
  if (d.t === 'ping') { netSend(conn, { t: 'pong' }); return; }
  if (d.t === 'pong') return;
  if (d.t === 'hello') { hostHello(conn, d); return; }
  const seat = NET.seatConn.indexOf(conn);
  if (seat < 0 || !NET.started || d.t !== 'act' || !d.a || typeof d.a !== 'object') return;
  hostAct(seat, d.a);
}

function uniqueName(name, skip) {
  const taken = n => (NET.started ? G.players.map(p => p.name) : NET.lobbyNames).some((x, i) => i !== skip && x === n);
  if (!taken(name)) return name;
  for (let k = 2; ; k++) { const n = name.slice(0, 6) + k; if (!taken(n)) return n; }
}

function hostHello(conn, d) {
  let name = String(d.name || '').trim().slice(0, 8) || t('player.x');
  if (!NET.started) {
    if (NET.seatConn.includes(conn)) return;
    const free = [1, 2, 3, 4].find(i => !NET.seatConn[i]);
    if (free == null) { netSend(conn, { t: 'reject', e: { k: 'net.full' } }); setTimeout(() => conn.close(), 800); return; }
    name = uniqueName(name, -1);
    NET.seatConn[free] = conn; NET.lobbyNames[free] = name;
    netSend(conn, { t: 'welcome', seat: free, code: NET.code });
    lobbyBroadcast();
    if (G.phase === 'lobby') showHostLobby();
    return;
  }
  // 遊戲進行中：先搵返同名嘅位（斷線重入），再搵斷咗線嘅位，再頂替電腦
  const P = G.players;
  const H = NET.hostSeat;
  let s = P.findIndex((pl, i) => i !== H && (pl.away || pl.remote) && pl.name === name);
  if (s < 0) s = P.findIndex((pl, i) => i !== H && pl.away);
  if (s < 0) s = P.findIndex((pl, i) => i !== H && !pl.human);
  if (s < 0) { netSend(conn, { t: 'reject', e: { k: 'net.fullGame' } }); setTimeout(() => conn.close(), 800); return; }
  const old = NET.seatConn[s];
  if (old && old !== conn) { NET.seatConn[s] = null; try { old.close(); } catch (e) { /* */ } }
  const pl = P[s];
  if (pl.ai != null || pl.name !== name) pl.name = uniqueName(name, s);
  pl.ai = null;
  pl.human = true; pl.remote = true; pl.away = false;
  NET.seatConn[s] = conn;
  G.humanCount = P.filter(x => x.human).length;
  netSend(conn, { t: 'welcome', seat: s, code: NET.code });
  netSend(conn, { t: 'logAll', list: G.log });
  if (histOn()) netSend(conn, { t: 'histAll', list: G.history });
  log('log.joined', { p: { p: s }, n: s + 1 });
  toastAll({ k: 'toast.joined', a: { p: { p: s } } });
  render();
}

function hostDrop(conn) {
  NET.lastSeen.delete(conn);
  if (NET.mode !== 'host') return;
  const seat = NET.seatConn.indexOf(conn);
  if (seat < 0) return;
  NET.seatConn[seat] = null;
  if (!NET.started) {
    NET.lobbyNames[seat] = null;
    lobbyBroadcast();
    if (G.phase === 'lobby') showHostLobby();
    return;
  }
  const pl = G.players[seat];
  pl.human = false; pl.remote = false; pl.away = true;
  G.humanCount = G.players.filter(x => x.human).length;
  log('log.dropped', { p: { p: seat } });
  toastAll({ k: 'toast.dropped', a: { p: { p: seat } } });
  if (G.awaiting === seat) { G.awaiting = null; step(); } else render();
}

function lobbyBroadcast() { netBroadcast({ t: 'lobby', names: NET.lobbyNames }); }

function seatListHTML(names, mySeat) {
  return [0, 1, 2, 3, 4].map(i => {
    const n = names[i];
    const who = n ? `👤 ${esc(n)}${i === 0 ? t('net.host') : ''}${i === mySeat ? ` <b class="win">${t('net.you')}</b>` : ''}`
      : `<span class="dim">${t('net.empty', { ai: esc(t('ai.' + i)) })}</span>`;
    return `<div class="frow seatrow">${i + 1}. ${who}</div>`;
  }).join('');
}

function showHostLobby() {
  G.phase = 'lobby';
  const link = roomLink();
  const n = NET.lobbyNames.filter(Boolean).length;
  showModal(`<h2>${t('net.room')}</h2>
    <p>${t('net.code')} <span class="roomcode">${NET.code}</span></p>
    ${link ? `<div class="frow">${t('net.invite')} <input id="hLink" class="linkbox" readonly value="${esc(link)}"><button id="hCopy" class="sec">${t('btn.copy')}</button></div>`
      : `<p class="err">${t('net.fileWarn')}</p>`}
    <p class="dim">${t('net.lobbyTip')}</p>
    ${seatListHTML(NET.lobbyNames, 0)}
    <div class="frow">${t('setup.speed')} <select id="hSpd"><option value="350">${t('spd.fast')}</option><option value="750">${t('spd.mid')}</option><option value="1300">${t('spd.slow')}</option></select></div>
    <div class="frow"><label class="chk"><input type="checkbox" id="hHist"${NET.hist !== false ? ' checked' : ''}> ${t('setup.hist')}</label></div>
    <div class="btnrow"><button id="hClose" class="sec">${t('net.close')}</button><button id="hGo">${t('net.start', { n })}</button></div>`, showHostLobby);
  const spd = $('#hSpd'); spd.value = String(NET.speed); spd.onchange = () => { NET.speed = +spd.value; };
  $('#hHist').onchange = e => { NET.hist = e.target.checked; };
  const cp = $('#hCopy');
  if (cp) cp.onclick = () => {
    const box = $('#hLink'); box.select();
    (navigator.clipboard ? navigator.clipboard.writeText(box.value) : Promise.reject()).then(
      () => toast(t('toast.copied')), () => { document.execCommand('copy'); toast(t('toast.copied')); });
  };
  $('#hClose').onclick = () => showSetup('host');
  $('#hGo').onclick = hostStart;
}

// 開始：真人隨機分配座位（唔會因為入房次序而永遠坐喺邊個嘅下家）
function hostStart() {
  NET.started = true;
  const people = [{ name: NET.name, conn: null }];
  for (let i = 1; i < 5; i++) if (NET.seatConn[i]) people.push({ name: NET.lobbyNames[i], conn: NET.seatConn[i] });
  const seats = shuffle([0, 1, 2, 3, 4]);
  const players = [0, 1, 2, 3, 4].map(i => ({ name: '', ai: i, human: false }));
  const conns = [null, null, null, null, null];
  people.forEach((pp, k) => {
    const s = seats[k];
    players[s] = pp.conn ? { name: pp.name, human: true, remote: true } : { name: pp.name, human: true };
    if (pp.conn) conns[s] = pp.conn; else NET.hostSeat = s;
  });
  NET.seatConn = conns;
  NET.seatConn.forEach((c, s) => c && netSend(c, { t: 'welcome', seat: s, code: NET.code }));
  newMatch({ speed: NET.speed, history: NET.hist !== false, players });
  log('log.seats', { list: [0, 1, 2, 3, 4].map(p => ({ p })) });
}

// 狀態有變就喺同一輪事件完咗之後一次過send俾每個客人（佢自己嗰份）
function netQueue() {
  if (NET.mode !== 'host' || NET.queued || !NET.started) return;
  NET.queued = true;
  Promise.resolve().then(() => {
    NET.queued = false;
    if (NET.mode !== 'host' || !G.players.length) return;
    NET.seatConn.forEach((c, s) => { if (c) netSend(c, { t: 'state', v: viewFor(s) }); });
  });
}

/* ================= 客人 ================= */
function clientJoin(name, code) {
  if (!peerReady()) return;
  netReset();
  code = String(code || '').trim().toUpperCase();
  NET.mode = 'client'; NET.lost = false; NET.name = name; NET.code = code;
  G.phase = 'lobby'; G.players = []; G.handNo = 0; G.history = []; G.lastTrick = null; G.histOn = undefined;
  showModal(`<h2>${t('net.joining', { c: esc(code) })}</h2><p class="dim">${t('net.connHost')}</p><div class="btnrow"><button id="nBack" class="sec">${t('btn.cancel')}</button></div>`);
  $('#nBack').onclick = () => showSetup('join');
  const peer = new Peer();
  NET.peer = peer;
  NET.welcomeTimer = setTimeout(() => { if (NET.peer === peer && NET.seat == null) netFail({ k: 'net.timeout', a: { c: code } }); }, 20000);
  peer.on('open', () => {
    if (NET.peer !== peer) return;
    const conn = peer.connect(PEER_PREFIX + code, { reliable: true, serialization: 'json' });
    NET.hostConn = conn;
    conn.on('open', () => { NET.hostSeen = Date.now(); netSend(conn, { t: 'hello', name }); });
    conn.on('data', d => { if (NET.hostConn === conn) clientRecv(d); });
    conn.on('close', () => { if (NET.hostConn === conn) clientLost(); });
    conn.on('error', () => { if (NET.hostConn === conn) clientLost(); });
  });
  peer.on('disconnected', () => { if (NET.peer === peer && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* */ } } });
  peer.on('error', err => {
    if (NET.peer !== peer || NET.lost) return;
    if (err.type === 'peer-unavailable') netFail({ k: 'net.noRoom', a: { c: code } });
    else if (NET.seat == null) netFail({ k: 'net.err', a: { e: String(err.type) } });
  });
}

function clientRecv(d) {
  if (NET.mode !== 'client' || !d || typeof d !== 'object') return;
  NET.hostSeen = Date.now();
  switch (d.t) {
    case 'ping': netSend(NET.hostConn, { t: 'pong' }); break;
    case 'welcome':
      NET.seat = d.seat; clearTimeout(NET.welcomeTimer);
      try { localStorage.setItem('zpy_net', JSON.stringify({ name: NET.name, code: NET.code })); } catch (e) { /* */ }
      if (!NET.inGame) showClientLobby();
      break;
    case 'lobby': NET.lobbyNames = d.names; if (!NET.inGame && NET.seat != null) showClientLobby(); break;
    case 'logAll': G.log = (d.list || []).slice(-400); renderLog(); break;
    case 'log': if (d.e) addLog(d.e); break;
    case 'histAll': G.history = d.list || []; break;
    case 'hist': if (d.h) { G.history.push(d.h); render(); } break;
    case 'toast': if (d.e) toast(d.e); break;
    case 'err': G.msg = d.e || ''; renderActions(); break;
    case 'state':
      if (!NET.inGame) { NET.inGame = true; hideModal(); }
      NET.seat = d.v.seat;
      applyView(d.v);
      break;
    case 'reject': netFail(d.e); break;
    case 'closed': netFail({ k: 'net.closed' }); break;
  }
}

function clientLost() {
  if (NET.mode !== 'client' || NET.lost) return;
  NET.lost = true;
  showClientLost(NET.name, NET.code);
}
function showClientLost(name, code) {
  showModal(`<h2>${t('net.lostT')}</h2><p>${t('net.lostB')}</p>
    <div class="btnrow"><button id="nBack" class="sec">${t('btn.back')}</button><button id="nRetry">${t('btn.reconnect')}</button></div>`, () => showClientLost(name, code));
  $('#nRetry').onclick = () => clientJoin(name, code);
  $('#nBack').onclick = () => showSetup('join');
}

function showClientLobby() {
  G.phase = 'lobby';
  showModal(`<h2>${t('net.roomT', { c: esc(NET.code) })}</h2>
    ${seatListHTML(NET.lobbyNames, NET.seat)}
    <p class="dim">${t('net.waitStart')}</p>
    <div class="btnrow"><button id="nBack" class="sec">${t('btn.leave')}</button></div>`, showClientLobby);
  $('#nBack').onclick = () => showSetup('join');
}

// 主機傳嚟嘅畫面資料 → 放入 G，然後用同一套畫面程式畫出嚟
function applyView(v) {
  if (v.handNo !== G.handNo) {
    G.notes = [0, 1, 2, 3, 4].map(() => [0, 1, 2, 3, 4].map(() => new Set()));
    G.sel = new Set(); G.preparedSeq = null;
  }
  Object.assign(G, {
    phase: v.phase, handNo: v.handNo, dealer: v.dealer, ctx: v.ctx, bidLevel: v.bidLevel, trumpDecided: v.trumpDecided,
    bid: v.bid, friend: v.friend, team: v.team, trick: v.trick, lastTrick: v.lastTrick, turn: v.turn, awaiting: v.awaiting,
    dealIdx: v.dealIdx, kitty: v.kitty, endData: v.endData, tricks: v.tricks || [], nextDealer: v.nextDealer, matchOver: v.matchOver, histOn: v.histOn,
    sugg: v.sugg, friendSug: v.friendSug, viewer: v.seat, hotseat: false
  });
  G.kittyNew = v.kittyNew ? new Set(v.kittyNew) : null;
  G.finalDeadline = v.finalLeft == null ? null : Date.now() + v.finalLeft;
  G.players = v.players.map((pl, i) => ({ ...pl, hand: i === v.seat ? v.hand : new Array(pl.n).fill(null) }));
  G.humanCount = G.players.filter(p => p.human).length;
  const ids = new Set(v.hand.map(c => c.id));
  G.sel = new Set([...G.sel].filter(id => ids.has(id)));

  const mine = G.awaiting === G.viewer;
  if (mine && G.preparedSeq !== v.seq) {
    G.preparedSeq = v.seq; G.sel = new Set(); G.msg = '';
    prepareHumanTurn(G.viewer);
    if (G.phase === 'friend') showFriendDialog();
  } else if (!mine) {
    clearHints();
    if ($('#fOk')) hideModal();
  }
  if (G.phase === 'handEnd') {
    if (!G.endShown) { G.endShown = true; showEndModal(); }
  } else {
    if (G.endShown && ($('#mNext') || $('#mWait'))) hideModal();
    G.endShown = false;
  }
  render();
}

/* ================= 心跳（偵測斷線） ================= */
setInterval(() => {
  const now = Date.now();
  if (NET.mode === 'host') {
    NET.seatConn.forEach(c => {
      if (!c) return;
      netSend(c, { t: 'ping' });
      if (now - (NET.lastSeen.get(c) || now) > 45000) { try { c.close(); } catch (e) { /* */ } hostDrop(c); }
    });
  } else if (NET.mode === 'client' && NET.hostConn && NET.seat != null && !NET.lost) {
    netSend(NET.hostConn, { t: 'ping' });
    if (now - NET.hostSeen > 45000) clientLost();
  }
}, 4000);
// 客人：發完牌之後嘅倒數要自己更新
setInterval(() => {
  if (NET.mode === 'client' && G.phase === 'dealing' && G.finalDeadline != null) renderActions();
}, 250);
