// A program's own title names its tab; Rename Terminal (tab menu or palette) overrides it and survives the program.
export default async ({ page, shot, app }) => {
  const label = () => page.evaluate(() => [...document.querySelectorAll('.toptab')].map((t) => t.textContent.trim()).join(' | '));
  const pane = () => page.evaluate(() => { const s = window.__store.getState(); return s.tabs[0].activePane; });
  await page.waitForTimeout(1500);
  console.log('idle:', await label());
  // A program that titles itself, the way Claude Code does ("✳ <topic>"), then waits.
  await page.keyboard.type(`printf '\\033]0;\\342\\234\\263 Fix login bug\\007'; sleep 4`); await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  console.log('titled program:', await label());
  await shot('tab-titled');
  await page.waitForTimeout(4000);
  console.log('after it ends:', await label());
  // Rename from the palette.
  await page.keyboard.press('Meta+p'); await page.waitForTimeout(350);
  await page.keyboard.type('rename terminal'); await page.waitForTimeout(200); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  console.log('field open:', await page.evaluate(() => !!document.querySelector('.toptab-rename')), 'focused:', await page.evaluate(() => document.activeElement?.className));
  await page.keyboard.type('Astrolabe work'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  console.log('renamed:', await label());
  await shot('tab-renamed');
  // Escape leaves the name alone.
  await page.evaluate((id) => window.__store.getState(), await pane());
  await page.keyboard.press('Meta+p'); await page.waitForTimeout(350);
  await page.keyboard.type('rename terminal'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  await page.keyboard.type('nope'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  console.log('after escape:', await label());
  // A titled program doesn't override your name.
  await page.keyboard.type(`printf '\\033]0;\\342\\234\\263 Other topic\\007'; sleep 1`); await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  console.log('named + titled program:', await label());
  // Clearing the field goes back to automatic.
  await page.waitForTimeout(1200);
  await page.keyboard.press('Meta+p'); await page.waitForTimeout(350);
  await page.keyboard.type('rename terminal'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  await page.keyboard.press('Meta+a'); await page.keyboard.press('Backspace'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  console.log('cleared:', await label());
};
