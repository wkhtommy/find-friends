'use strict';
/* =========================================================
 * 找朋友 — 遊戲流程同畫面
 * ========================================================= */
const G = {
  token: 0, players: [], log: [], phase: 'setup', sel: new Set(), viewer: 0, humanCount: 1,
  friend: { card: null, n: 1, seen: 0, player: null, resolved: false },
  trick: { plays: [], lead: null }, ctx: { trumpSuit: null, level: 2 }, kitty: [], team: [],
  played: new Map(), voids: [], handNo: 0, dealer: null, cfg: null
};
const $ = s => document.querySelector(s);
const rand = n => Math.floor(Math.random() * n);
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const nm = p => esc(G.players[p].name);
const rel = p => (p - G.viewer + 5) % 5;
const cardHTML = c => `<span class="${isRed(c) ? 'r' : 'b'}">${cardName(c)}</span>`;
const cardsHTML = cs => cs.map(cardHTML).join(' ');
const delay = () => (G.cfg ? G.cfg.speed : 700);

function log(html) {
  G.log.push(html);
  if (G.log.length > 400) G.log.shift();
  const el = $('#log');
  const d = document.createElement('div'); d.className = 'ln'; d.innerHTML = html;
  el.appendChild(d);
  while (el.children.length > 400) el.removeChild(el.firstChild);
  el.scrollTop = el.scrollHeight;
  if (NET.mode === 'host') netBroadcast({ t: 'log', html });
}
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}
function toastAll(text) { toast(text); netBroadcast({ t: 'toast', text }); }
function toastSeat(p, text) {
  if (isRemote(p)) netSendSeat(p, { t: 'toast', text });
  else if (G.players[p].human) toast(text);
}

/* ================= 開局 ================= */
function newMatch(cfg) {
  G.token++;
  G.cfg = cfg;
  G.players = cfg.players.map(pl => ({ name: pl.name, human: pl.human, remote: !!pl.remote, away: !!pl.away, level: 2, hand: [], points: 0 }));
  G.humanCount = G.players.filter(p => p.human).length;
  G.hotseat = NET.mode === 'local' && G.humanCount > 1;   // 多人輪流用同一部機
  G.viewer = NET.mode === 'host' ? NET.hostSeat : Math.max(0, G.players.findIndex(p => p.human));
  G.dealer = null; G.handNo = 0; G.log = []; G.matchOver = false; G.stepSeq = 0; $('#log').innerHTML = '';
  if (NET.mode === 'host') netBroadcast({ t: 'logAll', list: [] });
  hideModal();
  log('<b>新遊戲開始！</b>首局由亮主嘅玩家做莊。');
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
  G.team = []; G.trick = { leader: null, plays: [], lead: null }; G.lastTrick = null;
  G.played = new Map(); G.voids = [0, 1, 2, 3, 4].map(() => new Set()); G.shown = [0, 1, 2, 3, 4].map(() => new Set()); G.susp = [0, 0, 0, 0, 0];
  G.notes = [0, 1, 2, 3, 4].map(() => [0, 1, 2, 3, 4].map(() => new Set()));
  G.must = new Set(); G.dimSuit = null; G.autoSel = false;
  G.kittyNew = null; G.sel = new Set(); G.msg = ''; G.sugg = null; G.friendSug = null; G.endShown = false;
  G.dealT0 = Date.now();
  log(`<hr><b>—— 第 ${G.handNo} 局 ——</b> ${G.dealer === null ? '首局：亮主者做莊' : '莊家：' + nm(G.dealer)}，打 <b>${levelText(G.bidLevel)}</b>`);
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
  log(`${nm(p)} ${over ? '反主' : '亮主'}：<b>${bidLabel(o, G.bidLevel)}</b>`);
  const msg = `${G.players[p].name} ${over ? '反主' : '亮主'}：${bidLabel(o, G.bidLevel)}`;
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
    log(`${nm(p)} 亮主：<b>${bidLabel(opt, G.bidLevel)}</b>`);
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
    log('冇人亮主，重新洗牌。');
    toastAll('冇人亮主，重新洗牌');
    G.handNo--;
    const tok = G.token;
    G.turn = null; render();
    setTimeout(() => { if (tok === G.token) startHand(); }, 1200);
    return;
  }
  if (G.dealer === null) G.dealer = G.bid.player;
  G.ctx = { trumpSuit: G.bid.suit, level: G.players[G.dealer].level };
  G.trumpDecided = true;
  log(`主牌定咗：<b>${trumpLabel()}</b>，莊家 <b>${nm(G.dealer)}</b> 攞底牌。`);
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
  log(`${nm(p)} 扣咗 7 張底牌。`);
  G.phase = 'friend';
  G.turn = p;
  step();
}
function doCallFriend(p, f) {
  G.friend = { card: { suit: f.suit, rank: f.rank }, n: f.n, seen: 0, player: null, resolved: false };
  if ($('#fOk')) hideModal();
  log(`莊家 ${nm(p)} 叫朋友：<b class="hl">第 ${f.n} 張 ${cardHTML(G.friend.card)}</b>`);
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
        log(`${nm(p)} 想甩 ${cardsHTML(sortHand(cards, ctx))}，<b class="bad">甩牌失敗！</b>要出返最細嗰組`);
        toastSeat(p, '甩牌失敗！有人大得過，要出返最細嗰組');
        cards = forced;
        leadInfo = analyzePlay(cards, ctx);
      } else {
        log(`${nm(p)} <b>甩牌成功</b>`);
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
  log(`${nm(p)}：${cardsHTML(sortHand(cards, ctx))}`);

  const f = G.friend;
  if (!f.resolved && f.card) {
    for (const c of cards) {
      if (c.suit === f.card.suit && c.rank === f.card.rank) {
        f.seen++;
        if (p === G.dealer) f.byDealer = (f.byDealer || 0) + 1;
        if (f.seen === f.n) {
          f.resolved = true; f.player = p;
          G.team = p === G.dealer ? [G.dealer] : [G.dealer, p];
          const msg = p === G.dealer
            ? `莊家 ${nm(p)} 自己出咗第 ${f.n} 張 ${cardName(f.card)}，變成 1 打 4！`
            : `${nm(p)} 出咗第 ${f.n} 張 ${cardName(f.card)}，就係莊家嘅朋友！`;
          log(`<b class="hl">★ ${msg}</b>`);
          toastAll(msg.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'));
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
  log(`→ <b>${nm(w)}</b> 贏呢輪${pts ? `，攞 <b>${pts}</b> 分` : ''}`);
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

  let resultTxt;
  if (res.side === 'dealer') resultTxt = `莊家方守住！${solo ? '（1 打 4，升級加倍）' : ''}莊家方每人升 <b>${up}</b> 級。`;
  else if (up === 0) resultTxt = `閒家上台！（唔升級）`;
  else resultTxt = `閒家上台，閒家每人升 <b>${up}</b> 級！`;
  log(`<b>本局結束</b>：閒家共 ${total} 分。${resultTxt}`);

  const champs = [0, 1, 2, 3, 4].filter(i => G.players[i].level > 14);
  G.matchOver = champs.length > 0;
  const rows = G.players.map((pl, i) => {
    const role = i === d ? '<span class="tag dealer">莊</span>' : team.includes(i) ? '<span class="tag friend">朋友</span>' : '<span class="tag def">閒</span>';
    const chg = pl.level !== before[i] ? `<b class="up">${levelText(before[i])} → ${levelText(pl.level)}</b>` : levelText(pl.level);
    return `<tr><td>${pl.human ? '👤' : '🤖'} ${esc(pl.name)}</td><td>${role}</td><td>${pl.points}</td><td>${chg}</td></tr>`;
  }).join('');
  const kittyCards = sortHand(G.kitty, G.ctx).map(c => cardEl(c, { sm: true }).outerHTML).join('');
  let html = `<h2>第 ${G.handNo} 局結束</h2>
    <p>莊家方：${team.map(nm).join('、')}${solo ? '（1 打 4）' : ''}　朋友條件：第 ${G.friend.n} 張 ${cardHTML(G.friend.card)}${G.friend.resolved ? '' : '（無人出到）'}</p>
    <p>閒家手上得分：<b>${defPts}</b>　底牌分：${kPts}${lastByDef ? `（閒家摳底 ×${mult} = <b>${bonus}</b>）` : '（莊家方贏最後一輪，唔計）'}</p>
    <p class="big">閒家總分：<b>${total}</b> / 300　→　${resultTxt}</p>
    <table class="sum"><tr><th>玩家</th><th>身份</th><th>得分</th><th>級數</th></tr>${rows}</table>
    <div class="kittyRow"><span>底牌：</span>${kittyCards}</div>`;
  if (champs.length) {
    html += `<p class="big win">🏆 ${champs.map(nm).join('、')} 打過 A，贏咗成場！</p>
      <div class="btnrow"><button id="mNew">再嚟一場</button></div>`;
  } else {
    html += `<p>下一局莊家：<b>${nm(next)}</b>（打 ${levelText(G.players[next].level)}）</p>
      <div class="btnrow"><button id="mNext">下一局</button></div>`;
  }
  G.endHtml = html;
  G.endShown = true;
  render();
  showEndModal();
}
function showEndModal() {
  showModal(G.endHtml);
  const bNew = $('#mNew'), bNext = $('#mNext');
  if (bNew) {
    if (NET.mode === 'client') bNew.outerHTML = '<span id="mWait" class="dim">等主機開新一場…</span>';
    else if (NET.mode === 'host') bNew.onclick = () => newMatch({ speed: G.cfg.speed, players: G.players.map(pl => ({ name: pl.name, human: pl.human, remote: pl.remote, away: pl.away })) });
    else bNew.onclick = () => showSetup();
  }
  if (bNext) bNext.onclick = () => { bNext.disabled = true; bNext.textContent = '開緊…'; sendAct({ t: 'next' }); };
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
  const reject = text => {
    if (isRemote(p)) { netSendSeat(p, { t: 'err', text }); netQueue(); }
    else { G.msg = text; renderActions(); }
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
      if (!cs || cs.length !== 7) { reject('要揀啱啱 7 張'); return; }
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
      if (!cs || !cs.length) err = '請揀牌';
      else if (G.trick.plays.length === 0) { if (!analyzePlay(cs, G.ctx)) err = '首家出牌一定要同一門（所有主牌當一門）'; }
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
    players: G.players.map(pl => ({ name: pl.name, human: pl.human, away: !!pl.away, level: pl.level, points: pl.points, n: pl.hand.length })),
    hand: G.players[s].hand,
    kitty: G.phase === 'handEnd' || (mineDealer && (G.phase === 'friend' || G.phase === 'play')) ? G.kitty : [],
    kittyNew: mineDealer && G.phase === 'kitty' && G.kittyNew ? [...G.kittyNew] : null,
    endHtml: G.phase === 'handEnd' ? G.endHtml : null, nextDealer: G.nextDealer, matchOver: !!G.matchOver,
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
  if (!cards.length) err = '請揀牌';
  else if (G.trick.plays.length === 0) {
    if (!analyzePlay(cards, G.ctx)) err = '首家出牌一定要同一門（所有主牌當一門）';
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
  if (cards.length !== 7) { G.msg = '要揀啱啱 7 張'; renderActions(); return; }
  G.sel = new Set();
  clientWait();
  sendAct({ t: 'discard', ids: cards.map(c => c.id) });
}

/* ================= 提示 ================= */
const HINT_LABEL = { auto: '提示：自動揀牌', must: '提示：只標必出', off: '提示：關' };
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
  $('#btnHint').textContent = HINT_LABEL[m];
  if (G.awaiting != null && G.awaiting === G.viewer && (G.phase === 'play' || G.phase === 'kitty')) {
    G.sel = new Set(); prepareHumanTurn(G.awaiting); renderHand(); renderActions();
  }
}

/* ================= 畫面 ================= */
function trumpLabel() {
  if (!G.trumpDecided) return G.bid ? `${bidLabel(G.bid, G.bidLevel)}（${nm(G.bid.player)}）` : '未定';
  return G.ctx.trumpSuit ? `<span class="${'HD'.includes(G.ctx.trumpSuit) ? 'r' : 'b'}">${SUIT_SYM[G.ctx.trumpSuit]}</span> ${SUIT_NAME[G.ctx.trumpSuit]}` : '無主';
}
function cardEl(c, opt = {}) {
  const d = document.createElement('div');
  d.className = 'card' + (isRed(c) ? ' red' : '') + (opt.sm ? ' sm' : '') + (opt.trump ? ' trump' : '');
  if (c.suit === 'J') {
    d.classList.add('joker');
    d.innerHTML = `<div class="jk">${c.rank === 16 ? '大<br>王' : '小<br>王'}</div><div class="mid">★</div>`;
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
  chips.push(`第 ${G.handNo} 局`);
  chips.push(`莊家：${G.dealer != null ? nm(G.dealer) : '未定'}`);
  chips.push(`打：<b>${levelText(G.ctx.level)}</b>`);
  chips.push(`主：<b>${trumpLabel()}</b>`);
  if (G.friend.card) {
    let t = `朋友：第 ${G.friend.n} 張 ${cardHTML(G.friend.card)}`;
    if (G.friend.resolved) t += ` → <b>${G.friend.player === G.dealer ? '莊家自己（1打4）' : nm(G.friend.player)}</b>`;
    else t += `（已出 ${G.friend.seen} 張）`;
    chips.push(t);
  }
  if (G.phase === 'play' || G.phase === 'handEnd') {
    let s = 0;
    if (G.friend.resolved) { G.players.forEach((pl, i) => { if (!G.team.includes(i)) s += pl.points; }); chips.push(`閒家得分：<b>${s}</b>`); }
    else { G.players.forEach((pl, i) => { if (i !== G.dealer) s += pl.points; }); chips.push(`非莊家得分：<b>${s}</b>（朋友未現身）`); }
  }
  $('#info').innerHTML = chips.map(c => `<span class="chip">${c}</span>`).join('');
  const dealerView = G.viewer === G.dealer && (!G.hotseat || G.awaiting === G.viewer);
  $('#btnKitty').style.display = (G.phase === 'play' && dealerView && G.players[G.viewer].human) || G.phase === 'handEnd' ? '' : 'none';
  $('#btnLast').disabled = !G.lastTrick;
}
function notesVisible() {
  return G.phase === 'play' && G.players[G.viewer] && G.players[G.viewer].human && (!G.hotseat || G.awaiting === G.viewer);
}
function notesHTML(p) {
  const set = G.notes[G.viewer][p];
  const list = SUITS.filter(s => s !== G.ctx.trumpSuit).concat('T');
  return `<div class="notes">絕門：${list.map(s => `<span class="nb ${s === 'H' || s === 'D' ? 'red' : ''} ${set.has(s) ? 'on' : ''}" data-p="${p}" data-s="${s}" title="撳一下標記／取消">${s === 'T' ? '主' : SUIT_SYM[s]}</span>`).join('')}</div>`;
}
function seatHTML(p, withNotes) {
  const pl = G.players[p], tags = [];
  if (p === G.dealer) tags.push('<span class="tag dealer">莊</span>');
  if (G.friend.resolved && G.friend.player === p && p !== G.dealer) tags.push('<span class="tag friend">朋友</span>');
  if (G.friend.resolved && !G.team.includes(p)) tags.push('<span class="tag def">閒</span>');
  return `<div class="nm">${pl.away ? '📴' : pl.human ? '👤' : '🤖'} ${esc(pl.name)}${p === G.viewer && NET.mode !== 'local' ? '（你）' : ''} ${tags.join('')}</div>
    <div class="st">級 <b>${levelText(pl.level)}</b>　手牌 <b>${pl.hand.length}</b>　得分 <b class="pts">${pl.points}</b></div>${withNotes ? notesHTML(p) : ''}`;
}
function renderTable() {
  const t = $('#table');
  t.innerHTML = '';
  for (let p = 0; p < 5; p++) {
    const r = rel(p);
    if (r === 0) continue;
    const d = document.createElement('div');
    d.className = 'seat pos' + r + (G.turn === p ? ' turn' : '');
    d.innerHTML = seatHTML(p, notesVisible());
    t.appendChild(d);
  }
  const center = document.createElement('div');
  center.className = 'center';
  if (G.phase === 'play' && G.trick.plays.length) {
    const pts = G.trick.plays.reduce((a, pl) => a + sumPts(pl.cards), 0);
    center.innerHTML = `${leadDesc(G.trick.lead)}<br>本輪分數：<b>${pts}</b>`;
  } else if (G.phase === 'bidding' || G.phase === 'dealing') {
    center.innerHTML = G.bid ? `${nm(G.bid.player)} 亮咗<br><b>${bidLabel(G.bid, G.bidLevel)}</b>` : '亮主中…';
  } else if (G.phase === 'kitty') {
    center.innerHTML = `${nm(G.dealer)} 扣底中…`;
  } else if (G.phase === 'friend') {
    center.innerHTML = `${nm(G.dealer)} 叫朋友中…`;
  }
  t.appendChild(center);

  if (G.phase === 'play') {
    const plays = G.trick.plays;
    const winIdx = plays.length === 5 ? trickWinner(plays, G.ctx).index : -1;
    plays.forEach((pl, i) => {
      const s = document.createElement('div');
      s.className = 'slot s' + rel(pl.player) + (i === winIdx ? ' win' : '') + (i === 0 ? ' lead' : '');
      pl.cards.forEach(c => s.appendChild(cardEl(c, { sm: true, trump: effSuit(c, G.ctx) === 'T' })));
      t.appendChild(s);
    });
  } else if ((G.phase === 'bidding' || G.phase === 'dealing') && G.bid) {
    const s = document.createElement('div');
    s.className = 'slot s' + rel(G.bid.player);
    bidCards(G.bid, G.bidLevel).forEach(c => s.appendChild(cardEl(c, { sm: true })));
    t.appendChild(s);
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
    let t = G.dealIdx < 155 ? `發牌中（${G.dealIdx}/155）… 有 <b>${levelText(G.bidLevel)}</b> 就可以即刻亮主` :
      `發完牌！仲有 <b>${Math.max(0, Math.ceil((G.finalDeadline - Date.now()) / 1000))}</b> 秒可以亮主／反主`;
    if (G.bid) t += `　而家：${nm(G.bid.player)} 亮咗 <b>${bidLabel(G.bid, G.bidLevel)}</b>`;
    const opts = pl.human ? bidOptions(pl.hand, G.bidLevel).filter(o => !G.bid || o.strength > G.bid.strength) : [];
    const lab = o => (G.bid && G.bid.player !== me ? '反 ' : '亮 ') + bidLabel(o, G.bidLevel);
    const sig = opts.map(lab).join('|') + (G.dealIdx < 155 ? '|fast' : '');
    if (sig !== G.actSig) {
      a.innerHTML = '';
      opts.forEach(o => a.appendChild(btn(lab(o), () => sendAct({ t: 'bid', suit: o.suit, joker: o.joker, count: o.count }))));
      if (G.dealIdx < 155) a.appendChild(btn('快啲發完', () => sendAct({ t: 'fast' }), 'sec'));
      G.actSig = sig;
    }
    pr.innerHTML = t;
    return;
  }
  G.actSig = null;
  const p = G.awaiting;
  if (p == null || p !== G.viewer) {
    let t = '';
    if (G.turn != null) {
      const who = nm(G.turn);
      t = { bidding: `等緊 ${who} 決定亮唔亮主…`, kitty: `等緊 ${who} 扣底…`, friend: `等緊 ${who} 叫朋友…`, play: `等緊 ${who} 出牌…` }[G.phase] || '';
    }
    pr.innerHTML = t;
    return;
  }
  const hand = G.players[p].hand;
  let html = '';
  switch (G.phase) {
    case 'bidding': {
      html = `亮主：亮 <b>${levelText(G.bidLevel)}</b>（同花色張數越多越大），或者亮一對以上同款王做無主。`;
      if (G.bid) html += ` 而家係 ${nm(G.bid.player)} 嘅 <b>${bidLabel(G.bid, G.bidLevel)}</b>。`;
      const opts = bidOptions(hand, G.bidLevel).filter(o => !G.bid || o.strength > G.bid.strength);
      if (G.bid && G.bid.player === p) html += '（你係最大）';
      opts.forEach(o => a.appendChild(btn('亮 ' + bidLabel(o, G.bidLevel), () => { clientWait(); sendAct({ t: 'bidTurn', suit: o.suit, joker: o.joker, count: o.count }); })));
      a.appendChild(btn('唔亮', () => { clientWait(); sendAct({ t: 'bidTurn', count: 0 }); }, 'sec'));
      break;
    }
    case 'kitty':
      html = `你係莊家！虛線框係底牌。揀 <b>7</b> 張扣返落底（已揀 <b>${G.sel.size}</b>/7）`;
      a.appendChild(btn('提示', humanHint, 'sec'));
      a.appendChild(btn('清除', () => { G.sel = new Set(); renderHand(); renderActions(); }, 'sec'));
      a.appendChild(btn('確定扣底', humanDiscard, '', G.sel.size !== 7));
      break;
    case 'friend':
      html = '請叫朋友';
      a.appendChild(btn('叫朋友', showFriendDialog));
      break;
    case 'play': {
      if (G.trick.plays.length === 0) html = '輪到你出牌（單張、對子、三條、拖拉機、混合拖拉機，或者同門多組一齊「甩牌」）';
      else html = `輪到你跟牌：首家出咗 <b>${G.trick.lead.n}</b> 張${suitText(G.trick.lead.suit)}（${leadDesc(G.trick.lead)}）`;
      html += `　已揀 <b>${G.sel.size}</b> 張`;
      a.appendChild(btn('提示', humanHint, 'sec'));
      a.appendChild(btn('清除', () => { G.sel = new Set(); renderHand(); renderActions(); }, 'sec'));
      a.appendChild(btn('出牌', humanPlay, '', G.sel.size === 0));
      break;
    }
  }
  if ((G.phase === 'play' || G.phase === 'kitty') && G.autoSel) html += `<br><span class="sugg">💡 已幫你揀好建議（可以直接按「${G.phase === 'kitty' ? '確定扣底' : '出牌'}」，或者自己改）</span>`;
  if (G.phase === 'play' && G.must.size) html += `<br><span class="err">紅框「必出」嘅牌一定要出</span>`;
  if (G.msg) html += ` <span class="err">⚠ ${G.msg}</span>`;
  pr.innerHTML = html;
}

/* ================= 對話框 ================= */
function showModal(html) { const m = $('#modal'); m.innerHTML = `<div class="dlg">${html}</div>`; m.classList.remove('hidden'); }
function hideModal() { $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; }

function showHandoff(p) {
  showModal(`<h2>輪到 ${nm(p)}</h2><p>請將電腦交俾 <b>${nm(p)}</b>，其他人唔好望住個畫面 🙈</p>
    <div class="btnrow"><button id="mGo">我係 ${nm(p)}，開始</button></div>`);
  $('#mGo').onclick = () => { hideModal(); G.viewer = p; step(); };
}

function showFriendDialog() {
  const p = G.dealer, hand = G.players[p].hand;
  const sug = NET.mode === 'client' ? (G.friendSug || { suit: 'S', rank: 14, n: 1 }) : AI.callFriend(G, p);
  const suitOpts = [...SUITS, 'J'].map(s => `<option value="${s}" ${s === sug.suit ? 'selected' : ''}>${s === 'J' ? '王' : SUIT_SYM[s] + ' ' + SUIT_NAME[s]}</option>`).join('');
  showModal(`<h2>叫朋友</h2>
    <p>邊個出咗<b>第 N 張</b>指定嘅牌，佢就係你嘅朋友（你自己出都會計數；如果係你自己出到第 N 張，就變成 1 打 4）。</p>
    <p class="dim">💡 常用打法（唔係規則）：扣底時盡量絕一門，然後叫嗰門嘅 A，等朋友出 A、你之後可以殺嗰門。</p>
    <div class="frow">第 <select id="fN"><option>1</option><option>2</option><option>3</option></select> 張
      <select id="fS">${suitOpts}</select> <select id="fR"></select></div>
    <p id="fInfo" class="dim"></p>
    <div class="btnrow"><button id="fOk">確定</button></div>`);
  const fN = $('#fN'), fS = $('#fS'), fR = $('#fR');
  fN.value = String(sug.n);
  const fillRanks = keep => {
    const ranks = fS.value === 'J' ? [16, 15] : [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
    fR.innerHTML = ranks.map(r => `<option value="${r}">${RANK_TXT[r]}</option>`).join('');
    if (keep && ranks.includes(keep)) fR.value = String(keep);
    upd();
  };
  const upd = () => {
    const c = { suit: fS.value, rank: +fR.value };
    const have = hand.filter(x => x.suit === c.suit && x.rank === c.rank).length;
    const inKitty = G.kitty.filter(x => x.suit === c.suit && x.rank === c.rank).length;
    let t = `你手上有 ${have} 張 ${cardName(c)}`;
    if (inKitty) t += `，底牌有 ${inKitty} 張`;
    if (have + inKitty >= 3) t += '。⚠ 三張都喺你度，叫呢張即係 1 打 4！';
    else if (have >= +fN.value) t += `。⚠ 你自己有 ${have} 張，好易自己出到第 ${fN.value} 張變 1 打 4`;
    $('#fInfo').textContent = t;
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
  showModal(`<h2>上一輪</h2>${rows}<p>${nm(L.winner)} 贏，攞 ${L.pts} 分</p><div class="btnrow"><button id="mClose">關閉</button></div>`);
  $('#mClose').onclick = closeInfoModal;
}
function showKitty() {
  const cards = sortHand(G.kitty, G.ctx).map(c => cardEl(c, { sm: true }).outerHTML).join('');
  showModal(`<h2>底牌</h2><div class="kittyRow">${cards}</div><p>底牌分：${sumPts(G.kitty)}</p><div class="btnrow"><button id="mClose">關閉</button></div>`);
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
  showModal(`<h2>找朋友 · 規則</h2>
  <ul class="rules">
    <li><b>人數同牌</b>：5 人，3 副牌（連大細鬼共 162 張），每人 31 張，留 7 張底牌。</li>
    <li><b>分牌</b>：5 = 5 分，10 同 K = 10 分，全副共 300 分。</li>
    <li><b>級數</b>：每人自己記級，由 2 開始。每局打<b>莊家嘅級數</b>。</li>
    <li><b>亮主</b>：一路發牌一路可以搶亮（同一部機多過一個真人就發完牌之後輪流亮）。亮級牌（例如打 2 就亮 2），同花色張數越多越大（1張 &lt; 2張 &lt; 3張）；兩張或以上同款王可以亮<b>無主</b>（小王對 &gt; 級牌對，大王對 &gt; 小王對，三張 &gt; 兩張）。首局亮主最大嗰個做莊。發完牌之後仲有幾秒可以反主。</li>
    <li><b>主牌大細</b>：大王 &gt; 小王 &gt; 主花色級牌 &gt; 副花色級牌 &gt; 主花色 A, K … 2。無主時只有王同級牌係主。</li>
    <li><b>扣底</b>：莊家攞起 7 張底牌，再扣返 7 張落底。</li>
    <li><b>叫朋友</b>：莊家叫「第 N 張某隻牌」，邊個出到嗰張就係朋友（2 打 3）。莊家自己出到就變 1 打 4。朋友未出現之前，冇人知邊個同邊個一隊。</li>
    <li><b>策略（唔係規則）</b>：莊家通常扣底時盡量絕一門，再叫嗰門嘅 A 做朋友，所以大家會估莊家絕咗叫朋友嗰門；但亦唔好埋太多分落底。電腦都會咁打。</li>
    <li><b>筆記</b>：出牌期間每個座位下面有「絕門」小格，撳一下就打交叉，純粹俾你自己記邊個絕咗邊門。</li>
    <li><b>出牌</b>：莊家先出。牌型：單張、對子、三條（三張一樣）、拖拉機（連續對子）、三連（連續三條）、<b>混合拖拉機</b>（連續嘅對子同三條，例如 99+101010、999+1010、99+101010+JJ）。同一門多組最大嘅牌可以一齊<b>甩牌</b>，但如果有人大得過其中一組，就要出返最細嗰組。</li>
    <li><b>跟牌</b>：要跟同一門；有對要跟對、有三條要跟三條、有拖拉機要跟拖拉機、有同款混合拖拉機一定要出。冇嗰門可以墊牌或者用主牌殺（牌型要一樣先算贏）。</li>
    <li><b>混合拖拉機點樣打贏</b>：牌型由首家定。要用對子同三條數量一樣、最大嗰級更大嘅混合拖拉機先贏，次序唔理（2+3 可以用 3+2 打）。普通拖拉機或者三連打唔贏混合拖拉機。</li>
    <li><b>摳底</b>：最後一輪如果閒家贏，底牌分 × 2 ×（最後一輪首家最大一組嘅張數）加俾閒家。</li>
    <li><b>升級</b>（閒家總分）：0 分 → 莊家方升 3 級；5–55 → 升 2；60–115 → 升 1；120–175 → 閒家上台；180 起每多 60 分閒家多升 1 級。1 打 4 守住升級加倍。</li>
    <li><b>做莊</b>：莊家方守住，下一局由<b>朋友</b>做莊（1 打 4 守住就莊家繼續做）；閒家上台就由莊家下家（閒家）做莊。</li>
    <li><b>贏</b>：第一個打過 A 嘅玩家贏成場。</li>
    <li><b>網上玩</b>：一個人揀「網上開房」攞房間碼，其他人喺自己部機揀「加入房間」。開房嗰部機做主機，唔好閂咗個網頁。有人斷線電腦會代打，用同一個名再入就接返。</li>
  </ul>
  <div class="btnrow"><button id="mClose">關閉</button></div>`);
  $('#mClose').onclick = () => {
    if (G.phase === 'setup') showSetup();
    else if (G.phase === 'lobby') { if (NET.mode === 'host') showHostLobby(); else if (NET.seat != null) showClientLobby(); else showSetup(); }
    else closeInfoModal();
  };
}

function showSetup(tab) {
  if (NET.mode !== 'local') netReset();
  G.token++;
  G.phase = 'setup';
  let saved = null, netSaved = null;
  try { saved = JSON.parse(localStorage.getItem('zpy_cfg') || 'null'); } catch (e) { saved = null; }
  try { netSaved = JSON.parse(localStorage.getItem('zpy_net') || 'null'); } catch (e) { netSaved = null; }
  const urlRoom = new URLSearchParams(location.search).get('room');
  tab = tab || (urlRoom ? 'join' : localStorage.getItem('zpy_tab') || 'local');
  localStorage.setItem('zpy_tab', tab);
  const humans = saved ? saved.humans : 1;
  const names = saved ? saved.names : ['玩家1', '玩家2', '玩家3', '玩家4', '玩家5'];
  const myName = (netSaved && netSaved.name) || names[0] || '玩家';
  const speedSel = id => `<select id="${id}"><option value="350">快</option><option value="750">中</option><option value="1300">慢</option></select>`;
  const tabs = `<div class="tabs">${[['local', '本機玩'], ['host', '網上開房'], ['join', '加入房間']]
    .map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'local') {
    body = `<div class="frow">真人玩家：<select id="sHum">${[0, 1, 2, 3, 4, 5].map(n => `<option value="${n}">${n === 0 ? '0（睇電腦玩）' : n + ' 人'}</option>`).join('')}</select>
      電腦速度：${speedSel('sSpd')}</div>
    <div id="sNames"></div>
    <p class="dim">多過一個真人：輪流用同一部電腦玩，輪到邊個就會彈出提示，其他人唔好偷睇。</p>
    <div class="btnrow"><button id="sRules" class="sec">規則</button><button id="sGo">開始遊戲</button></div>`;
  } else if (tab === 'host') {
    body = `<div class="frow">你嘅名：<input id="sMe" maxlength="8" value="${esc(myName)}"></div>
    <div class="frow">電腦速度：${speedSel('sSpd')}</div>
    <p class="dim">開房之後會有個<b>房間碼</b>。朋友喺自己部機打開同一個網址，揀「加入房間」再輸入房間碼就得（最多 5 人，冇人嘅位由電腦玩）。你部機做主機，打緊嗰陣唔好閂咗呢個網頁。</p>
    <div class="btnrow"><button id="sRules" class="sec">規則</button><button id="sGo">開房</button></div>`;
  } else {
    const code = urlRoom || (netSaved && netSaved.code) || '';
    body = `<div class="frow">你嘅名：<input id="sMe" maxlength="8" value="${esc(myName)}"></div>
    <div class="frow">房間碼：<input id="sCode" maxlength="4" class="codebox" value="${esc(code.toUpperCase())}" placeholder="ABCD"></div>
    <p class="dim">問開房嗰位朋友攞 4 個字嘅房間碼。斷咗線用返同一個名再入，就會坐返原本個位。</p>
    <div class="btnrow"><button id="sRules" class="sec">規則</button><button id="sGo">入房</button></div>`;
  }
  showModal(`<h1 class="logo">找朋友</h1><p class="dim center">五人 · 三副牌 · 七張底</p>${tabs}${body}`);
  document.querySelectorAll('.tab').forEach(b => { b.onclick = () => showSetup(b.dataset.tab); });
  $('#sRules').onclick = showRules;
  const sSpd = $('#sSpd');
  if (sSpd) sSpd.value = String(saved ? saved.speed : 750);
  const saveNet = (name, code) => localStorage.setItem('zpy_net', JSON.stringify({ name, code: code || (netSaved && netSaved.code) || '' }));
  if (tab === 'host') {
    $('#sGo').onclick = () => {
      const me = ($('#sMe').value || '').trim().slice(0, 8) || '玩家';
      saveNet(me);
      hostOpen(me, +sSpd.value);
    };
    return;
  }
  if (tab === 'join') {
    const go = () => {
      const me = ($('#sMe').value || '').trim().slice(0, 8) || '玩家';
      const code = ($('#sCode').value || '').trim().toUpperCase();
      if (code.length !== 4) { toast('請輸入 4 個字嘅房間碼'); return; }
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
      ? `<div class="frow">👤 座位 ${i + 1}：<input id="sN${i}" maxlength="8" value="${esc(names[i] || '玩家' + (i + 1))}"></div>`
      : `<div class="frow dim">🤖 座位 ${i + 1}：${AI_NAMES[i]}</div>`).join('');
  };
  sHum.onchange = draw; draw();
  $('#sGo').onclick = () => {
    const h = +sHum.value;
    const nms = [0, 1, 2, 3, 4].map(i => (i < h ? (($(`#sN${i}`).value || '').trim() || '玩家' + (i + 1)) : AI_NAMES[i]));
    const keep = [0, 1, 2, 3, 4].map(i => (i < h ? nms[i] : (names[i] || '玩家' + (i + 1))));
    localStorage.setItem('zpy_cfg', JSON.stringify({ humans: h, names: keep, speed: +sSpd.value }));
    newMatch({ speed: +sSpd.value, players: nms.map((n, i) => ({ name: n, human: i < h })) });
  };
}

/* ================= 啟動 ================= */
window.addEventListener('load', () => {
  $('#btnLast').onclick = showLastTrick;
  $('#btnKitty').onclick = showKitty;
  $('#btnRules').onclick = showRules;
  G.hintMode = localStorage.getItem('zpy_hint') || 'auto';
  $('#btnHint').textContent = HINT_LABEL[G.hintMode];
  $('#btnHint').onclick = () => setHintMode({ auto: 'must', must: 'off', off: 'auto' }[G.hintMode]);
  $('#table').addEventListener('click', e => {
    const b = e.target.closest('.nb');
    if (!b) return;
    const set = G.notes[G.viewer][+b.dataset.p], s = b.dataset.s;
    if (set.has(s)) set.delete(s); else set.add(s);
    renderTable();
  });
  $('#btnNew').onclick = () => {
    const q = NET.mode === 'host' ? '確定要散房？（其他人會斷線）' : NET.mode === 'client' ? '確定要離開房間？' : '確定要開過新遊戲？';
    if (G.phase === 'setup' || confirm(q)) showSetup();
  };
  window.addEventListener('resize', () => { if (G.players.length) renderHand(); });
  showSetup();
});
