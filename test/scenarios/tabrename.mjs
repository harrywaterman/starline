// Right-click a terminal tab, Rename Terminal…, type a name; then Use Automatic Name puts the usual label back.
export default async ({ page, shot }) => {
  const label = () => page.evaluate(() => [...document.querySelectorAll('.toptab')].map((t) => t.textContent.trim()).join(' | '));
  const menu = async (choice) => {
    await page.evaluate((c) => window.astrolabe.fs.testMenuChoice(c), choice);
    await page.click('.toptab', { button: 'right' }); await page.waitForTimeout(400);
  };
  await page.waitForTimeout(1500);
  await menu('rename');
  console.log('field open:', await page.evaluate(() => document.activeElement?.className));
  await page.keyboard.type('Grants review'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  console.log('renamed:', await label());
  await shot('tab-menu-renamed');
  await menu('unname');
  console.log('automatic:', await label());
};
