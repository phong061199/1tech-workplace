import crypto from 'node:crypto';
import { maskApiKey } from './aiGateway.mjs';

export class SignEngineError extends Error {
  constructor(message, code = 'SIGN_ERROR', statusCode = 400) {
    super(message);
    this.name = 'SignEngineError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function normalizeCaConfig(raw = {}) {
  const validProviders = new Set(['internal_sha256', 'vnpt_smartca', 'viettel_mysign', 'bkav_ca', 'fpt_ca']);
  const provider = validProviders.has(raw?.provider) ? raw.provider : 'internal_sha256';
  const accountLabel = String(raw?.accountLabel || '').trim();
  const apiSecret = String(raw?.apiSecret || '').trim();
  return {
    provider,
    accountLabel,
    apiSecret,
    updatedAt: raw?.updatedAt || '',
    updatedBy: raw?.updatedBy || '',
  };
}

export function toPublicCaStatus(raw = {}) {
  const cfg = normalizeCaConfig(raw);
  return {
    configured: cfg.provider === 'internal_sha256' || Boolean(cfg.apiSecret),
    provider: cfg.provider,
    accountLabel: cfg.accountLabel,
    maskedSecret: maskApiKey(cfg.apiSecret),
    updatedAt: cfg.updatedAt,
    updatedBy: cfg.updatedBy,
  };
}

// OTP Store (in-memory, single-use, 5 minutes TTL)
const otpStore = new Map();

export function issueSignOtp({ userId, docId, nowMs = Date.now(), ttlMs = 5 * 60 * 1000 }) {
  if (!userId || !docId) {
    throw new SignEngineError('Thiếu thông tin người ký hoặc văn bản.', 'SIGN_INVALID', 400);
  }
  const code = String(crypto.randomInt(100000, 999999));
  const key = `${userId}:${docId}`;
  const expiresAt = nowMs + ttlMs;
  otpStore.set(key, { code, expiresAt });
  return { code, expiresAt };
}

export function verifySignOtp({ userId, docId, code, nowMs = Date.now() }) {
  const key = `${userId}:${docId}`;
  const entry = otpStore.get(key);
  if (!entry) {
    return { ok: false, error: 'Chưa yêu cầu mã OTP hoặc mã OTP đã được sử dụng.' };
  }
  if (nowMs > entry.expiresAt) {
    otpStore.delete(key);
    return { ok: false, error: 'Mã OTP đã hết hạn (quá 5 phút). Vui lòng lấy mã mới.' };
  }
  const cleanCode = String(code || '').trim();
  const a = Buffer.from(cleanCode);
  const b = Buffer.from(entry.code);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Mã OTP không chính xác.' };
  }
  // Hủy OTP ngay sau khi xác thực thành công (1 lần duy nhất)
  otpStore.delete(key);
  return { ok: true };
}

export function computeDocumentHash(doc) {
  const canonical = {
    id: doc.id,
    code: doc.code,
    title: doc.title,
    contentSummary: doc.contentSummary || '',
    attachmentUrl: doc.attachment?.url || '',
    signers: (doc.signers || []).map((s) => ({
      order: s.order,
      signerId: s.signerId,
      role: s.role,
      status: s.status,
      signedAt: s.signedAt || '',
      signMethod: s.signMethod || '',
    })),
  };
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

export function signDocumentSeal(documentHash, serverSecret) {
  return crypto.createHmac('sha256', String(serverSecret || '1sign-seal-secret')).update(documentHash).digest('hex');
}

export function applySignStepExecution({
  doc,
  stepId,
  userId,
  actorName,
  signatureDataUrl,
  signMethod = 'canvas',
  caProviderUsed = 'internal_sha256',
  ipAddress = '127.0.0.1',
  serverSecret = '1sign-seal-secret',
}) {
  if (!doc) throw new SignEngineError('Không tìm thấy hồ sơ ký.', 'DOC_NOT_FOUND', 404);
  if (doc.status === 'completed') {
    throw new SignEngineError('Hồ sơ ký đã hoàn tất và được niêm phong khóa chỉnh sửa.', 'DOC_LOCKED', 409);
  }
  if (doc.status === 'rejected') {
    throw new SignEngineError('Hồ sơ này đã bị từ chối, không thể ký tiếp.', 'DOC_REJECTED', 409);
  }

  const targetStep = (doc.signers || []).find((s) => s.id === stepId);
  if (!targetStep) {
    throw new SignEngineError('Không tìm thấy bước ký hợp lệ.', 'STEP_NOT_FOUND', 404);
  }
  if (targetStep.signerId !== userId) {
    throw new SignEngineError('Bạn không phải người được phân công ký ở bước này.', 'FORBIDDEN_SIGNER', 403);
  }
  if (targetStep.status === 'signed') {
    throw new SignEngineError('Bước ký này đã hoàn tất trước đó.', 'ALREADY_SIGNED', 409);
  }
  if (doc.flowMode === 'sequential' && targetStep.status !== 'pending') {
    throw new SignEngineError('Chưa đến lượt ký của bạn theo thứ tự luồng ký tuần tự.', 'NOT_YOUR_TURN', 403);
  }
  if (!signatureDataUrl || String(signatureDataUrl).trim().length < 20) {
    throw new SignEngineError('Vui lòng vẽ chữ ký hoặc chọn ảnh chữ ký hợp lệ trước khi xác nhận.', 'SIGNATURE_REQUIRED', 400);
  }

  const nowStr = new Date().toLocaleString('vi-VN');
  let nextSigners = doc.signers.map((s) =>
    s.id === stepId
      ? {
          ...s,
          status: 'signed',
          signedAt: nowStr,
          signMethod,
          signatureDataUrl,
          otpVerified: true,
          caProviderUsed,
          ipAddress,
        }
      : s
  );

  // Kích hoạt bước kế tiếp nếu tuần tự
  if (doc.flowMode === 'sequential') {
    const nextWaiting = nextSigners
      .filter((s) => s.status === 'waiting')
      .sort((a, b) => a.order - b.order)[0];
    if (nextWaiting) {
      nextSigners = nextSigners.map((s) => (s.id === nextWaiting.id ? { ...s, status: 'pending' } : s));
    }
  }

  const allSigned = nextSigners.length > 0 && nextSigners.every((s) => s.status === 'signed');
  const draftNext = {
    ...doc,
    signers: nextSigners,
    status: allSigned ? 'completed' : 'in_progress',
    completedAt: allSigned ? nowStr : doc.completedAt,
  };

  const documentHash = computeDocumentHash(draftNext);
  const sealSignature = signDocumentSeal(documentHash, serverSecret);
  const auditTrail = [
    ...(doc.auditTrail || []),
    {
      id: `saud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: nowStr,
      actorId: userId,
      actorName,
      action: allSigned ? 'Hoàn tất ký số & Niêm phong SHA-256' : `Ký bước #${targetStep.order} (${targetStep.role})`,
      detail: `Xác thực OTP thành công • Phương thức: ${signMethod} • CA: ${caProviderUsed} • IP: ${ipAddress}`,
      hashSnapshot: documentHash.slice(0, 16),
    },
  ];

  return {
    ...draftNext,
    documentHash,
    sealSignature,
    auditTrail,
  };
}

export function applySignRejection({ doc, stepId, userId, actorName, reason, ipAddress = '127.0.0.1' }) {
  if (!doc) throw new SignEngineError('Không tìm thấy hồ sơ ký.', 'DOC_NOT_FOUND', 404);
  if (doc.status === 'completed') {
    throw new SignEngineError('Hồ sơ ký đã hoàn tất, không thể từ chối.', 'DOC_LOCKED', 409);
  }
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    throw new SignEngineError('Vui lòng nhập lý do từ chối ký.', 'REASON_REQUIRED', 400);
  }
  const targetStep = (doc.signers || []).find((s) => s.id === stepId);
  if (!targetStep || targetStep.signerId !== userId) {
    throw new SignEngineError('Bạn không có quyền từ chối bước ký này.', 'FORBIDDEN_SIGNER', 403);
  }
  if (doc.flowMode === 'sequential' && targetStep.status !== 'pending') {
    throw new SignEngineError('Chưa đến lượt xử lý của bạn.', 'NOT_YOUR_TURN', 403);
  }

  const nowStr = new Date().toLocaleString('vi-VN');
  const nextSigners = doc.signers.map((s) =>
    s.id === stepId ? { ...s, status: 'rejected', signedAt: nowStr, rejectReason: cleanReason, ipAddress } : s
  );

  return {
    ...doc,
    status: 'rejected',
    signers: nextSigners,
    auditTrail: [
      ...(doc.auditTrail || []),
      {
        id: `saud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: nowStr,
        actorId: userId,
        actorName,
        action: `Từ chối ký ở bước #${targetStep.order}`,
        detail: `Lý do: ${cleanReason}`,
      },
    ],
  };
}
