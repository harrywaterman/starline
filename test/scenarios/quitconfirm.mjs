// Quitting asks first. A scripted run cannot click the native dialog, so it sets the answer: with "cancel" a quit is
// called off (the window stays and its terminal still runs commands); without it the run quits as every scenario does.
import fs from 'node:fs'; import path from 'node:path';
export default async ({ app, page, run, work }) => {
  await app.evaluate(() => { process.env.ASTROLABE_TEST_QUIT = 'cancel'; });
  await app.evaluate(({ app }) => { app.quit(); });
  await page.waitForTimeout(900);
  await app.evaluate(({ app }) => { app.quit(); }); // and a second ⌘Q is asked about again
  await page.waitForTimeout(600);
  const windows = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed()).length);
  await run(`touch ${path.join(work, 'alive')}`, 1200);
  console.log('asked:', await app.evaluate(() => process.env.ASTROLABE_TEST_QUIT_ASKED), '| windows:', windows, '| terminal still runs:', fs.existsSync(path.join(work, 'alive')));
  await app.evaluate(() => { delete process.env.ASTROLABE_TEST_QUIT; });
};
