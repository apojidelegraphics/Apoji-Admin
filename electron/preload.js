// Bridges the few things a web page can't do on its own: the Dock badge, bouncing the Dock, update notices, the hub.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('apojiDesktop', {
  badge: n => ipcRenderer.send('badge', n),
  titleBar: (color, symbol) => ipcRenderer.send('titlebar', { color, symbol }),   // 3.5.1 Windows: the window buttons follow the theme
  attention: () => ipcRenderer.send('attention'),
  version: () => ipcRenderer.invoke('version'),
  platform: process.platform,   // 2.0.4: 'darwin' or 'win32'
  onUpdate: fn => ipcRenderer.on('update', (_e, u) => fn(u)),
  installUpdate: () => ipcRenderer.invoke('update:install'),   // 2.1 Windows: restart into the downloaded update
  updateState: () => ipcRenderer.invoke('update:state'),   // 2.7: what the updater is doing (My settings)
  checkUpdate: () => ipcRenderer.send('update:check'),
  // 1.2: the Mac hub (Tailscale, phone notifications, keep awake, schedules)
  hub: {
    status: fresh => ipcRenderer.invoke('hub:status', !!fresh),
    set: patch => ipcRenderer.invoke('hub:set', patch),
    lid: on => ipcRenderer.invoke('hub:lid', !!on),
    lidRevoke: () => ipcRenderer.invoke('hub:lidRevoke'),
    awakeCheck: () => ipcRenderer.invoke('hub:awakeCheck'),
    awakeReset: () => ipcRenderer.invoke('hub:awakeReset'),
    testDim: () => ipcRenderer.invoke('hub:testDim'),
    checkBrightness: () => ipcRenderer.invoke('hub:checkBrightness'),
    push: ev => ipcRenderer.invoke('hub:push', ev),
    note: ev => ipcRenderer.invoke('hub:note', ev),
    removeDevice: id => ipcRenderer.invoke('hub:removeDevice', id),
    onNudge: fn => ipcRenderer.on('hub:nudge', (_e, w) => fn(w)),
    onChange: fn => ipcRenderer.on('hub:changed', (_e, s) => fn(s))
  }
});
// Room for the window buttons, and a draggable title bar
window.addEventListener('DOMContentLoaded', () => { document.documentElement.classList.add('desktop-app'); if (process.platform === 'win32') document.documentElement.classList.add('win-app'); });
