// 招待ページ go.html の動き（v1.2.0・12/12 依頼文 ④）
// ・?i=単語の番号-単語の番号-数字2けた を合言葉に戻して大きく出す（番号は config.js の INVITE_WORDS）
// ・iPhone：「コピーして App Store へ」1つ（最初の画面で貼る）
// ・Android：Google Play へ自動で（合言葉はストアの印 referrer=i=… でアプリに渡る。説明には書かない）。飛べなかったときはボタン
// ・パソコン：両方のストアのボタンと、このページの QR
// 運営には何も送らない（このページは数えない）
import { INVITE_WORDS, STORE_IOS, STORE_AND } from './config.js?v=1.2.0';
import './qr.js?v=1.2.0';

const $ = (id) => document.getElementById(id);
const p = new URLSearchParams(location.search).get('i') || '';
const m = /^(\d{2})-(\d{2})-(\d{2})$/.exec(p);
const code = m && INVITE_WORDS[+m[1]] && INVITE_WORDS[+m[2]] ? `${INVITE_WORDS[+m[1]]}-${INVITE_WORDS[+m[2]]}-${m[3]}` : '';
const ua = navigator.userAgent || '';
const os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'pc';
const playUrl = code ? `${STORE_AND}&referrer=${encodeURIComponent('i=' + p)}` : STORE_AND;

$('ios').href = STORE_IOS;
$('and').href = playUrl;

const toast = (t) => { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2200); };
async function copy() {
  try { await navigator.clipboard.writeText(code); return true; } catch {
    try { const ta = document.createElement('textarea'); ta.value = code; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch { return false; }
  }
}

if (code) {
  $('code').textContent = code;
  $('ak').hidden = false; $('bonus').hidden = false; $('st2').hidden = false; $('futari').hidden = false;
  $('copy').addEventListener('click', async () => toast((await copy()) ? 'コピーしました' : '長押しでコピーしてください'));
} else {
  // 合言葉なしで開いたとき：ふつうのはじめかた
  $('st3n').textContent = '2'; $('st3s').textContent = 'スタンプがたまるほど、あなたの物語が進みます';
}

if (os === 'ios') {
  $('and').hidden = true;
  if (code) {
    $('ios').querySelector('.b').textContent = 'コピーして App Store へ';
    $('ios').addEventListener('click', async (e) => { e.preventDefault(); await copy(); location.href = STORE_IOS; });
  }
} else if (os === 'android') {
  $('ios').hidden = true;
  // そのまま Google Play へ（飛べないブラウザでは、このページが残るのでボタンで）
  setTimeout(() => { location.replace(playUrl); }, 600);
} else {
  const box = $('qr-svg');
  if (window.meguriQR) { box.innerHTML = window.meguriQR.svg(location.href, 180); $('qr').style.display = 'block'; }
}
