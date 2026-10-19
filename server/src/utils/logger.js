'use strict';

const SENSITIVE_FIELD_PATTERN =
  /password|secret|token|authorization|api[-_]?key|database[-_]?url|connection[-_]?string|cookie/i;

function redactText(value) {
  return String(value)
    .replace(/\b(Bearer)\s+[A-Za-z0-9._~+\/-]+=*/gi, '$1 [REDACTED]')
    .replace(/\b(postgres(?:ql)?|mysql|redis):\/\/[^\s"'<>]+/gi, '$1://[REDACTED]')
    .replace(/\b(?:re|sk|ajkey)_[A-Za-z0-9_-]{8,}\b/gi, '[REDACTED]')
    .replace(
      /((?:password|secret|token|api[-_]?key|authorization|database[-_]?url|connection[-_]?string)\s*[=:]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,
      '$1[REDACTED]'
    );
}

function sanitizeValue(value, key = '', seen = new WeakSet()) {
  if (SENSITIVE_FIELD_PATTERN.test(key)) return '[REDACTED]';
  if (typeof value === 'string') return redactText(value);
  if (value === null || value === undefined) return value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactText(value.message),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, '', seen));
  }
  if (typeof value === 'object') {
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    const result = {};
    for (const [childKey, childValue] of Object.entries(value)) {
      result[childKey] = sanitizeValue(childValue, childKey, seen);
    }
    seen.delete(value);
    return result;
  }
  return String(value);
}

function write(level, event, fields = {}) {
  const entry = {
    ...sanitizeValue(fields),
    timestamp: new Date().toISOString(),
    level,
    event,
    service: process.env.SERVICE_NAME || 'crowdcast',
    environment: process.env.NODE_ENV || 'development',
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

function info(event, fields) {
  write('info', event, fields);
}

function warn(event, fields) {
  write('warn', event, fields);
}

function error(event, fields) {
  write('error', event, fields);
}

module.exports = {
  info,
  warn,
  error,
  // Alias for existing worker call sites that use log() for informational events.
  log: info,
  redactText,
  sanitizeValue,
};
