// 日本地図（県の形）のデータを作る（v1.2.0・日本地図のカードと「県」タブ）
//   node tools/make_japan.js <県境の topojson> → data/japan.json
//   もとのデータ：本めぐり/設計/県境_japan.topojson（12/1 に取ったもの）。見本の描き方（設計/japan_prefを描く.py）と同じ：
//   経度×cos36° の横長・本土の範囲で大きさを決める（沖縄と北緯30.5度より南の島は範囲に入れない）・沖縄は左上の囲み
//   線は間引いて小さくする（1000×1000 の中で 1.6 より近い点は飛ばす・小さすぎる島は捨てる）
const fs = require('fs'), path = require('path');
const src = process.argv[2]; if (!src) { console.error('topojson の場所を入れてください'); process.exit(1); }
const tj = JSON.parse(fs.readFileSync(src, 'utf8'));
const [sx, sy] = tj.transform.scale, [tx, ty] = tj.transform.translate;
const arcs = tj.arcs.map((a) => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
const ring = (r) => { const o = []; for (const i of r) { const p = i >= 0 ? arcs[i] : arcs[~i].slice().reverse(); o.push(...(o.length ? p.slice(1) : p)); } return o; };
const PREFS = ['北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県','茨城県','栃木県','群馬県','埼玉県','千葉県','東京都','神奈川県','新潟県','富山県','石川県','福井県','山梨県','長野県','岐阜県','静岡県','愛知県','三重県','滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県','鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県','福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県'];
const prefs = {};
for (const g of tj.objects.japan.geometries) { const polys = g.type === 'MultiPolygon' ? g.arcs : [g.arcs]; prefs[g.properties.nam_ja] = polys.map((p) => ring(p[0])); }
const COS = Math.cos(36 * Math.PI / 180);
let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
for (const [nm, polys] of Object.entries(prefs)) { if (nm === '沖縄県') continue; for (const pl of polys) for (const [lo, la] of pl) if (la >= 30.5) { x0 = Math.min(x0, lo * COS); x1 = Math.max(x1, lo * COS); y0 = Math.min(y0, la); y1 = Math.max(y1, la); } }
const W = 1000, pad = 8, sc = (W - 2 * pad) / (x1 - x0), H = Math.round((y1 - y0) * sc + 2 * pad);
const pm = ([lo, la]) => [pad + (lo * COS - x0) * sc, pad + (y1 - la) * sc];
// 沖縄の囲み（左上）
const BOX = [16, 16, 300, 256];
let ox0 = Infinity, ox1 = -Infinity, oy0 = Infinity, oy1 = -Infinity;
for (const pl of prefs['沖縄県']) for (const [lo, la] of pl) if (lo <= 129.5 && lo >= 122.9) { ox0 = Math.min(ox0, lo * COS); ox1 = Math.max(ox1, lo * COS); oy0 = Math.min(oy0, la); oy1 = Math.max(oy1, la); }
const osc = Math.min((BOX[2] - BOX[0] - 24) / (ox1 - ox0), (BOX[3] - BOX[1] - 24) / (oy1 - oy0));
const po = ([lo, la]) => [BOX[0] + 12 + (lo * COS - ox0) * osc, BOX[1] + 12 + (oy1 - la) * osc];
const thin = (pts, d) => { const o = [pts[0]]; for (const p of pts) { const q = o[o.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= d) o.push(p); } return o; };
const area = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x1_, y1_] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1_ * y2 - x2 * y1_; } return Math.abs(a / 2); };
const out = { w: W, h: H, box: BOX, p: {} };
let bytes = 0;
for (const [i, nm] of PREFS.entries()) {
  const polys = prefs[nm]; if (!polys) { console.error('ない', nm); continue; }
  const oki = nm === '沖縄県';
  const ds = [];
  for (const pl of polys) {
    if (oki && pl.every(([lo]) => lo > 129.5)) continue; // 大東島などは囲みに入れない
    if (!oki && pl.every(([, la]) => la < 30.5) && nm !== '鹿児島県' && nm !== '東京都') continue;
    const pts = thin(pl.map(oki ? po : pm), oki ? 0.8 : 1.6); if (pts.length < 3 || area(pts) < (oki ? 1 : 4)) continue;
    ds.push('M' + pts.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join('L') + 'Z');
  }
  out.p[nm] = ds.join('');
  bytes += out.p[nm].length;
}
// はみ出し（離島）を枠の中に：本土の範囲の外は描かない（描くときにクリップ）
const dst = path.join(__dirname, '..', 'data', 'japan.json');
fs.writeFileSync(dst, JSON.stringify(out));
console.log('書いた', dst, Math.round(fs.statSync(dst).size / 1024) + 'KB', 'h=' + H);
