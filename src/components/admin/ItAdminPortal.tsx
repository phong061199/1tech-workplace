import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileCode2,
  FileSignature,
  Globe,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiUrl } from '../../utils/apiClient';
import { Employee, ModuleId } from '../../types';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';

type AdminTab = 'overview' | 'users' | 'departments' | 'moderation' | 'security' | 'database' | 'audit';

const MODULE_LABELS: { id: ModuleId; label: string }[] = [
  { id: 'social', label: 'Mạng nội bộ' },
  { id: 'chat', label: '1Chat' },
  { id: 'work', label: '1Work' },
  { id: 'hrm', label: '1HRM' },
  { id: 'crm', label: '1CRM' },
  { id: 'bi', label: 'Báo cáo BI' },
  { id: 'nocode', label: 'No-code Studio' },
];

const ADMIN_SESSION_KEY = 'oneoffice_it_admin_authed';

export const ItAdminPortal: React.FC = () => {
  const {
    employees,
    posts,
    groups,
    tasks,
    deals,
    channels,
    messages,
    modules,
    auditLogs,
    securityPolicy,
    departmentPermissions,
    addAuditLog,
    addEmployee,
    adminUpdateEmployee,
    updateDepartmentPermission,
    addDepartmentPermission,
    deleteDepartmentPermission,
    updateEmployeeStatus,
    deleteEmployee,
    togglePinPost,
    deletePost,
    deleteChatMessage,
    togglePinChatMessage,
    toggleModuleEnabled,
    updateSecurityPolicy,
    resetDemoData,
    importSystemBackup,
    toastMessage,
    showToast,
    dbStatus,
    syncNowToDb,
    refreshFromDb,
    aiStatus,
    caStatus,
  } = useApp();

  const [dbStats, setDbStats] = useState<{
    engine: string;
    dbPath: string;
    fileSizeKB: number;
    totalRows: number;
    lastSyncAt: string | null;
    tables: { name: string; rows: number }[];
  } | null>(null);
  const [selectedTable, setSelectedTable] = useState<string>('employees');
  const [tableRows, setTableRows] = useState<Record<string, unknown>[]>([]);
  const [loadingDb, setLoadingDb] = useState(false);

  const loadDbInspector = async (tableName = selectedTable) => {
    setLoadingDb(true);
    const token = sessionStorage.getItem('oneoffice_admin_token') || '';
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    try {
      const [statsRes, tblRes] = await Promise.all([
        fetch(apiUrl('/api/db/stats'), { headers }),
        fetch(apiUrl(`/api/db/table/${encodeURIComponent(tableName)}`), { headers }),
      ]);
      if (statsRes.ok) {
        setDbStats(await statsRes.json());
      }
      if (tblRes.ok) {
        const tblData = await tblRes.json();
        setTableRows(Array.isArray(tblData.rows) ? tblData.rows : []);
      }
    } catch {
      showToast('Không thể kết nối API SQLite (kiểm tra server cổng 3001).');
    } finally {
      setLoadingDb(false);
    }
  };

  const [isAuthed, setIsAuthed] = useState<boolean>(() => {
    try {
      return Boolean(sessionStorage.getItem(ADMIN_SESSION_KEY) === '1' && sessionStorage.getItem('oneoffice_admin_token'));
    } catch {
      return false;
    }
  });

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Admin portal state
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [userSearch, setUserSearch] = useState('');
  const [modSubTab, setModSubTab] = useState<'posts' | 'messages'>('posts');
  const [msgSearch, setMsgSearch] = useState('');
  const [logFilter, setLogFilter] = useState<'all' | 'info' | 'warning' | 'critical'>('all');
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showAddDeptModal, setShowAddDeptModal] = useState(false);

  // Add department form
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptModules, setNewDeptModules] = useState<ModuleId[]>(['social', 'chat', 'work']);
  const [newDeptViewAll, setNewDeptViewAll] = useState(false);
  const [newDeptPostOfficial, setNewDeptPostOfficial] = useState(false);
  const [newDeptApprove, setNewDeptApprove] = useState(false);
  const [newDeptPayroll, setNewDeptPayroll] = useState(false);
  const [deptError, setDeptError] = useState('');

  // AI Agent config (server-side protected key)
  const [aiProvider, setAiProvider] = useState<'gemini' | 'openai'>(() => aiStatus?.provider || 'gemini');
  const [aiModel, setAiModel] = useState(() => aiStatus?.model || 'gemini-2.5-flash');
  const [aiKeyInput, setAiKeyInput] = useState('');
  const [aiTesting, setAiTesting] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);
  const [aiTestMsg, setAiTestMsg] = useState<string | null>(null);

  const handleSaveAiConfig = async (clearKey = false) => {
    setAiSaving(true);
    setAiTestMsg(null);
    const token = sessionStorage.getItem('oneoffice_admin_token') || '';
    try {
      const res = await fetch(apiUrl('/api/admin/ai-config'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          provider: aiProvider,
          model: aiModel,
          apiKey: aiKeyInput.trim(),
          clearKey,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; aiStatus?: { maskedKey?: string } };
      if (!res.ok || !json.ok) {
        showToast(json.error || 'Không thể lưu cấu hình AI.');
        return;
      }
      setAiKeyInput('');
      await refreshFromDb();
      showToast(clearKey ? 'Đã xóa API Key AI khỏi máy chủ.' : `Đã lưu cấu hình AI (${json.aiStatus?.maskedKey || 'Đã gắn key'}).`);
    } finally {
      setAiSaving(false);
    }
  };

  const handleTestAiConnection = async () => {
    setAiTesting(true);
    setAiTestMsg(null);
    const token = sessionStorage.getItem('oneoffice_admin_token') || '';
    try {
      const res = await fetch(apiUrl('/api/admin/ai-config/test'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          provider: aiProvider,
          model: aiModel,
          apiKey: aiKeyInput.trim(),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; error?: string; latencyMs?: number };
      if (!res.ok || !json.ok) {
        setAiTestMsg(`✗ Lỗi: ${json.error || 'Kết nối thất bại'}`);
        return;
      }
      setAiTestMsg(`✓ ${json.message} (${json.latencyMs || 0} ms)`);
    } finally {
      setAiTesting(false);
    }
  };

  // Cloud CA config (1Sign)
  const [caProvider, setCaProvider] = useState(() => caStatus?.provider || 'internal_sha256');
  const [caAccountLabel, setCaAccountLabel] = useState(() => caStatus?.accountLabel || '');
  const [caSecretInput, setCaSecretInput] = useState('');
  const [caSaving, setCaSaving] = useState(false);

  const handleSaveCaConfig = async (clearSecret = false) => {
    setCaSaving(true);
    const token = sessionStorage.getItem('oneoffice_admin_token') || '';
    try {
      const res = await fetch(apiUrl('/api/admin/ca-config'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          provider: caProvider,
          accountLabel: caAccountLabel.trim(),
          apiSecret: caSecretInput.trim(),
          clearSecret,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        showToast(json.error || 'Không thể lưu cấu hình Cloud CA.');
        return;
      }
      setCaSecretInput('');
      await refreshFromDb();
      showToast(clearSecret ? 'Đã xóa Secret Cloud CA.' : 'Đã lưu cấu hình Chứng thư số 1Sign.');
    } finally {
      setCaSaving(false);
    }
  };

  // Add user form
  const [uUserId, setUUserId] = useState('');
  const [uName, setUName] = useState('');
  const [uRole, setURole] = useState('');
  const [uDept, setUDept] = useState('Phòng Công nghệ & Sản phẩm');
  const [uBranch, setUBranch] = useState('Trụ sở Hà Nội');
  const [uEmail, setUEmail] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uFormError, setUFormError] = useState('');

  // Inline password edit state
  const [editingPwEmpId, setEditingPwEmpId] = useState<string | null>(null);
  const [newPwDraft, setNewPwDraft] = useState('');
  const [revealedPwIds, setRevealedPwIds] = useState<Record<string, boolean>>({});

  // Edit employee modal state
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editDept, setEditDept] = useState('');
  const [editBranch, setEditBranch] = useState('Trụ sở Hà Nội');
  const [editCustomBranch, setEditCustomBranch] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editStatus, setEditStatus] = useState<Employee['status']>('online');
  const [editIsLocked, setEditIsLocked] = useState(false);
  const [editKudos, setEditKudos] = useState(0);
  const [editBaseSalary, setEditBaseSalary] = useState(0);
  const [editFormError, setEditFormError] = useState('');

  const openEditModal = (emp: Employee) => {
    setEditingEmp(emp);
    setEditName(emp.name);
    setEditRole(emp.role);
    setEditDept(emp.department);
    const standardBranches = ['Trụ sở Hà Nội', 'Chi nhánh TP.HCM', 'Chi nhánh Đà Nẵng', 'Làm việc từ xa (Remote)'];
    if (standardBranches.includes(emp.branch)) {
      setEditBranch(emp.branch);
      setEditCustomBranch('');
    } else {
      setEditBranch('custom');
      setEditCustomBranch(emp.branch || '');
    }
    setEditEmail(emp.email);
    setEditPhone(emp.phone);
    setEditPassword(emp.password || '123456');
    setEditStatus(emp.status);
    setEditIsLocked(Boolean(emp.isLocked));
    setEditKudos(emp.kudosPoints || 0);
    setEditBaseSalary(emp.baseSalary || 0);
    setEditFormError('');
  };

  const handleSaveEditUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmp) return;
    if (!editName.trim()) {
      setEditFormError('Họ và tên không được để trống.');
      return;
    }
    const finalBranch = editBranch === 'custom' ? (editCustomBranch.trim() || 'Trụ sở Hà Nội') : editBranch;
    adminUpdateEmployee(editingEmp.id, {
      name: editName.trim(),
      role: editRole.trim() || editingEmp.role,
      department: editDept || editingEmp.department,
      branch: finalBranch,
      email: editEmail.trim() || editingEmp.email,
      phone: editPhone.trim() || editingEmp.phone,
      password: editPassword.trim() || editingEmp.password,
      status: editStatus,
      isLocked: editIsLocked,
      kudosPoints: Number(editKudos) || 0,
      baseSalary: Number(editBaseSalary) || 0,
    });
    setEditingEmp(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setLoginError('');

    try {
      const res = await fetch(apiUrl('/api/admin/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.ok && data.token) {
        setIsAuthed(true);
        setLoginError('');
        setPassword('');
        try {
          sessionStorage.setItem('oneoffice_admin_token', data.token);
          sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
        } catch {
          // Ignore storage errors
        }
        addAuditLog('ADMIN (IT)', 'Đăng nhập thành công vào IT Admin Console (Đã cấp Token)', '/admin', 'info');
      } else {
        setLoginError(data.error || 'Tài khoản hoặc mật khẩu quản trị IT không chính xác.');
        addAuditLog(
          username.trim() || 'UNKNOWN',
          'Đăng nhập thất bại vào /admin',
          'IT Admin Gate',
          'critical'
        );
      }
    } catch {
      setLoginError('Không thể kết nối đến máy chủ xác thực bảo mật.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = () => {
    addAuditLog('ADMIN (IT)', 'Đăng xuất khỏi IT Admin Console', '/admin', 'info');
    setIsAuthed(false);
    setPassword('');
    try {
      sessionStorage.removeItem('oneoffice_admin_token');
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // Ignore
    }
  };

  const goBackToWorkplace = () => {
    // Clear IT admin session when returning to standard Workplace so regular users cannot re-enter /admin without IT credentials
    setIsAuthed(false);
    setPassword('');
    try {
      sessionStorage.removeItem('oneoffice_admin_token');
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // Ignore
    }
    window.history.pushState({}, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const storageSizeKB = useMemo(() => {
    try {
      const raw = localStorage.getItem('oneoffice_clone_state_v2') || '';
      return (new Blob([raw]).size / 1024).toFixed(1);
    } catch {
      return '0.0';
    }
  }, [employees, posts, tasks, deals, messages, auditLogs]);

  const filteredEmployees = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.id.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
    );
  }, [employees, userSearch]);

  const userIdValidation = useMemo(() => {
    const raw = uUserId.trim();
    if (!raw) return { state: 'empty', message: '' };
    if (!/^[a-zA-Z0-9._-]+$/.test(raw)) {
      return {
        state: 'invalid',
        message: 'ID chỉ được chứa chữ cái, số, dấu gạch ngang (-), gạch dưới (_) hoặc dấu chấm (.). Không chứa khoảng trắng.',
      };
    }
    const clean = raw.toLowerCase();
    const existing = employees.find(
      (e) =>
        (e.id && e.id.toLowerCase() === clean) ||
        (e.code && e.code.toLowerCase() === clean) ||
        (e.handle && e.handle.toLowerCase() === clean)
    );
    if (existing) {
      return {
        state: 'duplicate',
        message: `ID "${raw}" ĐÃ TỒN TẠI (trùng với: ${existing.name} — Mã NV: ${existing.code || existing.id}). ID user không được trùng nhau!`,
      };
    }
    return {
      state: 'valid',
      message: `✓ ID "${raw}" hợp lệ và khả dụng (không bị trùng lặp).`,
    };
  }, [uUserId, employees]);

  const handleAutoSuggestId = () => {
    const maxNum = employees.reduce((max, e) => {
      const m = /^NV(\d+)$/i.exec(e.code || e.id || '');
      return m ? Math.max(max, Number(m[1])) : max;
    }, 50);
    let nextNum = maxNum + 1;
    let candidate = `NV${String(nextNum).padStart(3, '0')}`;
    while (
      employees.some(
        (e) =>
          (e.id && e.id.toLowerCase() === candidate.toLowerCase()) ||
          (e.code && e.code.toLowerCase() === candidate.toLowerCase()) ||
          (e.handle && e.handle.toLowerCase() === candidate.toLowerCase())
      )
    ) {
      nextNum++;
      candidate = `NV${String(nextNum).padStart(3, '0')}`;
    }
    setUUserId(candidate);
    setUFormError('');
  };

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return auditLogs;
    return auditLogs.filter((l) => l.severity === logFilter);
  }, [auditLogs, logFilter]);

  const handleExportBackup = () => {
    try {
      const raw = localStorage.getItem('oneoffice_clone_state_v2') || '{}';
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `1tech-it-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      addAuditLog('ADMIN (IT)', 'Xuất bản sao lưu toàn hệ thống (JSON)', 'System Snapshot', 'info');
      showToast('Đã tải xuống tệp sao lưu dữ liệu hệ thống!');
    } catch {
      showToast('Không thể xuất bản sao lưu.');
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importSystemBackup(String(reader.result || ''));
      if (!ok) showToast('Tệp sao lưu JSON không hợp lệ.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    setUFormError('');
    const rawId = uUserId.trim();
    if (!rawId) {
      setUFormError('Vui lòng nhập ID User định danh cho nhân viên.');
      return;
    }
    if (userIdValidation.state === 'duplicate' || userIdValidation.state === 'invalid') {
      setUFormError(userIdValidation.message);
      return;
    }
    if (!uName.trim()) {
      setUFormError('Vui lòng nhập họ và tên nhân viên.');
      return;
    }
    if (!uEmail.trim()) {
      setUFormError('Vui lòng nhập email công ty.');
      return;
    }

    const minPassLen = securityPolicy.passwordMinLength || 8;
    if (uPassword.trim() && uPassword.trim().length < minPassLen) {
      setUFormError(`Mật khẩu quá ngắn: Chính sách bảo mật yêu cầu tối thiểu ${minPassLen} ký tự.`);
      return;
    }

    const res = addEmployee({
      userId: rawId,
      name: uName,
      role: uRole || 'Chuyên viên',
      department: uDept,
      branch: uBranch,
      email: uEmail,
      phone: uPhone,
      password: uPassword.trim() || '12345678'.slice(0, minPassLen).padEnd(minPassLen, '0'),
    });

    if (!res.ok) {
      setUFormError(res.error || 'Không thể tạo nhân sự mới.');
      return;
    }

    setUUserId('');
    setUName('');
    setURole('');
    setUEmail('');
    setUPhone('');
    setUPassword('');
    setUFormError('');
    setShowAddUserModal(false);
  };

  const handleSaveEmpPassword = (empId: string) => {
    const trimmed = newPwDraft.trim();
    const minPassLen = securityPolicy.passwordMinLength || 8;
    if (!trimmed || trimmed.length < minPassLen) {
      showToast(`Mật khẩu phải có tối thiểu ${minPassLen} ký tự theo chính sách bảo mật.`);
      return;
    }
    adminUpdateEmployee(empId, { password: trimmed });
    setEditingPwEmpId(null);
    setNewPwDraft('');
  };

  const adminNavItems: { id: AdminTab; label: string; shortLabel: string; icon: React.FC<{ className?: string }>; badge?: string | number }[] = [
    { id: 'overview', label: 'Hạ tầng & Giám sát', shortLabel: 'Tổng quan', icon: Server },
    { id: 'users', label: 'Tài khoản & Mật khẩu IAM', shortLabel: 'Nhân sự', icon: Users, badge: employees.length },
    { id: 'departments', label: 'Phân quyền Bộ phận', shortLabel: 'Bộ phận', icon: Building2, badge: departmentPermissions.length },
    { id: 'moderation', label: 'Kiểm duyệt ESN & 1Chat', shortLabel: 'Kiểm duyệt', icon: FileCode2, badge: posts.length + messages.length },
    { id: 'security', label: 'Bảo mật & Cấu hình', shortLabel: 'Bảo mật', icon: ShieldCheck },
    { id: 'database', label: 'Cơ sở dữ liệu SQLite', shortLabel: 'SQLite DB', icon: Table2, badge: dbStatus.connected ? 'ON' : 'OFF' },
    { id: 'audit', label: 'Sao lưu & Audit Logs', shortLabel: 'Sao lưu', icon: Database, badge: auditLogs.length },
  ];

  // ==================== LOGIN GATE (SYNCED WITH 1TECH WORKPLACE) ====================
  if (!isAuthed) {
    return (
      <div className="min-h-[100dvh] w-full overflow-y-auto bg-gradient-to-br from-slate-50 via-blue-50/40 to-emerald-50/40 flex flex-col items-center justify-start sm:justify-center p-3 sm:p-4 py-4 sm:py-8 gap-3 sm:gap-5">
        <div className="flex items-center gap-2.5 shrink-0 pt-2 sm:pt-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-600 to-blue-600 text-white font-black text-base flex items-center justify-center shadow-sm">
            1T
          </div>
          <div>
            <div className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
              1Tech <span className="text-emerald-600">Workplace</span>
            </div>
            <div className="text-[11px] sm:text-xs text-slate-500">Cổng Quản trị Hệ thống & Bảo mật IT</div>
          </div>
        </div>

        <div className="font-admin-inter w-full max-w-sm sm:max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden my-auto sm:my-0">
          <div className="px-4 sm:px-6 py-3.5 sm:py-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-blue-50/50 flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                Đăng nhập Quản trị IT
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                Quản lý nhân sự, phân quyền bộ phận, kiểm duyệt & SQLite DB
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="p-4 sm:p-6 space-y-3.5 sm:space-y-4">
            {loginError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <div>
              <label htmlFor="it-admin-user" className="block text-xs font-bold text-slate-700 mb-1.5">
                Tài khoản Quản trị (Username)
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                <input
                  id="it-admin-user"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Nhập tài khoản IT Admin..."
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-slate-50/60 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="it-admin-pass" className="block text-xs font-bold text-slate-700 mb-1.5">
                Mật khẩu bảo mật (Password)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                <input
                  id="it-admin-pass"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu..."
                  className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl bg-slate-50/60 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                  aria-label="Hiện/Ẩn mật khẩu"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold tracking-wide shadow-xs transition-colors"
            >
              Đăng nhập Hệ thống Quản trị IT
            </button>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end text-[11px] text-slate-500">
              <button
                type="button"
                onClick={goBackToWorkplace}
                className="text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 font-bold"
              >
                <ArrowLeft className="w-3 h-3" /> Về 1Tech Workplace
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ==================== AUTHENTICATED IT CONSOLE (UNIFIED WITH 1TECH WORKPLACE) ====================
  return (
    <div className="font-admin-inter min-h-screen bg-[#F4F6F9] flex flex-col">
      {/* Unified Light Sticky Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="h-14 sm:h-16 px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand Logo matching AppShell */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="flex items-center gap-2 text-left"
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-600 to-blue-600 text-white font-black text-sm sm:text-base flex items-center justify-center shadow-xs">
                1T
              </div>
              <div className="leading-tight">
                <div className="text-sm font-extrabold tracking-tight text-slate-900 flex items-center gap-1.5">
                  <span>
                    1Tech <span className="text-emerald-600">Workplace</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-extrabold">
                    Admin IT
                  </span>
                </div>
                <div className="hidden sm:block text-[10px] font-semibold text-slate-400">
                  Công ty CP Giải pháp Số 1Tech • Phiên ROOT IT
                </div>
              </div>
            </button>
          </div>

          {/* Desktop Global Admin Search */}
          <div className="hidden md:block flex-1 max-w-lg mx-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => {
                setUserSearch(e.target.value);
                if (e.target.value.trim() && activeTab !== 'users') {
                  setActiveTab('users');
                }
              }}
              placeholder="Tìm nhân sự (tên, mã NV, email, bộ phận)..."
              className="w-full pl-10 pr-4 py-2 text-xs rounded-full bg-slate-100/90 border border-transparent focus:bg-white focus:border-blue-500 outline-none transition-all"
            />
          </div>

          {/* Right Controls matching AppShell */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('database');
                loadDbInspector(selectedTable);
              }}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                dbStatus.connected
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
              }`}
              title="Kiểm tra kết nối SQLite"
            >
              <Database className="w-3.5 h-3.5" />
              SQLite {dbStatus.connected ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={goBackToWorkplace}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-bold text-blue-700 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mở Web 1Tech</span>
              <span className="sm:hidden">Web</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Đăng xuất IT</span>
            </button>
          </div>
        </div>

        {/* Mobile Full-Width Search */}
        <div className="md:hidden px-3 pb-2.5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-6 top-2.5" />
          <input
            type="text"
            value={userSearch}
            onChange={(e) => {
              setUserSearch(e.target.value);
              if (e.target.value.trim() && activeTab !== 'users') {
                setActiveTab('users');
              }
            }}
            placeholder="Tìm nhân sự (tên, mã NV, email, bộ phận)..."
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-full bg-slate-100/90 border border-transparent focus:bg-white focus:border-blue-500 outline-none"
          />
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Desktop Left Navigation Rail matching AppShell */}
        <nav
          aria-label="Phân hệ Quản trị IT"
          className="hidden md:flex flex-col w-24 bg-white border-r border-slate-200 py-3 px-2 gap-1.5 shrink-0 sticky top-16 h-[calc(100vh-64px)] overflow-y-auto"
        >
          {adminNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id === 'database') {
                    loadDbInspector(selectedTable);
                  }
                }}
                className={`relative flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl text-[10px] font-bold transition-all ${
                  active
                    ? 'bg-gradient-to-b from-blue-600 to-blue-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
                title={item.label}
              >
                <Icon className="w-5 h-5" />
                <span className="text-center leading-tight">{item.shortLabel}</span>
                {item.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[9px] font-extrabold ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Main Content */}
        <main className="flex-1 p-3 sm:p-5 pb-24 md:pb-6 space-y-5 min-w-0 max-w-[1440px] w-full mx-auto overflow-x-hidden">
          {/* TAB 1: INFRASTRUCTURE OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="text-xs font-bold text-slate-500 flex items-center justify-between">
                    <span>Tổng Tài khoản Hoạt động</span>
                    <Users className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-2">{employees.length}</div>
                  <div className="text-[11px] text-emerald-600 font-bold mt-1">
                    {employees.filter((e) => e.status === 'online').length} đang trực tuyến
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="text-xs font-bold text-slate-500 flex items-center justify-between">
                    <span>Bản ghi Dữ liệu (All-in-One)</span>
                    <Database className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-2">
                    {posts.length + groups.length + tasks.length + deals.length + messages.length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {posts.length} bài viết • {tasks.length} tasks • {messages.length} tin nhắn
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="text-xs font-bold text-slate-500 flex items-center justify-between">
                    <span>Dung lượng Kho Lưu trữ</span>
                    <HardDrive className="w-4 h-4 text-purple-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-2">{storageSizeKB} KB</div>
                  <div className="text-[11px] text-slate-500 mt-1">Đồng bộ LocalStorage Engine</div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="text-xs font-bold text-slate-500 flex items-center justify-between">
                    <span>Trạng thái Bảo mật</span>
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-700 mt-2">
                    {securityPolicy.maintenanceMode ? 'BẢO TRÌ' : 'AN TOÀN'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    2FA: {securityPolicy.require2FA ? 'Đang bật' : 'Đang tắt'} • Session {securityPolicy.sessionTimeoutMinutes}p
                  </div>
                </div>
              </div>

              {/* Service Health Matrix */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  Giám sát Trạng thái Dịch vụ (Microservices Health)
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[
                    { name: 'ESN Social Feed Service', latency: '14ms', uptime: '99.98%' },
                    { name: '1Chat Realtime Gateway', latency: '9ms', uptime: '99.99%' },
                    { name: '1Work & 1BPA Workflow Engine', latency: '21ms', uptime: '99.95%' },
                    { name: '1HRM Biometric & GPS Sync', latency: '18ms', uptime: '99.97%' },
                    { name: '1CRM Pipeline & Ledger', latency: '16ms', uptime: '99.96%' },
                    { name: 'SSO & Audit Security Gate', latency: '11ms', uptime: '100.0%' },
                  ].map((svc) => (
                    <div key={svc.name} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-slate-800">{svc.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Latency: {svc.latency} • Uptime: {svc.uptime}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-extrabold">
                        <CheckCircle2 className="w-3 h-3" /> Healthy
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: IAM USER MANAGEMENT */}
          {activeTab === 'users' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">Quản lý Tài khoản Nhân sự (IAM)</h2>
                  <p className="text-xs text-slate-500">
                    Cấp phát tài khoản mới, điều chỉnh trạng thái phiên hoặc thu hồi quyền truy cập ngay lập tức
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Tìm mã NV, tên, email..."
                      className="pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 outline-none focus:border-blue-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddUserModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                  >
                    <UserPlus className="w-4 h-4" />
                    Cấp tài khoản mới
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                      <th className="py-3 px-4">Mã NV / ID User</th>
                      <th className="py-3 px-4">Nhân sự & Email</th>
                      <th className="py-3 px-4">Phòng ban (Phân quyền)</th>
                      <th className="py-3 px-4">Mật khẩu riêng</th>
                      <th className="py-3 px-4">Trạng thái & Khóa</th>
                      <th className="py-3 px-4 text-right">Thao tác IT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEmployees.map((emp) => {
                      const isEditingPw = editingPwEmpId === emp.id;
                      const isRevealed = Boolean(revealedPwIds[emp.id]);
                      return (
                        <tr key={emp.id} className={`hover:bg-slate-50/70 ${emp.isLocked ? 'bg-rose-50/40' : ''}`}>
                          <td className="py-3 px-4">
                            <div className="font-extrabold text-blue-600">{emp.code}</div>
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5">ID: {emp.id}</div>
                            {emp.isLocked && (
                              <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-extrabold">
                                <Lock className="w-2.5 h-2.5" /> ĐÃ KHÓA
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <Avatar employee={emp} size="sm" />
                              <div>
                                <div className="font-bold text-slate-900">{emp.name}</div>
                                <div className="text-[11px] text-slate-500">
                                  {emp.email} • @{emp.handle}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`Phòng ban của ${emp.name}`}
                              value={emp.department}
                              onChange={(e) => adminUpdateEmployee(emp.id, { department: e.target.value })}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800 max-w-[210px]"
                            >
                              {departmentPermissions.map((d) => (
                                <option key={d.department} value={d.department}>
                                  {d.department}
                                </option>
                              ))}
                            </select>
                            <div className="text-[11px] text-slate-400 mt-1">
                              {emp.role} • {emp.branch}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {isEditingPw ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={newPwDraft}
                                  onChange={(e) => setNewPwDraft(e.target.value)}
                                  placeholder="Mật khẩu mới..."
                                  className="w-28 px-2 py-1 rounded-lg border border-blue-400 text-xs font-mono outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveEmpPassword(emp.id)}
                                  className="px-2 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold hover:bg-blue-700"
                                >
                                  Lưu
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPwEmpId(null);
                                    setNewPwDraft('');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                  {isRevealed ? emp.password || '123456' : '••••••••'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedPwIds((prev) => ({ ...prev, [emp.id]: !prev[emp.id] }))
                                  }
                                  className="p-1 rounded hover:bg-slate-100 text-slate-500"
                                  title={isRevealed ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                >
                                  {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPwEmpId(emp.id);
                                    setNewPwDraft(emp.password || '');
                                  }}
                                  className="px-2 py-0.5 rounded-lg border border-slate-200 hover:bg-blue-50 text-blue-700 text-[11px] font-bold"
                                >
                                  Đặt MK
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <select
                                value={emp.status}
                                onChange={(e) => updateEmployeeStatus(emp.id, e.target.value as Employee['status'])}
                                className="px-2 py-1 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
                              >
                                <option value="online">Online</option>
                                <option value="busy">Busy</option>
                                <option value="away">Away</option>
                                <option value="offline">Offline</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => adminUpdateEmployee(emp.id, { isLocked: !emp.isLocked })}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                                  emp.isLocked
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                    : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                                }`}
                                title={emp.isLocked ? 'Mở khóa tài khoản' : 'Khóa đăng nhập tài khoản'}
                              >
                                {emp.isLocked ? (
                                  <>
                                    <Unlock className="w-3 h-3" /> Mở khóa
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3 h-3" /> Khóa
                                  </>
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(emp)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold transition-colors"
                                title={`Sửa thông tin hồ sơ & cơ sở của ${emp.name}`}
                              >
                                <Edit3 className="w-3 h-3" />
                                Sửa
                              </button>
                              <button
                                type="button"
                                disabled={employees.length <= 1}
                                onClick={() => deleteEmployee(emp.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-40 font-bold transition-colors"
                                title="Thu hồi tài khoản"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Thu hồi
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2B: DEPARTMENT PERMISSIONS (RBAC) */}
          {activeTab === 'departments' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-600" />
                    Ma trận Phân quyền theo Bộ phận (Department RBAC)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Giới hạn phân hệ và quyền thao tác dữ liệu cho từng phòng ban. Thay đổi áp dụng ngay cho toàn bộ nhân sự thuộc phòng ban đó.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDeptError('');
                    setShowAddDeptModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  <Plus className="w-4 h-4" />
                  Tạo bộ phận mới
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {departmentPermissions.map((perm) => {
                  const memberCount = employees.filter((e) => e.department === perm.department).length;
                  return (
                    <div
                      key={perm.department}
                      className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                        <div>
                          <h3 className="text-sm font-extrabold text-slate-900">{perm.department}</h3>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {memberCount} nhân sự • Cho phép {perm.allowedModules.length}/{MODULE_LABELS.length} phân hệ
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                              perm.canViewAllDepartments
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {perm.canViewAllDepartments ? 'Toàn quyền liên phòng ban' : 'Giới hạn nội bộ phòng'}
                          </span>
                          {memberCount === 0 && (
                            <button
                              type="button"
                              onClick={() => deleteDepartmentPermission(perm.department)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                              title="Xóa bộ phận trống"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs font-bold text-slate-700 mb-2">
                          Phân hệ được phép truy cập:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {MODULE_LABELS.map((mod) => {
                            const allowed = perm.allowedModules.includes(mod.id);
                            return (
                              <button
                                key={mod.id}
                                type="button"
                                onClick={() => {
                                  const next = allowed
                                    ? perm.allowedModules.filter((m) => m !== mod.id)
                                    : [...perm.allowedModules, mod.id];
                                  updateDepartmentPermission(perm.department, { allowedModules: next });
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                                  allowed
                                    ? 'bg-blue-600 border-blue-600 text-white shadow-2xs'
                                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                                }`}
                              >
                                {allowed ? '✓ ' : '+ '}
                                {mod.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        {[
                          {
                            key: 'canViewAllDepartments' as const,
                            label: 'Xem dữ liệu, bảng tin & kênh chat liên phòng ban',
                            value: perm.canViewAllDepartments,
                          },
                          {
                            key: 'canPostOfficial' as const,
                            label: 'Đăng Thông báo Chính thức toàn công ty',
                            value: perm.canPostOfficial,
                          },
                          {
                            key: 'canApproveWorkflow' as const,
                            label: 'Phê duyệt & Ký số Quy trình 1BPA',
                            value: perm.canApproveWorkflow,
                          },
                          {
                            key: 'canViewAllPayroll' as const,
                            label: 'Xem Bảng lương Toàn công ty (1HRM)',
                            value: perm.canViewAllPayroll,
                          },
                        ].map((flag) => (
                          <div
                            key={flag.key}
                            className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80"
                          >
                            <span className="text-xs font-semibold text-slate-700">{flag.label}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateDepartmentPermission(perm.department, { [flag.key]: !flag.value })
                              }
                              className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                flag.value ? 'bg-blue-600 justify-end' : 'bg-slate-300 justify-start'
                              }`}
                            >
                              <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: CONTENT & 1CHAT MESSAGE MODERATION */}
          {activeTab === 'moderation' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">Kiểm duyệt Bài viết (ESN) & Tin nhắn 1Chat</h2>
                  <p className="text-xs text-slate-500">
                    Quản trị viên IT có thể ghim, bỏ ghim hoặc gỡ bỏ bài viết & tin nhắn vi phạm quy định nội bộ
                  </p>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setModSubTab('posts')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      modSubTab === 'posts' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    Bài viết ESN ({posts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setModSubTab('messages')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      modSubTab === 'messages' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Tin nhắn 1Chat ({messages.length})
                  </button>
                </div>
              </div>

              {modSubTab === 'posts' ? (
                <div className="divide-y divide-slate-100">
                  {posts.map((post) => {
                    const author = employees.find((e) => e.id === post.authorId);
                    return (
                      <div key={post.id} className="p-4 flex flex-wrap items-start justify-between gap-4 hover:bg-slate-50/70">
                        <div className="space-y-1 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-extrabold text-slate-900">{author?.name || post.authorId}</span>
                            <span className="text-slate-400">• {post.createdAt}</span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                              {post.scope}
                            </span>
                            {post.isOfficial && (
                              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-bold">
                                Thông báo chính thức
                              </span>
                            )}
                            {post.pinned && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                                Đang ghim
                              </span>
                            )}
                          </div>
                          {post.title && <div className="text-xs font-bold text-slate-800">{post.title}</div>}
                          <p className="text-xs text-slate-600 line-clamp-2">{post.content}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => togglePinPost(post.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-amber-50 text-xs font-bold text-slate-700"
                          >
                            <Pin className="w-3.5 h-3.5 text-amber-500" />
                            {post.pinned ? 'Bỏ ghim' : 'Ghim'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePost(post.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Gỡ bài
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div>
                  <div className="p-3 bg-slate-50 border-b border-slate-100">
                    <div className="relative max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                      <input
                        type="text"
                        value={msgSearch}
                        onChange={(e) => setMsgSearch(e.target.value)}
                        placeholder="Tìm theo nội dung tin nhắn, người gửi, tên kênh..."
                        className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                    {messages
                      .filter((m) => {
                        const q = msgSearch.trim().toLowerCase();
                        if (!q) return true;
                        const sender = employees.find((e) => e.id === m.senderId);
                        const ch = channels.find((c) => c.id === m.channelId);
                        return (
                          m.content.toLowerCase().includes(q) ||
                          (sender?.name || '').toLowerCase().includes(q) ||
                          (sender?.email || '').toLowerCase().includes(q) ||
                          (ch?.name || '').toLowerCase().includes(q)
                        );
                      })
                      .slice()
                      .reverse()
                      .map((m) => {
                        const sender = employees.find((e) => e.id === m.senderId);
                        const ch = channels.find((c) => c.id === m.channelId);
                        const chLabel =
                          ch?.type === 'dm'
                            ? `1-1: ${ch.participantIds
                                .map((pid) => employees.find((e) => e.id === pid)?.name || pid)
                                .join(' ↔ ')}`
                            : `# ${ch?.name || m.channelId}`;
                        return (
                          <div
                            key={m.id}
                            className="p-4 flex flex-wrap items-start justify-between gap-3 hover:bg-slate-50/70"
                          >
                            <div className="space-y-1 max-w-2xl min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-extrabold text-slate-900">
                                  {sender?.name || m.senderId}
                                </span>
                                <span className="text-[11px] text-slate-400">({sender?.email || 'N/A'})</span>
                                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-bold">
                                  {chLabel}
                                </span>
                                <span className="text-[11px] text-slate-400">• {m.createdAt}</span>
                                {m.isPinned && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                    Đang ghim
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-700 break-words">{m.content}</p>
                              {m.attachment && (
                                <div className="text-[11px] text-blue-600 font-semibold">
                                  Đính kèm: {m.attachment.name} ({m.attachment.size})
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => togglePinChatMessage(m.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-amber-50 text-xs font-bold text-slate-700"
                              >
                                <Pin className="w-3.5 h-3.5 text-amber-500" />
                                {m.isPinned ? 'Bỏ ghim' : 'Ghim'}
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteChatMessage(m.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Xóa tin nhắn
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SECURITY POLICIES & MODULES */}
          {activeTab === 'security' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    Chính sách Bảo mật Hệ thống
                  </h2>
                  <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                    Security IAM
                  </span>
                </div>

                {[
                  {
                    key: 'require2FA' as const,
                    title: 'Bắt buộc xác thực 2 lớp (2FA / OTP)',
                    desc: 'Yêu cầu mã xác thực khi đăng nhập từ thiết bị lạ',
                    value: securityPolicy.require2FA,
                  },
                  {
                    key: 'ipWhitelistEnabled' as const,
                    title: 'Giới hạn dải IP văn phòng (IP Whitelist)',
                    desc: 'Chỉ cho phép truy cập từ IP VPN hoặc mạng nội bộ công ty',
                    value: securityPolicy.ipWhitelistEnabled,
                  },
                  {
                    key: 'maintenanceMode' as const,
                    title: 'Chế độ Bảo trì Hệ thống (Maintenance Mode)',
                    desc: 'Đánh dấu trạng thái bảo trì trên bảng giám sát IT',
                    value: securityPolicy.maintenanceMode,
                  },
                ].map((item) => (
                  <div key={item.key} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-slate-900">{item.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.desc}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateSecurityPolicy({ [item.key]: !item.value })}
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer ${
                          item.value ? 'bg-blue-600 justify-end' : 'bg-slate-300 justify-start'
                        }`}
                        title={item.value ? 'Bấm để tắt' : 'Bấm để bật'}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                      </button>
                    </div>

                    {/* LIVE INTERACTIVE STATUS DETAILS */}
                    {item.key === 'require2FA' && (
                      <div className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1.5 ${
                        item.value
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 font-bold'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}>
                        {item.value ? (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Đang kích hoạt: Bắt buộc nhập mã OTP 6 số xác thực khi đăng nhập</span>
                          </>
                        ) : (
                          <span>Đang tắt: Nhân viên đăng nhập 1 bước trực tiếp bằng mật khẩu</span>
                        )}
                      </div>
                    )}

                    {item.key === 'ipWhitelistEnabled' && (
                      <div className="space-y-1.5">
                        <div className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium flex items-center justify-between ${
                          item.value
                            ? 'bg-blue-50 text-blue-700 border-blue-200 font-bold'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}>
                          <span>
                            {item.value
                              ? 'Đang áp dụng IP Whitelist: Chỉ IP LAN & VPN được cấp phép'
                              : 'Đang tắt: Cho phép truy cập từ mọi địa chỉ IP'}
                          </span>
                          {item.value && (
                            <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-mono">
                              6 dải mạng an toàn
                            </span>
                          )}
                        </div>
                        {item.value && (
                          <div className="p-2.5 bg-white border border-slate-200 rounded-xl space-y-2 text-[11px]">
                            <div className="text-slate-600 font-semibold">Dải mạng nội bộ đang cho phép:</div>
                            <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                              {['127.0.0.1 (Localhost)', '10.0.0.0/8 (LAN IT)', '192.168.0.0/16 (Wi-Fi Cty)', '172.16.0.0/12 (VPN)', '100.64.0.0/10 (Tailscale)', '2office.dpdns.org (Tunnel)'].map((ip) => (
                                <span key={ip} className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                                  {ip}
                                </span>
                              ))}
                            </div>
                            <div className="pt-1 border-t border-slate-100 flex items-center justify-between">
                              <span className="text-slate-500">Mô phỏng truy cập từ IP lạ ngoài công ty:</span>
                              <button
                                type="button"
                                onClick={() => updateSecurityPolicy({ simulateBlockedIp: !securityPolicy.simulateBlockedIp })}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                                  securityPolicy.simulateBlockedIp
                                    ? 'bg-rose-600 text-white shadow-2xs'
                                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                                }`}
                              >
                                {securityPolicy.simulateBlockedIp ? 'Đang bật chặn thử nghiệm' : 'Bật chặn thử nghiệm'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {item.key === 'maintenanceMode' && (
                      <div className={`text-[11px] px-2.5 py-1.5 rounded-lg border font-medium flex items-center justify-between ${
                        item.value
                          ? 'bg-rose-50 text-rose-700 border-rose-200 font-bold'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}>
                        <div className="flex items-center gap-1.5">
                          {item.value ? <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0 animate-pulse" /> : null}
                          <span>
                            {item.value
                              ? 'Hệ thống đang bảo trì: Chỉ IT Admin mới có quyền truy cập & ghi dữ liệu'
                              : 'Hệ thống đang vận hành bình thường'}
                          </span>
                        </div>
                        {item.value && (
                          <button
                            type="button"
                            onClick={() => updateSecurityPolicy({ maintenanceMode: false })}
                            className="px-2 py-0.5 bg-rose-600 text-white rounded text-[10px] font-extrabold hover:bg-rose-700 transition-colors cursor-pointer"
                          >
                            Tắt bảo trì
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Độ dài mật khẩu tối thiểu</label>
                    <select
                      value={securityPolicy.passwordMinLength}
                      onChange={(e) => updateSecurityPolicy({ passwordMinLength: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-semibold cursor-pointer"
                    >
                      <option value={6}>6 ký tự</option>
                      <option value={8}>8 ký tự (Khuyến nghị)</option>
                      <option value={10}>10 ký tự (Nâng cao)</option>
                      <option value={12}>12 ký tự (Enterprise)</option>
                    </select>
                    <p className="text-[10px] text-slate-500 mt-1">
                      Áp dụng khi cấp tài khoản mới hoặc đổi mật khẩu ({securityPolicy.passwordMinLength} ký tự)
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Hết phiên tự động (phút)</label>
                    <select
                      value={securityPolicy.sessionTimeoutMinutes}
                      onChange={(e) => updateSecurityPolicy({ sessionTimeoutMinutes: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-semibold cursor-pointer"
                    >
                      <option value={1}>1 phút (Thử nghiệm nhanh)</option>
                      <option value={30}>30 phút</option>
                      <option value={60}>60 phút (Khuyến nghị)</option>
                      <option value={120}>120 phút</option>
                    </select>
                    <p className="text-[10px] text-slate-500 mt-1">
                      Tự động đăng xuất sau {securityPolicy.sessionTimeoutMinutes} phút không có tương tác
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-violet-600" />
                      Cấu hình AI Agent Server-side (1AI Meeting &amp; 1AI Talent)
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Khóa Gemini / OpenAI lưu bảo mật hoàn toàn phía SQLite Backend, không bao giờ gửi key thô về trình duyệt nhân viên.
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      aiStatus?.configured
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {aiStatus?.configured
                      ? `Đang bật: ${aiStatus.provider.toUpperCase()} (${aiStatus.maskedKey || 'ENV'})`
                      : 'Chưa gắn API Key'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nhà cung cấp AI</label>
                    <select
                      value={aiProvider}
                      onChange={(e) => {
                        const nextP = e.target.value === 'openai' ? 'openai' : 'gemini';
                        setAiProvider(nextP);
                        setAiModel(nextP === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash');
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                    >
                      <option value="gemini">Google Gemini (Khuyến nghị)</option>
                      <option value="openai">OpenAI (ChatGPT / Whisper)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Model xử lý</label>
                    <select
                      value={aiModel}
                      onChange={(e) => setAiModel(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                    >
                      {aiProvider === 'gemini' ? (
                        <>
                          <option value="gemini-2.5-flash">gemini-2.5-flash (Nhanh &amp; Tiết kiệm)</option>
                          <option value="gemini-2.5-pro">gemini-2.5-pro (Chuyên sâu)</option>
                          <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                        </>
                      ) : (
                        <>
                          <option value="gpt-4o-mini">gpt-4o-mini (Nhanh &amp; Tiết kiệm)</option>
                          <option value="gpt-4o">gpt-4o (Chuyên sâu)</option>
                        </>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      API Key mới {aiStatus?.maskedKey ? `(Hiện tại: ${aiStatus.maskedKey})` : ''}
                    </label>
                    <input
                      type="password"
                      value={aiKeyInput}
                      onChange={(e) => setAiKeyInput(e.target.value)}
                      placeholder={aiStatus?.configured ? 'Để trống nếu giữ nguyên key cũ...' : 'Dán API Key Gemini / OpenAI...'}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                </div>

                {aiTestMsg && (
                  <div
                    className={`px-3 py-2 rounded-xl text-xs font-bold border ${
                      aiTestMsg.startsWith('✓')
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {aiTestMsg}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-slate-500">
                    {aiStatus?.updatedAt ? `Cập nhật lần cuối: ${aiStatus.updatedAt} bởi ${aiStatus.updatedBy || 'IT Admin'}` : 'Hỗ trợ cả biến môi trường GEMINI_API_KEY / OPENAI_API_KEY.'}
                  </div>
                  <div className="flex items-center gap-2">
                    {aiStatus?.configured && (
                      <button
                        type="button"
                        disabled={aiSaving}
                        onClick={() => handleSaveAiConfig(true)}
                        className="px-3 py-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold"
                      >
                        Xóa Key
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={aiTesting}
                      onClick={handleTestAiConnection}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold"
                    >
                      {aiTesting ? 'Đang kiểm tra...' : 'Kiểm tra kết nối AI'}
                    </button>
                    <button
                      type="button"
                      disabled={aiSaving}
                      onClick={() => handleSaveAiConfig(false)}
                      className="px-4 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shadow-xs"
                    >
                      {aiSaving ? 'Đang lưu...' : 'Lưu cấu hình AI'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <FileSignature className="w-4 h-4 text-emerald-600" />
                      Cấu hình Ký số Cloud CA (1Sign)
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Chế độ mặc định dùng Niêm phong SHA-256 HMAC + OTP nội bộ; có thể gắn thêm tài khoản Cloud CA doanh nghiệp.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold border bg-emerald-50 text-emerald-700 border-emerald-200">
                    {caStatus?.provider === 'internal_sha256'
                      ? 'SHA-256 HMAC Nội bộ'
                      : `${caStatus?.provider?.toUpperCase()} (${caStatus?.maskedSecret || 'Chưa gắn secret'})`}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nhà cung cấp Ký số</label>
                    <select
                      value={caProvider}
                      onChange={(e) => setCaProvider(e.target.value as typeof caProvider)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                    >
                      <option value="internal_sha256">Nội bộ 1Sign (SHA-256 HMAC + OTP)</option>
                      <option value="vnpt_smartca">VNPT SmartCA</option>
                      <option value="viettel_mysign">Viettel MySign</option>
                      <option value="bkav_ca">BKAV CA</option>
                      <option value="fpt_ca">FPT CA</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Tên tổ chức / Mã số thuế CA</label>
                    <input
                      type="text"
                      value={caAccountLabel}
                      onChange={(e) => setCaAccountLabel(e.target.value)}
                      placeholder="VD: CTY CP 1TECH (MST 010...)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Client Secret / Token {caStatus?.maskedSecret ? `(Hiện tại: ${caStatus.maskedSecret})` : ''}
                    </label>
                    <input
                      type="password"
                      value={caSecretInput}
                      onChange={(e) => setCaSecretInput(e.target.value)}
                      placeholder={caStatus?.maskedSecret ? 'Để trống nếu giữ nguyên secret cũ...' : 'Nhập Secret nếu kết nối Cloud CA...'}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  {caStatus?.maskedSecret && (
                    <button
                      type="button"
                      disabled={caSaving}
                      onClick={() => handleSaveCaConfig(true)}
                      className="px-3 py-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold"
                    >
                      Xóa Secret
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={caSaving}
                    onClick={() => handleSaveCaConfig(false)}
                    className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                  >
                    {caSaving ? 'Đang lưu...' : 'Lưu cấu hình 1Sign'}
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <h2 className="text-sm font-extrabold text-slate-900">Bật / Tắt Phân hệ Hệ thống</h2>
                <div className="space-y-2.5">
                  {modules.map((m) => (
                    <div key={m.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-slate-900">{m.name}</div>
                        <div className="text-[11px] text-slate-500">{m.shortDesc}</div>
                      </div>
                      <button
                        type="button"
                        disabled={m.locked}
                        onClick={() => {
                          toggleModuleEnabled(m.id);
                          addAuditLog('ADMIN (IT)', `${m.enabled ? 'Tắt' : 'Bật'} phân hệ`, m.name, 'warning');
                        }}
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                          m.enabled ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
                        } ${m.locked ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5B: SQLITE DATABASE & CLOUDFLARE TUNNEL INSPECTOR */}
          {activeTab === 'database' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Database className="w-4 h-4 text-blue-600" />
                    Hệ quản trị Cơ sở Dữ liệu SQLite Toàn hệ thống
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {dbStats ? `${dbStats.engine} • ${dbStats.dbPath}` : 'Đang lưu trữ đồng bộ qua REST API /api/state'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      dbStatus.connected ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {dbStatus.connected ? '● Đang kết nối SQLite' : '● Mất kết nối API 3001'}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await syncNowToDb();
                      await loadDbInspector(selectedTable);
                      showToast('Đã đồng bộ toàn bộ dữ liệu xuống file SQLite!');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Ghi xuống SQLite
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await refreshFromDb();
                      await loadDbInspector(selectedTable);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingDb ? 'animate-spin' : ''}`} />
                    Làm mới
                  </button>
                </div>
              </div>

              {/* Cloudflare Tunnel Status Card */}
              <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-blue-300" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold">Cloudflare Tunnel Host Allowed: 2office.dpdns.org</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Đã cấu hình <code className="text-emerald-300">server.allowedHosts</code> & <code className="text-emerald-300">host: true</code> trong <code className="text-slate-200">vite.config.ts</code> để bỏ chặn Host header từ Cloudflare Tunnel.
                    </div>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold">
                  Host Check Ready
                </span>
              </div>

              {dbStats && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
                    <div className="flex items-center justify-between text-xs font-extrabold text-slate-800 pb-2 border-b border-slate-100">
                      <span>23 Bảng SQLite ({dbStats.totalRows} bản ghi)</span>
                      <span className="text-blue-600">{dbStats.fileSizeKB} KB</span>
                    </div>
                    <div className="max-h-[420px] overflow-y-auto space-y-1 pr-1">
                      {dbStats.tables.map((t) => (
                        <button
                          key={t.name}
                          type="button"
                          onClick={() => {
                            setSelectedTable(t.name);
                            loadDbInspector(t.name);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                            selectedTable === t.name
                              ? 'bg-blue-600 text-white'
                              : 'hover:bg-slate-100 text-slate-700'
                          }`}
                        >
                          <span className="font-mono truncate">{t.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] ${
                              selectedTable === t.name ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {t.rows}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                      <div className="text-xs font-extrabold text-slate-900">
                        Dữ liệu bảng <span className="font-mono text-blue-600">{selectedTable}</span> ({tableRows.length} dòng hiển thị)
                      </div>
                    </div>
                    <div className="max-h-[460px] overflow-auto">
                      {tableRows.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-400">Bảng chưa có bản ghi nào.</div>
                      ) : (
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 font-extrabold text-slate-500 uppercase">
                              {Object.keys(tableRows[0])
                                .filter((k) => k !== 'data_json' && k !== 'value_json')
                                .map((col) => (
                                  <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                                    {col}
                                  </th>
                                ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {tableRows.map((row, idx) => (
                              <tr key={idx} className="hover:bg-slate-50/80">
                                {Object.keys(tableRows[0])
                                  .filter((k) => k !== 'data_json' && k !== 'value_json')
                                  .map((col) => (
                                    <td key={col} className="py-2 px-3 font-mono text-slate-700 max-w-[220px] truncate">
                                      {String(row[col] ?? '')}
                                    </td>
                                  ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: BACKUP & AUDIT LOGS */}
          {activeTab === 'audit' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">Sao lưu & Khôi phục Cơ sở Dữ liệu</h2>
                  <p className="text-xs text-slate-500">Xuất toàn bộ dữ liệu 1Tech thành tệp JSON hoặc khôi phục từ bản sao lưu</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                  >
                    <Download className="w-4 h-4" />
                    Xuất Backup JSON
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer">
                    <Upload className="w-4 h-4" />
                    Nhập Backup JSON
                    <input type="file" accept=".json" className="hidden" onChange={handleImportBackup} />
                  </label>
                  <button
                    type="button"
                    onClick={resetDemoData}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Reset Mặc định
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold text-slate-900">Nhật ký Bảo mật & Audit Logs</h2>
                  <div className="flex items-center gap-1.5">
                    {(['all', 'info', 'warning', 'critical'] as const).map((sev) => (
                      <button
                        key={sev}
                        type="button"
                        onClick={() => setLogFilter(sev)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase ${
                          logFilter === sev ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {sev}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                        <th className="py-3 px-4">Thời gian</th>
                        <th className="py-3 px-4">Tác nhân</th>
                        <th className="py-3 px-4">Hành động</th>
                        <th className="py-3 px-4">Đối tượng</th>
                        <th className="py-3 px-4">IP</th>
                        <th className="py-3 px-4">Mức độ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">{log.timestamp}</td>
                          <td className="py-2.5 px-4 font-bold text-slate-800">{log.actor}</td>
                          <td className="py-2.5 px-4 text-slate-700">{log.action}</td>
                          <td className="py-2.5 px-4 font-semibold text-blue-700">{log.target}</td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">{log.ip}</td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                log.severity === 'critical'
                                  ? 'bg-rose-100 text-rose-700'
                                  : log.severity === 'warning'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-blue-50 text-blue-700'
                              }`}
                            >
                              {log.severity === 'critical' && <AlertTriangle className="w-3 h-3" />}
                              {log.severity}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Add User Modal */}
      <Modal
        open={showAddUserModal}
        onClose={() => {
          setShowAddUserModal(false);
          setUFormError('');
        }}
        title="Cấp phát Tài khoản Nhân sự Mới (IAM)"
        subtitle="Quản trị viên tạo ID user định danh duy nhất và phân quyền truy cập hệ thống"
      >
        <form onSubmit={handleCreateUser} className="p-6 space-y-4">
          {uFormError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{uFormError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              ID User (Mã nhân viên / ID định danh duy nhất) *
            </label>
            <div className="relative">
              <input
                type="text"
                required
                value={uUserId}
                onChange={(e) => {
                  setUUserId(e.target.value);
                  if (uFormError) setUFormError('');
                }}
                placeholder="VD: NV053, minh.nd hoặc it_support"
                className={`w-full px-3 py-2 text-sm rounded-xl border outline-none font-mono transition-colors ${
                  userIdValidation.state === 'duplicate' || userIdValidation.state === 'invalid'
                    ? 'border-rose-400 bg-rose-50/40 text-rose-900 focus:border-rose-500'
                    : userIdValidation.state === 'valid'
                    ? 'border-emerald-400 bg-emerald-50/20 text-slate-900 focus:border-emerald-500'
                    : 'border-slate-200 focus:border-blue-500'
                }`}
              />
              {userIdValidation.state === 'valid' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 absolute right-3 top-2.5 pointer-events-none" />
              )}
              {(userIdValidation.state === 'duplicate' || userIdValidation.state === 'invalid') && (
                <AlertCircle className="w-4 h-4 text-rose-500 absolute right-3 top-2.5 pointer-events-none" />
              )}
            </div>
            {userIdValidation.message && (
              <p
                className={`text-[11px] font-medium mt-1 ${
                  userIdValidation.state === 'duplicate' || userIdValidation.state === 'invalid'
                    ? 'text-rose-600 font-semibold'
                    : 'text-emerald-600'
                }`}
              >
                {userIdValidation.message}
              </p>
            )}
            <p className="text-[11px] text-slate-400 mt-0.5">
              ID user là mã định danh duy nhất không được trùng lặp, dùng để đăng nhập và định danh trên toàn bộ hệ thống.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Họ và tên *</label>
              <input
                type="text"
                required
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                placeholder="VD: Nguyễn Đức Minh"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Chức danh</label>
              <input
                type="text"
                value={uRole}
                onChange={(e) => setURole(e.target.value)}
                placeholder="VD: DevOps Engineer"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phòng ban</label>
              <select
                value={uDept}
                onChange={(e) => setUDept(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                {departmentPermissions.map((d) => (
                  <option key={d.department} value={d.department}>
                    {d.department}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Chi nhánh</label>
              <select
                value={uBranch}
                onChange={(e) => setUBranch(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="Trụ sở Hà Nội">Trụ sở Hà Nội</option>
                <option value="Chi nhánh TP.HCM">Chi nhánh TP.HCM</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email công ty *</label>
              <input
                type="email"
                required
                value={uEmail}
                onChange={(e) => setUEmail(e.target.value)}
                placeholder="minh.nd@1tech.vn"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mật khẩu riêng *</label>
              <input
                type="text"
                required
                minLength={4}
                value={uPassword}
                onChange={(e) => setUPassword(e.target.value)}
                placeholder="VD: Minh@123"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Số điện thoại</label>
            <input
              type="text"
              value={uPhone}
              onChange={(e) => setUPhone(e.target.value)}
              placeholder="09xx xxx xxx"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddUserModal(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Tạo tài khoản
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Employee Modal */}
      <Modal
        open={editingEmp !== null}
        onClose={() => {
          setEditingEmp(null);
          setEditFormError('');
        }}
        title={`Chỉnh sửa Thông tin Nhân sự: ${editingEmp?.name || ''}`}
        subtitle={`Mã NV: ${editingEmp?.code || ''} • ID: ${editingEmp?.id || ''}`}
      >
        <form onSubmit={handleSaveEditUser} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {editFormError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{editFormError}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Họ và tên *</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="VD: Nguyễn Văn A"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Chức danh / Vị trí</label>
              <input
                type="text"
                value={editRole}
                onChange={(e) => setEditRole(e.target.value)}
                placeholder="VD: Trưởng phòng Kinh doanh"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phòng ban (Phân quyền)</label>
              <select
                value={editDept}
                onChange={(e) => setEditDept(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
              >
                {departmentPermissions.map((d) => (
                  <option key={d.department} value={d.department}>
                    {d.department}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Cơ sở làm việc (Chi nhánh) *</label>
              <select
                value={editBranch}
                onChange={(e) => setEditBranch(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
              >
                <option value="Trụ sở Hà Nội">Trụ sở Hà Nội</option>
                <option value="Chi nhánh TP.HCM">Chi nhánh TP.HCM</option>
                <option value="Chi nhánh Đà Nẵng">Chi nhánh Đà Nẵng</option>
                <option value="Làm việc từ xa (Remote)">Làm việc từ xa (Remote)</option>
                <option value="custom">Cơ sở khác (Nhập tay)...</option>
              </select>
              {editBranch === 'custom' && (
                <input
                  type="text"
                  value={editCustomBranch}
                  onChange={(e) => setEditCustomBranch(e.target.value)}
                  placeholder="Nhập tên cơ sở / chi nhánh mới..."
                  className="w-full mt-2 px-3 py-1.5 text-xs rounded-xl border border-blue-300 outline-none focus:border-blue-500"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email công ty</label>
              <input
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                placeholder="email@1tech.vn"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Số điện thoại</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="09xx xxx xxx"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mật khẩu đăng nhập</label>
              <input
                type="text"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="Mật khẩu tài khoản..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 font-mono outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Trạng thái làm việc</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as Employee['status'])}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
              >
                <option value="online">Online (Đang trực tuyến)</option>
                <option value="busy">Busy (Bận họp / việc)</option>
                <option value="away">Away (Vắng mặt tạm thời)</option>
                <option value="offline">Offline (Ngoại tuyến)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Điểm Kudos khen thưởng</label>
              <input
                type="number"
                min={0}
                value={editKudos}
                onChange={(e) => setEditKudos(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Lương cơ bản (VNĐ)</label>
              <input
                type="number"
                min={0}
                step={500000}
                value={editBaseSalary}
                onChange={(e) => setEditBaseSalary(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-slate-800">Khóa tài khoản đăng nhập</div>
              <div className="text-[11px] text-slate-500">Khi khóa, nhân sự không thể đăng nhập vào hệ thống 1Tech</div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={editIsLocked}
                onChange={(e) => setEditIsLocked(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-600"></div>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setEditingEmp(null);
                setEditFormError('');
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4" /> Lưu thông tin nhân sự
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Department Modal */}
      <Modal
        open={showAddDeptModal}
        onClose={() => setShowAddDeptModal(false)}
        title="Tạo Bộ phận / Phòng ban Mới"
        subtitle="Thiết lập tên bộ phận & phân quyền truy cập phân hệ mặc định"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const res = addDepartmentPermission({
              department: newDeptName,
              allowedModules: newDeptModules.length > 0 ? newDeptModules : ['social', 'chat'],
              canViewAllDepartments: newDeptViewAll,
              canPostOfficial: newDeptPostOfficial,
              canApproveWorkflow: newDeptApprove,
              canViewAllPayroll: newDeptPayroll,
            });
            if (!res.ok) {
              setDeptError(res.error || 'Không thể tạo bộ phận.');
              return;
            }
            setNewDeptName('');
            setNewDeptModules(['social', 'chat', 'work']);
            setNewDeptViewAll(false);
            setNewDeptPostOfficial(false);
            setNewDeptApprove(false);
            setNewDeptPayroll(false);
            setDeptError('');
            setShowAddDeptModal(false);
          }}
          className="p-6 space-y-4 text-xs"
        >
          {deptError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
              {deptError}
            </div>
          )}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tên bộ phận / Phòng ban *</label>
            <input
              type="text"
              required
              value={newDeptName}
              onChange={(e) => {
                setNewDeptName(e.target.value);
                if (deptError) setDeptError('');
              }}
              placeholder="VD: Phòng Marketing & Truyền thông"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <div className="font-bold text-slate-700 mb-2">Phân hệ được phép truy cập:</div>
            <div className="flex flex-wrap gap-1.5">
              {MODULE_LABELS.map((mod) => {
                const selected = newDeptModules.includes(mod.id);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() =>
                      setNewDeptModules((prev) =>
                        selected ? prev.filter((m) => m !== mod.id) : [...prev, mod.id]
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                      selected
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    {selected ? '✓ ' : '+ '}
                    {mod.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="space-y-2 pt-2 border-t border-slate-100">
            {[
              { label: 'Xem dữ liệu & bảng tin liên phòng ban', val: newDeptViewAll, set: setNewDeptViewAll },
              { label: 'Đăng Thông báo Chính thức toàn công ty', val: newDeptPostOfficial, set: setNewDeptPostOfficial },
              { label: 'Phê duyệt & Ký số Quy trình 1BPA', val: newDeptApprove, set: setNewDeptApprove },
              { label: 'Xem Bảng lương Toàn công ty (1HRM)', val: newDeptPayroll, set: setNewDeptPayroll },
            ].map((item) => (
              <label key={item.label} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 cursor-pointer">
                <span className="font-semibold text-slate-700">{item.label}</span>
                <input
                  type="checkbox"
                  checked={item.val}
                  onChange={(e) => item.set(e.target.checked)}
                  className="w-4 h-4 accent-blue-600"
                />
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddDeptModal(false)}
              className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Tạo bộ phận
            </button>
          </div>
        </form>
      </Modal>

      {/* Mobile Bottom Navigation synced with AppShell */}
      <nav
        aria-label="Điều hướng Quản trị di động"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 flex items-center justify-around overflow-x-auto py-1.5 px-1"
      >
        {adminNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                if (item.id === 'database') {
                  loadDbInspector(selectedTable);
                }
              }}
              className={`relative flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 min-w-[60px] ${
                active ? 'text-blue-600 bg-blue-50/70' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-slate-900 text-white text-xs font-bold shadow-xl flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
