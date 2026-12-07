'use strict';
/* =========================================================
 * 找朋友 — 牌例引擎（五人三副牌）
 * ========================================================= */

const SUITS = ['S', 'H', 'C', 'D'];
const SUIT_SYM = { S: '♠', H: '♥', C: '♣', D: '♦', J: '王' };
const SUIT_NAME = { S: '葵扇', H: '紅心', C: '梅花', D: '階磚', T: '主牌', J: '王' };
const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3, J: 4, T: 9 };
const RANK_TXT = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '小王', 16: '大王'
};

// 所有唔同嘅牌（54 種）
const ALL_IDS = [];
for (const s of SUITS) for (let r = 2; r <= 14; r++) ALL_IDS.push({ suit: s, rank: r });
ALL_IDS.push({ suit: 'J', rank: 15 }, { suit: 'J', rank: 16 });

function cardKey(c) { return c.suit + c.rank; }
function cardPoints(c) { return c.rank === 5 ? 5 : (c.rank === 10 || c.rank === 13) ? 10 : 0; }
function sumPts(cs) { let s = 0; for (const c of cs) s += cardPoints(c); return s; }
function isRed(c) { return c.suit === 'H' || c.suit === 'D' || (c.suit === 'J' && c.rank === 16); }
function cardName(c) { return c.suit === 'J' ? RANK_TXT[c.rank] : SUIT_SYM[c.suit] + RANK_TXT[c.rank]; }
function suitText(s) { return s === 'T' ? '主牌' : SUIT_SYM[s] + SUIT_NAME[s]; }
function levelText(l) { return l > 14 ? '過A' : RANK_TXT[l]; }

function makeDecks(n) {
  const out = []; let id = 0;
  for (let d = 0; d < n; d++) {
    for (const s of SUITS) for (let r = 2; r <= 14; r++) out.push({ id: id++, suit: s, rank: r });
    out.push({ id: id++, suit: 'J', rank: 15 });
    out.push({ id: id++, suit: 'J', rank: 16 });
  }
  return out;
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- 主牌 / 大細 ----------
 * ctx = { trumpSuit: 'S'|'H'|'C'|'D'|null(無主), level: 2..14 }
 */
function effSuit(c, ctx) {
  if (c.suit === 'J' || c.rank === ctx.level || c.suit === ctx.trumpSuit) return 'T';
  return c.suit;
}
// 同一門入面嘅大細次序（連續數字先可以組成拖拉機）
function cardIdx(c, ctx) {
  if (c.suit === 'J') return ctx.trumpSuit ? (c.rank === 16 ? 15 : 14) : (c.rank === 16 ? 2 : 1);
  if (c.rank === ctx.level) return ctx.trumpSuit ? (c.suit === ctx.trumpSuit ? 13 : 12) : 0;
  return c.rank - 2 - (c.rank > ctx.level ? 1 : 0);
}

function sortHand(cards, ctx) {
  return [...cards].sort((a, b) => {
    const sa = effSuit(a, ctx), sb = effSuit(b, ctx);
    if (sa !== sb) return SUIT_ORDER[sa] - SUIT_ORDER[sb];
    const ia = cardIdx(a, ctx), ib = cardIdx(b, ctx);
    if (ia !== ib) return ia - ib;
    return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
  });
}

/* ---------- 牌型分析 ---------- */
// 將同一門嘅牌按「一模一樣」分組；每次都返回新陣列，可以安全 splice
function groupCards(cards, ctx) {
  const m = new Map();
  for (const c of cards) {
    const k = cardKey(c);
    if (!m.has(k)) m.set(k, { key: k, idx: cardIdx(c, ctx), cards: [] });
    m.get(k).cards.push(c);
  }
  return [...m.values()].sort((a, b) => a.idx - b.idx);
}
function idxMap(groups, u) {
  const m = new Map();
  for (const g of groups) if (g.cards.length >= u) {
    if (!m.has(g.idx)) m.set(g.idx, []);
    m.get(g.idx).push(g);
  }
  return m;
}
// 搵一條長度 len、每格至少 u 張嘅連續牌（len=1 即係單張/對/三條）
function findRun(groups, u, len, prefer = 'high', minTop = -Infinity) {
  const byIdx = idxMap(groups, u);
  let best = null;
  for (const top of byIdx.keys()) {
    if (top <= minTop) continue;
    let ok = true;
    for (let k = 1; k < len; k++) if (!byIdx.has(top - k)) { ok = false; break; }
    if (!ok) continue;
    if (!best || (prefer === 'high' ? top > best.top : top < best.top)) best = { top };
  }
  if (!best) return null;
  const run = [];
  for (let k = len - 1; k >= 0; k--) run.push(byIdx.get(best.top - k)[0]);
  return { top: best.top, run };
}
function longestRun(groups, u) {
  const byIdx = idxMap(groups, u);
  const idxs = [...byIdx.keys()].sort((a, b) => a - b);
  let best = null, start = 0;
  for (let i = 0; i < idxs.length; i++) {
    if (i > 0 && idxs[i] !== idxs[i - 1] + 1) start = i;
    const len = i - start + 1;
    if (len >= 2 && (!best || len >= best.len)) best = { len, from: start, to: i };
  }
  if (!best) return null;
  const run = [];
  for (let i = best.from; i <= best.to; i++) run.push(byIdx.get(idxs[i])[0]);
  return { top: idxs[best.to], run };
}
function takeRun(run, u) {
  const out = [];
  for (const g of run) out.push(...g.cards.splice(0, u));
  return out;
}
// 一組牌嘅張數
function compSize(c) { return c.mix ? c.n2 * 2 + c.n3 * 3 : c.u * c.len; }
function compCmp(a, b) {
  return (compSize(b) - compSize(a)) || (b.u - a.u) || (b.top - a.top);
}
/* 混合拖拉機：連續 len 格、每格對子或者三條，總共 n3 格係三條（對同三條次序唔理）。
 * 例如 99+101010（2+3）同 JJJ+QQ（3+2）係同一種牌型。 */
function findMix(groups, n3, len, prefer = 'high', minTop = -Infinity) {
  const by2 = idxMap(groups, 2);
  let best = null;
  for (const top of by2.keys()) {
    if (top <= minTop) continue;
    let ok = true, threes = 0;
    for (let k = 0; k < len; k++) {
      const gs = by2.get(top - k);
      if (!gs) { ok = false; break; }
      if (gs.some(g => g.cards.length >= 3)) threes++;
    }
    if (!ok || threes < n3) continue;
    if (!best || (prefer === 'high' ? top > best.top : top < best.top)) best = { top };
  }
  if (!best) return null;
  const run = [], us = [];
  let need3 = n3;
  for (let k = len - 1; k >= 0; k--) {
    const gs = by2.get(best.top - k), g3 = gs.find(g => g.cards.length >= 3);
    if (need3 > 0 && g3) { run.push(g3); us.push(3); need3--; }
    else { run.push(gs.find(g => g.cards.length === 2) || gs[0]); us.push(2); }
  }
  return { top: best.top, run, us };
}
// 喺 groups 入面搵一組同 comp 一樣牌型嘅牌（最大／最細，大過 minTop）
function findComp(groups, comp, prefer = 'high', minTop = -Infinity) {
  if (comp.mix) return findMix(groups, comp.n3, comp.len, prefer, minTop);
  const r = findRun(groups, comp.u, comp.len, prefer, minTop);
  return r && { top: r.top, run: r.run, us: r.run.map(() => comp.u) };
}
function takeComp(r) {
  const out = [];
  r.run.forEach((g, i) => out.push(...g.cards.splice(0, r.us[i])));
  return out;
}
// 將一手同門牌拆做：連續牌（三連／拖拉機／混合拖拉機，越長越好）> 三條 > 對子 > 單張
function decompose(cards, ctx) {
  const groups = groupCards(cards, ctx);
  const comps = [];
  const push = (u, run) => comps.push({ u, len: run.length, top: run[run.length - 1].idx, cards: takeRun(run, u) });
  for (;;) {
    // 最長嘅一段連續、每格至少兩張
    const by2 = idxMap(groups, 2);
    const idxs = [...by2.keys()].sort((a, b) => a - b);
    let best = null, start = 0;
    for (let i = 0; i < idxs.length; i++) {
      if (i > 0 && idxs[i] !== idxs[i - 1] + 1) start = i;
      if (i - start + 1 >= 2 && (!best || i - start + 1 >= best.len)) best = { len: i - start + 1, from: start, to: i };
    }
    if (!best) break;
    const run = [], us = [];
    for (let i = best.from; i <= best.to; i++) {
      const g = by2.get(idxs[i]).reduce((a, b) => (b.cards.length > a.cards.length ? b : a));
      run.push(g); us.push(g.cards.length >= 3 ? 3 : 2);
    }
    const n3 = us.filter(u => u === 3).length;
    if (n3 === 0 || n3 === us.length) { push(us[0], run); continue; }
    const top = run[run.length - 1].idx;
    comps.push({ u: 2, mix: true, len: run.length, n3, n2: run.length - n3, pat: us, top, cards: takeComp({ run, us }) });
  }
  for (const g of groups) while (g.cards.length >= 3) push(3, [g]);
  for (const g of groups) while (g.cards.length >= 2) push(2, [g]);
  for (const g of groups) while (g.cards.length >= 1) push(1, [g]);
  comps.sort(compCmp);
  return comps;
}
function compName(comp) {
  if (comp.mix) return `混合拖拉機（${comp.pat.join('+')}）`;
  if (comp.len >= 2) return comp.u === 3 ? `三連（${comp.len}組）` : `拖拉機（${comp.len}對）`;
  return comp.u === 3 ? '三條' : comp.u === 2 ? '對子' : '單張';
}
// 首家出牌分析；唔同門就返回 null
function analyzePlay(cards, ctx) {
  if (!cards.length) return null;
  const s = effSuit(cards[0], ctx);
  if (cards.some(c => effSuit(c, ctx) !== s)) return null;
  return { suit: s, n: cards.length, comps: decompose(cards, ctx) };
}
function leadDesc(lead) {
  if (lead.comps.length === 1) return compName(lead.comps[0]);
  return '甩牌（' + lead.comps.map(compName).join('＋') + '）';
}

/* ---------- 跟牌規則 ----------
 * 牌型分數 [連續牌型數（拖拉機／三連／混合拖拉機）, 三條數, 對子數]，跟牌一定要做到手上可以做到嘅最好。
 */
function structScore(cards, lead, ctx) {
  const groups = groupCards(cards, ctx);
  let tr = 0, need3 = 0, need2 = 0;
  for (const comp of lead.comps) {
    if (comp.len >= 2) {
      const r = findComp(groups, comp, 'high');
      if (r) { tr++; takeComp(r); continue; }
    }
    if (comp.mix) { need3 += comp.n3; need2 += comp.n2; }
    else if (comp.u === 3) need3 += comp.len; else if (comp.u === 2) need2 += comp.len;
  }
  let m3 = 0;
  for (const g of groups) { if (m3 >= need3) break; if (g.cards.length >= 3) { g.cards.splice(0, 3); m3++; } }
  need2 += need3 - m3;
  let m2 = 0;
  for (const g of groups) { if (m2 >= need2) break; if (g.cards.length >= 2) { g.cards.splice(0, 2); m2++; } }
  return [tr, m3, m2];
}
function lexLess(a, b) {
  for (let i = 0; i < a.length; i++) { if (a[i] !== b[i]) return a[i] < b[i]; }
  return false;
}
// 合法返回 null，否則返回錯誤訊息
function validateFollow(hand, cards, lead, ctx) {
  if (cards.length !== lead.n) return `要出 ${lead.n} 張牌（而家揀咗 ${cards.length} 張）`;
  const H = hand.filter(c => effSuit(c, ctx) === lead.suit);
  const inP = cards.filter(c => effSuit(c, ctx) === lead.suit);
  if (H.length <= lead.n) {
    if (inP.length !== H.length) return `你仲有 ${H.length} 張${suitText(lead.suit)}，要全部跟出`;
    return null;
  }
  if (inP.length !== lead.n) return `你有${suitText(lead.suit)}，一定要跟${suitText(lead.suit)}`;
  const need = structScore(H, lead, ctx), got = structScore(cards, lead, ctx);
  if (lexLess(got, need)) {
    if (got[0] < need[0]) return lead.comps.some(c => c.mix) ? '你有同款嘅混合拖拉機，一定要出' : '你有拖拉機／三連，要跟返拖拉機';
    if (got[1] < need[1]) return '你有三條，要跟三條';
    return '你有對子，要跟對子';
  }
  return null;
}

/* ---------- 比大細 ---------- */
// 一手牌對住首家牌型嘅「價值」；牌型唔啱或者唔係同門/主牌就 null
function matchValue(cards, lead, ctx) {
  const s = effSuit(cards[0], ctx);
  if (cards.some(c => effSuit(c, ctx) !== s)) return null;
  if (s !== lead.suit && s !== 'T') return null;
  const groups = groupCards(cards, ctx);
  let primary = null;
  for (const comp of lead.comps) {
    const r = findComp(groups, comp, 'high');
    if (!r) return null;
    takeComp(r);
    if (primary === null) primary = r.top;
  }
  return (s === 'T' ? 1000 : 0) + primary;
}
function trickWinner(plays, ctx) {
  const lead = plays[0].lead;
  let best = 0, bv = matchValue(plays[0].cards, lead, ctx);
  for (let i = 1; i < plays.length; i++) {
    const v = matchValue(plays[i].cards, lead, ctx);
    if (v !== null && v > bv) { bv = v; best = i; }
  }
  return { index: best, player: plays[best].player };
}
// 甩牌檢查：如果有人可以打得過其中一組，就要出最細嗰組（返回被迫出嘅牌），否則 null
function checkThrow(info, leader, players, ctx) {
  if (info.comps.length <= 1) return null;
  const fails = [];
  for (const comp of info.comps) {
    for (let q = 0; q < players.length; q++) {
      if (q === leader) continue;
      const groups = groupCards(players[q].hand.filter(c => effSuit(c, ctx) === info.suit), ctx);
      if (findComp(groups, comp, 'high', comp.top)) { fails.push(comp); break; }
    }
  }
  if (!fails.length) return null;
  fails.sort((a, b) => (compSize(a) - compSize(b)) || (a.top - b.top));
  return fails[0].cards;
}

/* ---------- 亮主 ---------- */
function bidOptions(hand, level) {
  const opts = [];
  for (const s of SUITS) {
    const n = hand.filter(c => c.suit === s && c.rank === level).length;
    for (let k = 1; k <= n; k++) opts.push({ suit: s, joker: 0, count: k, strength: k * 10 });
  }
  for (const jr of [15, 16]) {
    const n = hand.filter(c => c.suit === 'J' && c.rank === jr).length;
    for (let k = 2; k <= n; k++) opts.push({ suit: null, joker: jr, count: k, strength: k * 10 + (jr - 14) });
  }
  return opts;
}
function bidLabel(o, level) {
  if (o.suit) return `${SUIT_SYM[o.suit]}${RANK_TXT[level]} ×${o.count}`;
  return `無主（${RANK_TXT[o.joker]} ×${o.count}）`;
}
function bidCards(o, level) {
  const out = [];
  for (let i = 0; i < o.count; i++) out.push(o.suit ? { suit: o.suit, rank: level, id: -1 - i } : { suit: 'J', rank: o.joker, id: -1 - i });
  return out;
}

/* ---------- 升級 ----------
 * 總分 300。閒家得分：
 *   0 → 莊家方升 3 級；5–55 → 升 2；60–115 → 升 1；
 *   120–175 → 閒家上台；180 起每 60 分閒家升 1 級
 */
function levelResult(pts) {
  if (pts <= 0) return { side: 'dealer', up: 3 };
  if (pts < 60) return { side: 'dealer', up: 2 };
  if (pts < 120) return { side: 'dealer', up: 1 };
  return { side: 'def', up: Math.floor((pts - 120) / 60) };
}
