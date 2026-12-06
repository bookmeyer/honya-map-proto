// 県（p）を住所の頭にそろえる（v1.1.0。12/5 流山おおたかの森店が「埼玉県」と出た問い合わせから）
// 正しい県：住所（a）の頭の県 → いまの県（p）→ 住所の目安（aa）の頭の県 → いちばん近い県庁（アプリの prefOf と同じ順）
// 書くのは、前のアプリ（p → いちばん近い県庁）で違う県が出る店だけ（データを小さく保つ。入れてあるアプリにも、データだけで届く）
// 使い方：build_data.js・build_libraries.js の最後に fixPrefs(一覧) ／ いまのデータを直すだけなら node tools/pref_fix.js data/bookstores.json data/libraries.json
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'config.js'), 'utf8');
const PREFS = [...src.matchAll(/\['([^']+?[都道府県])',\s*([\d.]+),\s*([\d.]+)\]/g)].map((m) => [m[1], +m[2], +m[3]]);
if (PREFS.length !== 47) throw new Error('config.js の PREFS が47県ではありません：' + PREFS.length);
const head = (t) => { t = String(t || '').trim(); return t ? (PREFS.find(([n]) => t.startsWith(n)) || [''])[0] : ''; };
const near = (r) => { let b = '', bd = Infinity; for (const [n, la, lo] of PREFS) { const d = (r.la - la) ** 2 + (r.lo - lo) ** 2; if (d < bd) { bd = d; b = n; } } return b; };
const prefOf = (r) => head(r.a) || r.p || head(r.aa) || near(r);
function fixPrefs(list) {
  let n = 0;
  for (const r of list) {
    const p = prefOf(r);
    if (p !== (r.p || near(r))) { r.p = p; n++; }
  }
  return n;
}
module.exports = { fixPrefs, prefOf };

if (require.main === module) {
  for (const f of process.argv.slice(2)) {
    const text = fs.readFileSync(f, 'utf8');
    const j = JSON.parse(text);
    const list = Array.isArray(j) ? j : j.stores;
    const n = fixPrefs(list);
    if (n) fs.writeFileSync(f, JSON.stringify(j) + (text.endsWith('\n') ? '\n' : ''));
    console.log(f, '県を直した店：', n);
  }
}
