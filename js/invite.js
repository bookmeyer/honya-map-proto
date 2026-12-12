// 招待のしくみ（v1.2.0・12/12 依頼文 ④）：合言葉・成立の記念・ボーナスタイム（7日間）・旅立ちの枠・誘い状
// 設計：本めぐり/設計/案_投稿が生まれる仕組み_2026-12-12.md・依頼文まとめ_開発の会話へ_2026-12-12.md
//  - 合言葉は1端末に1つ（サーバーの台帳 api/invite.php）。発行はサーバーにつながったとき
//  - 成立＝合言葉を入れた人が最初のスタンプを押したとき（サーバーが参加の記録で決める。アプリから新しく送るものはない）
//  - した側：成立1人で +80ページ（月10人まで）・称号「案内人」「三人の案内人」「十人の案内人」（人数は上限なし）
//  - された側：ボーナスタイム（7日間。スタンプと本のカードのページが2倍・game.js の boostOn）・最初のスタンプに「旅立ち」の枠
//  - ふたり押し：同じ店・同じ日にスタンプ（サーバーが次の日から返す）。両方にかくれ称号
//  - 送るのはポリシー 2026-12-20 に同意した人だけ。送るのは端末の番号と合言葉だけ（店・位置・名前は送らない）
import { INVITE, INVITE_WORDS, INVITE_SINCE, STORE_IOS, STORE_AND } from './config.js?v=1.2.0';
import { esc, $, todayISO, NATIVE, icon, mobileOS } from './util.js?v=1.2.0';
import { S, save } from './state.js?v=1.2.0';
import { apiBase, deviceId } from './events.js?v=1.2.0';
import * as G from './game.js?v=1.2.0';
import { openModal, closeModal, toast, refreshHud } from './ui.js?v=1.2.0';
import './qr.js?v=1.2.0'; // window.meguriQR（管理画面の qr.js と同じもの）

const TABI = { id: '-77', name: '旅立ち', frame: { color: '#2BA59B', label: '旅立ち' } }; // 旅立ちの枠（events.js の限定枠のしくみ。id がマイナス＝アプリの中だけ）
export const canSend = () => String(S.settings.policy || '') >= INVITE_SINCE;
const inv = () => (S.invite = S.invite || { code: '', used: null, paid: {}, total: 0, seen: 0, pair: 0, pairSeen: 0, framed: 0, chk: 0 });
export const myCode = () => (S.invite && S.invite.code) || '';

async function post(body, ms = 8000) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(new URL('invite.php', apiBase()).toString(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(Object.assign({ device: deviceId() }, body)), signal: ctl.signal, cache: 'no-store' });
    const j = await r.json().catch(() => null); return j && typeof j === 'object' ? j : { ok: false, error: 'json' };
  } catch (e) { return { ok: false, error: 'net' }; } finally { clearTimeout(tm); }
}
// リンク：合言葉は単語の番号で入れる（例 しおり-ねこ-42 → 00-20-42。日本語をそのまま入れると長いリンクになるため）。招待ページ go.html が合言葉に戻す
export function linkOf(code) {
  const m = /^(.+)-(.+)-(\d{2})$/.exec(code || ''); if (!m) return '';
  const a = INVITE_WORDS.indexOf(m[1]), b = INVITE_WORDS.indexOf(m[2]); if (a < 0 || b < 0) return '';
  return INVITE.link + `${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}-${m[3]}`;
}
export function codeOfParam(p) { const m = /^(\d{2})-(\d{2})-(\d{2})$/.exec(String(p || '')); if (!m) return ''; const a = INVITE_WORDS[+m[1]], b = INVITE_WORDS[+m[2]]; return a && b ? `${a}-${b}-${m[3]}` : ''; }
// 合言葉をもらう（なければサーバーで作る）。つながらないときは ''
export async function ensureCode() {
  if (myCode()) return myCode();
  if (!canSend()) return '';
  const j = await post({ op: 'issue' });
  if (j.ok && typeof j.code === 'string' && j.code) { inv().code = j.code; save(); return j.code; }
  return '';
}
// 合言葉を入れる（はじめの設定のときだけ。アプリ版だけ）。返す：{ ok, msg }
export async function redeem(raw) {
  const code = String(raw || '').trim(); if (!code) return { ok: false, msg: '' };
  if (!canSend()) return { ok: false, msg: 'プライバシーポリシーに同意してから入れてください' };
  if (Object.keys(S.stamps).length) return { ok: false, msg: '合言葉は、スタンプを押す前（はじめの設定のとき）だけ入れられます' };
  const j = await post({ op: 'redeem', code });
  if (j.ok) { inv().used = { at: new Date().toISOString(), until: String(j.until) }; save(); return { ok: true, msg: '' }; }
  const MSG = { form: '合言葉の形が違うようです（例：しおり-ねこ-42）', none: 'この合言葉は見つかりませんでした。もう一度たしかめてください', self: '自分の合言葉は入れられません', used: 'この端末では、もう合言葉を入れています', late: '合言葉は、スタンプを押す前だけ入れられます', limit: '今日はもう入れられません。あした、もう一度お試しください', net: '電波がないようです。つながる所で、もう一度お試しください' };
  return { ok: false, msg: MSG[j.error] || 'うまく入れられませんでした。あとで、もう一度お試しください' };
}
// ボーナスタイムの残り（v1.2.0）：{ days: あと何日, until: '12月19日' }。終わっていたら null
export const boostInfo = () => G.boostInfo(); // 数え方は game.js（地図の帯・めぐり帳と同じ）
// 合言葉を入れた直後のお知らせ（12/12 ぶっくまさん「ボーナスタイムの表示がなかったような？」→ トーストをやめて窓に）。閉じたら then（外を押して閉じても）
export function showBonusStart(code, then) {
  const b = boostInfo();
  openModal(`<h2>🎁 ボーナスタイムが始まりました</h2>
    <p>合言葉「${esc(code)}」で始めたので、今日から7日間${b ? `（${b.until}まで）` : ''}、スタンプと本のカードでもらえるページが<b>2倍</b>です。</p>
    <ul class="plain"><li>最初のスタンプには「旅立ち」の枠がつきます</li><li>あなたが最初のスタンプを押すと、誘ってくれた人にも記念が届きます</li></ul>
    <p class="muted small">ボーナスタイムのあいだは、地図の左上に「🎁 ボーナスタイム あと○日」の札が出ます。押すと、いつまでかを見られます。</p>
    <div class="actions"><button class="btn primary wide" id="bn-go">はじめる</button></div>`);
  let done = false; const fin = () => { if (done) return; done = true; mo.disconnect(); if (then) then(); };
  const mo = new MutationObserver(() => { if ($('#modal').hidden) fin(); }); mo.observe($('#modal'), { attributes: true, attributeFilter: ['hidden'] });
  $('#bn-go').onclick = () => closeModal();
}
// ボーナスタイムの札（地図の左上）を押したとき（v1.2.0）
export function showBonusInfo() {
  const b = boostInfo(); if (!b) return;
  openModal(`<h2>🎁 ボーナスタイム中</h2>
    <p class="bn-left"><b>${esc(b.left)}</b>（${esc(b.until)}まで）</p>
    <p>スタンプと本のカードでもらえるページが<b>2倍</b>です。お店で押したスタンプが対象です（お試し歩きは2倍になりません）。</p>
    <div class="actions"><button class="btn primary wide" id="bn-ok">閉じる</button></div>`);
  $('#bn-ok').onclick = () => closeModal();
}
// 様子を見る（開いたとき・戻ったとき。30分に1回まで。12/12 6時間→30分：ぶっくまさん「誘ったがわをみてますが、なにもでてないです」＝先に1回聞いていると6時間待ちになっていた）：成立した人数 → 記念のページと称号、ふたり押し
export async function refresh(force = false) {
  if (!canSend()) return;
  const I = inv(); if (!force && Date.now() - (I.chk || 0) < 30 * 60 * 1000) return;
  if (!I.code && !I.used) return; // 合言葉を作っていない・入れていない人は聞かない
  const j = await post({ op: 'status' }); if (!j.ok) return;
  I.chk = Date.now(); if (typeof j.code === 'string' && j.code) I.code = j.code;
  if (j.used && j.used.until) I.used = { at: String(j.used.at || ''), until: String(j.used.until) };
  let add = 0; const done = j.done && typeof j.done === 'object' ? j.done : {};
  for (const [m, n0] of Object.entries(done)) { if (!/^\d{4}-\d{2}$/.test(m)) continue; const n = Math.min(Math.max(0, n0 | 0), INVITE.perMonth); const have = I.paid[m] || 0; if (n > have) { add += n - have; I.paid[m] = n; } }
  const total = Math.max(0, j.total | 0); const fresh = total - (I.seen || 0); I.total = total; I.seen = total;
  if (j.pair) I.pair = 1;
  save();
  if (add) G.addPages(add * INVITE.pg);
  if (fresh > 0) toast(fresh === 1 ? `あなたの合言葉で始めた人の旅が始まりました${add ? `　+${add * INVITE.pg}ページ` : ''}` : `あなたの合言葉で始めた人が${fresh}人、旅を始めました${add ? `　+${add * INVITE.pg}ページ` : ''}`, 'ok');
  if (fresh > 0 && add < fresh) setTimeout(() => toast(`記念のページは、1か月に${INVITE.perMonth}人ぶんまでです（称号の人数は、そのまま数えます）`), 4500);
  refreshHud(); // 称号（案内人・ふたり押し）はここで。お祝いの画面が出る
}
// スタンプを押したとき：合言葉を入れた人の、最初のスタンプに「旅立ち」の枠（evr は events.js の onCheckin の返り値。枠を先頭に）
export function onStamp(st, evr, { near, trial }) {
  const I = S.invite; if (!I || !I.used || I.framed || !near || trial || !st || st.demo || st.custom) return;
  S.evLog = S.evLog || {}; const L = (S.evLog[TABI.id] = S.evLog[TABI.id] || { s: {} });
  Object.assign(L, { name: TABI.name, frame: TABI.frame, special: null, starts: I.used.at || new Date().toISOString(), ends: I.used.until, goal: null, hashtag: '' });
  L.s[st.i] = { d: todayISO(), sp: 0, b: 0 }; I.framed = 1; save();
  evr.frames.unshift(Object.assign({ ev: TABI.name, sp: 0 }, TABI.frame));
  setTimeout(() => refresh(true), 60000); // 成立はサーバーが参加の記録で決める（送り終わってから。した側に知らせる用）
}
// 誘い状の文面（外向けには「ページが2倍」と書かない。「7日間の特典つき」とだけ）
export const inviteText = (code) => `本屋さんと図書館をめぐって、スタンプを集めるアプリ「本めぐり」。合言葉「${code}」で始めると、7日間の特典つきです → ${linkOf(code)}`;
// シェアの文面に足す1行（合言葉とリンク）。合言葉がまだないとき・外すスイッチがオフのときは ''
export const tailText = () => { const c = myCode(); return c && S.settings.shareInv !== 0 ? `\n合言葉「${c}」で始めると、7日間の特典つき → ${linkOf(c)}` : ''; };

// ---------- 友だちを誘う（設定・めぐり帳） ----------
export async function openInvite() {
  openModal(`<h2>友だちを誘う</h2><p class="hint">合言葉を作っています…</p>`);
  const code = await ensureCode();
  if (code) refresh(true); // 「友だちを誘う」を開いたら、すぐ成立を聞く（12/12）
  if (!$('#modal') || $('#modal').hidden) return;
  if (!code) { openModal(`<h2>友だちを誘う</h2><div class="status-card sumi">${canSend() ? '合言葉を作れませんでした。電波のある所で、あとでもう一度開いてください。' : '新しいプライバシーポリシーに同意すると、合言葉が作れます。'}</div><div class="actions"><button class="btn ghost wide" id="iv-close">閉じる</button></div>`); $('#iv-close').onclick = closeModal; return; }
  const url = linkOf(code); const qr = window.meguriQR ? window.meguriQR.svg(url, 200) : '';
  const st = G.stats();
  openModal(`<h2>友だちを誘う</h2>
    <p>あなたの合言葉です。誘った人がこの合言葉で始めて、最初のスタンプを押すと、ふたりに記念が残ります。</p>
    <div class="iv-code">${esc(code)}</div>
    ${qr ? `<div class="iv-qr">${qr}</div><p class="muted small" style="text-align:center">店で会ったら、この QR を読んでもらうと早いです</p>` : ''}
    <div class="actions"><button class="btn primary wide" id="iv-send">${icon('share')}誘い状を送る</button><button class="btn wide" id="iv-copy">文面をコピー</button></div>
    <ul class="plain iv-gift"><li>誘った人：最初のスタンプを押したら <b>+${INVITE.pg}ページ</b>と称号「案内人」（3人・10人で次の称号）</li><li>誘われた人：始めてから7日間は <b>ボーナスタイム</b>（スタンプと本のカードのページが2倍）＋最初のスタンプに「旅立ち」の枠</li><li>ふたりで同じ日に同じ店で押すと…？</li></ul>
    <p class="muted small">合言葉はアプリ版のはじめの設定で入れます。機種変更で記録を移すときは、合言葉ではなく「引き継ぎコード」（設定の「記録」）です。${st.invites ? `　これまでに ${st.invites}人が、あなたの合言葉で旅を始めました。` : ''}</p>
    <div class="actions"><button class="btn ghost wide" id="iv-close">閉じる</button></div>`);
  const text = inviteText(code);
  $('#iv-close').onclick = closeModal;
  $('#iv-send').onclick = () => shareTextNow(text, 'invite');
  $('#iv-copy').onclick = () => copyNow(text, 'invite');
}
// 文面だけのシェア・コピー（sharekit.js から循環しないよう、ここにも小さく持つ）
async function shareTextNow(text, kind) { countShare(kind); if (window.__meguriNative && window.__meguriNative.shareText) { await window.__meguriNative.shareText(text); return; } if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } copyNow(text, ''); }
export async function copyNow(text, kind) { if (kind) countShare(kind); try { await navigator.clipboard.writeText(text); toast('文面をコピーしました', 'ok'); } catch (e) { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); toast('文面をコピーしました', 'ok'); } catch (e2) { toast('コピーできませんでした', 'warn'); } t.remove(); } }
// シェアのボタンが押された回数（カードの種類だけ。端末の番号・店・合言葉は送らない）
export function countShare(kind) {
  if (!kind || !canSend()) return;
  try { fetch(new URL('share.php', apiBase()).toString(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ k: kind }), keepalive: true }).catch(() => {}); } catch (e) {}
}
// 気分が上がった直後の1行（ポップアップにしない）
export const nudgeHTML = () => (canSend() ? `<button type="button" class="linkish iv-nudge" data-invite>この楽しさを、だれかに →</button>` : '');
export function bindNudge(root) { root.querySelectorAll('[data-invite]').forEach((b) => { b.onclick = () => openInvite(); }); }
// 合言葉の入力欄（はじめの設定。アプリ版だけ）。Android はインストールのときに受け取った合言葉が入っていることがある
export function setupFieldHTML(pre = '') {
  return `<section class="setup-sec" data-sec="invite"><h3>3. 合言葉（誘われた方だけ）</h3>
    <input type="text" id="su-invite" maxlength="40" placeholder="例：しおり-ねこ-42" autocomplete="off" autocapitalize="off" value="${esc(pre)}">
    <p class="muted small">友だちから合言葉をもらった方は入れてください。7日間、ボーナスタイム（スタンプと本のカードのページが2倍）になります。ない方は空のままで大丈夫です。<br>機種変更は「引き継ぎコード」、招待は「合言葉」です（ここは招待の合言葉）。</p></section>`;
}
// 招待ページから届いた合言葉（アプリが開いたリンク・Android のインストールのとき）
let pending = '';
export const takePending = () => { const p = pending; pending = ''; return p; };
export function receive(code) {
  if (!code) return;
  if (!$('#setup')) { pending = code; if (S.seen && Object.keys(S.stamps).length) toast('合言葉は、はじめの設定のときだけ入れられます'); return; }
  const el = $('#su-invite'); if (el && !el.value) el.value = code;
}
export const storeUrl = () => (mobileOS() === 'ios' ? STORE_IOS : STORE_AND);
export const inviteOK = () => NATIVE;
