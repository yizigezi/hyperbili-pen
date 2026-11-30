/**
 * Console + persistent logger for the Falcon dictionary-pen runtime.
 * The native fs JSAPI is loaded lazily so logging never blocks app startup.
 */
const TAG = '[hyperbili]';
const LOG_DIR = '/userdisk/HyperBili_Data';
const LOG_PATH = LOG_DIR + '/app.log';
const ROTATE_PATH = LOG_PATH + '.1';
const MAX_LOG_BYTES = 512 * 1024;

let fsPromise = null;
let writeQueue = Promise.resolve();
let fsErrorReported = false;

function getFs() {
  if (!fsPromise) {
    fsPromise = import('fs').then(module => {
      const fs = module.default || module;
      if (!fs || typeof fs.appendFileSync !== 'function') {
        throw new Error('Falcon fs JSAPI is missing appendFileSync');
      }
      return fs;
    });
  }
  return fsPromise;
}

function sanitize(value, key, depth) {
  const secretKey = /cookie|sessdata|bili.?jct|dede.?userid|(^|[_-])sid$|token|authorization|csrf|password|credential|qrcode.?key|secret/i;
  if (key && secretKey.test(key)) return '[REDACTED]';
  if (depth > 6) return '[MAX_DEPTH]';
  if (value === null || value === undefined || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Error) return value.stack || value.message || String(value);
  if (typeof value === 'string') {
    return value
      .replace(/(SESSDATA|bili_jct|DedeUserID(?:__ckMd5)?|sid)=([^;,\s"'&]+)/gi, '$1=[REDACTED]')
      .replace(/((?:access_token|refresh_token|csrf|bili_jct|sessdata|dedeuserid|qrcode_key|authorization)\s*["']?\s*[:=]\s*["']?)([^"',\s&}]+)/gi, '$1[REDACTED]');
  }
  if (Array.isArray(value)) return '[' + value.map(item => sanitize(item, '', depth + 1)).join(', ') + ']';
  if (typeof value === 'object') {
    const parts = [];
    Object.keys(value).forEach(name => {
      parts.push(name + ': ' + sanitize(value[name], name, depth + 1));
    });
    return '{' + parts.join(', ') + '}';
  }
  return String(value);
}

function formatArgs(args) {
  return args.map(value => sanitize(value, '', 0)).join(' ');
}

function persist(level, args) {
  const line = new Date().toISOString() + ' ' + TAG + ' [' + level + '] ' + formatArgs(args) + '\n';
  // Keep file I/O off the caller's synchronous path and preserve log order.
  writeQueue = writeQueue.then(async () => {
    const fs = await getFs();
    fs.mkdirSync(LOG_DIR, true);
    if (fs.existsSync(LOG_PATH) && fs.statSync(LOG_PATH).size >= MAX_LOG_BYTES) {
      if (fs.existsSync(ROTATE_PATH)) fs.unlinkSync(ROTATE_PATH);
      fs.renameSync(LOG_PATH, ROTATE_PATH);
    }
    fs.appendFileSync(LOG_PATH, line);
  }).catch(error => {
    if (!fsErrorReported) {
      fsErrorReported = true;
      console.error(TAG, '[logger] persistent logging unavailable:', error && error.message ? error.message : String(error));
    }
  });
}

function write(level, consoleMethod, args) {
  const prefix = level === 'log' ? [] : ['[' + level + ']'];
  consoleMethod(TAG, ...prefix, ...args);
  persist(level, args);
}

export const logger = {
  log(...args) { write('log', console.log, args); },
  warn(...args) { write('warn', console.warn || console.log, args); },
  error(...args) { write('error', console.error || console.log, args); },
  flush() { return writeQueue; },
  get filePath() { return LOG_PATH; }
};

export default logger;
