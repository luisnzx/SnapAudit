const dns = require('dns').promises;
const http = require('http');

const TELEMETRY_PATTERNS = [
  /telemetry/i,
  /metrics/i,
  /analytics/i,
  /doubleclick/i,
  /google-analytics/i,
  /googletagmanager/i,
  /app-measurement/i,
  /sentry\.io/i,
  /crashlytics/i,
  /bugsnag/i,
  /mixpanel/i,
  /amplitude/i,
  /segment\.(io|com)/i,
  /vortex\.data\.microsoft/i,
  /settings-win\.data\.microsoft/i,
  /watson\.telemetry/i,
  /omtrdc\.net/i,
  /demdex\.net/i,
  /scorecardresearch/i,
  /adjust\.com/i,
  /appsflyer/i,
  /branch\.io/i,
  /adservice/i,
  /ads\./i,
  /tracking/i,
  /beacon/i,
  /events\.data\./i,
];

const CLOUD_CDN_PATTERNS = [
  /cloudflare/i,
  /cloudfront/i,
  /amazonaws/i,
  /akamaitechnologies/i,
  /fastly/i,
  /azureedge/i,
  /1e100\.net/i,
  /googleusercontent/i,
  /msedge\.net/i,
  /fbcdn/i,
  /discord/i,
];

function classifyHostname(hostname) {
  if (!hostname) return 'general';
  for (const rx of TELEMETRY_PATTERNS) {
    if (rx.test(hostname)) return 'telemetry';
  }
  for (const rx of CLOUD_CDN_PATTERNS) {
    if (rx.test(hostname)) return 'cloud';
  }
  return 'general';
}

/**
 * Infers a plain-Spanish description of what a connection is trafficking based on port, protocol, and category.
 */
function inferTrafficPurpose({ proto, remotePort, category, hostname }) {
  const port = Number.parseInt(remotePort, 10);
  if (port === 53 || port === 5353) {
    return 'Consultas de nombres de dominio (DNS)';
  }
  if (port === 123) {
    return 'Sincronización de reloj del sistema (NTP)';
  }
  if (port === 80) {
    return category === 'telemetry'
      ? 'Telemetría o seguimiento sin cifrar (HTTP)'
      : 'Datos web sin cifrar (HTTP)';
  }
  if (proto === 'UDP' && (port === 443 || (port >= 3478 && port <= 3497) || port >= 50000)) {
    return 'Voz, vídeo o transporte rápido cifrado (QUIC / WebRTC)';
  }
  if (port === 443) {
    if (category === 'telemetry') {
      return 'Métricas de uso, errores o telemetría cifrada (HTTPS)';
    }
    if (category === 'cloud') {
      return 'Sincronización, archivos o contenido en CDN (HTTPS)';
    }
    if (hostname && /update|download|cdn/i.test(hostname)) {
      return 'Descargas o actualizaciones de la aplicación (HTTPS)';
    }
    return 'Datos de la aplicación / API cifrados (HTTPS)';
  }
  if (port === 5222 || port === 5228) {
    return 'Notificaciones push o mensajería en tiempo real';
  }
  return `Flujo directo de red (${proto}:${remotePort})`;
}

class IpIntelCache {
  constructor() {
    this.cache = new Map();
    this.inFlight = new Set();
    this.maxGeoLookupsPerTick = 6;
    this.origin = {
      lat: 40.4168,
      lon: -3.7038,
      city: 'Tu equipo',
      country: 'Local',
    };
    this._originResolved = false;
  }

  get(ip) {
    return (
      this.cache.get(ip) || {
        hostname: null,
        country: null,
        countryCode: null,
        city: null,
        lat: null,
        lon: null,
        org: null,
        category: 'general',
      }
    );
  }

  getOrigin() {
    return this.origin;
  }

  async ensureOrigin() {
    if (this._originResolved) return this.origin;
    this._originResolved = true;
    const geo = await this._fetchJson(
      'http://ip-api.com/json/?fields=status,country,city,lat,lon'
    );
    if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lon)) {
      this.origin = {
        lat: geo.lat,
        lon: geo.lon,
        city: geo.city || 'Tu equipo',
        country: geo.country || '',
      };
    }
    return this.origin;
  }

  async resolveBatch(ips) {
    const unique = [...new Set(ips)].filter(
      (ip) => ip && !this.cache.has(ip) && !this.inFlight.has(ip)
    );
    const batch = unique.slice(0, this.maxGeoLookupsPerTick);
    await Promise.all([this.ensureOrigin(), ...batch.map((ip) => this._resolveOne(ip))]);
  }

  async _resolveOne(ip) {
    this.inFlight.add(ip);
    let hostname = null;
    let country = null;
    let countryCode = null;
    let city = null;
    let lat = null;
    let lon = null;
    let org = null;

    try {
      const names = await Promise.race([
        dns.reverse(ip),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1200)),
      ]);
      if (Array.isArray(names) && names.length > 0) {
        hostname = names[0];
      }
    } catch {
      // No PTR
    }

    const geo = await this._fetchJson(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,countryCode,city,lat,lon,isp,org`
    );
    if (geo) {
      country = geo.country || null;
      countryCode = geo.countryCode || null;
      city = geo.city || null;
      lat = Number.isFinite(geo.lat) ? geo.lat : null;
      lon = Number.isFinite(geo.lon) ? geo.lon : null;
      org = geo.org || geo.isp || null;
    }

    const category = classifyHostname(hostname || org || '');
    this.cache.set(ip, { hostname, country, countryCode, city, lat, lon, org, category });
    this.inFlight.delete(ip);
  }

  _fetchJson(url) {
    return new Promise((resolve) => {
      const req = http.get(url, { timeout: 1500 }, (res) => {
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            if (parsed.status === 'success') resolve(parsed);
            else resolve(null);
          } catch {
            resolve(null);
          }
        });
      });
      req.on('error', () => resolve(null));
      req.on('timeout', () => {
        req.destroy();
        resolve(null);
      });
    });
  }
}

module.exports = {
  classifyHostname,
  inferTrafficPurpose,
  IpIntelCache,
};
