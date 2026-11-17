
const { app, BrowserWindow, Menu } = require('electron');

// Application name
app.setName('TRIPLE-LOCK');

// Remove the default Electron application menu
Menu.setApplicationMenu(null);

function createWindow() {
  const appUrl = app.isPackaged
    ? process.env.TRIPLE_LOCK_APP_URL
    : process.env.TRIPLE_LOCK_DEV_URL || 'http://localhost:5173';
  let appOrigin;
  try {
    const parsed = new URL(appUrl);
    if (app.isPackaged && parsed.protocol !== 'https:') {
      throw new Error('Packaged TRIPLE-LOCK must load from HTTPS.');
    }
    if (!app.isPackaged && !['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('The development app URL must use HTTP or HTTPS.');
    }
    appOrigin = parsed.origin;
  } catch (error) {
    console.error(`Invalid TRIPLE_LOCK_APP_URL: ${error.message}`);
    app.quit();
    return;
  }

  const mainWindow = new BrowserWindow({
    title: 'TRIPLE-LOCK',
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 650,
    backgroundColor: '#080f1b',
    autoHideMenuBar: true,
    show: false,

    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Prevent the frontend HTML title from replacing the app name
  mainWindow.webContents.on('page-title-updated', (event) => {
    event.preventDefault();
    mainWindow.setTitle('TRIPLE-LOCK');
  });

  // Hide the menu bar
  mainWindow.setMenuBarVisibility(false);

  // Show window after it is ready
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Prevent opening external windows
  mainWindow.webContents.setWindowOpenHandler(() => ({
    action: 'deny',
  }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      if (new URL(targetUrl).origin !== appOrigin) event.preventDefault();
    } catch {
      event.preventDefault();
    }
  });
  mainWindow.webContents.on('will-redirect', (event, targetUrl) => {
    try {
      if (new URL(targetUrl).origin !== appOrigin) event.preventDefault();
    } catch {
      event.preventDefault();
    }
  });

  // Passkeys require a secure web origin. Production loads the hosted HTTPS
  // app so WebAuthn RP ID/origin checks work in packaged Electron as well.
  void mainWindow.loadURL(appUrl);
}

// Application lifecycle
app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
