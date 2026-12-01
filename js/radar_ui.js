// ちかく（view-radar）：近い店・書店員さんの1冊・行きたい店・ピンの色の見方
import { RANGE_M, TRIAL_ON, MAP_CREDIT } from './config.js?v=0.39.6';
import { $, esc, fmtDist, arrowOf, bearing, icon, $$, dist, prefOf, stars } from './util.js?v=0.39.6';
import { hasPos, POS } from './position.js?v=0.39.6';
import { STORES, bookTitle, pickOpen, isFeat, rarityOf } from './data.js?v=0.39.6';
import * as MAP from './map.js?v=0.39.6';
import * as G from './game.js?v=0.39.6';
import * as J from './journey.js?v=0.39.6';
import { dirLink, stopLinks, switchView, emptyBox } from './ui.js?v=0.39.6';
import { openSheet, locate, setTrialUI, warp, NEAR, startAdd } from './map_ui.js?v=0.39.6';
import { hasCard, liveEvents, narrow } from './events.js?v=0.39.6';
import { S } from './state.js?v=0.39.6';
import { GENRES, picUrl, postAge } from './shops.js?v=0.39.6';

// ---------- ちかく：行きたい店（近い順） ----------
export function renderRadarWants() {
  const el = $('#radar-wants'); if (!el) return;
  let base; if (hasPos()) base = { lat: POS.lat, lon: POS.lon, lbl: 'ここから' }; else { const c = MAP.center(); base = { lat: c.lat, lon: c.lng, lbl: '地図の真ん中から' }; }
  const list = J.wantsSorted(base.lat, base.lon);
  el.innerHTML = `<h3>行きたい店 ${list.length}店（近い順）</h3>` + (list.length ? `<div class="list">${list.slice(0, 40).map(({ st, d }) => `<div class="item" data-id="${esc(st.i)}"><div class="main"><div class="name">${esc(st.n)}</div><div class="sub">${base.lbl} ${fmtDist(d)}${hasPos() && d < 5000 ? ' ' + arrowOf(bearing(base.lat, base.lon, st.la, st.lo)) : ''}</div></div>${dirLink(st)}</div>`).join('')}</div>` : `<div class="empty">${icon('heart')}<div>店のページの「行きたい」を押すか、設定から Googleマップの★を読み込むと、ここに近い順で並びます。</div></div>`);
  stopLinks(el); $$('#radar-wants .item[data-id]').forEach((it) => it.addEventListener('click', () => openSheet(it.dataset.id)));
}
// ---------- ちかく（view-radar） ----------
const LEGEND = [['#FF6A48', '本屋'], ['#B9794A', '古書店'], ['#1B1B1B', '秘境の本屋'], ['#2F9BFF', '図書館'], ['#4FC07A', 'スタンプ済み'], ['#FFD447', '射程内（光の輪）']];
function renderLegend() {
  const el = $('#radar-legend'); if (!el) return; const ev = liveEvents().find(narrow); // 開催中のイベントの参加店の札（v0.18.1）
  el.innerHTML = '<span class="lg-t">ピンの色</span>' + LEGEND.map(([c, t]) => `<span class="lg"><i style="background:${c}"></i>${t}</span>`).join('') + '<span class="lg"><b class="lg-ring"></b>参加店（朱の二重丸）</span>' + (ev ? `<span class="lg"><b class="lg-tag" style="--evc:${esc(ev.frame.color)}">${esc(ev.frame.label || 'イベント')}</b>イベントの参加店</span>` : '');
}
// 書店員さんの1冊（v0.11）：近い順に3店。「すべて見る」で全部。いまは見本だけのときもある
// v0.26.0：サーバーの1冊は、来る前はヒント（「行くとわかります」）。開いた1冊は書名と「出会った」。いまのフェアも近い順に（写真つき）
let picksAll = false, fairsAll = false;
const baseOf = () => { if (hasPos()) return { lat: POS.lat, lon: POS.lon, lbl: 'ここから' }; const c = MAP.center(); return { lat: c.lat, lon: c.lng, lbl: '地図の真ん中から' }; };
function renderPicks() {
  const el = $('#radar-picks'); if (!el) return;
  const all = STORES.filter((s) => s.rec); if (!all.length) { el.innerHTML = ''; return; }
  const base = baseOf();
  const real = all.filter((s) => !s.demo).length; const met = Object.keys(S.picks || {}).length;
  const sorted = (real ? all.filter((s) => !s.demo) : all).map((s) => ({ s, d: dist(base.lat, base.lon, s.la, s.lo) })).sort((a, b) => a.d - b.d); // 本物の1冊が入ったら、見本は出さない
  const show = picksAll ? sorted : sorted.slice(0, 3);
  const row = ({ s, d }) => {
    const seen = s.rec.srv && S.picks && S.picks[s.i] && S.picks[s.i].v === s.rec.v ? S.picks[s.i] : null; const g = s.rec.srv ? GENRES[s.rec.genre] || '' : '';
    const name = s.rec.srv ? (seen ? esc(bookTitle(seen.title)) : `「${esc(s.rec.hint)}」`) : esc(bookTitle(s.rec.title));
    const tag = (s.rec.srv ? (seen ? '<span class="badge shu">出会った</span>' : '<span class="badge">行くとわかります</span>') : pickOpen(s) && hasCard(s) ? '<span class="badge shu">カードを見た</span>' : '') + (s.part && s.part.isNew ? '<span class="badge new">新しく届いた</span>' : '');
    return `<div class="item" data-id="${esc(s.i)}"><div class="main"><div class="name${s.rec.srv && !seen ? ' hint' : ''}">${name}</div><div class="sub">${esc(s.n)}${g ? '・' + esc(g) : s.rec.srv ? '' : '・' + esc(s.rec.who)}　${base.lbl} ${fmtDist(d)}　${tag}</div></div></div>`;
  };
  el.innerHTML = `<h3>書店員さんの1冊 <span class="muted small">${real ? `全国 ${real}店${met ? `・出会った ${met}店` : ''}` : 'いまは見本だけ'}</span></h3><div class="list">${show.map(row).join('')}</div>${sorted.length > 3 ? `<button class="linkish" id="pk-more">${picksAll ? '近い3店だけにする' : `すべて見る（${sorted.length}店）`}</button>` : ''}`;
  $$('#radar-picks .item').forEach((x) => x.addEventListener('click', () => openSheet(x.dataset.id)));
  if ($('#pk-more')) $('#pk-more').onclick = () => { picksAll = !picksAll; renderPicks(); };
}
// 参加店（v0.27.0）：新しい中身のある店を、いちばん上に。「新しく届いた」（7日以内）を先に、あとは近い順
let partsAll = false;
function renderParts() {
  const el = $('#radar-part'); if (!el) return;
  const all = STORES.filter((s) => s.part && s.part.fresh); if (!all.length) { el.innerHTML = ''; return; }
  const base = baseOf();
  const sorted = all.map((s) => ({ s, d: dist(base.lat, base.lon, s.la, s.lo) })).sort((a, b) => (b.s.part.isNew - a.s.part.isNew) || a.d - b.d);
  const show = partsAll ? sorted : sorted.slice(0, 3);
  const has = (s) => [s.shop.pick && '1冊', s.shop.fairs && 'フェア', s.shop.shelf && '売場の写真', s.shop.stamp && 'スタンプ', s.shop.sns && '発信'].filter(Boolean).join('・');
  el.innerHTML = `<h3>参加店 <span class="muted small">全国 ${all.length}店・お店から届いた中身があります</span></h3><div class="list">${show.map(({ s, d }) => `<div class="item part-item" data-id="${esc(s.i)}"><div class="main"><div class="name">${esc(s.n)}${s.part.isNew ? ' <span class="badge new">新しく届いた</span>' : ''}</div><div class="sub">${esc(has(s))}　${base.lbl} ${fmtDist(d)}</div></div></div>`).join('')}</div>${sorted.length > 3 ? `<button class="linkish" id="part-more">${partsAll ? '3店だけにする' : `すべて見る（${sorted.length}店）`}</button>` : ''}`;
  $$('#radar-part .item').forEach((x) => x.addEventListener('click', () => openSheet(x.dataset.id)));
  if ($('#part-more')) $('#part-more').onclick = () => { partsAll = !partsAll; renderParts(); };
}
function renderFairs() {
  const el = $('#radar-fairs'); if (!el) return;
  const list = []; const base = baseOf();
  for (const s of STORES) for (const f of (s.shop && s.shop.fairs) || []) list.push({ s, f, d: dist(base.lat, base.lon, s.la, s.lo) });
  if (!list.length) { el.innerHTML = ''; return; }
  list.sort((a, b) => a.d - b.d); const show = fairsAll ? list : list.slice(0, 3);
  const md = (x) => (x ? `${Number(x.slice(5, 7))}/${Number(x.slice(8, 10))}` : '');
  el.innerHTML = `<h3>いま行くと出会えるもの <span class="muted small">全国 ${list.length}</span></h3><div class="list">${show.map(({ s, f, d }) => `<div class="item fair-item${postAge(f) && postAge(f).old ? ' old' : ''}" data-id="${esc(s.i)}">${!f.pics.length && f.x ? '<span class="fair-th xth" aria-hidden="true">𝕏</span>' : ''}${f.pics.length ? `<img class="fair-th" src="${esc(picUrl(f.pics[0]))}" alt="" loading="lazy">` : ''}<div class="main"><div class="name">${esc(f.name)}</div><div class="sub">${esc(s.n)}${postAge(f) ? '・' + postAge(f).text : f.to ? '・' + md(f.to) + 'まで' : ''}　${base.lbl} ${fmtDist(d)}</div></div></div>`).join('')}</div>${list.length > 3 ? `<button class="linkish" id="fair-more">${fairsAll ? '近い3つだけにする' : `すべて見る（${list.length}）`}</button>` : ''}`;
  $$('#radar-fairs .item').forEach((x) => x.addEventListener('click', () => openSheet(x.dataset.id)));
  if ($('#fair-more')) $('#fair-more').onclick = () => { fairsAll = !fairsAll; renderFairs(); };
}
// 地図にない本屋（11/27 テスターさんの声「神保町は新刊書店、古書店、ブックカフェ、図書館とすごいことになる」）：近くの店の一覧のいちばん下に
function renderAdd() {
  const el = $('#radar-add'); if (!el) return;
  el.innerHTML = `<div class="status-card radar-add"><b>この近くに、地図にない本屋がありますか？</b><div class="muted small" style="margin:4px 0">新刊・古書・ブックカフェ・図書館、どれでも。運営が確かめてから、みんなの地図に載せます。</div><div class="rp-reward">${icon('flag')}<span>地図に載ったら <b>+${MAP_CREDIT.add}ページ</b>と称号「開拓者」</span></div><button class="btn primary wide" id="rd-add">${icon('add')}地図にない本屋を知らせる</button></div>`;
  $('#rd-add').onclick = () => startAdd();
}
export function renderRadar() {
  renderLegend(); renderRadarWants(); renderParts(); renderPicks(); renderFairs(); renderAdd();
  const st = $('#radar-status'), list = $('#radar-list');
  if (!hasPos()) { st.className = 'status-card'; st.innerHTML = `現在地がまだありません。<div class="actions"><button class="btn primary" id="rd-loc">${icon('locate')}現在地を追う</button>${TRIAL_ON ? `<button class="btn" id="rd-trial">${icon('foot')}お試し歩き</button>` : ''}</div>`; $('#rd-loc').onclick = () => { switchView('map'); locate(); }; if ($('#rd-trial')) $('#rd-trial').onclick = () => { switchView('map'); setTrialUI(true); warp(); }; list.innerHTML = ''; return; }
  st.className = 'status-card gold'; st.innerHTML = `${POS.fake ? '<span class="badge feat">お試し</span>' : '<span class="badge ao">追跡中</span>'} 射程内 <b>${NEAR.inRange.size}</b>店　<span class="muted small">${POS.acc ? `誤差 約${Math.round(POS.acc)}m　` : ''}店から${RANGE_M}m以内でスタンプが押せます</span>`;
  list.innerHTML = NEAR.list.map(({ s, d }) => `<div class="item ${d <= RANGE_M ? 'in' : ''}" data-id="${esc(s.i)}"><div class="main"><div class="name">${G.hasStamp(s.i) ? icon('check') + ' ' : ''}${isFeat(s.i) ? '<span class="crown">👑</span> ' : ''}${esc(s.n)}${s.part && s.part.fresh ? ' <span class="badge part">参加店</span>' : ''}${s.u ? ` <span class="badge">${s.ub ? '新刊・古書' : '古書店'}</span>` : ''}${s.bc ? ' <span class="badge">ブックカフェ</span>' : ''}${s.t === 'l' ? ' <span class="badge lib">図書館</span>' : ''}</div><div class="sub">${esc(s.a || prefOf(s))}　<span class="stars">${stars(rarityOf(s))}</span></div></div><div class="dist">${d <= RANGE_M ? '射程内' : fmtDist(d)}<br>${arrowOf(bearing(POS.lat, POS.lon, s.la, s.lo))}</div></div>`).join('') || emptyBox('radar', '3kmの中に店がありません。');
  $$('#radar-list .item').forEach((el) => el.addEventListener('click', () => openSheet(el.dataset.id)));
}
