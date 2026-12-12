// シェア用の画像（スタンプ・常連度・カード・プレイヤーカード）
import { prefOf, stars, fmtDate, todayISO } from './util.js?v=1.2.0';
import { S } from './state.js?v=1.2.0';
import { stampInk, stampSVG, rarityOf, rarityText } from './data.js?v=1.2.0';
import { ensureStampData } from './shops.js?v=1.2.0';
const stampPic = async (st, size, opts) => { await ensureStampData(st); return svgToImage(stampSVG(st, true, size, opts)); };
const HIDE = { nolabel: 1, photo: '' }; // お店の名前を隠す（v1.2.0）：スタンプの名前の帯と、店から届いた写真を出さない // スタンプの写真（v0.26.0）は data URL にしてから描く
import { snapshotAt } from './map.js?v=1.2.0';
import { regularInfo } from './game.js?v=1.2.0';

const PAPER = '#FFF8EA', INK = '#1B1B1B', INK2 = '#5A554D', SHU = '#FF6A48', LINE = '#1B1B1B';
const DISP = '"Mochiy Pop P One","Zen Maru Gothic","Hiragino Sans",sans-serif', BODY = '"Zen Maru Gothic","Hiragino Sans",sans-serif';
function svgToImage(svg) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }); }
function wrap(g, text, max) { const lines = []; let cur = ''; for (const ch of String(text)) { if (g.measureText(cur + ch).width > max) { lines.push(cur); cur = ch; } else cur += ch; } if (cur) lines.push(cur); return lines; }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function footer(g, W, H, tags = '#本めぐり') { g.textAlign = 'left'; g.fillStyle = SHU; g.font = `28px ${DISP}`; g.fillText('本めぐり', 60, H - 56); g.textAlign = 'right'; g.fillStyle = INK2; g.font = `22px ${BODY}`; g.fillText(`${S.settings.handle ? S.settings.handle + '　' : ''}${tags}`, W - 60, H - 56); g.textAlign = 'left'; }
// スタンプ（地図の切り抜き＋スタンプ）。常連度があれば、その帯も
// opts.hide（v1.2.0「お店の名前を隠す」）：地図の切り抜き・店名・県を出さない（「今日の本屋さん」「今日の図書館」）
export async function stampImage(st, opts = {}) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const reg = regularInfo(st.i); const ink = stampInk(st);
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  let mapDrawn = false; const mc = opts.hide ? null : await snapshotAt(st.lo, st.la);
  if (mc) { try { const side = Math.min(mc.width, mc.height); g.save(); rrect(g, 60, 60, W - 120, W - 120, 36); g.clip(); g.drawImage(mc, (mc.width - side) / 2, (mc.height - side) / 2, side, side, 60, 60, W - 120, W - 120); g.restore(); mapDrawn = true; } catch (e) { mapDrawn = false; } }
  if (!mapDrawn) { g.fillStyle = '#FBEFD6'; rrect(g, 60, 60, W - 120, W - 120, 36); g.fill(); if (opts.hide) { g.save(); rrect(g, 60, 60, W - 120, W - 120, 36); g.clip(); g.globalAlpha = 0.5; const C = [SHU, '#FFD447', '#2F9BFF', '#4FC07A', '#FF7AB6']; for (let i = 0; i < 60; i++) { const x = 80 + ((i * 397) % (W - 160)), y = 80 + ((i * 251) % (W - 160)); g.fillStyle = C[i % 5]; g.beginPath(); g.arc(x, y, 6 + (i % 4) * 3, 0, Math.PI * 2); g.fill(); } g.restore(); } }
  g.strokeStyle = LINE; g.lineWidth = 4; rrect(g, 60, 60, W - 120, W - 120, 36); g.stroke();
  try { const im = await stampPic(st, opts.hide ? 520 : 380, Object.assign({ rank: reg.rank, ev: opts.ev || null }, opts.hide ? HIDE : {})); g.save(); if (opts.hide) { g.translate(W / 2, (W - 120) / 2 + 60); g.rotate(-0.06); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 28; g.shadowOffsetY = 8; g.drawImage(im, -260, -260, 520, 520); g.restore(); throw 0; } g.translate(W - 60 - 200, W - 60 - 200); g.rotate(-0.1); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 28; g.shadowOffsetY = 8; g.drawImage(im, -190, -190, 380, 380); g.restore(); } catch (e) {}
  g.fillStyle = INK; g.textAlign = 'left'; g.font = `54px ${DISP}`;
  const lines = wrap(g, opts.hide ? (st.t === 'l' ? '今日の図書館' : '今日の本屋さん') : st.n, W - 120).slice(0, 2); lines.forEach((l, i) => g.fillText(l, 60, W + 44 + i * 62));
  let y = W + 44 + lines.length * 62 + 14;
  g.font = `30px ${BODY}`; g.fillStyle = INK2; g.fillText(opts.hide ? `${stars(rarityOf(st))}　${rarityText(st)}` : `${prefOf(st)}　${stars(rarityOf(st))}　${rarityText(st)}`, 60, y); y += 46;
  if (opts.regular || reg.rank >= 2) { g.fillStyle = ink.main; rrect(g, 60, y - 34, 520, 54, 27); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.fillStyle = INK; g.font = `28px ${DISP}`; g.fillText(`常連度：${reg.name}　来店 ${reg.days}日`, 84, y + 4); y += 66; }
  g.fillStyle = INK2; g.font = `30px ${BODY}`; g.fillText(`${fmtDate((S.stamps[st.i] || {}).d || todayISO())}　スタンプ ${Object.keys(S.stamps).length}個目${opts.ev && opts.ev.ev ? `　${opts.ev.ev}` : ''}`, 60, y);
  footer(g, W, H, opts.tags || '#本めぐり');
  return await new Promise((res) => cv.toBlob(res, 'image/png'));
}
// 1冊の旅（v0.24.0）：地図は入れない。読んだ場所の名前も入れない（本屋の名前だけ。スタンプのシェアと同じ）。t＝reading.js の bookTrip、st＝出会った店
export async function tabiImage(t, st, opts = {}) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); const b = t.b, PINK = '#FF7AB6';
  try { await document.fonts.load(`40px "Mochiy Pop P One"`); await document.fonts.load(`40px "Zen Maru Gothic"`); } catch (e) {}
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H); g.strokeStyle = LINE; g.lineWidth = 4; rrect(g, 40, 40, W - 80, H - 80, 36); g.stroke();
  g.textAlign = 'left'; g.fillStyle = SHU; g.font = `30px ${DISP}`; g.fillText('本めぐり　1冊の旅', 96, 130);
  let y = 230;
  if (b.sn) {
    if (st) { try { const im = await stampPic(st, 280, { rank: regularInfo(st.i).rank }); g.save(); g.translate(W - 230, 250); g.rotate(-0.1); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 20; g.shadowOffsetY = 6; g.drawImage(im, -130, -130, 260, 260); g.restore(); } catch (e) {} }
    g.fillStyle = INK2; g.font = `28px ${BODY}`; g.fillText('出会った店', 96, y); y += 60;
    g.fillStyle = INK; g.font = `40px ${DISP}`; wrap(g, b.sn, st ? W - 460 : W - 192).slice(0, 3).forEach((l) => { g.fillText(l, 96, y); y += 54; });
  }
  y = Math.max(y + 60, 470); g.fillStyle = INK; g.font = `64px ${DISP}`;
  const tl = wrap(g, `『${b.title}』`, W - 192).slice(0, 2); tl.forEach((l) => { g.fillText(l, 96, y); y += 78; });
  g.strokeStyle = SHU; g.lineWidth = 5; g.beginPath(); g.moveTo(96, y - 42); g.lineTo(300, y - 42); g.stroke(); y += 50;
  const md = (iso) => { const [, m, d] = String(iso).split('-').map(Number); return `${m}月${d}日`; };
  const places = [t.move ? `移動読書 ${t.move}回` : '', t.store ? `本屋のそばで ${t.store}回` : '', t.stay ? `その場で ${t.stay}回` : '', t.other ? `ほか ${t.other}回` : ''].filter(Boolean).join('・');
  const rows = [b.dm ? [SHU, `${md(b.dm)}　出会った`] : null, places ? [PINK, places] : null, b.done ? ['#FFD447', `${md(b.done)}　読み終えた${t.days >= 0 ? (t.days ? `（出会って${t.days}日）` : '（出会ったその日に）') : ''}`] : null].filter(Boolean);
  if (rows.length > 1) { g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(118, y - 12); g.lineTo(118, y - 12 + (rows.length - 1) * 96); g.stroke(); }
  for (const [c, txt] of rows) { g.beginPath(); g.arc(118, y - 12, 17, 0, Math.PI * 2); g.fillStyle = c; g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke(); g.fillStyle = INK; g.font = `36px ${BODY}`; g.fillText(wrap(g, txt, W - 260)[0], 160, y); y += 96; }
  const boxes = [t.move ? [`${t.move}回`, '移動読書'] : null, t.move ? [`${Math.round(t.moveM / 1000)}km`, '移動のあいだに'] : null, [`${t.n}回`, '読書'], t.days >= 0 ? [`${t.days}日`, '出会ってから'] : null].filter(Boolean);
  boxes.forEach(([n, l], i) => { const x = 96 + i * 228; g.fillStyle = '#FFF3C2'; rrect(g, x, H - 290, 204, 130, 22); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.fillStyle = SHU; g.font = `48px ${DISP}`; g.textAlign = 'center'; g.fillText(n, x + 102, H - 222); g.fillStyle = INK2; g.font = `24px ${BODY}`; g.fillText(l, x + 102, H - 182); g.textAlign = 'left'; });
  footer(g, W, H, opts.tags || '#本めぐり');
  return await new Promise((res) => cv.toBlob(res, 'image/png'));
}
// カード（本との出会い）
export async function cardImage(c, opts = {}) {
  const W = 720, H = 960, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H); g.strokeStyle = LINE; g.lineWidth = 4; rrect(g, 24, 24, W - 48, H - 48, 28); g.stroke();
  let coverDrawn = false;
  if (c.cover) { try { const img = await new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = rej; im.src = c.cover; }); const ch = 480, cw = Math.round(ch * img.width / img.height); g.save(); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 24; g.shadowOffsetY = 8; g.drawImage(img, (W - cw) / 2, 60, cw, ch); g.restore(); coverDrawn = true; } catch (e) {} }
  g.fillStyle = INK; g.textAlign = 'center'; let y = coverDrawn ? 600 : 220;
  g.font = `34px ${DISP}`; wrap(g, c.title, W - 120).slice(0, 2).forEach((l) => { g.fillText(l, W / 2, y); y += 46; });
  g.font = `22px ${BODY}`; g.fillStyle = INK2; if (c.author) { g.fillText(c.author, W / 2, y); y += 36; }
  y += 10; g.font = `28px ${DISP}`; g.fillStyle = INK; g.fillText(c.sn, W / 2, y); y += 40; g.font = `22px ${BODY}`; g.fillStyle = INK2; g.fillText(fmtDate(c.d), W / 2, y); y += 44;
  if (c.why) { g.font = `24px ${BODY}`; g.fillStyle = INK; wrap(g, c.why, W - 140).slice(0, 4).forEach((l) => { g.fillText(l, W / 2, y); y += 34; }); }
  g.save(); g.translate(W - 120, H - 120); g.rotate(-0.15); g.fillStyle = SHU; rrect(g, -56, -56, 112, 112, 26); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); g.fillStyle = INK; g.font = `34px ${DISP}`; g.fillText('出会', 0, 12); g.restore();
  g.textAlign = 'left'; g.fillStyle = SHU; g.font = `22px ${DISP}`; g.fillText('本めぐり', 48, H - 48);
  return await new Promise((res) => cv.toBlob(res, 'image/png'));
}
// プレイヤーカード
export async function profileImage({ level, title, st, topStamps, avatar, handle }) {
  const W = 1080, H = 1080, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H); g.strokeStyle = LINE; g.lineWidth = 6; rrect(g, 40, 40, W - 80, H - 80, 40); g.stroke();
  if (avatar) { try { const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = avatar; }); g.save(); g.beginPath(); g.arc(W - 180, 190, 96, 0, Math.PI * 2); g.clip(); g.drawImage(im, W - 276, 94, 192, 192); g.restore(); g.lineWidth = 10; g.strokeStyle = '#fff'; g.beginPath(); g.arc(W - 180, 190, 98, 0, Math.PI * 2); g.stroke(); g.lineWidth = 6; g.strokeStyle = SHU; g.beginPath(); g.arc(W - 180, 190, 104, 0, Math.PI * 2); g.stroke(); } catch (e) {} }
  g.fillStyle = SHU; g.font = `110px ${DISP}`; g.textAlign = 'left'; g.fillText(`第${level}巻`, 80, 190);
  g.fillStyle = INK; g.font = `46px ${DISP}`; g.fillText(handle || title || '本屋あるき見習い', 80, 262);
  if (handle) { g.fillStyle = INK2; g.font = `28px ${BODY}`; g.fillText(`称号「${title || '本屋あるき見習い'}」`, 80, 306); }
  const rows = [['スタンプ', st.stamps], ['行きつけ', st.regulars || 0], ['カード', st.cards], ['県', st.prefs]];
  rows.forEach(([l, n], i) => { const x = 80 + i * 240; g.fillStyle = '#FFF3C2'; rrect(g, x, 340, 210, 140, 24); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.fillStyle = SHU; g.font = `64px ${DISP}`; g.textAlign = 'center'; g.fillText(String(n), x + 105, 425); g.fillStyle = INK2; g.font = `26px ${BODY}`; g.fillText(l, x + 105, 465); });
  let x = 80; for (const s of topStamps.slice(0, 4)) { try { const im = await stampPic(s, 220, { rank: regularInfo(s.i).rank }); g.drawImage(im, x, 520, 220, 220); } catch (e) {} x += 240; }
  g.textAlign = 'left'; g.fillStyle = INK2; g.font = `28px ${BODY}`; g.fillText(`${todayISO()} 時点`, 80, 810);
  footer(g, W, H); // v0.29.1：ここに無い opts を読んでいて、いつも「画像にできませんでした」になっていた（v0.23.0 から。11/20 ぶっくまさん）
  return await new Promise((res) => cv.toBlob(res, 'image/png'));
}
export async function shareBlob(blob, filename, title, text) {
  if (!blob) throw new Error('noblob');
  // アプリ版：スマホのシェアの画面で（Android の画面の中では navigator.share もダウンロードも使えないため。v0.38.0）
  if (window.__meguriNative && window.__meguriNative.shareFile) return window.__meguriNative.shareFile(blob, filename, title, text);
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title, text }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; } }
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); return 'saved';
}
// その日の物語（本のページの形）
// opts.diary：日記（「この日のこと」）を入れるときの文（v0.39.0。入れるかは本人が選ぶ。はじめは入れない）
export async function storyImage(ch, avatar, handle, opts = {}) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  g.strokeStyle = LINE; g.lineWidth = 4; rrect(g, 40, 40, W - 80, H - 80, 36); g.stroke();
  g.textAlign = 'left'; g.fillStyle = SHU; g.font = `28px ${DISP}`; g.fillText(`本めぐり　${handle ? handle + 'の物語' : 'その日の物語'}`, 96, 130);
  if (avatar) { try { const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = avatar; }); g.save(); g.beginPath(); g.arc(W - 150, 150, 56, 0, Math.PI * 2); g.clip(); g.drawImage(im, W - 206, 94, 112, 112); g.restore(); g.lineWidth = 6; g.strokeStyle = SHU; g.beginPath(); g.arc(W - 150, 150, 59, 0, Math.PI * 2); g.stroke(); } catch (e) {} }
  g.fillStyle = INK; g.font = `64px ${DISP}`; g.fillText(ch.title, 96, 220);
  g.strokeStyle = SHU; g.lineWidth = 4; g.beginPath(); g.moveTo(96, 254); g.lineTo(260, 254); g.stroke();
  let y = 330; const LH = 56, MAXY = H - 300; g.font = `34px ${BODY}`; g.fillStyle = INK;
  const dy = String(opts.diary || '').trim();
  const lines = ch.empty ? (dy ? [] : [{ s: ch.blank }]) : ch.lines;
  let cut = false;
  outer: for (const l of lines) { const parts = wrap(g, '　' + l.s, W - 192); for (const p of parts) { if (y > MAXY) { g.fillText('……', 96, y); cut = true; break outer; } g.fillText(p, 96, y); y += LH; } y += 10; }
  if (dy && !cut && y < MAXY - 60) { // この日のこと（v0.39.0）
    y += 14; g.fillStyle = SHU; g.font = `28px ${DISP}`; g.fillText('この日のこと', 96, y); y += 52; g.fillStyle = INK; g.font = `30px ${BODY}`;
    outer2: for (const para of dy.split('\n')) { const parts = para ? wrap(g, '　' + para, W - 192) : ['']; for (const p of parts) { if (y > MAXY) { g.fillText('……', 96, y); break outer2; } g.fillText(p, 96, y); y += 48; } }
    g.font = `34px ${BODY}`;
  }
  const boxes = [[`+${ch.earned}`, 'ページ'], [`${ch.km}`, 'km'], [`${(ch.steps || 0).toLocaleString()}`, '歩（目安）'], [`${ch.nStores}`, '訪ねた場所']];
  boxes.forEach(([n, l], i) => { const x = 96 + i * 228; g.fillStyle = '#FFF3C2'; rrect(g, x, H - 250, 204, 120, 22); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.fillStyle = SHU; g.font = `46px ${DISP}`; g.textAlign = 'center'; g.fillText(n, x + 102, H - 185); g.fillStyle = INK2; g.font = `24px ${BODY}`; g.fillText(l, x + 102, H - 148); });
  footer(g, W, H);
  return await new Promise((res) => cv.toBlob(res, 'image/png'));
}
// 読書カード（営業カレンダー）の月の画像（v0.39.0）：場所と書名は出さない（しおりの色だけ）
export async function readCardImage(ym, { title, sh, n, mine = -1 }) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  g.strokeStyle = LINE; g.lineWidth = 4; rrect(g, 40, 40, W - 80, H - 80, 36); g.stroke();
  const [y, m] = ym.split('-').map(Number);
  g.textAlign = 'left'; g.fillStyle = SHU; g.font = `28px ${DISP}`; g.fillText(`本めぐり　${S.settings.handle ? S.settings.handle + 'の' : ''}${mine >= 0 ? '営業カレンダー' : '読書カード'}`, 96, 130);
  g.fillStyle = INK; g.font = `60px ${DISP}`; const t = wrap(g, title, W - 192); t.slice(0, 2).forEach((s, i) => g.fillText(s, 96, 210 + i * 70));
  const top = 210 + Math.min(2, t.length) * 70 + 10;
  const cw = 120, gx = (W - cw * 7) / 2; const first = new Date(y, m - 1, 1).getDay(); const days = new Date(y, m, 0).getDate();
  g.textAlign = 'center'; g.font = `24px ${BODY}`; g.fillStyle = INK2; '日月火水木金土'.split('').forEach((w, i) => g.fillText(w, gx + cw * i + cw / 2, top + 10));
  const shiori = (cx, cy, s) => { const w = 44, h = 64, x = cx - w / 2, y0 = cy - h / 2; g.save(); g.beginPath(); g.moveTo(x, y0); g.lineTo(x + w, y0); g.lineTo(x + w, y0 + h); g.lineTo(cx, y0 + h - 16); g.lineTo(x, y0 + h); g.closePath();
    if (s.k === 'move') { g.fillStyle = '#2F9BFF'; g.fill(); g.clip(); g.fillStyle = '#FFFFFF'; g.fillRect(x, y0 + h * 0.38, w, h * 0.18); } else { g.fillStyle = s.c; g.fill(); if (s.k === 'mine') { g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(cx, y0 + h * 0.3, 7, 0, Math.PI * 2); g.fill(); } }
    g.restore(); g.save(); g.beginPath(); g.moveTo(x, y0); g.lineTo(x + w, y0); g.lineTo(x + w, y0 + h); g.lineTo(cx, y0 + h - 16); g.lineTo(x, y0 + h); g.closePath(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.restore(); };
  for (let d = 1; d <= days; d++) {
    const i = first + d - 1, cx = gx + cw * (i % 7) + cw / 2, cy = top + 60 + Math.floor(i / 7) * 120;
    g.fillStyle = '#FFFFFF'; rrect(g, cx - 54, cy - 2, 108, 110, 18); g.fill(); g.strokeStyle = '#D9CDB4'; g.lineWidth = 2; g.stroke();
    g.fillStyle = INK2; g.font = `22px ${BODY}`; g.textAlign = 'left'; g.fillText(String(d), cx - 44, cy + 26); g.textAlign = 'center';
    const s = sh[String(d).padStart(2, '0')]; if (s) shiori(cx + 8, cy + 62, s);
  }
  g.textAlign = 'left'; g.fillStyle = INK; g.font = `40px ${DISP}`; g.fillText(`しおり ${n}日${mine > 0 ? `・営業 ${mine}日` : ''}`, 96, H - 150);
  footer(g, W, H);
  return await new Promise((res) => cv.toBlob(res, 'image/png'));
}
