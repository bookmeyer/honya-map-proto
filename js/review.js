// レビューのお願い（v1.2.0・12/12 依頼文 ⑤）：OS のアプリ内レビュー（iPhone：SKStoreReviewController／Android：In-App Review）
//  - 出す瞬間：しおりをはさんだ直後・日記を保存した直後・月のふり返りを見終わったとき（どれか最初に来たもの）
//  - 出す条件：使い始めて7日以上・スタンプ5つ以上・直近7日に称号かスタンプ・前から90日以上
//  - 出さない：スタンプ・称号の直後／スタンプから1時間以内／店の射程内にいるとき・読書の計測中／ブラウザ版
//  - ご褒美は付けない・直前に「楽しいですか？」のような質問をはさまない（両ストアの決まり）
//  - 実際に★の画面が出るかは OS が決める（出ないこともある）。設定の「レビューを書く」はいつでも
import { REVIEW, REVIEW_URL } from './config.js?v=1.2.0';
import { NATIVE, mobileOS } from './util.js?v=1.2.0';
import { S, save } from './state.js?v=1.2.0';
import { NEAR } from './map_ui.js?v=1.2.0';
import { on } from './util.js?v=1.2.0';

const DAY = 864e5;
export function reviewReady(now = Date.now()) {
  if (!NATIVE || !window.__meguriNative || typeof window.__meguriNative.review !== 'function') return false;
  if (now - (S.createdAt || now) < REVIEW.days * DAY) return false;
  if (Object.keys(S.stamps).length < REVIEW.stamps) return false;
  if (S.settings.revAt && now - S.settings.revAt < REVIEW.every * DAY) return false;
  const since = now - REVIEW.recent * DAY;
  const stampTimes = S.visits.filter((v) => v.near && !v.trial).map((v) => v.t || 0);
  const titleTimes = Object.values(S.titleAt || {}).filter((t) => t > 1e12); // 1e12 より小さいのは、前の版から引きついだ順番
  if (!stampTimes.some((t) => t > since) && !titleTimes.some((t) => t > since)) return false; // うれしさは条件の側で
  if (now - Math.max(0, ...stampTimes) < REVIEW.quietAfterStampMs) return false; // 店の中では出さない
  if (now - Math.max(0, ...titleTimes) < 10 * 60 * 1000) return false;
  if (S.trip) return false; // 読書の計測中
  if (NEAR.inRange && NEAR.inRange.size) return false; // 店の射程内
  return true;
}
export function maybeReview(where = '', ms = 900) {
  if (!reviewReady()) return false;
  S.settings.revAt = Date.now(); save();
  setTimeout(() => { try { Promise.resolve(window.__meguriNative.review()).catch(() => {}); } catch (e) {} }, ms);
  return where || true;
}
// しおりをはさんだ直後・日記を保存した直後（reading_ui.js・diary.js が知らせる）
on('review-moment', (x) => maybeReview((x && x.w) || '', (x && x.ms) || 900));
// 設定の「レビューを書く」（ストアのレビューの欄へ）
export const reviewUrl = () => (mobileOS() === 'ios' ? REVIEW_URL.ios : REVIEW_URL.android);
