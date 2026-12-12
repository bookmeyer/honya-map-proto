// スタンプを押す：チェックイン → スタンプの画面（道中のまとめ・読書）→ シェア・紙ふぶき
import { PG, WALK } from './config.js?v=1.2.0';
import { weekKey, stars, esc, $, fmtDist, icon, $$, emit, fmtMin, prefOf } from './util.js?v=1.2.0';
import { S } from './state.js?v=1.2.0';
import { sfx, haptic } from './audio.js?v=1.2.0';
import { POS } from './position.js?v=1.2.0';
import { isFeat, placeWord, rarityOf, pickOpen, BYID, stampSVG, rarityText, stampInk } from './data.js?v=1.2.0';
import { ensureStampData } from './shops.js?v=1.2.0';
import * as G from './game.js?v=1.2.0';
import * as E from './events.js?v=1.2.0';
import { stampImage, shareBlob } from './share.js?v=1.2.0';
import * as J from './journey.js?v=1.2.0';
import * as R from './reading.js?v=1.2.0';
import { openModal, closeModal, closeSheet, refreshHud, toast } from './ui.js?v=1.2.0';
import { applyMapStates, openSheet } from './map_ui.js?v=1.2.0';
import { startCard } from './card_ui.js?v=1.2.0';
import * as SK from './sharekit.js?v=1.2.0'; // シェアの1タップ・店名を隠す（v1.2.0）
import * as INV from './invite.js?v=1.2.0'; // 旅立ちの枠・誘う1行（v1.2.0）
import { openPrefCard } from './cards_ui.js?v=1.2.0'; // 新しい県で押したときの日本地図のカード（v1.2.0）

// ---------- チェックイン → スタンプ ----------
export function startCheckin(st, near) {
  const stamped = G.hasStamp(st.i); const feat = isFeat(st.i); const featGot = (S.featDone[weekKey()] || []).includes(st.i);
  const note = near ? (stamped ? `この${placeWord(st)}のスタンプはもう持っています。もう一度押すと少しページが増え、常連度が上がります。` : `射程内です。この${placeWord(st)}だけのスタンプ（${stars(rarityOf(st))}）が押せます。${feat && !featGot ? ` 今週の推し店なので +${PG.feat}ページ。` : ''}`) : '店から離れています（位置がないか、射程の外）。「来た記録」として自己申告で残します。スタンプは押せません。';
  openModal(`<h2>${esc(st.n)}</h2><div class="status-card ${near ? 'shu' : 'sumi'}">${esc(note)}</div>
    <div class="field"><label for="ci-memo">一言メモ（任意・100字まで）</label><textarea id="ci-memo" maxlength="100" placeholder="例：文庫の棚が広い。店員さんの手書きPOPがよかった"></textarea></div>
    <div class="note">位置（座標）は送りません。送るのは、この店の番号と日時など（名前のない、ランダムな番号といっしょに）。</div>
    <div class="actions"><button class="btn primary" id="ci-save">${near ? 'スタンプを押す' : '記録だけ残す'}</button><button class="btn ghost" id="ci-cancel">やめる</button></div>`);
  $('#ci-cancel').onclick = closeModal;
  $('#ci-save').onclick = () => { const pkBefore = pickOpen(st); const volBefore = G.volume(); const prefNew = near && !POS.fake && !G.hasStamp(st.i) && !Object.keys(S.stamps).some((id) => { const s2 = BYID.get(id); return s2 && prefOf(s2) === prefOf(st); }); /* 新しい県（v1.2.0） */ const seg = J.arrive(st, { near, trial: POS.fake }); /* 前の店からの道のり・読書（v0.14）。スタンプの記録より先に */ const res = G.checkin(st, { near, memo: $('#ci-memo').value.trim(), trial: POS.fake }); res.sato = near && !POS.fake ? R.satoAt(st.i) : []; ensureStampData(st); /* 本の里帰り（v0.24.0）：読み終えた本と出会った店で押した */ res.lv.before = Math.min(res.lv.before, volBefore); const evr = E.onCheckin(st, { near, trial: POS.fake }); INV.onStamp(st, evr, { near, trial: POS.fake }); /* 合言葉で始めた人の最初のスタンプに「旅立ち」の枠（v1.2.0） */ res.prefNew = prefNew; const evPg = evr.bonus.reduce((t, b) => t + b.pg, 0); if (evPg) res.lv.after = G.addPages(evPg).after; /* イベントの参加店で押したページ（v0.17.3） */ closeModal(); closeSheet(); applyMapStates(); refreshHud(); showCapture(st, res, near, evr, seg); if (E.hasCard(st) && !pkBefore && pickOpen(st)) toast('📖 書店員さんの手書きのカードが見られるようになりました（店のページ）', 'ok'); };
}
// 道中のまとめ（v0.14）：前の店からの距離・歩いたページ・読書・あいだにあった本屋
function segHTML(st, g) {
  if (!g) return ''; const rows = [];
  if (g.from) { const pg = Math.floor((g.walked || 0) / WALK.pageM); rows.push(`<div class="ts-h">前の店（${esc(g.fn)}）から ${fmtDist(g.m)}</div>`); if (pg) rows.push(`<div>歩いたページ <b>+${pg}</b>${g.add >= WALK.pageM ? '<span class="muted small">（閉じていた分は、まっすぐの距離で）</span>' : ''}</div>`); }
  for (const r of g.reads || []) { const mv = r.pl && r.pl.k === 'move'; rows.push(`<div class="ts-read" data-r="${esc(r.id)}"><div>📖 ${mv ? '移動読書' : '読書'}${r.title ? `『${esc(r.title)}』` : ''} ${fmtMin(r.min)} <b class="nw">+${r.pg}ページ</b>${r.pl ? `<span class="muted small">（${esc(mv ? fmtDist(r.pl.m) : R.placeText(r.pl))}）</span>` : ''}</div>${r.id === g.autoId ? '<div class="muted small">「しおりをはさむ」が押されていなかったので、ここまでの時間にしました</div><button class="linkish" data-undo="1">読んでいなかったときは、ここを押す</button>' : ''}</div>`); } // 前の店からあとの読書（v0.14.4）。1km以上動いたら「移動読書」（v0.24.0）
  const a = g.from ? BYID.get(g.from) : null; const btw = a ? J.betweenStores(a, st).filter((s) => !G.hasStamp(s.i)).slice(0, 3) : [];
  if (btw.length) rows.push(`<div class="ts-btw"><div class="muted small">あいだにあった本屋（まっすぐの線のそば）</div>${btw.map((s) => `<div class="b"><span>${esc(s.n)}</span><button class="btn" data-want="${esc(s.i)}">${S.wants.includes(s.i) ? '行きたい ✓' : '行きたい'}</button></div>`).join('')}</div>`);
  return rows.length ? `<div class="trip-sum">${rows.join('')}</div>` : '';
}
export function showCapture(st, res, near, evr = { frames: [], titles: [], progress: [], bonus: [] }, seg = null) {
  const { gain, isNew, lv, rewards, r, regUp } = res; const fr = evr.frames[0] || null; const sato = res.sato || [];
  // 本の里帰り（v0.24.0）：スタンプにしおりの印「里帰り」・称号の札・どの本か。ページのおまけはない
  const rib = sato.length ? `<svg class="sato-rib" viewBox="0 0 64 118" aria-hidden="true"><path d="M6 2h52v110l-26-20-26 20z" fill="#FF7AB6" stroke="#1B1B1B" stroke-width="3" stroke-linejoin="round"/><circle cx="32" cy="16" r="5" fill="#fff" stroke="#1B1B1B" stroke-width="2.5"/>${['里', '帰', 'り'].map((c, i) => `<text x="32" y="${42 + i * 21}" text-anchor="middle" font-size="17" font-family="'Mochiy Pop P One','Zen Maru Gothic',sans-serif" fill="#1B1B1B">${c}</text>`).join('')}</svg>` : '';
  const satoHTML = sato.length ? `<div class="lvup">🔖 里帰りのスタンプ（${R.satoCount()}冊目）</div><div class="trip-sum sato-sum">${sato.map((b) => { const t = R.bookTrip(b.id); return `<div>『${esc(b.title)}』を読み終えて、出会った店へ。</div><div class="muted small">${esc([b.dm ? `出会ってから${Math.round((Date.parse(b.sato) - Date.parse(b.dm)) / 864e5)}日` : '', R.tripCountText(t)].filter(Boolean).join('・'))}</div>`; }).join('')}</div>` : '';
  if (near) { sfx.stamp(); haptic([30, 30, 90]); if (isNew && r === 3) setTimeout(() => sfx.rare(), 250); } if (lv.after > lv.before) setTimeout(() => sfx.levelup(), 500); if (regUp) setTimeout(() => sfx.regular(), lv.after > lv.before ? 1500 : 800);
  $('#capture-box').innerHTML = `<div class="big">${stampSVG(st, near, 250, { rank: G.regularInfo(st.i).rank, ev: fr })}${rib}</div>
    <h2>${near ? (isNew ? `${esc(st.n)}のスタンプを押した！` : sato.length ? `${esc(st.n)}に、里帰り` : `${esc(st.n)}に、また来た`) : `${esc(st.n)}に来た（記録だけ）`}</h2>
    <div class="stars">${near ? stars(r) + ' ' + esc(rarityText(st)) : ''}</div>
    <div class="gain">+${gain}ページ</div>${(evr.bonus || []).map((b) => `<div class="evline" style="--evc:${esc(b.color)}">${esc(b.ev)}　+${b.pg}ページ（${b.n}店目）</div>`).join('')}
    ${fr ? `<div class="evline" style="--evc:${esc(fr.color)}">${esc(fr.ev)}の${fr.label ? `「${esc(fr.label)}」の` : ''}枠が付いた</div>` : ''}${evr.progress.map((p) => `<div class="lvup">${esc(p.name)}　${Math.min(p.n, p.goal)}/${p.goal}軒</div>`).join('')}${evr.titles.map((t) => `<div class="lvup">🏅 記念の称号「${esc(t)}」</div>`).join('')}
    ${satoHTML}${lv.after > lv.before ? `<div class="lvup">📖 第${lv.after}巻に入った！</div>` : ''}${rewards.map((x) => `<div class="lvup">${esc(x)}</div>`).join('')}${segHTML(st, seg)}
    <div class="actions" style="margin-top:18px"><button class="btn primary wide" id="cp-card">${icon('barcode')}この${placeWord(st)}で本と出会った</button><div class="muted small" style="grid-column:1/-1;width:100%;text-align:center">買った本の裏のバーコードを読むと +${PG.card}ページ〜</div>${near && !POS.fake && !st.demo && !R.activeTrip() ? `<button class="btn wide" id="cp-read">📖 ここから読む</button><div class="muted small" style="width:100%;text-align:center">読んだ時間だけページが増えます（1分で1ページ）</div>` : ''}${near ? `<div class="cp-share">${SK.rowHTML()}${res.prefNew ? `<button class="btn wide" id="cp-japan">🗾 新しい県！ 日本地図のカード</button>` : ''}${INV.nudgeHTML()}</div>` : ''}<button class="btn ghost wide" id="cp-close">閉じる</button></div>`;
  $('#capture').hidden = false; $$('#capture .burst, #capture .confetti').forEach((el) => el.remove());
  if (near) { const bb = document.createElement('div'); bb.className = 'burst'; $('#capture').prepend(bb); if (isNew || regUp || lv.after > lv.before || evr.titles.length) confetti($('#capture'), [stampInk(st).main, '#FFD447', '#FFFFFF', '#2F9BFF', '#4FC07A']); }
  $('#cp-close').onclick = () => { $('#capture').hidden = true; openSheet(st.i, true); };
  $('#cp-card').onclick = () => { $('#capture').hidden = true; startCard(st); };
  if (near) { SK.bindRow($('#capture'), { kind: 'stamp', text: () => stampText(st, isNew), card: { make: () => stampImage(st, { ev: E.storeFrame(st.i), tags: tagsOf(st), hide: SK.hidden() }), filename: `honya-${st.i}.png`, title: 'スタンプのカード' } }); /* シェアは1つ（画像と文面をいっしょに。12/12） */ INV.bindNudge($('#capture')); if ($('#cp-japan')) $('#cp-japan').onclick = () => openPrefCard(); } // v1.2.0：できあがった文面を1タップで（画像はおまけ）
  if ($('#cp-read')) $('#cp-read').onclick = () => { $('#capture').hidden = true; emit('read-start', {}); };
  $$('#capture .ts-read [data-undo]').forEach((b) => { b.onclick = () => { const box = b.closest('.ts-read'); if (R.undoRead(box.dataset.r)) { box.textContent = '📖 この読書は記録しませんでした'; refreshHud(); } }; });
  $$('#capture [data-want]').forEach((b) => { b.onclick = () => { const r2 = G.toggleWant(b.dataset.want); b.textContent = r2.on ? '行きたい ✓' : '行きたい'; applyMapStates(); r2.rewards.forEach((x) => toast(x, 'ok')); }; });
}
// スタンプの文面（v1.2.0）：店名（隠せる）・通算の数・#本めぐり（イベントのハッシュタグも）。合言葉とリンクは sharekit が足す
const tagsOf = (st) => { const fr = E.storeFrame(st.i); return [...new Set(['#本めぐり', ...String((fr && fr.hashtag) || '').split(/\s+/).filter(Boolean)])].join(' '); };
export function stampText(st, isNew = true) { const n = Object.keys(S.stamps).length, place = SK.placeName(st); return isNew ? `${place}で${SK.hidden() ? '' : '今日の'}スタンプ。通算${n}個目になりました ${tagsOf(st)}` : `${place}に、また来ました。スタンプは通算${n}個 ${tagsOf(st)}`; }
export function openStampCard(st, opts = {}) { const fr = E.storeFrame(st.i); SK.openCard({ kind: opts.regular ? 'regular' : 'stamp', title: opts.regular ? '常連度のカード' : 'スタンプのカード', filename: `honya-${st.i}.png`, make: () => stampImage(st, Object.assign({ ev: fr, tags: tagsOf(st), hide: SK.hidden() }, opts)), text: () => (opts.regular ? `${SK.placeName(st)}の常連度は「${G.regularInfo(st.i).name}」（来店${G.regularInfo(st.i).days}日） ${tagsOf(st)}` : stampText(st)) }); }
export async function shareStampUI(st, opts = {}) { openStampCard(st, opts); }
// ---------- 紙ふぶき（スタンプを押したときの演出） ----------
function confetti(host, colors) {
  const cv = document.createElement('canvas'); cv.className = 'confetti'; host.appendChild(cv);
  const dpr = Math.min(2, window.devicePixelRatio || 1); const W = host.clientWidth, H = host.clientHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const P = []; for (let i = 0; i < 110; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, sp = 5 + Math.random() * 9; P.push({ x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, s: 5 + Math.random() * 6, c: colors[i % colors.length], r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35, k: Math.random() < 0.4 ? 1 : 0 }); }
  let t0 = null;
  const loop = (t) => { if (t0 == null) t0 = t; const dt = (t - t0) / 1000; g.clearRect(0, 0, W, H); for (const p of P) { p.vy += 0.22; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.globalAlpha = Math.max(0, Math.min(1, 2.2 - dt)); if (p.k) { g.beginPath(); g.arc(0, 0, p.s / 2, 0, Math.PI * 2); g.fill(); } else g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); } if (dt < 2.3 && cv.isConnected) requestAnimationFrame(loop); else cv.remove(); };
  requestAnimationFrame(loop);
}
