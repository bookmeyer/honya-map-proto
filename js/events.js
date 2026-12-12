// イベント（v0.10）：管理画面で作った設定をサーバーから読み、期間・対象の店・限定の枠・お題・称号を決める
// サーバーに送るのは「匿名の番号・店番号・日時・射程内か・お試し歩きか・イベント」だけ。位置の座標・名前・メモは送らない
// 書店員さんの手書きのカードも、ここからサーバーに頼む（v0.16.1。その店で押した記録がある端末だけに渡る）
// 店の情報の報告を送り、運営が直した閉店・名前を受け取る（v0.17.0）
// 読書と使い方の記録（v0.25.0）：読書の日時・長さ・読んだ場所の種類・移動読書の距離など。本の名前・位置は送らない（queueAct）
// サーバーに届かないときは、前回読んだ設定で動く。スタンプはいつでも押せる
// 特典（v1.1.0・サーバー 1.17.0）：特典の番号・対象の本・言葉・期間だけを受け取る（リンクは受け取らない）。対象かどうかはアプリの中で決め、サーバーには何も送らない（gift.js）
import { EVENTS_API, APP_VER, ACT_SINCE, MEET_SINCE, ATTR_SINCE, VIA_SINCE, COUNT_SINCE, INVITE_SINCE } from './config.js?v=1.2.0';
import { $, emit, prefOf, todayISO, on, openedVia, openedViaOS } from './util.js?v=1.2.0';
import { S, save } from './state.js?v=1.2.0';
import { isLib, setFixes, movePending, rebuild } from './data.js?v=1.2.0';

export const EV = { list: [], permitted: new Set(), cards: new Set(), gifts: [], ok: false, at: 0 };
const CACHE_KEY = 'meguri_events_v1';
const OUTBOX_MAX = 300;
// 試すときだけ、別のサーバーを指せる（localStorage の meguri_api）
export function apiBase() { try { const o = localStorage.getItem('meguri_api'); if (o && /^https?:\/\//.test(o) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return o; } catch (e) {} return EVENTS_API; } // 手元（localhost）だけ（v0.15.3）
const tms = (s) => { const x = Date.parse(s); return Number.isNaN(x) ? 0 : x; };
const STORE_ID = /^[A-Za-z0-9_.:-]{1,40}$/;
const HEX = /^#[0-9A-Fa-f]{6}$/; // 色は #000000 の形だけ（style に入るため。v0.15.3）
function valid(e) { return e && Number.isInteger(e.id) && typeof e.name === 'string' && tms(e.starts) && tms(e.ends) && e.frame && HEX.test(e.frame.color) && (!e.special || HEX.test(e.special.color)) && (!e.goal || (Number.isInteger(e.goal.count) && e.goal.count > 0 && typeof e.goal.title === 'string')) && (e.bonus == null || (Number.isInteger(e.bonus) && e.bonus >= 0 && e.bonus <= 500)) && (e.targetLabel == null || typeof e.targetLabel === 'string'); }
const prep = (e) => Object.assign({}, e, { _stores: new Set(e.stores || []), _prefs: new Set(e.prefs || []) });
// アプリのデータに書いたイベント（v0.17.3：サーバーを置く前でも出せる。id はマイナスで、サーバーのイベントと重ならない）
let STATIC = [], SERVER = [], staticP = null;
const loadStatic = () => staticP || (staticP = fetch('data/events.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((j) => { STATIC = j && Array.isArray(j.events) ? j.events.filter((e) => valid(e) && e.id < 0).map(prep) : []; }).catch(() => {}));
const merge = () => { EV.list = [...STATIC, ...SERVER]; };
function apply(j) {
  if (!j || !Array.isArray(j.events)) return;
  SERVER = j.events.filter((e) => valid(e) && e.id > 0).map(prep); merge();
  EV.permitted = new Set(Array.isArray(j.permitted) ? j.permitted : []);
  EV.cards = new Set(Array.isArray(j.cards) ? j.cards.filter((x) => typeof x === 'string' && STORE_ID.test(x)) : []); // 手書きのカードがある店（v0.16.1）
  applyFixes(j.fixes);
  EV.gifts = cleanGifts(j.gifts);
}
// 特典（v1.1.0）：形を確かめてから使う。前のサーバー（1.16 まで）は gifts を返さないので、空のまま
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function cleanGifts(a) {
  if (!Array.isArray(a)) return [];
  return a.filter((g) => g && Number.isInteger(g.id) && g.id > 0 && Array.isArray(g.isbns) && DAY.test(g.from || '')).map((g) => ({
    id: g.id, isbns: g.isbns.filter((x) => typeof x === 'string' && /^97[89]\d{10}$/.test(x)).slice(0, 100),
    label: String(g.label || '').slice(0, 20) || '特典を受け取る', note: String(g.note || '').slice(0, 80),
    from: g.from, to: DAY.test(g.to || '') ? g.to : '', how: g.how === 'scan' ? 'scan' : 'any',
  })).filter((g) => g.isbns.length);
}
export const giftURL = (id) => new URL('go.php?g=' + encodeURIComponent(id), apiBase()).toString(); // 運営のページ。出ている間だけ、本当のリンクへ案内する
// 運営が報告を確かめて直した閉店・名前（v0.17.0）。形を確かめてから data.js に渡し、変わったときだけ地図を描き直す（main.js の 'fixes'）
function applyFixes(f) {
  const ok = f && typeof f === 'object';
  const closed = ok && Array.isArray(f.closed) ? f.closed.filter((x) => typeof x === 'string' && STORE_ID.test(x)).slice(0, 5000) : [];
  const rename = new Map(); // Map にする（"__proto__" などの名前で、ふつうの入れ物を壊さないように）
  if (ok && f.rename && typeof f.rename === 'object' && !Array.isArray(f.rename)) for (const [k, v] of Object.entries(f.rename)) if (STORE_ID.test(k) && typeof v === 'string' && v.trim() && rename.size < 5000) rename.set(k, v.trim().slice(0, 80));
  // 管理画面で足した店（v0.18.0）：店番号は s＋番号・名前・場所（日本のなか）・住所・県・古書店（u）・図書館（t）
  const inJP = (la, lo) => typeof la === 'number' && typeof lo === 'number' && la >= 20 && la <= 46.5 && lo >= 122 && lo <= 154.5;
  const adds = ok && Array.isArray(f.add) ? f.add.filter((s) => s && typeof s.i === 'string' && /^s\d{1,9}$/.test(s.i) && typeof s.n === 'string' && s.n.trim() && inJP(s.la, s.lo)).slice(0, 5000)
    .map((s) => Object.assign({ i: s.i, n: s.n.trim().slice(0, 80), la: s.la, lo: s.lo, srv: 1 }, typeof s.a === 'string' ? { a: s.a.slice(0, 200) } : {}, typeof s.p === 'string' ? { p: s.p.slice(0, 10) } : {}, s.u === 1 ? { u: 1 } : {}, s.t === 'l' ? { t: 'l' } : {}, s.bc === 1 ? { bc: 1 } : {}, typeof s.r === 'string' && /^[0-9a-f]{16}$/.test(s.r) ? { r: s.r } : {})) : []; // bc：ブックカフェ（11/27・サーバー 1.16.3） // r：報告の印（サーバー 1.17.0〜。12/12 写し忘れで開拓者のお礼が出なかったのを直した）
  const hide = ok && Array.isArray(f.hide) ? f.hide.filter((x) => typeof x === 'string' && STORE_ID.test(x)).slice(0, 5000) : []; // お店の希望で地図から外した店（v0.26.0）
  // 場所を直した店（v0.36.6・サーバー 1.13.0）：{ 店番号: [緯度, 経度] }
  const move = new Map();
  if (ok && f.move && typeof f.move === 'object' && !Array.isArray(f.move)) for (const [k, v] of Object.entries(f.move)) if (STORE_ID.test(k) && Array.isArray(v) && inJP(v[0], v[1]) && move.size < 5000) move.set(k, [+v[0].toFixed(5), +v[1].toFixed(5)]);
  // 休業中の印（{ 店番号: "2026-11" }）・店の種類（{ 店番号: book・used・both・lib・none }。none＝本屋ではない は地図から外す）（11/27・サーバー 1.16.0）
  const pause = new Map(), type = new Map(), typeAll = new Map();
  if (ok && f.pause && typeof f.pause === 'object' && !Array.isArray(f.pause)) for (const [k, v] of Object.entries(f.pause)) if (STORE_ID.test(k) && typeof v === 'string' && pause.size < 5000) pause.set(k, /^\d{4}-\d{2}$/.test(v) ? v : 1);
  if (ok && f.type && typeof f.type === 'object' && !Array.isArray(f.type)) for (const [k, v] of Object.entries(f.type)) if (STORE_ID.test(k) && ['book', 'used', 'both', 'cafe', 'lib', 'none'].includes(v) && typeAll.size < 5000) { typeAll.set(k, v); if (v === 'none') hide.push(k); else type.set(k, v); }
  if (setFixes(closed, rename, adds, hide, move, pause, type)) emit('fixes');
  creditReports(closed, rename, hide, adds, move, pause, typeAll).catch(() => {});
}
// ---- 地図守り・開拓者（v0.26.0。ぶっくまさん 11/19「むしろみんなで作り上げたい」）：自分の報告が、みんなの地図の直しになったら ----
// この端末が送った報告（S.reported）と、運営が直したもの（fixes）を照らし合わせる。1つにつき1回だけ、ページのおまけ
// 報告の番号 → サーバーと同じ印（SHA-256(「meguri-report|」＋番号) の頭16字。サーバー lib/stores.php の store_report_tag）
async function reportTag(id) { try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('meguri-report|' + id)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16); } catch (e) { return ''; } }
async function creditReports(closed, rename, hide, adds, move = new Map(), pause = new Map(), type = new Map()) {
  const rep = Array.isArray(S.reported) ? S.reported : []; if (!rep.length) return;
  S.mapFix = S.mapFix || {}; S.mapAdd = S.mapAdd || {}; let fix = 0, add = 0;
  const cl = new Set([...closed, ...hide]);
  for (const r of rep) {
    if ((r.k === 'closed' && cl.has(r.s)) || (r.k === 'rename' && rename.has(r.s)) || (r.k === 'moved' && move.has(r.s)) || (r.k === 'pause' && pause.has(r.s)) || (r.k === 'type' && type.has(r.s))) { if (!S.mapFix[r.s]) { S.mapFix[r.s] = todayISO(); fix++; } }
  }
  // 地図にない店（v1.2.0・12/6 決定）：場所ではなく、報告の番号の印で照らし合わせる（場所を直して載せても「自分が知らせた店」とわかる。150m の縛りはなくした）
  const addReps = rep.filter((r) => r.k === 'add' && /^u\d{1,16}$/.test(r.s || '')); let moved = 0;
  if (addReps.length && adds.some((a) => typeof a.r === 'string')) {
    for (const r of addReps) if (!r.h) r.h = await reportTag(r.s);
    const byTag = new Map(adds.filter((a) => typeof a.r === 'string').map((a) => [a.r, a]));
    for (const r of addReps) { const a = r.h && byTag.get(r.h); if (!a) continue; if (!S.mapAdd[a.i]) { S.mapAdd[a.i] = todayISO(); add++; } if (movePending(r.s, a.i)) moved++; }
  }
  if (fix || add || moved) { save(); if (moved) { rebuild(); emit('fixes'); } if (fix || add) emit('map-credit', { fix, add, moved }); }
}
let evSeq = 0; // 読むのが重なったら、いちばん新しい返事だけ使う（v0.16.0：参加コードを変えた直後に、前の返事で上書きされることがあった）
export async function loadEvents() {
  const my = ++evSeq;
  if (!EV.at) { try { apply(JSON.parse(localStorage.getItem(CACHE_KEY) || 'null')); } catch (e) {} }
  try {
    const u = new URL('events.php', apiBase()); if (S.settings.joinCode) u.searchParams.set('code', S.settings.joinCode);
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(u.toString(), { cache: 'no-cache', signal: ctl.signal }); clearTimeout(tm);
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json(); if (my !== evSeq) return; if (!j || !j.ok) throw new Error('ng');
    apply(j); EV.ok = true; try { localStorage.setItem(CACHE_KEY, JSON.stringify(j)); } catch (e) {}
  } catch (e) { if (my !== evSeq) return; EV.ok = false; }
  await loadStatic(); if (my !== evSeq) return; merge();
  EV.at = Date.now(); emit('events');
}
export const isLive = (e, now = Date.now()) => tms(e.starts) <= now && now <= tms(e.ends);
export const isSoon = (e, now = Date.now()) => now < tms(e.starts);
export const liveEvents = () => EV.list.filter((e) => isLive(e));
export const soonEvents = () => EV.list.filter((e) => isSoon(e));
export const endedEvents = () => EV.list.filter((e) => Date.now() > tms(e.ends));
export const daysLeft = (e) => Math.max(0, Math.ceil((tms(e.ends) - Date.now()) / 86400000));
export const daysUntil = (e) => Math.max(0, Math.ceil((tms(e.starts) - Date.now()) / 86400000));
// この店が、このイベントの対象か
export function isTarget(e, st) {
  if (!st || st.demo || st.custom || st.closed) return false; // 閉店した店はイベントの対象にしない（v0.17.0）
  switch (e.target) {
    case 'all': return true;
    case 'books': return !isLib(st);
    case 'used': return !!st.u;
    case 'libs': return isLib(st);
    case 'permitted': return EV.permitted.has(st.i);
    case 'selected': return e._stores.has(st.i);
    case 'prefs': return e._prefs.has(prefOf(st));
    default: return false;
  }
}
// 地図に輪を出すのは、対象がしぼられたイベントだけ（「すべて」「本屋だけ」などは出さない）
export const narrow = (e) => e.target === 'permitted' || e.target === 'selected';
export const frameFor = (e, st) => (e.special && EV.permitted.has(st.i) ? e.special : e.frame);
export function targetText(e) {
  if (e.targetLabel) return e.targetLabel.slice(0, 40);
  return { all: 'どの本屋・図書館でも', books: 'どの本屋でも', used: '古書店で', libs: '図書館で', permitted: `参加店（${EV.permitted.size}店）で`, selected: `選ばれた${e._stores.size}店で`, prefs: `${[...e._prefs].join('・')}の本屋・図書館で` }[e.target] || '';
}
// スタンプを押した・来た記録を残したとき。枠・お題の進み・称号を返す
export function onCheckin(st, { near, trial }) {
  const out = { frames: [], titles: [], progress: [], bonus: [] };
  if (!st || st.demo || st.custom) return out;
  const evs = liveEvents().filter((e) => isTarget(e, st));
  queueCheckin(st, near, trial, evs.filter((e) => e.id > 0).map((e) => e.id)); // アプリのデータに書いたイベント（id がマイナス）は送らない
  if (!near || trial) return out; // 限定の枠は、店の射程内で押したスタンプだけ（お試し歩きでは付けない）
  S.evLog = S.evLog || {}; const d = todayISO();
  for (const e of evs) {
    const log = (S.evLog[e.id] = S.evLog[e.id] || { s: {} });
    Object.assign(log, { name: e.name, frame: e.frame, special: e.special || null, starts: e.starts, ends: e.ends, goal: e.goal || null, hashtag: e.hashtag || '' }); // 終わったあとも枠を出せるように覚えておく
    const fr = frameFor(e, st); const first = !log.s[st.i];
    if (first) log.s[st.i] = { d, sp: fr === e.special ? 1 : 0, b: e.bonus || 0 };
    out.frames.push(Object.assign({ ev: e.name, sp: fr === e.special ? 1 : 0 }, fr));
    const n = Object.keys(log.s).length;
    if (first && e.bonus) out.bonus.push({ ev: e.name, pg: e.bonus, n, color: e.frame.color }); // まわればまわるほどたまる（同じ店は1回。v0.17.3）
    if (e.goal) {
      out.progress.push({ name: e.name, n, goal: e.goal.count });
      S.evTitles = S.evTitles || [];
      if (n >= e.goal.count && !S.evTitles.some((x) => x.id === e.id)) { S.evTitles.push({ id: e.id, name: e.goal.title, d }); out.titles.push(e.goal.title); }
    }
  }
  out.frames.sort((a, b) => b.sp - a.sp); // 特別な枠を先に（めぐり帳と同じ選び方）
  save(); emit('records'); return out;
}
// この店のスタンプに付ける枠。いちばん新しい日のもの → 同じ日なら特別な枠 → 先に始まったイベント（押したときの画面と同じ選び方）
export function storeFrame(id) {
  const logs = S.evLog || {}; let best = null;
  for (const k of Object.keys(logs)) {
    const L = logs[k]; const x = L.s && L.s[id]; if (!x) continue;
    const c = { d: x.d, sp: x.sp && L.special ? 1 : 0, st: tms(L.starts), id: +k, fr: x.sp && L.special ? L.special : L.frame, name: L.name, tag: L.hashtag };
    if (!best || c.d > best.d || (c.d === best.d && (c.sp > best.sp || (c.sp === best.sp && (c.st < best.st || (c.st === best.st && c.id < best.id)))))) best = c;
  }
  return best && best.fr ? Object.assign({ ev: best.name, hashtag: best.tag || '' }, best.fr) : null;
}
// そのイベントで押したときの枠（イベントのカードに並べる用）
export function frameIn(evId, id) { const L = (S.evLog || {})[evId]; const x = L && L.s && L.s[id]; if (!x) return null; const fr = x.sp && L.special ? L.special : L.frame; return fr ? Object.assign({ ev: L.name }, fr) : null; }
export const evCount = (id) => Object.keys(((S.evLog || {})[id] || {}).s || {}).length;
export const evPages = (id) => Object.values(((S.evLog || {})[id] || {}).s || {}).reduce((t, x) => t + (Number.isFinite(x && x.b) ? x.b : 0), 0); // イベントでたまったページ
// ---- 参加コード（お試しの人に渡すURLの ?join=） ----
export function takeJoinParam() {
  const p = new URLSearchParams(location.search); const raw = p.get('join'); if (raw == null) return null;
  p.delete('join'); const q = p.toString(); try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) {}
  const code = raw.trim().toLowerCase(); if (!/^[a-z0-9_-]{2,40}$/.test(code)) return null;
  const isNew = S.settings.joinCode !== code; S.settings.joinCode = code; save(); return { code, isNew };
}
export function setJoinCode(code) { S.settings.joinCode = code; save(); return loadEvents(); }
// ---- 送る（匿名） ----
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export function deviceId() { if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(S.settings.dev || '')) { S.settings.dev = uuid(); save(); } return S.settings.dev; }
function queueCheckin(st, near, trial, ids) {
  S.outbox = S.outbox || []; /* いつも送る（v0.22.2。同意は最初の画面のプライバシーポリシーで） */ S.outbox.push({ store: st.i, at: new Date().toISOString(), near: near ? 1 : 0, trial: trial ? 1 : 0, events: ids });
  if (S.outbox.length > OUTBOX_MAX) S.outbox.splice(0, S.outbox.length - OUTBOX_MAX);
  CARD_ERR.delete(st.i); save(); flushSoon();
}
let flushP = null, ftimer = null, retryMs = 60000;
export function flushSoon(ms = 1500) { clearTimeout(ftimer); ftimer = setTimeout(flush, ms); }
// まとめて送る（参加の記録と、店の報告）。つながらなかったときは、1分 → 2分 → … 10分おきに送り直す（アプリを開いているあいだ）。送っている途中に呼ばれたら、その終わりを待つ（v0.16.1）
export function flush() { if (!flushP) flushP = sendOutbox().finally(() => { flushP = null; }); return flushP; }
async function sendOutbox() {
  const logs = (S.outbox || []).length > 0, reps = (S.repOut || []).length > 0; // 報告は、その人が「運営にも知らせる」を選んだものなので、参加の記録を送らない設定でも送る
  const prof = !!S.profOut; // プロフィール（v0.20.0）：本人が同意したとき・やめたとき
  const acts = (S.actOut || []).some((x) => !actWaiting(x)); // 読書と使い方の記録（v0.25.0）。しおりの位置を待っている読書だけ、あとで
  const attrs = attrReady().length > 0; // 出会った本の世代・性別（v0.29.0）：時間がたったものだけ
  if (!logs && !reps && !prof && !acts && !(S.meetOut || []).length && !attrs) { attrTimer(); if ((S.actOut || []).length) flushSoon(60000); return; }
  if (!navigator.onLine) { flushSoon(retryMs); return; }
  let failed = false;
  if (logs && !(await sendQueue(S.outbox, 'checkin.php', 50))) failed = true;
  if (reps && !(await sendQueue(S.repOut, 'report.php', 20))) failed = true;
  if (prof && !(await sendProfile())) failed = true;
  if (acts && !(await sendActs())) failed = true;
  if ((S.meetOut || []).length && !(await sendMeets())) failed = true; // 出会った本の数（v0.26.0）
  if (attrs && !(await sendAttrs())) failed = true; // 出会った本の世代・性別（v0.29.0）
  attrTimer();
  if (failed && ((S.outbox || []).length || (S.repOut || []).length || S.profOut || (S.actOut || []).length || (S.meetOut || []).length)) { flushSoon(retryMs); retryMs = Math.min(retryMs * 2, 600000); } else { retryMs = 60000; if ((S.actOut || []).length) flushSoon(60000); }
}
// 1つの入れ物をまとめて送る。形のまちがい（400）は送り直しても通らないので捨てる。ほかのまちがいは残して、あとで送り直す
async function sendQueue(q, file, n, map) {
  try {
    while (q.length) {
      const batch = q.slice(0, n); const items = map ? batch.map(map).filter(Boolean) : batch; // map：送るときに中身を作る（読書と使い方の記録）
      if (!items.length) { q.splice(0, batch.length); save(); continue; }
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 10000);
      const r = await fetch(new URL(file, apiBase()).toString(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ device: deviceId(), ver: APP_VER, items }), signal: ctl.signal });
      clearTimeout(tm);
      if (r.status !== 400 && !r.ok) return false;
      q.splice(0, batch.length); save();
    }
    return true;
  } catch (e) { return false; }
}
// ---- プロフィール（v0.20.0）：送るのは答え（コード）と端末の番号だけ。put＝入れる・変える／del＝消す（いちばん新しいものだけ送る） ----
export function queueProfile(op) { S.profOut = { op }; save(); flushSoon(300); }
async function sendProfile() {
  const op = S.profOut && S.profOut.op; if (!op) return true;
  const put = op === 'put' && S.profile && S.profile.send;
  try {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 10000);
    const r = await fetch(new URL('profile.php', apiBase()).toString(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(put ? { device: deviceId(), ver: APP_VER, profile: S.profile.a } : { device: deviceId(), ver: APP_VER, delete: 1 }), signal: ctl.signal });
    clearTimeout(tm);
    if (r.status !== 400 && !r.ok) return false;
    if (S.profOut && S.profOut.op === op) S.profOut = null; save(); return true; // 送っているあいだに変わったら、次に送る
  } catch (e) { return false; }
}
// ---- 店の情報の報告（v0.17.0）：閉店している・名前が違う・地図にない店を、運営に知らせる ----
// 送るのは、店の番号・報告の種類・名前・ひとこと・（地図にない店だけ）その店の場所と、ランダムな番号。自分の位置は送らない
export function queueReport(r) {
  S.repOut = S.repOut || []; S.repOut.push(Object.assign({ at: new Date().toISOString() }, r));
  S.reported = S.reported || []; if (r.kind !== 'holiday') S.reported.push({ k: r.kind, s: r.store || '', la: typeof r.lat === 'number' ? r.lat : null, lo: typeof r.lon === 'number' ? r.lon : null, d: todayISO() }); if (S.reported.length > 300) S.reported.splice(0, S.reported.length - 300); // 地図守り（v0.26.0）
  if (S.repOut.length > 50) S.repOut.splice(0, S.repOut.length - 50);
  save(); flushSoon(500);
}
// ---- 読書と使い方の記録（v0.25.0・サーバー 1.8.0。ぶっくまさん 11/19「誰が読書の機能を使っているとか、推移とか、管理画面からわかるとうれしい」） ----
// 送るのは、記録の種類・日時（サーバーでは「時」まで残す）・読んだ長さ・読んだ場所の種類（移動読書／本屋のそば／その場で）・移動読書の距離（km）・本をえらんでいたか・あとから長さを選んだか と、名前のない端末の番号だけ
// 本の名前・ISBN・位置（座標）・どの店のそばか・ハンドルネームは送らない。プライバシーポリシー 2026-11-19 に同意した人だけ（それより前の読書は、さかのぼって送らない）
const ACT_MAX = 500;
const actOk = () => String(S.settings.policy || '') >= ACT_SINCE;
export function queueAct(it) {
  if (!actOk() || !it || !it.k || !it.id) return;
  S.actOut = S.actOut || []; S.actOut.push(Object.assign({ at: new Date().toISOString() }, it));
  if (S.actOut.length > ACT_MAX) S.actOut.splice(0, S.actOut.length - ACT_MAX);
  save(); flushSoon(3000);
}
// 回数だけの記録（v0.39.0・サーバー 1.15.0。11/26 ぶっくまさん「どれが効いたかを見るため」）：1分読む（tap＝押した／shiori＝しおりまで）・読書カードを開いた（rcard・1日1回）・
// 開店した／自分の本屋で読んだ（shop・open／read）・日記を書いた（diary・1日1回）。日記の文・本の名前・店の名前・場所は送らない。ポリシー 2026-11-26 に同意した人だけ
export function countAct(k, id, sub = '') { if (String(S.settings.policy || '') < COUNT_SINCE) return; queueAct(sub ? { k, id, sub } : { k, id }); }
// その日に開いた（1日1回）。使っている人の数を出すため。中身はない
// アイコンの種類（v1.2.0・サーバー 1.19.0。12/12 ぶっくまさん「みんなどのアイコンを使ってるか集計したい。人気ないやつを外すため」）
// 送るのは絵の名前の頭6字か photo（自分の写真）か none（なし）だけ。写真そのものは送らない。1日1回と、替えたとき。ポリシー 2026-12-20 に同意した人だけ
export const avatarCode = () => (S.settings.avatar ? String(S.settings.avatarKind || 'photo').slice(0, 6) : 'none');
export function noteAvatar(changed = false) {
  if (!actOk() || String(S.settings.policy || '') < INVITE_SINCE) return;
  const d = todayISO(); if (!changed && S.settings.avDay === d) return; S.settings.avDay = d;
  queueAct({ k: 'avatar', id: changed ? 'a' + Date.now().toString(36) : 'a' + d, sub: avatarCode() });
}
export function noteOpen() { noteAvatar(); if (!actOk()) return; const d = todayISO(); if (S.settings.openDay === d) return; S.settings.openDay = d; const pv = String(S.settings.policy || ''); queueAct(pv >= VIA_SINCE ? { k: 'open', id: 'o' + d, sub: pv >= COUNT_SINCE ? openedViaOS() : openedVia() } : { k: 'open', id: 'o' + d }); } // スマホの種類（iPhone・Android）は、ポリシー 2026-11-26 に同意した人だけ（v0.39.0・サーバー 1.15.0） // どこで開いたか（v0.33.0・サーバー 1.9.8 から残す。前のサーバーは読み捨てる）
// 読書は、送るときに記録から作る（しおりをはさんだ所の位置が押したあとに届いて、読んだ場所の種類が決まることがあるため。reading.js の p1wait）
const actWaiting = (x) => x.k === 'read' && (S.reads || []).some((r) => r.id === x.id && r.p1wait && Date.now() - r.t1 < 180000);
// 待っていない分だけ送る。送れた分を消す（送っているあいだに足された記録は残す）
async function sendActs() {
  const ready = (S.actOut || []).filter((x) => !actWaiting(x)); if (!ready.length) return true;
  const tried = new Set(ready); const res = await sendQueue(ready, 'activity.php', 50, actItem); const left = new Set(ready);
  S.actOut = (S.actOut || []).filter((x) => !tried.has(x) || left.has(x)); save(); return res;
}
function actItem(x) {
  if (x.k !== 'read') return x.sub ? { k: x.k, id: x.id, at: x.at, sub: x.sub } : { k: x.k, id: x.id, at: x.at };
  const r = (S.reads || []).find((y) => y.id === x.id); if (!r || r.off || !(r.min >= 1)) return null; // 取り消した読書（off）は送らない
  const mv = !!(r.pl && r.pl.k === 'move');
  return { k: 'read', id: r.id, at: new Date(r.t0 || r.t1).toISOString(), min: r.min, pl: r.pl ? r.pl.k : '', km: mv ? Math.round((r.pl.m || 0) / 1000) : 0, book: r.book ? 1 : 0, late: r.late ? 1 : 0 };
}
// ---- どの店でどの本に出会ったか（v0.26.0・サーバー 1.9.0 の api/meet.php。11/19 ぶっくまさん「C」） ----
// 送るのは、店の番号・本の番号（ISBN）・日だけ。**端末の番号はつけない**（誰のカードか、運営にもわからない）。ポリシー 2026-11-19b に同意した人だけ
const ISBN_RE = /^(97[89]\d{10}|\d{9}[\dX])$/;
export function queueMeet(store, isbn) {
  if (String(S.settings.policy || '') < MEET_SINCE || !STORE_ID.test(store || '') || !ISBN_RE.test(isbn || '')) return;
  S.meetOut = S.meetOut || []; S.meetOut.push({ store, isbn, at: new Date().toISOString() }); if (S.meetOut.length > 200) S.meetOut.splice(0, S.meetOut.length - 200);
  save(); flushSoon(3000);
}
async function sendMeets() {
  try {
    const q = S.meetOut || [];
    while (q.length) {
      const batch = q.slice(0, 50);
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 10000);
      const r = await fetch(new URL('meet.php', apiBase()).toString(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ items: batch }), signal: ctl.signal });
      clearTimeout(tm);
      if (r.status !== 400 && !r.ok) return false;
      q.splice(0, batch.length); save();
    }
    return true;
  } catch (e) { return false; }
}
// ---- 出会った本の世代・性別（v0.29.0・サーバー 1.9.7 の api/meet_attr.php。11/20 ぶっくまさん「ぜんぶ提案のとおりで」） ----
// 送るのは、本の番号（ISBN）・月・プロフィールの世代と性別だけ。**店の番号・日付・端末の番号はつけない**
// 店・本・日の記録（meet.php）とは別の入れ物で、カードを作ってから30分〜3時間おいて送る（ふたつを結びつけにくくする）
// ポリシー 2026-11-20 に同意した人で、設定「出会った本に世代と性別を添える」がオン（はじめはオン）のときだけ
export const isbn13 = (s) => { const d = String(s || '').replace(/[^0-9X]/gi, '').toUpperCase(); if (/^97[89]\d{10}$/.test(d)) return d; if (!/^\d{9}[\dX]$/.test(d)) return ''; const b = '978' + d.slice(0, 9); let n = 0; for (let i = 0; i < 12; i++) n += +b[i] * (i % 2 ? 3 : 1); return b + ((10 - (n % 10)) % 10); };
export const attrOn = () => S.settings.meetAttr !== false;
export function queueMeetAttr(isbn) {
  const a = (S.profile && S.profile.a) || {}; const gen = /^(10|20|30|40|50|60|70)$/.test(a.gen || '') ? a.gen : ''; const sex = /^[fmxn]$/.test(a.sex || '') ? a.sex : '';
  const i13 = isbn13(isbn);
  if (String(S.settings.policy || '') < ATTR_SINCE || !attrOn() || !i13 || (!gen && !sex)) return;
  const d = new Date(); const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  S.attrOut = S.attrOut || []; S.attrOut.push({ isbn: i13, m, gen, sex, after: Date.now() + Math.round((30 + Math.random() * 150) * 60000) }); if (S.attrOut.length > 200) S.attrOut.splice(0, S.attrOut.length - 200);
  save(); attrTimer();
}
export function clearAttrs() { S.attrOut = []; save(); } // 設定で止めたとき：まだ送っていないものも送らない
const attrReady = () => (S.attrOut || []).filter((x) => (x.after || 0) <= Date.now());
let atimer = null;
function attrTimer() { clearTimeout(atimer); const q = S.attrOut || []; if (!q.length) return; const next = Math.min(...q.map((x) => x.after || 0)); const ms = Math.max(5000, next - Date.now() + 2000); if (ms < 4 * 3600000) atimer = setTimeout(() => flushSoon(500), ms); }
async function sendAttrs() {
  try {
    if (!attrOn()) { clearAttrs(); return true; }
    let ready = attrReady();
    while (ready.length) {
      const batch = ready.slice(0, 50);
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 10000);
      const r = await fetch(new URL('meet_attr.php', apiBase()).toString(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ items: batch.map((x) => ({ isbn: x.isbn, m: x.m, gen: x.gen, sex: x.sex })) }), signal: ctl.signal });
      clearTimeout(tm);
      if (r.status !== 400 && !r.ok) return false;
      S.attrOut = (S.attrOut || []).filter((x) => !batch.includes(x)); save(); ready = attrReady();
    }
    return true;
  } catch (e) { return false; }
}
// ---- 書店員さんの手書きのカード（v0.16.1） ----
// 写真はサーバーの中にしまってあり、その店の射程内でスタンプを押した記録がサーバーにある端末にだけ渡る（写真のアドレスを知っているだけでは見られない）
// 送るのは端末の番号と店の番号だけ（アドレスに入れないよう POST で）。写真は開いているあいだだけ覚える（端末にもブラウザの控えにも残さない）
export const hasCard = (st) => !!(st && st.rec) && (st.rec.photo === 'demo' || EV.cards.has(st.i));
const CARD_URL = new Map(), CARD_P = new Map(), CARD_ERR = new Map(); // 写真／読んでいる途中／うまくいかなかった（同じ店に何度も聞かない）
export const cardUrl = (id) => CARD_URL.get(id) || '';
export const cardErr = (id) => { const e = CARD_ERR.get(id); return e && Date.now() < e.until ? e.error : ''; };
export function loadCard(id) {
  if (CARD_URL.has(id)) return Promise.resolve({ url: CARD_URL.get(id) });
  const e = CARD_ERR.get(id); if (e && Date.now() < e.until) return Promise.resolve({ error: e.error });
  if (CARD_P.has(id)) return CARD_P.get(id);
  const p = (async () => {
    let error = 'net';
    try {
      await flush(); // 押したばかりのスタンプの記録を先に届ける
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch(new URL('card.php', apiBase()).toString(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ device: deviceId(), store: id }), cache: 'no-store', signal: ctl.signal });
      if (r.ok && /^image\//.test(r.headers.get('content-type') || '')) { const url = URL.createObjectURL(await r.blob()); clearTimeout(tm); CARD_URL.set(id, url); return { url }; }
      clearTimeout(tm); const j = await r.json().catch(() => null); if (j && typeof j.error === 'string') error = j.error;
    } catch (err) {}
    if (error === 'stamp' && (S.outbox || []).some((x) => x.store === id)) error = 'net'; // 記録がまだ送れていないだけ
    CARD_ERR.set(id, { error, until: Date.now() + (error === 'net' ? 10000 : 60000) });
    return { error };
  })().finally(() => CARD_P.delete(id));
  CARD_P.set(id, p); return p;
}
