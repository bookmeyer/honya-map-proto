// 地図の画面：現在地まわり（射程・いちばん近い店）・ピンの状態・現在地とお試し歩き・店のページ・さがす・店を足す・行きたい店のお知らせ
import { RANGE_M, TERRITORY_M, PG, TRIAL_ON, PREFS, MAP_CREDIT } from './config.js?v=1.2.0';
import { $, arrowOf, bearing, icon, fmtDist, esc, dist, $$, emit, fmtDate, gmapDir, stars, gmapPlace, prefOf, hasPref } from './util.js?v=1.2.0';
// 店のページの住所（v1.1.0。12/6 ぶっくまさん「埼玉県の表記はなくしたい」）：住所に県の名前があれば住所だけ。県のない住所は、データの県を頭に付ける（近さで決めた県は付けない）
const addrLine = (st) => (hasPref(st.a) || !st.p ? esc(st.a) : esc(st.p + st.a));
import { S, save } from './state.js?v=1.2.0';
import { unlock, sfx } from './audio.js?v=1.2.0';
import { hasPos, POS, startWatch, setTrial, setPos, jumped, setFollow } from './position.js?v=1.2.0';
import { STORES, BYID, isLib, isFeat, rarityOf, pickOpen, placeWord, bookTitle, stampSVG, rarityText, lookupIsbn, hideStore, renameStore, search, FEAT, addPending } from './data.js?v=1.2.0';
import * as MAP from './map.js?v=1.2.0';
import * as G from './game.js?v=1.2.0';
import * as E from './events.js?v=1.2.0';
import * as J from './journey.js?v=1.2.0';
import { dirLink, openModal, closeModal, stopLinks, toast, closeSheet, refreshHud, currentView, switchView, syncStatusCard } from './ui.js?v=1.2.0';
import { startCheckin, shareStampUI } from './checkin_ui.js?v=1.2.0';
import { startCard } from './card_ui.js?v=1.2.0';
import * as SH from './shops.js?v=1.2.0';
import { addReading } from './reading.js?v=1.2.0';
import { todayISO, NATIVE, mobileOS } from './util.js?v=1.2.0';
import { xBoxHTML, mountX } from './xembed.js?v=1.2.0';
import { showBand, hideBand } from './start_ui.js?v=1.2.0';
import { openInbox } from './inbox_ui.js?v=1.2.0';

// ---------- 行きたい店のお知らせ（地図の下に出る帯） ----------
let waTimer = null;
export function showWantAlerts(list) {
  if (!list || !list.length) return;
  const { st, d, stage } = list[0]; const box = $('#want-alert');
  const more = list.length > 1 ? `（ほか${list.length - 1}店）` : '';
  const arrow = hasPos() ? ' ' + arrowOf(bearing(POS.lat, POS.lon, st.la, st.lo)) : '';
  box.innerHTML = `<div class="wa-main">${icon('heart')}<div><b>${stage === 2 ? 'もうすぐ' : fmtDist(d) + '先に'}、行きたい店があります${more}</b><div class="small">${esc(st.n)}　${fmtDist(d)}${arrow}</div></div><button class="icon-btn" id="wa-x" aria-label="閉じる">${icon('close')}</button></div><div class="wa-act"><button class="btn primary" id="wa-open">${icon('map')}地図で見る</button>${dirLink(st, 'Googleマップで道順')}</div>`;
  box.hidden = false; // 音と振動はなし（帯だけで知らせる）
  $('#wa-x').onclick = () => { box.hidden = true; };
  $('#wa-open').onclick = () => { box.hidden = true; openSheet(st.i); };
  clearTimeout(waTimer); waTimer = setTimeout(() => { box.hidden = true; }, 90000);
}
// ---------- 地図に映っている範囲の行きたい店（出かける前の下見に） ----------
export function updateAreaChip() {
  const chip = $('#area-chip'); const m = MAP.M.map;
  if (!chip || !m || !S.wants.length || m.getZoom() < 10) { if (chip) { chip.hidden = true; syncStatusCard(); } return; }
  const b = m.getBounds(); const list = J.wantsInBounds({ s: b.getSouth(), n: b.getNorth(), w: b.getWest(), e: b.getEast() });
  if (!list.length) { chip.hidden = true; syncStatusCard(); return; }
  chip.innerHTML = `${icon('heart')}<span>行きたい店 ${list.length}</span>`; chip.setAttribute('aria-label', `この辺りに行きたい店 ${list.length}店`); chip.hidden = false; syncStatusCard();
  chip.onclick = () => {
    const c = m.getCenter(); const rows = list.map((st) => ({ st, d: dist(c.lat, c.lng, st.la, st.lo) })).sort((a, b) => a.d - b.d);
    openModal(`<h2>この辺りの行きたい店</h2><p class="hint">地図に映っている範囲です。出かける前に、行き先の地図を開くだけで分かります。</p><div class="list">${rows.map(({ st, d }) => `<div class="item" data-id="${esc(st.i)}"><div class="main"><div class="name">${esc(st.n)}</div><div class="sub">地図の真ん中から ${fmtDist(d)}</div></div>${dirLink(st)}</div>`).join('')}</div><div class="actions"><button class="btn ghost wide" id="ar-close">閉じる</button></div>`);
    $('#ar-close').onclick = closeModal; stopLinks($('#modal-box'));
    $$('#modal-box .item[data-id]').forEach((el) => el.addEventListener('click', () => { closeModal(); openSheet(el.dataset.id); }));
  };
}
export const NEAR = { list: [], inRange: new Set(), glow: new Set() };
const GLOW_MAX = 3; // 地図で光の輪を付けるのは、射程内のうち近い3店まで（店の多い街で光が重なりすぎないように。v0.13）
// ---------- 現在地まわりの表示（レーダーの帯・最初のクエスト・縁の光） ----------
// 近づいたときの画面の縁の光・音・振動は使わない（2026-10-17 ぶっくまさんの指示）。射程に入ったらトーストで知らせるだけ
export function updateNear(o = {}) { // o.pos：位置が動いたとき（main.js の pos）。店のページは距離の文だけ書きかえる（11/26）
  // 「いちばん近い本屋」の帯（11/3 に外した）と、下に並べていた8枚の店のチップは、v0.23.0 で札の1行目にまとめた（テストプレイの声「画面の四角が多い」）
  if (!hasPos()) { NEAR.list = []; NEAR.inRange = new Set(); NEAR.glow = new Set(); renderNearRow(); applyMapStates(); emit('near'); return; }
  const cand = []; for (const s of STORES) { if (Math.abs(s.la - POS.lat) > 0.03 || Math.abs(s.lo - POS.lon) > 0.036) continue; cand.push({ s, d: dist(POS.lat, POS.lon, s.la, s.lo) }); }
  cand.sort((a, b) => a.d - b.d); NEAR.list = cand.slice(0, 30);
  const now = new Set(NEAR.list.filter((x) => x.d <= RANGE_M).map((x) => x.s.i));
  NEAR.glow = new Set(NEAR.list.filter((x) => x.d <= RANGE_M).slice(0, GLOW_MAX).map((x) => x.s.i));
  const entered = [...now].filter((id) => !NEAR.inRange.has(id)); NEAR.inRange = now;
  if (entered.length) { const first = BYID.get(entered[0]); toast(`📍 ${first.n}${entered.length > 1 ? ` ほか${entered.length - 1}店` : ''} が射程に入りました`, 'ok'); }
  renderNearRow();
  applyMapStates(); emit('near');
  if (o.pos) refreshSheetPos(); else refreshSheet();
}
// 札の1行目：いちばん近い店と、あと何m（射程に入ったら黄色）。押すと店のページ。「近く○店 ›」は、ちかくの画面へ
function renderNearRow() {
  const row = $('#sc-near'), more = $('#sc-more'); if (!row || !more) return;
  const first = NEAR.list[0];
  if (!first) { row.hidden = true; more.hidden = true; syncStatusCard(); return; }
  const { s, d } = first, inR = d <= RANGE_M;
  row.className = 'sc-near' + (inR ? ' in' : ''); row.dataset.id = s.i; row.hidden = false;
  row.innerHTML = `${G.hasStamp(s.i) ? icon('check', 'ck') : icon('pin', 'pin')}<b>${isFeat(s.i) ? '👑 ' : ''}${esc(s.n)}</b><span class="d">${inR ? '射程内！' : `あと${fmtDist(d - RANGE_M)} ${arrowOf(bearing(POS.lat, POS.lon, s.la, s.lo))}`}</span>`;
  row.setAttribute('aria-label', `いちばん近い店：${s.n}。${inR ? '射程内' : `あと${fmtDist(d - RANGE_M)}`}`);
  row.onclick = () => openSheet(s.i);
  const n = Math.min(NEAR.list.length, 30); more.textContent = `近く${n}店 ›`; more.hidden = n < 2; more.onclick = () => switchView('radar');
  syncStatusCard();
}
// 札の高さに合わせて、地図の左下の文字（出典）を札の上に出す
export function watchDock() {
  const dock = $('#bottom-dock'), view = $('#view-map'); if (!dock || !view || !window.ResizeObserver) return;
  new ResizeObserver(() => { view.style.setProperty('--dock-h', `${Math.round(dock.offsetHeight)}px`); }).observe(dock);
}
// 開いている店のページを描き直す。名前の直し・閉店の確かめを開いているあいだは描き直さない（v0.16.0）
// 店のページのうち、位置で変わるところ（距離の文・射程内か）。key が変わったときだけ、ボタンごと作り直す
function sheetPos(st) {
  const d = hasPos() ? dist(POS.lat, POS.lon, st.la, st.lo) : null, j = jumped();
  const near = !st.closed && d != null && d <= RANGE_M && !j;
  const text = st.closed ? '' : d == null ? '現在地なし' : j ? '位置が大きく飛んだので、少し待ってから（1分）' : near ? `射程内（約${fmtDist(d)}）` : `ここから約${fmtDist(d)}（あと${fmtDist(d - RANGE_M)}で射程内）`;
  const key = `${d == null ? 'x' : near ? 'n' : j ? 'j' : 'f'}${POS.fake ? 1 : 0}${d != null && d > 10000 ? 1 : 0}`;
  return { d, near, text, key };
}
// 位置が動いたとき：ボタンが変わるときだけ作り直す。ほかは距離の文だけ（11/26 ぶっくまさん「Xの投稿がある店舗の情報をひらくと、Xの投稿が開いたり閉じたりする」。作り直すたびに X の投稿・書店員さんの1冊の写真を読み直していた）
function refreshSheetPos() {
  const sheet = $('#sheet'); if (sheet.hidden || !sheet.dataset.id || $('#sheet-extra').childElementCount) return;
  const st = BYID.get(sheet.dataset.id); if (!st) return;
  const v = sheetPos(st);
  if (v.key !== sheet.dataset.pk) { openSheet(st.i, true); return; }
  const el = $('#sheet-dist'); if (el && el.textContent !== v.text) el.textContent = v.text;
}
export function refreshSheet() { const sheet = $('#sheet'); if (!sheet.hidden && sheet.dataset.id && !$('#sheet-extra').childElementCount) openSheet(sheet.dataset.id, true); }
export function applyMapStates() {
  const states = new Map();
  const nev = E.liveEvents().filter(E.narrow);
  // 店ごとの記録の数・推し店・行きたいは、先に1回だけ数える（v0.16.0：位置が届くたびに 店×記録 を数え直していて、記録が増えると重くなった）
  const cnt = new Map(); for (const v of S.visits) cnt.set(v.s, (cnt.get(v.s) || 0) + 1); for (const c of S.cards) cnt.set(c.s, (cnt.get(c.s) || 0) + 1);
  const feat = new Set(FEAT.values()), wants = new Set(S.wants);
  for (const s of STORES) { const n = cnt.get(s.i) || 0; states.set(s.i, { stamp: G.hasStamp(s.i) ? 1 : 0, near: NEAR.glow.has(s.i) ? 1 : 0, feat: feat.has(s.i) ? 1 : 0, want: wants.has(s.i) ? 1 : 0, st: n === 0 ? 0 : n >= 3 ? 2 : 1 }); }
  MAP.setStates(states);
  // 開催中のイベントの参加店（v0.18.1）：ピンの下の札と、縮めたときの点。done＝このイベントでもう押した店
  const evDone = (id) => nev.some((e) => !!((((S.evLog || {})[e.id] || {}).s || {})[id]));
  MAP.setEventStores(nev.length ? STORES.filter((s) => nev.some((e) => E.isTarget(e, s))).map((s) => ({ i: s.i, la: s.la, lo: s.lo, done: evDone(s.i) })) : [], nev.length ? { color: nev[0].frame.color, label: nev[0].frame.label || 'イベント' } : null);
  MAP.setTerritory(Object.keys(S.stamps).map((id) => { const s = BYID.get(id); if (!s) return null; const rk = G.regularInfo(id).rank; return Object.assign({}, s, { rank: rk, rad: TERRITORY_M * (1 + 0.25 * Math.min(4, Math.max(0, rk - 1))) }); }).filter(Boolean));
}
// ---------- 現在地・お試し ----------
// 位置がないとき（「あとで」・許可しなかった・取れなかった）は、プロフィールの「住んでいる都道府県」の県庁のあたりから（v0.22.0。前は日本全体）
// 店へ飛んで、店のページを開く（検索・店へのリンク ?shop= から。v0.33.1）。現在地を追っていると、すぐ現在地に戻されるので、追うのをやめてから飛ぶ（v0.32.11）
export function jumpTo(id) { const st = BYID.get(id); if (!st) return false; setFollow(false); const lb = $('#btn-locate'); if (lb) lb.classList.remove('on'); openSheet(st.i); MAP.flyTo(st.lo, st.la, 15); return true; }
export function goPrefHome() { const c = S.profile && S.profile.a && S.profile.a.pref; const p = c ? PREFS[Number(c) - 1] : null; if (!p || hasPos()) return false; MAP.flyTo(p[2], p[1], 11); return true; }
// 位置が取れなかったときの文（11/25 アプリ版：iPhone の位置情報サービスが切れていて、許可の確認も出ずに「取れませんでした」になった）
// err.off＝スマホ全体の位置情報サービスが切れている（アプリ版の部品だけが分かる）
const geoErrText = (err) => {
  const ios = mobileOS() === 'ios';
  if (err && err.off) return ios ? 'iPhone の位置情報サービスが切れています。「設定」→「プライバシーとセキュリティ」→「位置情報サービス」をオンにしてください' : 'スマホの位置情報が切れています。「設定」→「位置情報」をオンにしてください';
  if (err && err.code === 1) return NATIVE ? (ios ? '位置の許可がありません。「設定」→「本めぐり」→「位置情報」で「このAppの使用中」にできます' : '位置の許可がありません。「設定」→「アプリ」→「本めぐり」→「権限」で許可できます') : '位置の許可がありません。ブラウザの設定で許可できます';
  return '位置が取れませんでした。少しあとで、もう一度';
};
// 位置情報が切れている・許可がないときは、閉じるまで消えない窓で、直し方を順に出す（11/25 ぶっくまさん「位置情報はしばらくしたら消えてしまうので、不親切」）
// iPhone のアプリ版は「設定を開く」で、iPhone の設定の本めぐりのページへ（位置情報の許可はそこで変える。位置情報サービスそのものは開けない）
function geoHelp(err) {
  const ios = mobileOS() === 'ios', NS = window.__meguriNative;
  const step = (a) => `<ol class="geo-steps">${a.map((x) => `<li>${x}</li>`).join('')}</ol>`;
  let h, steps, open = false;
  if (err.off) {
    h = ios ? 'iPhone の位置情報サービスが切れています' : 'スマホの位置情報が切れています';
    steps = ios ? ['「設定」のアプリを開く', '「プライバシーとセキュリティ」→「位置情報サービス」', 'いちばん上のスイッチをオンにする', '本めぐりに戻って、右下の現在地のボタンを押す'] : ['画面の上から下にスワイプして、「位置情報」をオンにする（または「設定」→「位置情報」）', '本めぐりに戻って、右下の現在地のボタンを押す'];
  } else if (NATIVE) {
    h = '本めぐりに、位置の許可がありません';
    open = ios && NS && typeof NS.openSettings === 'function';
    steps = ios ? [open ? '下の「設定を開く」を押す（「設定」→「本めぐり」が開きます）' : '「設定」→「本めぐり」を開く', '「位置情報」→「このAppの使用中」を選ぶ（「正確な位置情報」もオンに）', '本めぐりに戻って、右下の現在地のボタンを押す'] : ['「設定」→「アプリ」→「本めぐり」→「権限」を開く', '「位置情報」→「アプリの使用中のみ許可」を選ぶ（「正確な位置情報を使用」もオンに）', '本めぐりに戻って、右下の現在地のボタンを押す'];
  } else {
    h = 'このページに、位置の許可がありません';
    steps = ios ? ['「設定」→「アプリ」→「Safari」→「位置情報」を「確認」または「許可」にする', 'このページを開き直して、右下の現在地のボタンを押す'] : ['アドレス欄の左の印を押して、「権限」の「位置情報」を許可する', 'このページを開き直して、右下の現在地のボタンを押す'];
  }
  openModal(`<h2>📍 ${h}</h2><p class="hint">本めぐりは、近くの本屋さんと図書館を出したり、お店の近くでスタンプを押したりするために、位置を使います。位置は運営者に送りません。</p>${step(steps)}${TRIAL_ON ? '<p class="muted small">位置がなくても、「お試し歩き」で地図を押した場所から試せます。</p>' : ''}
    <div class="actions">${open ? '<button class="btn primary" id="geo-open">設定を開く</button>' : ''}<button class="btn ghost" id="geo-close">閉じる</button></div>`);
  if (open) $('#geo-open').onclick = () => { closeModal(); NS.openSettings(); };
  $('#geo-close').onclick = closeModal;
}
export function locate() {
  unlock();
  if (POS.fake) { setTrialUI(false); }
  const ok = startWatch({ onFirst: (p) => { if (!S.settings.geoOk) { S.settings.geoOk = 1; save(); } MAP.flyTo(p.lon, p.lat, 15); toast(`現在地（誤差 約${Math.round(p.acc)}m）`); }, onError: (err) => { $('#btn-locate').classList.remove('on'); goPrefHome(); if (err && (err.off || err.code === 1)) geoHelp(err); else toast(geoErrText(err) + (TRIAL_ON ? '。「お試し歩き」でも試せます' : ''), 'warn'); } });
  if (!ok) { toast('この端末では位置が使えません' + (TRIAL_ON ? '。「お試し歩き」で試せます' : ''), 'warn'); return; }
  $('#btn-locate').classList.add('on'); if (hasPos()) MAP.flyTo(POS.lon, POS.lat, 15); else toast('現在地を確かめています…');
}
export function setTrialUI(onFlag) {
  if (onFlag && !TRIAL_ON) return; // 遊ぶ人には出さない（v0.18.1）
  setTrial(onFlag);
  $('#btn-trial').classList.toggle('on', onFlag); $('#btn-trial').classList.toggle('trial', onFlag); $('#trial-banner').hidden = !onFlag; $('#btn-warp').hidden = !onFlag; $('#btn-locate').classList.remove('on');
  if (onFlag) toast('お試し歩き：地図を押すと、そこにいることになります'); else { MAP.setMe(POS); updateNear(); }
}
export function warp(target) {
  let st = target; if (!st) { const pool = STORES.filter((s) => !s.demo && !G.hasStamp(s.i)); st = pool[Math.floor(Math.random() * pool.length)]; }
  const lat = st.la + 0.0004, lon = st.lo + 0.0005; MAP.jumpTo(lon, lat, 16); setPos(lat, lon, 10, true); toast(`${st.n} の近くへワープしました`);
}
// ---------- 店のシート ----------
// ---------- 書店員さんの1冊（v0.11） ----------
// 書名・著者・ひとことは誰でも見られる。手書きのカードは、その店の射程内でスタンプを押した人だけ（data.js pickOpen）
// 写真はサーバーから、押した記録がある端末にだけ届く（v0.16.1。events.js loadCard）。見本の店は絵
const DEMO_CARD = `<svg viewBox="0 0 300 186" role="img" aria-label="手書きのカードの見本"><g transform="rotate(-2 150 93)"><rect x="14" y="12" width="272" height="160" rx="6" fill="#FFFDF5" stroke="#1B1B1B" stroke-width="2"/><path d="M32 66h236M32 98h236M32 130h236" stroke="#E6DCC6" stroke-width="1.5"/><text x="150" y="50" text-anchor="middle" font-size="15" fill="#1B1B1B" font-family="'Zen Maru Gothic',sans-serif">（見本）書店員さんの手書きのカード</text><text x="150" y="88" text-anchor="middle" font-size="13" fill="#5A554D" font-family="'Zen Maru Gothic',sans-serif">ここに、お店でいただいた</text><text x="150" y="120" text-anchor="middle" font-size="13" fill="#5A554D" font-family="'Zen Maru Gothic',sans-serif">カードの写真が入ります</text></g><g transform="rotate(-8 246 150)"><rect x="216" y="137" width="60" height="26" rx="6" fill="#FF6A48" stroke="#1B1B1B" stroke-width="2"/><text x="246" y="155" text-anchor="middle" font-size="14" fill="#1B1B1B" font-family="'Mochiy Pop P One',sans-serif">見本</text></g></svg>`;
const CARD_TEXT = { stamp: 'この店で押したスタンプの記録が、まだサーバーに届いていません。次にこの店でスタンプを押すと見られます', none: '手書きのカードは、いま準備中です', net: 'いまは手書きのカードを読み込めませんでした。電波のよいところで、店のページを開き直してください' };
const cardImg = (url, p) => `<img src="${esc(url)}" alt="${esc(p.who)}の手書きのカード" draggable="false">`;
function pickHTML(st) {
  const p = st.rec; const open = pickOpen(st);
  const card = !E.hasCard(st) ? ''
    : !open ? `<div class="pick-lock">${icon('stamp')}<div>この${placeWord(st)}でスタンプを押すと、${esc(p.who)}の<b>手書きのカード</b>が見られます</div></div>`
    : p.photo === 'demo' ? `<div class="pick-card">${DEMO_CARD}</div>`
    : E.cardUrl(st.i) ? `<div class="pick-card">${cardImg(E.cardUrl(st.i), p)}</div>`
    : `<div class="pick-card" data-card="${esc(st.i)}"><div class="pick-wait">${CARD_TEXT[E.cardErr(st.i)] || '手書きのカードを読み込んでいます…'}</div></div>`;
  return `<div class="staff pick"><div class="who">${esc(p.who)}の手放せない1冊</div><div class="pick-book"><div class="pick-cover"${p.isbn ? ` data-isbn="${esc(p.isbn)}"` : ''}>${icon('book')}</div><div style="min-width:0"><div class="title">${esc(bookTitle(p.title))}</div>${p.author ? `<div class="muted small">${esc(p.author)}</div>` : ''}</div></div>${p.say ? `<div class="say">${esc(p.say)}</div>` : ''}${p.shelf ? `<div class="muted small">棚：${esc(p.shelf)}</div>` : ''}${card}</div>`;
}
// ---------- 店のページ（v0.26.0・サーバー 1.9.0）：書店員さんの1冊（来る前はヒント）・フェア・売場の写真・店の発信・確かさの印 ----------
// ぶっくまさん 11/19「Bで」（書名も来た人だけ）「複数写真」「フェア」「SNSは X・Instagram・その他」「行ったらなかったにならないように」
const mdOf = (d) => (d ? `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日` : '');
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return 'サイト'; } };
function trustHTML(st) { const t = SH.trustOf(st); if (!t) return ''; if (t.k === 'map') return `<div class="trust-warn"><b>△ ${t.pz ? '休業中のようです' : t.shut ? '閉店したかもしれません' : 'まだ確かめられていません'}</b><span>${t.shut ? 'ちがう人から2件以上、閉店の報告が届いています。お出かけ前に、お店のホームページや営業時間を' : esc(t.t)}</span></div>`; return `<div class="trust ${t.k}">✔ ${esc(t.t)}</div>`; } // 確かめていない店は、目立つ枠で（v0.36.0・11/23 ぶっくまさん「B」）
// 店の発信のリンクは、お店のアカウントのページに（11/27 ぶっくまさん「お店の発信のリンクがこれだとちゃんとでない」。受付に X の1つの投稿のアドレス（/status/…?s=46）が入っていて、「お店の𝕏」が1つの投稿を開いていた）。
// サーバー 1.15.1（shop_sns_url）と同じそろえ方。Instagram の投稿・シェアのリンクからはアカウントがわからないので、そのまま
const SNS_NG = { x: ['home', 'search', 'explore', 'i', 'intent', 'share', 'hashtag', 'settings', 'messages', 'notifications'], ig: ['p', 'reel', 'reels', 'share', 'stories', 'explore', 'tv', 'accounts', 'direct', 'about', 'legal', 'developer', 's', 'web', 'challenge', 'oauth', 'tags', 'locations'] };
function snsUrl(x) {
  if (!SNS_NG[x.k]) return x.url;
  try {
    const u = new URL(x.url), seg = (u.pathname.split('/').filter(Boolean)[0] || '').replace(/^@/, ''), low = seg.toLowerCase();
    const ok = (x.k === 'x' ? /^[A-Za-z0-9_]{1,15}$/ : /^[A-Za-z0-9._]{1,30}$/).test(seg) && !SNS_NG[x.k].includes(low);
    if (ok) return x.k === 'x' ? `https://x.com/${low}` : `https://www.instagram.com/${low}/`;
  } catch (e) {}
  return x.url;
}
function snsHTML(st) {
  const l = ((st.shop && st.shop.sns) || []).map((x) => ({ ...x, url: snsUrl(x) }));
  // 調べて見つけたお店の公式サイト（v0.36.0・data の w）。お店が自分で登録したものと同じサイトなら重ねない
  if (st.w && /^https?:\/\//.test(st.w) && !l.some((x) => hostOf(x.url) === hostOf(st.w))) l.push({ k: 'web', url: st.w, label: 'お店のホームページ' });
  if (!l.length) return '';
  return `<div class="sns-row" aria-label="この店の発信">${l.map((x) => `<a class="sns" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${x.k === 'x' ? 'お店の𝕏' : x.k === 'ig' ? 'Instagram' : x.label ? esc(x.label) : esc(hostOf(x.url))}</a>`).join('')}</div>`;
}
const phRow = (ids) => `<div class="ph-row">${ids.map((id) => `<img src="${esc(SH.picUrl(id))}" alt="" loading="lazy" decoding="async" data-ph>`).join('')}</div>`;
function fairsHTML(st) {
  const fs = (st.shop && st.shop.fairs) || []; if (!fs.length) return '';
  const one = (f) => { const ag = SH.postAge(f); return `<div class="fair${ag && ag.old ? ' old' : ''}">${f.x ? '<span class="fair-k xk">𝕏 お店の投稿</span>' : '<span class="fair-k">フェア</span>'}<span class="muted small">${ag ? ag.text : `${f.to ? mdOf(f.to) + 'まで' : ''}${f.from && f.from > todayISO() ? `（${mdOf(f.from)}から）` : ''}`}</span><div class="fair-t">${esc(f.name)}</div>${f.pics.length ? phRow(f.pics) : ''}${xBoxHTML(f)}${f.place ? `<div class="muted small">${esc(f.place)}</div>` : ''}${f.say ? `<div class="say">${esc(f.say)}</div>` : ''}</div>`; };
  // はじめは3件。4件目からは「もっと見る」（10件まで。v0.35.1。11/22 ぶっくまさん）
  const top = fs.slice(0, 3).map(one).join(''), rest = fs.slice(3);
  return `<div class="shop-sec"><h3>いま行くと、出会えるもの</h3>${top}${rest.length ? `<div class="fair-more" hidden>${rest.map(one).join('')}</div><button class="btn ghost wide fair-more-btn" type="button">もっと見る（あと${rest.length}件）</button>` : ''}</div>`;
}
// 売場の写真：1枚目は店のページの表紙に（v0.27.0）。ここには2枚目から
// お店のひとことは、表紙の写真のすぐ下に（v0.37.7。11/24 ぶっくまさん「写真と売り場の説明が離れていてわかりづらい」）
function shelfHTML(st) { const sh = st.shop && st.shop.shelf; if (!sh) return ''; const rest = sh.pics.slice(1); return rest.length ? `<div class="shop-sec"><h3>売場の写真</h3>${phRow(rest)}</div>` : sh.say && !sh.pics.length ? `<div class="shop-sec"><h3>売場の写真</h3><div class="muted small">${esc(sh.say)}</div></div>` : ''; }
function coverHTML(st) { const sh = st.shop && st.shop.shelf; return sh && sh.pics.length ? `<figure class="shop-cover-wrap"><div class="shop-cover"><img src="${esc(SH.picUrl(sh.pics[0]))}" alt="${esc(st.n)}の売場" decoding="async" data-ph></div>${sh.say ? `<figcaption class="shop-cover-say">${esc(sh.say)}</figcaption>` : ''}</figure>` : ''; }
function srvPickHTML(st) {
  const p = st.rec; const open = pickOpen(st); const seen = SH.pickSeen(st); const g = SH.GENRES[p.genre] || '';
  if (!open || !seen || seen.v !== p.v) {
    return `<div class="staff pick lock" id="sheet-pick"><div class="who">書店員さんの1冊</div><div class="pick-book"><div class="pick-q" aria-hidden="true">？</div><div style="min-width:0"><div class="hint">「${esc(p.hint)}」</div>${g ? `<span class="genre">${esc(g)}</span>` : ''}</div></div>${open ? '<div class="pick-wait">書名を読み込んでいます…</div>' : `<div class="pick-lock">${icon('stamp')}<div>この${placeWord(st)}でスタンプを押すと、書名と写真が見られます</div></div>`}</div>`;
  }
  const idx = Object.keys(S.picks || {}).indexOf(st.i) + 1;
  return `<div class="staff pick" id="sheet-pick"><div class="who">${esc(seen.who || p.who)}の手放せない1冊　<span class="badge shu">出会った1冊 ${idx}店目</span></div><div class="pick-book"><div class="pick-cover"${seen.isbn ? ` data-isbn="${esc(seen.isbn)}"` : ''}>${icon('book')}</div><div style="min-width:0"><div class="title">${esc(bookTitle(seen.title))}</div>${seen.author ? `<div class="muted small">${esc(seen.author)}</div>` : ''}</div></div><div class="muted small">ヒント：「${esc(p.hint)}」</div>${seen.pics ? `<div class="ph-row" data-pick-photos="${seen.pics}"></div>` : ''}${seen.shelf ? `<div class="muted small">棚：${esc(seen.shelf)}</div>` : ''}<div class="actions"><button class="btn primary" data-pick-read>${icon('book')}いま読んでいる本に入れる</button></div></div>`;
}
function bindPick(st) {
  const el = $('#sheet-pick'); if (!el) return;
  const row = el.querySelector('[data-pick-photos]');
  if (row) { const n = +row.dataset.pickPhotos; for (let i = 0; i < n; i++) { const im = document.createElement('img'); im.alt = ''; im.setAttribute('data-ph', ''); row.appendChild(im); SH.pickPhoto(st, i).then((u) => { if (u) im.src = u; else im.remove(); }); } }
  const rd = el.querySelector('[data-pick-read]');
  if (rd) rd.onclick = () => { const seen = SH.pickSeen(st); if (!seen) return; const b = addReading({ title: seen.title, author: seen.author, isbn: seen.isbn }); if (b && !b.s) { b.s = st.i; b.sn = st.n; b.dm = todayISO(); save(); } toast(`『${seen.title}』を、いま読んでいる本に入れました`, 'ok'); };
  const cv = el.querySelector('.pick-cover[data-isbn]'); if (cv) lookupIsbn(cv.dataset.isbn).then((bk) => { if (bk && bk.cover && cv.isConnected) cv.innerHTML = `<img src="${esc(bk.cover)}" alt="" referrerpolicy="no-referrer">`; });
}
// 写真を大きく（前後の写真もめくれる）
function photoViewer(img) {
  const list = [...img.parentNode.querySelectorAll('img[data-ph]')].filter((x) => x.src); let i = Math.max(0, list.indexOf(img));
  const draw = () => { $('#pv-img').src = list[i].src; $('#pv-n').textContent = list.length > 1 ? `${i + 1} / ${list.length}` : ''; };
  openModal(`<div class="ph-view"><img id="pv-img" alt=""></div><div class="muted small" id="pv-n" style="text-align:center"></div><div class="actions">${list.length > 1 ? '<button class="btn" id="pv-prev">前へ</button><button class="btn" id="pv-next">次へ</button>' : ''}<button class="btn ghost" id="pv-close">閉じる</button></div>`);
  draw(); $('#pv-close').onclick = closeModal;
  if (list.length > 1) { $('#pv-prev').onclick = () => { i = (i + list.length - 1) % list.length; draw(); }; $('#pv-next').onclick = () => { i = (i + 1) % list.length; draw(); }; }
}
// 「地図データだけ」の店・遠い店で道順を開く前に（v0.26.0・行ったらなかったにならないように）
function dirWarn(st, d) {
  const t = SH.trustOf(st); const far = d != null && d > 10000;
  openModal(`<h2>お出かけの前に</h2><p>${t && t.k === 'map' ? 'この店は地図データだけで、本めぐりではまだ確かめられていません。' : ''}${far ? 'ここから10km以上あります。' : ''}閉店やお休みのこともあるので、Googleマップで営業しているかを見てからお出かけください。</p><div class="actions"><a class="btn primary wide" href="${gmapDir(st)}" target="_blank" rel="noopener" id="dw-go">${icon('map')}Googleマップで道順を見る</a><a class="btn wide" href="${gmapPlace(st)}" target="_blank" rel="noopener">${icon('search')}営業時間を見る</a><button class="btn ghost wide" id="dw-no">やめる</button></div>`);
  $('#dw-no').onclick = closeModal; $('#dw-go').addEventListener('click', () => setTimeout(closeModal, 300));
}
// 店のことを知らせる（11/27 テスターさんの声「その住所に本屋がある、ない、営業してる、していない。これの申告がイマイチわかりづらい」→ ぶっくまさん「この店の情報のまちがいを知らせる」「近くても下記でよい」）
// 入口は1つ。店の前（射程内・お試し歩きでないとき）は「閉店している」「しばらくお休み」の代わりに「閉まっていた・見つからない」（前の「お店が見つからない」はここにまとめた）
// 「営業していた」のボタンは外した（11/27 ぶっくまさん「出さなくていいのでは？」。店の前で押すスタンプが「ある・営業している」の知らせを兼ねる＝「最近スタンプが押された」の印）
function fixMenu(st, near) {
  const x = $('#sheet-extra'); const lib = isLib(st); const here = near && !POS.fake;
  x.innerHTML = `<div class="actions fix-acts">${here ? '<button class="btn w" data-f="shut">閉まっていた・見つからない</button>' : `<button class="btn" data-f="report">${lib ? '閉館している' : '閉店している'}</button><button class="btn" data-f="pause">しばらくお休み</button>`}<button class="btn" data-f="rename">名前が違う</button><button class="btn" data-f="moved">場所が違う</button><button class="btn w" data-f="type">種類が違う（新刊・古書・図書館など）</button></div>`;
  const o = here ? { near: true } : {};
  $$('#sheet-extra [data-f]').forEach((b) => b.addEventListener('click', () => { sfx.click(); const f = b.dataset.f;
    if (f === 'shut') shutBox(st); else if (f === 'pause') pauseBox(st, o); else if (f === 'type') typeBox(st, o); else if (f === 'moved') movedBox(st, o); else reportBox(st, f, f === 'rename' ? o : {}); }));
  x.scrollIntoView({ block: 'nearest' });
}
// 閉まっていた・見つからない（店の前だけ）：今日はお休み／しばらくお休み／閉店／見つからない・移転 から選ぶ
function shutBox(st) {
  const x = $('#sheet-extra'); const lib = isLib(st);
  x.innerHTML = `<div class="rp"><b>どうでしたか？</b><div class="muted small">見たままで大丈夫です。</div><div class="actions fix-acts"><button class="btn w" data-s="holiday">今日はお休みだった（定休日など）</button><button class="btn w" data-s="pause">しばらくお休み（長期休業の貼り紙など）</button><button class="btn w" data-s="closed">${lib ? '閉館していた' : '閉店していた'}</button><button class="btn w" data-s="moved">${lib ? '図書館' : 'お店'}が見つからない・移転していた</button><button class="btn ghost w" data-s="no">やめる</button></div></div>`;
  x.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { sfx.click(); const k = b.dataset.s;
    if (k === 'no') x.innerHTML = ''; else if (k === 'holiday') holidayBox(st); else if (k === 'pause') pauseBox(st, { near: true }); else if (k === 'closed') reportBox(st, 'report', { near: true, why: lib ? '閉館していた' : '閉店していた' }); else movedBox(st, { near: true, why: '見つからない・移転' }); }));
  x.scrollIntoView({ block: 'nearest' });
}
// 今日はお休みだった：運営への記録だけ（地図はそのまま）
function holidayBox(st) {
  const x = $('#sheet-extra');
  x.innerHTML = `<div class="rp"><b>今日はお休みだった</b><div class="muted small">運営に記録として知らせます。定休日や臨時のお休みでは、地図はそのままです。</div>${NOTE_IN('定休日は水曜と貼り紙')}<div class="actions"><button class="btn primary" id="hd-ok">知らせる</button><button class="btn ghost" id="hd-no">やめる</button></div></div>`;
  $('#hd-no').onclick = () => { x.innerHTML = ''; };
  $('#hd-ok').onclick = () => { if (!st.demo && !st.custom) E.queueReport({ kind: 'holiday', store: st.i, orig: st.n, note: $('#rp-note').value.trim().slice(0, 100) }); x.innerHTML = ''; toast('ありがとうございます。運営に知らせました', 'ok'); };
  x.scrollIntoView({ block: 'nearest' });
}
// しばらくお休み：運営が確かめて「休業中」の印（地図からは外さない・スタンプは押せる）
function pauseBox(st, o = {}) {
  const x = $('#sheet-extra'); const pw = placeWord(st); const tag = (nt) => (o.near ? '【店の前から】' : '') + nt;
  x.innerHTML = `<div class="rp"><b>この${pw}は、しばらくお休みですか？</b><div class="muted small">運営が確かめてから、みんなの地図に「休業中」の印を付けます（地図からは外しません）。</div>${REWARD(false)}${NOTE_IN('12月10日まで改装でお休みと貼り紙')}<div class="actions"><button class="btn primary" id="pz-ok">運営に知らせる</button><button class="btn ghost" id="pz-no">やめる</button></div></div>`;
  $('#pz-no').onclick = () => { x.innerHTML = ''; };
  $('#pz-ok').onclick = () => { if (!st.demo && !st.custom) E.queueReport({ kind: 'pause', store: st.i, orig: st.n, note: tag($('#rp-note').value.trim().slice(0, 100)) }); x.innerHTML = ''; toast(`ありがとうございます。${THANKS}`, 'ok'); };
  x.scrollIntoView({ block: 'nearest' });
}
// 種類が違う：新刊・古書・新刊も古書も・ブックカフェ・図書館・本屋ではない（神保町のように、いろいろな店が並ぶ所で。ブックカフェは、まだ地図の種類にないので報告として集めるだけ）
const TYPES = [['book', '新刊の本屋'], ['used', '古書店（古本屋）'], ['both', '新刊も古書もある'], ['cafe', 'ブックカフェ（本が読める・買えるカフェ）'], ['lib', '図書館'], ['none', '本屋ではない（ギャラリー・事務所・倉庫など）']];
const typeNow = (st) => (isLib(st) ? 'lib' : st.bc ? 'cafe' : st.ub ? 'both' : st.u ? 'used' : 'book');
function typeBox(st, o = {}) {
  const x = $('#sheet-extra'); const now = typeNow(st); const tag = (nt) => (o.near ? '【店の前から】' : '') + nt;
  x.innerHTML = `<div class="rp"><b>この${placeWord(st)}の種類は？</b><div class="muted small">いまは「${TYPES.find((t) => t[0] === now)[1]}」として載っています</div>${TYPES.map(([k, l]) => `<label class="chk"><input type="radio" name="ty" value="${k}"${k === now ? ' disabled' : ''}> ${l}${k === now ? '（いまの種類）' : ''}</label>`).join('')}${REWARD(false)}${NOTE_IN('洋書の古書店')}<div class="actions"><button class="btn primary" id="ty-ok">運営に知らせる</button><button class="btn ghost" id="ty-no">やめる</button></div></div>`;
  $('#ty-no').onclick = () => { x.innerHTML = ''; };
  $('#ty-ok').onclick = () => { const v = ($('#sheet-extra input[name=ty]:checked') || {}).value; if (!v) { toast('種類を選んでください', 'warn'); return; }
    if (!st.demo && !st.custom) E.queueReport({ kind: 'type', store: st.i, orig: st.n, place: v, note: tag($('#rp-note').value.trim().slice(0, 100)) }); x.innerHTML = ''; toast(`ありがとうございます。${THANKS}`, 'ok'); };
  x.scrollIntoView({ block: 'nearest' });
}
// 閉店している・名前が違う（v0.17.0）：この端末の地図はすぐ直し、「運営にも知らせる」なら報告を送る（確かめてから、みんなの地図も直る）
const SEND_CHK = (what) => `<label class="chk rp-send"><input type="checkbox" id="rp-send" checked> 運営にも知らせる（確かめてから、みんなの地図も${what}）</label>`;
const NOTE_IN = (eg) => `<div class="field"><input type="text" id="rp-note" maxlength="100" placeholder="ひとこと（なくてもよい）例：${eg}" aria-label="ひとこと"></div>`;
const THANKS = `運営にも知らせました。直ったら +${MAP_CREDIT.fix}ページと称号をお届けします`; // ③ 送った直後に特典を約束する（v0.29.0）
// ①② 報告の特典のひとこと（v0.29.0。11/20 ぶっくまさん「見つけて報告した場合に特典がつくことはもっとアピールしたい」）
const REWARD = (add) => `<div class="rp-reward">${icon('flag')}<span>${add ? `地図に載ったら <b>+${MAP_CREDIT.add}ページ</b>と称号「開拓者」` : `直ったら <b>+${MAP_CREDIT.fix}ページ</b>と称号「地図守り」`}</span></div>`;
// ④ 店のページ：まだ確かめられていない店（地図データだけ）には「行ったら見てください」
function reportBox(st, a, o = {}) {
  const x = $('#sheet-extra'); const pw = placeWord(st); const tag = (nt) => (o.near ? `【店の前から${o.why ? '・' + o.why : ''}】` : '') + nt; // v0.26.0
  x.innerHTML = a === 'report'
    ? `<div class="rp"><b>この${pw}を地図から外しますか？</b><div class="muted small">${isLib(st) ? '閉館した図書館' : '閉店した店・本屋ではない店'}。あなたの地図からはすぐに外れます（設定から戻せます）</div>${SEND_CHK('直します')}${REWARD(false)}${NOTE_IN('10月末で閉店と貼り紙があった')}<div class="actions"><button class="btn primary" id="rp-ok">外す</button><button class="btn ghost" id="rp-no">やめる</button></div></div>`
    : `<div class="rp"><div class="field"><label for="rn-name">いまの正しい${pw === '図書館' ? '館名' : '店名'}</label><input type="text" id="rn-name" value="${esc(st.n)}" maxlength="60"></div>${SEND_CHK('直します')}${REWARD(false)}${NOTE_IN('看板が変わっていた')}<div class="actions"><button class="btn primary" id="rn-ok">直す</button><button class="btn ghost" id="rn-no">やめる</button></div></div>`;
  const send = () => $('#rp-send').checked; const note = () => $('#rp-note').value.trim().slice(0, 100);
  if (a === 'report') {
    $('#rp-no').onclick = () => { x.innerHTML = ''; };
    $('#rp-ok').onclick = () => { const s = send(), nt = note(); hideStore(st); save(); if (s && !st.demo && !st.custom) E.queueReport({ kind: 'closed', store: st.i, orig: st.n, note: tag(nt) }); MAP.setStores(STORES); applyMapStates(); updateNear(); closeSheet(); toast(`${st.n} を外しました${s ? '。' + THANKS : ''}`, 'ok'); };
    return;
  }
  $('#rn-name').focus(); $('#rn-no').onclick = () => { x.innerHTML = ''; };
  $('#rn-ok').onclick = () => { const n = $('#rn-name').value.trim(); if (!n || n === st.n) { x.innerHTML = ''; return; } const s = send(), nt = note(); if (s && !st.demo && !st.custom) E.queueReport({ kind: 'rename', store: st.i, orig: st.n, name: n.slice(0, 80), note: tag(nt) }); renameStore(st, n); save(); MAP.setStores(STORES); applyMapStates(); updateNear(); toast(`名前を直しました（この端末）${s ? '。' + THANKS : ''}`, 'ok'); openSheet(st.i, true); };
}
// 場所が違う（v0.36.6・サーバー 1.13.0。11/24 ぶっくまさん「位置が違う店舗がありました。報告することがいまはできません」）
// 正しい店の場所を「いまいる場所」「地図で選ぶ」「住所で」から選んで、運営に知らせる。運営が確かめてから、みんなの地図のピンが動く（この端末でもすぐには動かさない）
// 送るのは、店の番号・選んだ店の場所・ひとことだけ。「いまいる場所」を選んだときは、その場所を店の場所として送る
function movedBox(st, o = {}, picked = null) {
  const x = $('#sheet-extra'); const pw = placeWord(st); const tag = (nt) => (o.near ? `【店の前から${o.why ? '・' + o.why : ''}】` : '') + nt;
  const first = picked ? 'pick' : hasPos() && o.near ? 'here' : 'pick';
  x.innerHTML = `<div class="rp"><b>この${pw}の正しい場所を教えてください</b><div class="muted small">運営が確かめてから、みんなの地図のピンを動かします。送るのは、${pw}の番号と、選んだ場所と、ひとことだけです。</div>${REWARD(false)}
    <div class="field"><label>${pw === '図書館' ? '図書館' : 'お店'}がある場所</label>
      <label class="chk"><input type="radio" name="mv-pos" value="here" ${hasPos() ? '' : 'disabled'} ${first === 'here' ? 'checked' : ''}> いまいる場所（${pw}の前にいるとき）</label>
      <label class="chk"><input type="radio" name="mv-pos" value="pick" ${first === 'pick' ? 'checked' : ''}> 地図で選ぶ${picked ? `（選んだ場所 ${picked.lat.toFixed(4)}, ${picked.lng.toFixed(4)}）` : ''}</label>
      <div class="mv-pick"><button type="button" class="btn" id="mv-pick">${picked ? '選び直す' : '地図で場所を選ぶ'}</button></div>
      <label class="chk"><input type="radio" name="mv-pos" value="addr"> 住所で</label><div class="two ad-addr"><input type="text" class="in" id="mv-addr" maxlength="80" placeholder="例：大阪府大阪市北区梅田3-1-3" enterkeyhint="search"><button type="button" class="btn" id="mv-addr-go">さがす</button></div><div class="muted small" id="mv-addr-out">住所は、場所を調べるために国土地理院の住所検索に送ります。</div></div>
    ${NOTE_IN('2つ先のビルに移っていた')}<div class="actions"><button class="btn primary" id="mv-ok">運営に知らせる</button><button class="btn ghost" id="mv-no">やめる</button></div></div>`;
  $('#mv-no').onclick = () => { x.innerHTML = ''; };
  $('#mv-pick').onclick = () => pickOnMap(st, (ll) => { openSheet(st.i, true); movedBox(st, o, ll); const e2 = $('#sheet-extra'); if (e2) e2.scrollIntoView({ block: 'nearest' }); });
  let byAddr = null; const out = $('#mv-addr-out');
  const findAddr = async () => { const q = $('#mv-addr').value.trim().slice(0, 80); if (!q) { toast('住所を入れてください', 'warn'); return; } $('input[name=mv-pos][value=addr]').checked = true; out.textContent = 'さがしています…'; byAddr = null;
    try { const r = await fetch('https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent(q)); const j = r.ok ? await r.json() : []; const f = Array.isArray(j) && j[0]; const co = f && f.geometry && f.geometry.coordinates;
      if (!co || co.length < 2) { out.textContent = '見つかりませんでした。番地まで入れるか、「地図で選ぶ」で知らせてください'; return; }
      byAddr = { lat: +co[1], lng: +co[0] }; out.textContent = `見つかった場所：${(f.properties && f.properties.title) || q}（いまのピンから${fmtDist(dist(st.la, st.lo, byAddr.lat, byAddr.lng))}）`;
    } catch (e) { out.textContent = 'さがせませんでした。ネットを確かめて、もう一度押してください'; } };
  $('#mv-addr-go').onclick = findAddr; $('#mv-addr').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findAddr(); } });
  $('#mv-ok').onclick = () => { const pick = ($('input[name=mv-pos]:checked') || {}).value; let ll = null;
    if (pick === 'here' && hasPos()) ll = { lat: POS.lat, lng: POS.lon }; else if (pick === 'pick') ll = picked; else if (pick === 'addr') ll = byAddr;
    if (!ll) { toast(pick === 'addr' ? '住所の「さがす」を押して、場所を見つけてください' : '「地図で場所を選ぶ」を押して、場所を選んでください', 'warn'); return; }
    if (dist(st.la, st.lo, ll.lat, ll.lng) < 15) { toast('いまのピンと、ほとんど同じ場所です。場所を選び直してください', 'warn'); return; }
    if (!st.demo && !st.custom) E.queueReport({ kind: 'moved', store: st.i, orig: st.n, lat: +ll.lat.toFixed(5), lon: +ll.lng.toFixed(5), note: tag($('#rp-note').value.trim().slice(0, 100)) });
    x.innerHTML = ''; toast(THANKS, 'ok'); };
}
// 地図で場所を選ぶ（v0.36.6）：店のページを閉じて、真ん中に＋を出す。地図を動かして「ここにする」
function pickOnMap(st, done) {
  closeSheet(); MAP.flyTo(st.lo, st.la, 17);
  const cross = document.createElement('div'); cross.id = 'pick-cross'; cross.setAttribute('aria-hidden', 'true'); $('#view-map').appendChild(cross);
  const end = () => { cross.remove(); hideBand('pickpos'); };
  hideBand('pickpos');
  showBand('pickpos', '地図を動かして、＋をお店の場所に合わせてください', [['ここにする', () => { const c = MAP.center(); end(); done({ lat: c.lat, lng: c.lng }); }], ['やめる', () => { end(); openSheet(st.i, true); }]], 'pin', true);
  const bx = $('#band-pickpos .band-x'); if (bx) bx.addEventListener('click', () => cross.remove());
}
export function openSheet(id, quiet) {
  const st = BYID.get(id); if (!st) return;
  const vs = G.visitsOf(id), cs = G.cardsOf(id), want = S.wants.includes(id), stamp = S.stamps[id], r = rarityOf(st), feat = isFeat(st.i), reg = G.regularInfo(id);  const { d, near, text: distText, key: posKey } = sheetPos(st);
  const b = [];
  if (st.closed) b.push('<span class="badge">閉店（みんなの地図から外しました）</span>'); if (st.demo) b.push('<span class="badge">見本（実在しません）</span>'); if (st.pend) b.push('<span class="badge">確かめ中の店（あなたの地図だけ）</span>'); if (st.custom) b.push('<span class="badge">自分で追加</span>'); if (st.fix) b.push('<span class="badge">名前を直した（この端末）</span>'); if (st.ov) b.push('<span class="badge">名前を確認ずみ</span>'); if (st.sw) b.push('<span class="badge ao">店のサイト・SNSで確認</span>'); else if (st.cf || st.x) b.push('<span class="badge ao">公式一覧で確認</span>');
  if (st.part && st.part.fresh) b.push(`<span class="badge part">参加店</span>${st.part.isNew ? '<span class="badge new">新しく届いた</span>' : ''}`); // v0.27.0
  if (feat) b.push(`<span class="badge feat">${icon('crown')}今週の推し店</span>`); if (st.u) b.push(st.ub ? '<span class="badge">新刊・古書</span>' : '<span class="badge">古書店</span>'); if (st.bc) b.push('<span class="badge">ブックカフェ</span>'); if (isLib(st)) b.push('<span class="badge lib">図書館</span>');
  b.push(stamp ? `<span class="badge shu">スタンプ ${fmtDate(stamp.d)}</span>${stamp.trial ? '<span class="badge trial">体験</span>' : ''}` : vs.length ? `<span class="badge sumi">記録 ${vs.length}回</span>` : '<span class="badge">まだ</span>');
  for (const e of E.liveEvents().filter((x) => E.isTarget(x, st)).slice(0, 2)) { const fr = E.frameFor(e, st); b.push(`<span class="badge evb" style="--evc:${esc(fr.color)}">${esc(fr.label || e.name)}${fr === e.special ? '（特別な枠）' : '（イベント）'}</span>`); }
  const evn = E.liveEvents().find((x) => E.narrow(x) && E.isTarget(x, st)); // 参加店の一覧へ（v0.18.1）
  const evl = evn ? `<button class="evlink" data-evlist="${evn.id}" style="--evc:${esc(evn.frame.color)}">${icon('pin')}<span>${esc(evn.frame.label || evn.name)}の参加店をすべて見る（${STORES.filter((s) => E.isTarget(evn, s)).length}店）</span><b>›</b></button>` : '';
  if (cs.length) b.push(`<span class="badge">カード${cs.length}枚</span>`); if (want) b.push(`<span class="badge gold">${icon('heart')}行きたい</span>`); if (near) b.push('<span class="badge gold">射程内</span>');
  const rec = st.rec ? (st.rec.srv ? srvPickHTML(st) : pickHTML(st)) : '';
  const warnDir = !near && !st.closed && !st.demo && !st.custom && !POS.fake && ((SH.trustOf(st) || {}).k === 'map' || (d != null && d > 10000)); // 道順の前のひとこと（v0.26.0）
  const hist = vs.length ? `<div class="muted small" style="margin-top:8px">${vs.slice(-3).reverse().map((v) => `${fmtDate(v.d)}${v.near ? '（スタンプ）' : '（記録）'}${v.memo ? '「' + esc(v.memo) + '」' : ''}`).join('<br>')}</div>` : '';
  const srcLine = `情報：${st.srv ? '本めぐりの運営が追加' : st.ob ? 'SNS推し本大賞2026 展開店舗一覧' : st.wk ? '全国書店案内などの名簿（最新の営業は未確認）' : st.sw ? '店のホームページ・SNS' : st.x ? 'チェーンの公式店舗一覧' : 'OpenStreetMap'}${st.c ? `・${st.c.slice(0, 4)}年${Number(st.c.slice(5))}月に確認` : ''}${st.cf || st.x || st.srv || st.wk ? '' : '（古いことがあります）'}`;
  // いちばん大きいボタン（v0.14.5）：射程内＝スタンプ／離れている＝道順（Googleマップ）／お試し歩き＝ワープ。「来た記録だけ」は下の段へ
  const main = st.closed ? '<div class="note">この店は閉店しました。押したスタンプと記録は、めぐり帳に残っています。</div>'
    : near ? `<button class="btn primary wide" data-act="checkin">${stamp ? `${icon('stamp')}もう一度押す（来店）` : `${icon('stamp')}スタンプを押す${feat ? `（+${PG.feat}ページ）` : ''}`}</button>`
    : POS.fake ? `<button class="btn primary wide" data-act="warp">${icon('warp')}この店へワープ</button>`
    : st.demo ? '<button class="btn primary wide" data-act="checkin">来た記録だけ（スタンプなし）</button>'
    : warnDir ? `<button class="btn primary wide" data-act="dir">${icon('map')}道順を見る</button>`
    : `<a class="btn primary wide" href="${gmapDir(st)}" target="_blank" rel="noopener">${icon('map')}道順を見る</a>`;
  $('#sheet-body').innerHTML = `${coverHTML(st)}
    <div class="sheet-head"><div class="stamp-sm">${stampSVG(st, !!stamp, 72, { rank: reg.rank, ev: stamp ? E.storeFrame(st.i) : null })}</div><div style="min-width:0"><h2>${esc(st.n)}</h2><div class="stars">${stars(r)} <span class="muted small">${esc(rarityText(st))}</span></div></div></div>
    <div style="margin-top:8px">${b.join('')}</div>${evl}
    <div class="muted small" id="sheet-dist">${esc(distText)}</div>${trustHTML(st)}
    <div class="actions">${main}</div>${snsHTML(st)}${rec}${fairsHTML(st)}${shelfHTML(st)}
    <div class="actions">
      ${st.closed ? '' : `<button class="btn" data-act="card">${icon('barcode')}本と出会った</button>
      <button class="btn" data-act="want">${icon('heart')}${want ? '行きたいを外す' : '行きたい'}</button>`}
      ${stamp ? `<button class="btn" data-act="share">${icon('share')}シェア</button>` : ''}${reg.rank >= 2 ? `<button class="btn" data-act="regshare">${icon('crown')}常連度シェア</button>` : ''}
      ${st.demo || st.closed ? '' : `<a class="btn" href="${gmapPlace(st)}" target="_blank" rel="noopener">${icon('search')}Googleマップで店を見る</a>${near || POS.fake ? `<a class="btn" href="${gmapDir(st)}" target="_blank" rel="noopener">${icon('map')}道順</a>` : ''}`}
      ${!near && !st.closed && (POS.fake || !st.demo) ? '<button class="btn" data-act="checkin" title="スタンプは押さず、来たことだけ記録します">来た記録だけ</button>' : ''}
      ${st.demo || st.closed ? '' : '<div class="muted small" style="grid-column:1/-1;width:100%">営業時間・道順は、Googleマップが開きます</div>'}
    </div>${st.demo ? '' : `<div class="reg"><div class="reg-h"><span class="badge ${reg.rank >= 3 ? 'shu' : reg.rank >= 2 ? 'gold' : ''}">常連度 ${reg.rank ? esc(reg.name) : 'まだ'}</span><span class="muted small">来店 ${reg.days}日${reg.next ? `・あと${reg.toNext}日で「${esc(reg.next.name)}」` : '・最高位'}</span></div><div class="rally" role="img" aria-label="常連度 ${G.REGULAR_NAMES.length}段階のうち${reg.rank}">${G.REGULAR_NAMES.map((nm, k) => `<i class="${k < reg.rank ? (k === G.REGULAR_NAMES.length - 1 ? 'top' : 'on') : ''}" title="${esc(nm)}">${k < reg.rank ? icon('check') : ''}</i>`).join('')}</div><div class="rally-l"><span>${esc(G.REGULAR_NAMES[0])}</span><span>${esc(G.REGULAR_NAMES[G.REGULAR_NAMES.length - 1])}</span></div></div>`}${hist}
    <div class="muted small" style="margin-top:10px">${st.a ? addrLine(st) : st.aa ? `${esc(st.aa)} 付近<span class="addr-note">（位置からの目安）</span>` : `${st.custom ? '' : '住所の情報なし（地図データより）'}　${esc(prefOf(st))}`}</div>${st.demo || st.custom ? '' : `<div class="muted small">${esc(srcLine)}</div>`}
    ${st.demo || st.custom || st.pend || st.closed ? '' : `<div class="fix-row"><button class="fix-open" data-act="fixmenu">${icon('flag')}<span><b>この${placeWord(st)}の情報のまちがいを知らせる</b><small>${isLib(st) ? '閉館' : '閉店'}・名前・場所・種類がちがうとき</small></span></button>${st.part ? '' : `<button class="linkish" data-act="join">${isLib(st) ? '図書館' : 'お店'}の方へ</button>`}</div>`}
    <div id="sheet-extra"></div>`;
  mountX($('#sheet-body')); // お店の X の投稿（v0.35.0）
  const fm = $('#sheet-body .fair-more-btn'); if (fm) fm.onclick = () => { const box = $('#sheet-body .fair-more'); if (!box) return; box.hidden = false; fm.remove(); mountX(box); };
  $$('#sheet-body [data-evlist]').forEach((x) => x.addEventListener('click', () => emit('evlist', x.dataset.evlist)));
  const pc = $('#sheet-body .pick-card[data-card]'); if (pc) E.loadCard(st.i).then((r) => { if (pc.isConnected) pc.innerHTML = r.url ? cardImg(r.url, st.rec) : `<div class="pick-wait">${CARD_TEXT[r.error] || CARD_TEXT.net}</div>`; });
  if (st.rec && st.rec.srv) { bindPick(st); if (pickOpen(st)) SH.openPick(st).then((seen) => { const el = $('#sheet-pick'); if (seen && el && el.isConnected && $('#sheet').dataset.id === st.i) { el.outerHTML = srvPickHTML(st); bindPick(st); } else if (!seen && el && el.querySelector('.pick-wait')) el.querySelector('.pick-wait').textContent = 'いまは書名を読み込めませんでした。電波のよいところで、店のページを開き直してください'; }); }
  $('#sheet-body').onclick = (e) => { const im = e.target.closest && e.target.closest('img[data-ph]'); if (im && im.src) photoViewer(im); };
  const cv = $('#sheet-body .pick-cover[data-isbn]:not(#sheet-pick .pick-cover)'); if (cv) lookupIsbn(cv.dataset.isbn).then((bk) => { if (bk && bk.cover && cv.isConnected) cv.innerHTML = `<img src="${esc(bk.cover)}" alt="" referrerpolicy="no-referrer">`; });
  $$('#sheet-body [data-act]').forEach((btn) => btn.addEventListener('click', () => { sfx.click(); const a = btn.dataset.act;
    if (a === 'checkin') startCheckin(st, near); else if (a === 'card') startCard(st); else if (a === 'share') shareStampUI(st); else if (a === 'regshare') shareStampUI(st, { regular: true }); else if (a === 'warp') warp(st);
    else if (a === 'fixmenu') fixMenu(st, near);
    else if (a === 'report' || a === 'rename') reportBox(st, a);
    else if (a === 'dir') dirWarn(st, d);
    else if (a === 'moved') movedBox(st);
    else if (a === 'join') openInbox('join', { store: { i: st.i, n: st.n, lib: isLib(st) } }); // 参加の申し込み（v0.37.0・まだ参加店でない店だけ）
    else { const r2 = G.toggleWant(id); applyMapStates(); refreshHud(); openSheet(id, true); r2.rewards.forEach((x) => toast(x, 'ok')); } }));
  const sheet = $('#sheet'); sheet.dataset.id = id; sheet.dataset.pk = posKey; sheet.hidden = false;
  if (!quiet) { if (currentView !== 'map') switchView('map'); MAP.flyTo(st.lo, st.la, 14); G.noteLook(id).forEach((x) => toast(x, 'ok')); refreshHud(); }
}
// ---------- 地図の吹き出し（v0.27.0）：寄せたとき、参加店のピンから書店員さんのヒント ----------
// 画面の中で、真ん中に近い3店まで。16字で切る。動かない（本めぐりは静かに）。押すと店のページ
const BUB = new Map(); const BUB_ZOOM = 10, BUB_MAX = 3, BUB_LEN = 16; // v0.32.12：ピンが1軒ずつ見える広さ（10）から出す（前は14・ぶっくまさん「ある程度拡大しないと出ない」）
// ピンの大きさは広さで変わる（map.js の sz：8→0.5、12→0.66、15→0.9）。吹き出しの高さをピンに合わせる
const pinScale = (z) => (z <= 8 ? 0.5 : z <= 12 ? 0.5 + (z - 8) * (0.16 / 4) : z <= 15 ? 0.66 + (z - 12) * (0.24 / 3) : 0.9);
const bubOff = (z) => -Math.round(62 * pinScale(z) / 0.9);
const bubText = (t) => (t.length > BUB_LEN ? t.slice(0, BUB_LEN) + '…' : t);
export function updateBubbles() {
  const map = MAP.M.map; if (!map || !MAP.M.ready || typeof maplibregl === 'undefined') return;
  let want = [];
  if (map.getZoom() >= BUB_ZOOM) {
    const bd = map.getBounds(), c = map.getCenter();
    want = STORES.filter((s) => s.part && s.part.bubble && !s.closed && bd.contains([s.lo, s.la])).map((s) => ({ s, d: dist(c.lat, c.lng, s.la, s.lo) })).sort((a, b) => a.d - b.d).slice(0, BUB_MAX).map((x) => x.s);
  }
  const keep = new Set(want.map((s) => s.i));
  for (const [id, mk] of BUB) if (!keep.has(id)) { mk.remove(); BUB.delete(id); }
  for (const s of want) {
    const fair = !!(s.shop && s.shop.fairs && s.shop.fairs.length); const key = s.part.bubble + (fair ? '|f' : '');
    const old = BUB.get(s.i); if (old && old._key === key) continue; if (old) { old.remove(); BUB.delete(s.i); }
    const el = document.createElement('button'); el.type = 'button'; el.className = 'map-bubble';
    el.innerHTML = `<span class="mb-in"><b>1冊</b>${fair ? '<i>フェア</i>' : ''}${esc(bubText(s.part.bubble))}</span>`; // 札と文を同じ流れで2行まで
    const stop = (e) => e.stopPropagation();
    el.addEventListener('mousedown', stop); el.addEventListener('touchstart', stop, { passive: true }); el.addEventListener('dblclick', stop);
    el.addEventListener('click', (e) => { e.stopPropagation(); openSheet(s.i); });
    const mk = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, bubOff(map.getZoom())] }).setLngLat([s.lo, s.la]).addTo(map); mk._key = key; BUB.set(s.i, mk);
    el.setAttribute('aria-label', `${s.n}　書店員さんのひとこと「${s.part.bubble}」`); // 地図の部品が「Map marker」に書きかえるので、あとで入れる
  }
  const off = bubOff(map.getZoom()); for (const mk of BUB.values()) mk.setOffset([0, off]); // 広さが変わったら、高さをピンに合わせ直す
}
// ---------- さがす・追加 ----------
// v0.23.0：検索窓はふだんしまっておき、右上の虫めがねで開く（テストプレイの声「画面の四角が多い」）。＋（地図にない本屋）は、見つからなかったときに出す
export function setupSearch() {
  const inp = $('#search'), res = $('#search-results'), box = $('#search-box'), btn = $('#btn-search');
  const setOpen = (on) => { box.hidden = !on; btn.classList.toggle('on', on); btn.setAttribute('aria-expanded', String(on)); btn.innerHTML = icon(on ? 'close' : 'search'); btn.setAttribute('aria-label', on ? '検索を閉じる' : '店をさがす'); if (on) inp.focus(); else { inp.value = ''; res.hidden = true; res.innerHTML = ''; inp.blur(); } };
  btn.onclick = () => setOpen(box.hidden);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  inp.addEventListener('input', () => { if (!inp.value.trim()) { res.hidden = true; res.innerHTML = ''; return; } const hits = search(inp.value);
    res.innerHTML = hits.map((s) => `<div class="item" data-id="${esc(s.i)}">${isFeat(s.i) ? '👑 ' : ''}${esc(s.n)} <span class="stars">${'★'.repeat(rarityOf(s))}</span><div class="muted small">${esc(s.a || prefOf(s))}</div></div>`).join('') || '<div class="item muted">見つかりません</div><div class="item add-link" id="sr-add">＋ 地図にない本屋を知らせる</div>'; res.hidden = false;
    $$('#search-results .item[data-id]').forEach((el) => el.addEventListener('click', () => { setOpen(false); jumpTo(el.dataset.id); }));
    const add = $('#sr-add'); if (add) add.addEventListener('click', () => { setOpen(false); startAdd(); }); });
  inp.addEventListener('blur', () => setTimeout(() => { res.hidden = true; if (!inp.value.trim() && document.activeElement !== inp) setOpen(false); }, 200));
}
// 地図にない本屋（v0.18.1）：運営に知らせるだけ。運営が確かめて承認すると、みんなの地図に出る（11/3 ぶっくまさん「運営の承認のみにしたいです」）
// 前は、自分の地図にすぐ足していた（S.custom）。前に足した店は、その人の地図にそのまま残す
export function startAdd(at) { // at：地図を長押しした所 { lat, lng }（v0.31.0）
  const c = MAP.center(); const first = at ? 'at' : hasPos() ? 'here' : 'center';
  openModal(`<h2>地図にない本屋を知らせる</h2><p class="hint">運営が確かめてから、みんなの地図に載せます（すぐには出ません）。送るのは、店の名前と場所と、書いたひとことだけです。</p>${REWARD(true)}
    <div class="field"><label for="ad-name">店の名前</label><input type="text" id="ad-name" placeholder="例：○○書店 △△店"></div><div class="field"><label>種類</label>${[['book', '新刊の本屋'], ['used', '古書店（古本屋）'], ['cafe', 'ブックカフェ（本が読める・買えるカフェ）'], ['lib', '図書館'], ['unk', 'わからない']].map(([k, l]) => `<label class="chk"><input type="radio" name="ad-kind" value="${k}"> ${l}</label>`).join('')}</div>
    <div class="field"><label>場所</label>${at ? `<label class="chk"><input type="radio" name="ad-pos" value="at" checked> 長押しした所（${at.lat.toFixed(4)}, ${at.lng.toFixed(4)}）</label>` : ''}<label class="chk"><input type="radio" name="ad-pos" value="here" ${hasPos() ? '' : 'disabled'} ${first === 'here' ? 'checked' : ''}> いまいる場所</label><label class="chk"><input type="radio" name="ad-pos" value="center" ${first === 'center' ? 'checked' : ''}> いま地図の真ん中（${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}）</label><label class="chk"><input type="radio" name="ad-pos" value="addr"> 住所で</label><div class="two ad-addr"><input type="text" class="in" id="ad-addr" maxlength="80" placeholder="例：大阪府大阪市北区梅田3-1-3" enterkeyhint="search"><button type="button" class="btn" id="ad-addr-go">さがす</button></div><div class="muted small" id="ad-addr-out">住所は、場所を調べるために国土地理院の住所検索に送ります。</div></div>
    ${NOTE_IN('2階にある古本屋')}
    <div class="actions"><button class="btn primary" id="ad-save">運営に知らせる</button><button class="btn ghost" id="ad-cancel">やめる</button></div>`);
  $('#ad-cancel').onclick = closeModal; $('#ad-name').focus();
  // 住所 → 場所（国土地理院の住所検索。いちばん上の候補を使い、見つかった住所を見せて確かめてもらう）
  let byAddr = null; const out = $('#ad-addr-out');
  const findAddr = async () => { const q = $('#ad-addr').value.trim().slice(0, 80); if (!q) { toast('住所を入れてください', 'warn'); return; } $('input[name=ad-pos][value=addr]').checked = true; out.textContent = 'さがしています…'; byAddr = null;
    try { const r = await fetch('https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent(q)); const j = r.ok ? await r.json() : []; const f = Array.isArray(j) && j[0]; const co = f && f.geometry && f.geometry.coordinates;
      if (!co || co.length < 2) { out.textContent = '見つかりませんでした。番地まで入れるか、地図を長押しして知らせてください'; return; }
      byAddr = { lat: +co[1], lng: +co[0] }; out.textContent = `見つかった場所：${(f.properties && f.properties.title) || q}（${byAddr.lat.toFixed(4)}, ${byAddr.lng.toFixed(4)}）`; MAP.easeTo(byAddr.lng, byAddr.lat);
    } catch (e) { out.textContent = 'さがせませんでした。ネットを確かめて、もう一度押してください'; } };
  $('#ad-addr-go').onclick = findAddr; $('#ad-addr').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findAddr(); } });
  $('#ad-save').onclick = () => { const n = $('#ad-name').value.trim(); if (!n) { toast('店の名前を入れてください', 'warn'); return; }
    if ($('input[name=ad-pos]:checked').value === 'addr' && !byAddr) { toast('住所の「さがす」を押して、場所を見つけてください', 'warn'); return; } let la = c.lat, lo = c.lng; const pick = $('input[name=ad-pos]:checked').value; if (pick === 'here' && hasPos()) { la = POS.lat; lo = POS.lon; } else if (pick === 'at' && at) { la = at.lat; lo = at.lng; } else if (pick === 'addr' && byAddr) { la = byAddr.lat; lo = byAddr.lng; }
    const uid = 'u' + Date.now(), kind = ($('input[name=ad-kind]:checked') || {}).value || 'unk';
    E.queueReport({ kind: 'add', store: uid, name: n.slice(0, 80), lat: +la.toFixed(5), lon: +lo.toFixed(5), place: kind, /* 種類（11/27：前は「古書店」のチェックだけ。ブックカフェ・わからない はサーバー 1.16.0 から） */ note: $('#rp-note').value.trim().slice(0, 100) }); // つながらないときは、あとで送る
    addPending({ i: uid, n: n.slice(0, 80), la: +la.toFixed(5), lo: +lo.toFixed(5), k: kind, d: todayISO() }); save(); MAP.setStores(STORES); applyMapStates(); updateNear(); // 確かめ中の店として、この端末の地図にすぐ出す（v1.2.0）
    closeModal(); toast(`運営に知らせました。あなたの地図には「確かめ中の店」としてすぐ出ます（スタンプ・本のカードも使えます）。載ったら +${MAP_CREDIT.add}ページと称号「開拓者」`, 'ok'); };
}
