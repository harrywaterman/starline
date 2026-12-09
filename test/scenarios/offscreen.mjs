// The test app keeps out of the way: its windows are off every screen, it has no Dock icon and it is not the active app.
export default async ({ app, page, shot }) => {
  await page.waitForTimeout(800);
  const info = await app.evaluate(({ app, BrowserWindow, screen }) => {
    const b = BrowserWindow.getAllWindows().map((w) => w.getBounds());
    const d = screen.getAllDisplays().map((x) => x.bounds);
    const on = b.some((w) => d.some((s) => w.x < s.x + s.width && w.x + w.width > s.x && w.y < s.y + s.height && w.y + w.height > s.y));
    return { bounds: b, onAScreen: on, dock: app.dock?.isVisible?.(), focused: BrowserWindow.getAllWindows().some((w) => w.isFocused()) };
  });
  console.log(JSON.stringify(info));
  await shot('offscreen');
};
