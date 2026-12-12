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
// 名前を隠すときの絵（v1.2.0・12/12 ぶっくまさん「お店を出さないバージョンが殺風景」）
// 店がわかるもの（地図・店名・県・店の写真）は入れない。入れるのは：本物ではない町の地図の絵（店ごとに少し変わる・12/12〜）・めぐった道の点線とピン・「〇個目」の札・これまでのスタンプ（名前の帯なし）
async function hiddenArt(g, W, AH, st, reg, ink, opts) {
  const X = 60, Y = 60, S2 = W - 120, bh = 196, by = Y + AH - 30 - bh, cx = W / 2, cy = Math.round(Y + (by - Y) * 0.565);
  g.save(); rrect(g, X, Y, S2, AH, 36); g.clip();
  // 地図の絵（12/12 ぶっくまさん「名前を伏せると殺風景だな」→ 光の筋と紙ふぶきをやめて、本物ではない町の地図を描く。店ごとに少し変わる・場所はわからない）
  let hs = [...String(st.i)].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) || 1;
  const rnd = () => ((hs = Math.imul(hs ^ (hs >>> 15), 2246822507) >>> 0) / 4294967296); // 同じ店なら毎回同じ絵
  g.fillStyle = '#FFE7A3'; g.fillRect(X, Y, S2, AH); // 地（黄色をうすく）
  g.fillStyle = '#A6E09A'; // 公園
  for (let i = 0; i < 3; i++) { g.save(); g.translate(X + 80 + rnd() * (S2 - 160), Y + 60 + rnd() * (AH - 120)); g.rotate(rnd() * Math.PI); g.beginPath(); g.ellipse(0, 0, 130 + rnd() * 110, 70 + rnd() * 60, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
  { const y0 = Y + AH * (0.25 + rnd() * 0.5), y1 = Y + AH * (0.25 + rnd() * 0.5); g.strokeStyle = '#8CCBFF'; g.lineWidth = 58; g.lineCap = 'butt'; g.beginPath(); g.moveTo(X - 20, y0); g.bezierCurveTo(X + S2 * 0.35, y0 + (rnd() - 0.5) * 300, X + S2 * 0.65, y1 + (rnd() - 0.5) * 300, X + S2 + 20, y1); g.stroke(); } // 川
  g.strokeStyle = '#FFF8E4'; g.lineCap = 'butt'; // 道
  for (let i = 0; i < 3; i++) { const x = X + S2 * (0.18 + i * 0.32) + (rnd() - 0.5) * 70, d = (rnd() - 0.5) * 120; g.lineWidth = 26 + rnd() * 12; g.beginPath(); g.moveTo(x - d, Y - 10); g.lineTo(x + d, Y + AH + 10); g.stroke(); }
  for (let i = 0; i < 3; i++) { const y = Y + AH * (0.16 + i * 0.33) + (rnd() - 0.5) * 60, d = (rnd() - 0.5) * 110; g.lineWidth = 24 + rnd() * 12; g.beginPath(); g.moveTo(X - 10, y - d); g.lineTo(X + S2 + 10, y + d); g.stroke(); }
  // まるい光（スタンプが地図に沈まないように）
  const rg = g.createRadialGradient(cx, cy, 60, cx, cy, 270); rg.addColorStop(0, 'rgba(255,255,255,.95)'); rg.addColorStop(0.6, 'rgba(255,255,255,.75)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, 270, 0, Math.PI * 2); g.fill();
  // めぐった道（点線）とピン：スタンプのまわりを1周
  const rx = Math.min(390, S2 / 2 - 70), ry = Math.max(200, Math.min(cy - Y - 70, by - cy - 40)), P = [];
  for (let k = 0; k < 8; k++) { const t = -Math.PI / 2 + (k / 8) * Math.PI * 2 + (rnd() - 0.5) * 0.3, j = 0.9 + rnd() * 0.2; P.push([cx + Math.cos(t) * rx * j, cy + Math.sin(t) * ry * j]); }
  g.save(); g.strokeStyle = SHU; g.lineWidth = 13; g.lineCap = 'round'; g.setLineDash([0.1, 30]); g.beginPath();
  for (let k = 0; k <= 8; k++) { const a = P[k % 8], b = P[(k + 1) % 8], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (k === 0) g.moveTo(m[0], m[1]); else g.quadraticCurveTo(a[0], a[1], m[0], m[1]); }
  g.stroke(); g.restore();
  const pin = (x, y, r, col) => { g.save(); g.translate(x, y - r * 1.9); g.beginPath(); g.moveTo(0, r * 1.9); g.bezierCurveTo(-r * 0.35, r * 1.2, -r, r * 0.6, -r, 0); g.arc(0, 0, r, Math.PI, 0); g.bezierCurveTo(r, r * 0.6, r * 0.35, r * 1.2, 0, r * 1.9); g.closePath(); g.fillStyle = col; g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); g.beginPath(); g.arc(0, 0, r * 0.4, 0, Math.PI * 2); g.fillStyle = '#FFFFFF'; g.fill(); g.lineWidth = 3; g.stroke(); g.restore(); };
  const PC = ['#2F9BFF', '#3FAE6A', '#FF6FA5', SHU];
  P.forEach((p, k) => { if (Math.hypot(p[0] - 210, p[1] - 205) < 170 || p[1] > by - 10) return; const m = [(p[0] + P[(k + 1) % 8][0]) / 2, (p[1] + P[(k + 1) % 8][1]) / 2]; if (k % 2 === 0) pin(m[0], m[1] + 8, 30, PC[(k / 2) % PC.length]); });
  // スタンプ：名前の代わりの帯（12/12 ぶっくまさん「アイコンの中に文字がないから？」＝名前を出したカードは帯の文字がいちばん大きな飾り）
  // 帯の文字：「今日、◯つ目の / 本屋」「今日、◯つ目の / 図書館」（12/12 ぶっくまさん。その日に行った同じ種類の場所〈お店で押したもの〉の何番目か。あとからシェアしたときは「この日、」）
  const isLib = (s) => s && s.t === 'l';
  const near = S.visits.filter((v) => v.near && !v.trial); const mine = near.filter((v) => v.s === st.i); const lastV = mine[mine.length - 1];
  const day = lastV ? lastV.d : todayISO(); const upto = lastV ? lastV.t : Infinity;
  const seen = new Set(); near.filter((v) => v.d === day && v.t <= upto).forEach((v) => { const s2 = BYID.get(v.s); if (s2 && isLib(s2) === isLib(st)) seen.add(v.s); }); seen.add(st.i);
  const HL = [`${day === todayISO() ? '今日' : 'この日'}、${seen.size}つ目の`, isLib(st) ? '図書館' : '本屋'];
  try { const im = await stampPic(st, 440, { rank: reg.rank, ev: opts.ev || null, photo: '', lines: HL }); g.save(); g.translate(cx, cy); g.rotate(-0.06); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 28; g.shadowOffsetY = 8; g.drawImage(im, -220, -220, 440, 440); g.restore(); } catch (e) {}
  // 「〇個目」の札
  const n = Object.keys(S.stamps).length;
  g.save(); g.translate(210, 205); g.rotate(-0.14);
  g.fillStyle = INK; g.beginPath(); g.arc(6, 8, 96, 0, Math.PI * 2); g.fill();
  g.fillStyle = ink.main === '#FFD447' ? '#FFFFFF' : '#FFD447'; g.beginPath(); g.arc(0, 0, 96, 0, Math.PI * 2); g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); // 黄色のスタンプのときは白い札
  g.textAlign = 'center'; g.fillStyle = INK; g.font = `bold 26px ${BODY}`; g.fillText('スタンプ', 0, -38);
  g.font = `${n >= 100 ? 62 : 76}px ${DISP}`; g.fillText(String(n), 0, 34); g.font = `bold 26px ${BODY}`; g.fillText('個目', 0, 70);
  g.restore();
  // これまでのスタンプ（新しい順・名前の帯なし。いま押した店はのぞく）
  const ids = Object.keys(S.stamps).filter((id) => id !== st.i && BYID.has(id)).sort((a, b) => String((S.stamps[b] || {}).d || '').localeCompare(String((S.stamps[a] || {}).d || ''))).slice(0, 6);
  const bx = X + 30, bw = S2 - 60;
  g.fillStyle = 'rgba(255,255,255,.92)'; rrect(g, bx, by, bw, bh, 26); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  g.textAlign = 'left'; g.fillStyle = INK; g.font = `26px ${DISP}`;
  if (!ids.length) { g.textAlign = 'center'; g.font = `44px ${DISP}`; g.fillText('はじめての1こ！', cx, by + 92); g.fillStyle = INK2; g.font = `28px ${BODY}`; g.fillText('ここから、本屋さんめぐりの旅が始まります', cx, by + 146); }
  else {
    g.fillText('これまでのスタンプ', bx + 28, by + 44);
    const sz = 112, gap = (bw - 56 - sz * 6) / 5;
    for (let i = 0; i < ids.length; i++) {
      const s2 = BYID.get(ids[i]);
      try { const im = await stampPic(s2, sz, Object.assign({ rank: regularInfo(s2.i).rank }, HIDE)); g.save(); g.translate(bx + 28 + i * (sz + gap) + sz / 2, by + 122); g.rotate(((i % 3) - 1) * 0.06); g.drawImage(im, -sz / 2, -sz / 2, sz, sz); g.restore(); } catch (e) {}
    }
    const more = Object.keys(S.stamps).length - 1 - ids.length;
    if (more > 0) { g.textAlign = 'right'; g.fillStyle = INK2; g.font = `24px ${BODY}`; g.fillText(`ほか ${more}こ`, bx + bw - 28, by + 44); }
  }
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
  let mapDrawn = false; const mc = opts.hide ? null : await snapshotAt(st.lo, st.la);
  if (mc) { try { const side = Math.min(mc.width, mc.height), sh = side * AH / (W - 120); g.save(); rrect(g, 60, 60, W - 120, AH, 36); g.clip(); g.drawImage(mc, (mc.width - side) / 2, (mc.height - sh) / 2, side, sh, 60, 60, W - 120, AH); g.restore(); mapDrawn = true; } catch (e) { mapDrawn = false; } }
  if (!mapDrawn && opts.hide) await hiddenArt(g, W, AH, st, reg, ink, opts); // 名前を隠すとき：地図の代わりの絵（12/12「殺風景」→ 本物ではない町の地図・めぐった道・〇個目の札・これまでのスタンプ）
  else if (!mapDrawn) { g.fillStyle = '#FBEFD6'; rrect(g, 60, 60, W - 120, AH, 36); g.fill(); }
  g.strokeStyle = LINE; g.lineWidth = 4; rrect(g, 60, 60, W - 120, AH, 36); g.stroke();
  if (!opts.hide) { try { const im = await stampPic(st, 380, { rank: reg.rank, ev: opts.ev || null }); g.save(); g.translate(W - 60 - 200, 60 + AH - 200); g.rotate(-0.1); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 28; g.shadowOffsetY = 8; g.drawImage(im, -190, -190, 380, 380); g.restore(); } catch (e) {} }
  // 常連度の帯：絵の右上に重ねる（前は下の字の並びに入れていて、2行の店名のときに下の行と重なっていた）
  if (opts.regular || reg.rank >= 2) { g.font = `28px ${DISP}`; const rt = `常連度：${reg.name}　来店 ${reg.days}日`, rw = g.measureText(rt).width + 48, rx = W - 60 - 24 - rw; g.fillStyle = ink.main; rrect(g, rx, 84, rw, 54, 27); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.fillStyle = ink.main === '#2F9BFF' || ink.main === '#A86CFF' ? '#FFFFFF' : INK; g.textAlign = 'left'; g.fillText(rt, rx + 24, 121); }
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
  const ic = invCode();
  if (c.why) { g.font = `24px ${BODY}`; g.fillStyle = INK; wrap(g, c.why, W - 140).slice(0, 4).forEach((l) => { if (ic && y > H - 170) return; g.fillText(l, W / 2, y); y += 34; }); }
  g.save(); g.translate(W - 110, ic ? H - 190 : H - 120); g.rotate(-0.15); g.fillStyle = SHU; rrect(g, -56, -56, 112, 112, 26); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); g.fillStyle = INK; g.font = `34px ${DISP}`; g.fillText('出会', 0, 12); g.restore();
  if (ic) invFooter(g, W, H, { base: H - 48, mx: 48, logo: 22, small: 16, psmall: 16 }); else { g.textAlign = 'left'; g.fillStyle = SHU; g.font = `22px ${DISP}`; g.fillText('本めぐり', 48, H - 48); }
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
