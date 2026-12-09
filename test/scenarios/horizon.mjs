// The Horizon theme: a terminal with coloured output, a code file and a note, for a look.
import fs from 'node:fs'; import path from 'node:path';
export const settings = { theme: 'horizon' };
export default async ({ page, run, shot, work }) => {
  fs.writeFileSync(path.join(work, 'demo.ts'), `// Sight a star.\nexport function altitude(star: string, deg = 41.5): number {\n  const name = \`\${star}!\`;\n  if (!name) throw new Error('none');\n  return deg * 2;\n}\n`);
  fs.writeFileSync(path.join(work, 'Notes.md'), `# Horizon\n\nWhite points on **near-black**, with a [link](https://example.com).\n\n- [ ] a to-do\n- [x] done\n\n> a quote\n\n\`inline code\`\n`);
  await run(`printf '\\033[31mred\\033[0m \\033[32mgreen\\033[0m \\033[33myellow\\033[0m \\033[34mblue\\033[0m \\033[35mmagenta\\033[0m \\033[36mcyan\\033[0m \\033[90mgrey\\033[0m \\033[1mbold\\033[0m\\n'; ls -la; false`, 1500);
  await shot('horizon-term');
  await page.evaluate((p) => window.__store.getState().openFile(p, null, { keep: true }), path.join(work, 'demo.ts')); await page.waitForTimeout(1200);
  await shot('horizon-code');
  await page.evaluate((p) => window.__store.getState().openFile(p, null, { keep: true }), path.join(work, 'Notes.md')); await page.waitForTimeout(1200);
  await shot('horizon-note');
};
