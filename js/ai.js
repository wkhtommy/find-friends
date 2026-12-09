'use strict';
/* =========================================================
 * 找朋友 — 電腦玩家
 * ========================================================= */
const AI = (() => {
  const cnt = (cards, key) => { let n = 0; for (const c of cards) if (cardKey(c) === key) n++; return n; };
  const uniq = cards => { const m = new Map(); for (const c of cards) if (!m.has(cardKey(c))) m.set(cardKey(c), c); return [...m.values()]; };
  const best = (arr, f) => arr.reduce((b, x) => (f(x) > f(b) ? x : b));

  // 對玩家 p 嚟講，仲未見過（唔喺自己手、未出過）嘅張數
  function unseen(G, p, key) {
    let n = 3 - (G.played.get(key) || 0) - cnt(G.players[p].hand, key);
    if (p === G.dealer && G.phase === 'play') n -= cnt(G.kitty, key);
    return Math.max(0, n);
  }
  // 呢組牌（u 張一格，最大係 top）喺 suit 入面係咪已經最大
  function isTop(G, p, u, top, suit) {
    const ctx = G.ctx;
    for (const k of ALL_IDS) {
      if (effSuit(k, ctx) !== suit) continue;
      if (cardIdx(k, ctx) <= top) continue;
      if (unseen(G, p, cardKey(k)) >= u) return false;
    }
    return true;
  }
  // 混合拖拉機：其他人（合埋計）仲有冇可能湊到一條同款而更大嘅
  function mixBeatable(G, p, comp, suit, top) {
    const ctx = G.ctx, best = new Map();
    for (const k of ALL_IDS) {
      if (effSuit(k, ctx) !== suit) continue;
      const i = cardIdx(k, ctx), n = unseen(G, p, cardKey(k));
      best.set(i, Math.max(best.get(i) || 0, n));
    }
    for (const t of best.keys()) {
      if (t <= top) continue;
      let ok = true, threes = 0;
      for (let k = 0; k < comp.len; k++) {
        const n = best.get(t - k) || 0;
        if (n < 2) { ok = false; break; }
        if (n >= 3) threes++;
      }
      if (ok && threes >= comp.n3) return true;
    }
    return false;
  }
  // 副牌大牌型（三條、拖拉機、混合拖拉機）未必最大，但要有人「同一個人」揸住更大嘅同款先打得贏，機會唔大。
  // 估計被人打贏嘅機率（大約：其他四家平均分晒未見嘅牌）
  function beatProb(G, p, comp, s) {
    if (comp.mix) return mixBeatable(G, p, comp, s, comp.top) ? 0.12 : 0;
    const ctx = G.ctx, at = new Map();
    for (const k of ALL_IDS) if (effSuit(k, ctx) === s) at.set(cardIdx(k, ctx), unseen(G, p, cardKey(k)));
    // 某一個人有齊一格（對子／三條）嘅機會
    const pr = n => comp.u === 3 ? (n >= 3 ? 1 / 64 : 0) : (n >= 3 ? 0.156 : n === 2 ? 0.0625 : 0);
    let safe = 1;
    for (const top of at.keys()) {
      if (top <= comp.top) continue;
      let q = 4;
      for (let k = 0; k < comp.len; k++) q *= pr(at.get(top - k) || 0);
      safe *= 1 - Math.min(1, q);
    }
    return 1 - safe;
  }
  function isTopComp(G, p, comp, suit) {
    return comp.mix ? !mixBeatable(G, p, comp, suit, comp.top) : isTop(G, p, comp.u, comp.top, suit);
  }
  function isFriendCard(G, c) { const f = G.friend.card; return !!f && c.suit === f.suit && c.rank === f.rank; }
  // 叫「第 N 張」通常代表莊家自己有 N-1 張；估計莊家仲未出嘅張數
  function dealerCopiesLeft(G) {
    const f = G.friend;
    return Math.max(0, f.n - 1 - (f.byDealer || 0));
  }
  // 自己（好大機會）就係朋友
  function candidate(G, p) {
    const f = G.friend;
    if (!f.card || f.resolved || p === G.dealer) return false;
    const rem = f.n - f.seen;
    const h = cnt(G.players[p].hand, cardKey(f.card));
    return rem >= 1 && h >= 1 && h >= rem - dealerCopiesLeft(G);
  }
  // 而家出呢張就即刻變朋友
  function canReveal(G, p) {
    const f = G.friend;
    return !!f.card && !f.resolved && p !== G.dealer && f.n - f.seen === 1 && cnt(G.players[p].hand, cardKey(f.card)) >= 1;
  }
  /* ---------- 跳唔跳出嚟做朋友 ----------
   * 手上有朋友牌唔一定即刻跳出嚟：真人好多時會先攞分、睇下比分先決定。
   *  - 牌好（主多、大牌多）→ 傾向跳出嚟幫莊家
   *  - 閒家已經攞咗好多分、莊家方好難守 → 唔跳，留喺閒家一齊贏
   *  - 比分平衡就未必跳：大家都唔升級，至少唔輸
   * 每個電腦每局有自己嘅「性格」（隨機），所以冇一定。 */
  function jumpBias(G, p) {
    if (!G.aiBias || G.aiBias.hand !== G.handNo) G.aiBias = { hand: G.handNo, v: [0, 1, 2, 3, 4].map(() => Math.random() * 1.6 - 0.8) };
    return G.aiBias.v[p];
  }
  function wantJoin(G, p) {
    const ctx = G.ctx, hand = G.players[p].hand, n = hand.length;
    if (!n) return true;
    // 牌力：主牌比例、王同級牌
    const T = hand.filter(c => effSuit(c, ctx) === 'T');
    const big = T.filter(c => c.suit === 'J' || c.rank === ctx.level).length;
    let sc = (T.length / n - 0.36) * 4 + (big / n) * 3;
    // 比分：除咗莊家同自己，其他人已經攞咗幾多分（跳出嚟之後佢哋就係閒家）
    let others = 0, taken = 0;
    G.players.forEach((pl, i) => { taken += pl.points; if (i !== G.dealer && i !== p) others += pl.points; });
    const left = Math.max(0, 300 - taken);
    const proj = others + left * 0.45;                       // 估跳出嚟之後閒家最後大約有幾多分
    if (proj >= 120) sc -= (proj - 110) / 40;                // 莊家方好難守：唔跳
    else if (proj <= 80) sc += 0.5;                          // 莊家方穩：跳出嚟一齊升級
    return sc + jumpBias(G, p) > 0;
  }

  /* ---------- 估朋友（概率） ----------
   * 朋友未現身之前，每個電腦都會估邊個係朋友：
   *  - 自己手上有叫嗰隻牌：其他人都可能有，唔一定輪到自己做朋友
   *  - 有人主動俾分落莊家贏緊嗰輪 → 好可能係朋友；有人同莊家搶、俾分落其他人 → 多數係閒家
   * G.susp[q] 記住每個人「似朋友」嘅程度（由 observe 更新）
   */
  function susp(G, q) { return (G.susp && G.susp[q]) || 0; }
  // 玩家 p 自己做到朋友嘅機會
  function selfFriendProb(G, p) {
    const f = G.friend;
    if (!f.card || p === G.dealer) return 0;
    const key = cardKey(f.card);
    const h = cnt(G.players[p].hand, key);
    if (!h) return 0;
    if (!wantJoin(G, p)) return 0.05;   // 暫時唔想跳出嚟：當自己係閒家咁打
    const others = Math.max(0, unseen(G, p, key) - dealerCopiesLeft(G));
    let prob = Math.min(1, h / (h + others * 0.2));
    // 見到其他人似朋友（俾分落莊家），自己就未必係
    const maxOther = Math.max(0, ...[0, 1, 2, 3, 4].filter(q => q !== p && q !== G.dealer).map(q => susp(G, q)));
    prob *= Math.exp(-0.6 * maxOther);
    return Math.max(0.05, Math.min(0.95, prob));
  }
  // 由 p 角度：q 係朋友嘅機會（假設 p 自己唔係）
  function otherFriendProb(G, p, q) {
    const pool = [0, 1, 2, 3, 4].filter(x => x !== G.dealer && x !== p);
    const w = x => Math.exp(susp(G, x));
    return w(q) / pool.reduce((a, x) => a + w(x), 0);
  }
  // 1 = 自己友, -1 = 對頭；朋友未出現時用概率估計（-1..1）
  function relation(G, p, q) {
    if (p === q) return 1;
    if (G.friend.resolved) return G.team.includes(p) === G.team.includes(q) ? 1 : -1;
    if (p === G.dealer) return 2 * otherFriendProb(G, p, q) - 1;
    const Pp = selfFriendProb(G, p);
    if (q === G.dealer) return 2 * Pp - 1;
    // 兩個都係閒家先同一隊
    const same = (1 - Pp) * (1 - otherFriendProb(G, p, q));
    return 2 * same - 1;
  }
  // 每次有人出牌之前調用：由佢點出牌估佢似唔似朋友
  function observe(G, p, cards) {
    if (!G.susp) G.susp = [0, 0, 0, 0, 0];
    const f = G.friend, plays = G.trick.plays;
    if (f.resolved || !f.card || p === G.dealer || !plays.length) return;
    const ctx = G.ctx, ld = G.trick.lead;
    let bestV = -1, w = null;
    for (const pl of plays) { const v = matchValue(pl.cards, ld, ctx); if (v !== null && v > bestV) { bestV = v; w = pl.player; } }
    const pts = sumPts(cards);
    const followed = cards.every(c => effSuit(c, ctx) === ld.suit);
    const v = matchValue(cards, ld, ctx);
    const beats = v !== null && v > bestV;
    if (w === G.dealer) {
      if (beats) G.susp[p] -= 0.8;                       // 同莊家搶
      else if (pts > 0) G.susp[p] += followed ? 0.2 : 1.2; // 俾分落莊家（墊分最明顯）
    } else {
      if (!beats && pts > 0 && !followed) G.susp[p] -= 0.6; // 墊分俾其他人
      if (beats && plays.some(pl => pl.player === G.dealer)) G.susp[p] -= 0.3; // 蓋過莊家
    }
  }
  // 已知絕門，或者估莊家絕咗叫朋友嗰門（約定俗成），直至見到佢出過嗰門
  function likelyVoid(G, q, s) {
    if (G.voids[q].has(s)) return true;
    const f = G.friend.card;
    return q === G.dealer && !!f && f.suit === s && !(G.shown && G.shown[q].has(s));
  }
  function cost(c, ctx) {
    return effSuit(c, ctx) === 'T' ? 18 + cardIdx(c, ctx) * 1.5 : cardIdx(c, ctx) + (c.rank === 14 ? 3 : 0);
  }

  /* ---------- 亮主 ---------- */
  // 評估手上可以亮嘅主：返回最好嘅選項同分數
  function bestBid(G, p) {
    const hand = G.players[p].hand, lvl = G.bidLevel, cur = G.bid;
    if (cur && cur.player === p) return null;
    const opts = bidOptions(hand, lvl).filter(o => !cur || o.strength > cur.strength);
    if (!opts.length) return null;
    let b = null;
    for (const o of opts) {
      const ctx = { trumpSuit: o.suit, level: lvl };
      let sc = 0;
      for (const c of hand) {
        if (effSuit(c, ctx) !== 'T') continue;
        sc += 1;
        if (c.suit === 'J') sc += 0.7; else if (c.rank === lvl) sc += 0.4; else if (c.rank >= 13) sc += 0.3;
      }
      if (!o.suit) sc = sc * 1.2 + hand.filter(c => c.rank === 14 && lvl !== 14).length * 0.6;
      sc += o.count * 0.3;
      if (!b || sc > b.sc) b = { o, sc };
    }
    return b;
  }
  // 輪流亮主（多個真人時用）
  function bid(G, p) {
    const b = bestBid(G, p);
    if (!b) return null;
    const thr = G.bid ? 13 : (G.bidPasses >= 4 ? 0 : 10.5);
    return b.sc >= thr ? b.o : null;
  }
  // 發牌時搶亮：只睇已經攞到嘅牌，按比例估；太早唔亮，有啲猶豫
  function bidLive(G, p, final) {
    const n = G.players[p].hand.length;
    if (!final && n < 10) return null;
    const b = bestBid(G, p);
    if (!b) return null;
    const frac = n / 31;
    let thr = G.bid ? 13 * frac : 10.5 * frac + (final ? 0 : 1.2);
    if (final && !G.bid) thr = 7;       // 發完都冇人亮，降低要求免得重新洗牌
    return b.sc >= thr ? b.o : null;
  }

  /* ---------- 扣底 ---------- */
  // 常用策略（唔係規則）：扣底時盡量絕一門，然後叫嗰門嘅 A 做朋友；但唔好埋太多分落底
  function planVoid(G, p) {
    const ctx = G.ctx, hand = G.players[p].hand;
    const callRank = ctx.level === 14 ? 13 : 14;
    let b = null;
    for (const s of SUITS) {
      if (s === ctx.trumpSuit) continue;
      const cs = hand.filter(c => effSuit(c, ctx) === s);
      const haveA = cnt(hand, s + callRank);
      if (haveA >= 2) continue;
      const pairsOf = list => groupCards(list, ctx).filter(g => g.cards.length >= 2).length;
      // 嗰門有好牌型（拖拉機、混合拖拉機、三條）就唔好為咗絕門而扣晒，考慮第二門
      const structOf = list => decompose(list, ctx).reduce((a, c) => a + (c.len >= 2 ? compSize(c) * 5 : c.u === 3 ? 12 : 0), 0);
      // 方案一：成門扣晒（絕門），叫第 1 張 A
      if (cs.length <= 7 && sumPts(cs) <= 25) {
        const sc = -cs.length * 3 - sumPts(cs) * 0.6 - haveA * 12 - pairsOf(cs) * 4 - structOf(cs) + Math.random() * 2;
        if (!b || sc > b.sc) b = { sc, suit: s, cards: cs };
      }
      // 方案二：自己有一張 A，留低 A 同一張細牌，其餘扣晒，叫第 2 張 A；
      // 莊家先出自己隻 A，之後出細牌俾朋友用 A 上手
      if (haveA === 1 && cs.length >= 2) {
        const ace = cs.find(c => c.rank === callRank);
        const low = cs.filter(c => c !== ace).sort((x, y) => (cardIdx(x, ctx) + cardPoints(x) * 2) - (cardIdx(y, ctx) + cardPoints(y) * 2))[0];
        const dis = cs.filter(c => c !== ace && c !== low);
        if (dis.length <= 7 && sumPts(dis) <= 25) {
          const sc = -dis.length * 3 - sumPts(dis) * 0.6 - pairsOf(dis) * 4 - structOf(dis) - 1 + Math.random() * 2;
          if (!b || sc > b.sc) b = { sc, suit: s, cards: dis };
        }
      }
    }
    return b;
  }
  function discard(G, p) {
    const ctx = G.ctx, hand = G.players[p].hand;
    let pre = [];
    G.aiPlan = null;
    if (Math.random() < 0.85) {
      const plan = planVoid(G, p);
      if (plan) { pre = plan.cards; G.aiPlan = { dealer: p, hand: G.handNo, suit: plan.suit }; }
    }
    const len = {}; for (const c of hand) { const s = effSuit(c, ctx); len[s] = (len[s] || 0) + 1; }
    const gc = new Map(); for (const c of hand) gc.set(cardKey(c), (gc.get(cardKey(c)) || 0) + 1);
    const score = c => {
      const s = effSuit(c, ctx);
      if (s === 'T') return 1000 + cardIdx(c, ctx);
      let v = cardIdx(c, ctx) * 2;
      if (c.rank === 14) v += 40;
      v += cardPoints(c) * 2.5;
      if (gc.get(cardKey(c)) >= 2) v += 30;
      v += len[s] * 2;
      return v;
    };
    const preIds = new Set(pre.map(c => c.id));
    const keepSuit = G.aiPlan ? G.aiPlan.suit : null;  // 留低嘅 A 同細牌唔好再扣
    const rest = hand.filter(c => !preIds.has(c.id)).sort((a, b) => (effSuit(a, ctx) === keepSuit) - (effSuit(b, ctx) === keepSuit) || score(a) - score(b));
    return [...pre, ...rest].slice(0, 7);
  }

  /* ---------- 叫朋友 ---------- */
  function callFriend(G, p) {
    const ctx = G.ctx, hand = G.players[p].hand;
    const plan = G.aiPlan;
    if (plan && plan.dealer === p && plan.hand === G.handNo) {
      const rank = ctx.level === 14 ? 13 : 14;
      const have = cnt(hand, plan.suit + rank);
      const left = hand.filter(c => effSuit(c, ctx) === plan.suit).length;
      if (have < 3 && left <= 2) return { suit: plan.suit, rank, n: have + 1 };
    }
    let b = null;
    for (const s of SUITS) {
      if (s === ctx.trumpSuit) continue;
      const rank = ctx.level === 14 ? 13 : 14;
      const have = cnt(hand, s + rank);
      if (have >= 3) continue;
      const len = hand.filter(c => effSuit(c, ctx) === s).length;
      const sc = (have === 0 ? 10 : 0) - have * 3 - len * 0.8 + Math.random() * 2;
      if (!b || sc > b.sc) b = { sc, suit: s, rank, n: have + 1 };
    }
    if (!b) { const h = cnt(hand, 'J16'); b = { suit: 'J', rank: 16, n: Math.min(3, h + 1) }; }
    return { suit: b.suit, rank: b.rank, n: b.n };
  }

  /* ---------- 組合跟牌 ---------- */
  function buildStructured(cards, lead, ctx, mode) {
    const n = lead.n;
    const groups = groupCards(cards, ctx);
    const out = [];
    let need3 = 0, need2 = 0;
    const dir = mode === 'high' ? 'high' : 'low';
    for (const comp of lead.comps) {
      if (comp.len >= 2) {
        const r = findComp(groups, comp, dir);
        if (r) { out.push(...takeComp(r)); continue; }
      }
      if (comp.mix) { need3 += comp.n3; need2 += comp.n2; }
      else if (comp.u === 3) need3 += comp.len; else if (comp.u === 2) need2 += comp.len;
    }
    const gkey = g => {
      const pts = g.cards.length ? cardPoints(g.cards[0]) : 0;
      if (mode === 'high') return -g.idx;
      if (mode === 'points') return -pts * 10 + g.idx;
      return g.idx + pts * 1.2;
    };
    const gs = [...groups].sort((a, b) => gkey(a) - gkey(b));
    for (const g of gs) { if (need3 <= 0) break; if (g.cards.length >= 3) { out.push(...g.cards.splice(0, 3)); need3--; } }
    need2 += need3;
    for (const g of gs) { if (need2 <= 0) break; if (g.cards.length >= 2) { out.push(...g.cards.splice(0, 2)); need2--; } }
    const rest = [];
    for (const g of groups) for (const c of g.cards) rest.push({ c, g: g.cards.length });
    const skey = x => {
      const i = cardIdx(x.c, ctx), pts = cardPoints(x.c);
      if (mode === 'high') return -i;
      if (mode === 'points') return -pts * 10 + i + (x.g > 1 ? 3 : 0);
      return i + pts * 1.2 + (x.g > 1 ? 4 : 0);
    };
    rest.sort((a, b) => skey(a) - skey(b));
    for (const x of rest) { if (out.length >= n) break; out.push(x.c); }
    return out;
  }
  function pickFill(cards, need, ctx, mode) {
    const gc = new Map(); cards.forEach(c => gc.set(cardKey(c), (gc.get(cardKey(c)) || 0) + 1));
    const len = {}; cards.forEach(c => { const s = effSuit(c, ctx); len[s] = (len[s] || 0) + 1; });
    const key = c => {
      const t = effSuit(c, ctx) === 'T', i = cardIdx(c, ctx), pts = cardPoints(c), pair = gc.get(cardKey(c)) > 1;
      // 墊分俾隊友：短門嘅分先墊（長門留住組合同分遲啲用）
      if (mode === 'points') return (t ? 40 : 0) - pts * 3 + i * 0.5 + (pair ? 3 : 0) + len[effSuit(c, ctx)] * 0.4;
      return (t ? 40 : 0) + i + pts * 1.5 + (pair ? 5 : 0);
    };
    return [...cards].sort((a, b) => key(a) - key(b)).slice(0, need);
  }
  function genCands(G, p) {
    const ctx = G.ctx, hand = G.players[p].hand, lead = G.trick.lead, n = lead.n;
    const H = hand.filter(c => effSuit(c, ctx) === lead.suit);
    const out = [];
    if (H.length >= n) {
      if (n === 1) uniq(H).forEach(c => out.push([c]));
      else for (const m of ['low', 'high', 'points']) out.push(buildStructured(H, lead, ctx, m));
    } else {
      const rest = hand.filter(c => effSuit(c, ctx) !== lead.suit), need = n - H.length;
      for (const m of ['low', 'points']) out.push([...H, ...pickFill(rest, need, ctx, m)]);
      if (H.length === 0 && lead.suit !== 'T') {
        const T = hand.filter(c => effSuit(c, ctx) === 'T');
        if (T.length >= n) {
          if (n === 1) uniq(T).forEach(c => out.push([c]));
          else for (const m of ['low', 'high']) out.push(buildStructured(T, lead, ctx, m));
        }
      }
    }
    const seen = new Set(), res = [];
    for (const cs of out) {
      if (cs.length !== n) continue;
      const k = cs.map(c => c.id).sort((a, b) => a - b).join(',');
      if (seen.has(k)) continue;
      seen.add(k);
      if (validateFollow(hand, cs, lead, ctx) === null) res.push(cs);
    }
    if (!res.length) {
      console.warn('AI 搵唔到合法跟牌，用後備方案');
      res.push(H.length >= n ? buildStructured(H, lead, ctx, 'low') : [...H, ...pickFill(hand.filter(c => effSuit(c, ctx) !== lead.suit), n - H.length, ctx, 'low')]);
    }
    return res;
  }

  /* ---------- 出牌（首家） ---------- */
  // 一對／三張大鬼（或者細鬼）：好多時拆開一張張打，留返其他做後手
  function splitJokers(cards) {
    if (cards.length >= 2 && cards.every(c => c.suit === 'J' && c.rank === cards[0].rank) && Math.random() < 0.55) return [cards[0]];
    return cards;
  }
  function lead(G, p) {
    const ctx = G.ctx, hand = G.players[p].hand;
    const fc = hand.find(c => isFriendCard(G, c));
    // 朋友：手上嘅朋友牌最大先出嚟現身（贏到呢輪）；否則留住做上手牌
    if (canReveal(G, p) && wantJoin(G, p) && isTop(G, p, 1, cardIdx(fc, ctx), effSuit(fc, ctx)) && Math.random() < 0.7) return [fc];
    // 莊家：叫咗第 N 張而自己有前面幾張，先出自己嗰張（佔第 1 張），朋友之後先上手
    if (p === G.dealer && fc && !G.friend.resolved && G.friend.n - G.friend.seen >= 2 &&
        isTop(G, p, 1, cardIdx(fc, ctx), effSuit(fc, ctx))) return [fc];
    const bySuit = {};
    for (const c of hand) { const s = effSuit(c, ctx); (bySuit[s] = bySuit[s] || []).push(c); }
    const opps = [0, 1, 2, 3, 4].filter(q => q !== p && relation(G, p, q) !== 1);
    const avoidF = (candidate(G, p) || canReveal(G, p)) ? (c => isFriendCard(G, c)) : (() => false);
    const trumpHeavy = bySuit.T && bySuit.T.length >= hand.length * 0.5;
    const n = hand.length;
    const suitLeft = s => ALL_IDS.reduce((a, k) => a + (effSuit(k, ctx) === s ? unseen(G, p, cardKey(k)) : 0), 0);
    // 莊家嘅朋友（已現身）：幫莊家攞分、壓住閒家，A 同好牌型可以早啲打
    const amFriend = p !== G.dealer && G.friend.resolved && G.team.includes(p);
    let b = null;
    for (const s in bySuit) {
      for (const comp of decompose(bySuit[s], ctx)) {
        if (comp.cards.some(avoidF)) continue;
        const big = s !== 'T' && comp.u >= 2 && (comp.len >= 2 || comp.u === 3);   // 副牌三條／拖拉機／混合拖拉機
        let lose = 0;
        if (!isTopComp(G, p, comp, s)) {
          if (!big) continue;
          lose = beatProb(G, p, comp, s);
          // 冇分嘅牌型就算有機會被人打贏都值得出（迫對手拆對）；有分就要穩陣啲
          if (lose > (sumPts(comp.cards) ? 0.3 : 0.65)) continue;
        }
        let sc = compSize(comp) * 10 * (1 - lose) + sumPts(comp.cards) * (0.3 - lose * 3);
        // 副牌大牌型優先打：對手好難跟到同款，迫佢哋拆對
        if (big) sc += 6 + Math.random() * 6;
        if (s === 'T') {
          // 最大嘅主唔使一開波就打：前期多數留住（後手、保底、殺分），後期或者主牌多先慢慢打
          let hold = n > 18 ? 34 : n > 10 ? 22 : 8;
          if (trumpHeavy) hold -= 12;
          if (p === G.dealer) hold -= 8;   // 莊家主牌多，有時要早啲吊主
          sc -= hold * (0.6 + Math.random() * 0.8);
        } else if (opps.some(q => likelyVoid(G, q, s))) sc -= 25;
        else if (amFriend) sc += 6;
        else if (comp.u === 1 && n > 10 && Math.random() < 0.25 && suitLeft(s) >= 16) sc -= 100;   // 有時留住最大嘅副牌（嗰門仲多牌、未有人絕），等有分先搶
        sc += Math.random() * 8 - 4;
        if (!b || sc > b.sc) b = { sc, cards: comp.cards, s, comp };
      }
      // 甩牌：同一門有幾組肯定最大嘅牌（例如 AA，加上 K Q J 出晒之後嘅 1010），可以一齊出。
      // 唔係次次都甩：有時留住慢慢打，保住控制權
      const tops = decompose(bySuit[s], ctx).filter(comp => !comp.cards.some(avoidF) && isTopComp(G, p, comp, s));
      if (tops.length >= 2) {
        const cards = tops.flatMap(comp => comp.cards);
        const li = analyzePlay(cards, ctx);
        if (li && li.comps.every(comp => isTopComp(G, p, comp, s))) {
          let sc = cards.length * 10 + sumPts(cards) * 0.5 + 6;
          if (s === 'T') {
            let hold = n > 18 ? 34 : n > 10 ? 22 : 8;
            if (trumpHeavy) hold -= 12;
            if (p === G.dealer) hold -= 8;
            sc -= hold * (0.6 + Math.random() * 0.8) * (1 + cards.length * 0.15);
          } else if (opps.some(q => likelyVoid(G, q, s))) sc -= 25 + cards.length * 4;
          if (Math.random() < 0.2) sc -= 100;
          sc += Math.random() * 8 - 4;
          if (!b || sc > b.sc) b = { sc, cards, s, throw: true };
        }
      }
      // 副牌有 A（或者其他肯定最大嘅牌）又有大牌型（拖拉機、混合拖拉機、三條）：
      // 開局通常未有人絕呢門，可以 A 先打再出大牌型，或者直接甩「A + 大牌型」擴大優勢。
      // 甩唔成功只會被迫出打得過嗰組（即係本來都會出嘅大牌型），所以值得試。
      if (s !== 'T' && tops.length && !opps.some(q => likelyVoid(G, q, s))) {
        let bc = null;
        for (const comp of decompose(bySuit[s], ctx)) {
          if (comp.cards.some(avoidF) || comp.u < 2 || (comp.len < 2 && comp.u !== 3) || isTopComp(G, p, comp, s)) continue;
          const lose = beatProb(G, p, comp, s);
          if (lose > (sumPts(comp.cards) ? 0.3 : 0.65)) continue;
          const v = compSize(comp) * (1 - lose);
          if (!bc || v > bc.v) bc = { comp, v };
        }
        const cards = bc && [...tops.flatMap(c => c.cards), ...bc.comp.cards];
        const li = cards && analyzePlay(cards, ctx);
        if (li && li.comps.length > 1) {
          let safe = 1;
          for (const comp of li.comps) if (!isTopComp(G, p, comp, s)) safe *= 1 - beatProb(G, p, comp, s);
          const early = n > 18 ? 1 : n > 10 ? 0.7 : 0.4;
          const base = bc.v * 10 + sumPts(bc.comp.cards) * 0.3 + 12;   // 同單獨出大牌型差唔多（見上面）
          const topN = tops.reduce((a, c) => a + c.cards.length, 0);
          let sc, pick;
          if (Math.random() < 0.3) {
            // A 先打（下一手再出大牌型）
            pick = { cards: tops.reduce((a, c) => (compSize(c) > compSize(a) ? c : a)).cards };
            sc = base + 4 * early;
          } else {
            pick = { cards, throw: true };
            sc = base + (topN * 10 + 6) * safe * early;
          }
          if (amFriend) sc += 6;
          sc += Math.random() * 8 - 4;
          if (!b || sc > b.sc) b = { sc, s, ...pick };
        }
      }
    }
    if (b && b.throw && b.sc > 0) return b.cards;
    if (b && b.sc > 0) return splitJokers(b.cards);

    const lowKey = c => cardIdx(c, ctx) + cardPoints(c) * 1.5;
    // 冇好牌打、想俾自己友（例如莊家）上手：出佢已經絕咗嗰門嘅細單張，等佢殺；
    // 唔好出佢明知未絕嘅門（嗰門佢未必大得過）
    const mates = [0, 1, 2, 3, 4].filter(q => q !== p && G.players[q].hand.length && relation(G, p, q) > 0.5);
    const oppVoid = s => [0, 1, 2, 3, 4].filter(q => q !== p && relation(G, p, q) < 0 && likelyVoid(G, q, s)).length;
    const lowSingle = cs => {
      const k = c => cardIdx(c, ctx) + cardPoints(c) * 1.5 + breakPen(G, p, [c], hand) * 1.2;
      return cs.length ? cs.reduce((a, x) => (k(x) < k(a) ? x : a)) : null;
    };
    if (mates.length && Math.random() < 0.92) {
      let fb = null, fbOpp = null, mateVoid = false;
      for (const s of SUITS) {
        if (!mates.some(q => likelyVoid(G, q, s))) continue;
        mateVoid = true;
        const c = bySuit[s] && lowSingle(bySuit[s].filter(c => !avoidF(c)));
        if (!c) continue;
        // 對手都絕咗呢門（可能殺得更大）：盡量唔出
        if (oppVoid(s)) { if (!fbOpp) fbOpp = c; continue; }
        if (!fb || cardIdx(c, ctx) < cardIdx(fb, ctx)) fb = c;
      }
      if (fb) return [fb];
      // 莊家嘅朋友：莊家絕咗嗰門自己都冇（或者對手都絕咗）→ 掉一隻細主，等主多嘅莊家上手
      if (mateVoid && mates.includes(G.dealer) && p !== G.dealer && bySuit.T && Math.random() < 0.8) {
        const c = lowSingle(bySuit.T.filter(c => c.suit !== 'J' && !avoidF(c)));
        if (c) return [c];
      }
      if (fbOpp) return [fbOpp];
    }
    // 莊家：出朋友嗰門細牌，引朋友出嚟
    if (p === G.dealer && !G.friend.resolved && G.friend.card && G.friend.n - G.friend.seen === 1) {
      const fs = effSuit(G.friend.card, ctx);
      if (fs !== 'T' && bySuit[fs]) {
        const low = bySuit[fs].filter(c => !isFriendCard(G, c)).sort((a, c) => lowKey(a) - lowKey(c))[0];
        if (low && cardPoints(low) === 0) return [low];
      }
    }
    const nonT = Object.keys(bySuit).filter(s => s !== 'T');
    if (nonT.length) {
      let pc = null;
      for (const s of nonT) for (const comp of decompose(bySuit[s], ctx)) {
        if (comp.u >= 2 && comp.len === 1 && comp.top <= 6 && sumPts(comp.cards) === 0 && !comp.cards.some(avoidF) && !oppVoid(s)) {
          if (!pc || comp.top < pc.top) pc = comp;
        }
      }
      if (pc && Math.random() < 0.5) return pc.cards;
      // 揀門：短門略為優先；自己友絕咗嗰門（可以殺）加分；對手絕咗嗰門（會俾人殺）大減分。
      // 閒家：開局主力打莊家未絕嗰幾門（莊家要跟，殺唔到）
      const others = [0, 1, 2, 3, 4].filter(q => q !== p);
      const suitScore = s => -bySuit[s].length * 0.6 + others.reduce((a, q) => {
        if (!likelyVoid(G, q, s)) return a;
        const r = relation(G, p, q);
        return a + (r > 0 ? r * 5 : r * 12);
      }, 0);
      nonT.sort((a, c) => suitScore(c) - suitScore(a));
      // 出細單張：盡量唔拆對（拆對有代價，見 breakPen）
      for (const s of nonT) {
        const cs = bySuit[s].filter(c => cardPoints(c) === 0 && !avoidF(c));
        if (!cs.length) continue;
        const k = c => cardIdx(c, ctx) + breakPen(G, p, [c], hand) * 1.2;
        return [cs.reduce((a, c) => (k(c) < k(a) ? c : a))];
      }
      const all = nonT.flatMap(s => bySuit[s]).sort((a, c) => lowKey(a) - lowKey(c));
      return [all[0]];
    }
    const comps = decompose(bySuit.T, ctx);
    const tops = comps.filter(c => isTopComp(G, p, c, 'T'));
    if (tops.length) return splitJokers(tops[0].cards);
    const multi = comps.filter(c => c.u >= 2).sort((a, c) => a.top - c.top);
    if (multi.length) return multi[0].cards;
    return [bySuit.T.sort((a, c) => lowKey(a) - lowKey(c))[0]];
  }

  /* ---------- 出牌（跟牌） ---------- */
  // 估計呢手（價值 v）喺後面對手出完之後仲係最大嘅機會率
  function safeProb(G, p, v, ld, opsAfter) {
    if (!opsAfter.length) return 1;
    const ctx = G.ctx, suit = v >= 1000 ? 'T' : ld.suit, top = v % 1000;
    const u = ld.comps[0].u, len = ld.comps[0].len;
    if (ld.comps[0].mix) {
      // 混合拖拉機：要有人湊到同款更大先會輸
      if (!mixBeatable(G, p, ld.comps[0], suit, top)) return 1;
      const share = opsAfter.reduce((a, q) => a + (1 - relation(G, p, q)) / 2, 0) / 4;
      return Math.max(0, 1 - share * 0.5);
    }
    const share = opsAfter.reduce((a, q) => a + (1 - relation(G, p, q)) / 2, 0) / 4;
    let prob = 1;
    for (const k of ALL_IDS) {
      if (effSuit(k, ctx) !== suit || cardIdx(k, ctx) <= top) continue;
      const n = unseen(G, p, cardKey(k));
      if (n < u) continue;
      if (u === 1) prob *= Math.pow(1 - share, n);
      else prob *= 1 - share * Math.pow(0.3, u - 1) * (n - u + 1);
    }
    if (len >= 2) prob = 0.85 * prob + 0.15;
    if (ld.suit !== 'T') {
      const voidAfter = opsAfter.some(q => likelyVoid(G, q, ld.suit));
      if (suit === 'T') {
        // 已經有人殺咗：後面要再絕門先可以蓋殺
        prob = 1 - (1 - prob) * (voidAfter ? 0.8 : 0.3);
      } else {
        if (voidAfter) prob *= 0.15;
        let rem = 0;
        for (const k of ALL_IDS) if (effSuit(k, ctx) === suit) rem += unseen(G, p, cardKey(k));
        const avg = rem / 4;
        if (avg < 3) prob *= Math.pow(1 - (3 - avg) / 3 * 0.45, opsAfter.length);
      }
    }
    return Math.max(0, Math.min(1, prob));
  }

  // 留住呢張牌遲啲用嘅價值：最大嘅副牌留嚟搶分，大主（大小王等）留後手保底／摳底
  function holdVal(G, p, c, handLen) {
    if (handLen <= 1) return 0;
    const ctx = G.ctx, s = effSuit(c, ctx), i = cardIdx(c, ctx);
    if (s === 'T') {
      const topness = i - ((ctx.trumpSuit ? 15 : 2) - 3);   // 最大四級主 > 0
      if (topness <= 0) return 0;
      return topness * 2.5 * (handLen <= 8 ? 1.6 : 1);
    }
    if (isTop(G, p, 1, i, s)) return 4;
    // 未係最大但都幾大（例如 A 出咗之後嘅 K、Q）：留住遲啲可能做大牌；比佢大嘅牌仲有越多，價值越細
    let higher = 0;
    for (const k of ALL_IDS) if (effSuit(k, ctx) === s && cardIdx(k, ctx) > i) higher += unseen(G, p, cardKey(k));
    return 3.5 * Math.pow(0.72, higher);
  }
  /* 拆對／拆三條嘅代價：對子、三條（尤其大嘅、主牌、可以連成拖拉機嘅）留住遲啲有用——
   * 可以用嚟跟對、殺對，或者大嘅時候幫隊友攞分。細嘅對都值得留，寧願出單張；
   * 不過唔係死規矩：有時寧願送少少分都留對，有時又值得拆。
   * loose：今次「肯拆細對」（例如拆 33，留返大嘅單張）。 */
  function breakPen(G, p, cs, hand, loose = false) {
    const ctx = G.ctx, n = hand.length;
    if (n <= 2) return 0;
    let pen = 0;
    const seen = new Set();
    for (const c of cs) {
      const key = cardKey(c);
      if (seen.has(key)) continue;
      seen.add(key);
      const have = cnt(hand, key), use = cnt(cs, key);
      if (have < 2 || use >= have) continue;
      const s = effSuit(c, ctx), i = cardIdx(c, ctx);
      let v = s === 'T' ? 5.5 + i * 0.5 : 4.5 + i * 0.45;
      // 隔籬有對：可以連成拖拉機
      if (hand.some(x => effSuit(x, ctx) === s && Math.abs(cardIdx(x, ctx) - i) === 1 && cnt(hand, cardKey(x)) >= 2)) v += 3;
      if (have === 3) v *= use === 1 ? 0.6 : 1.2;
      if (n <= 6) v *= 0.5;
      // 長門：留住對子／三條遲啲跟對有用；短門：好快冇得跟，拆咗都冇咁可惜
      if (s !== 'T') { const len = hand.filter(x => effSuit(x, ctx) === s).length; v *= len <= 4 ? 0.6 : len >= 9 ? 1.2 : 1; }
      if (loose && s !== 'T' && i <= 6 && !(have === 2 && hand.some(x => effSuit(x, ctx) === s && Math.abs(cardIdx(x, ctx) - i) === 1 && cnt(hand, cardKey(x)) >= 2))) v *= 0.3;
      pen += v;
    }
    return pen * (0.6 + Math.random() * 0.8);
  }
  // 最後一輪：底牌分（閒家摳底／莊家保底）
  function kittyStake(G, p, n) {
    const kp = p === G.dealer ? sumPts(G.kitty) : 12;
    return kp * 2 * n;
  }

  function follow(G, p) {
    const ctx = G.ctx, T = G.trick, ld = T.lead, plays = T.plays;
    const cands = genCands(G, p);
    let bestV = -1, wi = 0;
    plays.forEach((pl, i) => { const v = matchValue(pl.cards, ld, ctx); if (v !== null && v > bestV) { bestV = v; wi = i; } });
    const curW = plays[wi].player, rel = relation(G, p, curW);
    let trickPts = plays.reduce((a, pl) => a + sumPts(pl.cards), 0);
    if (G.players[p].hand.length === ld.n) trickPts += kittyStake(G, p, Math.max(...ld.comps.map(compSize)));
    const after = 4 - plays.length;
    const laters = []; for (let k = 1; k <= after; k++) laters.push((p + k) % 5);
    const opsAfter = laters.filter(q => relation(G, p, q) < 1);
    // 後面仲有幾多分可能會墊落嚟（自己友會墊分、對手會避分）
    const F = after * 4 + 3;
    const TEMPO = 3;
    const spW = safeProb(G, p, bestV, ld, opsAfter);

    const hand = G.players[p].hand;
    const loose = Math.random() < 0.35;   // 今次肯唔肯拆細對：策略冇一定
    const info = cands.map(cs => {
      const v = matchValue(cs, ld, ctx);
      const wins = v !== null && v > bestV;
      const pts = sumPts(cs);
      // 拆開一對／三張大牌出一張：手上仲有同款可以做後手，所以代價細啲
      const dup = c => (trickPts >= 10 && cnt(hand, cardKey(c)) > cnt(cs, cardKey(c)) ? 1 : 0);
      const trumpCost = cs.filter(c => effSuit(c, ctx) === 'T').reduce((a, c) => a + cost(c, ctx) * (dup(c) ? 0.8 : 1), 0);
      const plainCost = cs.filter(c => effSuit(c, ctx) !== 'T').reduce((a, c) => a + cost(c, ctx), 0);
      let pen = plainCost * 0.25 + trumpCost * (ld.suit === 'T' ? 0.3 : 0.5);
      const stake = trickPts + pts + F;
      pen += cs.reduce((a, c) => a + (effSuit(c, ctx) === 'T' ? holdVal(G, p, c, hand.length) * (dup(c) ? 0.5 : 1) : 0), 0);
      // 副牌大牌：贏唔到就係浪費；贏到但冇分搶都唔抵
      if (!wins || (trickPts === 0 && after > 0)) pen += cs.reduce((a, c) => a + (effSuit(c, ctx) !== 'T' ? holdVal(G, p, c, hand.length) : 0), 0);
      pen += breakPen(G, p, cs, hand, loose);
      let ev;
      if (wins) {
        const sp = safeProb(G, p, v, ld, opsAfter);
        ev = sp * (stake + TEMPO) - (1 - sp) * stake - pen;
      } else if (rel > 0) {
        ev = rel * (spW * stake - (1 - spW) * stake) - pen - pts * (G.players[p].hand.length > 4 ? 0.3 : 0);
      } else {
        ev = rel * 0.85 * stake - pen;
      }
      return { cs, v, wins, pts, ev, hasF: cs.some(c => isFriendCard(G, c)) };
    });

    // 朋友唔使急住跳出嚟：只係喺朋友牌贏到呢輪先出（例如莊家出 A 嗰陣唔好跟 A 浪費）
    const reveal = canReveal(G, p) && wantJoin(G, p);
    if (reveal) {
      const f = info.filter(x => x.hasF && x.wins);
      if (f.length) return best(f, x => x.ev).cs;
      if (G.players[p].hand.length <= 3) {
        const any = info.filter(x => x.hasF);
        if (any.length) return best(any, x => x.ev).cs;
      }
    }
    let pool = info;
    if (canReveal(G, p) || candidate(G, p)) { const nf = info.filter(x => !x.hasF); if (nf.length) pool = nf; }
    return best(pool, x => x.ev + Math.random() * 0.3).cs;
  }

  function play(G, p) {
    return G.trick.plays.length === 0 ? lead(G, p) : follow(G, p);
  }

  return { bid, bidLive, discard, callFriend, play, relation, observe };
})();
