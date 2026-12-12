// 特典を受け取るボタン（v1.1.0・サーバー 1.17.0。12/6 ぶっくまさん「その内容で、テスト環境向けに対応して」）
// 仕様：本めぐり/設計/仕様案_特典ボタン_2026-12-06.md
//  - 管理画面「特典」で決めた本（ISBN）のカードに、カードができた画面とカードを開いた画面でボタンを出す
//  - 本屋のカードだけ（図書館・自分で足した店・見本の店・自分の本屋は出さない）。スタンプは問わない
//  - 始まりの日より前に作ったカードには出さない。「バーコードだけ」の特典は、バーコードで作ったカードだけ
//  - 対象かどうかは、この端末の中だけで決める。サーバーには何も送らない（ボタンは運営のページ go.php を開くだけ。リンクはアプリに入れない）
//  - 音・振動・赤い光は使わない（本めぐりは静かに）
import { esc, todayISO } from './util.js?v=1.2.0';
import { S } from './state.js?v=1.2.0';
import { BYID, isLib } from './data.js?v=1.2.0';
import { EV, giftURL, isbn13 } from './events.js?v=1.2.0';

const bookstoreCard = (c) => {
  const id = String((c && c.s) || '');
  const pend = /^u/.test(id) && (S.pend || []).some((p) => p.i === id && !p.to && p.k !== 'lib'); // 確かめ中の本屋（v1.2.0・案C）は出す
  if (!id || (/^[Lu]/.test(id) && !pend) || id === 'myshop' || id === 'demo1') return false; // L＝図書館・u＝自分で足した店
  const st = BYID.get(id);
  return !st || !(isLib(st) || st.demo || st.custom); // 地図から外した店・閉店した店も、本屋ならよい
};

/** このカードに出す特典（なければ null） */
export function giftFor(c) {
  if (!c || !c.isbn || !EV.gifts.length || !bookstoreCard(c)) return null;
  const i = isbn13(c.isbn); if (!i) return null;
  const today = todayISO();
  return EV.gifts.find((g) => g.isbns.includes(i) && today >= g.from && (!g.to || today <= g.to) && String(c.d || '') >= g.from && (g.how !== 'scan' || c.how === 'scan')) || null;
}

/** カードの画面に入れる箱（なければ空の文字） */
export function giftBox(c) {
  const g = giftFor(c); if (!g) return '';
  return `<div class="gift-box">${g.note ? `<p>${esc(g.note)}</p>` : ''}<a class="btn wide" href="${esc(giftURL(g.id))}" target="_blank" rel="noopener">${esc(g.label)}</a></div>`;
}
