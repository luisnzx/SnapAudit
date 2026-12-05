const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('snapauditAPI', {
  getSnapshot: () => ipcRenderer.invoke('snapaudit:get-snapshot'),
  getWorldAtlas: () => ipcRenderer.invoke('snapaudit:get-world-atlas'),

  // Network & Process Blocking
  blockDomain: (domain) => ipcRenderer.invoke('snapaudit:block-domain', domain),
  unblockDomain: (domain) => ipcRenderer.invoke('snapaudit:unblock-domain', domain),
  blockProcess: (procName) => ipcRenderer.invoke('snapaudit:block-process', procName),
  unblockProcess: (procName) => ipcRenderer.invoke('snapaudit:unblock-process', procName),
  killProcess: (pid) => ipcRenderer.invoke('snapaudit:kill-process', pid),
  killApp: (procName) => ipcRenderer.invoke('snapaudit:kill-app', procName),

  // 1. PhantomStartup
  scanStartup: () => ipcRenderer.invoke('snapaudit:scan-startup'),
  toggleStartupItem: (item, enable) => ipcRenderer.invoke('snapaudit:toggle-startup', item, enable),

  // 2. DiskPulse
  getDiskPulse: () => ipcRenderer.invoke('snapaudit:get-disk-pulse'),
  scanHeavyFolders: () => ipcRenderer.invoke('snapaudit:scan-heavy-folders'),

  // 3. ClipboardVault
  getClipboardState: () => ipcRenderer.invoke('snapaudit:clipboard-state'),
  wipeClipboard: () => ipcRenderer.invoke('snapaudit:clipboard-wipe'),
  copyClipboardPlain: (id) => ipcRenderer.invoke('snapaudit:clipboard-copy-plain', id),
  copyClipboardJson: (id) => ipcRenderer.invoke('snapaudit:clipboard-copy-json', id),
  copyClipboardRaw: (id) => ipcRenderer.invoke('snapaudit:clipboard-copy-raw', id),
  setClipboardAutoWipe: (enabled) => ipcRenderer.invoke('snapaudit:clipboard-autowipe', enabled),
  clearClipboardHistory: () => ipcRenderer.invoke('snapaudit:clipboard-clear-history'),

  // 4. FolderGuard
  getGuardState: () => ipcRenderer.invoke('snapaudit:guard-state'),
  armGuard: (folders) => ipcRenderer.invoke('snapaudit:guard-arm', folders),
  disarmGuard: () => ipcRenderer.invoke('snapaudit:guard-disarm'),
  simulateGuardAlert: () => ipcRenderer.invoke('snapaudit:guard-simulate'),
  clearGuardAlerts: () => ipcRenderer.invoke('snapaudit:guard-clear-alerts'),

  // 5. PortSentinel
  scanSensors: () => ipcRenderer.invoke('snapaudit:scan-sensors'),

  // 6. Settings, License & Export
  getSettings: () => ipcRenderer.invoke('snapaudit:get-settings'),
  updateSettings: (partial) => ipcRenderer.invoke('snapaudit:update-settings', partial),
  exportReport: (format) => ipcRenderer.invoke('snapaudit:export-report', format),

  // Push listeners
  onTick: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('snapaudit:tick', handler);
    return () => ipcRenderer.removeListener('snapaudit:tick', handler);
  },
  onClipboardUpdate: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('snapaudit:clipboard', handler);
    return () => ipcRenderer.removeListener('snapaudit:clipboard', handler);
  },
  onGuardAlert: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('snapaudit:guard-alert', handler);
    return () => ipcRenderer.removeListener('snapaudit:guard-alert', handler);
  },
});
