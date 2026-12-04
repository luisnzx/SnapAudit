const os = require('os');

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Computes a 0-100 privacy & security posture score from live telemetry.
 */
function calculatePrivacyScore({ snapshot, guardState, clipboardState, blocks }) {
  let score = 100;
  const findings = [];

  const telemetryCount = snapshot?.summary?.telemetryCount || 0;
  if (telemetryCount > 0) {
    const penalty = Math.min(25, telemetryCount * 3);
    score -= penalty;
    findings.push(`${telemetryCount} conexión(es) activas a dominios de telemetría/métricas (-${penalty})`);
  }

  const hiddenApps = snapshot?.summary?.hiddenApps || 0;
  if (hiddenApps > 15) {
    score -= 8;
    findings.push(`${hiddenApps} procesos en segundo plano usando la red (-8)`);
  }

  const listening = snapshot?.summary?.totalListening || 0;
  if (listening > 25) {
    score -= 7;
    findings.push(`${listening} puertos abiertos a la escucha (-7)`);
  }

  if (!guardState?.armed) {
    score -= 12;
    findings.push('FolderGuard (trampa anti-ransomware) desarmado (-12)');
  }

  if (!clipboardState?.autoWipeEnabled) {
    score -= 8;
    findings.push('Autoborrado de secretos en portapapeles desactivado (-8)');
  }

  const totalBlocked = (blocks?.domains?.length || 0) + (blocks?.processes?.length || 0);
  if (totalBlocked > 0) {
    findings.push(`Protección activa: ${totalBlocked} regla(s) de bloqueo aplicadas`);
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    findings,
  };
}

/**
 * Generates a self-contained HTML security & privacy audit report.
 */
function generateHtmlReport({ snapshot, startupItems, guardState, sensorData, scoreInfo }) {
  const dateStr = new Date().toLocaleString('es-ES');
  const host = os.hostname();
  const processes = (snapshot?.processes || []).slice(0, 40);
  const endpoints = (snapshot?.mapNodes || []).slice(0, 40);
  const startup = (startupItems || []).slice(0, 40);
  const sensors = (sensorData?.accessEvents || []).slice(0, 25);

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<title>Informe SnapAudit — ${esc(host)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#111215; color:#eceef2; margin:0; padding:32px; line-height:1.5; }
  .wrap { max-width: 1020px; margin: 0 auto; }
  h1 { font-size: 22px; margin-bottom: 4px; }
  h2 { font-size: 15px; margin: 28px 0 10px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 6px; }
  .meta { color: #8b919d; font-size: 13px; margin-bottom: 20px; }
  .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
  .card { background: #17191d; border: 1px solid rgba(255,255,255,0.08); border-radius: 8px; padding: 14px; }
  .card span { color: #8b919d; font-size: 12px; display: block; }
  .card strong { font-size: 22px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; background: #17191d; border-radius: 8px; overflow: hidden; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid rgba(255,255,255,0.07); }
  th { color: #8b919d; font-weight: 500; }
  ul { padding-left: 18px; color: #cbd5e1; font-size: 13px; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Informe de Auditoría SnapAudit</h1>
  <div class="meta">Equipo: <strong>${esc(host)}</strong> · Generado: ${esc(dateStr)}</div>

  <div class="cards">
    <div class="card"><span>Puntuación Privacidad</span><strong>${scoreInfo.score}/100</strong></div>
    <div class="card"><span>Procesos con red</span><strong>${snapshot?.summary?.activeApps || 0}</strong></div>
    <div class="card"><span>Saliente a Internet</span><strong>${snapshot?.summary?.totalExternal || 0}</strong></div>
    <div class="card"><span>Posible telemetría</span><strong>${snapshot?.summary?.telemetryCount || 0}</strong></div>
  </div>

  <h2>Hallazgos principales</h2>
  <ul>${scoreInfo.findings.map((f) => `<li>${esc(f)}</li>`).join('') || '<li>Sin hallazgos negativos.</li>'}</ul>

  <h2>Procesos con actividad de red</h2>
  <table>
    <thead><tr><th>Proceso</th><th>PID</th><th>Visibilidad</th><th>Internet</th><th>Local</th><th>Escucha</th><th>Descripción</th></tr></thead>
    <tbody>
      ${processes
        .map(
          (p) =>
            `<tr><td>${esc(p.processName)}</td><td>${p.pid}</td><td>${
              p.isHidden ? 'Oculto' : 'Visible'
            }</td><td>${p.counts.external}</td><td>${p.counts.loopback + p.counts.lan}</td><td>${
              p.counts.listening
            }</td><td>${esc(p.analysis?.roleSummary || '')}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>

  <h2>Empresas y destinos externos</h2>
  <table>
    <thead><tr><th>Empresa / Proveedor</th><th>Destino</th><th>Ubicación</th><th>Qué trafica</th><th>Apps</th></tr></thead>
    <tbody>
      ${endpoints
        .map(
          (n) =>
            `<tr><td>${esc(n.org)}</td><td>${esc(n.hostname || n.ip)}</td><td>${esc(
              [n.city, n.country].filter(Boolean).join(', ')
            )}</td><td>${esc(n.purpose)}</td><td>${esc(n.processes.join(', '))}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>

  <h2>Persistencia en inicio (${startup.length})</h2>
  <table>
    <thead><tr><th>Nombre</th><th>Origen</th><th>Ubicación</th><th>Comando</th></tr></thead>
    <tbody>
      ${startup
        .map(
          (s) =>
            `<tr><td>${esc(s.name)}</td><td>${esc(s.source)}</td><td>${esc(s.location)}</td><td>${esc(
              s.command
            )}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>

  <h2>Historial de Cámara / Micrófono / Ubicación</h2>
  <table>
    <thead><tr><th>Sensor</th><th>Aplicación</th><th>Estado</th></tr></thead>
    <tbody>
      ${sensors
        .map(
          (s) =>
            `<tr><td>${esc(s.sensor)}</td><td>${esc(s.appName)}</td><td>${
              s.isActiveNow ? 'EN USO' : 'Histórico'
            }</td></tr>`
        )
        .join('')}
    </tbody>
  </table>

  <p class="meta" style="margin-top:24px;">FolderGuard: ${guardState?.armed ? 'Armado' : 'Desarmado'} · Generado localmente por SnapAudit</p>
</div>
</body>
</html>`;
}

module.exports = {
  calculatePrivacyScore,
  generateHtmlReport,
};
