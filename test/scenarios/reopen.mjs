// ⇧⌘T reopens closed tabs (files, split terminal panes, and whole terminal tabs) in reverse order,
// keeping folders, custom names, split layout, tab positions, and rendered/raw state.
import fs from 'node:fs';
import path from 'node:path';

export default async function ({ page, run, type, work }) {
  const at = (ms) => page.waitForTimeout(ms);
  const sub = path.join(work, 'sub');
  fs.mkdirSync(sub, { recursive: true });
  for (const n of ['one', 'two', 'deleted']) fs.writeFileSync(`${work}/${n}.md`, `# ${n}\n`);

  const snap = () => page.evaluate(() => {
    const s = window.__store.getState();
    const tabs = s.tabs.filter((t) => !s.leaving[t.id]).map((t) => {
      const ids = [];
      const walk = (n) => (n.type === 'leaf' ? ids.push(n.pane) : (walk(n.a), walk(n.b)));
      walk(t.root);
      return ids.filter((id) => !s.leaving[id]).map((id) => {
        const p = s.panes[id];
        return { cwd: p?.cwd, name: p?.name ?? null };
      });
    });
    const editors = Object.values(s.panes).filter((p) => p.kind === 'editor' && !s.leaving[p.id])
      .map((e) => ({ active: e.active?.split('/').pop() ?? null, files: e.files.map((f) => ({ name: f.path.split('/').pop(), rendered: f.rendered })) }));
    return { focus: s.focus, tabs, editors, toast: s.toast?.text ?? null };
  });

  const assert = (cond, msg) => { if (!cond) throw new Error(`FAIL: ${msg}`); console.log('  ok:', msg); };

  await run(`cd ${work}`);

  // 1. Nothing closed yet → quiet toast.
  await page.keyboard.press('Meta+Shift+T');
  await at(300);
  let st = await snap();
  assert(st.toast === 'No closed tab to reopen', `empty stack toast (${st.toast})`);

  // 2. Open two notes, flip two.md to raw, close both (last closes editor area), reopen both in reverse order.
  const open = async (name) => { await page.keyboard.press('Meta+o'); await at(350); await type(name); await page.keyboard.press('Enter'); await at(800); };
  await open('one');
  await open('two');
  await page.keyboard.press('Meta+Shift+R'); // switch two.md to raw
  await at(400);
  await page.keyboard.press('Meta+w'); // close two.md
  await at(500);
  await page.keyboard.press('Meta+w'); // close one.md (last file)
  await at(500);
  st = await snap();
  assert(st.editors.length === 0, 'both files closed');

  await page.keyboard.press('Meta+Shift+T'); // reopens one.md
  await at(600);
  st = await snap();
  assert(st.editors[0]?.active === 'one.md' && st.editors[0]?.files[0]?.rendered === true, `reopened one.md rendered (${JSON.stringify(st.editors)})`);

  await page.keyboard.press('Meta+Shift+T'); // reopens two.md in raw mode at index 1
  await at(600);
  st = await snap();
  assert(st.editors[0]?.active === 'two.md' && st.editors[0]?.files.map((f) => `${f.name}:${f.rendered}`).join(',') === 'one.md:true,two.md:false', `reopened two.md raw at index 1 (${JSON.stringify(st.editors)})`);

  // 3. Deleted file is skipped cleanly when reopening.
  await open('deleted');
  await page.keyboard.press('Meta+w');
  await at(500);
  fs.unlinkSync(`${work}/deleted.md`);
  await page.keyboard.press('Meta+Shift+T');
  await at(400);
  st = await snap();
  assert(!st.editors[0]?.files.some((f) => f.name === 'deleted.md') && st.toast === 'No closed tab to reopen', `deleted file skipped (${JSON.stringify(st.editors)}, toast=${st.toast})`);

  // 4. Terminal tab with custom name + cwd + split pane: close split pane, reopen it; close whole split tab, reopen it.
  await page.keyboard.press('Control+Backquote'); // back to terminal
  await at(300);
  await page.keyboard.press('Meta+t'); // new terminal tab
  await at(1200);
  await run(`cd ${sub}`, 900);
  await page.evaluate(() => {
    const s = window.__store.getState();
    const tab = s.tabs.find((t) => t.id === s.activeTab);
    s.patchPane(tab.activePane, { name: 'worker' });
  });
  await page.keyboard.press('Meta+d'); // split right (inherits sub cwd)
  await at(1200);
  await page.keyboard.press('Meta+w'); // close right split pane
  await at(500);
  st = await snap();
  assert(st.tabs.length === 2 && st.tabs[1].length === 1, `split pane closed (${JSON.stringify(st.tabs)})`);

  await page.keyboard.press('Meta+Shift+T'); // reopen split pane into same tab
  await at(1200);
  st = await snap();
  assert(st.tabs.length === 2 && st.tabs[1].length === 2 && st.tabs[1][1].cwd === sub, `split pane reopened in tab with cwd (${JSON.stringify(st.tabs)})`);

  // Close the whole 2-pane split tab with ⇧⌘W and reopen it via right-click menu.
  await page.keyboard.press('Meta+Shift+W');
  await at(600);
  st = await snap();
  assert(st.tabs.length === 1, `whole split tab closed (${st.tabs.length} tabs left)`);

  await page.evaluate(() => window.astrolabe.fs.testMenuChoice('reopen'));
  const spot = await page.evaluate(() => { const r = document.querySelector('.zone.is-tabs').getBoundingClientRect(); return { x: r.right - 6, y: r.top + r.height / 2 }; });
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  await at(1400);
  st = await snap();
  assert(
    st.tabs.length === 2 && st.tabs[1].length === 2 && st.tabs[1][0].name === 'worker' && st.tabs[1][0].cwd === sub && st.tabs[1][1].cwd === sub,
    `reopened 2-pane split tab with name and cwds (${JSON.stringify(st.tabs)})`,
  );
}
