import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  analyzeMeetingWithAi,
  draftRecruitmentEmailWithAi,
  generateJobDescriptionWithAi,
  maskApiKey,
  screenCandidateCvWithAi,
  summarizeInterviewWithAi,
} from '../server/aiGateway.mjs';
import { computeMeetingQualityStats, selectActionItemsToSync } from '../src/utils/meetingUtils';
import { computeRecruitmentAnalytics, rankCandidatesForJob } from '../src/utils/talentAnalytics';
import type { CandidateProfile, JobPosting, MeetingRecord, WorkTask } from '../src/types';

const TEST_PORT = 13902;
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

test('Unit: AI Gateway Key Masking, Meeting & Talent AI Prompts (Gemini + OpenAI)', async () => {
  assert.equal(maskApiKey('AIzaTestSecret987654321'), 'AIzaTe...4321');
  assert.equal(maskApiKey(''), '');

  await assert.rejects(
    () =>
      analyzeMeetingWithAi({
        config: { provider: 'gemini', model: 'gemini-2.5-flash', apiKey: '' },
        meeting: { title: 'Hop tuan', transcriptLines: [] },
        employees: [],
      }),
    (err: Error & { code?: string }) => err.code === 'AI_KEY_REQUIRED'
  );

  // Mock Gemini JSON fence response
  const mockGeminiFetch = async () =>
    new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: '```json\n{"summary":"Chốt kế hoạch Sprint Q4","decisions":["Ra mắt tính năng mới ngày 20"],"actionItems":[{"title":"Kiểm thử bảo mật","assigneeName":"Minh","deadline":"2026-12-12","priority":"high"}]}\n```',
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  const meetingRes = await analyzeMeetingWithAi({
    config: { provider: 'gemini', model: 'gemini-2.5-flash', apiKey: 'AIzaTestSecret987654321' },
    meeting: {
      title: 'Sprint Planning',
      date: '2026-12-07',
      transcriptLines: [{ speakerName: 'Minh', timestamp: '09:00', text: 'Chúng ta cần kiểm thử bảo mật trước ngày 12.' }],
    },
    employees: [{ id: 'emp-1', name: 'Nguyễn Nhật Minh', department: 'CNTT', role: 'Lead' }],
    fetchImpl: mockGeminiFetch as typeof fetch,
  });

  assert.equal(meetingRes.summary, 'Chốt kế hoạch Sprint Q4');
  assert.equal(meetingRes.decisions.length, 1);
  assert.equal(meetingRes.actionItems[0].assigneeId, 'emp-1');
  assert.equal(meetingRes.actionItems[0].priority, 'high');

  // Mock OpenAI response for JD + CV + Interview + Email
  const mockOpenAiFetch = async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body || '{}'));
    const promptText = String(body?.messages?.[1]?.content || '');
    let payload: unknown = {};
    if (promptText.includes('Tạo JD')) {
      payload = {
        description: 'Phát triển hệ thống React & Node.js',
        requirements: '3 năm kinh nghiệm TypeScript',
        benefits: 'Thưởng KPI quý',
        requiredSkills: ['React', 'TypeScript'],
        preferredSkills: ['SQLite'],
      };
    } else if (promptText.includes('Sàng lọc CV')) {
      payload = {
        matchScore: 88,
        matchedSkills: ['React', 'TypeScript'],
        missingSkills: ['SQLite'],
        evaluation: 'Ứng viên phù hợp tốt với yêu cầu kỹ thuật.',
      };
    } else if (promptText.includes('Soạn Email')) {
      payload = {
        subject: 'Thư mời phỏng vấn vị trí Senior React',
        body: 'Chào bạn Nguyễn Văn A, mời bạn tham gia phỏng vấn.',
      };
    } else {
      payload = {
        summary: 'Ứng viên nắm vững React Hooks và kiến trúc SPA.',
        recommendation: 'Đề xuất Offer',
      };
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const openAiConfig = { provider: 'openai', model: 'gpt-4o-mini', apiKey: 'sk-test-secret-123456' };
  const jdRes = await generateJobDescriptionWithAi({
    config: openAiConfig,
    input: { title: 'Senior React', department: 'CNTT', level: 'Senior', skillsHint: 'React, TS' },
    fetchImpl: mockOpenAiFetch as typeof fetch,
  });
  assert.deepEqual(jdRes.requiredSkills, ['React', 'TypeScript']);

  const cvRes = await screenCandidateCvWithAi({
    config: openAiConfig,
    job: { title: 'Senior React', requiredSkills: ['React', 'TypeScript'], preferredSkills: ['SQLite'], description: 'Build web' },
    candidate: { name: 'Nguyễn Văn A', cvText: 'Kinh nghiệm 4 năm React và TypeScript' },
    fetchImpl: mockOpenAiFetch as typeof fetch,
  });
  assert.equal(cvRes.matchScore, 88);
  assert.deepEqual(cvRes.matchedSkills, ['React', 'TypeScript']);

  const emailRes = await draftRecruitmentEmailWithAi({
    config: openAiConfig,
    templateType: 'interview',
    job: { title: 'Senior React', department: 'CNTT' },
    candidate: { name: 'Nguyễn Văn A' },
    interview: { scheduledAt: '2026-12-10 09:30', mode: 'online', locationOrLink: 'https://meet.1tech.vn/abc' },
    fetchImpl: mockOpenAiFetch as typeof fetch,
  });
  assert.match(emailRes.subject, /Senior React/);

  const intRes = await summarizeInterviewWithAi({
    config: openAiConfig,
    job: { title: 'Senior React' },
    candidate: { name: 'Nguyễn Văn A' },
    rawNotes: 'Trả lời tốt phần state management và hiệu năng.',
    fetchImpl: mockOpenAiFetch as typeof fetch,
  });
  assert.match(intRes.summary, /React/);
});

test('Unit: Meeting Quality & Sync Deduplication + Recruitment Analytics & Ranking', () => {
  const meetings: MeetingRecord[] = [
    {
      id: 'm-1',
      code: 'HOP-01',
      title: 'Họp giao ban',
      date: '2026-12-07',
      startTime: '09:00',
      durationMinutes: 45,
      organizerId: 'emp-1',
      participantIds: ['emp-1', 'emp-2'],
      status: 'completed',
      transcriptLines: [],
      attachments: [],
      summary: 'Chốt tiến độ',
      decisions: ['Quyết định A', 'Quyết định B'],
      actionItems: [
        { id: 'ai-1', title: 'Việc 1', deadline: '2026-12-10', priority: 'high', linkedTaskId: 'task-1', selected: true },
        { id: 'ai-2', title: 'Việc 2', deadline: '2026-12-11', priority: 'medium', selected: true },
      ],
      createdAt: '2026-12-07 09:00',
    },
  ];
  const tasks: WorkTask[] = [
    {
      id: 'task-1',
      code: '1W-100',
      title: 'Việc 1',
      description: '',
      projectId: 'p-1',
      assigneeId: 'emp-1',
      creatorId: 'emp-1',
      status: 'done',
      priority: 'high',
      progress: 100,
      startDate: '2026-12-07',
      dueDate: '2026-12-10',
      tags: ['1AI Meeting'],
      meetingId: 'm-1',
    },
  ];

  // Chỉ chọn ai-2 (ai-1 đã linkedTaskId nên không tạo trùng)
  const toSync = selectActionItemsToSync(meetings[0].actionItems);
  assert.equal(toSync.length, 1);
  assert.equal(toSync[0].id, 'ai-2');

  const mStats = computeMeetingQualityStats(meetings, tasks);
  assert.equal(mStats.totalActionItems, 2);
  assert.equal(mStats.syncedActionItems, 1);
  assert.equal(mStats.completedActionItems, 1);
  assert.equal(mStats.completionRatePct, 50);

  const jobs: JobPosting[] = [
    {
      id: 'job-1',
      code: 'TD-01',
      title: 'Backend Engineer',
      department: 'CNTT',
      level: 'Middle',
      headcount: 2,
      budgetCost: 12000000,
      deadline: '2026-12-01', // quá hạn so với 2026-12-07
      status: 'open',
      requiredSkills: ['Node.js', 'SQLite'],
      preferredSkills: ['TypeScript'],
      description: 'Dev backend',
      requirements: '2 năm',
      benefits: 'Lương tháng 13',
      createdBy: 'emp-2',
      createdAt: '2026-11-15',
    },
  ];
  const candidates: CandidateProfile[] = [
    {
      id: 'c-1',
      jobId: 'job-1',
      name: 'Ứng viên A',
      email: 'a@example.com',
      phone: '0901',
      source: 'TopCV',
      stage: 'onboarded',
      cvText: 'Node.js SQLite',
      matchScore: 91,
      matchedSkills: ['Node.js', 'SQLite'],
      missingSkills: [],
      interviews: [],
      emailLogs: [],
      appliedAt: '2026-11-20',
      stageUpdatedAt: '2026-11-30',
    },
    {
      id: 'c-2',
      jobId: 'job-1',
      name: 'Ứng viên B',
      email: 'b@example.com',
      phone: '0902',
      source: 'LinkedIn',
      stage: 'interview',
      cvText: 'Node.js',
      matchScore: 65,
      matchedSkills: ['Node.js'],
      missingSkills: ['SQLite'],
      interviews: [],
      emailLogs: [],
      appliedAt: '2026-11-20',
      stageUpdatedAt: '2026-11-25', // kẹt 12 ngày
    },
  ];

  const ranked = rankCandidatesForJob(candidates, 'job-1');
  assert.equal(ranked[0].candidate.id, 'c-1');
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].candidate.id, 'c-2');

  const analytics = computeRecruitmentAnalytics(jobs, candidates, '2026-12-07');
  assert.equal(analytics.avgTimeToHireDays, 10);
  assert.equal(analytics.costPerHire, 12000000);
  assert.ok(analytics.risks.some((r) => r.kind === 'overdue_job'));
  assert.ok(analytics.risks.some((r) => r.kind === 'stuck_candidate'));
});

test('Server Integration: Legacy DB Meeting Migration, AI Key Guard, Masking & Granular Sync', async (t) => {
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oneoffice-ai-test-'));
  const serverProc = spawn(process.execPath, ['server/index.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DB_PORT: String(TEST_PORT),
      PUBLIC_PORT: '0',
      HTTP_PORT: '0',
      ONEOFFICE_DATA_DIR: tempDataDir,
      GEMINI_API_KEY: '',
      OPENAI_API_KEY: '',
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

  // 1. Seed DB với bộ 7 module cũ (không có 'meeting') để test migration tự backfill
  const seedPayload = {
    employees: [
      {
        id: 'hr-1',
        code: 'HR01',
        name: 'HR Manager',
        handle: 'hr',
        role: 'Trưởng phòng NS',
        department: 'Phòng Nhân sự (HR)',
        branch: 'HN',
        email: 'hr@1tech.vn',
        phone: '0900000001',
        avatarColor: 'bg-blue-600',
        initials: 'HR',
        status: 'online',
        joinDate: '2024-01-01',
        birthday: '01-01',
        yearsOfService: 2,
        kudosPoints: 100,
        baseSalary: 20000000,
        allowance: 2000000,
        kpiScore: 95,
        contractType: 'HĐ',
        isHR: true,
        assets: [],
        password: '123',
      },
      {
        id: 'staff-1',
        code: 'NV01',
        name: 'Nhân viên IT',
        handle: 'nv1',
        role: 'Developer',
        department: 'Phòng Công nghệ & Sản phẩm',
        branch: 'HN',
        email: 'dev@1tech.vn',
        phone: '0900000002',
        avatarColor: 'bg-emerald-600',
        initials: 'NV',
        status: 'online',
        joinDate: '2025-01-01',
        birthday: '02-02',
        yearsOfService: 1,
        kudosPoints: 50,
        baseSalary: 15000000,
        allowance: 1000000,
        kpiScore: 90,
        contractType: 'HĐ',
        isHR: false,
        assets: [],
        password: '123',
      },
    ],
    modules: [
      { id: 'social', name: 'Mạng nội bộ', shortDesc: 'ESN', enabled: true, locked: true },
      { id: 'chat', name: '1Chat', shortDesc: 'Chat', enabled: true },
      { id: 'work', name: '1Work', shortDesc: 'Work', enabled: true },
      { id: 'hrm', name: '1HRM', shortDesc: 'HRM', enabled: true },
      { id: 'crm', name: '1CRM', shortDesc: 'CRM', enabled: true },
      { id: 'bi', name: 'BI', shortDesc: 'BI', enabled: true },
      { id: 'nocode', name: 'No-code', shortDesc: 'No-code', enabled: true, locked: true },
    ],
    departmentPermissions: [
      {
        department: 'Phòng Nhân sự (HR)',
        allowedModules: ['social', 'chat', 'work', 'hrm', 'bi'],
        canViewAllDepartments: false,
        canPostOfficial: true,
        canApproveWorkflow: true,
        canViewAllPayroll: true,
      },
      {
        department: 'Phòng Công nghệ & Sản phẩm',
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
    projects: [],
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

  // Đăng nhập nhân viên thường & HR
  const staffLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'dev@1tech.vn', password: '123' }),
  });
  const staffData = (await staffLogin.json()) as { token: string };
  assert.ok(staffData.token);

  const hrLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'hr@1tech.vn', password: '123' }),
  });
  const hrData = (await hrLogin.json()) as { token: string };
  assert.ok(hrData.token);

  // Kiểm tra migration tự backfill module 'meeting'
  const stateRes = await fetch(`${BASE_URL}/api/state`, {
    headers: { Authorization: `Bearer ${staffData.token}` },
  });
  const stateJson = (await stateRes.json()) as {
    initialized: boolean;
    state: {
      modules: { id: string }[];
      departmentPermissions: { department: string; allowedModules: string[] }[];
      aiStatus: { configured: boolean; maskedKey: string };
    };
  };
  assert.ok(stateJson.state.modules.some((m) => m.id === 'meeting'));
  assert.ok(stateJson.state.departmentPermissions.every((p) => p.allowedModules.includes('meeting')));
  assert.equal(stateJson.state.aiStatus.configured, false);

  // 2. Chưa có key -> endpoint AI bắt buộc trả 400 AI_KEY_REQUIRED
  const unconfiguredAiRes = await fetch(`${BASE_URL}/api/ai/meeting/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffData.token}`,
    },
    body: JSON.stringify({
      meeting: { title: 'Hop test', transcriptLines: [{ speakerName: 'NV', timestamp: '09:00', text: 'Nội dung test' }] },
    }),
  });
  assert.equal(unconfiguredAiRes.status, 400);
  const unconfiguredJson = (await unconfiguredAiRes.json()) as { code: string };
  assert.equal(unconfiguredJson.code, 'AI_KEY_REQUIRED');

  // 3. Nhân viên thường không có quyền gọi AI Talent
  const staffTalentRes = await fetch(`${BASE_URL}/api/ai/talent/generate-jd`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffData.token}`,
    },
    body: JSON.stringify({ title: 'QA', department: 'CNTT' }),
  });
  assert.equal(staffTalentRes.status, 403);

  // 4. IT Admin đăng nhập & lưu AI key, kiểm tra không lộ raw key ở /api/admin/ai-config & /api/state
  const adminLogin = await fetch(`${BASE_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'ADMIN', password: process.env.ADMIN_PASSWORD || 'Admin123' }),
  });
  const adminJson = (await adminLogin.json()) as { ok: boolean; token?: string };
  assert.equal(adminJson.ok, true);
  assert.ok(adminJson.token);

  const saveAiRes = await fetch(`${BASE_URL}/api/admin/ai-config`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminJson.token}`,
    },
    body: JSON.stringify({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      apiKey: 'AIzaTestSecretKey987654321',
    }),
  });
  assert.equal(saveAiRes.status, 200);
  const saveAiBody = (await saveAiRes.json()) as { aiStatus: { configured: boolean; maskedKey: string } };
  assert.equal(saveAiBody.aiStatus.configured, true);
  assert.equal(saveAiBody.aiStatus.maskedKey, 'AIzaTe...4321');
  assert.ok(!JSON.stringify(saveAiBody).includes('AIzaTestSecretKey987654321'));

  const stateAfterAi = await fetch(`${BASE_URL}/api/state`, {
    headers: { Authorization: `Bearer ${hrData.token}` },
  });
  const stateAfterText = await stateAfterAi.text();
  assert.ok(!stateAfterText.includes('AIzaTestSecretKey987654321'));

  // 5. Granular sync meetings & recruitment
  const syncMeetingRes = await fetch(`${BASE_URL}/api/sync/meetings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffData.token}`,
    },
    body: JSON.stringify({
      meetings: [
        {
          id: 'm-101',
          code: 'HOP-101',
          title: 'Họp kiến trúc',
          date: '2026-12-07',
          startTime: '14:00',
          durationMinutes: 30,
          organizerId: 'staff-1',
          participantIds: ['staff-1'],
          status: 'scheduled',
          transcriptLines: [],
          attachments: [],
          summary: '',
          decisions: [],
          actionItems: [],
          createdAt: '2026-12-07 14:00',
        },
      ],
    }),
  });
  assert.equal(syncMeetingRes.status, 200);

  const syncRecruitRes = await fetch(`${BASE_URL}/api/sync/recruitment`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${hrData.token}`,
    },
    body: JSON.stringify({
      jobPostings: [{ id: 'j-1', code: 'TD-01', title: 'Tester', department: 'CNTT', level: 'Junior', headcount: 1, budgetCost: 5000000, deadline: '2026-12-30', status: 'open', requiredSkills: ['Playwright'], preferredSkills: [], description: 'Test', requirements: '1 năm', benefits: 'BHXH', createdBy: 'hr-1', createdAt: '2026-12-07' }],
      candidates: [],
    }),
  });
  assert.equal(syncRecruitRes.status, 200);
});
