// シェア用の画像（スタンプ・常連度・カード・プレイヤーカード）
import { prefOf, stars, fmtDate, todayISO } from './util.js?v=1.2.0';
import { S } from './state.js?v=1.2.0';
import { stampInk, stampSVG, rarityOf, rarityText, BYID } from './data.js?v=1.2.0';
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
function footer(g, W, H, tags = '#本めぐり') { invFooter(g, W, H, { base: invCode() ? H - 60 : H - 56, mx: 60, logo: 28, small: 22, psmall: 22, tags }); } // 札のときは少し上に（わくの線に付かないように）
// 合言葉（v1.2.0・12/12 ぶっくまさん「カードの画像にも合言葉をいれて」）：シェアの「合言葉とリンクを入れる」がオンで、合言葉があるときだけ
// 画像の中のリンクは押せないので、画像には合言葉だけ。いっしょに送る文面には、合言葉とリンクが入る（invite.js の tailText）
const INV_HOW = 'App Store・Google Play で「本めぐり」を検索 → 最初の画面で入力'; // 合言葉の使い方（画像の札の2行目）
export const invCode = () => (S.invite && S.invite.code && S.settings.shareInv !== 0 ? S.invite.code : '');
// カードのいちばん下の行：左に「本めぐり」、右に合言葉の札「合言葉 しおり-ねこ-42 で始めると、7日間の特典つき」。ハンドルネームは間に入るぶんだけ
// 合言葉がないとき・外したときは、これまでどおり（右にハンドルネームと #本めぐり）
export function invFooter(g, W, H, { base, mx, logo, small, psmall = small, tags = '#本めぐり' }) {
  const code = invCode();
  g.textAlign = 'left'; g.fillStyle = SHU; g.font = `${logo}px ${DISP}`; g.fillText('本めぐり', mx, base); const lw = g.measureText('本めぐり').width;
  if (!code) { g.textAlign = 'right'; g.fillStyle = INK2; g.font = `${small}px ${BODY}`; g.fillText(`${S.settings.handle ? S.settings.handle + '　' : ''}${tags}`, W - mx, base); g.textAlign = 'left'; return; }
  // 2行の札：1行目＝合言葉と特典、2行目＝使い方（12/12 ぶっくまさん「合言葉をどう使うのかがわからない。『本めぐり』で検索みたいな最低限の案内を」）
  const a = '合言葉', b = 'で始めると、7日間の特典つき', l2 = INV_HOW;
  const fa = `bold ${psmall}px ${BODY}`, fc = `${Math.round(psmall * 1.3)}px ${DISP}`, fb = `${psmall}px ${BODY}`, f2 = `${Math.round(psmall * 0.86)}px ${BODY}`;
  g.font = fa; const wa = g.measureText(a).width; g.font = fc; const wc = g.measureText(code).width; g.font = fb; const wb = g.measureText(b).width; g.font = f2; const w2 = g.measureText(l2).width;
  const pad = Math.round(psmall * 0.9), gap = Math.round(psmall * 0.45), ph = Math.round(psmall * 3.5);
  const pw = pad * 2 + Math.max(wa + gap + wc + gap + wb, w2), px = W - mx - pw, py = base + psmall * 0.32 - ph;
  g.fillStyle = '#FFFFFF'; rrect(g, px, py, pw, ph, Math.round(psmall * 0.9)); g.fill(); g.strokeStyle = SHU; g.lineWidth = 3; g.stroke();
  let x = px + pad; const ty = py + psmall * 1.55;
  g.fillStyle = INK2; g.font = fa; g.fillText(a, x, ty); x += wa + gap;
  g.fillStyle = SHU; g.font = fc; g.fillText(code, x, ty + psmall * 0.06); x += wc + gap;
  g.fillStyle = INK2; g.font = fb; g.fillText(b, x, ty);
  g.fillStyle = INK; g.font = f2; g.fillText(l2, px + pad, py + psmall * 2.85);
  const h = String(S.settings.handle || ''), room = px - (mx + lw + 22) - 18;
  if (h && room > small * 4.5) { /* 3字くらいしか入らないときは出さない */ g.font = `${small}px ${BODY}`; let t = h; if (g.measureText(t).width > room) { while (t.length > 1 && g.measureText(t + '…').width > room) t = t.slice(0, -1); t += '…'; } g.fillStyle = INK2; g.fillText(t, mx + lw + 22, base); }
  g.textAlign = 'left';
}
/* 名前を隠すときの絵「スタンプ帳」（v1.2.0・12/12 ぶっくまさん）。名前を隠したシェアは「お店の紹介」ではなく「自分の旅の記録」なので、主役は自分のスタンプ帳1つ。店がわかるもの（地図・店名・県・店の写真）は入れない。今日のスタンプは大きく赤い丸で囲み、この先の空きマスも見せる。前の案（作りものの町の地図・点線とピン・帯の文字）は「なんか違う」でやめた */
async function sheetArt(g, W, AH, st, reg, ink, opts) {
  const X = 60, Y = 60, S2 = W - 120, HB = 124, COLS = 6;
  g.save(); rrect(g, X, Y, S2, AH, 36); g.clip();
  g.fillStyle = '#FFFFFF'; g.fillRect(X, Y, S2, AH);
  g.fillStyle = '#FFD447'; g.fillRect(X, Y, S2, HB); g.fillStyle = INK; g.fillRect(X, Y + HB - 4, S2, 4);
  const order = Object.keys(S.stamps).sort((a, b) => String((S.stamps[a] || {}).d || '').localeCompare(String((S.stamps[b] || {}).d || '')) || (st && a === st.i ? 1 : 0) - (st && b === st.i ? 1 : 0)); /* st が無いとき（地図にない店だけのとき）も止まらないように（12/12） */
  if (st && !order.includes(st.i)) order.push(st.i);
  const n = order.length, pos = st ? order.indexOf(st.i) + 1 : 0; /* st が無い（まだ1つも無い）ときは、空きマスだけ */
  g.textBaseline = 'alphabetic'; g.fillStyle = INK; g.textAlign = 'left'; g.font = `40px ${DISP}`; g.fillText('スタンプ帳', X + 40, Y + 80);
  const SUF = opts.book ? '個' : '個目'; g.textAlign = 'right'; g.font = `bold 34px ${BODY}`; g.fillText(SUF, X + S2 - 40, Y + 84); const w2 = g.measureText(SUF).width;
  g.font = `${n >= 100 ? 70 : 80}px ${DISP}`; g.fillText(String(n), X + S2 - 48 - w2, Y + 92); const numL = X + S2 - 48 - w2 - g.measureText(String(n)).width;
  if (!opts.book && (opts.regular || reg.rank >= 2)) { const rt = `常連度：${reg.name}　来店 ${reg.days}日`, L = X + 40 + 230; let fs = 26; g.font = `${fs}px ${DISP}`; while (fs > 18 && g.measureText(rt).width + 40 > numL - 20 - L) { fs -= 2; g.font = `${fs}px ${DISP}`; } const rw = g.measureText(rt).width + 40; g.fillStyle = ink.main === '#FFD447' ? '#FFFFFF' : ink.main; rrect(g, L, Y + 35, rw, 52, 26); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.fillStyle = ink.main === '#2F9BFF' || ink.main === '#A86CFF' ? '#FFFFFF' : INK; g.textAlign = 'left'; g.fillText(rt, L + 20, Y + 70); } /* 常連度の帯は見出しの中に（絵の右上だと「〇個目」と重なる） */
  const cell = Math.floor((S2 - 100) / COLS), rows = Math.max(3, Math.min(5, Math.floor((AH - HB - 40) / cell))), slots = rows * COLS;
  let last = Math.max(slots, Math.ceil((n + 1) / COLS) * COLS), first = last - slots + 1;
  if (pos && pos < first) { first = Math.floor((pos - 1) / COLS) * COLS + 1; last = first + slots - 1; } /* あとから前のスタンプをシェアしたとき：そのスタンプの行から見せる */
  const gx = X + (S2 - cell * COLS) / 2, gy = Y + HB + Math.max(18, (AH - HB - rows * cell) / 2);
  const at = (k) => [gx + ((k - first) % COLS) * cell + cell / 2, gy + Math.floor((k - first) / COLS) * cell + cell / 2];
  for (let k = first; k <= last; k++) {
    if (k === pos) continue;
    const [cx, cy] = at(k), id = order[k - 1];
    if (id) { const s2 = BYID.get(id); if (!s2) continue; try { const sz = Math.round(cell * 0.82); const im = await stampPic(s2, sz, Object.assign({ rank: regularInfo(s2.i).rank }, HIDE)); g.save(); g.translate(cx, cy); g.rotate((((k * 37) % 7) - 3) * 0.025); g.drawImage(im, -sz / 2, -sz / 2, sz, sz); g.restore(); } catch (e) {} }
    else { g.save(); g.setLineDash([9, 9]); g.strokeStyle = '#D8CDB8'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, cell * 0.36, 0, Math.PI * 2); g.stroke(); g.restore(); g.fillStyle = '#CDBFA6'; g.textAlign = 'center'; g.font = `30px ${DISP}`; g.fillText(String(k), cx, cy + 11); }
  }
  if (pos) { const [cx, cy] = at(pos), sz = Math.round(cell * 1.28);
    try { const im = await stampPic(st, sz, opts.hide ? { rank: reg.rank, ev: opts.ev || null, photo: '', nolabel: 1 } : { rank: reg.rank, ev: opts.ev || null }); g.save(); g.translate(cx, cy); g.rotate(-0.08); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 22; g.shadowOffsetY = 6; g.drawImage(im, -sz / 2, -sz / 2, sz, sz); g.restore(); } catch (e) {}
    g.save(); g.strokeStyle = SHU; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.ellipse(cx, cy + 2, sz * 0.56, sz * 0.53, -0.2, 0.15, Math.PI * 2 - 0.05); g.stroke(); g.restore();
    const d = String((S.stamps[st.i] || {}).d || todayISO()), tag = d === todayISO() ? '今日' : `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
    g.font = `bold 28px ${BODY}`; const tw = g.measureText(tag).width + 30, tx = Math.min(X + S2 - tw - 12, cx + sz * 0.22), ty = Math.max(Y + HB + 8, cy - sz * 0.62);
    g.fillStyle = SHU; rrect(g, tx, ty, tw, 44, 22); g.fill(); g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.fillText(tag, tx + tw / 2, ty + 32); }
  g.restore(); g.textAlign = 'left';
}
// スタンプ（地図の切り抜き＋スタンプ）。常連度があれば、その帯も
// opts.hide（v1.2.0「お店の名前を隠す」）：地図の切り抜き・店名・県を出さない（「今日の本屋さん」「今日の図書館」）
export async function stampImage(st, opts = {}) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const reg = regularInfo(st.i); const ink = stampInk(st);
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  // 店名が2行になるときは、絵を少し低くして、下の行（合言葉の札）と重ならないように（v1.2.0）
  g.font = `54px ${DISP}`; const lines = wrap(g, opts.hide ? (st.t === 'l' ? '今日の図書館' : '今日の本屋さん') : st.n, W - 120).slice(0, 2);
  const AH = W - 120 - Math.max(0, lines.length * 62 + 60 + W + 44 - (invCode() ? 1206 : 1240)), TY = 60 + AH + 104;
  const sheet = opts.sheet !== false; /* スタンプ帳の形（12/12 ぶっくまさん「どちらもスタンプ帳にしたい」：名前を出しても隠しても、いつもこれ。地図の形は sheet: false のときだけ） */
  let mapDrawn = false; const mc = sheet ? null : await snapshotAt(st.lo, st.la);
  if (mc) { try { const side = Math.min(mc.width, mc.height), sh = side * AH / (W - 120); g.save(); rrect(g, 60, 60, W - 120, AH, 36); g.clip(); g.drawImage(mc, (mc.width - side) / 2, (mc.height - sh) / 2, side, sh, 60, 60, W - 120, AH); g.restore(); mapDrawn = true; } catch (e) { mapDrawn = false; } }
  if (!mapDrawn && sheet) await sheetArt(g, W, AH, st, reg, ink, opts); // スタンプ帳の形：地図の代わりに（12/12）
  else if (!mapDrawn) { g.fillStyle = '#FBEFD6'; rrect(g, 60, 60, W - 120, AH, 36); g.fill(); }
  g.strokeStyle = LINE; g.lineWidth = 4; rrect(g, 60, 60, W - 120, AH, 36); g.stroke();
  if (!sheet) { try { const im = await stampPic(st, 380, { rank: reg.rank, ev: opts.ev || null }); g.save(); g.translate(W - 60 - 200, 60 + AH - 200); g.rotate(-0.1); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 28; g.shadowOffsetY = 8; g.drawImage(im, -190, -190, 380, 380); g.restore(); } catch (e) {} }
  // 常連度の帯：絵の右上に重ねる（前は下の字の並びに入れていて、2行の店名のときに下の行と重なっていた）
  if (!sheet && (opts.regular || reg.rank >= 2)) { g.font = `28px ${DISP}`; const rt = `常連度：${reg.name}　来店 ${reg.days}日`, rw = g.measureText(rt).width + 48, rx = W - 60 - 24 - rw; g.fillStyle = ink.main; rrect(g, rx, 84, rw, 54, 27); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.fillStyle = ink.main === '#2F9BFF' || ink.main === '#A86CFF' ? '#FFFFFF' : INK; g.textAlign = 'left'; g.fillText(rt, rx + 24, 121); }
  g.fillStyle = INK; g.textAlign = 'left'; g.font = `54px ${DISP}`;
  lines.forEach((l, i) => g.fillText(l, 60, TY + i * 62));
  let y = TY + lines.length * 62 + 14;
  g.font = `30px ${BODY}`; g.fillStyle = INK2; g.fillText(opts.hide ? `${stars(rarityOf(st))}　${rarityText(st)}` : `${prefOf(st)}　${stars(rarityOf(st))}　${rarityText(st)}`, 60, y); y += 46;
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
    if (st) { try { const im = await stampPic(st, 280, opts.hide ? { rank: regularInfo(st.i).rank, photo: '', nolabel: 1 } : { rank: regularInfo(st.i).rank }); /* 隠すときは地図の切り抜きと店名を出さない（12/12） */ g.save(); g.translate(W - 230, 250); g.rotate(-0.1); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 20; g.shadowOffsetY = 6; g.drawImage(im, -130, -130, 260, 260); g.restore(); } catch (e) {} }
    g.fillStyle = INK2; g.font = `28px ${BODY}`; g.fillText('出会った店', 96, y); y += 60;
    g.fillStyle = INK; g.font = `40px ${DISP}`; wrap(g, opts.sn || b.sn, st ? W - 460 : W - 192).slice(0, 3).forEach((l) => { g.fillText(l, 96, y); y += 54; });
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
  y += 10; g.font = `28px ${DISP}`; g.fillStyle = INK; g.fillText(opts.sn || c.sn, W / 2, y); y += 40; /* opts.sn＝隠すときの「ある本屋さん」（12/12） */ g.font = `22px ${BODY}`; g.fillStyle = INK2; g.fillText(fmtDate(c.d), W / 2, y); y += 44;
  const ic = invCode();
  if (c.why) { g.font = `24px ${BODY}`; g.fillStyle = INK; wrap(g, c.why, W - 140).slice(0, 4).forEach((l) => { if (ic && y > H - 170) return; g.fillText(l, W / 2, y); y += 34; }); }
  g.save(); g.translate(W - 110, ic ? H - 190 : H - 120); g.rotate(-0.15); g.fillStyle = SHU; rrect(g, -56, -56, 112, 112, 26); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); g.fillStyle = INK; g.font = `34px ${DISP}`; g.fillText('出会', 0, 12); g.restore();
  if (ic) invFooter(g, W, H, { base: H - 48, mx: 48, logo: 22, small: 16, psmall: 16 }); else { g.textAlign = 'left'; g.fillStyle = SHU; g.font = `22px ${DISP}`; g.fillText('本めぐり', 48, H - 48); }
  return await new Promise((res) => cv.toBlob(res, 'image/png'));
}
// プレイヤーカード
// めぐり帳のシェア：スタンプ帳（12/12 ぶっくまさん「名前だしつつ、スタンプ帳をシェアしたい人もいそう」→ 案B。前の「巻・称号・数字・めずらしいスタンプ4つ」のカードの代わり。巻と数字は下の字に。称号は称号のカードがあるので入れない）
// いちばん新しいスタンプを大きく赤丸で。名前を隠す設定なら、そのスタンプにも名前を付けない（ほかのスタンプは小さいので、いつも名前なし）
export async function bookImage({ level, stats, avatar, handle, hide }) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  const ids = Object.keys(S.stamps).filter((id) => BYID.has(id)).sort((a, b) => String((S.stamps[a] || {}).d || '').localeCompare(String((S.stamps[b] || {}).d || '')));
  const nw = ids.length ? BYID.get(ids[ids.length - 1]) : null;
  const AH = W - 120 - Math.max(0, 62 + 14 + W + 44 - (invCode() ? 1206 : 1240)), TY = 60 + AH + 104; /* 下の字は2行（称号は入れない）ので、絵を1行ぶん大きく */
  await sheetArt(g, W, AH, nw, nw ? regularInfo(nw.i) : null, nw ? stampInk(nw) : null, { hide, book: true });
  g.strokeStyle = LINE; g.lineWidth = 4; rrect(g, 60, 60, W - 120, AH, 36); g.stroke();
  let tw = W - 120;
  if (avatar) { try { const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = avatar; }); const r = 58, cx = W - 60 - r, cy = TY + 22; g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip(); g.drawImage(im, cx - r, cy - r, r * 2, r * 2); g.restore(); g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); tw -= r * 2 + 24; } catch (e) {} }
  g.fillStyle = INK; g.textAlign = 'left'; g.font = `54px ${DISP}`; g.fillText(wrap(g, handle || 'わたしのスタンプ帳', tw)[0], 60, TY);
  let y = TY + 62 + 14;
  g.font = `30px ${BODY}`; g.fillStyle = INK2; g.fillText(`第${level}巻　スタンプ ${stats.stamps}個　行きつけ ${stats.regulars || 0}　カード ${stats.cards}枚　${stats.prefs}県`, 60, y); /* 称号は入れない（称号は称号のカードで別にシェアできる・12/12 ぶっくまさん） */
  footer(g, W, H, '#本めぐり');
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
  const BY = invCode() ? H - 274 : H - 250; // 数字の箱の上の端（合言葉の札があるときは上に）
  let y = 330; const LH = 56, MAXY = BY - 50; g.font = `34px ${BODY}`; g.fillStyle = INK;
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
  boxes.forEach(([n, l], i) => { const x = 96 + i * 228; g.fillStyle = '#FFF3C2'; rrect(g, x, BY, 204, 120, 22); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.fillStyle = SHU; g.font = `46px ${DISP}`; g.textAlign = 'center'; g.fillText(n, x + 102, BY + 65); g.fillStyle = INK2; g.font = `24px ${BODY}`; g.fillText(l, x + 102, BY + 102); });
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
