const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_SETTINGS = {
  language: 'en',
  minimizeToTray: false,
  startWithWindows: false,
  autoArmFolderGuard: false,
  clipboardAutoWipe: true,
  clipboardWipeSeconds: 30,
  licenseKey: '',
};

/**
 * Validates an offline SnapAudit license key formatted as:
 * SNAP-XXXX-XXXX-CCCC where CCCC is the first 4 hex chars of sha256("SNAPAUDIT|" + XXXX-XXXX).
 */
function generateLicenseKey(seed) {
  const clean = String(seed || crypto.randomBytes(4).toString('hex'))
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .padEnd(8, '0')
    .slice(0, 8);
  const part1 = clean.slice(0, 4);
  const part2 = clean.slice(4, 8);
  const sig = crypto
    .createHash('sha256')
    .update(`SNAPAUDIT|${part1}-${part2}`)
    .digest('hex')
    .slice(0, 4)
    .toUpperCase();
  return `SNAP-${part1}-${part2}-${sig}`;
}

function validateLicenseKey(key) {
  const trimmed = String(key || '').trim().toUpperCase();
  const match = trimmed.match(/^SNAP-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/);
  if (!match) {
    return { valid: false, tier: 'Evaluación', key: '' };
  }
  const expectedSig = crypto
    .createHash('sha256')
    .update(`SNAPAUDIT|${match[1]}-${match[2]}`)
    .digest('hex')
    .slice(0, 4)
    .toUpperCase();

  if (match[3] !== expectedSig) {
    return { valid: false, tier: 'Evaluación', key: '' };
  }
  return { valid: true, tier: 'Pro', key: trimmed };
}

class SettingsStore {
  constructor(storageDir) {
    this.storageDir = storageDir;
    this.filePath = path.join(storageDir, 'snapaudit-settings.json');
    this.settings = this._load();
  }

  _load() {
    try {
      if (!fs.existsSync(this.storageDir)) {
        fs.mkdirSync(this.storageDir, { recursive: true });
      }
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        return { ...DEFAULT_SETTINGS, ...parsed };
      }
    } catch {}
    return { ...DEFAULT_SETTINGS };
  }

  save() {
    try {
      if (!fs.existsSync(this.storageDir)) {
        fs.mkdirSync(this.storageDir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.settings, null, 2), 'utf-8');
    } catch {}
  }

  getAll() {
    const license = validateLicenseKey(this.settings.licenseKey);
    return {
      ...this.settings,
      license,
    };
  }

  update(partial) {
    this.settings = {
      ...this.settings,
      ...partial,
      clipboardWipeSeconds: Math.max(
        5,
        Math.min(300, Number(partial.clipboardWipeSeconds ?? this.settings.clipboardWipeSeconds) || 30)
      ),
    };
    this.save();
    return this.getAll();
  }
}

module.exports = {
  DEFAULT_SETTINGS,
  generateLicenseKey,
  validateLicenseKey,
  SettingsStore,
};
