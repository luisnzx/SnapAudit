const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const CANARY_FILENAME = '.snapaudit_guard_canary.txt';
const CANARY_CONTENT =
  'SnapAudit FolderGuard Honeypot Canary File. Do not modify or delete manually while armed.\n';

function getDefaultFolders() {
  const home = os.homedir();
  return [
    { key: 'documents', label: 'Documentos', dir: path.join(home, 'Documents') },
    { key: 'desktop', label: 'Escritorio', dir: path.join(home, 'Desktop') },
    { key: 'pictures', label: 'Imágenes', dir: path.join(home, 'Pictures') },
  ].filter((f) => fs.existsSync(f.dir));
}

function setHiddenAttribute(filePath) {
  if (process.platform !== 'win32') return;
  execFile('attrib', ['+h', filePath], { timeout: 2000 }, () => {});
}

class FolderGuard {
  constructor(onAlertCallback) {
    this.armed = false;
    this.watchers = [];
    this.watchedFolders = [];
    this.alerts = [];
    this.onAlertCallback = onAlertCallback;
    this._ignoreWrites = false;
  }

  arm(folderKeys = null) {
    this.disarm();
    const available = getDefaultFolders();
    const selected = folderKeys
      ? available.filter((f) => folderKeys.includes(f.key))
      : available;

    this._ignoreWrites = true;
    for (const folder of selected) {
      const canaryPath = path.join(folder.dir, CANARY_FILENAME);
      try {
        if (!fs.existsSync(canaryPath)) {
          fs.writeFileSync(canaryPath, CANARY_CONTENT, 'utf-8');
          setHiddenAttribute(canaryPath);
        }
        const watcher = fs.watch(folder.dir, (eventType, filename) => {
          if (this._ignoreWrites) return;
          if (filename && filename.toLowerCase() === CANARY_FILENAME.toLowerCase()) {
            this._triggerAlert({
              folder: folder.label,
              file: canaryPath,
              eventType,
              simulated: false,
            });
          }
        });
        this.watchers.push(watcher);
        this.watchedFolders.push({ ...folder, canaryPath });
      } catch {
        // Folder not writable
      }
    }
    setTimeout(() => {
      this._ignoreWrites = false;
    }, 500);

    this.armed = this.watchers.length > 0;
    return this.getState();
  }

  disarm() {
    this._ignoreWrites = true;
    for (const w of this.watchers) {
      try {
        w.close();
      } catch {}
    }
    this.watchers = [];

    for (const f of this.watchedFolders) {
      try {
        if (fs.existsSync(f.canaryPath)) {
          fs.unlinkSync(f.canaryPath);
        }
      } catch {}
    }
    this.watchedFolders = [];
    this.armed = false;
    this._ignoreWrites = false;
    return this.getState();
  }

  async _triggerAlert({ folder, file, eventType, simulated }) {
    const alert = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      timestamp: Date.now(),
      folder,
      file,
      eventType,
      simulated,
      suspects: [],
    };

    if (typeof this.onAlertCallback === 'function') {
      try {
        alert.suspects = await this.onAlertCallback(alert);
      } catch {}
    }

    this.alerts.unshift(alert);
    if (this.alerts.length > 25) this.alerts.pop();
    return alert;
  }

  async simulateTest() {
    const target = this.watchedFolders[0] || getDefaultFolders()[0];
    return this._triggerAlert({
      folder: target ? target.label : 'Documentos',
      file: target ? path.join(target.dir, CANARY_FILENAME) : CANARY_FILENAME,
      eventType: 'change (simulacro)',
      simulated: true,
    });
  }

  clearAlerts() {
    this.alerts = [];
    return this.getState();
  }

  getState() {
    return {
      armed: this.armed,
      availableFolders: getDefaultFolders().map((f) => ({ key: f.key, label: f.label, dir: f.dir })),
      watchedFolders: this.watchedFolders.map((f) => ({ key: f.key, label: f.label, dir: f.dir })),
      alerts: this.alerts,
    };
  }
}

module.exports = {
  CANARY_FILENAME,
  FolderGuard,
};
