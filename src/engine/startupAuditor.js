const { execFile } = require('child_process');

function execPs(script, timeout = 6000) {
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

function runElevatedPs(script) {
  return new Promise((resolve) => {
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}'`,
      ],
      { timeout: 30000 },
      (err) => resolve(!err)
    );
  });
}

function explainStartupItem(item) {
  const txt = `${item.name} ${item.command} ${item.publisher}`.toLowerCase();
  if (/steam|epic|riot|battle\.net|gog/i.test(txt)) {
    return 'Lanzador de videojuegos: suele comprobar actualizaciones y ejecutar telemetría al iniciar sesión.';
  }
  if (/discord|teams|slack|telegram|whatsapp/i.test(txt)) {
    return 'Mensajería: se queda en segundo plano recibiendo notificaciones.';
  }
  if (/onedrive|dropbox|google.*drive|mega/i.test(txt)) {
    return 'Sincronización en la nube: vigila carpetas y sube/baja archivos continuamente.';
  }
  if (/edge|chrome|brave|opera|updater/i.test(txt)) {
    return 'Actualizador o precarga de navegador en segundo plano.';
  }
  if (/nvidia|amd|radeon|realtek|logitech|razer|corsair/i.test(txt)) {
    return 'Software de hardware/periféricos o controlador.';
  }
  if (/security|defender|antivirus|vanguard/i.test(txt)) {
    return 'Componente de seguridad o anti-cheat del sistema.';
  }
  if (item.source === 'ScheduledTask') {
    return 'Tarea programada que se dispara automáticamente por evento o calendario.';
  }
  if (item.source === 'Service') {
    return 'Servicio de terceros con inicio automático en Windows.';
  }
  return 'Programa configurado para arrancar automáticamente con Windows.';
}

async function scanStartupItems() {
  const psScript = `
$items = @()

$regPaths = @(
  @{ path = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; scope = 'Usuario (HKCU)'; hive = 'HKCU' },
  @{ path = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce'; scope = 'Usuario RunOnce'; hive = 'HKCU' },
  @{ path = 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; scope = 'Sistema (HKLM)'; hive = 'HKLM' },
  @{ path = 'HKLM:\\Software\\WOW6432Node\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; scope = 'Sistema 32-bit (HKLM)'; hive = 'HKLM' },
  @{ path = 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce'; scope = 'Sistema RunOnce'; hive = 'HKLM' }
)

foreach ($rp in $regPaths) {
  if (Test-Path $rp.path) {
    $props = Get-ItemProperty -Path $rp.path -ErrorAction SilentlyContinue
    if ($props) {
      foreach ($p in $props.PSObject.Properties) {
        if ($p.Name -notin @('PSPath','PSParentPath','PSChildName','PSDrive','PSProvider')) {
          $items += [PSCustomObject]@{
            id = "reg|" + $rp.path + "|" + $p.Name
            name = $p.Name
            command = [string]$p.Value
            source = 'Registry'
            location = $rp.scope
            regPath = $rp.path
            hive = $rp.hive
            enabled = $true
            publisher = ''
          }
        }
      }
    }
  }
}

# Startup folders
$folders = @(
  @{ dir = [Environment]::GetFolderPath('Startup'); loc = 'Carpeta Inicio Usuario' },
  @{ dir = [Environment]::GetFolderPath('CommonStartup'); loc = 'Carpeta Inicio Global' }
)
foreach ($f in $folders) {
  if ($f.dir -and (Test-Path $f.dir)) {
    Get-ChildItem -Path $f.dir -File -ErrorAction SilentlyContinue | ForEach-Object {
      if ($_.Name -ne 'desktop.ini') {
        $items += [PSCustomObject]@{
          id = "folder|" + $_.FullName
          name = $_.BaseName
          command = $_.FullName
          source = 'StartupFolder'
          location = $f.loc
          regPath = ''
          hive = 'USER'
          enabled = $true
          publisher = ''
        }
      }
    }
  }
}

# Third-party Scheduled Tasks (non-Microsoft root)
try {
  Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object {
    $_.TaskPath -notlike '\\Microsoft\\*'
  } | Select-Object -First 45 | ForEach-Object {
    $act = ($_.Actions | ForEach-Object { ($_.Execute + ' ' + $_.Arguments).Trim() }) -join '; '
    $items += [PSCustomObject]@{
      id = "task|" + $_.TaskPath + $_.TaskName
      name = $_.TaskName
      command = $act
      source = 'ScheduledTask'
      location = $_.TaskPath
      regPath = ''
      hive = 'TASK'
      enabled = ($_.State -ne 'Disabled')
      publisher = [string]$_.Author
    }
  }
} catch {}

# Non-Microsoft Auto Services
try {
  Get-CimInstance Win32_Service -Filter "StartMode='Auto'" -ErrorAction SilentlyContinue | Where-Object {
    $_.PathName -and $_.PathName -notlike '*\\Windows\\System32\\*' -and $_.PathName -notlike '*\\Windows\\SysWOW64\\*'
  } | Select-Object -First 35 | ForEach-Object {
    $items += [PSCustomObject]@{
      id = "svc|" + $_.Name
      name = $_.DisplayName
      serviceName = $_.Name
      command = $_.PathName
      source = 'Service'
      location = 'Servicio Auto (' + $_.State + ')'
      regPath = ''
      hive = 'SVC'
      enabled = ($_.State -eq 'Running')
      publisher = ''
    }
  }
} catch {}

$items | ConvertTo-Json -Compress -Depth 3
`;

  const raw = await execPs(psScript, 7000);
  if (!raw.trim()) return [];

  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.map((item) => ({
      ...item,
      explanation: explainStartupItem(item),
    }));
  } catch {
    return [];
  }
}

async function toggleStartupItem(item, enable) {
  if (!item) return { ok: false, error: 'Elemento inválido' };

  if (item.source === 'ScheduledTask') {
    const safeName = String(item.name || '').replace(/'/g, "''");
    const safePath = String(item.location || '\\').replace(/'/g, "''");
    const cmd = enable
      ? `Enable-ScheduledTask -TaskName '${safeName}' -TaskPath '${safePath}'`
      : `Disable-ScheduledTask -TaskName '${safeName}' -TaskPath '${safePath}'`;
    const ok = await runElevatedPs(cmd);
    return ok ? { ok: true } : { ok: false, error: 'Permiso denegado o tarea protegida (UAC)' };
  }

  if (item.source === 'Registry' && !enable) {
    const safePath = String(item.regPath || '').replace(/'/g, "''");
    const safeName = String(item.name || '').replace(/'/g, "''");
    const cmd = `Remove-ItemProperty -Path '${safePath}' -Name '${safeName}' -ErrorAction Stop`;
    if (item.hive === 'HKCU') {
      const out = await execPs(`${cmd}; Write-Output 'OK'`, 3000);
      return out.includes('OK') ? { ok: true } : { ok: false, error: 'No se pudo quitar del registro' };
    }
    const ok = await runElevatedPs(cmd);
    return ok ? { ok: true } : { ok: false, error: 'Requiere permiso UAC' };
  }

  return { ok: false, error: 'Acción no soportada para este tipo de elemento' };
}

module.exports = {
  explainStartupItem,
  scanStartupItems,
  toggleStartupItem,
};
