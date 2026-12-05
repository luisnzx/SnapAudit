const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const HOSTS_PATH = 'C:\\Windows\\System32\\drivers\\etc\\hosts';

function sanitizeDomain(domain) {
  return String(domain || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, '');
}

function sanitizeProcessName(name) {
  return String(name || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '');
}

function runElevatedPowerShell(script) {
  return new Promise((resolve) => {
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `$p = Start-Process powershell.exe -Verb RunAs -PassThru -Wait -WindowStyle Hidden -ArgumentList '-NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}'; exit $p.ExitCode`,
      ],
      { timeout: 30000 },
      (err) => {
        resolve(!err);
      }
    );
  });
}

class BlockManager {
  constructor(storageDir) {
    this.storageDir = storageDir;
    this.filePath = path.join(storageDir, 'snapaudit-blocks.json');
    this.state = this._load();
  }

  _load() {
    try {
      if (!fs.existsSync(this.storageDir)) {
        fs.mkdirSync(this.storageDir, { recursive: true });
      }
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        return {
          domains: Array.isArray(parsed.domains) ? parsed.domains : [],
          processes: Array.isArray(parsed.processes) ? parsed.processes : [],
        };
      }
    } catch {
      // Fallback
    }
    return { domains: [], processes: [] };
  }

  _save() {
    try {
      if (!fs.existsSync(this.storageDir)) {
        fs.mkdirSync(this.storageDir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch {
      // Ignore
    }
  }

  getBlocks() {
    return this.state;
  }

  async blockDomain(rawDomain) {
    const domain = sanitizeDomain(rawDomain);
    if (!domain) return { ok: false, error: 'Dominio inválido' };

    const psScript = `
$hosts = '${HOSTS_PATH}'
$entry = "0.0.0.0 ${domain} # SnapAudit-Block"
$content = Get-Content -Path $hosts -ErrorAction SilentlyContinue
if (-not ($content -match [regex]::Escape("${domain} # SnapAudit-Block"))) {
  Add-Content -Path $hosts -Value $entry
}
ipconfig /flushdns | Out-Null
`;
    const ok = await runElevatedPowerShell(psScript);
    if (!ok) return { ok: false, error: 'Permiso denegado o cancelado (UAC)' };

    if (!this.state.domains.includes(domain)) {
      this.state.domains.push(domain);
      this._save();
    }
    return { ok: true, blocks: this.state };
  }

  async unblockDomain(rawDomain) {
    const domain = sanitizeDomain(rawDomain);
    if (!domain) return { ok: false, error: 'Dominio inválido' };

    const psScript = `
$hosts = '${HOSTS_PATH}'
$lines = Get-Content -Path $hosts -ErrorAction SilentlyContinue | Where-Object { $_ -notmatch [regex]::Escape("${domain} # SnapAudit-Block") }
Set-Content -Path $hosts -Value $lines
ipconfig /flushdns | Out-Null
`;
    const ok = await runElevatedPowerShell(psScript);
    if (!ok) return { ok: false, error: 'Permiso denegado o cancelado (UAC)' };

    this.state.domains = this.state.domains.filter((d) => d !== domain);
    this._save();
    return { ok: true, blocks: this.state };
  }

  async blockProcess(rawName) {
    const procName = sanitizeProcessName(rawName);
    const lookupName = String(rawName || '').trim().replace(/[^a-zA-Z0-9 ._-]/g, '');
    if (!procName || !lookupName) return { ok: false, error: 'Proceso inválido' };
    const ruleName = `SnapAudit Block ${procName}`;

    // Resolve executable path via Get-Process, then add Windows Firewall outbound rule
    const psScript = `
$base = [System.IO.Path]::GetFileNameWithoutExtension("${lookupName}")
$p = Get-Process -Name $base -ErrorAction SilentlyContinue | Select-Object -First 1
if ($p -and $p.Path) {
  netsh advfirewall firewall delete rule name="${ruleName}" | Out-Null
  netsh advfirewall firewall add rule name="${ruleName}" dir=out action=block program="$($p.Path)" enable=yes | Out-Null
} else {
  exit 1
}
`;
    const ok = await runElevatedPowerShell(psScript);
    if (!ok) {
      return {
        ok: false,
        error: 'No se pudo aplicar la regla (requiere UAC y ruta accesible del proceso)',
      };
    }

    if (!this.state.processes.includes(procName)) {
      this.state.processes.push(procName);
      this._save();
    }
    return { ok: true, blocks: this.state };
  }

  async unblockProcess(rawName) {
    const procName = sanitizeProcessName(rawName);
    if (!procName) return { ok: false, error: 'Proceso inválido' };
    const ruleName = `SnapAudit Block ${procName}`;

    const psScript = `netsh advfirewall firewall delete rule name="${ruleName}" | Out-Null`;
    const ok = await runElevatedPowerShell(psScript);
    if (!ok) return { ok: false, error: 'Permiso denegado o cancelado (UAC)' };

    this.state.processes = this.state.processes.filter((p) => p !== procName);
    this._save();
    return { ok: true, blocks: this.state };
  }

  async killProcess(pid) {
    const numPid = Number.parseInt(pid, 10);
    if (!Number.isFinite(numPid) || numPid <= 4) {
      return { ok: false, error: 'PID crítico del sistema o inválido' };
    }

    const directOk = await new Promise((resolve) => {
      execFile('taskkill', ['/PID', String(numPid), '/T', '/F'], { timeout: 4000 }, (err) => {
        resolve(!err);
      });
    });

    if (directOk) return { ok: true };

    const elevatedOk = await runElevatedPowerShell(`taskkill /PID ${numPid} /T /F`);
    if (!elevatedOk) {
      return { ok: false, error: 'No se pudo terminar el proceso (requiere permisos o ya cerró)' };
    }
    return { ok: true };
  }

  async killAppByName(rawName) {
    const lookupName = String(rawName || '').trim().replace(/[^a-zA-Z0-9 ._-]/g, '');
    if (!lookupName) return { ok: false, error: 'Invalid process name' };

    const directOk = await new Promise((resolve) => {
      execFile('taskkill', ['/IM', lookupName, '/T', '/F'], { timeout: 5000 }, (err) => {
        resolve(!err);
      });
    });
    if (directOk) return { ok: true };

    const elevatedOk = await runElevatedPowerShell(`taskkill /IM "${lookupName}" /T /F`);
    if (!elevatedOk) {
      return { ok: false, error: 'Could not terminate app (requires UAC or already closed)' };
    }
    return { ok: true };
  }
}

module.exports = {
  sanitizeDomain,
  sanitizeProcessName,
  BlockManager,
};
