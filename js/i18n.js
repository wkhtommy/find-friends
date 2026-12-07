'use strict';
/* =========================================================
 * 找朋友 — 多語言
 * 文字放喺 js/lang/*.js；遊戲入面用 t('key', {參數}) 攞文字。
 * log／錯誤訊息用結構化格式 {k, a}，每部機用自己嘅語言顯示。
 * ========================================================= */
const I18N = {};
const LANGS = [
  ['zh-Hant', '繁體中文'], ['zh-Hans', '简体中文'], ['en-US', 'English (US)'], ['en-GB', 'English (UK)'],
  ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['it', 'Italiano']
];
let LANG = (() => {
  let s = null;
  try { s = localStorage.getItem('zpy_lang'); } catch (e) { /* */ }
  if (s && LANGS.some(l => l[0] === s)) return s;
  const n = (navigator.language || '').toLowerCase();
  if (n.startsWith('zh')) return /cn|sg|hans/.test(n) ? 'zh-Hans' : 'zh-Hant';
  if (n.startsWith('en-gb')) return 'en-GB';
  if (n.startsWith('en')) return 'en-US';
  for (const l of ['es', 'fr', 'de', 'it']) if (n.startsWith(l)) return l;
  return 'zh-Hant';
})();

function t(key, a) {
  const chain = LANG === 'en-GB' ? ['en-GB', 'en-US'] : [LANG];
  let s;
  for (const l of chain) if (I18N[l] && I18N[l][key] !== undefined) { s = I18N[l][key]; break; }
  if (s === undefined) s = (I18N['en-US'] && I18N['en-US'][key] !== undefined) ? I18N['en-US'][key] : (I18N['zh-Hant'] || {})[key];
  if (s === undefined) return key;
  if (typeof s === 'function') return s(a || {});
  return a ? s.replace(/\{(\w+)\}/g, (m, k) => (a[k] !== undefined ? a[k] : m)) : s;
}
// 結構化訊息 → HTML（參數按而家語言格式化；名同文字一律 escape）
function tx(e) {
  if (!e) return '';
  if (typeof e === 'string') return esc(e);
  const a = {};
  for (const k in (e.a || {})) a[k] = fv(e.a[k]);
  return t(e.k, a);
}
function fv(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return esc(v);
  if (Array.isArray(v)) return v.map(fv).join(t('sep'));
  if ('p' in v) return G.players[v.p] ? nm(v.p) : '?';
  if ('c' in v) return cardHTML(v.c);
  if ('cs' in v) return cardsHTML(v.cs);
  if ('s' in v) return suitText(v.s);
  if ('lv' in v) return levelText(v.lv);
  if ('bid' in v) return bidLabel(v.bid, v.l);
  if ('tr' in v) return trumpText(v.tr);
  if ('lead' in v) return leadDesc(v.lead);
  if ('k' in v) return tx(v);
  return '';
}
function trumpText(suit) {
  if (!suit) return t('trump.nt');
  return `<span class="${'HD'.includes(suit) ? 'r' : 'b'}">${SUIT_SYM[suit]}</span> ${t('suit.' + suit)}`;
}
function plainText(html) { const d = document.createElement('div'); d.innerHTML = html; return d.textContent; }
