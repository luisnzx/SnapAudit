const assert = require('assert');
const {
  classifyAddressScope,
  isPrivateOrLoopback,
  parseTasklistCsv,
  parseNetstatOutput,
} = require('../src/engine/netInspector');
const { classifyHostname, inferTrafficPurpose } = require('../src/engine/classifier');
const { analyzeProcessDeep } = require('../src/engine/appAnalyzer');
const { sanitizeDomain, sanitizeProcessName } = require('../src/engine/blocker');
const { explainStartupItem } = require('../src/engine/startupAuditor');
const { classifyClipboardText, maskSecret, convertTableToJson } = require('../src/engine/clipboardVault');
const { fileTimeToUnixMs, cleanCapabilityAppName } = require('../src/engine/portSentinel');
const { generateLicenseKey, validateLicenseKey } = require('../src/engine/settingsStore');
const { calculatePrivacyScore, generateHtmlReport } = require('../src/engine/reportExporter');

// 1. Scope & Private/Loopback checks
assert.strictEqual(classifyAddressScope('127.0.0.1', 'ESTABLISHED'), 'loopback');
assert.strictEqual(classifyAddressScope('::1', 'ESTABLISHED'), 'loopback');
assert.strictEqual(classifyAddressScope('192.168.1.45', 'ESTABLISHED'), 'lan');
assert.strictEqual(classifyAddressScope('224.0.0.251', 'ACTIVE'), 'lan');
assert.strictEqual(classifyAddressScope('0.0.0.0', 'LISTENING'), 'listening');
assert.strictEqual(classifyAddressScope('142.250.184.14', 'ESTABLISHED'), 'external');
assert.strictEqual(isPrivateOrLoopback('172.16.5.2'), true);
assert.strictEqual(isPrivateOrLoopback('172.32.5.2'), false);

// 2. Tasklist + Netstat parsing (including LISTENING, loopback, UDP)
const csv = '"chrome.exe","1234","Console","1","120,000 K"\n"svchost.exe","5678","Services","0","20,000 K"\n';
const procMap = parseTasklistCsv(csv);
assert.strictEqual(procMap.get(1234), 'chrome.exe');
assert.strictEqual(procMap.get(5678), 'svchost.exe');

const netstat = `
  TCP    192.168.1.10:51234     142.250.184.14:443     ESTABLISHED     1234
  TCP    127.0.0.1:51235        127.0.0.1:8080         ESTABLISHED     5678
  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       5678
  UDP    0.0.0.0:5353           *:*                                    5678
`;
const conns = parseNetstatOutput(netstat, procMap);
assert.strictEqual(conns.length, 4);
assert.strictEqual(conns[0].scope, 'external');
assert.strictEqual(conns[1].scope, 'loopback');
assert.strictEqual(conns[2].scope, 'listening');
assert.strictEqual(conns[3].scope, 'listening');

// 3. Telemetry classification & purpose
assert.strictEqual(classifyHostname('vortex.data.microsoft.com'), 'telemetry');
assert.strictEqual(classifyHostname('www.google-analytics.com'), 'telemetry');
assert.strictEqual(classifyHostname('cdn.cloudflare.net'), 'cloud');
assert.strictEqual(classifyHostname('api.github.com'), 'general');
assert.ok(
  inferTrafficPurpose({ proto: 'TCP', remotePort: '443', category: 'telemetry', hostname: 'metrics.x.com' })
    .includes('telemetría')
);

// 4. Deep app analysis
const analysis = analyzeProcessDeep({
  proc: {
    name: 'svchost.exe',
    hasWindow: false,
    services: [{ name: 'DiagTrack', displayName: 'Connected User Experiences and Telemetry' }],
    description: 'Host Process for Windows Services',
  },
  connections: [
    { scope: 'external', category: 'telemetry', purpose: 'Métricas de uso' },
    { scope: 'loopback', category: 'loopback', purpose: 'IPC' },
    { scope: 'listening', proto: 'TCP', localPort: '135', category: 'listening', purpose: 'Escucha' },
  ],
});
assert.strictEqual(analysis.isHidden, true);
assert.strictEqual(analysis.counts.external, 1);
assert.strictEqual(analysis.counts.loopback, 1);
assert.strictEqual(analysis.counts.listening, 1);
assert.ok(analysis.hiddenIndicators.length >= 4);

// 5. Sanitization
assert.strictEqual(sanitizeDomain('Telemetry.Example.COM/path'), 'telemetry.example.compath');
assert.strictEqual(sanitizeProcessName('chrome.exe; rm -rf'), 'chrome.exerm-rf');

// 6. PhantomStartup explanation
assert.ok(explainStartupItem({ name: 'Discord', command: 'Discord.exe', publisher: '', source: 'Registry' }).includes('Mensajería'));

// 7. ClipboardVault secret detection & table conversion
const secretRes = classifyClipboardText('sk-proj-1234567890abcdefghij123456');
assert.strictEqual(secretRes.isSensitive, true);
assert.strictEqual(maskSecret('sk-proj-1234567890abcdefghij123456').includes('••••'), true);
const jsonOut = convertTableToJson('app\tport\nchrome.exe\t443');
assert.ok(jsonOut.includes('"app": "chrome.exe"'));

// 8. PortSentinel FILETIME & path cleaning
const unixMs = fileTimeToUnixMs('134305871334395754');
assert.ok(unixMs > 1700000000000);
const cleaned = cleanCapabilityAppName('C:#ProgramData#Discord#Discord.exe');
assert.strictEqual(cleaned.appName, 'Discord.exe');

// 9. License key generation & validation
const key = generateLicenseKey('USER0001');
assert.strictEqual(validateLicenseKey(key).valid, true);
assert.strictEqual(validateLicenseKey('SNAP-AAAA-BBBB-0000').valid, false);

// 10. Privacy Score & HTML Report export
const scoreInfo = calculatePrivacyScore({
  snapshot: { summary: { telemetryCount: 2, hiddenApps: 5, totalListening: 4 } },
  guardState: { armed: true },
  clipboardState: { autoWipeEnabled: true },
  blocks: { domains: ['a.com'], processes: [] },
});
assert.strictEqual(scoreInfo.score, 94);
const html = generateHtmlReport({
  snapshot: { summary: { activeApps: 1, totalExternal: 1, telemetryCount: 0 }, processes: [], mapNodes: [] },
  startupItems: [],
  guardState: { armed: true },
  sensorData: { accessEvents: [] },
  scoreInfo,
});
assert.ok(html.includes('Informe de Auditoría SnapAudit'));

console.log('All SnapAudit tests passed!');
