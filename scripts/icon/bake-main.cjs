// The smallest Electron app there is: one window with a blank page, for bake.mjs to paint in. It is never seen:
// no Dock icon, the window never shown, never focused, and parked off screen and clear in case anything shows it.
const { app, BrowserWindow } = require('electron');
if (process.platform === 'darwin') { try { app.setActivationPolicy('accessory'); } catch {} app.dock?.hide(); }
app.whenReady().then(() => {
  app.dock?.hide();
  const w = new BrowserWindow({ show: false, focusable: false, skipTaskbar: true, x: -20000, y: -20000, width: 640, height: 400, opacity: 0, webPreferences: { backgroundThrottling: false } });
  w.setIgnoreMouseEvents(true);
  w.loadURL('about:blank');
});
app.on('window-all-closed', () => app.quit());
