// 読書：いま読んでいる本・読書の時間（「ここから読む」〜「しおりをはさむ」）・どこで読んだか・前回の本・1冊の旅・本の里帰り。画面は reading_ui.js
// v0.24.0：ボタンの名前を「読書をはじめる」→「ここから読む」、「おわる」→「しおりをはさむ」に。1km以上動いて読んだ記録の名前は「移動読書」（ぶっくまさん 11/18）
// 中の名前は v0.14 の「移動読書」のなごり：S.trip＝いま計っている読書／S.reads＝おわった読書／S.trips の read=1＝v0.14.0〜0.14.3 の読書の記録（allReads でいっしょに数える）
import { READ } from './config.js?v=0.39.6';
import { emit, todayISO, dist, fmtDist, on, fmtDate, fmtMin, APPX } from './util.js?v=0.39.6';
import { S, save } from './state.js?v=0.39.6';
import { POS } from './position.js?v=0.39.6';
import { STORES, BYID } from './data.js?v=0.39.6';
import * as G from './game.js?v=0.39.6';
import { queueAct, countAct } from './events.js?v=0.39.6';

// 読書を取り消す（「読んでいなかった」）。v0.14.3 までの記録（店と店のあいだに入れていた分）にも使える
export function undoRead(id) {
  const r = (S.reads || []).find((x) => x.id === id); if (r && !r.off) { r.off = 1; if (r.pg) G.addPages(-r.pg); save(); emit('records'); return true; }
  const g = (S.trips || []).find((x) => x.id === id); if (!g || !g.read) return false; g.read = 0; if (g.pg) { G.addPages(-g.pg); g.pg = 0; } save(); emit('records'); return true;
}
// いま読んでいる本（何冊でも）。カードから入れると「どこで出会ったか」がつながる
const sameTitle = (a, b) => String(a || '').normalize('NFKC').replace(/\s/g, '') === String(b || '').normalize('NFKC').replace(/\s/g, '');
export const reading = () => (S.reading || []).filter((b) => !b.done);
export const finished = () => (S.reading || []).filter((b) => b.done).sort((x, y) => (y.tDone || 0) - (x.tDone || 0));
// 読書の記録：「ここから読む」から「しおりをはさむ」までの時間（v0.14.4）。v0.14.3 までの記録（店と店のあいだに入れていた分）もふくめる
export const allReads = () => [...(S.reads || []).filter((r) => !r.off).map((r) => ({ id: r.id, d: r.d, t: r.t0, min: r.min, book: r.book, title: r.title })), ...(S.trips || []).filter((g) => g.read).map((g) => ({ id: g.id, d: g.d, t: g.t, min: g.min || 0, book: g.book, title: g.title }))];
export const readTimes = (id) => allReads().filter((r) => r.book === id).length;
export const readMinOf = (id) => allReads().filter((r) => r.book === id).reduce((a, r) => a + (r.min || 0), 0);
export const inReading = (c) => reading().some((b) => b.card === c.id || (c.isbn && b.isbn === c.isbn) || sameTitle(b.title, c.title));
export function addReading(book) {
  S.reading = S.reading || [];
  const ex = S.reading.find((b) => !b.done && ((book.card && b.card === book.card) || (book.isbn && b.isbn === book.isbn) || sameTitle(b.title, book.title))); if (ex) return ex;
  const c = book.card ? S.cards.find((x) => x.id === book.card) : book.isbn ? S.cards.slice().reverse().find((x) => x.isbn === book.isbn) : null; const t = Date.now();
  const b = { id: 'b' + t, title: book.title, author: book.author || '', isbn: book.isbn || '', cover: book.cover || '', card: c ? c.id : '', s: c ? c.s : '', sn: c ? c.sn : '', dm: c ? c.d : '', d: todayISO(), t, done: '', tDone: 0 };
  S.reading.push(b); save(); emit('records'); return b;
}
export const readingFromCard = (c) => addReading({ title: c.title, author: c.author, isbn: c.isbn, cover: c.cover, card: c.id });
export function finishReading(id) { const b = (S.reading || []).find((x) => x.id === id); if (!b || b.done) return null; const read = S.trip && S.trip.book === id ? endTrip() : null; /* 読書中なら、ここまでの時間を残して終える（v0.15.1。前は記録せずに消えていた） */ b.done = todayISO(); b.tDone = Date.now(); queueAct({ k: 'done', id: 'd' + b.id }); if (S.lastBook === id) S.lastBook = ''; save(); emit('records'); return { book: b, read: read && read.min >= 1 ? read : null }; } // 本と、ここまでの読書（1分より短いときは null）
export function unfinishReading(id) { const b = (S.reading || []).find((x) => x.id === id); if (!b) return; b.done = ''; b.tDone = 0; save(); emit('records'); }
export function dropReading(id) { S.reading = (S.reading || []).filter((x) => x.id !== id); if (S.trip && S.trip.book === id) S.trip.book = ''; /* 読書は続ける（本だけ外す。v0.15.1） */ if (S.lastBook === id) S.lastBook = ''; save(); emit('trip'); emit('records'); }
// 読書中。v0.22 までは、はじめてから12時間を過ぎると記録せずに流していた。v0.23.0 からは消さずに残し、次に開いたときに「いつまで読んだか」を聞く
// （reading_ui.js の checkForgot。テストプレイの声「終わるのを忘れてしまいます」）
export const STALE_MS = 12 * 3600 * 1000;
export const tripStale = (tr = S.trip) => !!tr && Date.now() - tr.t > STALE_MS;
export function activeTrip() { return S.trip || null; }
export const tripMin = (tr = S.trip) => (tr ? Math.floor((Date.now() - tr.t) / 60000) : 0);
// どこで読んだか（v0.15.0）：「ここから読む」と「しおりをはさむ」はアプリを開いて押すので、その2か所だけはわかる（閉じていたあいだの道のりはわからない）
// 本屋・図書館のそば（100m）＝「○○のそばで」／はじめとおわりが1km以上＝「移動読書」（v0.24.0。前は「移動しながら」）／ほか＝「その場で」。場所は端末の中だけ。設定で止められる（S.settings.readPlace）
const PLACE = { nearM: 100, moveM: 1000 };
const placeOn = () => S.settings.readPlace !== false;
function herePos(maxAge = 120000) { return placeOn() && !POS.fake && POS.lat != null && Date.now() - POS.at < maxAge ? [+POS.lat.toFixed(4), +POS.lon.toFixed(4)] : null; }
function nearStore(p) { if (!p) return null; let best = null, bd = PLACE.nearM; for (const s of STORES) { if (s.demo) continue; const d = dist(p[0], p[1], s.la, s.lo); if (d <= bd) { bd = d; best = s; } } return best; }
export function placeOf(p0, p1) {
  if (!p0 && !p1) return null;
  if (p0 && p1) { const m = dist(p0[0], p0[1], p1[0], p1[1]); if (m >= PLACE.moveM) return { k: 'move', m: Math.round(m) }; }
  const s = nearStore(p0) || nearStore(p1); return s ? { k: 'store', s: s.i, n: s.n } : { k: 'stay' };
}
export const placeText = (pl) => (!pl ? '' : pl.k === 'store' ? `${pl.n}のそばで` : pl.k === 'move' ? `移動読書 ${fmtDist(pl.m)}` : 'その場で'); // 地図の印・道中のまとめ用（物語は「移動読書（6km）で、」）
// 押したときに位置がまだ届いていなければ、すぐあとに届いた位置を使う（はじめ＝2分・おわり＝3分まで）
on('pos', () => {
  if (POS.fake || POS.lat == null || !placeOn()) return; let ch = false;
  const tr = S.trip; if (tr && !tr.p0 && Date.now() - tr.t < 120000) { tr.p0 = herePos(); ch = true; }
  const r = (S.reads || [])[(S.reads || []).length - 1];
  if (r && r.p1wait) { if (Date.now() - r.t1 < 180000) { r.p1 = herePos(); r.pl = placeOf(r.p0, r.p1); } delete r.p1wait; ch = true; }
  if (ch) { save(); emit('records'); }
});
// 地図の「読んだ場所」（v0.24.0）：しおりをはさんだ所に、しおりの印。移動読書のときは、はじめた所に小さな点と、そのあいだの点線
// しおりをはさんだ所がわからない記録（はさんだときに位置がなかった）は、はじめた所に印
export const readSpots = () => (placeOn() ? (S.reads || []).filter((r) => !r.off && r.p0) : []).map((r) => { const mv = !!(r.pl && r.pl.k === 'move' && r.p1); return { id: r.id, p0: mv ? r.p0 : null, p1: mv ? r.p1 : null, at: mv ? r.p1 : r.p1 || r.p0, book: r.book || '',
  label: `${fmtDate(r.d)} ${new Date(r.t0).getHours()}時　${r.title ? `『${r.title}』を` : '本を'}${fmtMin(r.min)}${r.pl ? `（${placeText(r.pl)}）` : ''}` }; });
// 前回の本（地図のボタンの「『○○』のつづき」用。v0.24.0）
export function nextBook() { const id = lastBook(); return id ? reading().find((b) => b.id === id) || null : null; }
// 1冊の旅（v0.24.0）：本ごとに、出会った店・どこで何回読んだか・読み終えた日。v0.15.0 より前の記録は場所がないので「ほか」に数える
export function bookTrip(id) {
  const b = (S.reading || []).find((x) => x.id === id); if (!b) return null;
  const rs = (S.reads || []).filter((r) => !r.off && r.book === id), old = (S.trips || []).filter((g) => g.read && g.book === id);
  const of = (k) => rs.filter((r) => r.pl && r.pl.k === k); const mv = of('move'), st = of('store'), stay = of('stay');
  const n = rs.length + old.length, min = rs.reduce((a, r) => a + (r.min || 0), 0) + old.reduce((a, g) => a + (g.min || 0), 0);
  const days = b.dm ? Math.max(0, Math.round((Date.parse(b.done || todayISO()) - Date.parse(b.dm)) / 864e5)) : -1;
  const pts = rs.flatMap((r) => [r.p0, r.p1]).filter(Boolean);
  return { b, n, min, move: mv.length, moveM: mv.reduce((a, r) => a + (r.pl.m || 0), 0), store: st.length, storeNames: [...new Set(st.map((r) => r.pl.n).filter(Boolean))], stay: stay.length, other: n - mv.length - st.length - stay.length, days, pts: placeOn() ? pts : [] };
}
// 本ごとの回数の書き方（めぐり帳・しおりをはさんだあとの札）：移動読書があれば「移動読書 3回・ほか 1回」、なければ「読書 4回」
export function tripCountText(t) { if (!t || !t.n) return ''; return t.move ? `移動読書 ${t.move}回${t.n > t.move ? `・ほか ${t.n - t.move}回` : ''}` : `読書 ${t.n}回`; }
// 本の里帰り（v0.24.0）：読み終えた本と出会った店で、スタンプを押したとき（射程内・1冊に1回）。ページのおまけはない
export function satoAt(storeId) {
  const today = todayISO(), t = Date.now();
  const list = (S.reading || []).filter((b) => b.done && b.s === storeId && !b.sato);
  for (const b of list) { b.sato = today; b.tSato = t; queueAct({ k: 'sato', id: 's' + b.id }); }
  if (list.length) save();
  return list;
}
export const satoCount = () => (S.reading || []).filter((b) => b.sato).length;
// ここから読む（地図のボタンから、どこでも。本も読みかたも選ばない）。出発した店＝今日さいごにスタンプを押した店（2時間以内）。同じ店でもう一度押しても終わらないため
// v0.39.0：one＝はじめての日の「1分だけ読む」から（物語の第1章の最初の行になる）／mine＝自分の本屋の「○○書店で読む」から。自分の本屋の場所（100m）で押したときも mine
export function startTrip(bookId = '', { one = 0, mine = 0 } = {}) {
  const today = todayISO(); let from = '', fn = '';
  const lv = G.lastNearVisitToday(); if (lv && Date.now() - lv.t < 2 * 3600 * 1000) { from = lv.s; fn = (BYID.get(lv.s) || lv).n || ''; }
  if (bookId) S.lastBook = bookId;
  const t = Date.now(); const p0 = herePos();
  S.trip = { from, fn, d: today, t, book: bookId || lastBook(), p0 };
  if (one) { S.trip.one = 1; countAct('one', 'n' + t, 'tap'); } // 「1分読む」を押した（回数だけ）
  if (APPX && S.shop && (mine || nearMine(p0))) S.trip.mine = 1; // 自分の本屋はアプリ版だけ
  save(); emit('trip');
}
// 自分の本屋のそば（100m）か（v0.39.0）。自分の本屋の場所は端末の中だけ。「どこで読んだか」を止めている人は、場所では決めない（ボタンから読んだときだけ）
const nearMine = (p) => !!(p && S.shop && S.shop.at && dist(p[0], p[1], S.shop.at[0], S.shop.at[1]) <= PLACE.nearM);
export const atMyShop = () => APPX && nearMine(herePos(60000));
// 読書中に、読んでいる本をえらぶ（えらばなくてよい）
export function setTripBook(id) { const tr = activeTrip(); if (!tr) return; tr.book = id || ''; S.lastBook = id || ''; save(); emit('trip'); }
// 前回の本（v0.15.1 ぶっくまさん「毎回選ぶのではなく、前回の本を覚えておいて」）：前の読書で読んでいた本で、そのままはじめる。外した本・読み終えた本は使わない
// 前の読書で本を外していたら、本なしのまま。S.lastBook がまだない人は、いちばん新しい読書の記録の本
function lastBook() { const id = S.lastBook !== undefined ? S.lastBook : ([...(S.reads || [])].reverse().find((r) => !r.off && r.book) || {}).book || ''; return id && reading().some((b) => b.id === id) ? id : ''; }
export function cancelTrip() { S.trip = null; save(); emit('trip'); }
// 読書を終える（「しおりをはさむ」・押し忘れて次の本屋に着いたとき）。読んだ時間だけページ（1分で1ページ・1回60ページまで）。1分より短いときは記録しない
// chosen：あとから「いつまで読んだか」を選んだとき（v0.23.0）。endPos が false なら、読み終えた場所はわからないので残さない
// 12時間を過ぎたものを、選ばずに終えるとき（めぐり帳で「読み終わった」など）は、これまでどおり記録しない
export function endTrip(at = Date.now(), auto = false, endPos = null, chosen = false) {
  const tr = S.trip; if (!tr) return null; S.trip = null;
  if (!chosen && at - tr.t > STALE_MS) { save(); emit('trip'); return { min: 0, stale: 1 }; }
  const min = Math.min(READ.maxMin, Math.floor((at - tr.t) / 60000));
  if (min < 1) { save(); emit('trip'); return { min: 0 }; }
  const bk = tr.book ? (S.reading || []).find((b) => b.id === tr.book) : null;
  const r = { id: 'r' + at, d: todayISO(new Date(tr.t)), t0: tr.t, t1: at, min, pg: Math.min(READ.maxPg, Math.round(min * READ.pgPerMin)), book: bk ? bk.id : '', title: bk ? bk.title : '', from: tr.from || '', fn: tr.fn || '', auto: auto ? 1 : 0 };
  if (chosen) r.late = 1; // あとから長さを選んだ記録
  if (placeOn()) { r.p0 = tr.p0 || null; if (endPos === false) { r.p1 = null; r.pl = null; } else { r.p1 = endPos || herePos(60000); r.pl = placeOf(r.p0, r.p1); if (!r.p1) r.p1wait = 1; } } // どこで読んだか（v0.15.0）
  // 自分の本屋で読んだ（v0.39.0）：ボタンから読んだか、はじめかおわりが自分の本屋のそば。移動読書（1km以上）は入れない
  if (APPX && S.shop && !(r.pl && r.pl.k === 'move') && (tr.mine || nearMine(r.p0) || nearMine(r.p1))) { r.mine = 1; countAct('shop', 'm' + at, 'read'); }
  if (tr.one) { r.one = 1; countAct('one', 'q' + at, 'shiori'); } // 「1分読む」から、しおりまで行った（回数だけ）
  S.reads = S.reads || []; S.reads.push(r); if (S.reads.length > 1000) S.reads.splice(0, S.reads.length - 1000);
  queueAct({ k: 'read', id: r.id }); // 管理画面の「読書」へ（v0.25.0。中身は送るときに記録から作る。本の名前・位置は送らない）
  G.addPages(r.pg); save(); emit('trip'); emit('records'); return r;
}
