const { execFile } = require('child_process');
const os = require('os');
const path = require('path');

function execPs(script, timeout = 5000) {
  return new Promise((resolve) => {
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { timeout, maxBuffer: 6 * 1024 * 1024 },
      (err, stdout) => {
        if (err) {
          resolve('');
          return;
        }
        resolve(stdout || '');
      }
    );
  });
}

class DiskPulseMonitor {
  constructor() {
    this.prevByPid = new Map(); // pid -> { readBytes, writeBytes, ts }
    this.sessionTotals = new Map(); // name -> { readBytes, writeBytes }
    this.cachedDrives = [];
    this.lastDriveCheck = 0;
  }

  async sampleDiskIo() {
    const now = Date.now();
    const psScript = `
Get-CimInstance Win32_Process | Select-Object ProcessId,Name,ExecutablePath,ReadTransferCount,WriteTransferCount | ConvertTo-Json -Compress
`;
    const raw = await execPs(psScript, 4000);
    const writers = [];

    if (raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        for (const p of arr) {
          const pid = p.ProcessId;
          const readBytes = Number(p.ReadTransferCount) || 0;
          const writeBytes = Number(p.WriteTransferCount) || 0;
          const prev = this.prevByPid.get(pid);

          let readPerSec = 0;
          let writePerSec = 0;
          if (prev && readBytes >= prev.readBytes && writeBytes >= prev.writeBytes) {
            const dt = Math.max(0.5, (now - prev.ts) / 1000);
            const dRead = readBytes - prev.readBytes;
            const dWrite = writeBytes - prev.writeBytes;
            readPerSec = Math.round(dRead / dt);
            writePerSec = Math.round(dWrite / dt);

            const key = p.Name || `PID ${pid}`;
            const cur = this.sessionTotals.get(key) || { readBytes: 0, writeBytes: 0 };
            cur.readBytes += dRead;
            cur.writeBytes += dWrite;
            this.sessionTotals.set(key, cur);
          }

          this.prevByPid.set(pid, { readBytes, writeBytes, ts: now });

          const tot = this.sessionTotals.get(p.Name || `PID ${pid}`) || { readBytes: 0, writeBytes: 0 };
          if (readPerSec > 0 || writePerSec > 0 || tot.writeBytes > 1024 * 100) {
            writers.push({
              pid,
              name: p.Name || `PID ${pid}`,
              path: p.ExecutablePath || '',
              readPerSec,
              writePerSec,
              totalPerSec: readPerSec + writePerSec,
              sessionReadBytes: tot.readBytes,
              sessionWriteBytes: tot.writeBytes,
            });
          }
        }
      } catch {
        // Ignore parse error
      }
    }

    // Refresh drives every 15s
    if (now - this.lastDriveCheck > 15000 || this.cachedDrives.length === 0) {
      this.lastDriveCheck = now;
      this.cachedDrives = await this._getDrivesInfo();
    }

    writers.sort((a, b) => b.totalPerSec - a.totalPerSec || b.sessionWriteBytes - a.sessionWriteBytes);

    let totalReadPerSec = 0;
    let totalWritePerSec = 0;
    for (const w of writers) {
      totalReadPerSec += w.readPerSec;
      totalWritePerSec += w.writePerSec;
    }

    return {
      totalReadPerSec,
      totalWritePerSec,
      drives: this.cachedDrives,
      processes: writers.slice(0, 40),
    };
  }

  async _getDrivesInfo() {
    const psScript = `
$vols = Get-Volume | Where-Object { $_.DriveLetter } | ForEach-Object {
  [PSCustomObject]@{
    letter = [string]$_.DriveLetter
    label = [string]$_.FileSystemLabel
    sizeBytes = [double]$_.Size
    freeBytes = [double]$_.SizeRemaining
    health = [string]$_.HealthStatus
  }
}
$phys = @()
try {
  $phys = Get-PhysicalDisk | ForEach-Object {
    $rel = $null
    try { $rel = $_ | Get-StorageReliabilityCounter -ErrorAction SilentlyContinue } catch {}
    [PSCustomObject]@{
      model = [string]$_.FriendlyName
      mediaType = [string]$_.MediaType
      health = [string]$_.HealthStatus
      tempC = if ($rel -and $rel.Temperature) { [int]$rel.Temperature } else { $null }
      wear = if ($rel -and $null -ne $rel.Wear) { [int]$rel.Wear } else { $null }
    }
  }
} catch {}
[PSCustomObject]@{ volumes = @($vols); disks = @($phys) } | ConvertTo-Json -Compress -Depth 4
`;
    const raw = await execPs(psScript, 5000);
    if (!raw.trim()) return { volumes: [], disks: [] };
    try {
      return JSON.parse(raw);
    } catch {
      return { volumes: [], disks: [] };
    }
  }

  async scanHeavyFolders() {
    const home = os.homedir();
    const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const targets = [
      { label: 'Descargas', path: path.join(home, 'Downloads') },
      { label: 'Temp de Windows (Usuario)', path: path.join(localAppData, 'Temp') },
      { label: 'Caché npm', path: path.join(localAppData, 'npm-cache') },
      { label: 'Caché Electron / Chromium', path: path.join(localAppData, 'electron') },
      { label: 'Caché Brave / Chrome', path: path.join(localAppData, 'BraveSoftware') },
    ];

    const psScript = `
$targets = '${JSON.stringify(targets).replace(/'/g, "''")}' | ConvertFrom-Json
$res = foreach ($t in $targets) {
  if (Test-Path $t.path) {
    $sum = (Get-ChildItem -LiteralPath $t.path -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    [PSCustomObject]@{
      label = $t.label
      path = $t.path
      sizeBytes = if ($sum) { [double]$sum } else { 0 }
    }
  }
}
$res | ConvertTo-Json -Compress
`;
    const raw = await execPs(psScript, 10000);
    if (!raw.trim()) return [];
    try {
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      return arr.sort((a, b) => b.sizeBytes - a.sizeBytes);
    } catch {
      return [];
    }
  }
}

module.exports = {
  DiskPulseMonitor,
};
