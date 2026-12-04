const { execFile } = require('child_process');

/**
 * Classifies an IP/address into: 'listening' | 'loopback' | 'lan' | 'external'
 */
function classifyAddressScope(ip, state) {
  if (!ip) return 'listening';
  const clean = ip.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();

  if (
    state === 'LISTENING' ||
    clean === '*' ||
    clean === '0.0.0.0' ||
    clean === '::'
  ) {
    return 'listening';
  }

  if (clean === '127.0.0.1' || clean === '::1' || clean.startsWith('127.')) {
    return 'loopback';
  }

  // Private LAN, Link-local, Multicast (mDNS 224.0.0.251, SSDP 239.255.255.250), Broadcast
  if (
    clean.startsWith('10.') ||
    clean.startsWith('192.168.') ||
    clean.startsWith('169.254.') ||
    clean.startsWith('224.') ||
    clean.startsWith('239.') ||
    clean === '255.255.255.255' ||
    clean.startsWith('fe80:') ||
    clean.startsWith('fc00:') ||
    clean.startsWith('fd') ||
    clean.startsWith('ff0')
  ) {
    return 'lan';
  }

  if (clean.startsWith('172.')) {
    const second = Number.parseInt(clean.split('.')[1], 10);
    if (second >= 16 && second <= 31) return 'lan';
  }

  return 'external';
}

function isPrivateOrLoopback(ip) {
  const scope = classifyAddressScope(ip, '');
  return scope !== 'external';
}

function splitHostPort(addr) {
  if (!addr || addr === '*:*') return { ip: '*', port: '*' };
  if (addr.startsWith('[')) {
    const endBracket = addr.indexOf(']');
    if (endBracket !== -1) {
      const ip = addr.slice(1, endBracket);
      const port = addr.slice(endBracket + 2) || '*';
      return { ip, port };
    }
  }
  const lastColon = addr.lastIndexOf(':');
  if (lastColon === -1) return { ip: addr, port: '*' };
  return {
    ip: addr.slice(0, lastColon),
    port: addr.slice(lastColon + 1),
  };
}

function parseTasklistCsv(csvText) {
  const map = new Map();
  const lines = csvText.split(/\r?\n/);
  for (const line of lines) {
    if (!line.trim()) continue;
    const match = line.match(/^"([^"]+)","(\d+)"/);
    if (match) {
      map.set(Number.parseInt(match[2], 10), match[1]);
    }
  }
  return map;
}

/**
 * Parses ALL sockets from `netstat -ano` (TCP active, LISTENING, TIME_WAIT, CLOSE_WAIT, UDP).
 */
function parseNetstatOutput(text, processMap) {
  const connections = [];
  const lines = text.split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    const proto = parts[0];

    if (proto === 'TCP' && parts.length >= 5) {
      const local = splitHostPort(parts[1]);
      const remote = splitHostPort(parts[2]);
      const state = parts[3];
      const pid = Number.parseInt(parts[4], 10);
      const scope = classifyAddressScope(remote.ip, state);
      const procInfo = processMap.get(pid);
      const processName =
        typeof procInfo === 'string'
          ? procInfo
          : procInfo?.name || `PID ${pid}`;

      connections.push({
        proto: 'TCP',
        localIp: local.ip,
        localPort: local.port,
        remoteIp: remote.ip,
        remotePort: remote.port,
        state,
        pid,
        processName,
        scope,
        isLocal: scope !== 'external',
      });
    } else if (proto === 'UDP' && parts.length >= 4) {
      const local = splitHostPort(parts[1]);
      const remote = splitHostPort(parts[2]);
      const pid = Number.parseInt(parts[3], 10);
      const scope =
        remote.ip === '*' || remote.ip === '0.0.0.0' || remote.ip === '::'
          ? 'listening'
          : classifyAddressScope(remote.ip, 'ACTIVE');
      const procInfo = processMap.get(pid);
      const processName =
        typeof procInfo === 'string'
          ? procInfo
          : procInfo?.name || `PID ${pid}`;

      connections.push({
        proto: 'UDP',
        localIp: local.ip,
        localPort: local.port,
        remoteIp: remote.ip,
        remotePort: remote.port,
        state: scope === 'listening' ? 'LISTENING' : 'ACTIVE',
        pid,
        processName,
        scope,
        isLocal: scope !== 'external',
      });
    }
  }

  return connections;
}

function execAsync(cmd, args, timeout = 3500) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      if (err) {
        resolve('');
        return;
      }
      resolve(stdout || '');
    });
  });
}

// Cache static file version metadata (CompanyName, FileDescription) by exe path
const versionInfoCache = new Map();

/**
 * Fetches deep Windows process forensics: CommandLine, ParentProcessId, Path,
 * Window visibility (hidden/background vs visible), Services hosted, and I/O byte counters.
 */
async function collectProcessForensics() {
  const psScript = `
$procs = Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,ExecutablePath,CommandLine,ReadTransferCount,WriteTransferCount,OtherTransferCount
$winMap = @{}
Get-Process | ForEach-Object {
  $winMap[[string]$_.Id] = [PSCustomObject]@{
    hasWin = ($_.MainWindowHandle -ne [IntPtr]::Zero -or -not [string]::IsNullOrEmpty($_.MainWindowTitle))
    title = [string]$_.MainWindowTitle
  }
}
$svcMap = @{}
Get-CimInstance Win32_Service -Filter "State='Running'" | ForEach-Object {
  $pidKey = [string]$_.ProcessId
  if (-not $svcMap.ContainsKey($pidKey)) { $svcMap[$pidKey] = @() }
  $svcMap[$pidKey] += [PSCustomObject]@{ name = [string]$_.Name; displayName = [string]$_.DisplayName }
}
$out = foreach ($p in $procs) {
  $pidKey = [string]$p.ProcessId
  $w = $winMap[$pidKey]
  $s = $svcMap[$pidKey]
  [PSCustomObject]@{
    pid = $p.ProcessId
    ppid = $p.ParentProcessId
    name = $p.Name
    path = $p.ExecutablePath
    cmd = $p.CommandLine
    ioBytes = ([double]$p.ReadTransferCount + [double]$p.WriteTransferCount + [double]$p.OtherTransferCount)
    hasWindow = if ($w) { [bool]$w.hasWin } else { $false }
    windowTitle = if ($w) { $w.title } else { "" }
    services = if ($s) { @($s) } else { $null }
  }
}
$out | ConvertTo-Json -Compress -Depth 4
`;

  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  const raw = await execAsync('powershell.exe', [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-EncodedCommand',
    encoded,
  ], 4500);

  const map = new Map();
  if (!raw.trim()) return map;

  try {
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    const nameByPid = new Map(arr.map((p) => [p.pid, p.name]));

    // Resolve CompanyName / FileDescription once for newly seen executable paths
    const newPaths = [
      ...new Set(arr.map((p) => p.path).filter((pth) => pth && !versionInfoCache.has(pth))),
    ].slice(0, 18);

    if (newPaths.length > 0) {
      const pathListJson = JSON.stringify(newPaths);
      const verScript = `
$paths = '${pathListJson.replace(/'/g, "''")}' | ConvertFrom-Json
$res = foreach ($p in $paths) {
  try {
    $vi = (Get-Item -LiteralPath $p -ErrorAction Stop).VersionInfo
    [PSCustomObject]@{ path = $p; company = $vi.CompanyName; desc = $vi.FileDescription; product = $vi.ProductName }
  } catch {}
}
$res | ConvertTo-Json -Compress
`;
      const verEncoded = Buffer.from(verScript, 'utf16le').toString('base64');
      const verRaw = await execAsync('powershell.exe', [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-EncodedCommand',
        verEncoded,
      ], 3000);

      if (verRaw.trim()) {
        try {
          const verParsed = JSON.parse(verRaw);
          const verArr = Array.isArray(verParsed) ? verParsed : [verParsed];
          for (const v of verArr) {
            if (v && v.path) {
              versionInfoCache.set(v.path, {
                company: v.company || '',
                description: v.desc || '',
                product: v.product || '',
              });
            }
          }
        } catch {
          // Ignore malformed version JSON
        }
      }
      for (const pth of newPaths) {
        if (!versionInfoCache.has(pth)) {
          versionInfoCache.set(pth, { company: '', description: '', product: '' });
        }
      }
    }

    // Track which executable names & PIDs own a visible window
    const visiblePids = new Set();
    const visibleExeNames = new Set();
    const windowTitleByExe = new Map();
    for (const p of arr) {
      if (p.hasWindow) {
        visiblePids.add(p.pid);
        if (p.name && !/^(svchost|conhost|rundll32|dllhost)\.exe$/i.test(p.name)) {
          visibleExeNames.add(p.name.toLowerCase());
          if (p.windowTitle) windowTitleByExe.set(p.name.toLowerCase(), p.windowTitle);
        }
      }
    }

    for (const p of arr) {
      const vi = p.path ? versionInfoCache.get(p.path) : null;
      const rawServices = Array.isArray(p.services) ? p.services : p.services ? [p.services] : [];
      const services = rawServices.filter((s) => s && s.name);
      const exeLower = (p.name || '').toLowerCase();
      const parentVisible = visiblePids.has(p.ppid) && !/^(explorer|services|svchost)\.exe$/i.test((nameByPid.get(p.ppid) || ''));
      const siblingVisible = visibleExeNames.has(exeLower);
      const appHasWindow = Boolean(p.hasWindow || parentVisible || siblingVisible);
      const visibility = p.hasWindow
        ? 'visible'
        : appHasWindow
        ? 'subprocess'
        : 'hidden';

      map.set(p.pid, {
        pid: p.pid,
        ppid: p.ppid,
        parentName: nameByPid.get(p.ppid) || null,
        name: p.name || `PID ${p.pid}`,
        path: p.path || '',
        cmd: p.cmd || '',
        ioBytes: Number(p.ioBytes) || 0,
        hasWindow: Boolean(p.hasWindow),
        appHasWindow,
        visibility, // 'visible' | 'subprocess' | 'hidden'
        windowTitle: p.windowTitle || windowTitleByExe.get(exeLower) || '',
        services,
        company: vi?.company || '',
        description: vi?.description || '',
        product: vi?.product || '',
      });
    }
  } catch {
    // Fallback handled below
  }
  return map;
}

async function scanAllTrafficAndProcesses() {
  const [netstatOut, forensicsMap] = await Promise.all([
    execAsync('netstat', ['-ano']),
    collectProcessForensics(),
  ]);

  let processMap = forensicsMap;
  if (processMap.size === 0) {
    const tasklistOut = await execAsync('tasklist', ['/FO', 'CSV', '/NH']);
    processMap = parseTasklistCsv(tasklistOut);
  }

  const connections = parseNetstatOutput(netstatOut, processMap);
  return { connections, processMap };
}

module.exports = {
  classifyAddressScope,
  isPrivateOrLoopback,
  splitHostPort,
  parseTasklistCsv,
  parseNetstatOutput,
  scanAllTrafficAndProcesses,
};
