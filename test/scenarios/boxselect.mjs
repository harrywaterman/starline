// Option-drag over terminal output selects a rectangle (like Ghostty); a plain drag selects lines.
export default async ({ page, run, shot }) => {
  await run("printf 'AAAA1111BBBB\\nCCCC2222DDDD\\nEEEE3333FFFF\\n'", 1200);
  const geo = await page.evaluate(() => {
    const s = [...window.__sessions.values()][0];
    const t = s.term, b = t.buffer.active;
    let row = -1;
    for (let i = 0; i < t.rows; i++) if (b.getLine(b.viewportY + i)?.translateToString().startsWith('AAAA1111')) { row = i; break; }
    const scr = s.host.querySelector('.xterm-screen').getBoundingClientRect();
    return { row, x: scr.x, y: scr.y, cw: scr.width / t.cols, ch: scr.height / t.rows };
  });
  console.log('geo', JSON.stringify(geo));
  const at = (c, r) => [geo.x + (c + 0.5) * geo.cw, geo.y + (geo.row + r + 0.5) * geo.ch];
  const drag = async (alt) => {
    await page.mouse.click(geo.x + 5, geo.y + 5); // clear
    if (alt) await page.keyboard.down('Alt');
    await page.mouse.move(...at(4, 0)); await page.mouse.down();
    await page.mouse.move(...at(6, 1), { steps: 5 }); await page.mouse.move(...at(7, 2), { steps: 5 });
    await page.mouse.up();
    if (alt) await page.keyboard.up('Alt');
    return page.evaluate(() => [...window.__sessions.values()][0].term.getSelection());
  };
  console.log('option-drag:', JSON.stringify(await drag(true)));
  await shot('boxselect-alt');
  console.log('plain drag:', JSON.stringify(await drag(false)));
};
