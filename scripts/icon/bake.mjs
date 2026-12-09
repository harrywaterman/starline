// Paints the app icon and saves it as build/icon.png (1024) and build/icon.icns.
//
//   node scripts/icon/bake.mjs                  writes build/icon.png and build/icon.icns
//   OUT=/tmp/icons node scripts/icon/bake.mjs   writes every size as a PNG into that folder instead, plus proof.png
//                                               (the small sizes enlarged, for looking at while drawing)
//
// The picture is made by painter.js, run in a hidden Electron window because it needs a canvas (the same blank
// window the theme backdrops are baked in). Each icon size is painted on its own, not reduced from the big one:
// the small ones are separate drawings.
import { _electron as electron } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(path.dirname(here));
const SIZES = [16, 32, 64, 128, 256, 512, 1024];

const app = await electron.launch({ args: [path.join(here, 'bake-main.cjs')], cwd: root });
const page = await app.firstWindow();
page.on('pageerror', (e) => console.log('  ! ', e.message));
await page.addScriptTag({ content: fs.readFileSync(path.join(here, 'painter.js'), 'utf8') });
const res = await page.evaluate((sizes) => {
  const out = {}, made = {};
  for (const size of sizes) { const c = document.createElement('canvas'); c.width = c.height = size; window.paintAstrolabeIcon(c); out[size] = c.toDataURL('image/png'); made[size] = c; }
  const p = document.createElement('canvas'); p.width = 1680; p.height = 560; const x = p.getContext('2d');
  x.fillStyle = '#23262d'; x.fillRect(0, 0, 840, 560); x.fillStyle = '#dfe2e8'; x.fillRect(840, 0, 840, 560);
  x.imageSmoothingEnabled = false;
  for (const ox of [0, 840]) { x.drawImage(made[64], ox + 20, 20, 384, 384); x.drawImage(made[32], ox + 424, 20, 256, 256); x.drawImage(made[16], ox + 700, 20, 128, 128); x.drawImage(made[128], ox + 424, 296, 256, 256); x.drawImage(made[64], ox + 700, 180, 64, 64); x.drawImage(made[32], ox + 780, 180, 32, 32); x.drawImage(made[16], ox + 780, 228, 16, 16); }
  out.proof = p.toDataURL('image/png');
  return out;
}, SIZES);
await app.close();
const bytes = (k) => Buffer.from(res[k].split(',')[1], 'base64');

if (process.env.OUT) {
  fs.mkdirSync(process.env.OUT, { recursive: true });
  for (const size of SIZES) fs.writeFileSync(path.join(process.env.OUT, `icon-${size}.png`), bytes(size));
  fs.writeFileSync(path.join(process.env.OUT, 'proof.png'), bytes('proof'));
  console.log(`wrote ${SIZES.length} sizes and proof.png to ${process.env.OUT}`);
} else {
  fs.writeFileSync(path.join(root, 'build', 'icon.png'), bytes(1024));
  const set = path.join(root, 'build', 'icon.iconset');
  fs.rmSync(set, { recursive: true, force: true });
  fs.mkdirSync(set);
  for (const size of [16, 32, 128, 256, 512]) {
    fs.writeFileSync(path.join(set, `icon_${size}x${size}.png`), bytes(size));
    fs.writeFileSync(path.join(set, `icon_${size}x${size}@2x.png`), bytes(size * 2));
  }
  execFileSync('iconutil', ['-c', 'icns', set, '-o', path.join(root, 'build', 'icon.icns')]);
  fs.rmSync(set, { recursive: true, force: true });
  console.log('wrote build/icon.png and build/icon.icns');
}
