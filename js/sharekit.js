// シェアの1タップ（できあがったポスト文）・カードの「保存」「シェア」・「お店の名前を隠す」（v1.2.0・12/12 依頼文 ①②）
//  - 文面には、店名（隠せる）・通算の数字・#本めぐり・自分の合言葉と招待リンク（外せる。はじめはオン）
//  - 外向けの文面に「ページが2倍」とは書かない（「7日間の特典つき」とだけ）
//  - 時刻は入れない。書店員さんの1冊の書名は、カードにも文面にも入れない
//  - 合言葉がまだ無い・サーバーにつながらないときは、合言葉とリンクを抜いた文面で動く（保険）
//  - シェアのボタンが押された数だけ、サーバーに匿名で1つ数える（カードの種類だけ・invite.js の countShare）
import { esc, $, $$, icon } from './util.js?v=1.2.0';
import { S, save } from './state.js?v=1.2.0';
import { openModal, closeModal, toast } from './ui.js?v=1.2.0';
import * as INV from './invite.js?v=1.2.0';
import { shareBlob } from './share.js?v=1.2.0';
import * as G from './game.js?v=1.2.0';

export const hidden = () => S.settings.hideShop === 1;
// 店の名前（隠すときは「今日の本屋さん」「今日の図書館」）
export const placeName = (st) => (hidden() ? (st && st.t === 'l' ? '今日の図書館' : '今日の本屋さん') : (st && st.n) || '');
// 前の日に出会った店（本のカード・1冊の旅）を隠すときは「ある本屋さん」「ある図書館」（12/12 ぶっくまさん「きかせます」）
export const someName = (st) => (st && st.t === 'l' ? 'ある図書館' : 'ある本屋さん');
// はじめての1回だけ、出すか隠すかを選ぶ（既定なし）。そのあとは前の選択を覚える
export function askHide(then) {
  if (S.settings.hideShop === 0 || S.settings.hideShop === 1) { then(); return; }
  openModal(`<h2>お店の名前を、出しますか？</h2>
    <p>シェアするカードと文面に、お店（本屋さん・図書館）の名前を出すかどうかを選んでください。</p>
    <p class="muted small">隠すと「今日の本屋さん」「今日の図書館」になり、日本地図のカードは数字だけになります。シェアの画面で、いつでも変えられます。</p>
    <div class="actions"><button class="btn primary wide" id="hs-show">名前を出す</button><button class="btn wide" id="hs-hide">名前を隠す</button></div>`);
  const pick = (v) => { S.settings.hideShop = v; save(); closeModal(); then(); };
  $('#hs-show').onclick = () => pick(0); $('#hs-hide').onclick = () => pick(1);
}
// 小さな切りかえ（保存・シェアの画面にいつも出す）
export function togglesHTML({ store = true, inv = true } = {}) {
  const p = [];
  if (store) p.push(`<label class="chk sw"><input type="checkbox" data-sw="hide"${hidden() ? ' checked' : ''}> お店の名前を隠す</label>`);
  if (inv && INV.myCode()) p.push(`<label class="chk sw"><input type="checkbox" data-sw="inv"${S.settings.shareInv !== 0 ? ' checked' : ''}> 合言葉とリンクを入れる</label>`);
  return p.length ? `<div class="share-sw">${p.join('')}</div>` : '';
}
export function bindToggles(root, onChange) {
  $$('[data-sw]', root).forEach((c) => { c.onchange = () => { if (c.dataset.sw === 'hide') S.settings.hideShop = c.checked ? 1 : 0; else S.settings.shareInv = c.checked ? 1 : 0; save(); if (onChange) onChange(c.dataset.sw); }; });
}
// 文面のおしまい（合言葉とリンク）
export const withTail = (text) => text + INV.tailText();
// 文面だけをシェア（スマホのシェアの画面）
export async function shareText(text, kind) {
  INV.countShare(kind);
  if (window.__meguriNative && window.__meguriNative.shareText) { if (await window.__meguriNative.shareText(text)) G.noteShare(kind, '', 'shared'); return; }
  if (navigator.share) { try { await navigator.share({ text }); G.noteShare(kind, '', 'shared'); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  await INV.copyNow(text, ''); G.noteShare(kind, '', 'copied');
}
export async function copyText(text, kind) { await INV.copyNow(text, kind); G.noteShare(kind, '', 'copied'); }
// 合言葉を先に用意しておく（文面に入れるため。待つのは少しだけ）
export function prepCode(ms = 2500) { return INV.myCode() || !INV.canSend() ? Promise.resolve(INV.myCode()) : Promise.race([INV.ensureCode(), new Promise((r) => setTimeout(() => r(''), ms))]); }

// ---------- スタンプを押した直後の画面などに置く「シェア」の並び ----------
// 12/12 ぶっくまさん「シェアだけでよくね？」：前は「シェア（文字だけ）」「文面をコピー」「画像も（カードの画面→そこでまたシェア）」の3つで、二段階に見えた
// → ボタンは「シェア」1つ。押すと、画像（カード）と文面をいっしょにスマホのシェアの画面へ。画像の保存も、そのシェアの画面から
// text：文面を返す関数。card：{ make（画像を作る）, filename, title }。なければ文面だけ
export function rowHTML({ store = true } = {}) {
  return `<div class="share-row"><div class="share-btns"><button class="btn primary wide" data-sh="share">${icon('share')}シェア</button></div>${togglesHTML({ store })}</div>`;
}
export function bindRow(root, { kind, text, card = null }) {
  const box = root.querySelector('.share-row'); if (!box) return;
  const btn = box.querySelector('[data-sh="share"]');
  // 画像は先に作っておく（押してから作ると、ブラウザ版ではシェアの画面が開けないことがあるため）。切りかえたら作り直す
  let cache = { k: '', p: null };
  const key = () => `${hidden() ? 1 : 0}|${S.settings.shareInv !== 0 ? 1 : 0}|${INV.myCode()}`;
  const build = () => { if (!card) return Promise.resolve(null); const k = key(); if (cache.k !== k) cache = { k, p: card.make().catch(() => null) }; return cache.p; };
  btn.onclick = () => askHide(async () => {
    await prepCode();
    if (!card) { shareText(withTail(text()), kind); return; }
    const lbl = btn.innerHTML; btn.disabled = true; btn.textContent = 'カードを作っています…';
    const blob = await build(); btn.disabled = false; btn.innerHTML = lbl;
    if (!blob) { shareText(withTail(text()), kind); return; } // 画像にできなかったときは、文面だけで
    const t = withTail(text()); INV.countShare(kind);
    const r = await shareBlob(blob, card.filename, card.title, t);
    if (r === 'cancel') return;
    G.noteShare(kind, '', r);
    if (r === 'saved') { try { await navigator.clipboard.writeText(t); toast('画像を保存して、文面をコピーしました', 'ok'); } catch (e) { toast('画像を保存しました', 'ok'); } }
    else toast('シェアしました', 'ok');
  });
  bindToggles(box, () => setTimeout(build, 50));
  const warm = () => { if (S.settings.hideShop === 0 || S.settings.hideShop === 1) setTimeout(build, 1200); }; // 名前を出すか決まっている人だけ（はじめての人は、選んでから作る）
  if (!INV.myCode() && INV.canSend()) prepCode(6000).then((c) => { if (c && !box.querySelector('[data-sw="inv"]')) { const t = togglesHTML(); const old = box.querySelector('.share-sw'); if (old) old.outerHTML = t; else box.insertAdjacentHTML('beforeend', t); bindToggles(box, () => setTimeout(build, 50)); } warm(); });
  else warm();
}

// ---------- カード（画像）の保存・シェアの画面 ----------
// make()：画像（Blob）を作る。text()：文面。extraHTML／bindExtra：カードごとの切りかえ（月のふり返りの「いちばん通った店」など）
export function openCard({ kind, title, make, text, filename, store = true, extraHTML = '', bindExtra = null, onClose = null, sid = '', onShared = null }) { // sid：記録に残す店の番号・onShared(r)：シェア・保存のあと（1冊の旅の回数など）
  askHide(async () => {
    openModal(`<h2>${esc(title)}</h2><div class="card-prev"><div class="muted small">画像を作っています…</div></div>${extraHTML}<div class="cs-sw">${togglesHTML({ store })}</div>
      <div class="share-text muted small"></div>
      <div class="actions"><button class="btn primary" id="cs-share">${icon('share')}シェア</button><button class="btn" id="cs-save">画像を保存</button><button class="btn" id="cs-copy">文面をコピー</button></div>
      <div class="actions"><button class="btn ghost wide" id="cs-close">閉じる</button></div>`);
    const root = $('#modal-box'); let blob = null, url = '', n = 0;
    const draw = async () => {
      const my = ++n; blob = null; const prev = root.querySelector('.card-prev'); if (!prev) return;
      prev.classList.add('busy');
      try { const b = await make(); if (my !== n || !root.querySelector('.card-prev')) return; blob = b; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); prev.innerHTML = `<img src="${url}" alt="${esc(title)}">`; } catch (e) { console.warn(e); prev.innerHTML = '<div class="muted small">画像にできませんでした</div>'; }
      prev.classList.remove('busy');
      const st = root.querySelector('.share-text'); if (st) st.textContent = withTail(text());
    };
    const ready = async () => { if (!blob) await draw(); return blob; };
    const close = () => { if (url) URL.revokeObjectURL(url); closeModal(); if (onClose) onClose(); };
    $('#cs-close').onclick = close;
    $('#cs-share').onclick = async () => { const b = await ready(); if (!b) return; INV.countShare(kind); const r = await shareBlob(b, filename, title, withTail(text())); if (r !== 'cancel') { G.noteShare(kind, sid, r); if (onShared) onShared(r); toast(r === 'saved' ? '画像を保存しました' : 'シェアしました', 'ok'); } };
    $('#cs-save').onclick = async () => { const b = await ready(); if (!b) return; INV.countShare(kind); const r = await shareBlob(b, filename, title, ''); if (r !== 'cancel') { G.noteShare(kind, sid, r); if (onShared) onShared(r); toast(r === 'saved' ? '画像を保存しました' : '保存・送る画面を開きました', 'ok'); } };
    $('#cs-copy').onclick = () => copyText(withTail(text()), kind);
    bindToggles(root.querySelector('.cs-sw'), () => draw()); // 名前を隠す・合言葉（画像にも入る。v1.2.0）のどちらでも描き直す（文面も draw の中で）
    if (bindExtra) bindExtra(root, draw);
    await prepCode();
    if (!root.querySelector('[data-sw="inv"]') && INV.myCode()) { root.querySelector('.cs-sw').innerHTML = togglesHTML({ store }); bindToggles(root.querySelector('.cs-sw'), () => draw()); }
    draw();
  });
}
