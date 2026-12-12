// カードの画面とお祝いの画面（v1.2.0・12/12 依頼文 ②③）
//  - 月のふり返りカード：毎月1日から（初回は 2027-01-01 の「2026年のはじまりの記録」）。めぐり帳の「月のふり返り」と、1日だけ出る1行から
//  - 称号カード：お祝いの画面と、称号の一覧の「カード」から（いつでも作り直せる）
//  - 日本地図カード：「県」タブから・新しい県で押したとき（スタンプの画面）
//  - お祝いの画面：ふだんの瞬間に新しくもらった称号。スタンプの画面が閉じてから出す（重ねない）・いくつかは1つの画面に。音・振動・赤い光なし
import { MONTH_CARD_FROM, PREF_LEVELS } from './config.js?v=1.2.0';
import { esc, $, todayISO, on, monthKey } from './util.js?v=1.2.0';
import { S } from './state.js?v=1.2.0';
import * as G from './game.js?v=1.2.0';
import * as C from './cards.js?v=1.2.0';
import * as SK from './sharekit.js?v=1.2.0';
import * as INV from './invite.js?v=1.2.0';
import { openModal, closeModal } from './ui.js?v=1.2.0';
import { maybeReview } from './review.js?v=1.2.0';

// ---------- 月のふり返り ----------
const preview = () => { try { return localStorage.getItem('meguri_month_preview') === '1'; } catch (e) { return false; } }; // 作る人が試すとき（1/1 より前に見る）
// いま作れるふり返り（前の月）。2026-12 のぶんは「2026年のはじまりの記録」
export function monthTarget(today = todayISO()) {
  if (today < MONTH_CARD_FROM && !preview()) return null;
  const d = new Date(+today.slice(0, 4), +today.slice(5, 7) - 1, 1); d.setMonth(d.getMonth() - 1); const ym = monthKey(d);
  return { ym, first: ym <= '2026-12', label: ym <= '2026-12' ? '2026年のはじまりの記録' : `${+ym.slice(5)}月のふり返り` };
}
export function openMonthCard(tg = monthTarget()) {
  if (!tg) return;
  const d = C.monthData(tg.ym, tg.first); let noTop = false;
  SK.openCard({ kind: 'month', title: `${tg.label}カード`, filename: `meguri-${tg.ym}.png`,
    make: () => C.monthCardImage(d, { hide: SK.hidden(), noTop }),
    text: () => C.monthText(noTop ? Object.assign({}, d, { top: null }) : d, SK.hidden()),
    extraHTML: d.top ? '<div class="share-sw"><label class="chk sw"><input type="checkbox" id="mc-notop"> 「いちばん通った店」の行を消す</label></div>' : '',
    bindExtra: (root, redraw) => { const c = root.querySelector('#mc-notop'); if (c) c.onchange = () => { noTop = c.checked; redraw(); }; },
    onClose: () => setTimeout(() => maybeReview('month'), 600) }); // レビューのお願い（ふり返りを見終わったとき）
}
// めぐり帳のいちばん上の1行（毎月1日だけ。ポップアップにしない）
export function monthLineHTML() { const tg = monthTarget(); if (!tg || (todayISO().slice(8) !== '01' && !preview())) return ''; return `<button type="button" class="month-line" id="mc-line">🗓 ${esc(tg.label)}ができました　カードにする ›</button>`; }
export function bindMonthLine(root) { const b = root.querySelector('#mc-line'); if (b) b.onclick = () => openMonthCard(); }
export const monthButtonHTML = () => { const tg = monthTarget(); return tg ? `<button class="btn primary" id="mc-open">🗓 ${esc(tg.label)}をカードに</button>` : ''; };

// ---------- 称号 ----------
const reasonOf = (t) => t.need || '';
function nextOf(t) { const st = G.stats(); const nx = G.titles().filter((x) => x.kind === t.kind && !x.ok && !x.hidden && x.n > t.n).sort((a, b) => a.n - b.n)[0]; return nx && Number.isFinite(st[t.kind]) ? { name: nx.name, n: nx.n, cur: Math.min(st[t.kind], nx.n) } : null; }
export function openTitleCard(t, date) {
  const day = date || (S.titleAt && S.titleAt[t.id] > 1e12 ? todayISO(new Date(S.titleAt[t.id])) : todayISO());
  const x = { name: t.name, reason: reasonOf(t) };
  SK.openCard({ kind: 'title', title: `称号「${t.name}」のカード`, filename: `meguri-title-${t.id}.png`, store: false, make: () => C.titleCardImage(x, { date: day, next: nextOf(t) }), text: () => C.titleText(x) });
}
// お祝いの画面（待ち行列。ほかの画面が出ているあいだは待つ）
let queue = [], timer = null;
const busy = () => { const sh = (id) => { const el = document.getElementById(id); return el && !el.hidden; }; return sh('capture') || sh('modal') || !!$('#setup') || !!$('#pfask') || sh('onboard') || !!$('#tour'); };
function tick() { timer = null; if (!queue.length) return; if (busy()) { timer = setTimeout(tick, 1500); return; } const list = queue.splice(0); show(list); }
export function celebrate(fresh) { for (const t of fresh) if (!queue.some((x) => x.id === t.id)) queue.push(t); if (!timer) timer = setTimeout(tick, 1200); }
function show(list) {
  const one = list.length === 1;
  // ひとつのときは、認定証のカードをそのまま見せる（12/12「称号のマークがださい」→ メダルの絵をやめた）
  openModal(`<div class="celebrate"><h2>${one ? `称号「${esc(list[0].name)}」をもらいました` : `称号を${list.length}こ、もらいました`}</h2>
    ${one ? `<div class="card-prev cb-prev"><div class="muted small">カードを作っています…</div></div>` : `<ul class="cb-list">${list.map((t, i) => `<li><b>${esc(t.name)}</b><span class="muted small">${esc(reasonOf(t))}</span><button class="btn small" data-tc="${i}">カード</button></li>`).join('')}</ul>`}
    <div class="actions">${one ? `<button class="btn primary" id="cb-card">カードを保存</button><button class="btn" id="cb-share">シェア</button>` : ''}<button class="btn ghost" id="cb-close">閉じる</button></div>
    ${INV.nudgeHTML()}</div>`);
  const root = $('#modal-box');
  $('#cb-close').onclick = closeModal;
  if (one) { $('#cb-card').onclick = () => openTitleCard(list[0]); $('#cb-share').onclick = () => SK.shareText(SK.withTail(C.titleText({ name: list[0].name, reason: reasonOf(list[0]) })), 'title'); }
  root.querySelectorAll('[data-tc]').forEach((b) => { b.onclick = () => openTitleCard(list[+b.dataset.tc]); });
  INV.bindNudge(root);
  if (one) { const t = list[0]; C.titleCardImage({ name: t.name, reason: reasonOf(t) }, { next: nextOf(t) }).then((b) => { const pv = root.querySelector('.cb-prev'); if (!pv || !b) return; const u = URL.createObjectURL(b); pv.innerHTML = `<img src="${u}" alt="称号「${esc(t.name)}」のカード">`; }).catch(() => { const pv = root.querySelector('.cb-prev'); if (pv) pv.innerHTML = `<p class="cb-why">${esc(reasonOf(t))}</p>`; }); }
}
on('titles-new', (fresh) => celebrate(fresh));

// ---------- 日本地図 ----------
export function openPrefCard() {
  SK.openCard({ kind: 'pref', title: '日本地図のカード', filename: 'meguri-japan.png', make: () => C.prefCardImage({ hide: SK.hidden() }), text: () => C.prefText(SK.hidden()) });
}
export async function renderPrefMap(el) {
  if (!el) return; const pc = C.prefCounts(); const nP = Object.keys(pc).length, nS = Object.values(pc).reduce((a, b) => a + b, 0);
  el.innerHTML = `<div class="jp-head"><b>${nP}</b>県　<span class="muted">スタンプ ${nS}店</span></div><div class="jp-wrap"><div class="muted small">地図を読みこんでいます…</div></div>
    <div class="jp-key">${[1, 2, 3].map((lv) => `<span><i style="background:${C.LEVEL_FILL[lv]}"></i>${PREF_LEVELS[lv - 1]}店〜</span>`).join('')}</div>
    <p class="muted small">店の数で色が濃くなります。沖縄は左上の囲み・小さな離島は省略しています。</p>
    <div class="actions"><button class="btn primary" id="jp-card">日本地図をカードに</button></div>`;
  $('#jp-card', el).onclick = openPrefCard;
  const jp = await C.loadJapan(); const w = el.querySelector('.jp-wrap'); if (w) w.innerHTML = jp ? C.japanSVG(jp, pc) : '<div class="muted small">地図を読みこめませんでした</div>';
}
