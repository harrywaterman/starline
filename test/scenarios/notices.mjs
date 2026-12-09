// Banners for a terminal that wants you while the window is not in front: an agent's turn ending, an agent asking,
// a long command finishing, the bell, OSC 9 and OSC 777. A scripted run shows nothing on screen: the main process
// keeps what it would have shown.
import fs from 'node:fs';
import path from 'node:path';

export default async function ({ app, page, run, work }) {
  const sent = () => app.evaluate(() => globalThis.__astrolabeNotices.map((n) => `${n.title} | ${n.body}`));
  let seen = 0;
  const fresh = async (label, expect) => {
    const all = await sent(); const got = all.slice(seen); seen = all.length;
    const ok = expect.length === got.length && expect.every((e, i) => (e instanceof RegExp ? e.test(got[i]) : got[i] === e));
    console.log(`${ok ? 'ok  ' : '!!  '}${label}: ${JSON.stringify(got)}${ok ? '' : `  expected ${expect.map(String).join(', ')}`}`);
  };
  const script = (name, lines) => { const f = path.join(work, name); fs.writeFileSync(f, ['#!/bin/bash', ...lines].join('\n') + '\n'); fs.chmodSync(f, 0o755); };
  const t = (s) => `printf '\\e]0;${s}\\a'`;
  await run(`cd ${work}`);

  // Claude Code's titles: ✳ while it waits, ◐ ◑ while it works. The turn ends; then one stops at a permission prompt.
  script('claude', [t('✳ Claude Code'), 'sleep 0.4', t('◐ Fix the tests'), 'sleep 0.6', t('◑ Fix the tests'), 'sleep 0.4', t('✳ Fix the tests'), 'sleep 2.2',
    t('◐ Fix the tests'), 'sleep 0.6', "printf ' Do you want to proceed?\\n ❯ 1. Yes\\n   2. No\\n'", t('✳ Fix the tests'), 'sleep 1.4']);
  await run('./claude', 6200);
  await fresh('claude: turn ended, then a permission prompt', [/^Claude finished \| Fix the tests · /, /^Claude needs an answer \| Fix the tests · /]);

  // Codex: a spinner while it works and a bare title after; "Action Required" when it wants approval.
  script('codex', [t('work'), 'sleep 0.3', t('⠹ work'), 'sleep 0.5', t('⠸ work'), 'sleep 0.3', t('Reply with hi | work'), 'sleep 2.2',
    t('⠹ work'), 'sleep 0.5', t('[ ! ] Action Required'), 'sleep 0.7', t('[ . ] Action Required'), 'sleep 0.9']);
  await run('./codex', 6200);
  await fresh('codex: turn ended, then approval wanted', [/^Codex finished \| Reply with hi \| work · /, /^Codex needs an answer \| \[ ! \] Action Required · /]);

  // The bell and a program's own notifications; a progress report (OSC 9;4) is not one.
  await run(`sleep 0.3; printf '\\a'; sleep 1.8; printf '\\e]9;4;1;40\\a'; printf '\\e]9;Build is ready\\a'; sleep 1.8; printf '\\e]777;notify;Deploy;All green; shipped\\a'; sleep 0.3`, 5200);
  await fresh('bell, OSC 9, OSC 777', [/^sleep rang the bell \| /, /^sleep \| Build is ready$/, 'Deploy | All green; shipped']);

  // A short command says nothing; one that ran a while says how it ended.
  await run('sleep 1', 1800);
  await fresh('short command', []);
  await run(`bash -c 'sleep 10.3; exit 3'`, 11500);
  await fresh('long command that failed', [/^bash failed \(exit 3\) \| bash -c 'sleep 10\.3; exit 3' · .* · 10s$/]);

  // A click on a banner shows its terminal: from another tab, the first one comes back to the front.
  const first = await page.evaluate(() => [...window.__sessions.keys()][0]);
  await page.keyboard.press('Meta+t');
  await page.waitForTimeout(900);
  const front = () => page.evaluate(() => [...document.querySelectorAll('.toptab')].findIndex((e) => e.classList.contains('is-active')));
  const before = await front();
  await app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows()[0].webContents.send('notice:open', id), first);
  await page.waitForTimeout(500);
  console.log(`${before === 1 && (await front()) === 0 ? 'ok  ' : '!!  '}click: tab in front ${before} -> ${await front()}`);

  // With the window in front there is no banner, and none with the setting off.
  await app.evaluate(() => { globalThis.__astrolabeFront = true; });
  script('claude', [t('◐ Fix the tests'), 'sleep 0.5', t('✳ Fix the tests'), 'sleep 1.2']);
  await run('./claude', 2600);
  await fresh('window in front', []);
  await app.evaluate(() => { globalThis.__astrolabeFront = false; });
  await run('./claude', 2600);
  await fresh('window out of sight again', [/^Claude finished \| /]);
  await page.keyboard.press('Meta+p'); await page.waitForTimeout(300);
  await page.keyboard.type('Turn notifications on or off', { delay: 5 }); await page.waitForTimeout(300); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  console.log('setting now:', await page.evaluate(() => JSON.parse(JSON.stringify(document.querySelector('.toast')?.textContent ?? null))));
  await run('./claude', 2600);
  await fresh('notifications off', []);
}
