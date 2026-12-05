const { app, BrowserWindow, Tray, Menu, ipcMain, clipboard, dialog, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const worldAtlas50m = require('world-atlas/countries-50m.json');
const { scanAllTrafficAndProcesses } = require('./engine/netInspector');
const { IpIntelCache, inferTrafficPurpose } = require('./engine/classifier');
const { analyzeProcessDeep } = require('./engine/appAnalyzer');
const { BlockManager } = require('./engine/blocker');
const { scanStartupItems, toggleStartupItem } = require('./engine/startupAuditor');
const { DiskPulseMonitor } = require('./engine/diskPulse');
const { ClipboardVault } = require('./engine/clipboardVault');
const { FolderGuard } = require('./engine/folderGuard');
const { PortSentinel } = require('./engine/portSentinel');
const { SettingsStore } = require('./engine/settingsStore');
const { shutdownPsWorker } = require('./engine/psWorker');
const { calculatePrivacyScore, generateHtmlReport } = require('./engine/reportExporter');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let intelCache = null;
let blockManager = null;
let diskMonitor = null;
let clipboardVault = null;
let folderGuard = null;
let portSentinel = null;
let settingsStore = null;
let lastSnapshot = null;

// Optimización Electron: limitar heap V8, desactivar GPU innecesaria y evitar instancias duplicadas
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=96');
app.commandLine.appendSwitch('renderer-process-limit', '1');
app.disableHardwareAcceleration();

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (!mainWindow.isVisible()) mainWindow.show();
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

const processHistory = new Map();
const prevIoByPid = new Map();

function describeSocketPurpose(conn, intel) {
  if (conn.scope === 'listening') {
    return `Puerto abierto a la escucha (${conn.proto}:${conn.localPort} en ${conn.localIp})`;
  }
  if (conn.scope === 'loopback') {
    return `Comunicación interna localhost (${conn.localPort} ↔ ${conn.remotePort})`;
  }
  if (conn.scope === 'lan') {
    if (conn.remotePort === '5353') return 'Descubrimiento mDNS en red local (224.0.0.251)';
    if (conn.remotePort === '1900') return 'Descubrimiento SSDP/UPnP en red local';
    return `Tráfico de red local / LAN (${conn.remoteIp}:${conn.remotePort})`;
  }
  return inferTrafficPurpose({
    proto: conn.proto,
    remotePort: conn.remotePort,
    category: intel.category,
    hostname: intel.hostname,
  });
}

async function collectSnapshot() {
  const nowMs = Date.now();
  const { connections: rawConnections, processMap } = await scanAllTrafficAndProcesses();
  const externalConnections = rawConnections.filter((c) => c.scope === 'external');

  const uniqueExternalIps = externalConnections.map((c) => c.remoteIp);
  await intelCache.resolveBatch(uniqueExternalIps);

  const enrichedConnections = rawConnections.map((conn) => {
    const procInfo = processMap.get(conn.pid);
    const services =
      procInfo && Array.isArray(procInfo.services)
        ? procInfo.services.map((s) => s.name)
        : [];
    const isHidden =
      procInfo && typeof procInfo === 'object'
        ? procInfo.visibility
          ? procInfo.visibility === 'hidden'
          : !procInfo.hasWindow
        : true;

    const intel =
      conn.scope === 'external'
        ? intelCache.get(conn.remoteIp)
        : {
            hostname:
              conn.scope === 'loopback'
                ? 'localhost (IPC)'
                : conn.scope === 'lan'
                ? 'Red local (LAN)'
                : 'Puerto en escucha',
            country: conn.scope === 'listening' ? 'Local (Listen)' : 'Local',
            countryCode: 'LOC',
            city: null,
            lat: null,
            lon: null,
            org: conn.scope === 'loopback' ? 'Loopback interno' : conn.scope === 'lan' ? 'Red local' : 'Socket local',
            category: conn.scope,
          };

    const purpose = describeSocketPurpose(conn, intel);

    return {
      ...conn,
      services,
      isHidden,
      hostname: intel.hostname,
      country: intel.country,
      countryCode: intel.countryCode,
      city: intel.city,
      lat: intel.lat,
      lon: intel.lon,
      org: intel.org,
      category: intel.category,
      purpose,
    };
  });

  const byProcKey = new Map();
  for (const conn of enrichedConnections) {
    const key = `${conn.pid}:${conn.processName}`;
    if (!byProcKey.has(key)) byProcKey.set(key, []);
    byProcKey.get(key).push(conn);
  }

  for (const h of processHistory.values()) {
    h.activeTotal = 0;
  }

  for (const [key, conns] of byProcKey.entries()) {
    const first = conns[0];
    const rawProc = processMap.get(first.pid);
    const procMeta =
      rawProc && typeof rawProc === 'object'
        ? rawProc
        : {
            pid: first.pid,
            name: first.processName,
            path: '',
            cmd: '',
            parentName: '',
            hasWindow: false,
            windowTitle: '',
            services: [],
            company: '',
            description: '',
            ioBytes: 0,
          };

    let ioBytesPerSec = 0;
    const prevIo = prevIoByPid.get(first.pid);
    if (prevIo && procMeta.ioBytes >= prevIo.ioBytes) {
      const dt = Math.max(0.5, (nowMs - prevIo.ts) / 1000);
      ioBytesPerSec = Math.round((procMeta.ioBytes - prevIo.ioBytes) / dt);
    }
    prevIoByPid.set(first.pid, { ioBytes: procMeta.ioBytes || 0, ts: nowMs });

    const analysis = analyzeProcessDeep({ proc: procMeta, connections: conns });

    const countries = new Set();
    const domains = new Set();
    for (const c of conns) {
      if (c.scope === 'external') {
        if (c.country) countries.add(c.country);
        domains.add(c.hostname || c.remoteIp);
      }
    }

    const svcTag =
      procMeta.services && procMeta.services.length > 0
        ? ` [${procMeta.services.map((s) => s.name).join(', ')}]`
        : '';

    processHistory.set(key, {
      key,
      pid: first.pid,
      processName: first.processName,
      displayLabel: `${first.processName}${svcTag}`,
      company: procMeta.company || '',
      description: procMeta.description || '',
      path: procMeta.path || '',
      cmd: procMeta.cmd || '',
      parentName: procMeta.parentName || '',
      windowTitle: procMeta.windowTitle || '',
      services: procMeta.services || [],
      isHidden: analysis.isHidden,
      visibility: analysis.visibility,
      ioBytesPerSec,
      activeTotal: conns.length,
      counts: analysis.counts,
      analysis,
      countries: [...countries],
      domains: [...domains],
      connections: conns,
      lastSeen: nowMs,
    });
  }

  const processes = [...processHistory.values()].sort(
    (a, b) =>
      Number(a.pid === 0) - Number(b.pid === 0) ||
      b.counts.external - a.counts.external ||
      b.activeTotal - a.activeTotal ||
      b.counts.telemetry - a.counts.telemetry
  );

  const countriesMap = new Map();
  let telemetryCount = 0;
  let loopbackCount = 0;
  let lanCount = 0;
  let listeningCount = 0;

  for (const conn of enrichedConnections) {
    if (conn.scope === 'loopback') loopbackCount += 1;
    else if (conn.scope === 'lan') lanCount += 1;
    else if (conn.scope === 'listening') listeningCount += 1;
    else if (conn.scope === 'external') {
      if (conn.category === 'telemetry') telemetryCount += 1;
      const countryKey = conn.country || 'Resolviendo...';
      countriesMap.set(countryKey, (countriesMap.get(countryKey) || 0) + 1);
    }
  }

  const countries = [...countriesMap.entries()]
    .map(([country, count]) => ({ country, count }))
    .sort((a, b) => b.count - a.count);

  const mapNodesMap = new Map();
  for (const conn of enrichedConnections) {
    if (conn.scope !== 'external' || conn.lat === null || conn.lon === null) continue;
    let node = mapNodesMap.get(conn.remoteIp);
    if (!node) {
      node = {
        ip: conn.remoteIp,
        hostname: conn.hostname,
        org: conn.org || 'Proveedor desconocido',
        country: conn.country || 'Desconocido',
        city: conn.city || '',
        lat: conn.lat,
        lon: conn.lon,
        category: conn.category,
        purpose: conn.purpose,
        processes: new Set(),
        ports: new Set(),
        count: 0,
      };
      mapNodesMap.set(conn.remoteIp, node);
    }
    node.processes.add(conn.processName);
    node.ports.add(`${conn.proto}:${conn.remotePort}`);
    node.count += 1;
    if (conn.category === 'telemetry') node.category = 'telemetry';
  }

  const mapNodes = [...mapNodesMap.values()]
    .map((n) => ({
      ...n,
      processes: [...n.processes],
      ports: [...n.ports],
    }))
    .sort((a, b) => b.count - a.count);

  const activeProcs = processes.filter((p) => p.activeTotal > 0);
  const hiddenProcsCount = activeProcs.filter((p) => p.isHidden).length;

  const baseSnap = {
    timestamp: new Date().toISOString(),
    origin: intelCache.getOrigin(),
    summary: {
      totalExternal: externalConnections.length,
      totalLoopback: loopbackCount,
      totalLan: lanCount,
      totalListening: listeningCount,
      totalLocal: loopbackCount + lanCount + listeningCount,
      activeApps: activeProcs.length,
      hiddenApps: hiddenProcsCount,
      telemetryCount,
      countriesCount: countries.filter((c) => c.country !== 'Resolviendo...').length,
    },
    processes,
    connections: enrichedConnections,
    countries,
    mapNodes,
    blocks: blockManager.getBlocks(),
  };

  baseSnap.privacyScore = calculatePrivacyScore({
    snapshot: baseSnap,
    guardState: folderGuard?.getState(),
    clipboardState: clipboardVault?.getState(),
    blocks: baseSnap.blocks,
  });

  lastSnapshot = baseSnap;
  return baseSnap;
}

function createTray() {
  const iconPath = path.join(__dirname, '..', 'assets', 'snapaudit-logo.png');
  const iconImg = nativeImage.createFromPath(iconPath);
  const trayImg = iconImg.isEmpty() ? nativeImage.createEmpty() : iconImg.resize({ width: 16, height: 16 });
  tray = new Tray(trayImg);
  const menu = Menu.buildFromTemplate([
    {
      label: 'Abrir SnapAudit',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Vaciar portapapeles',
      click: () => clipboardVault?.wipeNow(),
    },
    { type: 'separator' },
    {
      label: 'Salir',
      click: () => {
        isQuitting = true;
        folderGuard?.disarm();
        app.quit();
      },
    },
  ]);
  tray.setToolTip('SnapAudit — Protección activa');
  tray.setContextMenu(menu);
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0b0c0f',
    icon: path.join(__dirname, '..', 'assets', 'snapaudit-logo.ico'),
    title: 'SnapAudit',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('close', (event) => {
    const minimize = settingsStore?.getAll()?.minimizeToTray ?? true;
    if (!isQuitting && minimize) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

app.whenReady().then(async () => {
  settingsStore = new SettingsStore(app.getPath('userData'));
  const cfg = settingsStore.getAll();

  intelCache = new IpIntelCache();
  blockManager = new BlockManager(app.getPath('userData'));
  diskMonitor = new DiskPulseMonitor();
  clipboardVault = new ClipboardVault(clipboard);
  clipboardVault.autoWipeEnabled = Boolean(cfg.clipboardAutoWipe);
  clipboardVault.autoWipeSeconds = Number(cfg.clipboardWipeSeconds) || 30;

  portSentinel = new PortSentinel();
  folderGuard = new FolderGuard(async (alert) => {
    let suspects = [];
    try {
      const io = await diskMonitor.sampleDiskIo();
      suspects = io.processes.slice(0, 5);
    } catch {}
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('snapaudit:guard-alert', {
        ...alert,
        suspects,
        state: folderGuard.getState(),
      });
    }
    return suspects;
  });

  if (cfg.autoArmFolderGuard) {
    folderGuard.arm();
  }

  // Network & Blocker IPCs
  ipcMain.handle('snapaudit:get-snapshot', () => collectSnapshot());
  ipcMain.handle('snapaudit:get-world-atlas', () => worldAtlas50m);
  ipcMain.handle('snapaudit:block-domain', (_e, domain) => blockManager.blockDomain(domain));
  ipcMain.handle('snapaudit:unblock-domain', (_e, domain) => blockManager.unblockDomain(domain));
  ipcMain.handle('snapaudit:block-process', (_e, name) => blockManager.blockProcess(name));
  ipcMain.handle('snapaudit:unblock-process', (_e, name) => blockManager.unblockProcess(name));
  ipcMain.handle('snapaudit:kill-process', async (_e, pid) => {
    const res = await blockManager.killProcess(pid);
    if (res?.ok && mainWindow && !mainWindow.isDestroyed()) {
      try {
        const snap = await collectSnapshot();
        mainWindow.webContents.send('snapaudit:tick', snap);
      } catch {}
    }
    return res;
  });

  ipcMain.handle('snapaudit:kill-app', async (_e, procName) => {
    const res = await blockManager.killAppByName(procName);
    if (res?.ok && mainWindow && !mainWindow.isDestroyed()) {
      try {
        const snap = await collectSnapshot();
        mainWindow.webContents.send('snapaudit:tick', snap);
      } catch {}
    }
    return res;
  });

  // 1. PhantomStartup IPCs
  ipcMain.handle('snapaudit:scan-startup', () => scanStartupItems());
  ipcMain.handle('snapaudit:toggle-startup', (_e, item, enable) => toggleStartupItem(item, enable));

  // 2. DiskPulse IPCs
  ipcMain.handle('snapaudit:get-disk-pulse', () => diskMonitor.sampleDiskIo());
  ipcMain.handle('snapaudit:scan-heavy-folders', () => diskMonitor.scanHeavyFolders());

  // 3. ClipboardVault IPCs
  ipcMain.handle('snapaudit:clipboard-state', () => clipboardVault.poll());
  ipcMain.handle('snapaudit:clipboard-wipe', () => clipboardVault.wipeNow());
  ipcMain.handle('snapaudit:clipboard-copy-plain', (_e, id) => clipboardVault.copyPlain(id));
  ipcMain.handle('snapaudit:clipboard-copy-json', (_e, id) => clipboardVault.copyAsJson(id));
  ipcMain.handle('snapaudit:clipboard-copy-raw', (_e, id) => clipboardVault.copyRaw(id));
  ipcMain.handle('snapaudit:clipboard-autowipe', (_e, enabled) => clipboardVault.setAutoWipe(enabled));
  ipcMain.handle('snapaudit:clipboard-clear-history', () => clipboardVault.clearHistory());

  // 4. FolderGuard IPCs
  ipcMain.handle('snapaudit:guard-state', () => folderGuard.getState());
  ipcMain.handle('snapaudit:guard-arm', (_e, folders) => folderGuard.arm(folders));
  ipcMain.handle('snapaudit:guard-disarm', () => folderGuard.disarm());
  ipcMain.handle('snapaudit:guard-simulate', async () => {
    await folderGuard.simulateTest();
    return folderGuard.getState();
  });
  ipcMain.handle('snapaudit:guard-clear-alerts', () => folderGuard.clearAlerts());

  // 5. PortSentinel IPCs
  ipcMain.handle('snapaudit:scan-sensors', () => portSentinel.scanSensorsAndUsb());

  // 6. Settings, License & Report Export IPCs
  ipcMain.handle('snapaudit:get-settings', () => settingsStore.getAll());
  ipcMain.handle('snapaudit:update-settings', (_e, partial) => {
    const updated = settingsStore.update(partial);
    clipboardVault.setAutoWipe(updated.clipboardAutoWipe);
    clipboardVault.autoWipeSeconds = updated.clipboardWipeSeconds;
    if (typeof partial.startWithWindows === 'boolean' && app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: updated.startWithWindows });
    }
    return updated;
  });

  ipcMain.handle('snapaudit:export-report', async (_e, format = 'html') => {
    const ext = format === 'json' ? 'json' : 'html';
    const defaultName = `SnapAudit-Informe-${new Date().toISOString().slice(0, 10)}.${ext}`;
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar informe de auditoría',
      defaultPath: path.join(app.getPath('desktop'), defaultName),
      filters: [
        ext === 'json'
          ? { name: 'JSON', extensions: ['json'] }
          : { name: 'Informe HTML', extensions: ['html'] },
      ],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };

    const snap = lastSnapshot || (await collectSnapshot());
    const [startupItems, sensorData] = await Promise.all([
      scanStartupItems(),
      portSentinel.scanSensorsAndUsb(),
    ]);
    const guardState = folderGuard.getState();

    if (ext === 'json') {
      fs.writeFileSync(
        res.filePath,
        JSON.stringify({ snapshot: snap, startupItems, guardState, sensorData }, null, 2),
        'utf-8'
      );
    } else {
      const html = generateHtmlReport({
        snapshot: snap,
        startupItems,
        guardState,
        sensorData,
        scoreInfo: snap.privacyScore,
      });
      fs.writeFileSync(res.filePath, html, 'utf-8');
    }
    return { ok: true, filePath: res.filePath };
  });

  createWindow();
  createTray();

  let isCollecting = false;
  setInterval(async () => {
    if (isCollecting || !mainWindow || mainWindow.isDestroyed() || !mainWindow.isVisible() || mainWindow.isMinimized()) {
      return;
    }
    isCollecting = true;
    try {
      const snap = await collectSnapshot();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('snapaudit:tick', snap);
      }
    } catch {} finally {
      isCollecting = false;
    }
  }, 6000);

  // Clipboard guard loop (cada 2s y solo envía a UI si la ventana es visible)
  setInterval(() => {
    try {
      const clipState = clipboardVault.poll();
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
        mainWindow.webContents.send('snapaudit:clipboard', clipState);
      }
    } catch {}
  }, 2000);
});

app.on('before-quit', () => {
  isQuitting = true;
  folderGuard?.disarm();
  shutdownPsWorker();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});
