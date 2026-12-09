// Relaunching Astrolabe detects running Claude Code chats in each terminal, records their resume commands
// into state.json before quitting, and automatically runs them in their tabs on the next launch.
import { _electron as electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));

export default async function ({ app, page, run, work, cfg }) {
  const assert = (cond, msg) => { if (!cond) throw new Error(`FAIL: ${msg}`); console.log('  ok:', msg); };
  const claudeDir = path.join(cfg, 'fake-claude');
  const agyDir = path.join(cfg, 'fake-agy');
  const binDir = path.join(cfg, 'fake-bin');
  const logFile = path.join(cfg, 'invocations.log');
  fs.mkdirSync(path.join(claudeDir, 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(claudeDir, 'projects', '-tmp-work'), { recursive: true });
  fs.mkdirSync(path.join(agyDir, 'presence'), { recursive: true });
  fs.mkdirSync(path.join(agyDir, 'conversations'), { recursive: true });
  fs.mkdirSync(binDir, { recursive: true });

  // Stand-in `claude` executable: logs every invocation, writes ~/.claude/sessions/<pid>.json, and sleeps.
  const fakeClaude = path.join(binDir, 'claude');
  fs.writeFileSync(fakeClaude, `#!/bin/sh
echo "CLAUDE cwd=$PWD args=$*" >> "${logFile}"
SID="\${FAKE_SID:-}"
if [ -n "$SID" ]; then
  printf '{"pid":%s,"sessionId":"%s","cwd":"%s","kind":"interactive"}\\n' "$$" "$SID" "$PWD" > "${claudeDir}/sessions/$$.json"
  if [ "$FAKE_TRANSCRIPT" = "1" ]; then
    echo '{"type":"user","text":"hello"}' > "${claudeDir}/projects/-tmp-work/\${SID}.jsonl"
  fi
fi
sleep 60
`, { mode: 0o755 });

  // Stand-in `agy` executable: logs invocation, keeps presence/<cid>.lock open while alive (using exec -a agy so ps sees argv[0]=agy).
  const fakeAgy = path.join(binDir, 'agy');
  fs.writeFileSync(fakeAgy, `#!/bin/zsh
echo "AGY cwd=$PWD args=$*" >> "${logFile}"
CID="\${FAKE_CID:-}"
if [ -n "$CID" ]; then
  touch "${agyDir}/presence/\${CID}.lock" "${agyDir}/conversations/\${CID}.db"
  exec -a agy /bin/zsh -c "exec 9< '${agyDir}/presence/\${CID}.lock'; sleep 60; true" -- "$@"
fi
exec -a agy /bin/zsh -c 'sleep 60; true' -- "$@"
`, { mode: 0o755 });

  // Point the running main process at our throwaway claude and agy dirs.
  await app.evaluate((_e, dirs) => { process.env.ASTROLABE_CLAUDE_DIR = dirs.claudeDir; process.env.ASTROLABE_AGY_DIR = dirs.agyDir; }, { claudeDir, agyDir });

  const sid1 = '11111111-2222-3333-4444-555555555555';
  const sid2 = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  const agyCid = 'd6f40464-a390-4272-b16a-f42d6e471044';

  // Tab 1: Claude chat with an existing transcript and --model opus flag.
  await run(`cd ${work}`, 700);
  await run(`export PATH="${binDir}:$PATH"; FAKE_SID=${sid1} FAKE_TRANSCRIPT=1 claude --model opus`, 900);

  // Tab 2: Brand-new empty Claude chat (no transcript file yet).
  await page.keyboard.press('Meta+t');
  await page.waitForTimeout(1100);
  await run(`cd ${work}`, 700);
  await run(`export PATH="${binDir}:$PATH"; FAKE_SID=${sid2} FAKE_TRANSCRIPT=0 claude`, 900);

  // Tab 3: agy chat with open presence lock + conversation db + --effort high flag.
  await page.keyboard.press('Meta+t');
  await page.waitForTimeout(1100);
  await run(`cd ${work}`, 700);
  await run(`export PATH="${binDir}:$PATH"; FAKE_CID=${agyCid} agy --effort high`, 900);

  // Tab 4: Plain shell with no agent running.
  await page.keyboard.press('Meta+t');
  await page.waitForTimeout(1100);
  await run(`cd ${work}`, 700);

  // Wait for debounced state.json save (500ms).
  await page.waitForTimeout(900);

  // Quit the first app cleanly (triggers before-quit -> saveAgentResumes).
  await app.close();

  const saved = JSON.parse(fs.readFileSync(path.join(cfg, 'state.json'), 'utf8'));
  const panes = Object.values(saved.session?.panes ?? {}).filter((p) => p.kind === 'terminal');
  const resumes = panes.map((p) => p.resume ?? null);
  console.log('  saved resumes:', JSON.stringify(resumes));
  assert(resumes.includes(`claude --model opus --resume ${sid1}`), 'tab 1 saved exact claude --resume command');
  assert(resumes.includes('claude'), 'tab 2 (no transcript) saved fresh claude command');
  assert(resumes.includes(`agy --effort high --resume ${agyCid}`), 'tab 3 saved exact agy --resume command');
  assert(resumes.includes(null), 'tab 4 (plain shell) saved no resume command');

  // Clear invocation log and relaunch Astrolabe against the same config folder.
  fs.writeFileSync(logFile, '');
  const zdot = path.join(cfg, 'zdot');
  fs.mkdirSync(zdot, { recursive: true });
  fs.writeFileSync(path.join(zdot, '.zshrc'), `export PATH="${binDir}:$PATH"\n`);
  const app2 = await electron.launch({
    args: ['.'], cwd: root,
    env: {
      ...process.env,
      ZDOTDIR: zdot,
      PATH: `${binDir}:${process.env.PATH}`,
      ASTROLABE_CONFIG_DIR: cfg,
      ASTROLABE_CLAUDE_DIR: claudeDir,
      ASTROLABE_AGY_DIR: agyDir,
      ASTROLABE_TEST: 'background',
      HISTFILE: path.join(cfg, 'hist'),
      ASTROLABE_START_DIR: work,
    },
  });
  try {
    await app2.evaluate(({ app: a, BrowserWindow }) => {
      a.dock?.hide();
      const away = (w) => { try { const [wd, ht] = w.getSize(); w.setBounds({ x: -20000, y: -20000, width: wd, height: ht }); w.setOpacity(0); w.setIgnoreMouseEvents(true); w.setHasShadow(false); } catch {} };
      BrowserWindow.getAllWindows().forEach(away);
      a.on('browser-window-created', (_e, w) => { away(w); w.once('ready-to-show', () => away(w)); });
    });
    const page2 = await app2.firstWindow();
    await page2.waitForSelector('.tab-area.is-active .term-host .xterm', { timeout: 20000 });
    await page2.waitForTimeout(3200);
    const ran = fs.readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean);
    console.log('  relaunch invocations:', JSON.stringify(ran));
    assert(ran.some((l) => l.includes(`CLAUDE`) && l.includes(`args=--model opus --resume ${sid1}`)), 'relaunch resumed tab 1 claude chat with flags & sessionId');
    assert(ran.some((l) => l.includes(`CLAUDE`) && l.endsWith('args=')), 'relaunch reopened tab 2 fresh claude');
    assert(ran.some((l) => l.includes(`AGY`) && l.includes(`args=--effort high --resume ${agyCid}`)), 'relaunch resumed tab 3 agy chat with flags & conversationId');
    assert(ran.length === 3, `only the 3 agent tabs ran agents, not the plain shell (got ${ran.length})`);
    const leftResume = await page2.evaluate(() => Object.values(window.__store.getState().panes).some((p) => p.kind === 'terminal' && p.resume));
    assert(!leftResume, 'one-shot resume flag cleared from panes after boot');
  } finally {
    await app2.close().catch(() => {});
  }
}
