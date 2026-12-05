const { app, BrowserWindow } = require('electron');

function createWindow () {
  const win = new BrowserWindow({
    width: 1300,
    height: 900,
    title: 'Aerospace Workspace',
    autoHideMenuBar: true,
    backgroundColor: '#1e1e2e',
    webPreferences: {
      nodeIntegration: false
    }
  });

  // Keep http://localhost:3000 so Electron preserves existing localStorage origin (e.g. MasterPlan migration)
  win.loadURL('http://localhost:3000');
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});
