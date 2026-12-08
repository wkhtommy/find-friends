'use strict';
/* =========================================================
 * 找朋友 — 遊戲流程同畫面
 * ========================================================= */
const G = {
  token: 0, players: [], log: [], phase: 'setup', sel: new Set(), viewer: 0, humanCount: 1,
  friend: { card: null, n: 1, seen: 0, player: null, resolved: false },
  trick: { plays: [], lead: null }, ctx: { trumpSuit: null, level: 2 }, kitty: [], team: [],
  played: new Map(), voids: [], handNo: 0, dealer: null, cfg: null, history: []
};
const $ = s => document.querySelector(s);
const rand = n => Math.floor(Math.random() * n);
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
// 電腦玩家冇固定名，用而家語言顯示
const nm = p => { const pl = G.players[p]; return pl.ai != null ? esc(t('ai.' + pl.ai)) : esc(pl.name); };
const rel = p => (p - G.viewer + 5) % 5;
const cardHTML = c => `<span class="${isRed(c) ? 'r' : 'b'}">${cardName(c)}</span>`;
const cardsHTML = cs => cs.map(cardHTML).join(' ');
const delay = () => (G.cfg ? G.cfg.speed : 700);

// 記錄用結構化格式 {k, a}：每部機用自己嘅語言顯示，轉語言時可以重畫
function log(k, a) {
  const e = { k, a };
  addLog(e);
  if (NET.mode === 'host') netBroadcast({ t: 'log', e });
}
function addLog(e) {
  G.log.push(e);
  if (G.log.length > 400) G.log.shift();
  const el = $('#log');
  const d = document.createElement('div'); d.className = 'ln'; d.innerHTML = tx(e);
  el.appendChild(d);
  while (el.children.length > 400) el.removeChild(el.firstChild);
  el.scrollTop = el.scrollHeight;
}
function renderLog() {
  const el = $('#log');
  el.innerHTML = G.log.map(e => `<div class="ln">${tx(e)}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}
// x：文字或者 {k, a}
function toast(x) {
  const el = $('#toast'); el.textContent = typeof x === 'string' ? x : plainText(tx(x)); el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2200);
}
function toastAll(e) { toast(e); netBroadcast({ t: 'toast', e }); }
function toastSeat(p, e) {
  if (isRemote(p)) netSendSeat(p, { t: 'toast', e });
  else if (G.players[p].human) toast(e);
}

/* ================= 開局 ================= */
function newMatch(cfg) {
  G.token++;
  G.cfg = cfg;
  G.players = cfg.players.map(pl => ({ name: pl.name, ai: pl.ai != null ? pl.ai : null, human: pl.human, remote: !!pl.remote, away: !!pl.away, level: 2, hand: [], points: 0 }));
  G.humanCount = G.players.filter(p => p.human).length;
  G.hotseat = NET.mode === 'local' && G.humanCount > 1;   // 多人輪流用同一部機
  G.viewer = NET.mode === 'host' ? NET.hostSeat : Math.max(0, G.players.findIndex(p => p.human));
  G.dealer = null; G.handNo = 0; G.log = []; G.history = []; G.lastTrick = null; G.matchOver = false; G.stepSeq = 0; $('#log').innerHTML = '';
  if (NET.mode === 'host') { netBroadcast({ t: 'logAll', list: [] }); netBroadcast({ t: 'histAll', list: [] }); }
  hideModal();
  log('log.newMatch');
  startHand();
}

function startHand() {
  G.handNo++;
  const deck = shuffle(makeDecks(3));
  const live = !G.hotseat;   // 每人睇自己部機：發牌時搶亮
  const start = G.dealer === null ? rand(5) : G.dealer;
  G.players.forEach((pl, i) => { pl.hand = live ? [] : deck.slice(i * 31, (i + 1) * 31); pl.points = 0; });
  G.deck = deck; G.dealIdx = 0; G.dealStart = start; G.pendingAI = [false, false, false, false, false];
  G.finalDeadline = null; G.fastDeal = false;
  G.kitty = deck.slice(155);
  G.bidLevel = G.dealer === null ? 2 : G.players[G.dealer].level;
  G.ctx = { trumpSuit: null, level: G.bidLevel };
  G.trumpDecided = false;
  G.bid = null; G.bidPasses = 0;
  G.friend = { card: null, n: 1, seen: 0, player: null, resolved: false };
  G.team = []; G.trick = { leader: null, plays: [], lead: null };
  G.played = new Map(); G.voids = [0, 1, 2, 3, 4].map(() => new Set()); G.shown = [0, 1, 2, 3, 4].map(() => new Set()); G.susp = [0, 0, 0, 0, 0];
  G.notes = [0, 1, 2, 3, 4].map(() => [0, 1, 2, 3, 4].map(() => new Set()));
  G.must = new Set(); G.dimSuit = null; G.autoSel = false;
  G.kittyNew = null; G.sel = new Set(); G.msg = ''; G.tricks = []; G.sugg = null; G.friendSug = null; G.endShown = false;
  G.dealT0 = Date.now();
  log('log.hand', { n: G.handNo, who: G.dealer === null ? { k: 'log.firstDealer' } : { k: 'log.dealerIs', a: { p: { p: G.dealer } } }, lv: { lv: G.bidLevel } });
  if (live) {
    G.phase = 'dealing'; G.turn = null; G.awaiting = null;
    dealTick();
    return;
  }
  G.phase = 'bidding';
  G.turn = start;
  step();
}

/* ================= 發牌搶亮 ================= */
function dealMs() { return G.fastDeal ? 0 : Math.max(25, Math.round(delay() / 13)); }
function dealTick() {
  const tok = G.token;
  if (G.phase !== 'dealing') return;
  if (G.dealIdx < 155) {
    // 按時間計應該發到第幾張（網頁喺背景時計時器會慢，咁就一次補返幾張）；快速模式一次過發晒
    const due = G.fastDeal ? 155 : Math.min(155, Math.max(G.dealIdx + 1, Math.floor((Date.now() - G.dealT0) / dealMs()) + 1));
    while (G.dealIdx < due) {
      const p = (G.dealStart + G.dealIdx) % 5;
      G.players[p].hand.push(G.deck[G.dealIdx++]);
      if (!G.players[p].human) aiConsiderBid(p, false);
    }
    render();
    setTimeout(() => { if (tok === G.token) dealTick(); }, dealMs());
    return;
  }
  if (G.finalDeadline === null) {
    // 發完牌：仲有幾秒可以亮主／反主
    G.finalDeadline = Date.now() + 4000;
    for (let p = 0; p < 5; p++) if (!G.players[p].human) aiConsiderBid(p, true);
    render();
  }
  if (Date.now() >= G.finalDeadline) { G.phase = 'bidding'; finishBidding(); return; }
  renderActions();
  setTimeout(() => { if (tok === G.token) dealTick(); }, 200);
}
// 電腦決定亮主之後要有反應時間，期間如果有人亮咗更大就取消
function aiConsiderBid(p, final) {
  if (G.pendingAI[p] || !AI.bidLive(G, p, final)) return;
  G.pendingAI[p] = true;
  const tok = G.token;
  setTimeout(() => {
    if (tok !== G.token || G.phase !== 'dealing') return;
    G.pendingAI[p] = false;
    const o = AI.bidLive(G, p, final || G.dealIdx >= 155);
    if (o) placeBid(p, o);
  }, 500 + Math.random() * 1300);
}
function placeBid(p, o) {
  if (G.phase !== 'dealing') return;
  if (G.bid && o.strength <= G.bid.strength) return;
  const over = G.bid && G.bid.player !== p;
  G.bid = { ...o, player: p };
  const msg = { k: over ? 'log.over' : 'log.bid', a: { p: { p }, b: { bid: o, l: G.bidLevel } } };
  log(msg.k, msg.a);
  if (NET.mode === 'host') toastAll(msg); else if (!G.players[p].human) toast(msg);
  // 發完牌之後有人亮：延長少少時間俾其他人反
  if (G.finalDeadline !== null) {
    G.finalDeadline = Math.max(G.finalDeadline, Date.now() + 3000);
    for (let q = 0; q < 5; q++) if (q !== p && !G.players[q].human) aiConsiderBid(q, true);
  }
  render();
}

/* ================= 流程控制 ================= */
function step() {
  const p = G.turn;
  G.stepSeq = (G.stepSeq || 0) + 1;
  G.sugg = null; G.friendSug = null;
  if (p == null) { G.awaiting = null; render(); return; }
  if (isRemote(p)) {
    // 網上玩家：等佢部機傳返動作；先幫佢預備提示
    G.awaiting = p;
    if (G.phase === 'play' || G.phase === 'kitty') G.sugg = suggestIds(p);
    if (G.phase === 'friend') G.friendSug = AI.callFriend(G, p);
    render();
    return;
  }
  if (G.players[p].human) {
    if (G.hotseat && G.viewer !== p) { G.awaiting = null; render(); showHandoff(p); return; }
    G.viewer = p; G.awaiting = p; prepareHumanTurn(p); render();
    if (G.phase === 'friend') showFriendDialog();
    return;
  }
  G.awaiting = null; render();
  const tok = G.token;
  const d = G.phase === 'bidding' ? delay() * 0.6 : delay();
  setTimeout(() => { if (tok === G.token) aiAct(p); }, d);
}
function aiAct(p) {
  switch (G.phase) {
    case 'bidding': doBid(p, AI.bid(G, p)); break;
    case 'kitty': doDiscard(p, AI.discard(G, p)); break;
    case 'friend': doCallFriend(p, AI.callFriend(G, p)); break;
    case 'play': doPlay(p, AI.play(G, p)); break;
  }
}

function doBid(p, opt) {
  if (opt) {
    G.bid = { ...opt, player: p };
    G.bidPasses = 0;
    log('log.bid', { p: { p }, b: { bid: opt, l: G.bidLevel } });
  } else {
    G.bidPasses++;
  }
  const done = G.bid ? G.bidPasses >= 4 : G.bidPasses >= 5;
  if (done) { finishBidding(); return; }
  G.turn = (p + 1) % 5;
  step();
}
function finishBidding() {
  if (!G.bid) {
    log('log.noBid');
    toastAll({ k: 'log.noBid' });
    G.handNo--;
    const tok = G.token;
    G.turn = null; render();
    setTimeout(() => { if (tok === G.token) startHand(); }, 1200);
    return;
  }
  if (G.dealer === null) G.dealer = G.bid.player;
  G.ctx = { trumpSuit: G.bid.suit, level: G.players[G.dealer].level };
  G.trumpDecided = true;
  log('log.trump', { tr: { tr: G.ctx.trumpSuit }, p: { p: G.dealer } });
  const d = G.players[G.dealer];
  G.kittyNew = new Set(G.kitty.map(c => c.id));
  d.hand.push(...G.kitty);
  G.kitty = [];
  G.phase = 'kitty';
  G.turn = G.dealer;
  G.sel = new Set();
  step();
}
function doDiscard(p, cards) {
  const ids = new Set(cards.map(c => c.id));
  G.players[p].hand = G.players[p].hand.filter(c => !ids.has(c.id));
  G.kitty = cards;
  G.kittyNew = null;
  G.sel = new Set();
  log('log.discard', { p: { p } });
  G.phase = 'friend';
  G.turn = p;
  step();
}
function doCallFriend(p, f) {
  G.friend = { card: { suit: f.suit, rank: f.rank }, n: f.n, seen: 0, player: null, resolved: false };
  if ($('#fOk')) hideModal();
  log('log.call', { p: { p }, n: f.n, c: { c: G.friend.card } });
  G.phase = 'play';
  G.team = [p];
  G.trick = { leader: p, plays: [], lead: null };
  G.turn = p;
  step();
}

function doPlay(p, cards) {
  const ctx = G.ctx, T = G.trick, pl = G.players[p];
  let leadInfo = null;
  if (T.plays.length === 0) {
    leadInfo = analyzePlay(cards, ctx);
    if (leadInfo.comps.length > 1) {
      const forced = checkThrow(leadInfo, p, G.players, ctx);
      if (forced) {
        log('log.throwFail', { p: { p }, cs: { cs: sortHand(cards, ctx) } });
        toastSeat(p, { k: 'toast.throwFail' });
        cards = forced;
        leadInfo = analyzePlay(cards, ctx);
      } else {
        log('log.throwOk', { p: { p } });
      }
    }
    T.lead = leadInfo; T.leader = p;
  } else if (cards.some(c => effSuit(c, ctx) !== T.lead.suit)) {
    G.voids[p].add(T.lead.suit);
  }
  AI.observe(G, p, cards);
  const ids = new Set(cards.map(c => c.id));
  pl.hand = pl.hand.filter(c => !ids.has(c.id));
  T.plays.push({ player: p, cards: sortHand(cards, ctx), lead: leadInfo });
  for (const c of cards) { const k = cardKey(c); G.played.set(k, (G.played.get(k) || 0) + 1); G.shown[p].add(effSuit(c, ctx)); }
  log('log.play', { p: { p }, cs: { cs: sortHand(cards, ctx) } });

  const f = G.friend;
  if (!f.resolved && f.card) {
    for (const c of cards) {
      if (c.suit === f.card.suit && c.rank === f.card.rank) {
        f.seen++;
        if (p === G.dealer) f.byDealer = (f.byDealer || 0) + 1;
        if (f.seen === f.n) {
          f.resolved = true; f.player = p;
          G.team = p === G.dealer ? [G.dealer] : [G.dealer, p];
          const msg = { k: p === G.dealer ? 'log.selfFriend' : 'log.friend', a: { p: { p }, n: f.n, c: { c: f.card } } };
          log(msg.k, msg.a);
          toastAll(msg);
          break;
        }
      }
    }
  }

  if (T.plays.length === 5) {
    G.turn = null; G.awaiting = null; render();
    const tok = G.token;
    setTimeout(() => { if (tok === G.token) endTrick(); }, Math.max(1100, delay() * 1.8));
    return;
  }
  G.turn = (p + 1) % 5;
  step();
}

function endTrick() {
  const T = G.trick;
  const w = trickWinner(T.plays, G.ctx).player;
  const pts = T.plays.reduce((a, pl) => a + sumPts(pl.cards), 0);
  G.players[w].points += pts;
  G.lastTrick = { plays: T.plays, winner: w, pts, lead: T.lead };
  G.tricks.push({ plays: T.plays, winner: w, pts });
  if (pts) log('log.winPts', { p: { p: w }, n: pts }); else log('log.win', { p: { p: w } });
  if (G.players.every(pl => pl.hand.length === 0)) { endHand(w); return; }
  G.trick = { leader: w, plays: [], lead: null };
  G.turn = w;
  step();
}

function endHand(lastW) {
  G.phase = 'handEnd'; G.turn = null; G.awaiting = null;
  const d = G.dealer;
  const team = G.friend.resolved ? G.team : [d];
  G.team = team;
  const solo = team.length === 1;
  const defs = [0, 1, 2, 3, 4].filter(i => !team.includes(i));
  let defPts = 0; defs.forEach(i => { defPts += G.players[i].points; });
  const kPts = sumPts(G.kitty);
  let bonus = 0, mult = 0;
  const lastByDef = !team.includes(lastW);
  if (lastByDef) {
    mult = 2 * Math.max(...G.lastTrick.lead.comps.map(compSize));
    bonus = kPts * mult;
  }
  const total = defPts + bonus;
  const res = levelResult(total);
  let up = res.up;
  if (res.side === 'dealer' && solo) up *= 2;
  const winners = res.side === 'dealer' ? team : defs;
  const before = G.players.map(pl => pl.level);
  winners.forEach(i => { G.players[i].level = Math.min(15, G.players[i].level + up); });
  // 莊家方贏：輪到朋友做莊（1 打 4 冇朋友就莊家繼續）；閒家上台：莊家下家嘅閒家做莊
  let next = d;
  if (res.side === 'dealer') { if (!solo) next = team.find(i => i !== d); }
  else next = [...defs].sort((a, b) => ((a - d + 5) % 5) - ((b - d + 5) % 5))[0];
  G.nextDealer = next;

  let r;
  if (res.side === 'dealer') r = { k: solo ? 'res.dealerSolo' : 'res.dealer', a: { n: up } };
  else if (up === 0) r = { k: 'res.up0' };
  else r = { k: 'res.def', a: { n: up } };
  log('log.handEnd', { n: total, r });

  const champs = [0, 1, 2, 3, 4].filter(i => G.players[i].level > 14);
  G.matchOver = champs.length > 0;
  // 局尾資料：每部機自己用自己語言畫
  G.endData = {
    handNo: G.handNo, dealer: d, team, solo, friend: { n: G.friend.n, card: G.friend.card, resolved: G.friend.resolved },
    defPts, kPts, lastByDef, mult, bonus, total, r, champs, next,
    rows: G.players.map((pl, i) => ({ points: pl.points, before: before[i], after: pl.level })),
    kitty: sortHand(G.kitty, G.ctx)
  };
  // 出牌紀錄：留低成局（之後可以喺「出牌紀錄」揀返睇）
  const rec = { handNo: G.handNo, dealer: d, ctx: { ...G.ctx }, tricks: G.tricks, total };
  G.history.push(rec);
  if (NET.mode === 'host' && histOn()) netBroadcast({ t: 'hist', h: rec });
  G.endShown = true;
  render();
  showEndModal();
}
function endHTML(D) {
  const tag = i => i === D.dealer ? `<span class="tag dealer">${t('role.dealer')}</span>` : D.team.includes(i) ? `<span class="tag friend">${t('role.friend')}</span>` : `<span class="tag def">${t('role.def')}</span>`;
  const rows = D.rows.map((rw, i) => {
    const chg = rw.after !== rw.before ? `<b class="up">${levelText(rw.before)} → ${levelText(rw.after)}</b>` : levelText(rw.after);
    return `<tr><td>${G.players[i].human ? '👤' : '🤖'} ${nm(i)}</td><td>${tag(i)}</td><td>${rw.points}</td><td>${chg}</td></tr>`;
  }).join('');
  const kittyCards = D.kitty.map(c => cardEl(c, { sm: true }).outerHTML).join('');
  const names = list => list.map(nm).join(t('sep'));
  const res = tx(D.r);
  let html = `<h2>${t('end.title', { n: D.handNo })}</h2>
    <p>${t('end.team', { names: names(D.team) })}${D.solo ? t('end.solo') : ''}　${t('end.cond', { n: D.friend.n, c: cardHTML(D.friend.card) })}${D.friend.resolved ? '' : t('end.nofriend')}</p>
    <p>${t('end.pts', { d: D.defPts, k: D.kPts })}${D.lastByDef ? t('end.dig', { m: D.mult, b: D.bonus }) : t('end.nodig')}</p>
    <p class="big">${t('end.total', { n: D.total, r: res })}</p>
    <table class="sum"><tr><th>${t('end.player')}</th><th>${t('end.role')}</th><th>${t('end.points')}</th><th>${t('end.level')}</th></tr>${rows}</table>
    <div class="kittyRow"><span>${t('end.kitty')}</span>${kittyCards}</div>`;
  if (D.champs.length) {
    html += `<p class="big win">${t('end.champ', { names: names(D.champs) })}</p>
      <div class="btnrow"><button id="mNew">${t('end.again')}</button></div>`;
  } else {
    html += `<p>${t('end.next', { p: nm(D.next), lv: levelText(G.players[D.next].level) })}</p>
      <div class="btnrow"><button id="mNext">${t('end.nextBtn')}</button></div>`;
  }
  return html;
}
function showEndModal() {
  if (!G.endData) return;
  showModal(endHTML(G.endData), showEndModal);
  const bNew = $('#mNew'), bNext = $('#mNext');
  if (bNew) {
    if (NET.mode === 'client') bNew.outerHTML = `<span id="mWait" class="dim">${t('end.waitHost')}</span>`;
    else if (NET.mode === 'host') bNew.onclick = () => newMatch({ speed: G.cfg.speed, history: G.cfg.history, players: G.players.map(pl => ({ name: pl.name, ai: pl.ai, human: pl.human, remote: pl.remote, away: pl.away })) });
    else bNew.onclick = () => showSetup();
  }
  if (bNext) bNext.onclick = () => { bNext.disabled = true; bNext.textContent = t('end.starting'); sendAct({ t: 'next' }); };
}

/* ================= 動作入口 =================
 * 本機同主機：直接交俾 hostAct；網上客人：傳去主機。主機會再檢查一次先至做。 */
function sendAct(a) {
  if (NET.mode === 'client') netSend(NET.hostConn, { t: 'act', a });
  else hostAct(G.viewer, a);
}
function hostAct(p, a) {
  const pl = G.players[p];
  if (!pl || !a) return;
  const sameBid = o => o.suit === (a.suit || null) && o.joker === (a.joker || 0) && o.count === a.count;
  const reject = e => {
    if (isRemote(p)) { netSendSeat(p, { t: 'err', e }); netQueue(); }
    else { G.msg = e; renderActions(); }
  };
  switch (a.t) {
    case 'fast': if (G.phase === 'dealing') G.fastDeal = true; return;
    case 'next':
      if (G.phase === 'handEnd' && !G.matchOver) { if (G.endShown) hideModal(); G.dealer = G.nextDealer; startHand(); }
      return;
    case 'bid': {
      if (G.phase !== 'dealing' || !pl.human) return;
      const o = bidOptions(pl.hand, G.bidLevel).find(sameBid);
      if (o) placeBid(p, o);
      return;
    }
  }
  if (!pl.human || G.awaiting !== p) return;
  switch (a.t) {
    case 'bidTurn': {
      if (G.phase !== 'bidding') return;
      let o = null;
      if (a.count) {
        o = bidOptions(pl.hand, G.bidLevel).find(sameBid);
        if (!o || (G.bid && o.strength <= G.bid.strength)) return;
      }
      G.awaiting = null; doBid(p, o);
      return;
    }
    case 'discard': {
      if (G.phase !== 'kitty') return;
      const cs = cardsByIds(pl.hand, a.ids);
      if (!cs || cs.length !== 7) { reject({ k: 'e.seven' }); return; }
      G.awaiting = null; clearHints(); doDiscard(p, cs);
      return;
    }
    case 'friend': {
      if (G.phase !== 'friend') return;
      const suit = a.suit, rank = +a.rank, n = +a.n;
      const ok = suit === 'J' ? (rank === 15 || rank === 16) : SUITS.includes(suit) && rank >= 2 && rank <= 14;
      if (!ok || ![1, 2, 3].includes(n)) return;
      G.awaiting = null; doCallFriend(p, { suit, rank, n });
      return;
    }
    case 'play': {
      if (G.phase !== 'play') return;
      const cs = cardsByIds(pl.hand, a.ids);
      let err = null;
      if (!cs || !cs.length) err = { k: 'e.pick' };
      else if (G.trick.plays.length === 0) { if (!analyzePlay(cs, G.ctx)) err = { k: 'e.lead' }; }
      else err = validateFollow(pl.hand, cs, G.trick.lead, G.ctx);
      if (err) { reject(err); return; }
      G.awaiting = null; clearHints(); doPlay(p, cs);
      return;
    }
  }
}
function cardsByIds(hand, ids) {
  if (!Array.isArray(ids)) return null;
  const want = new Set(ids);
  if (want.size !== ids.length) return null;
  const cs = hand.filter(c => want.has(c.id));
  return cs.length === want.size ? cs : null;
}
// 主機：每個座位只睇到自己手牌同公開資訊
function viewFor(s) {
  const mineDealer = s === G.dealer;
  return {
    seat: s, seq: G.stepSeq, phase: G.phase, handNo: G.handNo, dealer: G.dealer, ctx: G.ctx, bidLevel: G.bidLevel,
    trumpDecided: G.trumpDecided, bid: G.bid, friend: G.friend, team: G.team, trick: G.trick, lastTrick: G.lastTrick,
    turn: G.turn, awaiting: G.awaiting, dealIdx: G.dealIdx,
    finalLeft: G.phase === 'dealing' && G.finalDeadline != null ? G.finalDeadline - Date.now() : null,
    players: G.players.map(pl => ({ name: pl.name, ai: pl.ai, human: pl.human, away: !!pl.away, level: pl.level, points: pl.points, n: pl.hand.length })),
    hand: G.players[s].hand,
    kitty: G.phase === 'handEnd' || (mineDealer && (G.phase === 'friend' || G.phase === 'play')) ? G.kitty : [],
    kittyNew: mineDealer && G.phase === 'kitty' && G.kittyNew ? [...G.kittyNew] : null,
    endData: G.phase === 'handEnd' ? G.endData : null, tricks: histOn() ? G.tricks : [], histOn: histOn(), nextDealer: G.nextDealer, matchOver: !!G.matchOver,
    sugg: G.awaiting === s ? G.sugg : null, friendSug: G.awaiting === s ? G.friendSug : null
  };
}

/* ================= 玩家操作 ================= */
function onCard(id) {
  if (G.awaiting == null || G.awaiting !== G.viewer) return;
  if (G.phase !== 'kitty' && G.phase !== 'play') return;
  if (G.sel.has(id)) G.sel.delete(id); else G.sel.add(id);
  G.msg = ''; G.autoSel = false;
  renderHand(); renderActions();
}
function selectedCards() {
  const hand = G.players[G.viewer].hand;
  return hand.filter(c => G.sel.has(c.id));
}
function humanPlay() {
  const p = G.viewer, hand = G.players[p].hand, cards = selectedCards();
  let err = null;
  if (!cards.length) err = { k: 'e.pick' };
  else if (G.trick.plays.length === 0) {
    if (!analyzePlay(cards, G.ctx)) err = { k: 'e.lead' };
  } else err = validateFollow(hand, cards, G.trick.lead, G.ctx);
  if (err) { G.msg = err; renderActions(); return; }
  G.sel = new Set(); G.msg = '';
  clientWait();
  sendAct({ t: 'play', ids: cards.map(c => c.id) });
}
// 網上客人：撳咗之後等主機回覆，期間唔俾再撳
function clientWait() {
  if (NET.mode !== 'client') return;
  G.awaiting = null; clearHints(); render();
}
function suggestIds(p) {
  if (NET.mode === 'client') return G.sugg || [];
  const cs = G.phase === 'kitty' ? AI.discard(G, p) : AI.play(G, p);
  return cs.map(c => c.id);
}
function humanHint() {
  G.sel = new Set(suggestIds(G.viewer)); G.msg = '';
  renderHand(); renderActions();
}
function humanDiscard() {
  const cards = selectedCards();
  if (cards.length !== 7) { G.msg = { k: 'e.seven' }; renderActions(); return; }
  G.sel = new Set();
  clientWait();
  sendAct({ t: 'discard', ids: cards.map(c => c.id) });
}

/* ================= 提示 ================= */
// 輪到真人時：標出必出嘅牌、淡化唔出得嘅牌，自動模式仲會預先揀好建議
function prepareHumanTurn(p) {
  clearHints();
  const mode = G.hintMode;
  if (mode === 'off') return;
  if (G.phase === 'play' && G.trick.plays.length) {
    const lead = G.trick.lead, hand = G.players[p].hand;
    const H = hand.filter(c => effSuit(c, G.ctx) === lead.suit);
    if (H.length && H.length <= lead.n) G.must = new Set(H.map(c => c.id));
    if (H.length >= lead.n) G.dimSuit = lead.suit;
    if (mode === 'must') G.sel = new Set(G.must);
  }
  if (mode === 'auto' && (G.phase === 'play' || G.phase === 'kitty')) {
    G.sel = new Set(suggestIds(p));
    G.autoSel = G.sel.size > 0;
  }
}
function clearHints() { G.must = new Set(); G.dimSuit = null; G.autoSel = false; }
function setHintMode(m) {
  G.hintMode = m;
  localStorage.setItem('zpy_hint', m);
  $('#btnHint').textContent = t('hint.' + m);
  if (G.awaiting != null && G.awaiting === G.viewer && (G.phase === 'play' || G.phase === 'kitty')) {
    G.sel = new Set(); prepareHumanTurn(G.awaiting); renderHand(); renderActions();
  }
}

/* ================= 畫面 ================= */
function trumpLabel() {
  if (!G.trumpDecided) return G.bid ? t('trump.pending', { b: bidLabel(G.bid, G.bidLevel), p: nm(G.bid.player) }) : t('info.undecided');
  return trumpText(G.ctx.trumpSuit);
}
function cardEl(c, opt = {}) {
  const d = document.createElement('div');
  d.className = 'card' + (isRed(c) ? ' red' : '') + (opt.sm ? ' sm' : '') + (opt.trump ? ' trump' : '');
  if (c.suit === 'J') {
    d.classList.add('joker');
    d.innerHTML = `<div class="jk${t('jkface.long') ? ' long' : ''}">${t('jkface.' + c.rank)}</div><div class="mid">★</div>`;
  } else {
    d.innerHTML = `<div class="tl">${RANK_TXT[c.rank]}<span class="su">${SUIT_SYM[c.suit]}</span></div><div class="mid">${SUIT_SYM[c.suit]}</div>`;
  }
  if (cardPoints(c)) d.classList.add('pt');
  return d;
}
function backEl(sm) { const d = document.createElement('div'); d.className = 'card back' + (sm ? ' sm' : ''); return d; }

function render() {
  if (!G.players.length) return;
  renderInfo(); renderTable(); renderHand(); renderActions();
  if (NET.mode === 'host') netQueue();
}
function renderInfo() {
  const chips = [];
  chips.push(t('info.hand', { n: G.handNo }));
  chips.push(t('info.dealer', { x: G.dealer != null ? nm(G.dealer) : t('info.undecided') }));
  chips.push(t('info.level', { lv: levelText(G.ctx.level) }));
  chips.push(t('info.trump', { x: trumpLabel() }));
  if (G.friend.card) {
    let f = t('info.friend', { n: G.friend.n, c: cardHTML(G.friend.card) });
    if (G.friend.resolved) f += ` → <b>${G.friend.player === G.dealer ? t('info.dealerSelf') : nm(G.friend.player)}</b>`;
    else f += t('info.seen', { n: G.friend.seen });
    chips.push(f);
  }
  if (G.phase === 'play' || G.phase === 'handEnd') {
    let s = 0;
    if (G.friend.resolved) { G.players.forEach((pl, i) => { if (!G.team.includes(i)) s += pl.points; }); chips.push(t('info.defPts', { n: s })); }
    else { G.players.forEach((pl, i) => { if (i !== G.dealer) s += pl.points; }); chips.push(t('info.nonDealerPts', { n: s })); }
  }
  $('#info').innerHTML = chips.map(c => `<span class="chip">${c}</span>`).join('');
  const dealerView = G.viewer === G.dealer && (!G.hotseat || G.awaiting === G.viewer);
  $('#btnKitty').style.display = (G.phase === 'play' && dealerView && G.players[G.viewer].human) || G.phase === 'handEnd' ? '' : 'none';
  $('#btnLast').disabled = !G.lastTrick;
  $('#btnPlayed').style.display = histOn() ? '' : 'none';
  $('#btnPlayed').disabled = !(G.phase === 'play' || (G.history && G.history.length));
}
function notesVisible() {
  return G.phase === 'play' && G.players[G.viewer] && G.players[G.viewer].human && (!G.hotseat || G.awaiting === G.viewer);
}
function notesHTML(p) {
  const set = G.notes[G.viewer][p];
  const list = SUITS.filter(s => s !== G.ctx.trumpSuit).concat('T');
  return `<div class="notes">${t('notes.title')}${list.map(s => `<span class="nb ${s === 'H' || s === 'D' ? 'red' : ''} ${set.has(s) ? 'on' : ''}" data-p="${p}" data-s="${s}" title="${esc(t('notes.tip'))}">${s === 'T' ? t('notes.trump') : SUIT_SYM[s]}</span>`).join('')}</div>`;
}
function seatHTML(p, withNotes) {
  const pl = G.players[p], tags = [];
  if (p === G.dealer) tags.push(`<span class="tag dealer">${t('role.dealer')}</span>`);
  if (G.friend.resolved && G.friend.player === p && p !== G.dealer) tags.push(`<span class="tag friend">${t('role.friend')}</span>`);
  if (G.friend.resolved && !G.team.includes(p)) tags.push(`<span class="tag def">${t('role.def')}</span>`);
  return `<div class="nm">${pl.away ? '📴' : pl.human ? '👤' : '🤖'} ${nm(p)}${p === G.viewer && NET.mode !== 'local' ? t('seat.you') : ''} ${tags.join('')}</div>
    <div class="st">${t('seat.stats', { lv: levelText(pl.level), n: pl.hand.length, p: pl.points })}</div>${withNotes ? notesHTML(p) : ''}`;
}
function renderTable() {
  const tb = $('#table');
  tb.innerHTML = '';
  for (let p = 0; p < 5; p++) {
    const r = rel(p);
    if (r === 0) continue;
    const d = document.createElement('div');
    d.className = 'seat pos' + r + (G.turn === p ? ' turn' : '');
    d.innerHTML = seatHTML(p, notesVisible());
    tb.appendChild(d);
  }
  const center = document.createElement('div');
  center.className = 'center';
  if (G.phase === 'play' && G.trick.plays.length) {
    const pts = G.trick.plays.reduce((a, pl) => a + sumPts(pl.cards), 0);
    center.innerHTML = t('ctr.trick', { d: leadDesc(G.trick.lead), n: pts });
  } else if (G.phase === 'bidding' || G.phase === 'dealing') {
    center.innerHTML = G.bid ? t('ctr.bid', { p: nm(G.bid.player), b: bidLabel(G.bid, G.bidLevel) }) : t('ctr.bidding');
  } else if (G.phase === 'kitty') {
    center.innerHTML = t('ctr.kitty', { p: nm(G.dealer) });
  } else if (G.phase === 'friend') {
    center.innerHTML = t('ctr.friend', { p: nm(G.dealer) });
  }
  tb.appendChild(center);

  if (G.phase === 'play') {
    const plays = G.trick.plays;
    const winIdx = plays.length === 5 ? trickWinner(plays, G.ctx).index : -1;
    plays.forEach((pl, i) => {
      const s = document.createElement('div');
      s.className = 'slot s' + rel(pl.player) + (i === winIdx ? ' win' : '') + (i === 0 ? ' lead' : '');
      pl.cards.forEach(c => s.appendChild(cardEl(c, { sm: true, trump: effSuit(c, G.ctx) === 'T' })));
      tb.appendChild(s);
    });
  } else if ((G.phase === 'bidding' || G.phase === 'dealing') && G.bid) {
    const s = document.createElement('div');
    s.className = 'slot s' + rel(G.bid.player);
    bidCards(G.bid, G.bidLevel).forEach(c => s.appendChild(cardEl(c, { sm: true })));
    tb.appendChild(s);
  }
}
function renderHand() {
  const h = $('#hand');
  h.innerHTML = '';
  const p = G.viewer, pl = G.players[p];
  if (!pl) return;
  $('#myInfo').className = 'myinfo' + (G.turn === p ? ' turn' : '');
  $('#myInfo').innerHTML = seatHTML(p);
  const visible = !G.hotseat || G.awaiting === p;
  const ctx = G.trumpDecided ? G.ctx : { trumpSuit: null, level: G.bidLevel };
  const cards = sortHand(pl.hand, ctx);
  const n = cards.length;
  if (!n) return;
  const cw = 82, gapW = 12;
  let gaps = 0;
  for (let i = 1; i < n; i++) if (effSuit(cards[i], ctx) !== effSuit(cards[i - 1], ctx)) gaps++;
  const W = h.clientWidth - 16;
  const stepW = n > 1 ? Math.max(14, Math.min(40, (W - cw - (visible ? gaps * gapW : 0)) / (n - 1))) : 0;
  cards.forEach((c, i) => {
    const e = visible ? cardEl(c, { trump: effSuit(c, ctx) === 'T' }) : backEl();
    if (i > 0) {
      const g = visible && effSuit(c, ctx) !== effSuit(cards[i - 1], ctx) ? gapW : 0;
      e.style.marginLeft = (stepW - cw + g) + 'px';
    }
    if (visible) {
      if (G.sel.has(c.id)) e.classList.add('sel');
      if (G.awaiting === p && G.must.has(c.id)) e.classList.add('must');
      if (G.awaiting === p && G.dimSuit && effSuit(c, ctx) !== G.dimSuit) e.classList.add('dim');
      if (G.kittyNew && G.kittyNew.has(c.id) && G.phase === 'kitty') e.classList.add('new');
      e.onclick = () => onCard(c.id);
    }
    h.appendChild(e);
  });
}
function btn(label, fn, cls = '', disabled = false) {
  const b = document.createElement('button');
  b.textContent = label; b.className = cls; b.disabled = disabled; b.onclick = fn;
  return b;
}
function renderActions() {
  const a = $('#actions'), pr = $('#prompt');
  if (G.phase !== 'dealing') a.innerHTML = '';
  if (G.phase === 'dealing') {
    const me = G.viewer, pl = G.players[me];
    // 掣唔變就唔好重整，否則一路發牌會食咗啲撳掣
    let txt = G.dealIdx < 155 ? t('deal.progress', { i: G.dealIdx, lv: levelText(G.bidLevel) }) :
      t('deal.final', { s: Math.max(0, Math.ceil((G.finalDeadline - Date.now()) / 1000)) });
    if (G.bid) txt += t('deal.now', { p: nm(G.bid.player), b: bidLabel(G.bid, G.bidLevel) });
    const opts = pl.human ? bidOptions(pl.hand, G.bidLevel).filter(o => !G.bid || o.strength > G.bid.strength) : [];
    const lab = o => t(G.bid && G.bid.player !== me ? 'btn.over' : 'btn.bid', { b: bidLabel(o, G.bidLevel) });
    const sig = LANG + opts.map(lab).join('|') + (G.dealIdx < 155 ? '|fast' : '');
    if (sig !== G.actSig) {
      a.innerHTML = '';
      opts.forEach(o => a.appendChild(btn(lab(o), () => sendAct({ t: 'bid', suit: o.suit, joker: o.joker, count: o.count }))));
      if (G.dealIdx < 155) a.appendChild(btn(t('btn.fast'), () => sendAct({ t: 'fast' }), 'sec'));
      G.actSig = sig;
    }
    pr.innerHTML = txt;
    return;
  }
  G.actSig = null;
  const p = G.awaiting;
  if (p == null || p !== G.viewer) {
    let txt = '';
    if (G.turn != null && ['bidding', 'kitty', 'friend', 'play'].includes(G.phase)) txt = t('wait.' + G.phase, { p: nm(G.turn) });
    pr.innerHTML = txt;
    return;
  }
  const hand = G.players[p].hand;
  let html = '';
  switch (G.phase) {
    case 'bidding': {
      html = t('bidT.prompt', { lv: levelText(G.bidLevel) });
      if (G.bid) html += t('bidT.cur', { p: nm(G.bid.player), b: bidLabel(G.bid, G.bidLevel) });
      const opts = bidOptions(hand, G.bidLevel).filter(o => !G.bid || o.strength > G.bid.strength);
      if (G.bid && G.bid.player === p) html += t('bidT.top');
      opts.forEach(o => a.appendChild(btn(t('btn.bid', { b: bidLabel(o, G.bidLevel) }), () => { clientWait(); sendAct({ t: 'bidTurn', suit: o.suit, joker: o.joker, count: o.count }); })));
      a.appendChild(btn(t('btn.pass'), () => { clientWait(); sendAct({ t: 'bidTurn', count: 0 }); }, 'sec'));
      break;
    }
    case 'kitty':
      html = t('kitty.prompt', { n: G.sel.size });
      a.appendChild(btn(t('btn.hint'), humanHint, 'sec'));
      a.appendChild(btn(t('btn.clear'), () => { G.sel = new Set(); renderHand(); renderActions(); }, 'sec'));
      a.appendChild(btn(t('btn.discard'), humanDiscard, '', G.sel.size !== 7));
      break;
    case 'friend':
      html = t('friend.prompt');
      a.appendChild(btn(t('btn.callFriend'), showFriendDialog));
      break;
    case 'play': {
      if (G.trick.plays.length === 0) html = t('play.lead');
      else html = t('play.follow', { n: G.trick.lead.n, s: suitText(G.trick.lead.suit), d: leadDesc(G.trick.lead) });
      html += t('play.sel', { n: G.sel.size });
      a.appendChild(btn(t('btn.hint'), humanHint, 'sec'));
      a.appendChild(btn(t('btn.clear'), () => { G.sel = new Set(); renderHand(); renderActions(); }, 'sec'));
      a.appendChild(btn(t('btn.play'), humanPlay, '', G.sel.size === 0));
      break;
    }
  }
  if ((G.phase === 'play' || G.phase === 'kitty') && G.autoSel) html += `<br><span class="sugg">${t('sugg', { b: t(G.phase === 'kitty' ? 'btn.discard' : 'btn.play') })}</span>`;
  if (G.phase === 'play' && G.must.size) html += `<br><span class="err">${t('mustTip')}</span>`;
  if (G.msg) html += ` <span class="err">⚠ ${tx(G.msg)}</span>`;
  pr.innerHTML = html;
}

/* ================= 對話框 ================= */
// redraw：轉語言時用嚟重畫呢個對話框
function showModal(html, redraw) { G.modalFn = redraw || null; const m = $('#modal'); m.innerHTML = `<div class="dlg">${html}</div>`; m.classList.remove('hidden'); }
function hideModal() { G.modalFn = null; $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; }

function showHandoff(p) {
  showModal(`<h2>${t('ho.title', { p: nm(p) })}</h2><p>${t('ho.body', { p: nm(p) })}</p>
    <div class="btnrow"><button id="mGo">${t('ho.go', { p: nm(p) })}</button></div>`, () => showHandoff(p));
  $('#mGo').onclick = () => { hideModal(); G.viewer = p; step(); };
}

function showFriendDialog() {
  const p = G.dealer, hand = G.players[p].hand;
  const sug = NET.mode === 'client' ? (G.friendSug || { suit: 'S', rank: 14, n: 1 }) : AI.callFriend(G, p);
  const suitOpts = [...SUITS, 'J'].map(s => `<option value="${s}" ${s === sug.suit ? 'selected' : ''}>${s === 'J' ? t('suit.J') : SUIT_SYM[s] + ' ' + t('suit.' + s)}</option>`).join('');
  showModal(`<h2>${t('fd.title')}</h2>
    <p>${t('fd.body')}</p>
    <p class="dim">${t('fd.tip')}</p>
    <div class="frow">${t('fd.nth', { sel: '<select id="fN"><option>1</option><option>2</option><option>3</option></select>' })}
      <select id="fS">${suitOpts}</select> <select id="fR"></select></div>
    <p id="fInfo" class="dim"></p>
    <div class="btnrow"><button id="fOk">${t('btn.ok')}</button></div>`, showFriendDialog);
  const fN = $('#fN'), fS = $('#fS'), fR = $('#fR');
  fN.value = String(sug.n);
  const fillRanks = keep => {
    const ranks = fS.value === 'J' ? [16, 15] : [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
    fR.innerHTML = ranks.map(r => `<option value="${r}">${r > 14 ? t('jk.' + r) : RANK_TXT[r]}</option>`).join('');
    if (keep && ranks.includes(keep)) fR.value = String(keep);
    upd();
  };
  const upd = () => {
    const c = { suit: fS.value, rank: +fR.value };
    const have = hand.filter(x => x.suit === c.suit && x.rank === c.rank).length;
    const inKitty = G.kitty.filter(x => x.suit === c.suit && x.rank === c.rank).length;
    let txt = t('fd.have', { n: have, c: cardName(c) });
    if (inKitty) txt += t('fd.kitty', { n: inKitty });
    if (have + inKitty >= 3) txt += t('fd.all3');
    else if (have >= +fN.value) txt += t('fd.risk', { n: have, m: fN.value });
    $('#fInfo').textContent = txt;
  };
  fS.onchange = () => fillRanks(null);
  fR.onchange = upd; fN.onchange = upd;
  fillRanks(sug.rank);
  $('#fOk').onclick = () => {
    const f = { t: 'friend', suit: fS.value, rank: +fR.value, n: +fN.value };
    if (NET.mode === 'client') hideModal();
    clientWait(); sendAct(f);
  };
}

function showLastTrick() {
  const L = G.lastTrick;
  if (!L) return;
  const rows = L.plays.map(pl => {
    const cards = pl.cards.map(c => cardEl(c, { sm: true, trump: effSuit(c, G.ctx) === 'T' }).outerHTML).join('');
    return `<div class="ltrow ${pl.player === L.winner ? 'win' : ''}"><span class="ltn">${nm(pl.player)}${pl.player === L.winner ? ' 👑' : ''}</span><div class="ltc">${cards}</div></div>`;
  }).join('');
  showModal(`<h2>${t('lt.title')}</h2>${rows}<p>${t('lt.win', { p: nm(L.winner), n: L.pts })}</p><div class="btnrow"><button id="mClose">${t('btn.close')}</button></div>`, showLastTrick);
  $('#mClose').onclick = closeInfoModal;
}
function showKitty() {
  const cards = sortHand(G.kitty, G.ctx).map(c => cardEl(c, { sm: true }).outerHTML).join('');
  showModal(`<h2>${t('kt.title')}</h2><div class="kittyRow">${cards}</div><p>${t('kt.pts', { n: sumPts(G.kitty) })}</p><div class="btnrow"><button id="mClose">${t('btn.close')}</button></div>`, showKitty);
  $('#mClose').onclick = closeInfoModal;
}
// 關閉資訊框；如果係局尾，就返去局尾結算
function closeInfoModal() {
  hideModal();
  if (G.phase === 'handEnd') showEndModal();
  else if (G.turn != null && G.players[G.turn].human && G.hotseat && G.viewer !== G.turn) showHandoff(G.turn);
  else if (NET.mode === 'client' && G.phase === 'friend' && G.awaiting === G.viewer) showFriendDialog();
}

function showRules() {
  showModal(`<h2>${t('rules.title')}</h2>${t('rules.body')}
  <div class="btnrow"><button id="mClose">${t('btn.close')}</button></div>`, showRules);
  $('#mClose').onclick = () => {
    if (G.phase === 'setup') showSetup();
    else if (G.phase === 'lobby') { if (NET.mode === 'host') showHostLobby(); else if (NET.seat != null) showClientLobby(); else showSetup(); }
    else closeInfoModal();
  };
}

function langSelect(id) {
  return `<select id="${id}" class="langsel">${LANGS.map(([k, l]) => `<option value="${k}" ${k === LANG ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
}
// 開始畫面嘅輸入（轉語言重畫時保留）
function setupDraft() {
  const v = id => { const e = $('#' + id); return e ? e.value : null; };
  const h = $('#sHist');
  return { me: v('sMe'), code: v('sCode'), hum: v('sHum'), spd: v('sSpd'), hist: h ? h.checked : null, names: [0, 1, 2, 3, 4].map(i => v('sN' + i)) };
}
function showSetup(tab, draft) {
  if (NET.mode !== 'local') netReset();
  G.token++;
  G.phase = 'setup';
  let saved = null, netSaved = null;
  try { saved = JSON.parse(localStorage.getItem('zpy_cfg') || 'null'); } catch (e) { saved = null; }
  try { netSaved = JSON.parse(localStorage.getItem('zpy_net') || 'null'); } catch (e) { netSaved = null; }
  const urlRoom = new URLSearchParams(location.search).get('room');
  tab = tab || (urlRoom ? 'join' : localStorage.getItem('zpy_tab') || 'local');
  localStorage.setItem('zpy_tab', tab);
  const dflt = i => t('player.n', { n: i + 1 });
  const humans = draft && draft.hum != null ? +draft.hum : saved ? saved.humans : 1;
  const names = [0, 1, 2, 3, 4].map(i => (draft && draft.names[i] != null ? draft.names[i] : saved && saved.names[i]) || dflt(i));
  const myName = (draft && draft.me != null ? draft.me : (netSaved && netSaved.name) || (saved && saved.names[0])) || t('player.x');
  const histOK = draft && draft.hist != null ? draft.hist : !(saved && saved.hist === false);
  const histRow = `<div class="frow"><label class="chk"><input type="checkbox" id="sHist"${histOK ? ' checked' : ''}> ${t('setup.hist')}</label></div>`;
  const speedSel = id => `<select id="${id}"><option value="350">${t('spd.fast')}</option><option value="750">${t('spd.mid')}</option><option value="1300">${t('spd.slow')}</option></select>`;
  const tabs = `<div class="tabs">${[['local', 'tab.local'], ['host', 'tab.host'], ['join', 'tab.join']]
    .map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" data-tab="${k}">${t(l)}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'local') {
    body = `<div class="frow">${t('setup.humans')} <select id="sHum">${[0, 1, 2, 3, 4, 5].map(n => `<option value="${n}">${n === 0 ? t('setup.watch') : t('setup.nHum', { n })}</option>`).join('')}</select>
      ${t('setup.speed')} ${speedSel('sSpd')}</div>
    ${histRow}
    <div id="sNames"></div>
    <p class="dim">${t('setup.hotseat')}</p>
    <div class="btnrow"><button id="sRules" class="sec">${t('btn.rules')}</button><button id="sGo">${t('btn.start')}</button></div>`;
  } else if (tab === 'host') {
    body = `<div class="frow">${t('setup.name')} <input id="sMe" maxlength="8" value="${esc(myName)}"></div>
    <div class="frow">${t('setup.speed')} ${speedSel('sSpd')}</div>
    ${histRow}
    <p class="dim">${t('setup.hostTip')}</p>
    <div class="btnrow"><button id="sRules" class="sec">${t('btn.rules')}</button><button id="sGo">${t('btn.open')}</button></div>`;
  } else {
    const code = draft && draft.code != null ? draft.code : urlRoom || (netSaved && netSaved.code) || '';
    body = `<div class="frow">${t('setup.name')} <input id="sMe" maxlength="8" value="${esc(myName)}"></div>
    <div class="frow">${t('setup.code')} <input id="sCode" maxlength="4" class="codebox" value="${esc(code.toUpperCase())}" placeholder="ABCD"></div>
    <p class="dim">${t('setup.joinTip')}</p>
    <div class="btnrow"><button id="sRules" class="sec">${t('btn.rules')}</button><button id="sGo">${t('btn.join')}</button></div>`;
  }
  showModal(`<h1 class="logo">${t('app.title')}</h1><p class="dim center">${t('setup.sub')}</p>
    <div class="frow center">🌐 ${t('setup.lang')} ${langSelect('sLang')}</div>${tabs}${body}`, () => showSetup(tab, setupDraft()));
  $('#sLang').onchange = e => setLang(e.target.value);
  document.querySelectorAll('.tab').forEach(b => { b.onclick = () => showSetup(b.dataset.tab); });
  $('#sRules').onclick = showRules;
  const sSpd = $('#sSpd');
  if (sSpd) sSpd.value = String(draft && draft.spd ? draft.spd : saved ? saved.speed : 750);
  const saveHist = () => { const cfg = saved || { humans: 1, names: [], speed: 750 }; cfg.hist = $('#sHist').checked; localStorage.setItem('zpy_cfg', JSON.stringify(cfg)); return cfg.hist; };
  const saveNet = (name, code) => localStorage.setItem('zpy_net', JSON.stringify({ name, code: code || (netSaved && netSaved.code) || '' }));
  if (tab === 'host') {
    $('#sGo').onclick = () => {
      const me = ($('#sMe').value || '').trim().slice(0, 8) || t('player.x');
      saveNet(me);
      NET.hist = saveHist();
      hostOpen(me, +sSpd.value);
    };
    return;
  }
  if (tab === 'join') {
    const go = () => {
      const me = ($('#sMe').value || '').trim().slice(0, 8) || t('player.x');
      const code = ($('#sCode').value || '').trim().toUpperCase();
      if (code.length !== 4) { toast(t('toast.code4')); return; }
      saveNet(me, code);
      clientJoin(me, code);
    };
    $('#sGo').onclick = go;
    $('#sCode').onkeydown = e => { if (e.key === 'Enter') go(); };
    return;
  }
  const sHum = $('#sHum');
  sHum.value = String(humans);
  const draw = () => {
    const h = +sHum.value;
    $('#sNames').innerHTML = [0, 1, 2, 3, 4].map(i => i < h
      ? `<div class="frow">👤 ${t('setup.seat', { n: i + 1 })} <input id="sN${i}" maxlength="8" value="${esc(names[i])}"></div>`
      : `<div class="frow dim">🤖 ${t('setup.seat', { n: i + 1 })} ${esc(t('ai.' + i))}</div>`).join('');
  };
  sHum.onchange = () => { [0, 1, 2, 3, 4].forEach(i => { const e = $('#sN' + i); if (e) names[i] = e.value; }); draw(); };
  draw();
  $('#sGo').onclick = () => {
    const h = +sHum.value;
    const nms = [0, 1, 2, 3, 4].map(i => (i < h ? (($(`#sN${i}`).value || '').trim() || dflt(i)) : null));
    const keep = [0, 1, 2, 3, 4].map(i => (i < h ? nms[i] : names[i]));
    const hist = $('#sHist').checked;
    localStorage.setItem('zpy_cfg', JSON.stringify({ humans: h, names: keep, speed: +sSpd.value, hist }));
    newMatch({ speed: +sSpd.value, history: hist, players: nms.map((n, i) => (i < h ? { name: n, human: true } : { name: '', ai: i, human: false })) });
  };
}

/* ================= 本局出過的牌 ================= */
// 出牌紀錄：本局（進行中）同之前每一局；sel = 'cur' 或者 G.history 嘅 index
function playRecords() {
  const out = [];
  if (G.phase === 'play') {
    const tricks = (G.tricks || []).slice();
    if (G.trick.plays.length) tricks.push({ plays: G.trick.plays, winner: null, pts: 0, cur: true });
    out.push({ key: 'cur', label: t('pl.curOpt', { n: G.handNo }), rec: { handNo: G.handNo, dealer: G.dealer, ctx: G.ctx, tricks } });
  }
  (G.history || []).forEach((h, i) => out.push({ key: String(i), label: t('pl.handOpt', { n: h.handNo }), rec: h }));
  // 最新嘅排最前
  return [out[0] && out[0].key === 'cur' ? out[0] : null, ...out.filter(o => o.key !== 'cur').reverse()].filter(Boolean);
}
// 設定：可唔可以睇全部出牌紀錄（關咗就只得「上一輪」）
function histOn() { return NET.mode === 'client' ? G.histOn !== false : !(G.cfg && G.cfg.history === false); }
function showPlayed(sel) {
  if (!histOn()) return;
  const recs = playRecords();
  if (!recs.length) return;
  const pick = recs.find(o => o.key === sel) || recs[0];
  const R = pick.rec, ctx = R.ctx;
  const tricks = R.tricks.map((tr, i) => ({ ...tr, no: i + 1 }));
  const cnt = new Map();
  tricks.forEach(tr => tr.plays.forEach(pl => pl.cards.forEach(c => { const k = cardKey(c); cnt.set(k, (cnt.get(k) || 0) + 1); })));
  const cell = c => {
    const n = cnt.get(cardKey(c)) || 0;
    return `<td class="pc n${n}${effSuit(c, ctx) === 'T' ? ' tr' : ''}">${n || '·'}</td>`;
  };
  const ranks = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
  let grid = `<table class="pgrid"><tr><th></th>${ranks.map(r => `<th>${RANK_TXT[r]}</th>`).join('')}</tr>`;
  for (const s of SUITS) grid += `<tr><th class="${'HD'.includes(s) ? 'r' : 'b'}">${SUIT_SYM[s]}</th>${ranks.map(r => cell({ suit: s, rank: r })).join('')}</tr>`;
  grid += '</table>';
  const jk = [16, 15].map(r => { const c = { suit: 'J', rank: r }; return `<span class="pjk">${cardHTML(c)} <b>${cnt.get(cardKey(c)) || 0}</b>/3</span>`; }).join('');
  const list = tricks.slice().reverse().map(tr => {
    const head = `<b>${t('pl.trickN', { n: tr.no })}</b> ${tr.cur ? `<span class="dim">${t('pl.current')}</span>` : tr.pts ? `<span class="win">${t('pl.pts', { n: tr.pts })}</span>` : ''}`;
    const plays = tr.plays.map(pl => `<div class="pp${pl.player === tr.winner ? ' win' : ''}"><span class="ppn">${nm(pl.player)}${pl.player === tr.winner ? ' 👑' : ''}</span> ${cardsHTML(pl.cards)}</div>`).join('');
    return `<div class="ptrick"><div class="pth">${head}</div>${plays}</div>`;
  }).join('');
  const chips = [];
  if (R.dealer != null) chips.push(t('info.dealer', { x: nm(R.dealer) }));
  chips.push(t('info.level', { lv: levelText(ctx.level) }), t('info.trump', { x: trumpText(ctx.trumpSuit) }));
  if (R.total != null) chips.push(t('info.defPts', { n: R.total }));
  const opts = recs.map(o => `<option value="${o.key}" ${o === pick ? 'selected' : ''}>${o.label}</option>`).join('');
  showModal(`<h2>${t('pl.title')}</h2>
    <div class="frow">${t('pl.view')} <select id="plSel">${opts}</select></div>
    <p>${chips.map(c => `<span class="chip">${c}</span>`).join(' ')}</p>
    <p class="dim">${t('pl.grid')}</p>${grid}<div class="pjks">${jk}</div>
    <h3>${t('pl.tricks')}</h3>${list || `<p class="dim">${t('pl.none')}</p>`}
    <div class="btnrow"><button id="mClose">${t('btn.close')}</button></div>`, () => showPlayed(pick.key));
  $('#plSel').onchange = e => showPlayed(e.target.value);
  $('#mClose').onclick = closeInfoModal;
}

/* ================= 語言 ================= */
function applyStatic() {
  document.documentElement.lang = t('html.lang');
  document.title = t('doc.title');
  $('#appTitle').textContent = t('app.title');
  for (const [id, k] of [['btnLast', 'btn.last'], ['btnPlayed', 'btn.played'], ['btnKitty', 'btn.kitty'], ['btnRules', 'btn.rules'], ['btnNew', 'btn.new']]) $('#' + id).textContent = t(k);
  $('#btnHint').textContent = t('hint.' + (G.hintMode || 'auto'));
  document.documentElement.style.setProperty('--must-label', JSON.stringify(t('card.must')));
  const ls = $('#langSel'); if (ls) ls.value = LANG;
}
function setLang(l) {
  if (!LANGS.some(x => x[0] === l) || l === LANG) return;
  LANG = l;
  try { localStorage.setItem('zpy_lang', l); } catch (e) { /* */ }
  applyStatic();
  renderLog();
  if (G.players.length && G.phase !== 'setup' && G.phase !== 'lobby') { G.actSig = null; render(); }
  if (G.modalFn && !$('#modal').classList.contains('hidden')) G.modalFn();
}

/* ================= 啟動 ================= */
window.addEventListener('load', () => {
  $('#btnLast').onclick = showLastTrick;
  $('#btnPlayed').onclick = () => showPlayed();
  $('#btnKitty').onclick = showKitty;
  $('#btnRules').onclick = showRules;
  G.hintMode = localStorage.getItem('zpy_hint') || 'auto';
  $('#btnHint').onclick = () => setHintMode({ auto: 'must', must: 'off', off: 'auto' }[G.hintMode]);
  const ls = $('#langSel');
  ls.innerHTML = LANGS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
  ls.onchange = () => setLang(ls.value);
  applyStatic();
  $('#table').addEventListener('click', e => {
    const b = e.target.closest('.nb');
    if (!b) return;
    const set = G.notes[G.viewer][+b.dataset.p], s = b.dataset.s;
    if (set.has(s)) set.delete(s); else set.add(s);
    renderTable();
  });
  $('#btnNew').onclick = () => {
    const q = t(NET.mode === 'host' ? 'cf.host' : NET.mode === 'client' ? 'cf.client' : 'cf.new');
    if (G.phase === 'setup' || confirm(q)) showSetup();
  };
  window.addEventListener('resize', () => { if (G.players.length) renderHand(); });
  showSetup();
});
