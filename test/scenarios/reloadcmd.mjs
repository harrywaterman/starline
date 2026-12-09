// ⌘P -> "Reload Astrolabe" reloads the window in place, keeping the running shell and its scrollback.
export default async function ({ page, run, type }) {
  const assert = (cond, msg) => { if (!cond) throw new Error(`FAIL: ${msg}`); console.log('  ok:', msg); };
  const screen = () => page.evaluate(() => {
    const t = [...window.__sessions.values()][0].term;
    const buf = t.buffer.active;
    const rows = [];
    for (let y = buf.viewportY; y < buf.viewportY + t.rows; y++) rows.push(buf.getLine(y)?.translateToString(true) ?? '');
    return rows.join('\n');
  });

  await run('echo pid_before $$', 900);
  const pid = (await screen()).match(/pid_before (\d+)/)?.[1];
  assert(!!pid, `got shell pid (${pid})`);

  // Open ⌘P, search "reload astrolabe", verify it's listed first with ⌥⌘R hint, and run it.
  await page.evaluate(() => { window.__old = true; });
  await page.keyboard.press('Meta+p');
  await page.waitForTimeout(300);
  await type('reload astrolabe');
  await page.waitForTimeout(250);
  const top = await page.evaluate(() => {
    const row = document.querySelector('.palette-list .is-selected');
    return { text: row?.textContent?.trim() ?? null };
  });
  assert(top.text?.includes('Reload Astrolabe') && top.text?.includes('⌥⌘R'), `palette shows Reload Astrolabe ⌥⌘R (${JSON.stringify(top)})`);

  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !window.__old && window.__store?.getState().ready && document.querySelector('.term-host .xterm'), null, { timeout: 10000 });
  await page.waitForTimeout(400);

  await run('echo pid_after $$', 900);
  const after = (await screen()).match(/pid_after (\d+)/)?.[1];
  assert(after === pid, `reloaded in place with same shell pid (${pid} -> ${after})`);
}
