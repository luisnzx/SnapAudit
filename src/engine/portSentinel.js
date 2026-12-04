const { execFile } = require('child_process');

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

/**
 * Converts Windows FILETIME (100ns intervals since 1601-01-01) to Unix ms.
 */
function fileTimeToUnixMs(ft) {
  const n = Number(ft);
  if (!Number.isFinite(n) || n <= 0) return null;
  const ms = Math.floor(n / 10000 - 11644473600000);
  if (ms <= 0 || ms > Date.now() + 86400000) return null;
  return ms;
}

function cleanCapabilityAppName(rawChildName) {
  const decoded = String(rawChildName || '').replace(/#/g, '\\');
  const parts = decoded.split('\\');
  const exe = parts[parts.length - 1] || decoded;
  return { appName: exe, fullPath: decoded };
}

class PortSentinel {
  constructor() {
    this.knownDeviceIds = null;
    this.usbEvents = []; // { timestamp, type: 'connected'|'removed', name, className, instanceId, riskHint }
  }

  async scanSensorsAndUsb() {
    const psScript = `
function Read-CapStore($sensor) {
  $out = @()
  $basePaths = @(
    "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\$sensor\\NonPackaged\\*",
    "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\$sensor\\*"
  )
  foreach ($bp in $basePaths) {
    Get-ItemProperty -Path $bp -ErrorAction SilentlyContinue | ForEach-Object {
      if ($_.PSChildName -ne 'NonPackaged' -and $null -ne $_.LastUsedTimeStart) {
        $out += [PSCustomObject]@{
          sensor = $sensor
          rawName = $_.PSChildName
          start = [string]$_.LastUsedTimeStart
          stop = [string]$_.LastUsedTimeStop
        }
      }
    }
  }
  return $out
}

$mic = @(Read-CapStore 'microphone')
$cam = @(Read-CapStore 'webcam')
$loc = @(Read-CapStore 'location')

$devs = @()
try {
  $devs = Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object {
    $_.Class -in @('USB', 'Camera', 'Image', 'AudioEndpoint', 'HIDClass', 'Keyboard')
  } | Select-Object FriendlyName,Class,Manufacturer,InstanceId | Select-Object -First 60
} catch {}

[PSCustomObject]@{
  access = @($mic + $cam + $loc)
  devices = @($devs)
} | ConvertTo-Json -Compress -Depth 4
`;

    const raw = await execPs(psScript, 5500);
    if (!raw.trim()) {
      return { accessEvents: [], devices: [], usbEvents: this.usbEvents };
    }

    try {
      const parsed = JSON.parse(raw);
      const rawAccess = Array.isArray(parsed.access) ? parsed.access : [];
      const rawDevices = Array.isArray(parsed.devices) ? parsed.devices : [];

      const accessEvents = rawAccess
        .map((item) => {
          const { appName, fullPath } = cleanCapabilityAppName(item.rawName);
          const startMs = fileTimeToUnixMs(item.start);
          const stopMs = fileTimeToUnixMs(item.stop);
          const isActiveNow = Boolean(startMs && (!stopMs || item.stop === '0'));
          return {
            sensor: item.sensor, // 'microphone' | 'webcam' | 'location'
            appName,
            fullPath,
            startMs,
            stopMs,
            isActiveNow,
          };
        })
        .filter((e) => e.startMs !== null)
        .sort((a, b) => Number(b.isActiveNow) - Number(a.isActiveNow) || (b.startMs || 0) - (a.startMs || 0));

      const devices = rawDevices.map((d) => ({
        name: d.FriendlyName || d.InstanceId,
        className: d.Class || 'USB',
        manufacturer: d.Manufacturer || 'Genérico',
        instanceId: d.InstanceId || '',
      }));

      // Detect newly plugged or removed USB/HID/Camera devices since startup
      const currentIds = new Map(devices.map((d) => [d.instanceId, d]));
      if (this.knownDeviceIds !== null) {
        for (const [id, dev] of currentIds.entries()) {
          if (!this.knownDeviceIds.has(id)) {
            const isKeyboard = dev.className === 'Keyboard' || dev.className === 'HIDClass';
            this.usbEvents.unshift({
              timestamp: Date.now(),
              type: 'connected',
              name: dev.name,
              className: dev.className,
              instanceId: id,
              riskHint: isKeyboard
                ? 'Nuevo dispositivo HID/Teclado detectado (verifica si conectaste un teclado o posible BadUSB)'
                : 'Nuevo dispositivo USB/periférico conectado',
            });
          }
        }
        for (const [id, dev] of this.knownDeviceIds.entries()) {
          if (!currentIds.has(id)) {
            this.usbEvents.unshift({
              timestamp: Date.now(),
              type: 'removed',
              name: dev.name,
              className: dev.className,
              instanceId: id,
              riskHint: 'Dispositivo desconectado',
            });
          }
        }
        if (this.usbEvents.length > 30) this.usbEvents.length = 30;
      }
      this.knownDeviceIds = currentIds;

      return {
        accessEvents: accessEvents.slice(0, 60),
        devices,
        usbEvents: this.usbEvents,
      };
    } catch {
      return { accessEvents: [], devices: [], usbEvents: this.usbEvents };
    }
  }
}

module.exports = {
  fileTimeToUnixMs,
  cleanCapabilityAppName,
  PortSentinel,
};
