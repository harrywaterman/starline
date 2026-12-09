// A picture file opens as a picture, not as "a binary file"; a click shows it at its real size; text files are as before.
import fs from 'node:fs'; import path from 'node:path';
export default async ({ page, shot, work }) => {
  // A small PNG with a clear background, made here: 96×64, a filled disc.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAGAAAABACAYAAADlNHIOAAABP0lEQVR4nO2cwXHDMAwESfeArlxESnMR6YpFxOMO/AjuAHD37Qdwy5P0kLUWAAAAAADcxl6NOK/fv29/Gz/PFrvtKYF3FbInh95Bxr4p+Ioi9o3BVxLxWJeH755j3xx8hTbIG1A5fMd8UgHVw3fMKRPQJXz1vBIB3cJXzp0uoGv4qvmtj6GQLKD76VfsQQPMpAmYcvqz96EBZlIETDv9mXvRADMImCZg6uUnaz8aYAYBZhBgBgFmEGAGAWYQYAYB0wRUeNssk//ejwaYQcBEAVMvQ5GwFw0wkyZgWgsiaR8aYCZVwJQWROIeNMBMuoDuLYjk+SUN6CohBHPLLkHdJIRoXuk9oIuEEM4pvwlXlxDi+axhnEKvsLgOhvUxNIq0wTlHiQA+8E/5Ihy+FVGHw9dSanEGfi8IAAAAAGDpeQMOe3xYmHabewAAAABJRU5ErkJggg==', 'base64');
  const file = path.join(work, 'pic.png');
  fs.writeFileSync(file, png);
  await page.waitForTimeout(1000);
  await page.evaluate((p) => window.__store.getState().openFile(p, null, { keep: true }), file); await page.waitForTimeout(1200);
  const look = () => page.evaluate(() => { const i = document.querySelector('.picture-view img'); return { picture: !!i, natural: i ? `${i.naturalWidth}x${i.naturalHeight}` : null, label: document.querySelector('.picture-size')?.textContent ?? null, error: document.querySelector('.editor-error')?.textContent ?? null, actual: !!document.querySelector('.picture-view.is-actual'), monacoShown: getComputedStyle(document.querySelector('.editor-host')).display !== 'none' }; });
  console.log('png:', JSON.stringify(await look()));
  await shot('picture');
  await page.click('.picture-view img'); await page.waitForTimeout(200);
  console.log('clicked:', JSON.stringify(await look()));
  await page.evaluate((p) => window.__store.getState().openFile(p, null, { keep: true }), path.join(work, 'main.py')); await page.waitForTimeout(1000);
  console.log('text file:', JSON.stringify(await look()));
  await page.evaluate((p) => window.__store.getState().openFile(p, null, { keep: true }), file); await page.waitForTimeout(800);
  console.log('back to png:', JSON.stringify(await look()));
};
