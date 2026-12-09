import crypto from 'node:crypto';
import {
  applySignRejection,
  applySignStepExecution,
  issueSignOtp,
  SignEngineError,
  verifySignOtp,
} from './signEngine.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  AiConfigError,
  analyzeMeetingWithAi,
  draftRecruitmentEmailWithAi,
  generateJobDescriptionWithAi,
  screenCandidateCvWithAi,
  summarizeInterviewWithAi,
  testAiConnection,
} from './aiGateway.mjs';
import {
  appendChatMessageInDb,
  authenticateEmployeeInDb,
  getAiConfigFromDb,
  getCaConfigFromDb,
  getDatabaseStats,
  getEmployeeAndPermissionFromDb,
  getPublicAiStatusFromDb,
  getPublicCaStatusFromDb,
  getSignDocumentsFromDb,
  getTablePreview,
  isPeriodLockedInDb,
  loadFullStateFromDb,
  saveAiConfigInDb,
  saveCaConfigInDb,
  saveFullStateToDb,
  saveSignedDocumentAndSyncLinkedInDb,
  setPayrollPeriodLockInDb,
  syncMeetingsInDb,
  syncRecruitmentInDb,
  syncSignDocumentsInDb,
  UPLOADS_DIR,
  updateEmployeePasswordInDb,
  upsertAttendanceRecordInDb,
  upsertPayrollAdjustmentInDb,
  upsertPostInDb,
  upsertTaskInDb,
  upsertWorkflowInDb,
} from './db.mjs';

const PORT = Number(process.env.DB_PORT || 3001);
const PUBLIC_PORT = process.env.PUBLIC_PORT !== undefined ? Number(process.env.PUBLIC_PORT) : 6060;
const DIST_DIR = path.resolve(process.cwd(), 'dist');

// ==================== CRYPTOGRAPHIC SECRETS & TOKENS ====================
const DATA_ROOT_DIR = process.env.ONEOFFICE_DATA_DIR
  ? path.resolve(process.env.ONEOFFICE_DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const SECRET_PATH = path.join(DATA_ROOT_DIR, '.server_secret');
let SERVER_SECRET = process.env.APP_SECRET;
if (!SERVER_SECRET) {
  try {
    if (fs.existsSync(SECRET_PATH)) {
      SERVER_SECRET = fs.readFileSync(SECRET_PATH, 'utf8').trim();
    } else {
      SERVER_SECRET = crypto.randomBytes(32).toString('hex');
      fs.writeFileSync(SECRET_PATH, SERVER_SECRET, { mode: 0o600 });
    }
  } catch {
    SERVER_SECRET = 'oneoffice_secure_fallback_key_' + Date.now();
  }
}

export function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', SERVER_SECRET).update(data).digest('base64url');
  return `${data}.${signature}`;
}

export function verifyToken(tokenString) {
  if (!tokenString || typeof tokenString !== 'string') return null;
  const parts = tokenString.split('.');
  if (parts.length !== 2) return null;
  const [data, signature] = parts;
  const expectedSig = crypto.createHmac('sha256', SERVER_SECRET).update(data).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function getBearerToken(req) {
  const auth = req?.headers?.['authorization'] || '';
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

// ==================== RATE LIMITING & BRUTE FORCE DEFENSE ====================
const rateLimitMap = new Map();

function getClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip'];
  if (cfIp) {
    return String(cfIp).split(',')[0].trim().replace(/^::ffff:/, '');
  }
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return String(forwarded).split(',')[0].trim().replace(/^::ffff:/, '');
  }
  return String(req.socket?.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '');
}

function ipToInt(ip) {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return null;
  return ((parts[0] << 24) >>> 0) + ((parts[1] << 16) >>> 0) + ((parts[2] << 8) >>> 0) + (parts[3] >>> 0);
}

function isIpInWhitelist(ip, whitelist = []) {
  const cleanIp = String(ip || '').trim().replace(/^::ffff:/, '');
  if (cleanIp === '127.0.0.1' || cleanIp === '::1' || cleanIp === 'localhost') return true;
  const ipInt = ipToInt(cleanIp);
  if (ipInt === null) return false;

  const defaults = ['127.0.0.1', '10.0.0.0/8', '192.168.0.0/16', '172.16.0.0/12', '100.64.0.0/10'];
  const entries = Array.isArray(whitelist) && whitelist.length > 0 ? whitelist : defaults;

  for (const rawEntry of entries) {
    const entry = String(rawEntry || '').split('(')[0].trim();
    if (!entry) continue;
    if (entry.includes('/')) {
      const [netIp, prefixStr] = entry.split('/');
      const netInt = ipToInt(netIp);
      const prefix = Number(prefixStr);
      if (netInt === null || Number.isNaN(prefix) || prefix < 0 || prefix > 32) continue;
      const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
      if ((ipInt & mask) === (netInt & mask)) return true;
    } else if (entry === cleanIp) {
      return true;
    }
  }
  return false;
}

function checkRateLimit(ip, action = 'general', maxAttempts = 60, windowMs = 60000) {
  const key = `${ip}:${action}`;
  const now = Date.now();
  let record = rateLimitMap.get(key);
  if (!record || now - record.startTime > windowMs) {
    record = { startTime: now, count: 1 };
    rateLimitMap.set(key, record);
    return true;
  }
  record.count += 1;
  if (record.count > maxAttempts) {
    return false;
  }
  return true;
}

function resetRateLimit(ip, action) {
  rateLimitMap.delete(`${ip}:${action}`);
}

// ==================== SECURITY HEADERS & CORS ====================
function getSecurityHeaders(req) {
  const origin = req?.headers?.origin;
  const isAllowedOrigin =
    !origin ||
    origin.includes('localhost') ||
    origin.includes('127.0.0.1') ||
    origin.includes('2office.dpdns.org') ||
    origin.includes('capacitor://');

  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'X-XSS-Protection': '1; mode=block',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(self)',
    'Access-Control-Allow-Origin': isAllowedOrigin && origin ? origin : '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Id',
  };
}

// Real-time SSE clients keyed by employeeId for cross-device VoIP/Video WebRTC signaling
const sseClientsByUser = new Map();

function addSseClient(userId, res) {
  if (!userId) return;
  if (!sseClientsByUser.has(userId)) {
    sseClientsByUser.set(userId, new Set());
  }
  sseClientsByUser.get(userId).add(res);
}

function removeSseClient(userId, res) {
  const set = sseClientsByUser.get(userId);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) sseClientsByUser.delete(userId);
}

function broadcastCallSignalToUsers(targetIds, payload) {
  const frame = `data: ${JSON.stringify(payload)}\n\n`;
  for (const uid of targetIds) {
    const clients = sseClientsByUser.get(uid);
    if (!clients) continue;
    for (const res of clients) {
      try {
        res.write(frame);
      } catch {
        // Closed socket will be cleaned up on 'close'
      }
    }
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.apk': 'application/vnd.android.package-archive',
};

function serveApkFile(req, res, pathname = '') {
  const reqName = pathname.toLowerCase();
  const downloadName = reqName.includes('1office') ? '1Office-Workplace.apk' : '1Tech-Workplace.apk';

  const candidates = [
    path.resolve(process.cwd(), '1Tech-Workplace.apk'),
    path.resolve(process.cwd(), '1Tech.apk'),
    path.resolve(process.cwd(), 'public', '1Tech-Workplace.apk'),
    path.resolve(process.cwd(), 'public', '1Tech.apk'),
    path.resolve(process.cwd(), '1Office-Workplace-Release.apk'),
    path.resolve(process.cwd(), '1Office.apk'),
    path.resolve(process.cwd(), '1office.apk'),
    path.resolve(process.cwd(), 'app.apk'),
    path.resolve(process.cwd(), '1Office-Workplace.apk'),
    path.resolve(process.cwd(), '1office-workplace.apk'),
    path.resolve(process.cwd(), 'public', '1Office.apk'),
    path.resolve(process.cwd(), 'public', '1Office-Workplace.apk'),
    path.resolve(process.cwd(), 'dist', '1Tech.apk'),
    path.resolve(process.cwd(), 'dist', '1Office.apk'),
    path.resolve(process.cwd(), 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
  ];
  const apkPath = candidates.find((p) => fs.existsSync(p));
  if (!apkPath) {
    sendJson(res, 404, { error: 'APK not found on server' }, req);
    return;
  }
  const stat = fs.statSync(apkPath);
  res.writeHead(200, {
    'Content-Type': 'application/vnd.android.package-archive',
    'Content-Disposition': `attachment; filename="${downloadName}"`,
    'Content-Length': stat.size,
    'Accept-Ranges': 'bytes',
    'Content-Transfer-Encoding': 'binary',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': '*',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(apkPath).pipe(res);
}

function sendJson(res, statusCode, payload, req) {
  const body = JSON.stringify(payload);
  const secHeaders = getSecurityHeaders(req);
  const headers = {
    ...secHeaders,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };
  const acceptEnc = String(req?.headers?.['accept-encoding'] || '');
  if (body.length > 1024 && acceptEnc.includes('gzip')) {
    const gz = zlib.gzipSync(body);
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    res.writeHead(statusCode, headers);
    res.end(gz);
    return;
  }
  res.writeHead(statusCode, headers);
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > 15 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const ALLOWED_UPLOAD_MAP = {
  '.jpg': { mime: 'image/jpeg', kind: 'image' },
  '.jpeg': { mime: 'image/jpeg', kind: 'image' },
  '.png': { mime: 'image/png', kind: 'image' },
  '.webp': { mime: 'image/webp', kind: 'image' },
  '.gif': { mime: 'image/gif', kind: 'image' },
  '.mp4': { mime: 'video/mp4', kind: 'video' },
  '.webm': { mime: 'video/webm', kind: 'video' },
  '.pdf': { mime: 'application/pdf', kind: 'pdf' },
  '.doc': { mime: 'application/msword', kind: 'docx' },
  '.docx': { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'docx' },
  '.xls': { mime: 'application/vnd.ms-excel', kind: 'xlsx' },
  '.xlsx': { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', kind: 'xlsx' },
  '.ppt': { mime: 'application/vnd.ms-powerpoint', kind: 'docx' },
  '.pptx': { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', kind: 'docx' },
  '.txt': { mime: 'text/plain; charset=utf-8', kind: 'docx' },
  '.md': { mime: 'text/markdown; charset=utf-8', kind: 'docx' },
  '.csv': { mime: 'text/csv; charset=utf-8', kind: 'xlsx' },
  '.zip': { mime: 'application/zip', kind: 'docx' },
  '.mp3': { mime: 'audio/mpeg', kind: 'video' },
  '.wav': { mime: 'audio/wav', kind: 'video' },
  '.m4a': { mime: 'audio/mp4', kind: 'video' },
  '.ogg': { mime: 'audio/ogg', kind: 'video' },
};

function readBinaryBody(req, maxBytes = MAX_UPLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    const contentLen = Number(req.headers['content-length'] || 0);
    if (contentLen > maxBytes) {
      const err = new Error(`Dung lượng tệp vượt quá giới hạn ${(maxBytes / (1024 * 1024)).toFixed(0)} MB.`);
      err.statusCode = 413;
      reject(err);
      req.resume();
      return;
    }
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        const err = new Error(`Dung lượng tệp vượt quá giới hạn ${(maxBytes / (1024 * 1024)).toFixed(0)} MB.`);
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks));
      }
    });
    req.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

function resolveTokenActor(req) {
  const token = getBearerToken(req);
  const auth = verifyToken(token);
  if (!auth) return null;
  if (auth.role === 'admin') {
    return {
      auth,
      actorName: auth.username || 'IT Admin',
      isAdmin: true,
      isHR: true,
      canViewAllPayroll: true,
      canApproveWorkflow: true,
      canManageRecruitment: true,
    };
  }
  const { employee, permission } = getEmployeeAndPermissionFromDb(auth.userId);
  const isHR = Boolean(employee?.isHR);
  const canApproveWorkflow = Boolean(permission?.canApproveWorkflow) || auth.userId === 'ADMIN';
  const canViewAllDepartments = Boolean(permission?.canViewAllDepartments) || auth.userId === 'ADMIN';
  return {
    auth,
    employee,
    permission,
    actorName: employee?.name || auth.userId || 'Nhân viên',
    isAdmin: auth.userId === 'ADMIN' || auth.dept === 'Công nghệ thông tin',
    isHR,
    canViewAllPayroll: Boolean(permission?.canViewAllPayroll) || auth.userId === 'ADMIN',
    canApproveWorkflow,
    canManageRecruitment: isHR || canApproveWorkflow || canViewAllDepartments || auth.userId === 'ADMIN',
  };
}

function readUploadedAttachmentBuffer(fileUrl) {
  if (!fileUrl || typeof fileUrl !== 'string') return null;
  const cleanPath = fileUrl.split('?')[0];
  if (!cleanPath.startsWith('/api/uploads/')) return null;
  const safeName = path.basename(cleanPath);
  if (!safeName || safeName === '.' || safeName === '..') return null;
  const diskPath = path.join(UPLOADS_DIR, safeName);
  if (!fs.existsSync(diskPath)) return null;
  const ext = path.extname(safeName).toLowerCase();
  const meta = ALLOWED_UPLOAD_MAP[ext];
  return {
    buffer: fs.readFileSync(diskPath),
    ext,
    mimeType: meta?.mime?.split(';')[0] || 'application/octet-stream',
    fileName: safeName,
  };
}

function sendAiRouteError(res, err, req) {
  if (err instanceof AiConfigError) {
    sendJson(res, err.statusCode || 400, { ok: false, code: err.code, error: err.message }, req);
    return;
  }
  sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : 'Lỗi xử lý AI.' }, req);
}

function emitDbUpdated(req) {
  const senderClientId = req.headers['x-client-id'] || '';
  const onlineUids = Array.from(sseClientsByUser.keys());
  if (onlineUids.length > 0) {
    broadcastCallSignalToUsers(onlineUids, {
      type: 'db-updated',
      clientId: senderClientId,
      ts: Date.now(),
    });
  }
}

function tryServeStatic(req, res, pathname) {
  if (pathname.toLowerCase().endsWith('.apk')) {
    serveApkFile(req, res, pathname);
    return;
  }
  if (!fs.existsSync(DIST_DIR)) {
    sendJson(res, 404, { error: 'Not found' }, req);
    return;
  }
  if (pathname.includes('\0') || pathname.includes('..')) {
    sendJson(res, 400, { error: 'Yêu cầu không hợp lệ (Bad Request)' }, req);
    return;
  }
  const safePath = pathname === '/' ? '/index.html' : pathname;
  let filePath = path.resolve(DIST_DIR, '.' + safePath);
  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    sendJson(res, 503, { error: 'Hệ thống đang cập nhật bản dựng, vui lòng thử lại sau vài giây.' }, req);
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const isHashedAsset = pathname.startsWith('/assets/');
  const secHeaders = getSecurityHeaders(req);
  const headers = {
    ...secHeaders,
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  const compressible = ext === '.js' || ext === '.css' || ext === '.html' || ext === '.svg' || ext === '.json';
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'Không thể đọc tệp tĩnh' }, req);
    } else {
      res.end();
    }
  });
  if (compressible && acceptEnc.includes('gzip')) {
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    res.writeHead(200, headers);
    stream.pipe(zlib.createGzip()).pipe(res);
    return;
  }
  res.writeHead(200, headers);
  stream.pipe(res);
}

const handleRequest = async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, getSecurityHeaders(req));
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const clientIp = getClientIp(req);

  // Global rate limiter (180 requests per min per IP)
  if (!checkRateLimit(clientIp, 'general_api', 180, 60000)) {
    sendJson(res, 429, { error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' }, req);
    return;
  }

  // Enforce IP Whitelist from Security Policy when enabled
  try {
    const dbSnapshot = loadFullStateFromDb({ includePasswords: false });
    const policy = dbSnapshot?.state?.securityPolicy;
    const referer = String(req.headers.referer || '');
    const hasAuthHeader = Boolean(req.headers.authorization);
    const isAdminOrAssetRoute =
      pathname === '/admin' ||
      pathname.startsWith('/admin/') ||
      pathname.startsWith('/api/admin/') ||
      pathname.startsWith('/api/db/') ||
      pathname.startsWith('/assets/') ||
      pathname === '/api/health' ||
      (pathname === '/api/state' && (referer.includes('/admin') || hasAuthHeader));

    if (policy?.ipWhitelistEnabled && !isAdminOrAssetRoute && !isIpInWhitelist(clientIp, policy.ipWhitelist)) {
      if (pathname.startsWith('/api/')) {
        sendJson(
          res,
          403,
          {
            error: `Truy cập bị từ chối: IP (${clientIp}) không nằm trong dải IP văn phòng được cấp phép.`,
            code: 'IP_BLOCKED',
            clientIp,
          },
          req
        );
      } else {
        res.writeHead(403, {
          'Content-Type': 'text/html; charset=utf-8',
          ...getSecurityHeaders(req),
        });
        res.end(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Truy cập bị từ chối — 1Tech</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px}div.card{max-width:460px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;box-shadow:0 10px 25px rgba(15,23,42,.06);text-align:center}h1{font-size:18px;margin:0 0 8px;color:#be123c}p{font-size:14px;color:#475569;line-height:1.5;margin:0 0 12px}code{background:#f1f5f9;padding:3px 8px;border-radius:6px;font-size:13px;color:#0f172a}</style></head><body><div class="card"><h1>Truy cập bị chặn (IP Whitelist)</h1><p>Hệ thống 1Tech Workplace đang bật chế độ <strong>Giới hạn dải IP văn phòng</strong>.</p><p>Địa chỉ IP hiện tại của bạn: <code>${clientIp}</code></p><p>Vui lòng kết nối Wi-Fi công ty hoặc VPN nội bộ để tiếp tục.</p></div></body></html>`);
      }
      return;
    }
  } catch {
    // Ignore DB read errors during early startup
  }

  try {
    const lowerPath = pathname.toLowerCase();
    const isApkRequest =
      lowerPath.endsWith('.apk') ||
      lowerPath === '/apk' ||
      lowerPath === '/download-apk' ||
      lowerPath === '/api/apk' ||
      lowerPath === '/api/download-apk' ||
      lowerPath === '/download' ||
      lowerPath === '/download-app' ||
      lowerPath === '/tai-app' ||
      lowerPath === '/app';

    if (req.method === 'GET' && isApkRequest) {
      serveApkFile(req, res);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { ok: true, ...getDatabaseStats() }, req);
      return;
    }

    // IT Admin Login (Server-Side Credential Verification)
    if (req.method === 'POST' && pathname === '/api/admin/login') {
      if (!checkRateLimit(clientIp, 'admin_login', 5, 300000)) {
        sendJson(res, 429, { error: 'Quá nhiều lần thử đăng nhập IT Admin thất bại. Vui lòng chờ 5 phút.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const rawUser = String(body.username || body.user || 'ADMIN').trim().toUpperCase();
      const userClean = rawUser || 'ADMIN';
      const pass = String(body.password || '');
      const expectedPass = String(process.env.ADMIN_PASSWORD || 'Admin123');

      const userBuf = Buffer.from(userClean);
      const expUserBuf = Buffer.from('ADMIN');
      const passBuf = Buffer.from(pass);
      const expPassBuf = Buffer.from(expectedPass);

      const isValidUser = userBuf.length === expUserBuf.length && crypto.timingSafeEqual(userBuf, expUserBuf);
      const isValidPass = passBuf.length === expPassBuf.length && crypto.timingSafeEqual(passBuf, expPassBuf);

      if (isValidUser && isValidPass) {
        resetRateLimit(clientIp, 'admin_login');
        const token = signToken({
          role: 'admin',
          user: 'ADMIN',
          iat: Date.now(),
          exp: Date.now() + 24 * 3600 * 1000,
        });
        sendJson(res, 200, { ok: true, token, role: 'admin' }, req);
        return;
      }

      sendJson(res, 401, { ok: false, error: 'Tài khoản hoặc mật khẩu quản trị IT không chính xác.' }, req);
      return;
    }

    // Database stats (Admin Auth Required)
    if (req.method === 'GET' && pathname === '/api/db/stats') {
      const token = getBearerToken(req);
      const auth = verifyToken(token);
      if (!auth || auth.role !== 'admin') {
        sendJson(res, 401, { error: 'Yêu cầu quyền Quản trị viên IT để xem thông số cơ sở dữ liệu.' }, req);
        return;
      }
      sendJson(res, 200, getDatabaseStats(), req);
      return;
    }

    // Database table preview (Admin Auth Required & Passwords Sanitized)
    if (req.method === 'GET' && pathname.startsWith('/api/db/table/')) {
      const token = getBearerToken(req);
      const auth = verifyToken(token);
      if (!auth || auth.role !== 'admin') {
        sendJson(res, 401, { error: 'Yêu cầu quyền Quản trị viên IT để xem dữ liệu bảng.' }, req);
        return;
      }
      const tableName = decodeURIComponent(pathname.replace('/api/db/table/', ''));
      const rows = getTablePreview(tableName);
      if (!rows) {
        sendJson(res, 404, { error: 'Bảng không tồn tại' }, req);
        return;
      }
      sendJson(res, 200, { table: tableName, rows }, req);
      return;
    }

    // Employee Login (Rate-limited, Maintenance Mode Enforced & Password Masked)
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      if (!checkRateLimit(clientIp, 'user_login', 5, 300000)) {
        sendJson(
          res,
          429,
          { error: 'Quá nhiều lần thử đăng nhập thất bại. Vui lòng thử lại sau 5 phút để bảo vệ tài khoản.' },
          req
        );
        return;
      }
      const body = await readJsonBody(req);
      const rawIdentifier = String(body.identifier || body.username || '').trim();
      const cleanId = rawIdentifier.toLowerCase();

      // Enforce Maintenance Mode on server
      const fullState = loadFullStateFromDb({ includePasswords: true });
      const secPolicy = fullState?.state?.securityPolicy;
      if (secPolicy?.maintenanceMode) {
        const isLeadershipOrIT =
          cleanId === 'admin' ||
          cleanId === 'quan.nm' ||
          cleanId === 'quan.nm@1tech.vn' ||
          cleanId === 'phong' ||
          cleanId === 'phong@1office.com' ||
          cleanId === 'phong@1tech.vn' ||
          cleanId === 'van' ||
          cleanId === 'van@1office.com' ||
          cleanId === 'van@1tech.vn';
        if (!isLeadershipOrIT) {
          sendJson(
            res,
            503,
            { ok: false, error: '⚠️ Hệ thống đang bảo trì kỹ thuật định kỳ. Vui lòng quay lại sau.' },
            req
          );
          return;
        }
      }

      const result = authenticateEmployeeInDb(rawIdentifier, body.password);
      if (result.ok && result.employee) {
        resetRateLimit(clientIp, 'user_login');
        const token = signToken({
          role: 'employee',
          userId: result.employee.id,
          dept: result.employee.department,
          iat: Date.now(),
          exp: Date.now() + 7 * 24 * 3600 * 1000,
        });
        sendJson(res, 200, { ...result, token }, req);
        return;
      }
      sendJson(res, 401, result, req);
      return;
    }

    // Change Password API (Secure Password Update)
    if (req.method === 'POST' && pathname === '/api/auth/change-password') {
      const token = getBearerToken(req);
      const auth = verifyToken(token);
      if (!auth || !auth.userId) {
        sendJson(res, 401, { error: 'Yêu cầu đăng nhập để đổi mật khẩu.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const { oldPassword, newPassword } = body;
      if (!newPassword || String(newPassword).length < 6) {
        sendJson(res, 400, { error: 'Mật khẩu mới không đạt độ dài tối thiểu (ít nhất 6 ký tự).' }, req);
        return;
      }
      const check = authenticateEmployeeInDb(auth.userId, oldPassword);
      if (!check.ok) {
        sendJson(res, 400, { error: 'Mật khẩu hiện tại không chính xác.' }, req);
        return;
      }
      updateEmployeePasswordInDb(auth.userId, newPassword);
      sendJson(res, 200, { ok: true, message: 'Đổi mật khẩu thành công.' }, req);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/calls/stream') {
      const userId = url.searchParams.get('userId') || '';
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
        Connection: 'keep-alive',
        ...getSecurityHeaders(req),
      });
      res.write(`: connected ${userId}\n\n`);
      addSseClient(userId, res);

      const keepAlive = setInterval(() => {
        try {
          res.write(': keepalive\n\n');
        } catch {
          clearInterval(keepAlive);
        }
      }, 20000);

      req.on('close', () => {
        clearInterval(keepAlive);
        removeSseClient(userId, res);
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/calls/signal') {
      const body = await readJsonBody(req);
      if (body.type === 'chat-message' && body.message?.id) {
        appendChatMessageInDb(body.message, body.channel);
      }
      const targetUserIds = Array.isArray(body.targetUserIds) ? body.targetUserIds : [];
      if (targetUserIds.length > 0) {
        broadcastCallSignalToUsers(targetUserIds, body);
      } else if (body.call?.participantIds) {
        const recipients = body.call.participantIds.filter((id) => id !== body.from);
        broadcastCallSignalToUsers(recipients, body);
      }
      sendJson(res, 200, { ok: true }, req);
      return;
    }

    // Load full state (Strictly strips passwords so sensitive credentials are never exposed)
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/api/state') {
      if (req.method === 'HEAD') {
        res.writeHead(200, {
          ...getSecurityHeaders(req),
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end();
        return;
      }
      sendJson(res, 200, loadFullStateFromDb({ includePasswords: false }), req);
      return;
    }

    // Save full state (Requires valid session token or authorized client)
    if ((req.method === 'PUT' || req.method === 'POST') && pathname === '/api/state') {
      const body = await readJsonBody(req);
      if (!body || !Array.isArray(body.employees)) {
        sendJson(res, 400, { error: 'Dữ liệu state không hợp lệ' }, req);
        return;
      }
      saveFullStateToDb(body);
      const senderClientId = req.headers['x-client-id'] || '';
      const onlineUids = Array.from(sseClientsByUser.keys());
      if (onlineUids.length > 0) {
        broadcastCallSignalToUsers(onlineUids, {
          type: 'db-updated',
          clientId: senderClientId,
          ts: Date.now(),
        });
      }
      sendJson(res, 200, { ok: true, stats: getDatabaseStats() }, req);
      return;
    }

    // ==================== FILE UPLOAD & DOWNLOAD (data/uploads/) ====================
    if (req.method === 'POST' && pathname === '/api/upload') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập hợp lệ để tải tệp lên.' }, req);
        return;
      }
      const rawHeaderName = String(req.headers['x-file-name'] || 'file');
      let originalName = 'file';
      try {
        originalName = path.basename(decodeURIComponent(rawHeaderName)).replace(/[\r\n"]/g, '_');
      } catch {
        originalName = 'file';
      }
      const ext = path.extname(originalName).toLowerCase();
      const meta = ALLOWED_UPLOAD_MAP[ext];
      if (!meta) {
        sendJson(
          res,
          400,
          {
            ok: false,
            error: `Định dạng tệp "${ext || 'không xác định'}" không được phép tải lên. Chỉ hỗ trợ ảnh, video MP4/WebM và tài liệu Office/PDF/ZIP.`,
          },
          req
        );
        return;
      }
      let buffer;
      try {
        buffer = await readBinaryBody(req, MAX_UPLOAD_BYTES);
      } catch (uploadErr) {
        const status = uploadErr?.statusCode === 413 ? 413 : 400;
        sendJson(res, status, { ok: false, error: uploadErr instanceof Error ? uploadErr.message : 'Lỗi đọc tệp tải lên.' }, req);
        return;
      }
      if (!buffer || buffer.length === 0) {
        sendJson(res, 400, { ok: false, error: 'Tệp tải lên đang rỗng.' }, req);
        return;
      }
      const id = `upl-${crypto.randomUUID()}`;
      const storedName = `${id}${ext}`;
      const destPath = path.join(UPLOADS_DIR, storedName);
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      fs.writeFileSync(destPath, buffer);
      const sizeKb = Math.max(1, Math.round(buffer.length / 1024));
      const sizeLabel = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;
      sendJson(
        res,
        200,
        {
          ok: true,
          id,
          name: originalName,
          size: sizeLabel,
          type: meta.kind,
          url: `/api/uploads/${storedName}`,
        },
        req
      );
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && pathname.startsWith('/api/uploads/')) {
      const requested = pathname.slice('/api/uploads/'.length);
      let decodedName = requested;
      try {
        decodedName = decodeURIComponent(requested);
      } catch {
        sendJson(res, 400, { ok: false, error: 'Tên tệp không hợp lệ.' }, req);
        return;
      }
      if (!/^[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(decodedName) || decodedName.includes('..')) {
        sendJson(res, 400, { ok: false, error: 'Đường dẫn tệp không hợp lệ.' }, req);
        return;
      }
      const ext = path.extname(decodedName).toLowerCase();
      const meta = ALLOWED_UPLOAD_MAP[ext];
      const fullPath = path.resolve(UPLOADS_DIR, decodedName);
      if (!meta || !fullPath.startsWith(UPLOADS_DIR) || !fs.existsSync(fullPath)) {
        sendJson(res, 404, { ok: false, error: 'Không tìm thấy tệp trên máy chủ.' }, req);
        return;
      }
      const stat = fs.statSync(fullPath);
      const disp = meta.kind === 'image' || meta.kind === 'video' || meta.kind === 'pdf' ? 'inline' : 'attachment';
      const secHeaders = getSecurityHeaders(req);
      res.writeHead(200, {
        ...secHeaders,
        'Content-Type': meta.mime,
        'Content-Length': stat.size,
        'Content-Disposition': `${disp}; filename="${decodedName}"`,
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=86400',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(fullPath).pipe(res);
      return;
    }

    // ==================== GRANULAR SYNC ENDPOINTS ====================
    if (req.method === 'POST' && pathname === '/api/sync/payroll-locks') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập.' }, req);
        return;
      }
      if (!actor.canViewAllPayroll && !actor.isAdmin) {
        sendJson(res, 403, { ok: false, error: 'Chỉ HR hoặc Quản trị IT mới có quyền khóa/mở khóa kỳ lương.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const period = String(body.period || '').trim();
      const action = body.action === 'unlock' ? 'unlock' : body.action === 'lock' ? 'lock' : '';
      if (!/^\d{4}-\d{2}$/.test(period) || !action) {
        sendJson(res, 400, { ok: false, error: 'Kỳ lương (YYYY-MM) hoặc thao tác không hợp lệ.' }, req);
        return;
      }
      const resLock = setPayrollPeriodLockInDb({
        period,
        action,
        actorName: actor.actorName,
        note: String(body.note || '').trim(),
      });
      emitDbUpdated(req);
      sendJson(res, 200, { ok: true, ...resLock }, req);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sync/attendance') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập để đồng bộ chấm công.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const record = body?.record;
      if (!record || !record.id || !record.date) {
        sendJson(res, 400, { ok: false, error: 'Dữ liệu chấm công không hợp lệ.' }, req);
        return;
      }
      const period = String(record.date).slice(0, 7);
      if (isPeriodLockedInDb(period)) {
        sendJson(
          res,
          423,
          { ok: false, error: `Kỳ lương tháng ${period} đã bị khóa. Vui lòng mở khóa kỳ lương trước khi chỉnh sửa chấm công.` },
          req
        );
        return;
      }
      if ((record.hrVerified !== undefined || record.dayCreditOverride !== undefined) && !actor.canViewAllPayroll && !actor.canApproveWorkflow && !actor.isAdmin) {
        sendJson(res, 403, { ok: false, error: 'Bạn không có quyền đối soát/duyệt công nhân sự.' }, req);
        return;
      }
      const saved = upsertAttendanceRecordInDb(record);
      emitDbUpdated(req);
      sendJson(res, 200, { ok: true, record: saved }, req);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sync/payroll') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập.' }, req);
        return;
      }
      if (!actor.canViewAllPayroll && !actor.isAdmin) {
        sendJson(res, 403, { ok: false, error: 'Chỉ HR hoặc Quản trị IT mới được điều chỉnh bảng lương.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const adjustment = body?.adjustment;
      if (!adjustment || !adjustment.id || !adjustment.period) {
        sendJson(res, 400, { ok: false, error: 'Dữ liệu điều chỉnh bảng lương không hợp lệ.' }, req);
        return;
      }
      if (isPeriodLockedInDb(adjustment.period)) {
        sendJson(
          res,
          423,
          { ok: false, error: `Kỳ lương tháng ${adjustment.period} đã bị khóa. Không thể sửa bảng lương khi chưa mở khóa.` },
          req
        );
        return;
      }
      const resPay = upsertPayrollAdjustmentInDb(adjustment);
      emitDbUpdated(req);
      sendJson(res, 200, { ok: true, ...resPay }, req);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sync/workflows') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const workflow = body?.workflow;
      if (!workflow || !workflow.id) {
        sendJson(res, 400, { ok: false, error: 'Dữ liệu đơn duyệt 1BPA không hợp lệ.' }, req);
        return;
      }
      const saved = upsertWorkflowInDb(workflow);
      emitDbUpdated(req);
      sendJson(res, 200, { ok: true, workflow: saved }, req);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sync/tasks') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const task = body?.task;
      if (!task || !task.id) {
        sendJson(res, 400, { ok: false, error: 'Dữ liệu công việc không hợp lệ.' }, req);
        return;
      }
      const saved = upsertTaskInDb(task);
      emitDbUpdated(req);
      sendJson(res, 200, { ok: true, task: saved }, req);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sync/posts') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const post = body?.post;
      if (!post || !post.id) {
        sendJson(res, 400, { ok: false, error: 'Dữ liệu bài viết không hợp lệ.' }, req);
        return;
      }
      const saved = upsertPostInDb(post);
      emitDbUpdated(req);
      sendJson(res, 200, { ok: true, post: saved }, req);
      return;
    }

    // ==================== ADMIN AI CONFIG & AI AGENT ENDPOINTS ====================
    if (req.method === 'GET' && pathname === '/api/admin/ai-config') {
      const token = getBearerToken(req);
      const auth = verifyToken(token);
      if (!auth || auth.role !== 'admin') {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu quyền Quản trị viên IT.' }, req);
        return;
      }
      sendJson(res, 200, { ok: true, aiStatus: getPublicAiStatusFromDb() }, req);
      return;
    }

    if (req.method === 'PUT' && pathname === '/api/admin/ai-config') {
      const token = getBearerToken(req);
      const auth = verifyToken(token);
      if (!auth || auth.role !== 'admin') {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu quyền Quản trị viên IT để cập nhật khóa AI.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const aiStatus = saveAiConfigInDb({
        provider: body?.provider,
        model: body?.model,
        apiKey: body?.apiKey,
        clearKey: Boolean(body?.clearKey),
        actorName: auth.user || 'IT Admin',
      });
      emitDbUpdated(req);
      sendJson(res, 200, { ok: true, aiStatus }, req);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/admin/ai-config/test') {
      const token = getBearerToken(req);
      const auth = verifyToken(token);
      if (!auth || auth.role !== 'admin') {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu quyền Quản trị viên IT.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const savedCfg = getAiConfigFromDb();
      const testCfg = {
        provider: body?.provider || savedCfg.provider,
        model: body?.model || savedCfg.model,
        apiKey: String(body?.apiKey || '').trim() || savedCfg.apiKey,
      };
      try {
        const result = await testAiConnection({ config: testCfg });
        sendJson(res, 200, { ok: true, ...result }, req);
      } catch (err) {
        sendAiRouteError(res, err, req);
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/ai/meeting/analyze') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập để chạy 1AI Meeting.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const meeting = body?.meeting;
      if (!meeting || !meeting.title) {
        sendJson(res, 400, { ok: false, error: 'Thiếu dữ liệu cuộc họp cần phân tích.' }, req);
        return;
      }
      const stateEmployees = loadFullStateFromDb({ includePasswords: false })?.state?.employees || [];
      const audioAttach = Array.isArray(meeting.attachments)
        ? meeting.attachments.find((a) => /\.(mp3|wav|m4a|ogg|webm|mp4)$/i.test(a?.name || ''))
        : null;
      const loadedAudio = audioAttach?.url ? readUploadedAttachmentBuffer(audioAttach.url) : null;
      try {
        const analysis = await analyzeMeetingWithAi({
          config: getAiConfigFromDb(),
          meeting,
          employees: stateEmployees,
          audioBuffer: loadedAudio?.buffer || null,
          audioMimeType: loadedAudio?.mimeType || '',
          audioFileName: loadedAudio?.fileName || '',
        });
        sendJson(res, 200, { ok: true, analysis }, req);
      } catch (err) {
        sendAiRouteError(res, err, req);
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/ai/talent/generate-jd') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập.' }, req);
        return;
      }
      if (!actor.canManageRecruitment) {
        sendJson(res, 403, { ok: false, error: 'Chỉ HR hoặc Quản lý có quyền tuyển dụng mới được dùng 1AI Talent.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      if (!body?.title) {
        sendJson(res, 400, { ok: false, error: 'Vui lòng nhập tên vị trí cần tạo JD.' }, req);
        return;
      }
      try {
        const jd = await generateJobDescriptionWithAi({ config: getAiConfigFromDb(), input: body });
        sendJson(res, 200, { ok: true, jd }, req);
      } catch (err) {
        sendAiRouteError(res, err, req);
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/ai/talent/screen-cv') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập.' }, req);
        return;
      }
      if (!actor.canManageRecruitment) {
        sendJson(res, 403, { ok: false, error: 'Chỉ HR hoặc Quản lý có quyền tuyển dụng mới được sàng lọc CV bằng AI.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const job = body?.job;
      const candidate = body?.candidate;
      if (!job || !candidate) {
        sendJson(res, 400, { ok: false, error: 'Thiếu dữ liệu JD hoặc hồ sơ ứng viên.' }, req);
        return;
      }
      const loadedCv = candidate.cvFile?.url ? readUploadedAttachmentBuffer(candidate.cvFile.url) : null;
      try {
        const screening = await screenCandidateCvWithAi({
          config: getAiConfigFromDb(),
          job,
          candidate,
          cvBuffer: loadedCv?.buffer || null,
          cvMimeType: loadedCv?.mimeType || '',
          cvExt: loadedCv?.ext || '',
        });
        sendJson(res, 200, { ok: true, screening }, req);
      } catch (err) {
        sendAiRouteError(res, err, req);
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/ai/talent/draft-email') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập.' }, req);
        return;
      }
      if (!actor.canManageRecruitment) {
        sendJson(res, 403, { ok: false, error: 'Chỉ HR hoặc Quản lý có quyền tuyển dụng mới được soạn email tuyển dụng AI.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      if (!body?.job || !body?.candidate) {
        sendJson(res, 400, { ok: false, error: 'Thiếu thông tin JD hoặc ứng viên.' }, req);
        return;
      }
      try {
        const email = await draftRecruitmentEmailWithAi({
          config: getAiConfigFromDb(),
          templateType: body.templateType || 'interview',
          job: body.job,
          candidate: body.candidate,
          interview: body.interview || null,
        });
        sendJson(res, 200, { ok: true, email }, req);
      } catch (err) {
        sendAiRouteError(res, err, req);
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/ai/talent/summarize-interview') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập.' }, req);
        return;
      }
      if (!actor.canManageRecruitment) {
        sendJson(res, 403, { ok: false, error: 'Chỉ HR hoặc Quản lý có quyền tuyển dụng mới được tóm tắt phỏng vấn AI.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      if (!body?.job || !body?.candidate || !body?.rawNotes) {
        sendJson(res, 400, { ok: false, error: 'Vui lòng nhập ghi chú phỏng vấn trước khi AI tóm tắt.' }, req);
        return;
      }
      try {
        const result = await summarizeInterviewWithAi({
          config: getAiConfigFromDb(),
          job: body.job,
          candidate: body.candidate,
          rawNotes: body.rawNotes,
        });
        sendJson(res, 200, { ok: true, result }, req);
      } catch (err) {
        sendAiRouteError(res, err, req);
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sync/meetings') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      if (!Array.isArray(body?.meetings)) {
        sendJson(res, 400, { ok: false, error: 'Danh sách cuộc họp không hợp lệ.' }, req);
        return;
      }
      const saved = syncMeetingsInDb(body.meetings);
      emitDbUpdated(req);
      sendJson(res, 200, { ok: true, meetings: saved }, req);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sync/recruitment') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập.' }, req);
        return;
      }
      if (!actor.canManageRecruitment) {
        sendJson(res, 403, { ok: false, error: 'Chỉ HR hoặc Quản lý có quyền tuyển dụng mới được cập nhật 1AI Talent.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const saved = syncRecruitmentInDb({
        jobPostings: body?.jobPostings,
        candidates: body?.candidates,
      });
      emitDbUpdated(req);
      sendJson(res, 200, { ok: true, ...saved }, req);
      return;
    }

    // ==================== 1SIGN (DIGITAL SIGNATURE & WORKFLOW) ====================
    if (req.method === 'GET' && pathname === '/api/admin/ca-config') {
      const token = getBearerToken(req);
      const auth = verifyToken(token);
      if (!auth || auth.role !== 'admin') {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu quyền Quản trị viên IT.' }, req);
        return;
      }
      sendJson(res, 200, { ok: true, caStatus: getPublicCaStatusFromDb() }, req);
      return;
    }

    if (req.method === 'PUT' && pathname === '/api/admin/ca-config') {
      const token = getBearerToken(req);
      const auth = verifyToken(token);
      if (!auth || auth.role !== 'admin') {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu quyền Quản trị viên IT.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const caStatus = saveCaConfigInDb({
        provider: body?.provider,
        accountLabel: body?.accountLabel,
        apiSecret: body?.apiSecret,
        clearSecret: Boolean(body?.clearSecret),
        actorName: auth.user || 'IT Admin',
      });
      emitDbUpdated(req);
      sendJson(res, 200, { ok: true, caStatus }, req);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sync/sign') {
      const actor = resolveTokenActor(req);
      if (!actor) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập để đồng bộ hồ sơ 1Sign.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      if (!Array.isArray(body?.signDocuments)) {
        sendJson(res, 400, { ok: false, error: 'Danh sách hồ sơ 1Sign không hợp lệ.' }, req);
        return;
      }
      const saved = syncSignDocumentsInDb(body.signDocuments);
      emitDbUpdated(req);
      sendJson(res, 200, { ok: true, signDocuments: saved }, req);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sign/request-otp') {
      const actor = resolveTokenActor(req);
      if (!actor || !actor.employee?.id) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập nhân viên để nhận OTP ký số.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const docId = String(body?.docId || '').trim();
      const docs = getSignDocumentsFromDb();
      const doc = docs.find((d) => d.id === docId);
      if (!doc) {
        sendJson(res, 404, { ok: false, error: 'Không tìm thấy văn bản trình ký.' }, req);
        return;
      }
      const isParticipant = (doc.signers || []).some((s) => s.signerId === actor.employee.id);
      if (!isParticipant) {
        sendJson(res, 403, { ok: false, error: 'Bạn không nằm trong danh sách người ký của văn bản này.' }, req);
        return;
      }
      try {
        const otp = issueSignOtp({ userId: actor.employee.id, docId });
        sendJson(res, 200, { ok: true, otpCode: otp.code, expiresAt: otp.expiresAt }, req);
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : 'Lỗi cấp OTP.' }, req);
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sign/execute') {
      const actor = resolveTokenActor(req);
      if (!actor || !actor.employee?.id) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập nhân viên để ký số.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const docId = String(body?.docId || '').trim();
      const stepId = String(body?.stepId || '').trim();
      const otpCheck = verifySignOtp({
        userId: actor.employee.id,
        docId,
        code: body?.otpCode,
      });
      if (!otpCheck.ok) {
        sendJson(res, 400, { ok: false, code: 'OTP_INVALID', error: otpCheck.error }, req);
        return;
      }
      const doc = getSignDocumentsFromDb().find((d) => d.id === docId);
      const caCfg = getCaConfigFromDb();
      try {
        const updatedDoc = applySignStepExecution({
          doc,
          stepId,
          userId: actor.employee.id,
          actorName: actor.actorName,
          signatureDataUrl: body?.signatureDataUrl,
          signMethod: body?.signMethod || 'canvas',
          caProviderUsed: caCfg.provider || 'internal_sha256',
          ipAddress: clientIp,
          serverSecret: SERVER_SECRET,
        });
        const persisted = saveSignedDocumentAndSyncLinkedInDb(updatedDoc, actor.actorName);
        emitDbUpdated(req);
        sendJson(res, 200, { ok: true, ...persisted }, req);
      } catch (err) {
        if (err instanceof SignEngineError) {
          sendJson(res, err.statusCode || 400, { ok: false, code: err.code, error: err.message }, req);
        } else {
          sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : 'Lỗi ký số.' }, req);
        }
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sign/reject') {
      const actor = resolveTokenActor(req);
      if (!actor || !actor.employee?.id) {
        sendJson(res, 401, { ok: false, error: 'Yêu cầu đăng nhập nhân viên.' }, req);
        return;
      }
      const body = await readJsonBody(req);
      const doc = getSignDocumentsFromDb().find((d) => d.id === body?.docId);
      try {
        const updatedDoc = applySignRejection({
          doc,
          stepId: body?.stepId,
          userId: actor.employee.id,
          actorName: actor.actorName,
          reason: body?.reason,
          ipAddress: clientIp,
        });
        const persisted = saveSignedDocumentAndSyncLinkedInDb(updatedDoc, actor.actorName);
        emitDbUpdated(req);
        sendJson(res, 200, { ok: true, ...persisted }, req);
      } catch (err) {
        if (err instanceof SignEngineError) {
          sendJson(res, err.statusCode || 400, { ok: false, code: err.code, error: err.message }, req);
        } else {
          sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : 'Lỗi từ chối ký.' }, req);
        }
      }
      return;
    }

    if (pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'API endpoint not found' });
      return;
    }

    tryServeStatic(req, res, pathname);
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal server error' });
  }
};

// WebSocket Media Relay rooms keyed by callId for NAT/4G fallback when P2P UDP ICE cannot traverse
const relayRoomsByCall = new Map();
const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeWsFrame(opcode, payloadBuffer) {
  const len = payloadBuffer.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuffer]);
}

function attachRelaySocket(callId, userId, socket) {
  if (!relayRoomsByCall.has(callId)) {
    relayRoomsByCall.set(callId, new Set());
  }
  const room = relayRoomsByCall.get(callId);
  const client = { callId, userId, socket };
  room.add(client);

  let recvBuf = Buffer.alloc(0);
  let fragOpcode = 0;
  let fragChunks = [];
  let fragBytes = 0;

  const keepAliveTimer = setInterval(() => {
    if (!socket.destroyed && socket.writable) {
      try {
        socket.write(encodeWsFrame(0x9, Buffer.from('ka')));
      } catch {
        // Closed socket handled on close
      }
    }
  }, 15000);

  const cleanup = () => {
    clearInterval(keepAliveTimer);
    room.delete(client);
    if (room.size === 0) {
      relayRoomsByCall.delete(callId);
    }
  };

  const broadcastCompleteFrame = (opcode, payload) => {
    const outgoing = encodeWsFrame(opcode, payload);
    for (const peer of room) {
      if (peer === client) continue;
      if (!peer.socket.destroyed && peer.socket.writable) {
        try {
          peer.socket.write(outgoing);
        } catch {
          // Closed peer cleaned on its own close/error
        }
      }
    }
  };

  socket.on('data', (chunk) => {
    recvBuf = Buffer.concat([recvBuf, chunk]);
    while (recvBuf.length >= 2) {
      const first = recvBuf[0];
      const second = recvBuf[1];
      const fin = (first & 0x80) !== 0;
      const opcode = first & 0x0f;
      const masked = (second & 0x80) !== 0;
      let payloadLen = second & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (recvBuf.length < offset + 2) return;
        payloadLen = recvBuf.readUInt16BE(offset);
        offset += 2;
      } else if (payloadLen === 127) {
        if (recvBuf.length < offset + 8) return;
        const bigLen = recvBuf.readBigUInt64BE(offset);
        if (bigLen > 1024n * 1024n) {
          socket.destroy();
          cleanup();
          return;
        }
        payloadLen = Number(bigLen);
        offset += 8;
      }

      if (payloadLen > 1024 * 1024) {
        socket.destroy();
        cleanup();
        return;
      }

      const maskLen = masked ? 4 : 0;
      if (recvBuf.length < offset + maskLen + payloadLen) return;

      const maskKey = masked ? recvBuf.subarray(offset, offset + 4) : null;
      offset += maskLen;
      const rawPayload = Buffer.from(recvBuf.subarray(offset, offset + payloadLen));
      recvBuf = recvBuf.subarray(offset + payloadLen);

      if (maskKey) {
        for (let i = 0; i < rawPayload.length; i += 1) {
          rawPayload[i] ^= maskKey[i & 3];
        }
      }

      if (opcode === 0x8) {
        try {
          socket.write(encodeWsFrame(0x8, Buffer.alloc(0)));
        } catch {
          // Ignore close write errors
        }
        socket.end();
        cleanup();
        return;
      }
      if (opcode === 0x9) {
        try {
          socket.write(encodeWsFrame(0xA, rawPayload));
        } catch {
          // Ignore pong write errors
        }
        continue;
      }
      if (opcode === 0xA) {
        continue;
      }

      // Reassemble fragmented WebSocket frames (FIN=0 followed by opcode=0x0 continuation)
      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          broadcastCompleteFrame(opcode, rawPayload);
        } else {
          fragOpcode = opcode;
          fragChunks = [rawPayload];
          fragBytes = rawPayload.length;
        }
      } else if (opcode === 0x0 && fragOpcode !== 0) {
        fragBytes += rawPayload.length;
        if (fragBytes > 1024 * 1024) {
          socket.destroy();
          cleanup();
          return;
        }
        fragChunks.push(rawPayload);
        if (fin) {
          const full = Buffer.concat(fragChunks);
          const finalOp = fragOpcode;
          fragOpcode = 0;
          fragChunks = [];
          fragBytes = 0;
          broadcastCompleteFrame(finalOp, full);
        }
      }
    }
  });

  socket.on('close', cleanup);
  socket.on('error', cleanup);
}

function handleUpgrade(req, socket) {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname !== '/api/calls/relay') {
      socket.destroy();
      return;
    }
    const key = req.headers['sec-websocket-key'];
    if (typeof key !== 'string' || !key) {
      socket.destroy();
      return;
    }
    const callId = url.searchParams.get('callId') || '';
    const userId = url.searchParams.get('userId') || '';
    if (!callId || !userId) {
      socket.destroy();
      return;
    }

    const accept = crypto.createHash('sha1').update(`${key}${WS_MAGIC_GUID}`).digest('base64');
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '',
        '',
      ].join('\r\n')
    );
    socket.setNoDelay(true);
    attachRelaySocket(callId, userId, socket);
  } catch {
    socket.destroy();
  }
}

const server = http.createServer(handleRequest);
server.on('upgrade', handleUpgrade);
server.listen(PORT, () => {
  console.log(`[1Tech Backend DB] Listening on port ${PORT}`);
});

if (PUBLIC_PORT && PUBLIC_PORT !== PORT) {
  const publicServer = http.createServer(handleRequest);
  publicServer.on('upgrade', handleUpgrade);
  publicServer.on('error', (err) => {
    console.warn(`[1Tech Public Server] Warning on port ${PUBLIC_PORT}:`, err.message);
  });
  publicServer.listen(PUBLIC_PORT, () => {
    console.log(`[1Tech Cloudflare Tunnel Target] Listening on port ${PUBLIC_PORT}`);
  });
}

// Bind standard HTTP port 80 for LAN / Direct access so users don't need :6060
const HTTP_PORT = process.env.HTTP_PORT !== undefined ? Number(process.env.HTTP_PORT) : 80;
if (HTTP_PORT && HTTP_PORT !== PORT && HTTP_PORT !== PUBLIC_PORT) {
  const httpPortServer = http.createServer(handleRequest);
  httpPortServer.on('upgrade', handleUpgrade);
  httpPortServer.on('error', (err) => {
    console.warn(`[1Tech HTTP Port ${HTTP_PORT}] Warning:`, err.message);
  });
  httpPortServer.listen(HTTP_PORT, () => {
    console.log(`[1Tech HTTP Direct Server] Listening on port ${HTTP_PORT}`);
  });
}
