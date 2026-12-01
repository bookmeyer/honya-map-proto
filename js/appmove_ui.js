// ブラウザ版からアプリへの引っ越しの案内（v0.39.2・2026-12-01 アプリ公開の日。v0.39.3 で見分け方と、移したあとのアイコンの消し方を足した）
// 11/27 ぶっくまさん：ブラウザ版も続ける（「お願い」ではなく「おすすめ」の言い方）・お礼をつける
//   案：ブラウザ版の地図に帯を1回／設定のいちばん上に「アプリ版にする」／1画面の手順／スマホの種類に合わせたストアのボタン
// 12/1 ぶっくまさん「その案で良いです」＋「『アプリ版のみ』の機能の部分に『アプリ版に移行する』とあればよい」→ 日記と自分の本屋の案内にボタン
// 記録を移すのは、前からある引き継ぎコード（transfer_ui.js）。アプリで受け取ると、称号「アプリへお引っ越し」と +100ページ（moveReward）
// アプリ版（NATIVE）では何も出さない
import { STORE_IOS, STORE_AND } from './config.js?v=0.39.6';
import { esc, mobileOS, NATIVE, todayISO, isStandalone } from './util.js?v=0.39.6';
import { S, save } from './state.js?v=0.39.6';
import { openModal, closeModal } from './ui.js?v=0.39.6';
import { openGiveCode, MOVE_PG } from './transfer_ui.js?v=0.39.6';
import { showBand, hideBand } from './start_ui.js?v=0.39.6';

// ホーム画面のアイコンから開いている人（もう「アプリを入れた」と思っている人が多い）には、ひとこと足す（v0.39.3・12/1 ぶっくまさん「『ブラウザ版』ってすでにホーム版の人はわかるの？」→「お願いします」）
export const HOME_WEB = () => !NATIVE && isStandalone();
const storeName = () => (mobileOS() === 'ios' ? 'App Store' : mobileOS() === 'android' ? 'Google Play' : 'App Store・Google Play');

// スマホの種類に合わせたストアのボタン（パソコン・わからないときは両方）
export function storeButtons(cls = '') {
  const os = mobileOS();
  const ios = `<a class="btn primary am-store ${cls}" href="${esc(STORE_IOS)}" target="_blank" rel="noopener">App Store で見る</a>`;
  const and = `<a class="btn primary am-store ${cls}" href="${esc(STORE_AND)}" target="_blank" rel="noopener">Google Play で見る</a>`;
  return os === 'ios' ? ios : os === 'android' ? and : ios + and;
}

// 1画面の手順
export function openAppMove() {
  if (NATIVE) return;
  const os = mobileOS();
  const has = Object.keys(S.stamps || {}).length + (S.cards || []).length > 0;
  openModal(`<h2>アプリ版にする</h2>
    ${HOME_WEB() ? `<p class="am-home">いま開いているホーム画面のアイコンは、ブラウザで動く「ブラウザ版」です。${storeName()}から入れるアプリとは、別のものです。</p>` : ''}
    <p>本めぐりのアプリ（${os === 'ios' ? 'iPhone' : os === 'android' ? 'Android' : 'iPhone・Android'}）ができました。いまの記録は、そのまま移せます。ブラウザ版も、このまま使えます。</p>
    <div class="am-only"><b>アプリ版だけのもの</b><ul class="plain"><li>自分の本屋（出会った本が、棚に並ぶ）</li><li>その日のことを書く日記</li><li>読んでいるあいだの「読書中」の表示（お知らせ・ロック画面）</li></ul></div>
    <ol class="am-steps">
      <li><b>アプリを入れる</b><div class="am-btns">${storeButtons()}</div></li>
      <li><b>ここで、引き継ぎコードを出す</b><span class="muted small">${has ? 'スタンプや本などの記録を、12文字のコードで移します。コードは24時間使えます' : 'まだ記録がなければ、②③はいりません。アプリでそのまま始めてください'}</span>${has ? '<div class="am-btns"><button type="button" class="btn" id="am-code">引き継ぎコードを出す</button></div>' : ''}</li>
      <li><b>アプリを開いて、コードを入れる</b><span class="muted small">最初の画面の「引き継ぎコードを入れる」に入れます（もう始めていたら、アプリの設定の「コードで受け取る」）。引っ越しのお礼に、称号「アプリへお引っ越し」と +${MOVE_PG}ページが届きます</span></li>
    </ol>
    <p class="muted small">ブラウザ版の記録は、移したあともこの端末に残ります。アプリで受け取ると、アプリの中の記録は、ここの記録に置きかわります。</p>
    ${os ? '<p class="hint">ホーム画面にブラウザ版のアイコンを置いている方は、移したあと、そのアイコンを消して大丈夫です（アプリと同じ「本めぐり」のアイコンが2つ並ぶと、まちがえやすいため）。</p>' : ''}
    <div class="actions"><button type="button" class="btn ghost" id="am-close">閉じる</button></div>`);
  document.getElementById('am-close').onclick = closeModal;
  const code = document.getElementById('am-code');
  if (code) code.onclick = () => { closeModal(); openGiveCode(); };
}

// 地図の帯（ブラウザ版）。出したら true
// 12/1 ぶっくまさん「『消す』ボタンを押されるまでは残すのはどう？」→ 開くたびに出す。「消す」を押したら、もう出さない（× はその回だけ閉じる）（v0.39.5。前は1回だけ）
export function appBandOnce() {
  if (NATIVE || S.settings.appBandOff || S.settings.moved) return false;
  if (!S.settings.appBand) { S.settings.appBand = todayISO(); save(); } // はじめて出した日
  showBand('app', HOME_WEB() ? 'ストアから入れる本めぐりのアプリができました。いまのアイコンは、ブラウザで動く「ブラウザ版」です。記録はそのまま移せます' : '本めぐりのアプリができました。記録はそのまま移せます',
    [['くわしく', () => { hideBand('app'); openAppMove(); }], ['消す', () => { S.settings.appBandOff = todayISO(); save(); hideBand('app'); }]], 'add', true);
  return true;
}

// 画面の左上の小さな字：ブラウザ版だけ「本めぐり ブラウザ版」（v0.39.3・12/1 ぶっくまさん「アプリ版なのかブラウザ版なのか見分けがつかなくなります」）
if (!NATIVE) { const el = document.querySelector('.brand-sub'); if (el) el.textContent = '本めぐり ブラウザ版'; }

// 「アプリ版に移行する」などのボタン（data-appmove）：設定・日記と自分の本屋の「アプリ版のみ」の案内から
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest ? e.target.closest('[data-appmove]') : null;
  if (!b || NATIVE) return;
  e.preventDefault(); openAppMove();
});
