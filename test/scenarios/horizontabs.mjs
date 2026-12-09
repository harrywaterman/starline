// Horizon's tab row: four tabs with the second in front, so the front tab and the terminal with the keyboard can be
// told from the rest at a glance. Three states are saved as close crops of the row: one terminal running a titled
// program, the same tab split in two, and the keyboard gone to a file.
import fs from 'node:fs'; import path from 'node:path';
export const settings = { theme: 'horizon' };
export default async ({ page, shot, work }) => {
  const out = process.env.SHOTS || path.join('test', 'shots');
  const crop = async (name) => { const el = await page.$('.tab-row'); fs.writeFileSync(path.join(out, `${name}.png`), await el.screenshot()); console.log('shot', name); };
  for (let i = 0; i < 3; i++) { await page.evaluate(() => { window.__store.getState().newTab(); }); await page.waitForTimeout(500); }
  const tabs = await page.evaluate(() => window.__store.getState().tabs.map((t) => t.id));
  await page.evaluate((id) => window.__store.getState().setActiveTab(id), tabs[1]); await page.waitForTimeout(500);
  await page.keyboard.type(`printf '\\033]0;\\342\\234\\263 Horizon theme tab indicator\\007'; sleep 30`); await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  await crop('horizon-tabs-single');
  await page.keyboard.press('Meta+d'); await page.waitForTimeout(900);
  await crop('horizon-tabs-split');
  await shot('horizon-tabs');
  // The keyboard in a file: the file's tab takes the white line, the front terminal tab falls back to the grey one.
  await page.evaluate((p) => window.__store.getState().openFile(p, null, { keep: true }), path.join(work, 'main.py')); await page.waitForTimeout(400);
  await page.evaluate((p) => window.__store.getState().openFile(p, null, { keep: true }), path.join(work, 'data.json')); await page.waitForTimeout(1200);
  await shot('horizon-tabs-file');
  console.log(await page.evaluate(() => [...document.querySelectorAll('.tab-group')].map((g) => g.className + ' [' + [...g.querySelectorAll('.toptab')].map((t) => t.className).join(' , ') + ']').join('\n')));
};
