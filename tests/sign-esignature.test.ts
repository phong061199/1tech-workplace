import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  applySignRejection,
  applySignStepExecution,
  computeDocumentHash,
  issueSignOtp,
  SignEngineError,
  signDocumentSeal,
  verifySignOtp,
} from '../server/signEngine.mjs';

const TEST_PORT = 13903;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

async function waitForServer(url: string, timeoutMs = 8000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Test server did not become ready in time');
}

test('Unit: 1Sign OTP single-use, Sequential Signing Order, Rejection & SHA-256 Seal', () => {
  const otp = issueSignOtp({ userId: 'u-1', docId: 'd-1', nowMs: 1000, ttlMs: 5000 });
  assert.equal(otp.code.length, 6);
  // Hết hạn
  const expiredCheck = verifySignOtp({ userId: 'u-1', docId: 'd-1', code: otp.code, nowMs: 7000 });
  assert.equal(expiredCheck.ok, false);

  const otp2 = issueSignOtp({ userId: 'u-1', docId: 'd-1', nowMs: 1000, ttlMs: 5000 });
  const badCheck = verifySignOtp({ userId: 'u-1', docId: 'd-1', code: '000000', nowMs: 2000 });
  assert.equal(badCheck.ok, false);
  const okCheck = verifySignOtp({ userId: 'u-1', docId: 'd-1', code: otp2.code, nowMs: 2000 });
  assert.equal(okCheck.ok, true);
  // Single use: dùng lại lần 2 bị chặn
  const reuseCheck = verifySignOtp({ userId: 'u-1', docId: 'd-1', code: otp2.code, nowMs: 2500 });
  assert.equal(reuseCheck.ok, false);

  const baseDoc = {
    id: 'sign-1',
    code: 'SIGN-2026-01',
    title: 'Hợp đồng Dịch vụ A',
    category: 'Hợp đồng Kinh doanh',
    contentSummary: 'Điều khoản thanh toán 30 ngày.',
    creatorId: 'u-1',
    flowMode: 'sequential',
    status: 'in_progress',
    deadline: '2026-12-20',
    signers: [
      { id: 'st-1', order: 1, signerId: 'u-1', role: 'initial', status: 'pending' },
      { id: 'st-2', order: 2, signerId: 'u-2', role: 'sign', status: 'waiting' },
    ],
    comments: [],
    auditTrail: [],
    createdAt: '2026-12-07',
  };

  // Chặn người ký 2 ký trước lượt
  assert.throws(
    () =>
      applySignStepExecution({
        doc: baseDoc,
        stepId: 'st-2',
        userId: 'u-2',
        actorName: 'Sếp B',
        signatureDataUrl: 'data:image/png;base64,AAAAAAAAAAAA1234567890',
      }),
    (err: Error & SignEngineError) => err.code === 'NOT_YOUR_TURN'
  );

  // Bước 1 ký thành công -> mở bước 2 thành pending
  const afterStep1 = applySignStepExecution({
    doc: baseDoc,
    stepId: 'st-1',
    userId: 'u-1',
    actorName: 'Nhân viên A',
    signatureDataUrl: 'data:image/png;base64,AAAAAAAAAAAA1234567890',
    serverSecret: 'sec-key',
  });
  assert.equal(afterStep1.status, 'in_progress');
  assert.equal(afterStep1.signers[0].status, 'signed');
  assert.equal(afterStep1.signers[1].status, 'pending');

  // Bước 2 ký -> completed & niêm phong SHA-256
  const afterStep2 = applySignStepExecution({
    doc: afterStep1,
    stepId: 'st-2',
    userId: 'u-2',
    actorName: 'Sếp B',
    signatureDataUrl: 'data:image/png;base64,BBBBBBBBBBBB1234567890',
    serverSecret: 'sec-key',
  });
  assert.equal(afterStep2.status, 'completed');
  assert.equal(afterStep2.documentHash.length, 64);
  assert.equal(afterStep2.documentHash, computeDocumentHash(afterStep2));
  assert.equal(afterStep2.sealSignature, signDocumentSeal(afterStep2.documentHash, 'sec-key'));

  // Tài liệu đã completed -> khóa không cho ký lại
  assert.throws(
    () =>
      applySignStepExecution({
        doc: afterStep2,
        stepId: 'st-2',
        userId: 'u-2',
        actorName: 'Sếp B',
        signatureDataUrl: 'data:image/png;base64,BBBBBBBBBBBB1234567890',
      }),
    (err: Error & SignEngineError) => err.code === 'DOC_LOCKED'
  );

  // Từ chối bắt buộc có lý do
  assert.throws(
    () => applySignRejection({ doc: baseDoc, stepId: 'st-1', userId: 'u-1', actorName: 'A', reason: '   ' }),
    (err: Error & SignEngineError) => err.code === 'REASON_REQUIRED'
  );
  const rejectedDoc = applySignRejection({
    doc: baseDoc,
    stepId: 'st-1',
    userId: 'u-1',
    actorName: 'A',
    reason: 'Sai mã số thuế',
  });
  assert.equal(rejectedDoc.status, 'rejected');
});

test('Server Integration: 1Sign Backfill, Sequential OTP Sign, Cloud CA Masking & Auto-Update CrmContract', async (t) => {
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oneoffice-sign-test-'));
  const serverProc = spawn(process.execPath, ['server/index.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DB_PORT: String(TEST_PORT),
      PUBLIC_PORT: '0',
      HTTP_PORT: '0',
      ONEOFFICE_DATA_DIR: tempDataDir,
    },
    stdio: 'pipe',
  });

  t.after(() => {
    try {
      serverProc.kill();
    } catch {
      // ignore
    }
    try {
      fs.rmSync(tempDataDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  await waitForServer(BASE_URL);

  const seedPayload = {
    employees: [
      {
        id: 'u1',
        code: 'NV01',
        name: 'Người tạo & Ký 1',
        handle: 'u1',
        role: 'Sales',
        department: 'Khối Kinh doanh (1CRM)',
        branch: 'HN',
        email: 'u1@1tech.vn',
        phone: '090111',
        avatarColor: 'bg-blue-600',
        initials: 'U1',
        status: 'online',
        joinDate: '2025-01-01',
        birthday: '01-01',
        yearsOfService: 1,
        kudosPoints: 10,
        baseSalary: 15000000,
        allowance: 0,
        kpiScore: 90,
        contractType: 'HĐ',
        assets: [],
        password: '123',
      },
      {
        id: 'u2',
        code: 'NV02',
        name: 'Giám đốc Ký 2',
        handle: 'u2',
        role: 'CEO',
        department: 'Ban Giám đốc',
        branch: 'HN',
        email: 'u2@1tech.vn',
        phone: '090222',
        avatarColor: 'bg-emerald-600',
        initials: 'U2',
        status: 'online',
        joinDate: '2024-01-01',
        birthday: '02-02',
        yearsOfService: 2,
        kudosPoints: 10,
        baseSalary: 30000000,
        allowance: 0,
        kpiScore: 95,
        contractType: 'HĐ',
        assets: [],
        password: '123',
      },
    ],
    departmentPermissions: [
      {
        department: 'Khối Kinh doanh (1CRM)',
        allowedModules: ['social', 'chat', 'work', 'meeting', 'hrm', 'crm'],
        canViewAllDepartments: false,
        canPostOfficial: false,
        canApproveWorkflow: false,
        canViewAllPayroll: false,
      },
      {
        department: 'Ban Giám đốc',
        allowedModules: ['social', 'chat', 'work', 'meeting', 'hrm', 'crm', 'bi', 'nocode'],
        canViewAllDepartments: true,
        canPostOfficial: true,
        canApproveWorkflow: true,
        canViewAllPayroll: true,
      },
    ],
    modules: [
      { id: 'social', name: 'Mạng nội bộ', shortDesc: 'ESN', enabled: true, locked: true },
      { id: 'chat', name: '1Chat', shortDesc: 'Chat', enabled: true },
      { id: 'work', name: '1Work', shortDesc: 'Work', enabled: true },
      { id: 'meeting', name: '1AI Meeting', shortDesc: 'Meeting', enabled: true },
      { id: 'hrm', name: '1HRM', shortDesc: 'HRM', enabled: true },
      { id: 'crm', name: '1CRM', shortDesc: 'CRM', enabled: true },
      { id: 'bi', name: 'BI', shortDesc: 'BI', enabled: true },
      { id: 'nocode', name: 'No-code', shortDesc: 'No-code', enabled: true, locked: true },
    ],
    crmContracts: [
      {
        id: 'crmc-sync-1',
        code: 'HD-SYNC-01',
        customerName: 'Công ty Test Alpha',
        title: 'Hợp đồng Test Đồng bộ 1Sign',
        value: 500000000,
        signedDate: '2026-12-07',
        expiryDate: '2027-12-07',
        status: 'Chờ ký duyệt',
      },
    ],
    posts: [],
    groups: [],
    channels: [],
    messages: [],
    callHistory: [],
    projects: [],
    tasks: [],
    workflows: [],
    attendance: [],
    hrContracts: [],
    companyAssets: [],
    companyDocuments: [],
    deals: [],
    customers: [],
    warehouseItems: [],
    financeTransactions: [],
    alertRules: [],
    notifications: [],
    auditLogs: [],
    securityPolicy: {
      require2FA: false,
      passwordMinLength: 6,
      sessionTimeoutMinutes: 60,
      ipWhitelistEnabled: false,
      maintenanceMode: false,
    },
    payrollPeriodLocks: [],
  };

  assert.equal(
    (
      await fetch(`${BASE_URL}/api/state`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(seedPayload),
      })
    ).status,
    200
  );

  // Backfill module 'sign' trên DB cũ
  const stateInit = (await (await fetch(`${BASE_URL}/api/state`)).json()) as {
    state: { modules: { id: string }[]; departmentPermissions: { allowedModules: string[] }[] };
  };
  assert.ok(stateInit.state.modules.some((m) => m.id === 'sign'));
  assert.ok(stateInit.state.departmentPermissions.every((p) => p.allowedModules.includes('sign')));

  const login1 = (await (
    await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'u1@1tech.vn', password: '123' }),
    })
  ).json()) as { token: string };
  const login2 = (await (
    await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'u2@1tech.vn', password: '123' }),
    })
  ).json()) as { token: string };

  // Tạo văn bản trình ký liên kết CrmContract
  const signDoc = {
    id: 'sdoc-1',
    code: 'SIGN-2026-99',
    title: 'HĐ Test Alpha (1Sign)',
    category: 'Hợp đồng Kinh doanh',
    linkedType: 'crm_contract',
    linkedId: 'crmc-sync-1',
    contentSummary: 'Hợp đồng cung cấp giải pháp phần mềm.',
    creatorId: 'u1',
    flowMode: 'sequential',
    status: 'in_progress',
    deadline: '2026-12-30',
    signers: [
      { id: 'step-1', order: 1, signerId: 'u1', role: 'initial', status: 'pending' },
      { id: 'step-2', order: 2, signerId: 'u2', role: 'sign', status: 'waiting' },
    ],
    comments: [],
    auditTrail: [],
    createdAt: '2026-12-07',
  };

  assert.equal(
    (
      await fetch(`${BASE_URL}/api/sync/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login1.token}` },
        body: JSON.stringify({ signDocuments: [signDoc] }),
      })
    ).status,
    200
  );

  // User 1 xin OTP & Ký bước 1
  const otpRes1 = (await (
    await fetch(`${BASE_URL}/api/sign/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login1.token}` },
      body: JSON.stringify({ docId: 'sdoc-1' }),
    })
  ).json()) as { ok: boolean; otpCode: string };
  assert.equal(otpRes1.ok, true);

  // User 2 chưa tới lượt bị 403 khi ký
  const wrongTurnRes = await fetch(`${BASE_URL}/api/sign/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login2.token}` },
    body: JSON.stringify({
      docId: 'sdoc-1',
      stepId: 'step-2',
      otpCode: '123456',
      signatureDataUrl: 'data:image/png;base64,XXXXXXXXXXXXXXXXXXXX',
    }),
  });
  assert.equal(wrongTurnRes.status, 400); // Chưa xin OTP hoặc 403/400 đều bị chặn

  // User 1 ký OTP đúng
  const exec1 = await fetch(`${BASE_URL}/api/sign/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login1.token}` },
    body: JSON.stringify({
      docId: 'sdoc-1',
      stepId: 'step-1',
      otpCode: otpRes1.otpCode,
      signatureDataUrl: 'data:image/png;base64,SIGNU1DATA01234567890123456',
      signMethod: 'canvas',
    }),
  });
  assert.equal(exec1.status, 200);

  // User 2 xin OTP & ký bước 2 -> hoàn tất & tự động update CrmContract!
  const otpRes2 = (await (
    await fetch(`${BASE_URL}/api/sign/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login2.token}` },
      body: JSON.stringify({ docId: 'sdoc-1' }),
    })
  ).json()) as { ok: boolean; otpCode: string };

  const exec2 = await fetch(`${BASE_URL}/api/sign/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login2.token}` },
    body: JSON.stringify({
      docId: 'sdoc-1',
      stepId: 'step-2',
      otpCode: otpRes2.otpCode,
      signatureDataUrl: 'data:image/png;base64,SIGNU2DATA01234567890123456',
      signMethod: 'canvas',
    }),
  });
  assert.equal(exec2.status, 200);
  const exec2Json = (await exec2.json()) as { doc: { status: string; documentHash: string }; crmContracts?: { id: string; status: string }[] };
  assert.equal(exec2Json.doc.status, 'completed');
  assert.equal(exec2Json.doc.documentHash.length, 64);

  // Kiểm tra trạng thái CrmContract & Admin Cloud CA Masking
  const adminLogin = (await (
    await fetch(`${BASE_URL}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ADMIN', password: process.env.ADMIN_PASSWORD || 'Admin123' }),
    })
  ).json()) as { token: string };

  const caSave = (await (
    await fetch(`${BASE_URL}/api/admin/ca-config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminLogin.token}` },
      body: JSON.stringify({
        provider: 'vnpt_smartca',
        accountLabel: 'CTY CP 1TECH (MST 0109998888)',
        apiSecret: 'vnpt-secret-99887766',
      }),
    })
  ).json()) as { ok: boolean; caStatus: { maskedSecret: string; provider: string } };
  assert.equal(caSave.ok, true);
  assert.equal(caSave.caStatus.provider, 'vnpt_smartca');
  assert.ok(!JSON.stringify(caSave).includes('vnpt-secret-99887766'));

  const finalStateText = await (await fetch(`${BASE_URL}/api/state`)).text();
  assert.ok(!finalStateText.includes('vnpt-secret-99887766'));
  const finalState = JSON.parse(finalStateText) as { state: { crmContracts: { id: string; status: string }[] } };
  assert.equal(finalState.state.crmContracts.find((c) => c.id === 'crmc-sync-1')?.status, 'Đã ký số & Hiệu lực');
});
