// 招待リンクでアプリが開くようにする「リンクの印」を作る道具（v1.2.0・12/12）
//   node tools/make_links.js <AppleのチームID 10けた> <Google Play のアプリ署名鍵の SHA-256> [2つ目の SHA-256 …]
//   （Play の鍵が「従来の鍵」と「ポスト量子暗号鍵」の2つあるので、両方を入れる・12/12）
// 作るもの（サイトのいちばん上に置く。公開は「公開して」のあと）：
//   .well-known/apple-app-site-association … iPhone：https://meguri.tsunagubooks.com/go をアプリで開く
//   .well-known/assetlinks.json           … Android：同じく（App Links）
//   _config.yml                           … GitHub Pages（Jekyll）は「.」で始まるフォルダを出さないので、.well-known だけ出すように書く
//                                           （.nojekyll だとサイト全体の作り方が変わるため、狭いほうにした）
// どちらの値も、ぶっくまさんに Apple Developer（メンバーシップ）と Play Console（アプリの完全性→アプリの署名）で見ていただく。
// どちらも公開されている値（秘密の鍵ではない）。
// アプリ側：Android は AndroidManifest.xml の intent-filter（autoVerify）、iPhone は Associated Domains（applinks:meguri.tsunagubooks.com）。
const fs = require('fs');
const path = require('path');

const [team, ...shas] = process.argv.slice(2);
if (!/^[A-Z0-9]{10}$/.test(team || '') || !shas.length || !shas.every((x) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/i.test(x))) {
  console.error('使い方: node tools/make_links.js ABCDE12345 AA:BB:...（SHA-256 は「:」区切りの32組）');
  process.exit(1);
}
const root = path.join(__dirname, '..');
const BUNDLE = 'com.tsunagubooks.meguri';
fs.mkdirSync(path.join(root, '.well-known'), { recursive: true });
const aasa = { applinks: { details: [{ appIDs: [`${team}.${BUNDLE}`], components: [{ '/': '/go', comment: '招待リンク（?i=合言葉の番号）' }, { '/': '/go.html' }] }] } };
fs.writeFileSync(path.join(root, '.well-known', 'apple-app-site-association'), JSON.stringify(aasa, null, 2) + '\n');
const links = [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: BUNDLE, sha256_cert_fingerprints: [...new Set(shas.map((x) => x.toUpperCase()))] } }];
fs.writeFileSync(path.join(root, '.well-known', 'assetlinks.json'), JSON.stringify(links, null, 2) + '\n');
fs.writeFileSync(path.join(root, '_config.yml'), '# GitHub Pages：アプリのリンクの印（.well-known）を出す（tools/make_links.js・v1.2.0）\ninclude: [".well-known"]\n');
console.log('作りました：.well-known/apple-app-site-association・.well-known/assetlinks.json・_config.yml');
