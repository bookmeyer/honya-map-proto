// カードの画像（v1.2.0・12/12 依頼文 ②）：月のふり返り・称号・県の塗りつぶし日本地図
// 縦 1080×1350（share.js のシェア画像と同じ大きさ・同じ紙の色と字）。時刻は入れない・書店員さんの1冊の書名は入れない
// 「お店の名前を隠す」のとき：店名は出さない（スタンプは名前の帯なし・店の写真なし）。日本地図は数字だけの版
import { PREF_LEVELS, PREFS } from './config.js?v=1.2.0';
import { prefOf, todayISO } from './util.js?v=1.2.0';
import { S } from './state.js?v=1.2.0';
import { BYID, stampSVG } from './data.js?v=1.2.0';
import { ensureStampData } from './shops.js?v=1.2.0';
import { invFooter, invCode } from './share.js?v=1.2.0';
import * as G from './game.js?v=1.2.0';
import * as J from './journey.js?v=1.2.0';

const PAPER = '#FFF8EA', INK = '#1B1B1B', INK2 = '#5A554D', SHU = '#FF6A48', LINE = '#1B1B1B';
const TILE = [['#FFE1D6', SHU], ['#D9F1EE', '#1F8F86'], ['#FFF0C2', '#C98A00'], ['#E6E1FF', '#5B4BC4']];
const DISP = '"Mochiy Pop P One","Zen Maru Gothic","Hiragino Sans",sans-serif', BODY = '"Zen Maru Gothic","Hiragino Sans",sans-serif';
const W = 1080, H = 1350;
const svgImg = (svg) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function wrap(g, text, max) { const lines = []; let cur = ''; for (const ch of String(text)) { if (g.measureText(cur + ch).width > max) { lines.push(cur); cur = ch; } else cur += ch; } if (cur) lines.push(cur); return lines; }
async function fonts() { try { await document.fonts.load(`40px "Mochiy Pop P One"`); await document.fonts.load(`40px "Zen Maru Gothic"`); } catch (e) {} }
function base() { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.fillStyle = PAPER; g.fillRect(0, 0, W, H); g.strokeStyle = LINE; g.lineWidth = 6; rrect(g, 32, 32, W - 64, H - 64, 40); g.stroke(); return [cv, g]; }
function pill(g, x, y, text) { g.font = `30px ${DISP}`; const w = g.measureText(text).width + 52; g.fillStyle = INK; rrect(g, x, y, w, 58, 29); g.fill(); g.fillStyle = '#FFFFFF'; g.textAlign = 'left'; g.fillText(text, x + 26, y + 40); return w; }
// 紙ふぶきのような小さな飾り（毎回同じ並び）
function sprinkle(g, seed, area, avoid = null) { let h = seed >>> 0 || 7; const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296); const C = [SHU, '#FFD447', '#2F9BFF', '#4FC07A', '#FF7AB6']; for (let i = 0, k = 0; i < 26 && k < 200; k++) { const x = area[0] + rnd() * (area[2] - area[0]), y = area[1] + rnd() * (area[3] - area[1]); if (avoid && x > avoid[0] && x < avoid[2] && y > avoid[1] && y < avoid[3]) continue; if (x < 250 && y < 140) continue; i++; g.save(); g.translate(x, y); g.rotate(rnd() * Math.PI); g.fillStyle = C[i % C.length]; g.globalAlpha = 0.85; if (i % 3) g.fillRect(-7, -3, 14, 6); else { g.beginPath(); g.arc(0, 0, 5, 0, Math.PI * 2); g.fill(); } g.restore(); } }
function footer(g, tags = '#本めぐり') { invFooter(g, W, H, { base: invCode() ? H - 66 : H - 70, mx: 72, logo: 30, small: 26, psmall: 22, tags }); } // 合言葉の札（v1.2.0・share.js）
async function avatar(g, x, y, r) { const a = S.settings.avatar; if (!a) return; try { const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = a; }); g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.clip(); g.drawImage(im, x - r, y - r, r * 2, r * 2); g.restore(); g.lineWidth = 6; g.strokeStyle = SHU; g.beginPath(); g.arc(x, y, r + 3, 0, Math.PI * 2); g.stroke(); } catch (e) {} }
// スタンプの絵（隠すときは名前の帯と店の写真を出さない）
async function stampPic(st, size, hide) { await ensureStampData(st); return svgImg(stampSVG(st, true, size, Object.assign({ rank: G.regularInfo(st.i).rank }, hide ? { nolabel: 1, photo: '' } : {}))); }
const blobOf = (cv) => new Promise((res) => cv.toBlob(res, 'image/png'));

// ---------- 月のふり返り ----------
// ym：'2026-12' のような月。first：はじめての回（2026年のはじまりの記録＝2026年の全部）
export function monthData(ym, first = false) {
  const prefix = first ? ym.slice(0, 4) : ym;
  const ps = J.periodStats(prefix);
  const vis = S.visits.filter((v) => v.d.startsWith(prefix) && !v.trial);
  const ids = [...new Set(vis.map((v) => v.s))]; const sts = ids.map((id) => BYID.get(id)).filter(Boolean);
  const prefs = new Set(sts.map(prefOf)).size;
  const stampIds = [...new Set(vis.filter((v) => v.near).map((v) => v.s))];
  const days = {}; vis.forEach((v) => { days[v.d] = 1; });
  const top = ps.top[0] && ps.top[0].days >= 2 ? ps.top[0] : null; // 2日以上かよった店だけ「いちばん通った店」
  const done = (S.reading || []).filter((b) => b.done && String(b.done).startsWith(prefix)).length; // 読み終えた本
  return { ym, first, stores: sts.length, pages: ps.pages, prefs, visitDays: ps.visitDays, cards: ps.cards, stampIds, days, top, readN: ps.readN, readMin: ps.readMin, readMove: ps.readMove, done };
}
export async function monthCardImage(d, { hide = false, noTop = false } = {}) {
  await fonts(); const [cv, g] = base(); const [y, m] = d.ym.split('-').map(Number);
  sprinkle(g, y * 100 + m, [70, 70, W - 70, 330], [210, 150, W - 210, 300]);
  pill(g, 72, 72, '本めぐり');
  await avatar(g, W - 130, 120, 46);
  g.textAlign = 'center'; g.fillStyle = INK; g.font = `${d.first ? 72 : 90}px ${DISP}`; g.fillText(d.first ? '2026年のはじまりの記録' : `${m}月のふり返り`, W / 2, 236);
  g.fillStyle = INK2; g.font = `32px ${BODY}`; g.fillText(`${S.settings.handle ? S.settings.handle + ' さん・' : ''}${d.first ? `はじめた日から12月31日まで・第${G.volume()}巻` : `第${G.volume()}巻の1か月`}`, W / 2, 290);
  // 数字のタイル（色ちがい）。読書の記録があれば4つめに「読書」（時間・回数・読み終えた本）
  const tiles = [['めぐった店', d.stores, '店'], ['歩いたページ', d.pages, 'ページ'], ['県', d.prefs, '県']];
  if (d.readN || d.done) { const h = d.readMin >= 60; tiles.push(['読書', h ? String(Math.round(d.readMin / 6) / 10) : String(d.readMin || 0), h ? '時間' : '分', `${d.readN}回${d.done ? `・読了${d.done}冊` : ''}`]); }
  const nT = tiles.length, gapT = 16, tw = (W - 144 - gapT * (nT - 1)) / nT, th = nT > 3 ? 170 : 150;
  tiles.forEach(([l, n, u, sub], i) => { const x = 72 + i * (tw + gapT), yy = 322, w = tw, h = th; const [bg, fg] = TILE[i]; g.fillStyle = bg; rrect(g, x, yy, w, h, 30); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); g.textAlign = 'center'; g.fillStyle = INK2; g.font = `${nT > 3 ? 26 : 28}px ${BODY}`; g.fillText(l, x + w / 2, yy + 42); numUnit(g, n, u, x + w / 2, yy + (nT > 3 ? 116 : 124), w - 30, fg, nT > 3 ? 64 : 76); if (sub) { g.textAlign = 'center'; g.fillStyle = INK2; g.font = `22px ${BODY}`; g.fillText(sub, x + w / 2, yy + 152); } else if (nT > 3) { /* 4つのときは高さをそろえる */ } });
  // スタンプ（その月に押した店）。名前を出すとき：4つずつ2段まで（8つ）。隠すとき：1段に6つまで（そのぶん、日付の表を大きく）
  let yy = 322 + th + 40;
  const all = d.stampIds.map((id) => BYID.get(id)).filter(Boolean); const topId = d.top && !noTop ? d.top.st.i : '';
  if (topId) all.sort((a, b) => (b.i === topId) - (a.i === topId));
  const per = hide ? 6 : 4, maxN = hide ? 6 : 8; const sts = all.slice(0, maxN); const more = all.length - sts.length;
  if (sts.length) {
    const rows = Math.ceil(sts.length / per), cols = Math.min(sts.length, per); const size = hide ? Math.min(160, (W - 144) / cols - 6) : rows > 1 ? 150 : Math.min(210, (W - 144) / cols - 10); const step = rows > 1 ? size * 0.93 : size;
    for (let i = 0; i < sts.length; i++) { const r = Math.floor(i / per), c = i % per, nIn = Math.min(per, sts.length - r * per); const span = (W - 144 - size); const cx = nIn === 1 && cols === 1 ? W / 2 : 72 + size / 2 + (cols > 1 ? c * (span / (cols - 1)) : 0) + (r > 0 && nIn < cols ? (span / (cols - 1)) * (cols - nIn) / 2 : 0), cy = yy + size / 2 + r * step; try { const im = await stampPic(sts[i], size, hide); g.save(); g.translate(cx, cy); g.rotate(((i * 37) % 21 - 10) / 100); g.shadowColor = 'rgba(0,0,0,.18)'; g.shadowBlur = 14; g.shadowOffsetY = 5; g.drawImage(im, -size / 2, -size / 2, size, size); g.restore(); if (sts[i].i === topId) { g.font = `24px ${DISP}`; const t = '👑 いちばん'; const tw = g.measureText(t).width + 26; g.fillStyle = INK; rrect(g, cx - tw / 2, cy - size / 2 - 22, tw, 38, 19); g.fill(); g.fillStyle = '#FFD447'; g.textAlign = 'center'; g.fillText(t, cx, cy - size / 2 + 6); } } catch (e) {} }
    yy += size + (rows - 1) * step + 14;
    if (more > 0) { g.textAlign = 'right'; g.fillStyle = INK2; g.font = `26px ${DISP}`; g.fillText(`ほか ${more}店`, W - 72, yy + 16); yy += 24; }
  } else { g.textAlign = 'center'; g.fillStyle = INK2; g.font = `30px ${BODY}`; g.fillText('この月は、スタンプはお休み', W / 2, yy + 60); yy += 100; }
  // いちばん通った店の帯（下に置く。行は消せる。隠すときは名前を出さない）
  const showTop = d.top && !noTop; const bottom = H - (invCode() ? 150 : 120) - (showTop ? 78 : 0); // 合言葉の札（2行）のぶん、下をあける
  // 本めぐりした日（その月の日付に、しおりの印）。はじまりの記録は、月ごとの日数
  const dayMonths = [...new Set(Object.keys(d.days).map((k) => k.slice(0, 7)))].sort();
  if (!d.first || dayMonths.length <= 1) {
    const ym2 = d.first && dayMonths.length ? dayMonths[0] : d.ym; const [yy2, mm2] = ym2.split('-').map(Number);
    const days = new Date(yy2, mm2, 0).getDate(), first = new Date(yy2, mm2 - 1, 1).getDay(); const rows = Math.ceil((first + days) / 7);
    g.textAlign = 'left'; g.fillStyle = INK; g.font = `30px ${DISP}`; g.fillText(d.first ? `${mm2}月に本めぐりした日` : '本めぐりした日', 72, yy + 30); const lw = g.measureText(d.first ? `${mm2}月に本めぐりした日` : '本めぐりした日').width; g.fillStyle = SHU; g.font = `40px ${DISP}`; g.fillText(`${d.visitDays}`, 72 + lw + 18, yy + 32); const nw = g.measureText(`${d.visitDays}`).width; g.fillStyle = INK; g.font = `30px ${DISP}`; g.fillText('日', 72 + lw + 24 + nw, yy + 30);
    const top = yy + 52, cw = (W - 144) / 7; const rowH = Math.max(42, Math.min(hide ? 84 : 66, (bottom - top - 34) / rows)); const rad = Math.min(rowH * 0.42, cw * 0.36, 30);
    const WD = ['日', '月', '火', '水', '木', '金', '土']; g.font = `22px ${BODY}`; g.textAlign = 'center'; WD.forEach((w, i) => { g.fillStyle = i === 0 ? SHU : i === 6 ? '#2F7BD6' : INK2; g.fillText(w, 72 + cw * i + cw / 2, top + 20); });
    for (let dd = 1; dd <= days; dd++) { const i = first + dd - 1, cx = 72 + cw * (i % 7) + cw / 2, cy = top + 34 + rowH / 2 + Math.floor(i / 7) * rowH; const on = !!d.days[`${ym2}-${String(dd).padStart(2, '0')}`];
      if (on) { g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fillStyle = SHU; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); shiori(g, cx + rad * 0.55, cy - rad * 1.05, rad * 0.5); }
      g.fillStyle = on ? '#FFFFFF' : INK2; g.font = `${Math.round(rad * 0.95)}px ${on ? DISP : BODY}`; g.fillText(String(dd), cx, cy + rad * 0.34); }
    yy = top + 34 + rows * rowH;
  } else { // はじまりの記録で、いくつかの月にまたがるとき：月ごとの日数の棒
    g.textAlign = 'left'; g.fillStyle = INK; g.font = `30px ${DISP}`; g.fillText(`本めぐりした日　${d.visitDays}日`, 72, yy + 30);
    const per2 = {}; Object.keys(d.days).forEach((k) => { per2[k.slice(0, 7)] = (per2[k.slice(0, 7)] || 0) + 1; }); const mx = Math.max(...Object.values(per2)); const bw = Math.min(160, (W - 144) / dayMonths.length - 20); const base2 = bottom - 50, hmax = base2 - (yy + 70);
    dayMonths.forEach((k, i) => { const x = 72 + i * (bw + 20) + ((W - 144) - dayMonths.length * (bw + 20) + 20) / 2, h = Math.max(12, hmax * per2[k] / mx); g.fillStyle = TILE[i % TILE.length][1]; rrect(g, x, base2 - h, bw, h, 18); g.fill(); g.textAlign = 'center'; g.fillStyle = INK; g.font = `28px ${DISP}`; g.fillText(`${+k.slice(5)}月`, x + bw / 2, base2 + 36); g.fillStyle = '#FFFFFF'; if (h > 50) g.fillText(`${per2[k]}日`, x + bw / 2, base2 - h + 40); else { g.fillStyle = INK; g.fillText(`${per2[k]}日`, x + bw / 2, base2 - h - 12); } });
    yy = bottom;
  }
  if (showTop) {
    const by = Math.max(yy + 12, bottom + 8), bx = 72, bw = W - 144, bh = 62; g.fillStyle = '#FFF0C2'; rrect(g, bx, by, bw, bh, 31); g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    g.textAlign = 'left'; g.fillStyle = INK2; g.font = `24px ${BODY}`; const lab = `👑 いちばん通った${d.top.st.t === 'l' ? '図書館' : '店'}`; g.fillText(lab, bx + 26, by + 40); const lw = g.measureText(lab).width;
    g.fillStyle = INK; g.font = `30px ${DISP}`; const rest = hide ? `${d.top.days}日、通いました` : `${d.top.st.n}（${d.top.days}日）`; let t = rest; while (g.measureText(t).width > bw - lw - 70 && t.length > 4) t = t.slice(0, -2); if (t !== rest) t += '…'; g.fillText(t, bx + lw + 44, by + 42);
  }
  footer(g);
  return blobOf(cv);
}
// 数字と単位を、まとめて真ん中に（はみ出すときは数字を小さく）
function numUnit(g, num, unit, cx, base, maxW, color, size) {
  let fs = size; const uf = 30; g.font = `${uf}px ${DISP}`; const uw = g.measureText(unit).width;
  g.font = `${fs}px ${DISP}`; while (g.measureText(num).width + uw + 8 > maxW && fs > 36) { fs -= 4; g.font = `${fs}px ${DISP}`; }
  const nw = g.measureText(num).width, x0 = cx - (nw + 8 + uw) / 2; g.textAlign = 'left'; g.fillStyle = color; g.fillText(num, x0, base); g.fillStyle = INK; g.font = `${uf}px ${DISP}`; g.fillText(unit, x0 + nw + 8, base);
}
// しおりの印（本めぐりした日の丸の右上に）
function shiori(g, x, y, s) { g.save(); g.fillStyle = '#2BA59B'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(x - s * 0.45, y); g.lineTo(x + s * 0.45, y); g.lineTo(x + s * 0.45, y + s * 1.5); g.lineTo(x, y + s * 1.1); g.lineTo(x - s * 0.45, y + s * 1.5); g.closePath(); g.fill(); g.stroke(); g.restore(); }
const readTxt = (d) => (d.readN || d.done ? `読書 ${d.readMin >= 60 ? `${Math.round(d.readMin / 6) / 10}時間` : `${d.readMin || 0}分`}${d.done ? `・読み終えた本 ${d.done}冊` : ''}。` : '');
export function monthText(d, hide) { const [, m] = d.ym.split('-').map(Number); const head = d.first ? '2026年のはじまりの記録' : `${m}月のふり返り`; const top = d.top && !hide ? `いちばん通ったのは${d.top.st.n}。` : ''; return `${head}。めぐった店 ${d.stores}・歩いたページ ${d.pages}・${d.prefs}県。${readTxt(d)}${top}#本めぐり`; }

// ---------- 称号 ----------
// 認定証の形（12/12 作り直し）：二重の枠・四すみの飾り・「称号」の見出し・称号の名前・もらった理由の札・日付と名前・朱の丸い印（本めぐり）
const GOLD = '#C98A00';
export async function titleCardImage(t, { date = todayISO(), next = null } = {}) {
  await fonts(); const [cv, g] = base();
  pill(g, 72, 72, '本めぐり'); await avatar(g, W - 130, 120, 46);
  // 認定証の紙
  const X = 96, Y = 176, CW = W - 192, CH = next ? 850 : 960;
  g.save(); g.shadowColor = 'rgba(0,0,0,.12)'; g.shadowBlur = 24; g.shadowOffsetY = 8; g.fillStyle = '#FFFDF7'; rrect(g, X, Y, CW, CH, 22); g.fill(); g.restore();
  g.strokeStyle = INK; g.lineWidth = 5; rrect(g, X, Y, CW, CH, 22); g.stroke();
  g.strokeStyle = GOLD; g.lineWidth = 2.5; rrect(g, X + 18, Y + 18, CW - 36, CH - 36, 12); g.stroke();
  g.lineWidth = 1.2; rrect(g, X + 26, Y + 26, CW - 52, CH - 52, 8); g.stroke();
  // 四すみの飾り（小さな本の形）
  const corner = (cx, cy) => { g.save(); g.translate(cx, cy); g.fillStyle = SHU; g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-18, -11); g.quadraticCurveTo(-9, -15, 0, -10); g.quadraticCurveTo(9, -15, 18, -11); g.lineTo(18, 11); g.quadraticCurveTo(9, 7, 0, 12); g.quadraticCurveTo(-9, 7, -18, 11); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, -10); g.lineTo(0, 12); g.stroke(); g.restore(); };
  corner(X + 26, Y + 26); corner(X + CW - 26, Y + 26); corner(X + 26, Y + CH - 26); corner(X + CW - 26, Y + CH - 26);
  // 見出し「称号」と飾りの線（まんなかに、しおり）
  g.textAlign = 'center'; g.fillStyle = INK; g.font = `46px ${DISP}`; g.fillText('称　号', W / 2, Y + 118);
  const ly = Y + 156; g.strokeStyle = GOLD; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2 - 250, ly); g.lineTo(W / 2 - 40, ly); g.moveTo(W / 2 + 40, ly); g.lineTo(W / 2 + 250, ly); g.stroke();
  g.fillStyle = '#2BA59B'; g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.moveTo(W / 2 - 14, ly - 22); g.lineTo(W / 2 + 14, ly - 22); g.lineTo(W / 2 + 14, ly + 22); g.lineTo(W / 2, ly + 12); g.lineTo(W / 2 - 14, ly + 22); g.closePath(); g.fill(); g.stroke();
  // 称号の名前（1行に入らないときは半分で折る）
  const maxW = CW - 160; let fs = 104; g.font = `${fs}px ${DISP}`; while (g.measureText(t.name).width > maxW && fs > 64) { fs -= 4; g.font = `${fs}px ${DISP}`; }
  let lines = [t.name]; if (g.measureText(t.name).width > maxW) { fs = 84; g.font = `${fs}px ${DISP}`; const h = Math.ceil([...t.name].length / 2); lines = [[...t.name].slice(0, h).join(''), [...t.name].slice(h).join('')]; }
  // 名前・理由の札・称号の数を、飾りの線と日付のあいだの真ん中に
  const blockH = fs * 0.8 + (lines.length - 1) * fs * 1.15 + 92 + 100; const mid = (Y + 156 + Y + CH - 150) / 2;
  const ny = mid - blockH / 2 + fs * 0.8; g.fillStyle = INK; lines.forEach((l, i) => g.fillText(l, W / 2, ny + i * fs * 1.15));
  // もらった理由の札
  const ry = ny + (lines.length - 1) * fs * 1.15 + 92; g.font = `36px ${DISP}`; const rw = Math.min(CW - 140, g.measureText(t.reason || '').width + 80);
  if (t.reason) { g.fillStyle = '#FFE1D6'; rrect(g, W / 2 - rw / 2, ry - 50, rw, 74, 37); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.fillStyle = INK; g.fillText(wrap(g, t.reason, rw - 50)[0], W / 2, ry); }
  const nOk = G.titles().filter((x) => x.ok).length; // いまの数（あとで作り直しても正しい数になるように「◯こ目」とは書かない）
  if (nOk) { g.fillStyle = INK2; g.font = `30px ${BODY}`; g.fillText(`これまでにもらった称号は ${nOk}こ`, W / 2, ry + 100); }
  // 日付と名前・朱の印
  const by = Y + CH - 110; g.textAlign = 'left'; g.fillStyle = INK2; g.font = `30px ${BODY}`; const [yy, mm, dd] = date.split('-').map(Number); g.fillText(`${yy}年${mm}月${dd}日`, X + 70, by);
  g.fillStyle = INK; g.font = `40px ${DISP}`; g.fillText(S.settings.handle ? `${S.settings.handle} さん` : '', X + 70, by + 56);
  seal(g, X + CW - 150, by + 4, 78);
  // つぎの称号（紙の外）
  if (next) { const bx = 72, bw = W - 144, by2 = Y + CH + 34; g.fillStyle = '#F6EEDC'; rrect(g, bx, by2, bw, 118, 26); g.fill(); g.textAlign = 'left'; g.fillStyle = INK2; g.font = `26px ${BODY}`; g.fillText(`つぎの称号：${next.name}`, bx + 32, by2 + 44); const p = Math.max(0, Math.min(1, next.cur / next.n)); g.fillStyle = '#E6DCC8'; rrect(g, bx + 32, by2 + 66, bw - 220, 22, 11); g.fill(); g.fillStyle = '#2BA59B'; rrect(g, bx + 32, by2 + 66, Math.max(22, (bw - 220) * p), 22, 11); g.fill(); g.textAlign = 'right'; g.fillStyle = INK; g.font = `30px ${DISP}`; g.fillText(`${next.cur} / ${next.n}`, bx + bw - 32, by2 + 88); }
  footer(g);
  return blobOf(cv);
}
// 朱の丸い印（「本めぐり」を2行で。少しかすれさせる）
function seal(g, cx, cy, r) {
  g.save(); g.translate(cx, cy); g.rotate(-0.14); g.globalAlpha = 0.92;
  g.fillStyle = '#D9431E'; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#FFF8EA'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, r - 10, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#FFF8EA'; g.textAlign = 'center'; g.font = `${Math.round(r * 0.5)}px ${DISP}`; g.fillText('本め', 0, -r * 0.08); g.fillText('ぐり', 0, r * 0.48);
  g.globalCompositeOperation = 'destination-out'; let h = 12345; const rnd = () => ((h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0) / 4294967296);
  for (let i = 0; i < 70; i++) { const a = rnd() * Math.PI * 2, d = rnd() * r; g.globalAlpha = 0.35 + rnd() * 0.4; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 0.8 + rnd() * 2.2, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
export const titleText = (t) => `称号「${t.name}」をもらいました（${t.reason}） #本めぐり`;

// ---------- 県の塗りつぶし日本地図 ----------
let JP = null;
export const loadJapan = () => JP || (JP = fetch('data/japan.json?v=1', { cache: 'force-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
export function prefCounts() { const pc = {}; Object.keys(S.stamps).forEach((id) => { const s = BYID.get(id); if (s) { const p = prefOf(s); pc[p] = (pc[p] || 0) + 1; } }); return pc; }
export const levelOf = (n) => (n >= PREF_LEVELS[2] ? 3 : n >= PREF_LEVELS[1] ? 2 : n >= PREF_LEVELS[0] ? 1 : 0);
export const LEVEL_FILL = ['#F1EADC', '#FFB59A', '#FF7F57', '#D9431E'];
// 「県」タブにも使う SVG（塗りつぶしの日本地図）
export function japanSVG(jp, pc, { w = '100%' } = {}) {
  if (!jp) return '';
  const paths = PREFS.map(([n]) => `<path d="${jp.p[n] || ''}" fill="${LEVEL_FILL[levelOf(pc[n] || 0)]}" stroke="#B9AA8C" stroke-width="1.1" stroke-linejoin="round"><title>${n} ${pc[n] || 0}店</title></path>`).join('');
  const [bx0, by0, bx1, by1] = jp.box;
  return `<svg class="jp-map" viewBox="0 0 ${jp.w} ${jp.h}" width="${w}" role="img" aria-label="スタンプを押した県の地図"><rect x="${bx0}" y="${by0}" width="${bx1 - bx0}" height="${by1 - by0}" rx="12" fill="none" stroke="#D9CDB4" stroke-width="2"/>${paths}</svg>`;
}
export async function prefCardImage({ hide = false } = {}) {
  await fonts(); const [cv, g] = base(); const pc = prefCounts(); const nP = Object.keys(pc).length, nS = Object.values(pc).reduce((a, b) => a + b, 0);
  pill(g, 72, 72, '本めぐり');
  g.textAlign = 'left'; g.fillStyle = INK; g.font = `72px ${DISP}`; g.fillText('めぐった県', 72, 230);
  g.textAlign = 'right'; g.fillStyle = SHU; g.font = `84px ${DISP}`; const t2 = `　/ ${nS}店`; g.font = `48px ${DISP}`; const w2 = g.measureText(t2).width; g.fillStyle = INK; g.fillText(t2, W - 72, 230); g.fillStyle = SHU; g.font = `84px ${DISP}`; g.fillText(`${nP}県`, W - 72 - w2, 232);
  if (hide) { // 数字だけの版（どの県かは出さない）
    sprinkle(g, nP * 31 + nS, [90, 300, W - 90, 1000]);
    const tiles = [['めぐった県', nP, '県'], ['スタンプを押した店', nS, '店'], ['47都道府県のうち', Math.round((nP / 47) * 100), '%']];
    tiles.forEach(([l, n, u], i) => { const x = 140, y = 330 + i * 250, w = W - 280, h = 210; const [bg, fg] = TILE[i]; g.fillStyle = bg; rrect(g, x, y, w, h, 36); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); g.textAlign = 'center'; g.fillStyle = INK2; g.font = `32px ${BODY}`; g.fillText(l, W / 2, y + 60); g.fillStyle = fg; g.font = `96px ${DISP}`; g.fillText(`${n}${u}`, W / 2, y + 170); });
  } else {
    const jp = await loadJapan();
    if (jp) {
      const im = await svgImg(japanSVG(jp, pc, { w: jp.w }).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" height="${jp.h}" `));
      let mw = W - 120, mh = Math.round(mw * jp.h / jp.w); const maxH = invCode() ? 830 : 1e9; if (mh > maxH) { mh = maxH; mw = Math.round(mh * jp.w / jp.h); } // 合言葉の札のぶん、地図を少し小さく
      g.drawImage(im, (W - mw) / 2, 270, mw, mh);
      let y = 270 + mh + 40; g.textAlign = 'left'; const L = [[1, `${PREF_LEVELS[0]}店〜`], [2, `${PREF_LEVELS[1]}店〜`], [3, `${PREF_LEVELS[2]}店〜`]]; let x = W / 2 - 300;
      for (const [lv, t] of L) { g.fillStyle = LEVEL_FILL[lv]; rrect(g, x, y - 30, 40, 40, 10); g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(); g.fillStyle = INK; g.font = `30px ${DISP}`; g.fillText(t, x + 54, y); x += 210; }
      g.textAlign = 'center'; g.fillStyle = INK2; g.font = `24px ${BODY}`; g.fillText('沖縄は左上の囲み・小さな離島は省略', W / 2, y + 52);
    }
  }
  footer(g);
  return blobOf(cv);
}
export function prefText(hide) { const pc = prefCounts(); const nP = Object.keys(pc).length, nS = Object.values(pc).reduce((a, b) => a + b, 0); return `めぐった県 ${nP}県・スタンプ ${nS}店${hide ? '' : ''} #本めぐり`; }
