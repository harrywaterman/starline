// A long block scrolled past its start pins its header at the top; with pinHeaders off it doesn't.
export default async ({ page, run, shot }) => {
  await run('seq 1 400', 1500);
  const pinned = () => page.evaluate(() => document.querySelectorAll('.blk.is-pinned').length);
  const scrollMid = () => page.evaluate(() => { const t = [...window.__sessions.values()][0].term; t.scrollToLine(Math.floor(t.buffer.active.baseY / 2)); });
  await scrollMid(); await page.waitForTimeout(300);
  console.log('pinned with setting on:', await pinned());
  await shot('pin-on');
  await page.evaluate(() => window.__store?.getState().updateSettings({ pinHeaders: false }));
  await scrollMid(); await page.evaluate(() => { const t = [...window.__sessions.values()][0].term; t.scrollLines(-1); }); await page.waitForTimeout(300);
  console.log('pinned with setting off:', await pinned());
  await shot('pin-off');
  // The palette command flips it back on.
  await page.keyboard.press('Meta+p'); await page.waitForTimeout(350);
  await page.keyboard.type('pinned command header'); await page.waitForTimeout(200);
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  console.log('setting after palette command:', await page.evaluate(() => window.__store.getState().settings.pinHeaders));
  await scrollMid(); await page.waitForTimeout(300);
  console.log('pinned after palette command:', await pinned());
};
