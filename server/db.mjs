import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { maskApiKey, normalizeAiConfig } from './aiGateway.mjs';
import { normalizeCaConfig, toPublicCaStatus } from './signEngine.mjs';

const DATA_DIR = process.env.ONEOFFICE_DATA_DIR
  ? path.resolve(process.env.ONEOFFICE_DATA_DIR)
  : path.resolve(process.cwd(), 'data');
export const DB_PATH = path.join(DATA_DIR, 'oneoffice.db');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = NORMAL;');
db.exec('PRAGMA foreign_keys = ON;');

const ENTITY_TABLES = [
  'employees',
  'department_permissions',
  'posts',
  'groups',
  'chat_channels',
  'chat_messages',
  'call_history',
  'work_projects',
  'work_tasks',
  'approval_workflows',
  'attendance_records',
  'hr_contracts',
  'company_assets',
  'company_documents',
  'crm_deals',
  'crm_customers',
  'crm_contracts',
  'warehouse_items',
  'finance_transactions',
  'smart_alert_rules',
  'notifications',
  'audit_logs',
];

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      department TEXT NOT NULL,
      status TEXT NOT NULL,
      is_locked INTEGER DEFAULT 0,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS department_permissions (
      id TEXT PRIMARY KEY,
      can_view_all INTEGER DEFAULT 0,
      can_post_official INTEGER DEFAULT 0,
      can_approve_workflow INTEGER DEFAULT 0,
      can_view_all_payroll INTEGER DEFAULT 0,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL,
      category TEXT NOT NULL,
      scope TEXT NOT NULL,
      pinned INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      privacy TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chat_channels (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      department_tag TEXT,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      channel_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS call_history (
      id TEXT PRIMARY KEY,
      channel_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      duration_seconds INTEGER DEFAULT 0,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS work_projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      department TEXT NOT NULL,
      status TEXT NOT NULL,
      progress INTEGER DEFAULT 0,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS work_tasks (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      project_id TEXT NOT NULL,
      assignee_id TEXT NOT NULL,
      status TEXT NOT NULL,
      due_date TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS approval_workflows (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      type TEXT NOT NULL,
      requester_id TEXT NOT NULL,
      status TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS attendance_records (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hr_contracts (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      employee_id TEXT NOT NULL,
      status TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS company_assets (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      status TEXT NOT NULL,
      assignee_id TEXT,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS company_documents (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      doc_type TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS crm_deals (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      company_name TEXT NOT NULL,
      stage TEXT NOT NULL,
      value REAL DEFAULT 0,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS crm_customers (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      company_name TEXT NOT NULL,
      tier TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS crm_contracts (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      status TEXT NOT NULL,
      value REAL DEFAULT 0,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS warehouse_items (
      id TEXT PRIMARY KEY,
      sku TEXT NOT NULL,
      name TEXT NOT NULL,
      warehouse TEXT NOT NULL,
      stock INTEGER DEFAULT 0,
      min_stock INTEGER DEFAULT 0,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS finance_transactions (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      type TEXT NOT NULL,
      amount REAL DEFAULT 0,
      date TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS smart_alert_rules (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      module TEXT NOT NULL,
      enabled INTEGER DEFAULT 1,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      module TEXT NOT NULL,
      read INTEGER DEFAULT 0,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      actor TEXT NOT NULL,
      severity TEXT NOT NULL,
      data_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS system_kv (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

export function hashPassword(plain) {
  if (!plain) return '';
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHmac('sha256', salt).update(String(plain)).digest('hex');
  return `s256:${salt}:${hash}`;
}

export function verifyPassword(plain, stored) {
  if (!stored || !plain) return false;
  const strStored = String(stored);
  const strPlain = String(plain);
  if (strStored.startsWith('s256:')) {
    const parts = strStored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, expectedHash] = parts;
    const actualHash = crypto.createHmac('sha256', salt).update(strPlain).digest('hex');
    const a = Buffer.from(actualHash, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  // Constant-time comparison for legacy plaintext passwords
  const a = Buffer.from(strPlain);
  const b = Buffer.from(strStored);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function upgradePlaintextPasswordsInDb() {
  try {
    const rows = db.prepare('SELECT id, data_json FROM employees').all();
    if (!rows || rows.length === 0) return;
    const stmt = db.prepare('UPDATE employees SET data_json = ? WHERE id = ?');
    for (const r of rows) {
      try {
        const emp = JSON.parse(r.data_json);
        if (emp.password && !String(emp.password).startsWith('s256:')) {
          emp.password = hashPassword(emp.password);
          stmt.run(JSON.stringify(emp), r.id);
        }
      } catch {
        // Skip
      }
    }
  } catch {
    // Skip if schema not ready
  }
}

initSchema();
upgradePlaintextPasswordsInDb();

function replaceCollection(table, rows, columns, mapValues) {
  db.exec(`DELETE FROM ${table}`);
  if (!Array.isArray(rows) || rows.length === 0) return;
  const placeholders = columns.map(() => '?').join(', ');
  const stmt = db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`);
  for (const item of rows) {
    stmt.run(...mapValues(item), JSON.stringify(item));
  }
}

function readCollection(table) {
  const rows = db.prepare(`SELECT data_json FROM ${table}`).all();
  return rows.map((r) => JSON.parse(r.data_json));
}

function readKv(key) {
  const row = db.prepare('SELECT value_json FROM system_kv WHERE key = ?').get(key);
  return row ? JSON.parse(row.value_json) : undefined;
}

function writeKv(key, value) {
  if (value === undefined) return;
  db.prepare(
    `INSERT INTO system_kv (key, value_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run(key, JSON.stringify(value), new Date().toISOString());
}

export function isDatabaseInitialized() {
  const row = db.prepare('SELECT value_json FROM system_kv WHERE key = ?').get('db_initialized');
  if (row) return true;
  const empCount = db.prepare('SELECT COUNT(*) AS cnt FROM employees').get();
  return Number(empCount?.cnt || 0) > 0;
}

export function saveFullStateToDb(state) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const existingEmployees = readCollection('employees');
    const existingPwMap = new Map(existingEmployees.map((e) => [e.id, e.password]));

    const processedEmployees = (state.employees || []).map((emp) => {
      let pw = emp.password;
      if (!pw || pw === '••••••••' || pw === '•••••••• (Đã mã hóa)') {
        pw = existingPwMap.get(emp.id) || hashPassword('123456');
      } else if (!String(pw).startsWith('s256:')) {
        pw = hashPassword(pw);
      }
      return { ...emp, password: pw };
    });

    replaceCollection(
      'employees',
      processedEmployees,
      ['id', 'code', 'name', 'email', 'department', 'status', 'is_locked', 'data_json'],
      (e) => [e.id, e.code || '', e.name || '', e.email || '', e.department || '', e.status || 'online', e.isLocked ? 1 : 0]
    );
    replaceCollection(
      'department_permissions',
      state.departmentPermissions,
      ['id', 'can_view_all', 'can_post_official', 'can_approve_workflow', 'can_view_all_payroll', 'data_json'],
      (d) => [
        d.department,
        d.canViewAllDepartments ? 1 : 0,
        d.canPostOfficial ? 1 : 0,
        d.canApproveWorkflow ? 1 : 0,
        d.canViewAllPayroll ? 1 : 0,
      ]
    );
    replaceCollection(
      'posts',
      state.posts,
      ['id', 'author_id', 'category', 'scope', 'pinned', 'created_at', 'data_json'],
      (p) => [p.id, p.authorId || '', p.category || 'general', p.scope || '', p.pinned ? 1 : 0, p.createdAt || '']
    );
    replaceCollection(
      'groups',
      state.groups,
      ['id', 'name', 'category', 'privacy', 'data_json'],
      (g) => [g.id, g.name || '', g.category || 'project', g.privacy || 'public']
    );
    replaceCollection(
      'chat_channels',
      state.channels,
      ['id', 'type', 'name', 'department_tag', 'data_json'],
      (c) => [c.id, c.type || 'group', c.name || '', c.departmentTag || null]
    );
    replaceCollection(
      'chat_messages',
      state.messages,
      ['id', 'channel_id', 'sender_id', 'created_at', 'data_json'],
      (m) => [m.id, m.channelId || '', m.senderId || '', m.createdAt || '']
    );
    replaceCollection(
      'call_history',
      state.callHistory || [],
      ['id', 'channel_id', 'mode', 'status', 'duration_seconds', 'data_json'],
      (h) => [h.id, h.channelId || '', h.mode || 'audio', h.status || 'completed', Number(h.durationSeconds || 0)]
    );
    replaceCollection(
      'work_projects',
      state.projects,
      ['id', 'name', 'department', 'status', 'progress', 'data_json'],
      (p) => [p.id, p.name || '', p.department || '', p.status || 'active', Number(p.progress || 0)]
    );
    replaceCollection(
      'work_tasks',
      state.tasks,
      ['id', 'code', 'project_id', 'assignee_id', 'status', 'due_date', 'data_json'],
      (t) => [t.id, t.code || '', t.projectId || '', t.assigneeId || '', t.status || 'todo', t.dueDate || '']
    );
    replaceCollection(
      'approval_workflows',
      state.workflows,
      ['id', 'code', 'type', 'requester_id', 'status', 'data_json'],
      (w) => [w.id, w.code || '', w.type || 'leave', w.requesterId || '', w.status || 'pending_manager']
    );
    replaceCollection(
      'attendance_records',
      state.attendance,
      ['id', 'employee_id', 'date', 'status', 'data_json'],
      (a) => [a.id, a.employeeId || '', a.date || '', a.status || 'on_time']
    );
    replaceCollection(
      'hr_contracts',
      state.hrContracts || [],
      ['id', 'code', 'employee_id', 'status', 'data_json'],
      (c) => [c.id, c.code || '', c.employeeId || '', c.status || 'Đang hiệu lực']
    );
    replaceCollection(
      'company_assets',
      state.companyAssets || [],
      ['id', 'code', 'name', 'status', 'assignee_id', 'data_json'],
      (a) => [a.id, a.code || '', a.name || '', a.status || 'Sẵn kho', a.assigneeId || null]
    );
    replaceCollection(
      'company_documents',
      state.companyDocuments || [],
      ['id', 'code', 'title', 'doc_type', 'data_json'],
      (d) => [d.id, d.code || '', d.title || '', d.docType || 'Tài liệu dự án']
    );
    replaceCollection(
      'crm_deals',
      state.deals,
      ['id', 'title', 'company_name', 'stage', 'value', 'data_json'],
      (d) => [d.id, d.title || '', d.companyName || '', d.stage || 'lead', Number(d.value || 0)]
    );
    replaceCollection(
      'crm_customers',
      state.customers,
      ['id', 'code', 'company_name', 'tier', 'data_json'],
      (c) => [c.id, c.code || '', c.companyName || '', c.tier || 'SME']
    );
    replaceCollection(
      'crm_contracts',
      state.crmContracts || [],
      ['id', 'code', 'customer_name', 'status', 'value', 'data_json'],
      (c) => [c.id, c.code || '', c.customerName || '', c.status || 'Chờ ký duyệt', Number(c.value || 0)]
    );
    replaceCollection(
      'warehouse_items',
      state.warehouseItems || [],
      ['id', 'sku', 'name', 'warehouse', 'stock', 'min_stock', 'data_json'],
      (i) => [i.id, i.sku || '', i.name || '', i.warehouse || 'Kho Hà Nội', Number(i.stock || 0), Number(i.minStock || 0)]
    );
    replaceCollection(
      'finance_transactions',
      state.financeTransactions || [],
      ['id', 'code', 'type', 'amount', 'date', 'data_json'],
      (f) => [f.id, f.code || '', f.type || 'income', Number(f.amount || 0), f.date || '']
    );
    replaceCollection(
      'smart_alert_rules',
      state.alertRules || [],
      ['id', 'name', 'module', 'enabled', 'data_json'],
      (r) => [r.id, r.name || '', r.module || 'work', r.enabled ? 1 : 0]
    );
    replaceCollection(
      'notifications',
      state.notifications,
      ['id', 'title', 'module', 'read', 'data_json'],
      (n) => [n.id, n.title || '', n.module || 'social', n.read ? 1 : 0]
    );
    replaceCollection(
      'audit_logs',
      state.auditLogs || [],
      ['id', 'timestamp', 'actor', 'severity', 'data_json'],
      (l) => [l.id, l.timestamp || '', l.actor || '', l.severity || 'info']
    );

    writeKv('modules', state.modules);
    writeKv('securityPolicy', state.securityPolicy);
    writeKv('insuranceConfig', state.insuranceConfig);
    writeKv('payrollConfig', state.payrollConfig);
    writeKv('payrollAdjustments', state.payrollAdjustments);
    writeKv('payrollPeriodLocks', state.payrollPeriodLocks ?? readKv('payrollPeriodLocks') ?? []);
    if (state.meetings !== undefined) {
      writeKv('meetings', Array.isArray(state.meetings) ? state.meetings : []);
    }
    if (state.jobPostings !== undefined) {
      writeKv('jobPostings', Array.isArray(state.jobPostings) ? state.jobPostings : []);
    }
    if (state.candidates !== undefined) {
      writeKv('candidates', Array.isArray(state.candidates) ? state.candidates : []);
    }
    if (state.signDocuments !== undefined) {
      writeKv('signDocuments', Array.isArray(state.signDocuments) ? state.signDocuments : []);
    }
    writeKv('attendanceLocationConfig', state.attendanceLocationConfig);
    writeKv('db_initialized', { at: new Date().toISOString(), version: 1 });
    writeKv('last_sync_at', new Date().toISOString());

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function loadFullStateFromDb(options = {}) {
  if (!isDatabaseInitialized()) {
    return { initialized: false };
  }
  const includePasswords = Boolean(options.includePasswords);
  const rawEmployees = readCollection('employees');
  const employees = rawEmployees.map((e) => {
    if (includePasswords) return e;
    const sanitized = { ...e };
    delete sanitized.password;
    return sanitized;
  });

  const rawDepartments = readCollection('department_permissions');
  const rawModules = readKv('modules');
  let modules = Array.isArray(rawModules) ? rawModules : null;
  let departmentPermissions = rawDepartments;

  const backfillModule = (modDef, afterId) => {
    if (!modules || modules.some((m) => m.id === modDef.id)) return;
    const idx = modules.findIndex((m) => m.id === afterId);
    modules = idx >= 0 ? [...modules.slice(0, idx + 1), modDef, ...modules.slice(idx + 1)] : [...modules, modDef];
    departmentPermissions = departmentPermissions.map((d) => {
      const mods = Array.isArray(d.allowedModules) ? d.allowedModules : [];
      if (mods.includes(modDef.id)) return d;
      const updated = { ...d, allowedModules: [...mods, modDef.id] };
      db.prepare('INSERT OR REPLACE INTO department_permissions (id, data_json) VALUES (?, ?)').run(
        updated.department,
        JSON.stringify(updated)
      );
      return updated;
    });
    writeKv('modules', modules);
  };

  backfillModule(
    { id: 'meeting', name: '1AI Meeting', shortDesc: 'Trợ lý họp AI, gỡ băng tiếng Việt & giao việc 1Work', enabled: true },
    'work'
  );
  backfillModule(
    { id: 'sign', name: '1Sign', shortDesc: 'Ký số hợp đồng điện tử, OTP & niêm phong SHA-256', enabled: true },
    'meeting'
  );

  return {
    initialized: true,
    state: {
      employees,
      departmentPermissions,
      posts: readCollection('posts'),
      groups: readCollection('groups'),
      channels: readCollection('chat_channels'),
      messages: readCollection('chat_messages'),
      callHistory: readCollection('call_history'),
      projects: readCollection('work_projects'),
      tasks: readCollection('work_tasks'),
      workflows: readCollection('approval_workflows'),
      attendance: readCollection('attendance_records'),
      hrContracts: readCollection('hr_contracts'),
      companyAssets: readCollection('company_assets'),
      companyDocuments: readCollection('company_documents'),
      deals: readCollection('crm_deals'),
      customers: readCollection('crm_customers'),
      crmContracts: readCollection('crm_contracts'),
      warehouseItems: readCollection('warehouse_items'),
      financeTransactions: readCollection('finance_transactions'),
      alertRules: readCollection('smart_alert_rules'),
      notifications: readCollection('notifications'),
      auditLogs: readCollection('audit_logs'),
      modules,
      securityPolicy: readKv('securityPolicy'),
      insuranceConfig: readKv('insuranceConfig'),
      payrollConfig: readKv('payrollConfig'),
      payrollAdjustments: readKv('payrollAdjustments') || [],
      payrollPeriodLocks: readKv('payrollPeriodLocks') || [],
      meetings: readKv('meetings') || [],
      jobPostings: readKv('jobPostings') || [],
      candidates: readKv('candidates') || [],
      signDocuments: readKv('signDocuments') || [],
      aiStatus: getPublicAiStatusFromDb(),
      caStatus: getPublicCaStatusFromDb(),
      attendanceLocationConfig: readKv('attendanceLocationConfig') || {
        name: 'Văn phòng Trụ sở chính 1Tech',
        address: 'Tầng 8, Tòa nhà Diamond Flower, Hoàng Đạo Thúy, Cầu Giấy, Hà Nội',
        latitude: 21.028511,
        longitude: 105.854167,
        radiusMeters: 2,
        enabled: true,
      },
    },
    lastSyncAt: readKv('last_sync_at'),
  };
}

export function getDatabaseStats() {
  const tables = [...ENTITY_TABLES, 'system_kv'].map((name) => {
    const row = db.prepare(`SELECT COUNT(*) AS count FROM ${name}`).get();
    return { name, rows: Number(row?.count || 0) };
  });
  let fileSizeBytes = 0;
  try {
    fileSizeBytes = fs.statSync(DB_PATH).size;
  } catch {
    fileSizeBytes = 0;
  }
  return {
    engine: 'SQLite 3 (Node Built-in WAL)',
    dbPath: DB_PATH,
    fileSizeBytes,
    fileSizeKB: Number((fileSizeBytes / 1024).toFixed(1)),
    initialized: isDatabaseInitialized(),
    lastSyncAt: readKv('last_sync_at') || null,
    totalRows: tables.reduce((acc, t) => acc + t.rows, 0),
    tables,
  };
}

export function getTablePreview(tableName) {
  const allowed = new Set([...ENTITY_TABLES, 'system_kv']);
  if (!allowed.has(tableName)) {
    return null;
  }
  const rows = db.prepare(`SELECT * FROM ${tableName} LIMIT 50`).all();
  if (tableName === 'employees') {
    return rows.map((r) => {
      try {
        const parsed = JSON.parse(r.data_json);
        if (parsed.password) {
          parsed.password = '•••••••• (Đã băm mã hóa SHA-256)';
        }
        return { ...r, data_json: JSON.stringify(parsed) };
      } catch {
        return r;
      }
    });
  }
  if (tableName === 'system_kv') {
    return rows.map((r) => {
      if (r.key !== 'aiConfig' && r.key !== 'caConfig') return r;
      try {
        const parsed = JSON.parse(r.value_json);
        return {
          ...r,
          value_json: JSON.stringify({
            ...parsed,
            ...(parsed?.apiKey !== undefined ? { apiKey: parsed.apiKey ? `•••••••• (${maskApiKey(parsed.apiKey)})` : '' } : {}),
            ...(parsed?.apiSecret !== undefined ? { apiSecret: parsed.apiSecret ? `•••••••• (${maskApiKey(parsed.apiSecret)})` : '' } : {}),
          }),
        };
      } catch {
        return r;
      }
    });
  }
  return rows;
}

export function updateEmployeePasswordInDb(empId, newPlainPassword) {
  if (!empId || !newPlainPassword) return false;
  const employees = readCollection('employees');
  const found = employees.find((e) => e.id === empId);
  if (!found) return false;
  const hashed = hashPassword(newPlainPassword);
  const updated = { ...found, password: hashed };
  db.prepare('UPDATE employees SET data_json = ? WHERE id = ?').run(JSON.stringify(updated), empId);
  writeKv('last_sync_at', new Date().toISOString());
  return true;
}

export function authenticateEmployeeInDb(identifier, password) {
  if (!isDatabaseInitialized()) {
    return { initialized: false, ok: false, error: 'Cơ sở dữ liệu chưa được khởi tạo.' };
  }
  const cleanId = String(identifier || '').trim().toLowerCase();
  if (!cleanId || !password) {
    return { initialized: true, ok: false, error: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu.' };
  }

  const employees = readCollection('employees');
  const found =
    employees.find((e) => (e.id || '').toLowerCase() === cleanId) ||
    employees.find((e) => (e.email || '').toLowerCase() === cleanId) ||
    employees.find((e) => (e.handle || '').toLowerCase() === cleanId) ||
    employees.find((e) => (e.code || '').toLowerCase() === cleanId);

  if (!found) {
    return { initialized: true, ok: false, error: 'Tài khoản không tồn tại trong hệ thống.' };
  }
  if (found.isLocked) {
    return { initialized: true, ok: false, error: 'Tài khoản này đang bị Quản trị viên IT khóa. Vui lòng liên hệ IT.' };
  }

  const isPwValid = verifyPassword(password, found.password || '123456');
  if (!isPwValid) {
    return { initialized: true, ok: false, error: 'Mật khẩu không chính xác.' };
  }

  let finalPassword = found.password;
  if (!found.password || !String(found.password).startsWith('s256:')) {
    finalPassword = hashPassword(password);
  }

  const updated = { ...found, password: finalPassword, status: 'online' };
  db.prepare('UPDATE employees SET status = ?, data_json = ? WHERE id = ?').run(
    'online',
    JSON.stringify(updated),
    found.id
  );
  writeKv('last_sync_at', new Date().toISOString());

  const safeEmployee = { ...updated };
  delete safeEmployee.password;

  return {
    initialized: true,
    ok: true,
    employee: safeEmployee,
    state: loadFullStateFromDb({ includePasswords: false }).state,
  };
}

export function appendChatMessageInDb(message, channel) {
  if (!message || !message.id || !message.channelId) return;
  if (channel && channel.id) {
    db.prepare(
      'INSERT OR REPLACE INTO chat_channels (id, type, name, department_tag, data_json) VALUES (?, ?, ?, ?, ?)'
    ).run(channel.id, channel.type || 'dm', channel.name || '', channel.departmentTag || null, JSON.stringify(channel));
  }
  db.prepare(
    'INSERT OR REPLACE INTO chat_messages (id, channel_id, sender_id, created_at, data_json) VALUES (?, ?, ?, ?, ?)'
  ).run(
    message.id,
    message.channelId,
    message.senderId || '',
    message.createdAt || '',
    JSON.stringify(message)
  );
  writeKv('last_sync_at', new Date().toISOString());
}

export function getEmployeeAndPermissionFromDb(userId) {
  if (!userId) return { employee: null, permission: null };
  const row = db.prepare('SELECT data_json FROM employees WHERE id = ?').get(String(userId));
  if (!row) return { employee: null, permission: null };
  const emp = JSON.parse(row.data_json);
  const permRow = db.prepare('SELECT data_json FROM department_permissions WHERE id = ?').get(emp.department || '');
  const perm = permRow ? JSON.parse(permRow.data_json) : null;
  return { employee: emp, permission: perm };
}

export function getPayrollPeriodLocksFromDb() {
  const raw = readKv('payrollPeriodLocks');
  return Array.isArray(raw) ? raw : [];
}

export function isPeriodLockedInDb(period) {
  if (!period) return false;
  return getPayrollPeriodLocksFromDb().some((p) => p.period === period && p.status === 'locked');
}

export function appendAuditLogInDb(entry) {
  if (!entry || !entry.id) return;
  db.prepare('INSERT OR REPLACE INTO audit_logs (id, timestamp, actor, severity, data_json) VALUES (?, ?, ?, ?, ?)').run(
    entry.id,
    entry.timestamp || new Date().toLocaleString('vi-VN'),
    entry.actor || 'Hệ thống',
    entry.severity || 'info',
    JSON.stringify(entry)
  );
}

export function setPayrollPeriodLockInDb({ period, action, actorName, note }) {
  const nowStr = new Date().toLocaleString('vi-VN');
  const nextStatus = action === 'lock' ? 'locked' : 'open';
  db.exec('BEGIN IMMEDIATE');
  try {
    const locks = getPayrollPeriodLocksFromDb().filter((l) => l.period !== period);
    const prev = getPayrollPeriodLocksFromDb().find((l) => l.period === period);
    const updated = {
      period,
      status: nextStatus,
      lockedBy: nextStatus === 'locked' ? actorName : prev?.lockedBy,
      lockedAt: nextStatus === 'locked' ? nowStr : prev?.lockedAt,
      unlockedBy: nextStatus === 'open' ? actorName : prev?.unlockedBy,
      unlockedAt: nextStatus === 'open' ? nowStr : prev?.unlockedAt,
      note: note || (nextStatus === 'locked' ? 'Chốt & khóa kỳ lương' : 'Mở khóa kỳ lương'),
    };
    const nextList = [updated, ...locks].sort((a, b) => b.period.localeCompare(a.period));
    writeKv('payrollPeriodLocks', nextList);
    appendAuditLogInDb({
      id: `audit-lock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowStr,
      actor: actorName,
      action:
        nextStatus === 'locked'
          ? `Khóa kỳ lương tháng ${period}`
          : `Mở khóa kỳ lương tháng ${period}`,
      target: note ? `${period} (${note})` : period,
      ip: 'Hệ thống',
      severity: nextStatus === 'locked' ? 'info' : 'warning',
    });
    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
    return { lock: updated, payrollPeriodLocks: nextList };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function upsertAttendanceRecordInDb(record) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT OR REPLACE INTO attendance_records (id, employee_id, date, status, data_json) VALUES (?, ?, ?, ?, ?)').run(
      record.id,
      record.employeeId || '',
      record.date || '',
      record.status || 'on_time',
      JSON.stringify(record)
    );
    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
    return record;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function upsertPayrollAdjustmentInDb(adjustment) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const raw = readKv('payrollAdjustments');
    const list = Array.isArray(raw) ? raw : [];
    const filtered = list.filter((x) => x.id !== adjustment.id);
    const nextList = [adjustment, ...filtered];
    writeKv('payrollAdjustments', nextList);
    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
    return { adjustment, payrollAdjustments: nextList };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function upsertWorkflowInDb(workflow) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT OR REPLACE INTO approval_workflows (id, code, type, requester_id, status, data_json) VALUES (?, ?, ?, ?, ?, ?)').run(
      workflow.id,
      workflow.code || '',
      workflow.type || 'leave',
      workflow.requesterId || '',
      workflow.status || 'pending_manager',
      JSON.stringify(workflow)
    );
    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
    return workflow;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function upsertTaskInDb(task) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT OR REPLACE INTO work_tasks (id, code, project_id, assignee_id, status, due_date, data_json) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      task.id,
      task.code || '',
      task.projectId || '',
      task.assigneeId || '',
      task.status || 'todo',
      task.dueDate || '',
      JSON.stringify(task)
    );
    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
    return task;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function upsertPostInDb(post) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT OR REPLACE INTO posts (id, author_id, category, scope, pinned, created_at, data_json) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      post.id,
      post.authorId || '',
      post.category || 'general',
      post.scope || '',
      post.pinned ? 1 : 0,
      post.createdAt || '',
      JSON.stringify(post)
    );
    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
    return post;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}


export function getAiConfigFromDb() {
  const raw = readKv('aiConfig');
  return normalizeAiConfig(raw || {});
}

export function getPublicAiStatusFromDb() {
  const cfg = getAiConfigFromDb();
  return {
    configured: Boolean(cfg.apiKey),
    provider: cfg.provider,
    model: cfg.model,
    maskedKey: maskApiKey(cfg.apiKey),
    hasEnvKey: cfg.hasEnvKey,
    updatedAt: cfg.updatedAt || '',
    updatedBy: cfg.updatedBy || '',
  };
}

export function saveAiConfigInDb({ provider, model, apiKey, clearKey = false, actorName = 'IT Admin' }) {
  const currentRaw = readKv('aiConfig') || {};
  const nextProvider = provider === 'openai' ? 'openai' : 'gemini';
  const defaultModel = nextProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash';
  const nextModel = String(model || '').trim() || defaultModel;

  let nextApiKey = '';
  if (clearKey) {
    nextApiKey = '';
  } else if (typeof apiKey === 'string' && apiKey.trim()) {
    nextApiKey = apiKey.trim();
  } else if (currentRaw.provider === nextProvider && currentRaw.apiKey) {
    // Giữ nguyên key đã lưu nếu admin chỉ cập nhật model trong cùng provider
    nextApiKey = String(currentRaw.apiKey);
  }

  const savedObj = {
    provider: nextProvider,
    model: nextModel,
    apiKey: nextApiKey,
    updatedAt: new Date().toLocaleString('vi-VN'),
    updatedBy: actorName,
  };

  db.exec('BEGIN IMMEDIATE');
  try {
    writeKv('aiConfig', savedObj);
    appendAuditLogInDb({
      id: `audit-ai-${Date.now()}`,
      timestamp: new Date().toLocaleString('vi-VN'),
      actor: actorName,
      action: clearKey ? 'Xóa API Key AI Agent' : `Cập nhật cấu hình AI Agent (${nextProvider}:${nextModel})`,
      target: nextApiKey ? maskApiKey(nextApiKey) : 'Chưa gắn Key',
      severity: 'warning',
    });
    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getPublicAiStatusFromDb();
}

export function syncMeetingsInDb(meetings) {
  const safeList = Array.isArray(meetings) ? meetings : [];
  db.exec('BEGIN IMMEDIATE');
  try {
    writeKv('meetings', safeList);
    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
    return safeList;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function syncRecruitmentInDb({ jobPostings, candidates }) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const nextJobs = Array.isArray(jobPostings) ? jobPostings : readKv('jobPostings') || [];
    const nextCandidates = Array.isArray(candidates) ? candidates : readKv('candidates') || [];
    if (Array.isArray(jobPostings)) writeKv('jobPostings', nextJobs);
    if (Array.isArray(candidates)) writeKv('candidates', nextCandidates);
    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
    return { jobPostings: nextJobs, candidates: nextCandidates };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}


export function getCaConfigFromDb() {
  return normalizeCaConfig(readKv('caConfig') || {});
}

export function getPublicCaStatusFromDb() {
  return toPublicCaStatus(readKv('caConfig') || {});
}

export function saveCaConfigInDb({ provider, accountLabel, apiSecret, clearSecret = false, actorName = 'IT Admin' }) {
  const currentRaw = readKv('caConfig') || {};
  const normalized = normalizeCaConfig({
    provider: provider || currentRaw.provider,
    accountLabel: accountLabel !== undefined ? accountLabel : currentRaw.accountLabel,
    apiSecret: clearSecret
      ? ''
      : typeof apiSecret === 'string' && apiSecret.trim()
        ? apiSecret.trim()
        : currentRaw.provider === provider && currentRaw.apiSecret
          ? currentRaw.apiSecret
          : '',
    updatedAt: new Date().toLocaleString('vi-VN'),
    updatedBy: actorName,
  });

  db.exec('BEGIN IMMEDIATE');
  try {
    writeKv('caConfig', normalized);
    appendAuditLogInDb({
      id: `audit-ca-${Date.now()}`,
      timestamp: new Date().toLocaleString('vi-VN'),
      actor: actorName,
      action: clearSecret ? 'Xóa khóa bí mật Cloud CA (1Sign)' : `Cập nhật cấu hình Cloud CA (${normalized.provider})`,
      target: normalized.accountLabel || normalized.provider,
      severity: 'warning',
    });
    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return getPublicCaStatusFromDb();
}

export function getSignDocumentsFromDb() {
  const raw = readKv('signDocuments');
  return Array.isArray(raw) ? raw : [];
}

export function syncSignDocumentsInDb(signDocuments) {
  const existing = getSignDocumentsFromDb();
  const lockedMap = new Map(existing.filter((d) => d.status === 'completed').map((d) => [d.id, d]));
  const incoming = Array.isArray(signDocuments) ? signDocuments : [];
  // Giữ nguyên tài liệu đã completed/niêm phong nếu client gửi đè bản cũ
  const sanitized = incoming.map((doc) => (lockedMap.has(doc.id) ? lockedMap.get(doc.id) : doc));
  for (const locked of lockedMap.values()) {
    if (!sanitized.some((d) => d.id === locked.id)) {
      sanitized.push(locked);
    }
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    writeKv('signDocuments', sanitized);
    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
    return sanitized;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function saveSignedDocumentAndSyncLinkedInDb(updatedDoc, actorName = 'Người ký') {
  db.exec('BEGIN IMMEDIATE');
  try {
    const docs = getSignDocumentsFromDb();
    const exists = docs.some((d) => d.id === updatedDoc.id);
    const nextDocs = exists ? docs.map((d) => (d.id === updatedDoc.id ? updatedDoc : d)) : [updatedDoc, ...docs];
    writeKv('signDocuments', nextDocs);

    let updatedCrmContracts;
    let updatedHrContracts;
    if (updatedDoc.status === 'completed' && updatedDoc.linkedId) {
      if (updatedDoc.linkedType === 'crm_contract') {
        const crmList = readCollection('crm_contracts');
        updatedCrmContracts = crmList.map((c) =>
          c.id === updatedDoc.linkedId ? { ...c, status: 'Đã ký số & Hiệu lực' } : c
        );
        const found = updatedCrmContracts.find((c) => c.id === updatedDoc.linkedId);
        if (found) {
          db.prepare('INSERT OR REPLACE INTO crm_contracts (id, code, customer_name, status, value, data_json) VALUES (?, ?, ?, ?, ?, ?)').run(
            found.id,
            found.code || '',
            found.customerName || '',
            found.status,
            Number(found.value || 0),
            JSON.stringify(found)
          );
        }
      } else if (updatedDoc.linkedType === 'hr_contract') {
        const hrList = readCollection('hr_contracts');
        updatedHrContracts = hrList.map((c) =>
          c.id === updatedDoc.linkedId ? { ...c, status: 'Đang hiệu lực' } : c
        );
        const found = updatedHrContracts.find((c) => c.id === updatedDoc.linkedId);
        if (found) {
          db.prepare('INSERT OR REPLACE INTO hr_contracts (id, code, employee_id, status, data_json) VALUES (?, ?, ?, ?, ?)').run(
            found.id,
            found.code || '',
            found.employeeId || '',
            found.status,
            JSON.stringify(found)
          );
        }
      }
    }

    appendAuditLogInDb({
      id: `audit-sign-${Date.now()}`,
      timestamp: new Date().toLocaleString('vi-VN'),
      actor: actorName,
      action: updatedDoc.status === 'completed' ? 'Hoàn tất ký số 1Sign & Niêm phong' : updatedDoc.status === 'rejected' ? 'Từ chối ký văn bản 1Sign' : 'Thực hiện ký điện tử 1Sign',
      target: `${updatedDoc.code} — ${updatedDoc.title}`,
      severity: updatedDoc.status === 'rejected' ? 'warning' : 'info',
    });

    writeKv('last_sync_at', new Date().toISOString());
    db.exec('COMMIT');
    return { doc: updatedDoc, signDocuments: nextDocs, crmContracts: updatedCrmContracts, hrContracts: updatedHrContracts };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
