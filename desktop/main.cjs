
const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

// Application name
app.setName('TRIPLE-LOCK');

// Remove the default Electron application menu
Menu.setApplicationMenu(null);

function createWindow() {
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

  // Load production build or development server
  if (app.isPackaged) {
    mainWindow.loadFile(
      path.join(__dirname, '../frontend/dist/index.html')
    );
  } else {
    mainWindow.loadURL('http://127.0.0.1:5173');
  }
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
