const { spawn } = require('child_process');

let psProc = null;
let psBuf = '';
const queue = [];

function ensureWorker() {
  if (psProc && !psProc.killed) return psProc;
  psProc = spawn('powershell.exe', ['-NoProfile', '-NoLogo', '-Command', '-'], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  psBuf = '';
  psProc.stdout.on('data', (chunk) => {
    psBuf += chunk.toString('utf8');
    let idx;
    while ((idx = psBuf.indexOf('__END_SNAP__\n')) !== -1 || (idx = psBuf.indexOf('__END_SNAP__\r\n')) !== -1) {
      const sepLen = psBuf.startsWith('__END_SNAP__\r\n', idx) ? 14 : 13;
      const out = psBuf.slice(0, idx).trim();
      psBuf = psBuf.slice(idx + sepLen);
      const next = queue.shift();
      if (next) next(out);
    }
  });
  psProc.on('exit', () => {
    psProc = null;
    while (queue.length) {
      const next = queue.shift();
      next('');
    }
  });
  return psProc;
}

function queryPs(script, timeoutMs = 4500) {
  if (process.platform !== 'win32') return Promise.resolve('');
  return new Promise((resolve) => {
    const ps = ensureWorker();
    const timer = setTimeout(() => {
      const i = queue.indexOf(done);
      if (i !== -1) queue.splice(i, 1);
      resolve('');
    }, timeoutMs);
    function done(res) {
      clearTimeout(timer);
      resolve(res);
    }
    queue.push(done);
    const b64 = Buffer.from(script, 'utf8').toString('base64');
    try {
      ps.stdin.write(
        `Invoke-Expression ([System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}'))); Write-Output '__END_SNAP__'\n`
      );
    } catch {
      clearTimeout(timer);
      resolve('');
    }
  });
}

function shutdownPsWorker() {
  if (psProc && !psProc.killed) {
    try {
      psProc.kill();
    } catch {}
    psProc = null;
  }
}

module.exports = { queryPs, shutdownPsWorker };
