
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('tripleLock', {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
  },
});
