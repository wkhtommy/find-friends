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
const AI_NAMES = ['電腦甲', '電腦乙', '電腦丙', '電腦丁', '電腦戊'];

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
    netFail('載入唔到網上連線元件（PeerJS）。請檢查部機有冇上到網，再重新整理網頁。');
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

function netFail(text) {
  const wasClient = NET.mode === 'client';
  const name = NET.name, code = NET.code;
  netReset();
  G.phase = 'setup';
  showModal(`<h2>連線問題</h2><p>${esc(text)}</p>
    <div class="btnrow">${wasClient && code ? '<button id="nRetry">再試一次</button>' : ''}<button id="nBack" class="sec">返主畫面</button></div>`);
  $('#nBack').onclick = () => showSetup();
  const r = $('#nRetry'); if (r) r.onclick = () => clientJoin(name, code);
}

/* ================= 主機 ================= */
function hostOpen(name, speed, tries = 0) {
  if (!peerReady()) return;
  netReset();
  NET.mode = 'host'; NET.lost = false; NET.name = name; NET.speed = speed;
  NET.lobbyNames[0] = name;
  NET.code = newCode();
  G.phase = 'lobby';
  showModal(`<h2>開緊房…</h2><p class="dim">連緊配對伺服器</p>`);
  const peer = new Peer(PEER_PREFIX + NET.code);
  NET.peer = peer;
  peer.on('open', () => { if (NET.peer === peer) showHostLobby(); });
  peer.on('connection', conn => { if (NET.peer === peer) hostAccept(conn); });
  peer.on('disconnected', () => { if (NET.peer === peer && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* */ } } });
  peer.on('error', err => {
    if (NET.peer !== peer) return;
    if (err.type === 'unavailable-id' && tries < 5) { hostOpen(name, speed, tries + 1); return; }
    if (err.type === 'peer-unavailable' || err.type === 'network' && NET.started) return;
    if (!NET.started) netFail('開唔到房（' + err.type + '）。請檢查網絡再試。');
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
  let name = String(d.name || '').trim().slice(0, 8) || '玩家';
  if (!NET.started) {
    if (NET.seatConn.includes(conn)) return;
    const free = [1, 2, 3, 4].find(i => !NET.seatConn[i]);
    if (free == null) { netSend(conn, { t: 'reject', text: '房間已經滿咗（5 個位都有人）' }); setTimeout(() => conn.close(), 800); return; }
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
  if (s < 0) { netSend(conn, { t: 'reject', text: '遊戲已經開始，而且 5 個位都有真人' }); setTimeout(() => conn.close(), 800); return; }
  const old = NET.seatConn[s];
  if (old && old !== conn) { NET.seatConn[s] = null; try { old.close(); } catch (e) { /* */ } }
  const pl = P[s];
  if (pl.name !== name) pl.name = uniqueName(name, s);
  pl.human = true; pl.remote = true; pl.away = false;
  NET.seatConn[s] = conn;
  G.humanCount = P.filter(x => x.human).length;
  netSend(conn, { t: 'welcome', seat: s, code: NET.code });
  netSend(conn, { t: 'logAll', list: G.log });
  log(`📶 ${nm(s)} 入咗嚟坐第 ${s + 1} 位`);
  toastAll(`${pl.name} 入咗房`);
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
  log(`📴 ${nm(seat)} 斷咗線，電腦暫時代打（用同一個名再入房就接得返）`);
  toastAll(`${pl.name} 斷咗線，電腦代打`);
  if (G.awaiting === seat) { G.awaiting = null; step(); } else render();
}

function lobbyBroadcast() { netBroadcast({ t: 'lobby', names: NET.lobbyNames }); }

function seatListHTML(names, mySeat) {
  return [0, 1, 2, 3, 4].map(i => {
    const n = names[i];
    const who = n ? `👤 ${esc(n)}${i === 0 ? '（主機）' : ''}${i === mySeat ? ' <b class="win">← 你</b>' : ''}`
      : `<span class="dim">🤖 ${AI_NAMES[i]}（空位，等緊人入…）</span>`;
    return `<div class="frow seatrow">${i + 1}. ${who}</div>`;
  }).join('');
}

function showHostLobby() {
  G.phase = 'lobby';
  const link = roomLink();
  const n = NET.lobbyNames.filter(Boolean).length;
  showModal(`<h2>網上房間</h2>
    <p>房間碼：<span class="roomcode">${NET.code}</span></p>
    ${link ? `<div class="frow">叫朋友打開：<input id="hLink" class="linkbox" readonly value="${esc(link)}"><button id="hCopy" class="sec">複製</button></div>`
      : '<p class="err">⚠ 而家係用檔案（file://）開，朋友入唔到。要放上網（例如 GitHub Pages）先得。</p>'}
    <p class="dim">朋友打開同一個網址 → 揀「加入房間」→ 輸入房間碼。冇人坐嘅位由電腦玩；遊戲開始之後都可以入嚟頂替電腦。開始嗰陣會<b>隨機分座位</b>。</p>
    ${seatListHTML(NET.lobbyNames, 0)}
    <div class="frow">電腦速度：<select id="hSpd"><option value="350">快</option><option value="750">中</option><option value="1300">慢</option></select></div>
    <div class="btnrow"><button id="hClose" class="sec">散房</button><button id="hGo">開始遊戲（${n} 個真人）</button></div>`);
  const spd = $('#hSpd'); spd.value = String(NET.speed); spd.onchange = () => { NET.speed = +spd.value; };
  const cp = $('#hCopy');
  if (cp) cp.onclick = () => {
    const box = $('#hLink'); box.select();
    (navigator.clipboard ? navigator.clipboard.writeText(box.value) : Promise.reject()).then(
      () => toast('已複製連結'), () => { document.execCommand('copy'); toast('已複製連結'); });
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
  const players = [0, 1, 2, 3, 4].map(i => ({ name: AI_NAMES[i], human: false }));
  const conns = [null, null, null, null, null];
  people.forEach((pp, k) => {
    const s = seats[k];
    players[s] = pp.conn ? { name: pp.name, human: true, remote: true } : { name: pp.name, human: true };
    if (pp.conn) conns[s] = pp.conn; else NET.hostSeat = s;
  });
  NET.seatConn = conns;
  NET.seatConn.forEach((c, s) => c && netSend(c, { t: 'welcome', seat: s, code: NET.code }));
  newMatch({ speed: NET.speed, players });
  log(`座位隨機編排：${players.map((pl, i) => `${i + 1}. ${esc(pl.name)}`).join('　')}`);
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
  G.phase = 'lobby'; G.players = []; G.handNo = 0;
  showModal(`<h2>入緊房 ${esc(code)}…</h2><p class="dim">連緊主機</p><div class="btnrow"><button id="nBack" class="sec">取消</button></div>`);
  $('#nBack').onclick = () => showSetup('join');
  const peer = new Peer();
  NET.peer = peer;
  NET.welcomeTimer = setTimeout(() => { if (NET.peer === peer && NET.seat == null) netFail(`連唔到房間 ${code}（超時）。檢查下房間碼，或者主機係咪仲開住網頁。`); }, 20000);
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
    if (err.type === 'peer-unavailable') netFail(`搵唔到房間 ${code}。檢查下房間碼啱唔啱，或者主機係咪仲開住網頁。`);
    else if (NET.seat == null) netFail('連線出錯（' + err.type + '）。');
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
    case 'logAll': G.log = []; $('#log').innerHTML = ''; (d.list || []).forEach(h => log(h)); break;
    case 'log': log(d.html); break;
    case 'toast': toast(d.text); break;
    case 'err': G.msg = d.text; renderActions(); break;
    case 'state':
      if (!NET.inGame) { NET.inGame = true; hideModal(); }
      NET.seat = d.v.seat;
      applyView(d.v);
      break;
    case 'reject': netFail(d.text); break;
    case 'closed': netFail('主機已經散咗房。'); break;
  }
}

function clientLost() {
  if (NET.mode !== 'client' || NET.lost) return;
  NET.lost = true;
  const name = NET.name, code = NET.code;
  showModal(`<h2>同主機斷咗線</h2><p>可能係網絡唔穩定，或者主機閂咗網頁。重新連線之後會坐返同一個位（斷線期間電腦會幫你打）。</p>
    <div class="btnrow"><button id="nBack" class="sec">返主畫面</button><button id="nRetry">重新連線</button></div>`);
  $('#nRetry').onclick = () => clientJoin(name, code);
  $('#nBack').onclick = () => showSetup('join');
}

function showClientLobby() {
  G.phase = 'lobby';
  showModal(`<h2>房間 ${esc(NET.code)}</h2>
    ${seatListHTML(NET.lobbyNames, NET.seat)}
    <p class="dim">等緊主機開始遊戲…（開始嗰陣會隨機分座位）</p>
    <div class="btnrow"><button id="nBack" class="sec">離開</button></div>`);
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
    dealIdx: v.dealIdx, kitty: v.kitty, endHtml: v.endHtml, nextDealer: v.nextDealer, matchOver: v.matchOver,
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
