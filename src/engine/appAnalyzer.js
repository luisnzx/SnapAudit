/**
 * Deep behavioral and hidden-traffic analyzer for Windows processes.
 */

const KNOWN_SIGNATURES = [
  { match: /svchost/i, role: 'Contenedor de servicios internos de Windows en segundo plano.' },
  { match: /diagtrack/i, role: 'Servicio de telemetría y diagnóstico de Microsoft Windows (recopila eventos de uso y fallos).' },
  { match: /dosvc/i, role: 'Optimización de distribución de Windows Update (puede compartir descargas P2P o en red).' },
  { match: /chrome|msedge|firefox|brave|opera/i, role: 'Navegador web y sus procesos de pestañas, extensiones y sincronización.' },
  { match: /onedrive/i, role: 'Sincronización en la nube de Microsoft OneDrive (sube/baja archivos en segundo plano).' },
  { match: /discord|teams|slack|zoom/i, role: 'Mensajería, voz/vídeo en tiempo real y presencia.' },
  { match: /steam|epicgames|riot|battle\.net/i, role: 'Cliente de videojuegos, descargas P2P/CDN, telemetría de juego y amigos.' },
  { match: /nvidia|nvcontainer|geforce/i, role: 'Servicios de controladores NVIDIA, telemetría o comprobación de drivers.' },
  { match: /searchhost|widgets|startmenuexperience/i, role: 'Componentes de búsqueda web y widgets de Windows.' },
  { match: /code\.exe|electron|node/i, role: 'Aplicación o entorno de desarrollo basado en Electron / Node.js.' },
  { match: /spotify/i, role: 'Reproductor de audio por streaming y caché P2P/CDN.' },
];

function inferKnownRole(proc) {
  const haystack = `${proc.name || ''} ${proc.description || ''} ${
    (proc.services || []).map((s) => `${s.name} ${s.displayName}`).join(' ')
  }`;
  for (const sig of KNOWN_SIGNATURES) {
    if (sig.match.test(haystack)) return sig.role;
  }
  if (proc.description) return proc.description;
  return 'Proceso ejecutable de Windows con actividad de red.';
}

/**
 * Produces a complete behavioral & traffic breakdown for one process.
 */
function analyzeProcessDeep({ proc, connections }) {
  const scopes = {
    external: [],
    loopback: [],
    lan: [],
    listening: [],
  };

  for (const c of connections) {
    if (scopes[c.scope]) scopes[c.scope].push(c);
  }

  const telemetryConns = scopes.external.filter((c) => c.category === 'telemetry');
  const hiddenIndicators = [];
  const isTrulyHidden = proc.visibility ? proc.visibility === 'hidden' : !proc.hasWindow;

  if (isTrulyHidden) {
    hiddenIndicators.push(
      'Se ejecuta sin ventana visible (en segundo plano / daemon oculto).'
    );
  } else if (proc.visibility === 'subprocess') {
    hiddenIndicators.push(
      `Subproceso de red en segundo plano perteneciente a una app visible (${proc.windowTitle || proc.name}).`
    );
  }
  if (proc.services && proc.services.length > 0) {
    const svcNames = proc.services.map((s) => s.displayName || s.name).join(', ');
    hiddenIndicators.push(`Aloja servicio(s) del sistema: ${svcNames}.`);
  }
  if (scopes.listening.length > 0) {
    const ports = [...new Set(scopes.listening.map((c) => `${c.proto}:${c.localPort}`))].slice(0, 6);
    hiddenIndicators.push(
      `Mantiene ${scopes.listening.length} puerto(s) abiertos a la escucha (${ports.join(', ')}).`
    );
  }
  if (scopes.loopback.length > 0) {
    hiddenIndicators.push(
      `Mantiene ${scopes.loopback.length} canal(es) internos por loopback (127.0.0.1 / ::1) comunicándose con otros procesos locales.`
    );
  }
  if (scopes.lan.length > 0) {
    hiddenIndicators.push(
      `Envía/recibe tráfico en tu red local o multicast LAN (${scopes.lan.length} sockets).`
    );
  }
  if (telemetryConns.length > 0) {
    hiddenIndicators.push(
      `Detectadas ${telemetryConns.length} conexión(es) hacia dominios de telemetría, métricas o seguimiento.`
    );
  }

  const trafficBreakdown = [];
  if (scopes.external.length > 0) {
    const purposes = [...new Set(scopes.external.map((c) => c.purpose))];
    trafficBreakdown.push({
      scope: 'external',
      title: 'Salida a Internet',
      count: scopes.external.length,
      summary: purposes.join(' · '),
    });
  }
  if (scopes.loopback.length > 0) {
    trafficBreakdown.push({
      scope: 'loopback',
      title: 'Tráfico interno (Localhost / IPC)',
      count: scopes.loopback.length,
      summary: 'Comunicación local entre componentes, extensiones, proxies o servidores locales.',
    });
  }
  if (scopes.lan.length > 0) {
    trafficBreakdown.push({
      scope: 'lan',
      title: 'Red local (LAN / Multicast)',
      count: scopes.lan.length,
      summary: 'Descubrimiento de dispositivos (mDNS/SSDP), impresoras, carpetas o equipos en tu router.',
    });
  }
  if (scopes.listening.length > 0) {
    trafficBreakdown.push({
      scope: 'listening',
      title: 'Puertos abiertos a la escucha',
      count: scopes.listening.length,
      summary: 'Sockets esperando conexiones entrantes locales o desde la red.',
    });
  }

  return {
    roleSummary: inferKnownRole(proc),
    isHidden: isTrulyHidden,
    visibility: proc.visibility || (isTrulyHidden ? 'hidden' : 'visible'),
    hiddenIndicators,
    trafficBreakdown,
    counts: {
      external: scopes.external.length,
      loopback: scopes.loopback.length,
      lan: scopes.lan.length,
      listening: scopes.listening.length,
      telemetry: telemetryConns.length,
    },
  };
}

module.exports = {
  analyzeProcessDeep,
};
