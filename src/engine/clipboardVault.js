const crypto = require('crypto');

const SECRET_RULES = [
  { type: 'Clave Privada', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { type: 'API Key / Token', regex: /\b(sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|AKIA[0-9A-Z]{16})\b/ },
  { type: 'Token JWT', regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  { type: 'IBAN bancario', regex: /\b[A-Z]{2}\d{2}[\s-]?(?:\d{4}[\s-]?){3,6}\d{1,4}\b/ },
  { type: 'DNI / NIE', regex: /\b(?:\d{8}[-\s]?[A-HJ-NP-TV-Z]|[XYZ]\d{7}[-\s]?[A-HJ-NP-TV-Z])\b/i },
  { type: 'Tarjeta bancaria', regex: /\b(?:\d{4}[-\s]?){3}\d{4}\b/ },
  { type: 'Contraseña / Secreto', regex: /(password|passwd|contraseña|api_key|secret|token)\s*[:=]\s*\S{4,}/i },
];

function classifyClipboardText(text) {
  if (!text || typeof text !== 'string') {
    return { isSensitive: false, category: 'Texto', detectedTypes: [] };
  }
  const detectedTypes = [];
  for (const rule of SECRET_RULES) {
    if (rule.regex.test(text)) {
      detectedTypes.push(rule.type);
    }
  }
  const isSensitive = detectedTypes.length > 0;
  let category = 'Texto';
  if (isSensitive) {
    category = detectedTypes[0];
  } else if (/^https?:\/\/\S+$/i.test(text.trim())) {
    category = 'URL';
  } else if (text.includes('\t') && text.includes('\n')) {
    category = 'Tabla';
  } else if (/[\{\}();=>]/.test(text) && text.includes('\n')) {
    category = 'Código';
  }

  return { isSensitive, category, detectedTypes };
}

function maskSecret(text) {
  if (!text) return '';
  const trimmed = text.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

function convertTableToJson(tsvText) {
  const lines = String(tsvText || '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null;
  const delim = lines[0].includes('\t') ? '\t' : ',';
  const headers = lines[0].split(delim).map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const cols = line.split(delim);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h || `col_${i + 1}`] = (cols[i] || '').trim();
    });
    return obj;
  });
  return JSON.stringify(rows, null, 2);
}

class ClipboardVault {
  constructor(clipboardApi) {
    this.clipboard = clipboardApi;
    this.history = []; // { id, preview, fullText, isSensitive, category, detectedTypes, timestamp }
    this.lastHash = '';
    this.autoWipeSeconds = 30;
    this.autoWipeEnabled = true;
    this.wipeDeadline = null;
    this._ignoreNextText = null;
  }

  poll() {
    if (!this.clipboard) return this.getState();
    let text = '';
    try {
      text = this.clipboard.readText() || '';
    } catch {
      return this.getState();
    }

    // Check if auto-wipe deadline expired
    if (this.autoWipeEnabled && this.wipeDeadline && Date.now() >= this.wipeDeadline) {
      this.wipeNow();
      return this.getState();
    }

    if (!text) {
      this.lastHash = '';
      return this.getState();
    }

    const hash = crypto.createHash('sha256').update(text).digest('hex');
    if (hash === this.lastHash) {
      return this.getState();
    }
    this.lastHash = hash;

    if (this._ignoreNextText === text) {
      this._ignoreNextText = null;
      return this.getState();
    }

    const info = classifyClipboardText(text);
    const entry = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      preview: info.isSensitive
        ? maskSecret(text)
        : text.trim().slice(0, 140) + (text.trim().length > 140 ? '…' : ''),
      fullText: info.isSensitive ? '' : text, // Sensitive text is NOT retained in clear history
      isSensitive: info.isSensitive,
      category: info.category,
      detectedTypes: info.detectedTypes,
      length: text.length,
      timestamp: Date.now(),
    };

    this.history.unshift(entry);
    if (this.history.length > 35) this.history.pop();

    if (info.isSensitive && this.autoWipeEnabled) {
      this.wipeDeadline = Date.now() + this.autoWipeSeconds * 1000;
    } else {
      this.wipeDeadline = null;
    }

    return this.getState();
  }

  wipeNow() {
    if (this.clipboard) {
      this.clipboard.clear();
    }
    this.lastHash = '';
    this.wipeDeadline = null;
    return this.getState();
  }

  copyPlain(id) {
    const item = this.history.find((h) => h.id === id);
    if (!item || !item.fullText || !this.clipboard) return { ok: false };
    const cleaned = item.fullText.replace(/\s+/g, ' ').trim();
    this._ignoreNextText = cleaned;
    this.clipboard.writeText(cleaned);
    return { ok: true };
  }

  copyAsJson(id) {
    const item = this.history.find((h) => h.id === id);
    if (!item || !item.fullText || !this.clipboard) return { ok: false };
    const json = convertTableToJson(item.fullText);
    if (!json) return { ok: false, error: 'El texto no parece una tabla (TSV/CSV)' };
    this._ignoreNextText = json;
    this.clipboard.writeText(json);
    return { ok: true };
  }

  copyRaw(id) {
    const item = this.history.find((h) => h.id === id);
    if (!item || !item.fullText || !this.clipboard) return { ok: false };
    this._ignoreNextText = item.fullText;
    this.clipboard.writeText(item.fullText);
    return { ok: true };
  }

  setAutoWipe(enabled) {
    this.autoWipeEnabled = Boolean(enabled);
    if (!this.autoWipeEnabled) this.wipeDeadline = null;
    return this.getState();
  }

  clearHistory() {
    this.history = [];
    return this.getState();
  }

  getState() {
    const remainingSeconds = this.wipeDeadline
      ? Math.max(0, Math.ceil((this.wipeDeadline - Date.now()) / 1000))
      : null;

    return {
      autoWipeEnabled: this.autoWipeEnabled,
      autoWipeSeconds: this.autoWipeSeconds,
      remainingSeconds,
      history: this.history.map((h) => ({
        id: h.id,
        preview: h.preview,
        isSensitive: h.isSensitive,
        category: h.category,
        detectedTypes: h.detectedTypes,
        length: h.length,
        timestamp: h.timestamp,
      })),
    };
  }
}

module.exports = {
  classifyClipboardText,
  maskSecret,
  convertTableToJson,
  ClipboardVault,
};
