import http from 'node:http';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');
export const DB_FILE = path.join(ROOT, 'data', 'db.json');
export const DB_TEMP_FILE = path.join(ROOT, 'data', 'db.json.tmp');
export const SCRATCH_TMP_DIR =
  'C:\\Users\\ahnaf\\.gemini\\antigravity\\brain\\999545d5-7e01-47da-a0e8-c6435e4fb416\\scratch\\teamwork_tmp';

const DEFAULT_DEMO_CREDENTIALS = {
  admin: { email: 'admin@nefertum.com.bd', password: 'Admin@2026' },
  worker: { email: 'worker@nefertum.com.bd', password: 'Worker@2026' },
  customer: { email: 'customer@nefertum.com.bd', password: 'Customer@2026' }
};

const activeServers = new Set();
const activeBrowsers = new Set();

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function sleepSync(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch (_) {
    const waitUntil = Date.now() + ms;
    while (Date.now() < waitUntil) {
      // synchronous backoff fallback
    }
  }
}

function isTransientWinFsError(err) {
  return err?.code === 'EPERM' || err?.code === 'EBUSY';
}

function retryFsSync(fn, maxRetries = 5, delayMs = 30) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return fn();
    } catch (err) {
      if (isTransientWinFsError(err) && attempt < maxRetries) {
        sleepSync(delayMs);
        continue;
      }
      throw err;
    }
  }
}

async function retryFsAsync(fn, maxRetries = 5, delayMs = 30) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (isTransientWinFsError(err) && attempt < maxRetries) {
        await delay(delayMs);
        continue;
      }
      throw err;
    }
  }
}

function unlinkIfExistsSync(filePath) {
  try {
    fs.unlinkSync(filePath);
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
}

function removeDirWithRetries(dirPath, attempts = 8) {
  for (let i = 0; i < attempts; i++) {
    try {
      if (fs.existsSync(dirPath)) {
        fs.rmSync(dirPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
      }
      return;
    } catch (_) {
      if (i === attempts - 1) break;
      const waitUntil = Date.now() + 80;
      while (Date.now() < waitUntil) {
        // brief synchronous backoff for Windows file handle release
      }
    }
  }
}

function killProcessSync(pid) {
  if (!pid) return;
  try {
    process.kill(pid, 'SIGKILL');
  } catch (_) {}
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/F', '/T', '/PID', String(pid)], { stdio: 'ignore' });
    } catch (_) {}
  }
}

export class DbGuard {
  constructor(dbFile = DB_FILE) {
    this.dbFile = dbFile;
    this.dbTempFile = `${dbFile}.tmp`;
    this.snapshotted = false;
    this.hadOriginal = false;
    this.originalBytes = null;
    this.originalSha256 = null;
    this._handlersRegistered = false;
    this._restoringExit = false;
  }

  snapshot() {
    if (fs.existsSync(this.dbFile)) {
      this.hadOriginal = true;
      this.originalBytes = fs.readFileSync(this.dbFile);
      this.originalSha256 = sha256(this.originalBytes);
    } else {
      this.hadOriginal = false;
      this.originalBytes = null;
      this.originalSha256 = null;
    }
    this.snapshotted = true;
    this._registerProcessHandlers();
    return this.getSnapshotInfo();
  }

  getSnapshotInfo() {
    return {
      snapshotted: this.snapshotted,
      dbFile: this.dbFile,
      hadOriginal: this.hadOriginal,
      originalSha256: this.originalSha256,
      bytes: this.originalBytes ? this.originalBytes.length : 0
    };
  }

  currentSha256() {
    if (!fs.existsSync(this.dbFile)) return null;
    return sha256(fs.readFileSync(this.dbFile));
  }

  verifyMatchesSnapshot() {
    const current = this.currentSha256();
    const matches = this.hadOriginal
      ? current === this.originalSha256
      : current === null;
    return {
      matches,
      hadOriginal: this.hadOriginal,
      originalSha256: this.originalSha256,
      currentSha256: current
    };
  }

  resetCleanSeed() {
    if (activeServers.size > 0) {
      throw new Error(
        `DbGuard.resetCleanSeed() refused: ${activeServers.size} child server(s) still running`
      );
    }
    retryFsSync(() => unlinkIfExistsSync(this.dbTempFile));
    retryFsSync(() => unlinkIfExistsSync(this.dbFile));
  }

  async restore() {
    if (activeServers.size > 0) {
      const servers = [...activeServers];
      await Promise.allSettled(servers.map(srv => srv.stop()));
    }
    await this._restoreBytesAsync();
    return this.verifyMatchesSnapshot();
  }

  restoreSync() {
    for (const srv of [...activeServers]) {
      killProcessSync(srv.pid);
      activeServers.delete(srv);
    }
    this._restoreBytesSync();
  }

  async _restoreBytesAsync() {
    if (!this.snapshotted) return;
    try {
      await retryFsAsync(() => unlinkIfExistsSync(this.dbTempFile));
    } catch (_) {}

    if (this.hadOriginal && this.originalBytes) {
      const dir = path.dirname(this.dbFile);
      fs.mkdirSync(dir, { recursive: true });
      await retryFsAsync(() => fs.writeFileSync(this.dbTempFile, this.originalBytes));
      await retryFsAsync(() => fs.renameSync(this.dbTempFile, this.dbFile));
    } else {
      try {
        await retryFsAsync(() => unlinkIfExistsSync(this.dbFile));
      } catch (_) {}
    }
  }

  _restoreBytesSync() {
    if (!this.snapshotted) return;
    try {
      retryFsSync(() => unlinkIfExistsSync(this.dbTempFile));
    } catch (_) {}

    if (this.hadOriginal && this.originalBytes) {
      const dir = path.dirname(this.dbFile);
      fs.mkdirSync(dir, { recursive: true });
      retryFsSync(() => fs.writeFileSync(this.dbTempFile, this.originalBytes));
      retryFsSync(() => fs.renameSync(this.dbTempFile, this.dbFile));
    } else {
      try {
        retryFsSync(() => unlinkIfExistsSync(this.dbFile));
      } catch (_) {}
    }
  }

  _registerProcessHandlers() {
    if (this._handlersRegistered) return;
    this._handlersRegistered = true;

    const onExit = () => {
      for (const br of [...activeBrowsers]) {
        try {
          br._cleanupSync();
        } catch (_) {}
      }
      this.restoreSync();
    };

    const onSignal = code => {
      if (this._restoringExit) return;
      this._restoringExit = true;
      try {
        onExit();
      } finally {
        process.exit(code);
      }
    };

    process.once('exit', onExit);
    process.once('SIGINT', () => onSignal(130));
    process.once('SIGTERM', () => onSignal(143));
  }
}

export const dbGuard = new DbGuard(DB_FILE);

DbGuard.snapshot = () => dbGuard.snapshot();
DbGuard.resetCleanSeed = () => dbGuard.resetCleanSeed();
DbGuard.restore = () => dbGuard.restore();
DbGuard.restoreSync = () => dbGuard.restoreSync();
DbGuard.currentSha256 = () => dbGuard.currentSha256();
DbGuard.verifyMatchesSnapshot = () => dbGuard.verifyMatchesSnapshot();
DbGuard.getSnapshotInfo = () => dbGuard.getSnapshotInfo();

export function getFreePort(host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, host, () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(err => {
        if (err) return reject(err);
        if (!port) return reject(new Error('Failed to allocate ephemeral port'));
        resolve(port);
      });
    });
  });
}

function parseSetCookieHeaders(rawSetCookie) {
  const arr = Array.isArray(rawSetCookie)
    ? rawSetCookie
    : rawSetCookie
      ? [rawSetCookie]
      : [];
  const cookies = {};
  const cookieDetails = {};

  for (const headerLine of arr) {
    const parts = String(headerLine).split(';').map(s => s.trim());
    if (!parts.length) continue;
    const [nameVal, ...attrs] = parts;
    const eqIdx = nameVal.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = nameVal.slice(0, eqIdx).trim();
    const value = nameVal.slice(eqIdx + 1).trim();

    const detail = {
      name,
      value,
      raw: headerLine,
      httpOnly: false,
      secure: false,
      sameSite: null,
      path: null,
      maxAge: null,
      expires: null
    };

    for (const attr of attrs) {
      const lower = attr.toLowerCase();
      if (lower === 'httponly') detail.httpOnly = true;
      else if (lower === 'secure') detail.secure = true;
      else if (lower.startsWith('samesite=')) detail.sameSite = attr.slice(9).trim();
      else if (lower.startsWith('path=')) detail.path = attr.slice(5).trim();
      else if (lower.startsWith('max-age=')) detail.maxAge = Number(attr.slice(8).trim());
      else if (lower.startsWith('expires=')) detail.expires = attr.slice(8).trim();
    }

    cookies[name] = value;
    cookieDetails[name] = detail;
  }

  return { cookies, cookieDetails };
}

function findHeaderKeyCaseInsensitive(headersObj, targetLower) {
  for (const k of Object.keys(headersObj)) {
    if (k.toLowerCase() === targetLower) return k;
  }
  return null;
}

export function httpRequest(baseUrl, method, reqPath, options = {}) {
  const { headers = {}, body, ip, cookie, timeoutMs = 10000 } = options;
  const targetUrl = reqPath.startsWith('http://') || reqPath.startsWith('https://')
    ? new URL(reqPath)
    : new URL(reqPath.startsWith('/') ? reqPath : `/${reqPath}`, baseUrl);

  const outHeaders = {};
  for (const [k, v] of Object.entries(headers)) {
    if (v !== undefined && v !== null) {
      outHeaders[k] = String(v);
    }
  }

  const xffExplicitNull = Object.entries(headers).some(
    ([k, v]) => k.toLowerCase() === 'x-forwarded-for' && v === null
  );
  if (ip && !xffExplicitNull && !findHeaderKeyCaseInsensitive(outHeaders, 'x-forwarded-for')) {
    outHeaders['X-Forwarded-For'] = String(ip);
  }

  if (cookie && !findHeaderKeyCaseInsensitive(outHeaders, 'cookie')) {
    if (typeof cookie === 'string') {
      outHeaders.Cookie = cookie.includes('=') ? cookie : `nefertum_session=${cookie}`;
    } else if (typeof cookie === 'object') {
      const serialized = Object.entries(cookie)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
      if (serialized) outHeaders.Cookie = serialized;
    }
  }

  let payloadBuffer = null;
  if (body !== undefined && body !== null) {
    if (Buffer.isBuffer(body)) {
      payloadBuffer = body;
    } else if (typeof body === 'string') {
      payloadBuffer = Buffer.from(body, 'utf8');
      if (!findHeaderKeyCaseInsensitive(outHeaders, 'content-type')) {
        outHeaders['Content-Type'] = 'application/json';
      }
    } else {
      payloadBuffer = Buffer.from(JSON.stringify(body), 'utf8');
      if (!findHeaderKeyCaseInsensitive(outHeaders, 'content-type')) {
        outHeaders['Content-Type'] = 'application/json';
      }
    }
    if (!findHeaderKeyCaseInsensitive(outHeaders, 'content-length')) {
      outHeaders['Content-Length'] = String(payloadBuffer.length);
    }
  }

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        protocol: targetUrl.protocol,
        hostname: targetUrl.hostname,
        port: targetUrl.port,
        path: targetUrl.pathname + targetUrl.search,
        method: String(method || 'GET').toUpperCase(),
        headers: outHeaders,
        timeout: timeoutMs
      },
      res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          const rawText = buffer.toString('utf8');
          let json = null;
          if (rawText.trim().startsWith('{') || rawText.trim().startsWith('[')) {
            try {
              json = JSON.parse(rawText);
            } catch (_) {}
          }
          const { cookies, cookieDetails } = parseSetCookieHeaders(res.headers['set-cookie']);
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            rawText,
            buffer,
            json,
            cookies,
            cookieDetails
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`HTTP request timed out after ${timeoutMs}ms: ${method} ${targetUrl.pathname}`));
    });
    req.on('error', reject);

    if (payloadBuffer) {
      req.write(payloadBuffer);
    }
    req.end();
  });
}

export async function createSessionClient(serverCtx, roleOrCreds = {}) {
  const opts = typeof roleOrCreds === 'string' ? { role: roleOrCreds } : (roleOrCreds || {});
  const role = opts.role || 'customer';
  const defaults = DEFAULT_DEMO_CREDENTIALS[role] || {};
  const email = opts.email || defaults.email;
  const password = opts.password || defaults.password;
  if (!email || !password) {
    throw new Error(`createSessionClient: missing credentials for role "${role}"`);
  }

  const ip = opts.ip || serverCtx.nextIp(`sess-${role}`);
  let loginRes = await httpRequest(serverCtx.baseUrl, 'POST', '/api/auth/login', {
    ip,
    headers: { Origin: serverCtx.baseUrl },
    body: { email, password }
  });

  if (loginRes.status === 400 && String(loginRes.rawText || '').includes('EPERM')) {
    await delay(60);
    loginRes = await httpRequest(serverCtx.baseUrl, 'POST', '/api/auth/login', {
      ip,
      headers: { Origin: serverCtx.baseUrl },
      body: { email, password }
    });
  }

  if (loginRes.status !== 200 || !loginRes.cookies.nefertum_session) {
    throw new Error(
      `createSessionClient(${email}) failed: status=${loginRes.status}, body=${loginRes.rawText}`
    );
  }

  let token = loginRes.cookies.nefertum_session;
  let cookie = `nefertum_session=${token}`;
  const user = loginRes.json?.user || null;

  const client = {
    ip,
    get token() {
      return token;
    },
    get cookie() {
      return cookie;
    },
    user,
    role: user?.role || role,
    loginResponse: loginRes,
    request(method, reqPath, reqOpts = {}) {
      const m = String(method || 'GET').toUpperCase();
      const mergedHeaders = { ...(reqOpts.headers || {}) };
      const hasOriginHeader = Object.keys(mergedHeaders).some(k => k.toLowerCase() === 'origin');
      if (!hasOriginHeader && (m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE')) {
        mergedHeaders.Origin = serverCtx.baseUrl;
      }
      if (mergedHeaders.Origin === null) {
        delete mergedHeaders.Origin;
      }
      return httpRequest(serverCtx.baseUrl, m, reqPath, {
        ...reqOpts,
        headers: mergedHeaders,
        ip: reqOpts.ip ?? ip,
        cookie: reqOpts.cookie !== undefined ? reqOpts.cookie : cookie
      });
    },
    get(reqPath, reqOpts = {}) {
      return client.request('GET', reqPath, reqOpts);
    },
    post(reqPath, body, reqOpts = {}) {
      return client.request('POST', reqPath, { ...reqOpts, body });
    },
    put(reqPath, body, reqOpts = {}) {
      return client.request('PUT', reqPath, { ...reqOpts, body });
    },
    del(reqPath, reqOpts = {}) {
      return client.request('DELETE', reqPath, reqOpts);
    },
    delete(reqPath, reqOpts = {}) {
      return client.request('DELETE', reqPath, reqOpts);
    },
    async logout() {
      const res = await client.post('/api/auth/logout', {});
      token = '';
      cookie = '';
      return res;
    }
  };

  return client;
}

export async function startServer(options = {}) {
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxAttempts = 3;
  let lastErr = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const port = await getFreePort('127.0.0.1');
    const baseUrl = `http://127.0.0.1:${port}`;
    const childEnv = {
      ...process.env,
      PORT: String(port),
      TRUST_PROXY: options.trustProxy ?? '1',
      NODE_ENV: options.nodeEnv ?? 'test',
      NEFERTUM_DEMO_SEED: options.demoSeed ?? '1',
      ...(options.env || {})
    };

    const child = spawn(process.execPath, ['server.js'], {
      cwd: ROOT,
      env: childEnv,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    const appendLog = (prev, chunk) => {
      const next = prev + chunk.toString('utf8');
      return next.length > 32768 ? next.slice(-32768) : next;
    };
    child.stdout?.on('data', d => {
      stdout = appendLog(stdout, d);
    });
    child.stderr?.on('data', d => {
      stderr = appendLog(stderr, d);
    });

    let exitedEarly = false;
    let exitCode = null;
    let exitSignal = null;
    const exitPromise = new Promise(resolve => {
      child.once('exit', (code, sig) => {
        exitedEarly = true;
        exitCode = code;
        exitSignal = sig;
        resolve({ code, sig });
      });
    });

    let ipCounter = 1;
    let stopped = false;

    const serverCtx = {
      baseUrl,
      port,
      pid: child.pid,
      getLogs() {
        return { stdout, stderr };
      },
      nextIp(tag = '') {
        const idx = ipCounter++;
        const tierOctet = /t(\d)/i.exec(String(tag))?.[1] || '1';
        const oct2 = Math.min(250, Math.max(1, Number(tierOctet) || 1));
        const oct3 = ((idx >> 8) % 250) + 1;
        const oct4 = (idx % 250) + 1;
        return `10.${oct2}.${oct3}.${oct4}`;
      },
      request(method, reqPath, reqOpts = {}) {
        return httpRequest(baseUrl, method, reqPath, reqOpts);
      },
      createSessionClient(roleOrCreds) {
        return createSessionClient(serverCtx, roleOrCreds);
      },
      async stop() {
        if (stopped) return;
        stopped = true;
        try {
          if (!exitedEarly) {
            child.kill('SIGTERM');
            const waitStop = Promise.race([exitPromise, delay(3000).then(() => null)]);
            const res = await waitStop;
            if (!res && !exitedEarly) {
              child.kill('SIGKILL');
              await Promise.race([exitPromise, delay(1500)]);
            }
          }
        } finally {
          activeServers.delete(serverCtx);
        }
      }
    };

    activeServers.add(serverCtx);

    // Poll /api/catalog?limit=1 until 200
    const deadline = Date.now() + timeoutMs;
    let ready = false;
    while (Date.now() < deadline) {
      if (exitedEarly) break;
      try {
        const probe = await httpRequest(baseUrl, 'GET', '/api/catalog?limit=1', { timeoutMs: 1000 });
        if (probe.status === 200) {
          ready = true;
          break;
        }
      } catch (_) {}
      await delay(35);
    }

    if (ready) {
      return serverCtx;
    }

    await serverCtx.stop();
    const combinedErr = `${stderr}\n${stdout}`;
    if (combinedErr.includes('EADDRINUSE') && attempt < maxAttempts) {
      lastErr = new Error(`Port ${port} EADDRINUSE on attempt ${attempt}`);
      continue;
    }

    throw new Error(
      `startServer failed (port=${port}, exitedEarly=${exitedEarly}, code=${exitCode}, signal=${exitSignal})\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`
    );
  }

  throw lastErr || new Error('startServer failed after max attempts');
}

function detectBrowserBinary() {
  const candidates = [
    process.env.NEFERTUM_BROWSER_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ].filter(Boolean);

  for (const bin of candidates) {
    try {
      if (fs.existsSync(bin)) return bin;
    } catch (_) {}
  }
  return null;
}

const KEY_CODE_MAP = {
  Enter: { key: 'Enter', code: 'Enter', keyCode: 13 },
  Escape: { key: 'Escape', code: 'Escape', keyCode: 27 },
  Tab: { key: 'Tab', code: 'Tab', keyCode: 9 },
  Backspace: { key: 'Backspace', code: 'Backspace', keyCode: 8 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  Home: { key: 'Home', code: 'Home', keyCode: 36 },
  End: { key: 'End', code: 'End', keyCode: 35 },
  Space: { key: ' ', code: 'Space', keyCode: 32 },
  ' ': { key: ' ', code: 'Space', keyCode: 32 }
};

function resolveKeySpec(key) {
  if (KEY_CODE_MAP[key]) return KEY_CODE_MAP[key];
  const str = String(key);
  if (str.length === 1) {
    const upper = str.toUpperCase();
    const code = /[A-Z]/.test(upper)
      ? `Key${upper}`
      : /[0-9]/.test(str)
        ? `Digit${str}`
        : str;
    return { key: str, code, keyCode: upper.charCodeAt(0) };
  }
  return { key: str, code: str, keyCode: 0 };
}

export async function launchBrowser(options = {}) {
  const binary = options.binary || detectBrowserBinary();
  if (!binary) {
    return {
      available: false,
      reason: 'No Chrome or Edge binary detected (checked NEFERTUM_BROWSER_PATH, Chrome, Edge)'
    };
  }

  fs.mkdirSync(SCRATCH_TMP_DIR, { recursive: true });
  const unique = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const userDataDir = path.join(SCRATCH_TMP_DIR, `cdp_${unique}`);
  fs.mkdirSync(userDataDir, { recursive: true });

  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--window-size=1440,900',
    ...(options.extraArgs || []),
    'about:blank'
  ];

  const child = spawn(binary, args, {
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let exited = false;
  let browserStderr = '';
  child.stderr?.on('data', d => {
    browserStderr = (browserStderr + d.toString('utf8')).slice(-8192);
  });
  const exitPromise = new Promise(resolve => {
    child.once('exit', () => {
      exited = true;
      resolve();
    });
  });

  const activePortFile = path.join(userDataDir, 'DevToolsActivePort');
  let devToolsPort = null;
  let wsPath = null;
  const deadline = Date.now() + (options.timeoutMs ?? 12000);

  while (Date.now() < deadline) {
    if (exited) break;
    try {
      if (fs.existsSync(activePortFile)) {
        const lines = fs
          .readFileSync(activePortFile, 'utf8')
          .split(/\r?\n/)
          .map(s => s.trim())
          .filter(Boolean);
        if (lines.length >= 2 && Number(lines[0]) > 0) {
          devToolsPort = Number(lines[0]);
          wsPath = lines[1];
          break;
        }
      }
    } catch (_) {}
    await delay(40);
  }

  if (!devToolsPort || !wsPath) {
    killProcessSync(child.pid);
    await Promise.race([exitPromise, delay(1000)]);
    removeDirWithRetries(userDataDir);
    throw new Error(`Browser launched (${binary}) but DevToolsActivePort did not appear. STDERR:\n${browserStderr}`);
  }

  let versionInfo = null;
  try {
    const vRes = await httpRequest(`http://127.0.0.1:${devToolsPort}`, 'GET', '/json/version', { timeoutMs: 2000 });
    if (vRes.status === 200 && vRes.json) {
      versionInfo = vRes.json.Browser || null;
    }
  } catch (_) {}

  const wsUrl = `ws://127.0.0.1:${devToolsPort}${wsPath}`;
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`CDP WebSocket connect timeout: ${wsUrl}`)), 6000);
    ws.addEventListener('open', () => {
      clearTimeout(timer);
      resolve();
    });
    ws.addEventListener('error', err => {
      clearTimeout(timer);
      reject(new Error(`CDP WebSocket error: ${err?.message || 'connection failed'}`));
    });
  });

  let nextMsgId = 1;
  const pending = new Map();
  const sessionListeners = new Map();

  ws.addEventListener('message', ev => {
    let msg;
    try {
      msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
    } catch (_) {
      return;
    }
    if (msg.id !== undefined) {
      const entry = pending.get(msg.id);
      if (entry) {
        pending.delete(msg.id);
        if (msg.error) {
          entry.reject(new Error(`CDP ${entry.method} failed: ${msg.error.message} (${msg.error.code})`));
        } else {
          entry.resolve(msg.result || {});
        }
      }
      return;
    }
    if (msg.method) {
      const key = msg.sessionId || '';
      const listeners = sessionListeners.get(key);
      if (listeners) {
        for (const fn of listeners) {
          try {
            fn(msg.method, msg.params || {});
          } catch (_) {}
        }
      }
    }
  });

  ws.addEventListener('close', () => {
    for (const [, entry] of pending) {
      entry.reject(new Error('CDP WebSocket closed'));
    }
    pending.clear();
  });

  function send(method, params = {}, sessionId = undefined) {
    if (ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error(`CDP WebSocket is not open (state=${ws.readyState})`));
    }
    const id = nextMsgId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject, method });
      ws.send(JSON.stringify(payload));
    });
  }

  function onSessionEvent(sessionId, fn) {
    const key = sessionId || '';
    if (!sessionListeners.has(key)) sessionListeners.set(key, new Set());
    sessionListeners.get(key).add(fn);
    return () => sessionListeners.get(key)?.delete(fn);
  }

  let closed = false;

  const browserCtx = {
    available: true,
    binary,
    version: versionInfo || path.basename(binary),
    port: devToolsPort,
    userDataDir,
    _cleanupSync() {
      if (closed) return;
      closed = true;
      try {
        ws.close();
      } catch (_) {}
      killProcessSync(child.pid);
      removeDirWithRetries(userDataDir);
      activeBrowsers.delete(browserCtx);
    },
    async newPage() {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });

      await send('Page.enable', {}, sessionId);
      await send('Runtime.enable', {}, sessionId);
      await send('Network.enable', {}, sessionId);
      await send('DOM.enable', {}, sessionId);
      await send('Log.enable', {}, sessionId);

      const consoleErrors = [];
      const pageErrors = [];
      const failedRequests = [];
      const requestUrlMap = new Map();
      let loadWaiters = [];

      const unsub = onSessionEvent(sessionId, (method, params) => {
        if (method === 'Page.loadEventFired') {
          const waiters = loadWaiters;
          loadWaiters = [];
          waiters.forEach(w => w());
        } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
          const text = (params.args || [])
            .map(a => a.value ?? a.description ?? a.type)
            .join(' ');
          consoleErrors.push({ text, args: params.args || [], timestamp: params.timestamp });
        } else if (method === 'Log.entryAdded' && params.entry?.level === 'error') {
          consoleErrors.push({
            text: params.entry.text,
            source: params.entry.source,
            url: params.entry.url,
            timestamp: params.entry.timestamp
          });
        } else if (method === 'Runtime.exceptionThrown') {
          const det = params.exceptionDetails || {};
          const msg = det.exception?.description || det.text || 'Uncaught runtime exception';
          pageErrors.push({
            message: msg,
            lineNumber: det.lineNumber,
            columnNumber: det.columnNumber,
            url: det.url || null,
            timestamp: params.timestamp
          });
        } else if (method === 'Network.requestWillBeSent') {
          requestUrlMap.set(params.requestId, {
            url: params.request?.url,
            method: params.request?.method,
            type: params.type
          });
        } else if (method === 'Network.responseReceived') {
          const status = params.response?.status ?? 0;
          if (status >= 400) {
            const reqInfo = requestUrlMap.get(params.requestId) || {};
            failedRequests.push({
              url: params.response.url || reqInfo.url,
              status,
              statusText: params.response.statusText || '',
              method: reqInfo.method || 'GET',
              type: params.type || reqInfo.type || 'Other'
            });
          }
        } else if (method === 'Network.loadingFailed' && !params.canceled) {
          const reqInfo = requestUrlMap.get(params.requestId) || {};
          failedRequests.push({
            url: reqInfo.url || '',
            status: 0,
            statusText: '',
            errorText: params.errorText || 'net::ERR_FAILED',
            method: reqInfo.method || 'GET',
            type: params.type || reqInfo.type || 'Other'
          });
        }
      });

      const page = {
        targetId,
        sessionId,
        cdpSend(method, params = {}) {
          return send(method, params, sessionId);
        },
        async goto(url, gotoOpts = {}) {
          const navTimeout = gotoOpts.timeoutMs ?? 15000;
          const targetStr = String(url);
          let currentHref = '';
          try {
            currentHref = await page.evalJs(() => window.location.href);
          } catch (_) {}

          if (targetStr !== 'about:blank' && currentHref && currentHref !== 'about:blank') {
            let currentUrl = null;
            let targetUrl = null;
            try {
              currentUrl = new URL(currentHref);
              targetUrl = new URL(targetStr, currentHref);
            } catch (_) {}

            if (
              currentUrl &&
              targetUrl &&
              targetUrl.origin === currentUrl.origin &&
              targetUrl.pathname === currentUrl.pathname &&
              targetUrl.search === currentUrl.search
            ) {
              if (targetUrl.hash !== currentUrl.hash) {
                await page.evalJs(nextHash => {
                  window.location.hash = nextHash;
                }, targetUrl.hash);
                await page.evalJs(() => new Promise(r => setTimeout(r, 30)));
                return;
              }
              if (targetUrl.href === currentUrl.href) {
                let timer;
                let waiter;
                const waitLoad = new Promise((resolve, reject) => {
                  timer = setTimeout(() => {
                    loadWaiters = loadWaiters.filter(w => w !== waiter);
                    reject(new Error(`page.goto(${url}) timed out waiting for reload after ${navTimeout}ms`));
                  }, navTimeout);
                  waiter = () => {
                    clearTimeout(timer);
                    resolve();
                  };
                  loadWaiters.push(waiter);
                });
                try {
                  await send('Page.reload', {}, sessionId);
                  await waitLoad;
                } catch (err) {
                  clearTimeout(timer);
                  loadWaiters = loadWaiters.filter(w => w !== waiter);
                  throw err;
                }
                await page.evalJs(() => new Promise(r => setTimeout(r, 20)));
                return;
              }
            }
          }

          let timer;
          let waiter;
          const waitLoad = new Promise((resolve, reject) => {
            timer = setTimeout(() => {
              loadWaiters = loadWaiters.filter(w => w !== waiter);
              reject(new Error(`page.goto(${url}) timed out waiting for load after ${navTimeout}ms`));
            }, navTimeout);
            waiter = () => {
              clearTimeout(timer);
              resolve();
            };
            loadWaiters.push(waiter);
          });
          try {
            await send('Page.navigate', { url }, sessionId);
            await waitLoad;
          } catch (err) {
            clearTimeout(timer);
            loadWaiters = loadWaiters.filter(w => w !== waiter);
            throw err;
          }
          await page.evalJs(() => new Promise(r => setTimeout(r, 20)));
        },
        async evalJs(fnOrExpr, ...args) {
          const expression =
            typeof fnOrExpr === 'function'
              ? `(${fnOrExpr.toString()})(...${JSON.stringify(args)})`
              : String(fnOrExpr);
          const res = await send(
            'Runtime.evaluate',
            {
              expression,
              awaitPromise: true,
              returnByValue: true
            },
            sessionId
          );
          if (res.exceptionDetails) {
            const msg =
              res.exceptionDetails.exception?.description ||
              res.exceptionDetails.text ||
              'evalJs exception';
            throw new Error(`evalJs failed: ${msg}`);
          }
          return res.result ? res.result.value : undefined;
        },
        async waitForSelector(sel, ms = 5000, waitOpts = {}) {
          const deadline = Date.now() + ms;
          const requireVisible = Boolean(waitOpts.visible);
          while (Date.now() < deadline) {
            const found = await page.evalJs(
              (s, vis) => {
                const el = document.querySelector(s);
                if (!el) return false;
                if (!vis) return true;
                const rect = el.getBoundingClientRect();
                const style = getComputedStyle(el);
                return style.display !== 'none' && style.visibility !== 'hidden' && (rect.width > 0 || rect.height > 0);
              },
              sel,
              requireVisible
            );
            if (found) return true;
            await delay(30);
          }
          throw new Error(`waitForSelector("${sel}") timed out after ${ms}ms`);
        },
        async click(sel, clickOpts = {}) {
          await page.waitForSelector(sel, clickOpts.timeoutMs ?? 5000);
          const settleTimeout = Math.min(clickOpts.timeoutMs ?? 5000, 1500);
          const settleDeadline = Date.now() + settleTimeout;
          let prevBox = null;
          let box = null;

          while (true) {
            const scrollRes = await page.evalJs(s => {
              const el = document.querySelector(s);
              if (!el) return { found: false };
              el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' });
              const r = el.getBoundingClientRect();
              const cy = r.top + r.height / 2;
              if ((r.width > 0 || r.height > 0) && (cy < 0 || cy > window.innerHeight)) {
                window.scrollTo({
                  top: Math.max(0, window.scrollY + cy - window.innerHeight / 2),
                  behavior: 'instant'
                });
              }
              return { found: true };
            }, sel);
            if (!scrollRes || !scrollRes.found) {
              throw new Error(`click("${sel}"): element disappeared`);
            }

            await page.evalJs(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

            box = await page.evalJs(s => {
              const el = document.querySelector(s);
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return {
                x: r.left + r.width / 2,
                y: r.top + r.height / 2,
                w: r.width,
                h: r.height,
                vw: window.innerWidth,
                vh: window.innerHeight
              };
            }, sel);
            if (!box) throw new Error(`click("${sel}"): element disappeared`);

            const hasSize = box.w > 0 && box.h > 0;
            const inViewport = box.y >= 0 && box.y <= box.vh && box.x >= 0 && box.x <= box.vw;
            const settled =
              prevBox !== null &&
              Math.abs(box.x - prevBox.x) <= 2 &&
              Math.abs(box.y - prevBox.y) <= 2 &&
              Math.abs(box.w - prevBox.w) <= 2 &&
              Math.abs(box.h - prevBox.h) <= 2;

            if (hasSize && inViewport && settled) {
              break;
            }
            if (clickOpts.force && (!hasSize || Date.now() >= settleDeadline)) {
              await page.evalJs(s => document.querySelector(s)?.click(), sel);
              return;
            }
            if (Date.now() >= settleDeadline) {
              break;
            }
            prevBox = box;
            await delay(40);
          }

          if (box.w <= 0 || box.h <= 0) {
            if (clickOpts.force) {
              await page.evalJs(s => document.querySelector(s)?.click(), sel);
              return;
            }
            throw new Error(`click("${sel}"): element has zero bounding box (${box.w}x${box.h})`);
          }
          if (box.y < 0 || box.y > box.vh) {
            if (clickOpts.force) {
              await page.evalJs(s => document.querySelector(s)?.click(), sel);
              return;
            }
            throw new Error(`click("${sel}"): element center y=${box.y} is outside viewport [0, ${box.vh}]`);
          }
          if (box.x < 0 || box.x > box.vw) {
            if (clickOpts.force) {
              await page.evalJs(s => document.querySelector(s)?.click(), sel);
              return;
            }
            throw new Error(`click("${sel}"): element center x=${box.x} is outside viewport [0, ${box.vw}]`);
          }

          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y }, sessionId);
          await send(
            'Input.dispatchMouseEvent',
            { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 },
            sessionId
          );
          await send(
            'Input.dispatchMouseEvent',
            { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 },
            sessionId
          );
        },
        async type(sel, text, typeOpts = {}) {
          await page.waitForSelector(sel, typeOpts.timeoutMs ?? 5000);
          await page.evalJs(
            (s, shouldClear) => {
              const el = document.querySelector(s);
              if (!el) throw new Error('Element not found: ' + s);
              el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' });
              el.focus();
              if (document.activeElement !== el) {
                throw new Error('Element is not focusable (hidden or disabled): ' + s);
              }
              if (shouldClear && 'value' in el) {
                el.value = '';
                el.dispatchEvent(new Event('input', { bubbles: true }));
              }
            },
            sel,
            typeOpts.clear !== false
          );
          const str = String(text ?? '');
          if (str.length > 0) {
            await send('Input.insertText', { text: str }, sessionId);
          }
          if (typeOpts.dispatchChange) {
            await page.evalJs(s => {
              document.querySelector(s)?.dispatchEvent(new Event('change', { bubbles: true }));
            }, sel);
          }
        },
        async pressKey(key, keyOpts = {}) {
          const spec = resolveKeySpec(key);
          let modifiers = Number(keyOpts.modifiers || 0);
          if (keyOpts.altKey) modifiers |= 1;
          if (keyOpts.ctrlKey) modifiers |= 2;
          if (keyOpts.metaKey) modifiers |= 4;
          if (keyOpts.shiftKey) modifiers |= 8;

          const base = {
            key: spec.key,
            code: spec.code,
            windowsVirtualKeyCode: spec.keyCode,
            nativeVirtualKeyCode: spec.keyCode,
            modifiers
          };
          await send(
            'Input.dispatchKeyEvent',
            {
              ...base,
              type: spec.key.length === 1 && !modifiers ? 'keyDown' : 'rawKeyDown',
              ...(spec.key.length === 1 && !modifiers ? { text: spec.key, unmodifiedText: spec.key } : {})
            },
            sessionId
          );
          await send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' }, sessionId);
        },
        async setViewport(width, height) {
          await send(
            'Emulation.setDeviceMetricsOverride',
            {
              width: Number(width),
              height: Number(height),
              deviceScaleFactor: 1,
              mobile: Number(width) <= 480
            },
            sessionId
          );
        },
        async setReducedMotion(enabled) {
          await send(
            'Emulation.setEmulatedMedia',
            {
              features: [
                {
                  name: 'prefers-reduced-motion',
                  value: enabled ? 'reduce' : 'no-preference'
                }
              ]
            },
            sessionId
          );
        },
        async mockOnNewDocument(scriptSrc) {
          const res = await send(
            'Page.addScriptToEvaluateOnNewDocument',
            { source: String(scriptSrc) },
            sessionId
          );
          return res.identifier;
        },
        getConsoleErrors() {
          return [...consoleErrors];
        },
        getPageErrors() {
          return [...pageErrors];
        },
        getFailedRequests() {
          return [...failedRequests];
        },
        clearDiagnostics() {
          consoleErrors.length = 0;
          pageErrors.length = 0;
          failedRequests.length = 0;
        },
        async close() {
          unsub();
          try {
            await send('Target.closeTarget', { targetId });
          } catch (_) {}
        }
      };

      return page;
    },
    async close() {
      if (closed) return;
      closed = true;
      try {
        await Promise.race([send('Browser.close'), delay(1500)]);
      } catch (_) {}
      try {
        ws.close();
      } catch (_) {}
      if (!exited) {
        await Promise.race([exitPromise, delay(1500)]);
      }
      if (!exited) {
        killProcessSync(child.pid);
        await Promise.race([exitPromise, delay(1000)]);
      }
      removeDirWithRetries(userDataDir);
      activeBrowsers.delete(browserCtx);
    }
  };

  activeBrowsers.add(browserCtx);
  return browserCtx;
}

// ==================== HTML / CSS / WCAG LAYER A HELPERS ====================

function findRawElementEnd(html, contentStart, tagName) {
  const closeTag = `</${tagName}>`;
  const closeLen = closeTag.length;
  const len = html.length;
  const isScript = tagName === 'script';
  let k = contentStart;

  while (k < len) {
    const ch = html[k];
    if (ch === '<' && html.slice(k, k + closeLen).toLowerCase() === closeTag) {
      return k;
    }
    if (isScript && ch === '/' && html[k + 1] === '/') {
      const nl = html.indexOf('\n', k + 2);
      k = nl === -1 ? len : nl + 1;
      continue;
    }
    if (ch === '/' && html[k + 1] === '*') {
      const endComment = html.indexOf('*/', k + 2);
      k = endComment === -1 ? len : endComment + 2;
      continue;
    }
    if (ch === '"' || ch === "'" || (isScript && ch === '`')) {
      const quote = ch;
      k++;
      while (k < len) {
        if (html[k] === '\\') {
          k += 2;
          continue;
        }
        if (quote !== '`' && html[k] === '\n') {
          break;
        }
        if (html[k] === quote) {
          k++;
          break;
        }
        k++;
      }
      continue;
    }
    k++;
  }

  // Fallback to first literal closing tag if unclosed quote/regex occurred
  const fallbackIdx = html.toLowerCase().indexOf(closeTag, contentStart);
  return fallbackIdx === -1 ? len : fallbackIdx;
}

function scanHtmlTags(html) {
  const src = String(html || '');
  const len = src.length;
  const tags = [];
  let i = 0;

  while (i < len) {
    const lt = src.indexOf('<', i);
    if (lt === -1) break;

    if (src.startsWith('<!--', lt)) {
      const endComment = src.indexOf('-->', lt + 4);
      i = endComment === -1 ? len : endComment + 3;
      continue;
    }

    if (src.startsWith('<!', lt) || src.startsWith('<?', lt)) {
      const gt = src.indexOf('>', lt + 2);
      i = gt === -1 ? len : gt + 1;
      continue;
    }

    if (lt + 1 >= len || !/[a-zA-Z]/.test(src[lt + 1])) {
      i = lt + 1;
      continue;
    }

    let j = lt + 1;
    while (j < len && /[a-zA-Z0-9:-]/.test(src[j])) j++;
    const tagName = src.slice(lt + 1, j).toLowerCase();
    const attrs = [];

    while (j < len) {
      while (j < len && /\s/.test(src[j])) j++;
      if (j >= len) break;
      if (src[j] === '>') {
        j++;
        break;
      }
      if (src[j] === '/' && src[j + 1] === '>') {
        j += 2;
        break;
      }

      const nameStart = j;
      while (j < len && !/[\s=>/]/.test(src[j])) j++;
      const attrName = src.slice(nameStart, j).toLowerCase();
      if (!attrName) {
        j++;
        continue;
      }

      while (j < len && /\s/.test(src[j])) j++;
      let attrVal = '';
      if (j < len && src[j] === '=') {
        j++;
        while (j < len && /\s/.test(src[j])) j++;
        if (j < len && (src[j] === '"' || src[j] === "'")) {
          const quote = src[j++];
          const valStart = j;
          while (j < len && src[j] !== quote) j++;
          attrVal = src.slice(valStart, j);
          if (j < len && src[j] === quote) j++;
        } else {
          const valStart = j;
          while (j < len && !/[\s>]/.test(src[j])) j++;
          attrVal = src.slice(valStart, j);
        }
      }
      attrs.push({ name: attrName, value: attrVal });
    }

    tags.push({ tagName, attrs });

    if (tagName === 'script' || tagName === 'style') {
      const endRaw = findRawElementEnd(src, j, tagName);
      const closeLen = `</${tagName}>`.length;
      i = endRaw + closeLen <= len && src.slice(endRaw, endRaw + closeLen).toLowerCase() === `</${tagName}>`
        ? endRaw + closeLen
        : endRaw;
    } else {
      i = j;
    }
  }

  return tags;
}

export function parseHtmlIds(html) {
  const ids = [];
  for (const tag of scanHtmlTags(html)) {
    for (const attr of tag.attrs) {
      if (attr.name === 'id') {
        const val = attr.value.trim();
        if (val) ids.push(val);
      }
    }
  }
  return ids;
}

export function findDuplicateIds(html) {
  const ids = parseHtmlIds(html);
  const counts = new Map();
  for (const id of ids) {
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  const dups = [];
  for (const [id, count] of counts.entries()) {
    if (count > 1) dups.push({ id, count });
  }
  return dups;
}

export function extractAssetRefs(html) {
  const refs = [];
  for (const { tagName, attrs } of scanHtmlTags(html)) {
    if (tagName !== 'script' && tagName !== 'link' && tagName !== 'img' && tagName !== 'source') {
      continue;
    }
    const targetAttr = tagName === 'link' ? 'href' : 'src';
    for (const attr of attrs) {
      if (attr.name !== targetAttr) continue;
      const url = attr.value.trim();
      if (!url || url.startsWith('#') || /^(?:data:|mailto:|tel:|javascript:)/i.test(url)) continue;
      const isExternal = /^(?:https?:)?\/\//i.test(url);
      refs.push({ tag: tagName, attr: attr.name, url, isExternal });
    }
  }
  return refs;
}

function stripCssComments(css) {
  const src = String(css || '');
  const len = src.length;
  let out = '';
  let i = 0;
  let inQuote = null;

  while (i < len) {
    const ch = src[i];
    if (inQuote) {
      out += ch;
      if (ch === '\\' && i + 1 < len) {
        out += src[i + 1];
        i += 2;
        continue;
      }
      if (ch === inQuote) inQuote = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function splitCssDeclarations(body) {
  const decls = [];
  const len = body.length;
  let start = 0;
  let inQuote = null;
  let parenDepth = 0;

  for (let i = 0; i < len; i++) {
    const ch = body[i];
    if (inQuote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === inQuote) inQuote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
    } else if (ch === '(') {
      parenDepth++;
    } else if (ch === ')' && parenDepth > 0) {
      parenDepth--;
    } else if (ch === ';' && parenDepth === 0) {
      decls.push(body.slice(start, i));
      start = i + 1;
    }
  }
  if (start < len) {
    decls.push(body.slice(start));
  }
  return decls;
}

export function parseCssRules(css) {
  const stripped = stripCssComments(css);
  const rules = [];

  function parseBlock(text, media = null) {
    let i = 0;
    const len = text.length;
    while (i < len) {
      while (i < len && /\s/.test(text[i])) i++;
      if (i >= len) break;

      let openIdx = -1;
      let semiIdx = -1;
      let inQuote = null;
      let parenDepth = 0;
      for (let k = i; k < len; k++) {
        const ch = text[k];
        if (inQuote) {
          if (ch === '\\') {
            k++;
            continue;
          }
          if (ch === inQuote) inQuote = null;
          continue;
        }
        if (ch === '"' || ch === "'") {
          inQuote = ch;
        } else if (ch === '(') {
          parenDepth++;
        } else if (ch === ')' && parenDepth > 0) {
          parenDepth--;
        } else if (ch === ';' && parenDepth === 0) {
          semiIdx = k;
          break;
        } else if (ch === '{') {
          openIdx = k;
          break;
        }
      }

      if (semiIdx !== -1) {
        i = semiIdx + 1;
        continue;
      }
      if (openIdx === -1) break;

      const header = text.slice(i, openIdx).trim();

      let depth = 1;
      let j = openIdx + 1;
      inQuote = null;
      while (j < len && depth > 0) {
        const ch = text[j];
        if (inQuote) {
          if (ch === '\\') {
            j += 2;
            continue;
          }
          if (ch === inQuote) inQuote = null;
          j++;
          continue;
        }
        if (ch === '"' || ch === "'") {
          inQuote = ch;
        } else if (ch === '{') {
          depth++;
        } else if (ch === '}') {
          depth--;
        }
        j++;
      }

      const body = depth === 0 ? text.slice(openIdx + 1, j - 1) : text.slice(openIdx + 1, j);
      i = j;

      if (!header) continue;
      const lowerHeader = header.toLowerCase();
      if (
        lowerHeader.startsWith('@media') ||
        lowerHeader.startsWith('@supports') ||
        lowerHeader.startsWith('@container') ||
        lowerHeader.startsWith('@layer')
      ) {
        parseBlock(body, header);
      } else if (lowerHeader.startsWith('@')) {
        continue;
      } else {
        const declarations = {};
        for (const decl of splitCssDeclarations(body)) {
          const colon = decl.indexOf(':');
          if (colon <= 0) continue;
          const prop = decl.slice(0, colon).trim().toLowerCase();
          const val = decl.slice(colon + 1).trim();
          if (prop && val) declarations[prop] = val;
        }
        rules.push({
          selector: header,
          declarations,
          media,
          raw: `${header} { ${body.trim()} }`
        });
      }
    }
  }

  parseBlock(stripped, null);
  return rules;
}

function parseAlphaToken(rawAlpha) {
  if (rawAlpha === undefined || rawAlpha === null || rawAlpha === '') return 1;
  const s = String(rawAlpha).trim();
  if (s.endsWith('%')) {
    const pct = Number(s.slice(0, -1));
    return Number.isFinite(pct) ? Math.max(0, Math.min(1, pct / 100)) : NaN;
  }
  const num = Number(s);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : NaN;
}

export function hexToRgb(hexOrRgb) {
  if (hexOrRgb && typeof hexOrRgb === 'object' && 'r' in hexOrRgb && 'g' in hexOrRgb && 'b' in hexOrRgb) {
    const out = {
      r: Number(hexOrRgb.r),
      g: Number(hexOrRgb.g),
      b: Number(hexOrRgb.b)
    };
    if ('a' in hexOrRgb && hexOrRgb.a !== undefined && Number(hexOrRgb.a) < 1) {
      out.a = Math.max(0, Math.min(1, Number(hexOrRgb.a)));
    }
    return out;
  }
  const str = String(hexOrRgb || '').trim();
  if (str.toLowerCase() === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  // Legacy comma syntax: rgb(r, g, b) / rgba(r, g, b, a)
  const rgbCommaMatch =
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+%?))?\s*\)$/i.exec(str);
  if (rgbCommaMatch) {
    const a = parseAlphaToken(rgbCommaMatch[4]);
    if (Number.isNaN(a)) throw new Error(`Invalid color value for hexToRgb: "${hexOrRgb}"`);
    const out = {
      r: Math.round(Number(rgbCommaMatch[1])),
      g: Math.round(Number(rgbCommaMatch[2])),
      b: Math.round(Number(rgbCommaMatch[3]))
    };
    if (a < 1) out.a = a;
    return out;
  }

  // CSS Color 4 space-separated syntax: rgb(r g b) / rgb(r g b / a) / rgba(r g b / a)
  const rgbSpaceMatch =
    /^rgba?\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i.exec(str);
  if (rgbSpaceMatch) {
    const a = parseAlphaToken(rgbSpaceMatch[4]);
    if (Number.isNaN(a)) throw new Error(`Invalid color value for hexToRgb: "${hexOrRgb}"`);
    const out = {
      r: Math.round(Number(rgbSpaceMatch[1])),
      g: Math.round(Number(rgbSpaceMatch[2])),
      b: Math.round(Number(rgbSpaceMatch[3]))
    };
    if (a < 1) out.a = a;
    return out;
  }

  const clean = str.replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16)
    };
  }
  if (/^[0-9a-f]{4}$/i.test(clean)) {
    const a = parseInt(clean[3] + clean[3], 16) / 255;
    const out = {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16)
    };
    if (a < 1) out.a = a;
    return out;
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16)
    };
  }
  if (/^[0-9a-f]{8}$/i.test(clean)) {
    const a = parseInt(clean.slice(6, 8), 16) / 255;
    const out = {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16)
    };
    if (a < 1) out.a = a;
    return out;
  }
  throw new Error(`Invalid color value for hexToRgb: "${hexOrRgb}"`);
}

export function relativeLuminance(rgbInput) {
  const rgb = hexToRgb(rgbInput);
  if (rgb.a !== undefined && rgb.a === 0) {
    throw new Error('Transparent color cannot be evaluated by contrastRatio without compositing');
  }
  const channels = [rgb.r, rgb.g, rgb.b].map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(fgHexOrRgb, bgHexOrRgb) {
  const l1 = relativeLuminance(fgHexOrRgb);
  const l2 = relativeLuminance(bgHexOrRgb);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export { assert };
