import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const TEST_PORT = 13901;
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

test('Server Integration: Payroll Lock, Secure File Upload & Granular Sync', async (t) => {
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oneoffice-test-'));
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

  // Seed dữ liệu cô lập vào tempDataDir
  const seedPayload = {
    employees: [
      {
        id: 'hr-1',
        code: 'HR01',
        name: 'HR Manager',
        handle: 'hr.manager',
        role: 'Trưởng phòng Nhân sự',
        department: 'Phòng Nhân sự (HR)',
        branch: 'Hà Nội',
        email: 'hr@1tech.vn',
        phone: '0901111111',
        avatarColor: '#10b981',
        initials: 'HR',
        status: 'online',
        joinDate: '2024-01-01',
        birthday: '01-01',
        yearsOfService: 2,
        kudosPoints: 10,
        baseSalary: 25000000,
        allowance: 2000000,
        kpiScore: 95,
        contractType: 'HĐ Không xác định thời hạn',
        assets: [],
        password: 'hrpassword1',
      },
      {
        id: 'emp-1',
        code: 'NV01',
        name: 'Nhân viên A',
        handle: 'nv.a',
        role: 'Kỹ sư',
        department: 'Khối Kỹ thuật',
        branch: 'Hà Nội',
        email: 'nva@1tech.vn',
        phone: '0902222222',
        avatarColor: '#2563eb',
        initials: 'NA',
        status: 'online',
        joinDate: '2024-02-01',
        birthday: '02-02',
        yearsOfService: 1,
        kudosPoints: 5,
        baseSalary: 18000000,
        allowance: 1500000,
        kpiScore: 90,
        contractType: 'HĐ Xác định 1 năm',
        assets: [],
        password: 'emppassword1',
      },
    ],
    departmentPermissions: [
      {
        department: 'Phòng Nhân sự (HR)',
        allowedModules: ['social', 'chat', 'work', 'hrm'],
        canViewAllDepartments: true,
        canPostOfficial: true,
        canApproveWorkflow: true,
        canViewAllPayroll: true,
      },
      {
        department: 'Khối Kỹ thuật',
        allowedModules: ['social', 'chat', 'work', 'hrm'],
        canViewAllDepartments: false,
        canPostOfficial: false,
        canApproveWorkflow: false,
        canViewAllPayroll: false,
      },
    ],
    posts: [],
    groups: [],
    channels: [],
    messages: [],
    callHistory: [],
    projects: [{ id: 'proj-1', name: 'Dự án Demo', department: 'Khối Kỹ thuật', progress: 50, status: 'active', ownerId: 'emp-1', deadline: '2026-12-31', budget: '100tr' }],
    tasks: [],
    workflows: [],
    attendance: [],
    hrContracts: [],
    companyAssets: [],
    companyDocuments: [],
    deals: [],
    customers: [],
    crmContracts: [],
    warehouseItems: [],
    financeTransactions: [],
    alertRules: [],
    notifications: [],
    auditLogs: [],
    modules: [],
    securityPolicy: {
      require2FA: false,
      passwordMinLength: 6,
      sessionTimeoutMinutes: 60,
      ipWhitelistEnabled: false,
      maintenanceMode: false,
    },
    payrollPeriodLocks: [],
  };

  const seedRes = await fetch(`${BASE_URL}/api/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(seedPayload),
  });
  assert.equal(seedRes.status, 200);

  // Đăng nhập lấy token HR và Nhân viên
  const loginHr = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'hr@1tech.vn', password: 'hrpassword1' }),
  });
  assert.equal(loginHr.status, 200);
  const hrAuth = (await loginHr.json()) as { token: string };
  assert.ok(hrAuth.token);

  const loginEmp = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'nva@1tech.vn', password: 'emppassword1' }),
  });
  assert.equal(loginEmp.status, 200);
  const empAuth = (await loginEmp.json()) as { token: string };
  assert.ok(empAuth.token);

  // TC-LOCK-002: Nhân viên thường không thể khóa kỳ lương (403)
  const lockByEmp = await fetch(`${BASE_URL}/api/sync/payroll-locks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empAuth.token}` },
    body: JSON.stringify({ period: '2026-12', action: 'lock', note: 'Thử trái phép' }),
  });
  assert.equal(lockByEmp.status, 403);

  // TC-LOCK-001: HR khóa kỳ 2026-12 -> chặn chấm công & chỉnh sửa lương (423 Locked)
  const lockByHr = await fetch(`${BASE_URL}/api/sync/payroll-locks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hrAuth.token}` },
    body: JSON.stringify({ period: '2026-12', action: 'lock', note: 'Chốt lương T12' }),
  });
  assert.equal(lockByHr.status, 200);

  const blockedAtt = await fetch(`${BASE_URL}/api/sync/attendance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empAuth.token}` },
    body: JSON.stringify({
      record: {
        id: 'att-lock-1',
        employeeId: 'emp-1',
        date: '2026-12-06',
        checkIn: '08:10',
        method: 'GPS',
        location: 'VP',
        status: 'on_time',
      },
    }),
  });
  assert.equal(blockedAtt.status, 423);

  const blockedPay = await fetch(`${BASE_URL}/api/sync/payroll`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hrAuth.token}` },
    body: JSON.stringify({
      adjustment: {
        id: '2026-12_emp-1',
        period: '2026-12',
        employeeId: 'emp-1',
        manualBonus: 500000,
        manualDeduction: 0,
        overtimeHours: 0,
        status: 'verified',
      },
    }),
  });
  assert.equal(blockedPay.status, 423);

  // TC-LOCK-003: HR mở khóa kỳ 2026-12 -> cho phép chỉnh sửa lại
  const unlockByHr = await fetch(`${BASE_URL}/api/sync/payroll-locks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hrAuth.token}` },
    body: JSON.stringify({ period: '2026-12', action: 'unlock', note: 'Điều chỉnh bổ sung' }),
  });
  assert.equal(unlockByHr.status, 200);

  const allowedPay = await fetch(`${BASE_URL}/api/sync/payroll`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hrAuth.token}` },
    body: JSON.stringify({
      adjustment: {
        id: '2026-12_emp-1',
        period: '2026-12',
        employeeId: 'emp-1',
        manualBonus: 500000,
        manualDeduction: 0,
        overtimeHours: 2,
        status: 'verified',
      },
    }),
  });
  assert.equal(allowedPay.status, 200);

  // TC-UPL-002: Chặn thiếu token, file thực thi/SVG và path traversal
  const unauthUpl = await fetch(`${BASE_URL}/api/upload`, {
    method: 'POST',
    headers: { 'X-File-Name': 'test.png' },
    body: Buffer.from('hello'),
  });
  assert.equal(unauthUpl.status, 401);

  const dangerousUpl = await fetch(`${BASE_URL}/api/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${empAuth.token}`, 'X-File-Name': 'evil.svg', 'Content-Type': 'image/svg+xml' },
    body: Buffer.from('<svg onload="alert(1)"/>'),
  });
  assert.equal(dangerousUpl.status, 400);

  const traversalRes = await fetch(`${BASE_URL}/api/uploads/..%2Foneoffice.db`);
  assert.ok(traversalRes.status === 400 || traversalRes.status === 404);

  // TC-UPL-003: Chặn file vượt 15 MB (413)
  const oversized = Buffer.alloc(15 * 1024 * 1024 + 512, 65);
  const bigUpl = await fetch(`${BASE_URL}/api/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${empAuth.token}`, 'X-File-Name': 'huge.pdf', 'Content-Type': 'application/pdf' },
    body: oversized,
  });
  assert.equal(bigUpl.status, 413);

  // TC-UPL-001: Upload tệp hợp lệ & tải lại đúng byte + nosniff
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
  const validUpl = await fetch(`${BASE_URL}/api/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${empAuth.token}`,
      'X-File-Name': encodeURIComponent('bien-ban-nghiem-thu.png'),
      'Content-Type': 'image/png',
    },
    body: pngBytes,
  });
  assert.equal(validUpl.status, 200);
  const uplData = (await validUpl.json()) as { ok: boolean; url: string; name: string; type: string };
  assert.equal(uplData.ok, true);
  assert.ok(uplData.url.startsWith('/api/uploads/'));

  const dlRes = await fetch(`${BASE_URL}${uplData.url}`);
  assert.equal(dlRes.status, 200);
  assert.equal(dlRes.headers.get('x-content-type-options'), 'nosniff');
  const dlBytes = Buffer.from(await dlRes.arrayBuffer());
  assert.deepEqual(dlBytes, pngBytes);

  // TC-SYNC-001: Granular sync tasks + workflows đồng thời không ghi đè lẫn nhau & không lộ password
  const taskRes = await fetch(`${BASE_URL}/api/sync/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empAuth.token}` },
    body: JSON.stringify({
      task: {
        id: 'task-sync-1',
        code: 'TASK-999',
        title: 'Task Sync Từng Phần',
        description: 'Kiểm thử SQLite',
        projectId: 'proj-1',
        assigneeId: 'emp-1',
        creatorId: 'hr-1',
        status: 'in_progress',
        priority: 'high',
        progress: 40,
        startDate: '2026-12-06',
        dueDate: '2026-12-10',
        tags: ['SDD'],
      },
    }),
  });
  assert.equal(taskRes.status, 200);

  const wfRes = await fetch(`${BASE_URL}/api/sync/workflows`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empAuth.token}` },
    body: JSON.stringify({
      workflow: {
        id: 'wf-sync-1',
        code: '1BPA-999',
        type: 'travel',
        title: 'Đơn công tác đồng bộ',
        requesterId: 'emp-1',
        department: 'Khối Kỹ thuật',
        dateRange: '07/12/2026 - 08/12/2026',
        reason: 'Triển khai khách hàng',
        status: 'pending_manager',
        steps: [],
        createdAt: '2026-12-06',
      },
    }),
  });
  assert.equal(wfRes.status, 200);

  const stateRes = await fetch(`${BASE_URL}/api/state`);
  assert.equal(stateRes.status, 200);
  const fullState = (await stateRes.json()) as {
    state: {
      tasks: Array<{ id: string }>;
      workflows: Array<{ id: string }>;
      employees: Array<Record<string, unknown>>;
      payrollPeriodLocks: Array<{ period: string; status: string }>;
      auditLogs: Array<{ action: string }>;
    };
  };
  assert.ok(fullState.state.tasks.some((x) => x.id === 'task-sync-1'));
  assert.ok(fullState.state.workflows.some((x) => x.id === 'wf-sync-1'));
  assert.ok(fullState.state.employees.every((e) => !('password' in e)));
  assert.ok(fullState.state.auditLogs.length >= 2);
});
