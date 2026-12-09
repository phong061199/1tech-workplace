import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActiveAlertItem,
  AiPublicStatus,
  AppNotification,
  ApprovalWorkflow,
  AttendanceLocationConfig,
  AttendanceRecord,
  AuditLogEntry,
  CallHistoryRecord,
  CaPublicStatus,
  CallMode,
  CallSession,
  CandidateEmailLog,
  CandidateInterview,
  CandidateProfile,
  CandidateStage,
  ChatChannel,
  ChatMessage,
  CompanyAsset,
  CompanyDocument,
  CrmContract,
  CrmCustomer,
  CrmDeal,
  DepartmentPermission,
  DiscussionGroup,
  Employee,
  FinanceTransaction,
  HrContract,
  InsuranceConfig,
  JobPosting,
  MeetingActionItem,
  MeetingRecord,
  ModuleConfig,
  ModuleId,
  PayrollAdjustment,
  PayrollConfig,
  PayrollPeriodLock,
  PostCategory,
  PostComment,
  ReactionType,
  SecurityPolicy,
  SignDocument,
  SignFlowMode,
  SignSignerStep,
  SmartAlertRule,
  SocialPost,
  TaskPriority,
  TaskStatus,
  WarehouseItem,
  WorkProject,
  WorkTask,
} from '../types';
import {
  DEFAULT_ALERT_RULES,
  DEFAULT_DEPARTMENT_PERMISSIONS,
  DEFAULT_INSURANCE_CONFIG,
  DEFAULT_MODULE_CONFIGS,
  DEFAULT_PAYROLL_CONFIG,
  SEED_ASSETS,
  SEED_ATTENDANCE,
  SEED_CANDIDATES,
  SEED_CHANNELS,
  SEED_CRM_CONTRACTS,
  SEED_CUSTOMERS,
  SEED_DEALS,
  SEED_DOCUMENTS,
  SEED_EMPLOYEES,
  SEED_FINANCE_TXNS,
  SEED_GROUPS,
  SEED_HR_CONTRACTS,
  SEED_JOB_POSTINGS,
  SEED_MEETINGS,
  SEED_MESSAGES,
  SEED_NOTIFICATIONS,
  SEED_POSTS,
  SEED_PROJECTS,
  SEED_SIGN_DOCUMENTS,
  SEED_TASKS,
  SEED_WAREHOUSE_ITEMS,
  SEED_WORKFLOWS,
} from '../data/seedData';
import { apiUrl, getAuthHeaders, getConfiguredServerUrl, isNativeAndroid, resolveWorkingServerUrl, syncToServer } from '../utils/apiClient';
import { selectActionItemsToSync } from '../utils/meetingUtils';
import { showAppNotification } from '../utils/pushNotifications';
import { playCallChime } from '../utils/callAudio';
import { calculateWorkHours, getLocalDateStr, parseTimeToMinutes } from '../utils/dateUtils';
import { calculateGpsDistanceMeters, DEFAULT_OFFICE_LOCATION, getCurrentGpsPosition } from '../utils/geolocation';

interface PersistedState {
  currentUserId: string;
  isLoggedOut?: boolean;
  posts: SocialPost[];
  groups: DiscussionGroup[];
  channels: ChatChannel[];
  messages: ChatMessage[];
  projects: WorkProject[];
  tasks: WorkTask[];
  workflows: ApprovalWorkflow[];
  attendance: AttendanceRecord[];
  attendanceLocationConfig?: AttendanceLocationConfig;
  deals: CrmDeal[];
  customers: CrmCustomer[];
  notifications: AppNotification[];
  modules: ModuleConfig[];
  employees: Employee[];
  auditLogs?: AuditLogEntry[];
  securityPolicy?: SecurityPolicy;
  departmentPermissions?: DepartmentPermission[];
  callHistory?: CallHistoryRecord[];
  alertRules?: SmartAlertRule[];
  insuranceConfig?: InsuranceConfig;
  payrollConfig?: PayrollConfig;
  payrollAdjustments?: PayrollAdjustment[];
  payrollPeriodLocks?: PayrollPeriodLock[];
  hrContracts?: HrContract[];
  companyAssets?: CompanyAsset[];
  companyDocuments?: CompanyDocument[];
  warehouseItems?: WarehouseItem[];
  crmContracts?: CrmContract[];
  financeTransactions?: FinanceTransaction[];
  meetings?: MeetingRecord[];
  jobPostings?: JobPosting[];
  candidates?: CandidateProfile[];
  signDocuments?: SignDocument[];
  aiStatus?: AiPublicStatus;
  caStatus?: CaPublicStatus;
}

const DEFAULT_AI_STATUS: AiPublicStatus = {
  configured: false,
  provider: 'gemini',
  model: 'gemini-2.5-flash',
  maskedKey: '',
};

const DEFAULT_CA_STATUS: CaPublicStatus = {
  configured: true,
  provider: 'internal_sha256',
  accountLabel: '1Sign SHA-256 HMAC Nội bộ',
  maskedSecret: '',
};

export const CALL_SIGNAL_CHANNEL = 'oneoffice_call_signal_v1';

const DEFAULT_CALL_HISTORY: CallHistoryRecord[] = [
  {
    id: 'call-seed-1',
    channelId: 'ch-general',
    channelName: 'Phòng Công nghệ & Sản phẩm',
    mode: 'video',
    callerId: 'emp-3',
    participantIds: ['emp-1', 'emp-3', 'emp-5'],
    status: 'completed',
    durationSeconds: 1845,
    timestamp: 'Hôm nay 09:00',
  },
  {
    id: 'call-seed-2',
    channelId: 'ch-dm-ha',
    channelName: 'Trần Thu Hà',
    mode: 'audio',
    callerId: 'emp-2',
    participantIds: ['emp-2', 'emp-3'],
    status: 'completed',
    durationSeconds: 312,
    timestamp: 'Hôm qua 16:40',
  },
];

const DEFAULT_SECURITY_POLICY: SecurityPolicy = {
  require2FA: false,
  passwordMinLength: 8,
  sessionTimeoutMinutes: 60,
  ipWhitelistEnabled: false,
  maintenanceMode: false,
  ipWhitelist: ['127.0.0.1', '10.0.0.0/8', '192.168.0.0/16', '172.16.0.0/12', '100.64.0.0/10'],
  simulateBlockedIp: false,
};

const DEFAULT_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'log-1',
    timestamp: '12/11/2026 07:45:12',
    actor: 'SYSTEM_CRON',
    action: 'Đồng bộ dữ liệu chấm công GPS & FaceID',
    target: '1HRM Attendance Engine',
    ip: '10.0.12.5',
    severity: 'info',
  },
  {
    id: 'log-2',
    timestamp: '11/11/2026 17:30:04',
    actor: 'ha.tt (HR Manager)',
    action: 'Phát hành Thông báo chính thức & Ghim bài',
    target: 'post-1 (Quy chế Hybrid 2026)',
    ip: '113.190.42.18',
    severity: 'info',
  },
  {
    id: 'log-3',
    timestamp: '11/11/2026 14:18:55',
    actor: 'SECURITY_GATE',
    action: 'Cảnh báo đăng nhập từ thiết bị mới',
    target: 'linh.pk@1tech.vn (TP.HCM)',
    ip: '14.232.164.91',
    severity: 'warning',
  },
];

const STORAGE_KEY = 'oneoffice_clone_state_v2';

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      return {
        ...parsed,
        auditLogs: parsed.auditLogs || DEFAULT_AUDIT_LOGS,
        securityPolicy: parsed.securityPolicy || DEFAULT_SECURITY_POLICY,
        departmentPermissions: parsed.departmentPermissions || DEFAULT_DEPARTMENT_PERMISSIONS,
        callHistory: parsed.callHistory || DEFAULT_CALL_HISTORY,
        alertRules: parsed.alertRules || DEFAULT_ALERT_RULES,
        insuranceConfig: parsed.insuranceConfig || DEFAULT_INSURANCE_CONFIG,
        payrollConfig: parsed.payrollConfig || DEFAULT_PAYROLL_CONFIG,
        payrollAdjustments: parsed.payrollAdjustments || [],
        payrollPeriodLocks: parsed.payrollPeriodLocks || [],
        hrContracts: parsed.hrContracts || SEED_HR_CONTRACTS,
        companyAssets: parsed.companyAssets || SEED_ASSETS,
        companyDocuments: parsed.companyDocuments || SEED_DOCUMENTS,
        warehouseItems: parsed.warehouseItems || SEED_WAREHOUSE_ITEMS,
        crmContracts: parsed.crmContracts || SEED_CRM_CONTRACTS,
        financeTransactions: parsed.financeTransactions || SEED_FINANCE_TXNS,
        meetings: parsed.meetings || SEED_MEETINGS,
        jobPostings: parsed.jobPostings || SEED_JOB_POSTINGS,
        candidates: parsed.candidates || SEED_CANDIDATES,
        signDocuments: parsed.signDocuments || SEED_SIGN_DOCUMENTS,
        aiStatus: parsed.aiStatus || DEFAULT_AI_STATUS,
        caStatus: parsed.caStatus || DEFAULT_CA_STATUS,
        modules: (() => {
          let mods = parsed.modules || DEFAULT_MODULE_CONFIGS;
          if (!mods.some((m) => m.id === 'meeting')) {
            mods = [
              ...mods.slice(0, 3),
              { id: 'meeting', name: '1AI Meeting', shortDesc: 'Trợ lý họp AI, gỡ băng tiếng Việt & giao việc 1Work', enabled: true },
              ...mods.slice(3),
            ];
          }
          if (!mods.some((m) => m.id === 'sign')) {
            const idx = mods.findIndex((m) => m.id === 'meeting');
            const signMod = { id: 'sign' as ModuleId, name: '1Sign', shortDesc: 'Ký số hợp đồng điện tử, OTP & niêm phong SHA-256', enabled: true };
            mods = idx >= 0 ? [...mods.slice(0, idx + 1), signMod, ...mods.slice(idx + 1)] : [...mods, signMod];
          }
          return mods;
        })(),
      };
    }
  } catch {
    // Fallback to seed data if storage is unavailable or corrupt
  }
  return {
    currentUserId: 'emp-3', // Lê Hoàng Nam (Product Owner)
    isLoggedOut: true, // Bắt buộc đăng nhập mới được chat & xem thông tin công ty
    posts: SEED_POSTS,
    groups: SEED_GROUPS,
    channels: SEED_CHANNELS,
    messages: SEED_MESSAGES,
    projects: SEED_PROJECTS,
    tasks: SEED_TASKS,
    workflows: SEED_WORKFLOWS,
    attendance: SEED_ATTENDANCE,
    attendanceLocationConfig: DEFAULT_OFFICE_LOCATION,
    deals: SEED_DEALS,
    customers: SEED_CUSTOMERS,
    notifications: SEED_NOTIFICATIONS,
    modules: DEFAULT_MODULE_CONFIGS,
    employees: SEED_EMPLOYEES,
    auditLogs: DEFAULT_AUDIT_LOGS,
    securityPolicy: DEFAULT_SECURITY_POLICY,
    departmentPermissions: DEFAULT_DEPARTMENT_PERMISSIONS,
    callHistory: DEFAULT_CALL_HISTORY,
    alertRules: DEFAULT_ALERT_RULES,
    insuranceConfig: DEFAULT_INSURANCE_CONFIG,
    payrollConfig: DEFAULT_PAYROLL_CONFIG,
    payrollAdjustments: [],
    payrollPeriodLocks: [],
    hrContracts: SEED_HR_CONTRACTS,
    companyAssets: SEED_ASSETS,
    companyDocuments: SEED_DOCUMENTS,
    warehouseItems: SEED_WAREHOUSE_ITEMS,
    crmContracts: SEED_CRM_CONTRACTS,
    financeTransactions: SEED_FINANCE_TXNS,
    meetings: SEED_MEETINGS,
    jobPostings: SEED_JOB_POSTINGS,
    candidates: SEED_CANDIDATES,
    signDocuments: SEED_SIGN_DOCUMENTS,
    aiStatus: DEFAULT_AI_STATUS,
    caStatus: DEFAULT_CA_STATUS,
  };
}

interface NewPostInput {
  category: PostCategory;
  title?: string;
  content: string;
  hashtags: string[];
  mentions: string[];
  scope: string;
  groupId?: string;
  isOfficial?: boolean;
  kudosBadge?: string;
  kudosRecipientIds?: string[];
  kudosPointsAwarded?: number;
  attachments?: SocialPost['attachments'];
  images?: SocialPost['images'];
  videoUrl?: string;
  videoTitle?: string;
  poll?: SocialPost['poll'];
}

interface NewTaskInput {
  title: string;
  description: string;
  projectId: string;
  assigneeId: string;
  priority: TaskPriority;
  dueDate: string;
  tags: string[];
  crmCustomerName?: string;
  sourceChatMessageId?: string;
  sourcePostId?: string;
  meetingId?: string;
}

interface AppContextValue extends PersistedState {
  activeModule: ModuleId;
  setActiveModule: (mod: ModuleId) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  currentUser: Employee;
  switchUser: (employeeId: string) => void;
  getEmployee: (id: string) => Employee | undefined;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  // Social actions
  createPost: (input: NewPostInput) => void;
  toggleReaction: (postId: string, type: ReactionType) => void;
  addComment: (postId: string, content: string, parentCommentId?: string) => void;
  toggleBookmark: (postId: string) => void;
  togglePinPost: (postId: string) => void;
  confirmReadPost: (postId: string) => void;
  votePoll: (postId: string, optionId: string) => void;
  sharePost: (postId: string) => void;
  toggleJoinGroup: (groupId: string) => void;
  createGroup: (name: string, description: string, privacy: 'public' | 'private', category: 'department' | 'project' | 'club') => void;
  // 1Chat actions
  activeChatChannelId: string;
  setActiveChatChannelId: (id: string) => void;
  miniChatOpen: boolean;
  setMiniChatOpen: (open: boolean) => void;
  sendMessage: (channelId: string, content: string, attachment?: ChatMessage['attachment'], replyToId?: string) => void;
  markChannelRead: (channelId: string) => void;
  createChatGroup: (
    name: string,
    participantIds: string[],
    departmentTag?: string,
    description?: string
  ) => ChatChannel;
  addMembersToChatGroup: (channelId: string, memberIds: string[]) => void;
  leaveChatGroup: (channelId: string) => void;
  // Voice & Video Call & Direct Chat actions
  activeCall: CallSession | null;
  callHistory: CallHistoryRecord[];
  startCall: (channelId: string, mode: CallMode) => void;
  startDirectCallWithUser: (employeeId: string, mode: CallMode) => void;
  openDirectChatWithUser: (employeeId: string, openFullChat?: boolean) => void;
  profileEmployeeId: string | null;
  setProfileEmployeeId: (id: string | null) => void;
  updateMyProfile: (patch: Partial<Pick<Employee, 'name' | 'phone' | 'bio' | 'avatarUrl' | 'avatarColor'>>) => void;
  acceptCall: (asMode?: CallMode) => void;
  declineCall: () => void;
  endCall: (reason?: 'completed' | 'missed' | 'declined') => void;
  toggleCallMinimized: () => void;
  switchCallMode: (mode: CallMode) => void;
  // 1Work & 1BPA actions
  createTask: (input: NewTaskInput) => WorkTask;
  updateTaskStatus: (taskId: string, status: TaskStatus) => void;
  updateTaskProgress: (taskId: string, progress: number) => void;
  approveWorkflow: (wfId: string, decision: 'approve' | 'reject') => void;
  createWorkflow: (type: ApprovalWorkflow['type'], title: string, reason: string, amount?: number, dateRange?: string) => void;
  // 1HRM actions
  attendanceLocationConfig: AttendanceLocationConfig;
  updateAttendanceLocationConfig: (config: AttendanceLocationConfig) => void;
  checkInTodayWithGps: (coords?: { latitude: number; longitude: number; accuracy?: number }) => Promise<{ success: boolean; distance?: number; message: string; record?: AttendanceRecord }>;
  checkInToday: (method: AttendanceRecord['method'], location: string) => void;
  updateAttendanceRecord: (recordId: string, patch: Partial<AttendanceRecord>) => void;
  addManualAttendanceRecord: (input: Omit<AttendanceRecord, 'id'>) => void;
  // 1CRM actions
  moveDealStage: (dealId: string, stage: CrmDeal['stage']) => void;
  createDeal: (title: string, companyName: string, contactName: string, contactPhone: string, value: number) => void;
  // Notifications & Modules
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  toggleModuleEnabled: (id: ModuleId) => void;
  resetDemoData: () => void;
  // IT Admin actions
  auditLogs: AuditLogEntry[];
  securityPolicy: SecurityPolicy;
  departmentPermissions: DepartmentPermission[];
  currentDeptPermission: DepartmentPermission;
  canAccessModule: (modId: ModuleId) => boolean;
  addAuditLog: (actor: string, action: string, target: string, severity?: AuditLogEntry['severity']) => void;
  addEmployee: (input: {
    userId: string;
    name: string;
    role: string;
    department: string;
    branch: string;
    email: string;
    phone: string;
    password?: string;
  }) => { ok: boolean; error?: string };
  adminUpdateEmployee: (empId: string, patch: Partial<Employee>) => void;
  updateDepartmentPermission: (department: string, patch: Partial<DepartmentPermission>) => void;
  addDepartmentPermission: (input: DepartmentPermission) => { ok: boolean; error?: string };
  deleteDepartmentPermission: (department: string) => void;
  updateEmployeeStatus: (empId: string, status: Employee['status']) => void;
  deleteEmployee: (empId: string) => void;
  deletePost: (postId: string) => void;
  deleteChatMessage: (msgId: string) => void;
  togglePinChatMessage: (msgId: string) => void;
  updateSecurityPolicy: (patch: Partial<SecurityPolicy>) => void;
  importSystemBackup: (jsonStr: string) => boolean;
  // Smart Alerts & Missing 1Tech Modules State & Actions
  alertRules: SmartAlertRule[];
  activeAlerts: ActiveAlertItem[];
  toggleAlertRule: (ruleId: string) => void;
  addAlertRule: (input: Omit<SmartAlertRule, 'id'>) => void;
  dispatchAlertToSystem: (alert: ActiveAlertItem) => void;
  insuranceConfig: InsuranceConfig;
  updateInsuranceConfig: (patch: Partial<InsuranceConfig>) => void;
  payrollConfig: PayrollConfig;
  updatePayrollConfig: (patch: Partial<PayrollConfig>) => void;
  payrollAdjustments: PayrollAdjustment[];
  upsertPayrollAdjustment: (input: Omit<PayrollAdjustment, 'id'>) => void;
  verifyAllPayrollPeriod: (period: string, employeeIds: string[]) => void;
  payrollPeriodLocks: PayrollPeriodLock[];
  isPayrollPeriodLocked: (period: string) => boolean;
  togglePayrollPeriodLock: (period: string, action: 'lock' | 'unlock', note?: string) => Promise<boolean>;
  hrContracts: HrContract[];
  createHrContract: (input: Omit<HrContract, 'id' | 'code'>) => void;
  updateHrContractStatus: (id: string, status: HrContract['status']) => void;
  companyAssets: CompanyAsset[];
  createCompanyAsset: (input: Omit<CompanyAsset, 'id' | 'code'>) => void;
  assignCompanyAsset: (assetId: string, assigneeId: string | undefined, status: CompanyAsset['status']) => void;
  companyDocuments: CompanyDocument[];
  addCompanyDocument: (input: Omit<CompanyDocument, 'id' | 'code' | 'updated'>) => void;
  warehouseItems: WarehouseItem[];
  adjustWarehouseStock: (itemId: string, delta: number) => void;
  addWarehouseItem: (input: Omit<WarehouseItem, 'id' | 'lastUpdated'>) => void;
  crmContracts: CrmContract[];
  createCrmContract: (input: Omit<CrmContract, 'id' | 'code'>) => void;
  updateCrmContractStatus: (id: string, status: CrmContract['status']) => void;
  financeTransactions: FinanceTransaction[];
  addFinanceTransaction: (input: Omit<FinanceTransaction, 'id' | 'code' | 'creatorName'>) => void;
  // 1AI Meeting & 1AI Talent
  canManageRecruitment: boolean;
  meetings: MeetingRecord[];
  jobPostings: JobPosting[];
  candidates: CandidateProfile[];
  aiStatus: AiPublicStatus;
  createMeeting: (input: Omit<MeetingRecord, 'id' | 'code' | 'createdAt' | 'organizerId'>) => MeetingRecord;
  updateMeeting: (meetingId: string, patch: Partial<MeetingRecord>) => void;
  deleteMeeting: (meetingId: string) => void;
  analyzeMeetingWithAi: (meetingId: string) => Promise<{ ok: boolean; error?: string; code?: string }>;
  syncMeetingActionItemsToWork: (meetingId: string, selectedIds?: string[]) => WorkTask[];
  createJobPosting: (input: Omit<JobPosting, 'id' | 'code' | 'createdAt' | 'createdBy'>) => JobPosting;
  updateJobPosting: (jobId: string, patch: Partial<JobPosting>) => void;
  generateJdWithAi: (input: {
    title: string;
    department: string;
    level: string;
    skillsHint: string;
    extraNotes?: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    code?: string;
    jd?: {
      description: string;
      requirements: string;
      benefits: string;
      requiredSkills: string[];
      preferredSkills: string[];
    };
  }>;
  addCandidate: (input: Omit<CandidateProfile, 'id' | 'interviews' | 'emailLogs' | 'appliedAt' | 'stageUpdatedAt' | 'matchScore' | 'matchedSkills' | 'missingSkills'>) => CandidateProfile;
  updateCandidate: (candidateId: string, patch: Partial<CandidateProfile>) => void;
  moveCandidateStage: (candidateId: string, stage: CandidateStage, rejectedReason?: string) => void;
  screenCandidateWithAi: (candidateId: string) => Promise<{ ok: boolean; error?: string; code?: string }>;
  draftCandidateEmailWithAi: (
    candidateId: string,
    templateType: CandidateEmailLog['templateType'],
    interview?: CandidateInterview | null
  ) => Promise<{ ok: boolean; error?: string; code?: string; email?: CandidateEmailLog }>;
  summarizeInterviewWithAi: (
    candidateId: string,
    interviewId: string,
    rawNotes: string
  ) => Promise<{ ok: boolean; error?: string; code?: string; summary?: string }>;
  onboardCandidateToHrm: (
    candidateId: string,
    empInput: {
      userId: string;
      name: string;
      role: string;
      department: string;
      branch: string;
      email: string;
      phone: string;
      password?: string;
    }
  ) => { ok: boolean; error?: string };
  // 1Sign E-Signature
  signDocuments: SignDocument[];
  caStatus: CaPublicStatus;
  createSignDocument: (input: {
    title: string;
    category: SignDocument['category'];
    linkedType?: SignDocument['linkedType'];
    linkedId?: string;
    contentSummary: string;
    attachment?: SignDocument['attachment'];
    flowMode: SignFlowMode;
    deadline: string;
    signers: { signerId: string; role: SignSignerStep['role'] }[];
  }) => SignDocument;
  addSignComment: (docId: string, content: string) => void;
  requestSignOtp: (docId: string) => Promise<{ ok: boolean; otpCode?: string; error?: string }>;
  executeSignStep: (input: {
    docId: string;
    stepId: string;
    otpCode: string;
    signatureDataUrl: string;
    signMethod: 'canvas' | 'image' | 'cloud_ca';
  }) => Promise<{ ok: boolean; error?: string }>;
  rejectSignStep: (input: { docId: string; stepId: string; reason: string }) => Promise<{ ok: boolean; error?: string }>;
  // SQLite Database Persistence Status & Actions
  dbStatus: { connected: boolean; lastSyncAt: string | null; syncing: boolean };
  syncNowToDb: () => Promise<void>;
  refreshFromDb: () => Promise<void>;
  // User Auth (Password)
  loginWithPassword: (
    identifier: string,
    password: string,
    otpCode?: string
  ) => Promise<{
    ok: boolean;
    error?: string;
    requires2FA?: boolean;
    tempOtp?: string;
    employeeName?: string;
  }>;
  changeMyPassword: (oldPass: string, newPass: string) => { ok: boolean; error?: string };
  logoutUser: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [activeModule, setActiveModule] = useState<ModuleId>('social');
  const [globalSearch, setGlobalSearch] = useState('');
  const [activeChatChannelId, setActiveChatChannelId] = useState<string>('ch-general');
  const [miniChatOpen, setMiniChatOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [profileEmployeeId, setProfileEmployeeId] = useState<string | null>(null);

  const activeCallRef = useRef<CallSession | null>(null);
  activeCallRef.current = activeCall;
  const demoAnswerTimerRef = useRef<number | null>(null);
  const signalChannelRef = useRef<BroadcastChannel | null>(null);

  const [dbStatus, setDbStatus] = useState<{ connected: boolean; lastSyncAt: string | null; syncing: boolean }>({
    connected: false,
    lastSyncAt: null,
    syncing: false,
  });
  const stateRef = useRef<PersistedState>(state);
  stateRef.current = state;
  const activeModuleRef = useRef<ModuleId>(activeModule);
  activeModuleRef.current = activeModule;
  const activeChatChannelIdRef = useRef<string>(activeChatChannelId);
  activeChatChannelIdRef.current = activeChatChannelId;
  const tabClientIdRef = useRef<string>(`tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const dbReadyRef = useRef(false);
  const skipNextSyncRef = useRef(false);
  const dbSyncChannelRef = useRef<BroadcastChannel | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const pendingOtpMapRef = useRef<Map<string, { code: string; expiresAt: number; emp: Employee }>>(new Map());

  const extractSharedState = (s: PersistedState) => {
    const { currentUserId: _u, isLoggedOut: _o, aiStatus: _ai, caStatus: _ca, ...shared } = s;
    return shared;
  };

  const fetchWithTimeout = async (url: string, init?: RequestInit, timeoutMs = 5500): Promise<Response> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      window.clearTimeout(timer);
    }
  };

  const pushStateToDb = async (targetState: PersistedState) => {
    setDbStatus((prev) => ({ ...prev, syncing: true }));
    try {
      const token =
        sessionStorage.getItem('oneoffice_session_token') ||
        sessionStorage.getItem('oneoffice_admin_token') ||
        '';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Client-Id': tabClientIdRef.current,
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetchWithTimeout(apiUrl('/api/state'), {
        method: 'PUT',
        headers,
        body: JSON.stringify(extractSharedState(targetState)),
      });
      if (!res.ok) throw new Error('DB sync failed');
      const data = (await res.json()) as { stats?: { lastSyncAt?: string | null } };
      setDbStatus({
        connected: true,
        lastSyncAt: data.stats?.lastSyncAt || new Date().toISOString(),
        syncing: false,
      });
      dbSyncChannelRef.current?.postMessage({ type: 'db-updated' });
    } catch {
      setDbStatus((prev) => ({ ...prev, connected: false, syncing: false }));
    }
  };

  const refreshFromDb = async () => {
    try {
      const res = await fetchWithTimeout(apiUrl('/api/state'));
      if (!res.ok) return;
      const data = (await res.json()) as {
        initialized?: boolean;
        state?: Partial<PersistedState>;
        lastSyncAt?: string | null;
      };
      if (data.initialized && data.state) {
        skipNextSyncRef.current = true;
        setState((prev) => ({
          ...prev,
          ...data.state,
          currentUserId: prev.currentUserId,
          isLoggedOut: prev.isLoggedOut,
        }));
        setDbStatus({ connected: true, lastSyncAt: data.lastSyncAt || null, syncing: false });
      }
    } catch {
      setDbStatus((prev) => ({ ...prev, connected: false }));
    }
  };

  const syncNowToDb = async () => {
    await pushStateToDb(stateRef.current);
  };

  useEffect(() => {
    let active = true;
    const initDb = async () => {
      try {
        const res = await fetchWithTimeout(apiUrl('/api/state'));
        if (!res.ok) throw new Error('API unavailable');
        const data = (await res.json()) as {
          initialized?: boolean;
          state?: Partial<PersistedState>;
          lastSyncAt?: string | null;
        };
        if (!active) return;

        if (data.initialized && data.state) {
          skipNextSyncRef.current = true;
          setState((prev) => ({
            ...prev,
            ...data.state,
            currentUserId: prev.currentUserId,
            isLoggedOut: prev.isLoggedOut,
          }));
          setDbStatus({ connected: true, lastSyncAt: data.lastSyncAt || null, syncing: false });
          dbReadyRef.current = true;
        } else {
          await pushStateToDb(stateRef.current);
          dbReadyRef.current = true;
        }
      } catch {
        if (active) setDbStatus((prev) => ({ ...prev, connected: false }));
        // Do not set dbReadyRef to true if backend is unreachable, preventing accidental overwrite of DB with seed data
      }
    };

    initDb();

    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('oneoffice_db_sync_v1');
      dbSyncChannelRef.current = bc;
      bc.onmessage = (evt) => {
        if (evt.data?.type === 'db-updated') {
          refreshFromDb();
        }
      };
    }

    return () => {
      active = false;
      dbSyncChannelRef.current?.close();
      dbSyncChannelRef.current = null;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }

    if (!dbReadyRef.current) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      pushStateToDb(state);
    }, 180);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [state]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  const dispatchGranularSync = (endpoint: string, payload: unknown) => {
    if (!dbReadyRef.current) return;
    skipNextSyncRef.current = true;
    void syncToServer(endpoint, payload, tabClientIdRef.current).then((res) => {
      if (res.ok) {
        setDbStatus((prev) => ({
          ...prev,
          connected: true,
          lastSyncAt: new Date().toISOString(),
          syncing: false,
        }));
        dbSyncChannelRef.current?.postMessage({ type: 'db-updated' });
        return;
      }
      if (res.status === 423 || res.status === 403) {
        if (res.error) showToast(`⚠️ ${res.error}`);
        void refreshFromDb();
        return;
      }
      // Fallback sang sync toàn phần nếu mất token/offline tạm thời
      void pushStateToDb(stateRef.current);
    });
  };

  const payrollPeriodLocks = state.payrollPeriodLocks || [];
  const isPayrollPeriodLocked = (period: string): boolean => {
    return payrollPeriodLocks.some((p) => p.period === period && p.status === 'locked');
  };

  const currentUser = state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
  const getEmployee = (id: string) => state.employees.find((e) => e.id === id);

  const switchUser = (employeeId: string) => {
    const emp = state.employees.find((e) => e.id === employeeId);
    setState((prev) => ({ ...prev, currentUserId: employeeId }));
    if (emp) showToast(`Đã chuyển phiên đăng nhập sang: ${emp.name} (${emp.role})`);
  };

  const createPost = (input: NewPostInput) => {
    const newPost: SocialPost = {
      id: `post-${Date.now()}`,
      authorId: state.currentUserId,
      category: input.category,
      title: input.title?.trim() || undefined,
      content: input.content,
      hashtags: input.hashtags,
      mentions: input.mentions,
      scope: input.scope,
      groupId: input.groupId,
      isOfficial: input.isOfficial,
      readConfirmedBy: input.isOfficial ? [state.currentUserId] : undefined,
      kudosBadge: input.kudosBadge,
      kudosRecipientIds: input.kudosRecipientIds,
      kudosPointsAwarded: input.kudosPointsAwarded,
      attachments: input.attachments,
      images: input.images,
      videoUrl: input.videoUrl,
      videoTitle: input.videoTitle,
      poll: input.poll,
      reactions: { like: [], love: [], clap: [], haha: [], wow: [] },
      comments: [],
      bookmarkedBy: [],
      createdAt: 'Vừa xong',
      sharesCount: 0,
    };

    setState((prev) => {
      let updatedEmployees = prev.employees;
      if (input.category === 'kudos' && input.kudosRecipientIds?.length && input.kudosPointsAwarded) {
        updatedEmployees = prev.employees.map((e) =>
          input.kudosRecipientIds?.includes(e.id)
            ? { ...e, kudosPoints: e.kudosPoints + (input.kudosPointsAwarded || 0) }
            : e
        );
      }
      const updatedGroups = input.groupId
        ? prev.groups.map((g) => (g.id === input.groupId ? { ...g, postsCount: g.postsCount + 1 } : g))
        : prev.groups;

      return {
        ...prev,
        posts: [newPost, ...prev.posts],
        employees: updatedEmployees,
        groups: updatedGroups,
      };
    });
    if (input.category === 'kudos' && input.kudosRecipientIds?.length && input.kudosPointsAwarded) {
      // Kudos cộng điểm thêm ở employee nên sync đầy đủ một lần; bài thường dùng granular sync
    } else {
      dispatchGranularSync('/api/sync/posts', { post: newPost });
    }
    showToast('Đã đăng bài viết lên Bảng tin nội bộ!');
  };

  const toggleReaction = (postId: string, type: ReactionType) => {
    const uid = state.currentUserId;
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((post) => {
        if (post.id !== postId) return post;
        const alreadySame = post.reactions[type].includes(uid);
        const cleaned: Record<ReactionType, string[]> = {
          like: post.reactions.like.filter((id) => id !== uid),
          love: post.reactions.love.filter((id) => id !== uid),
          clap: post.reactions.clap.filter((id) => id !== uid),
          haha: post.reactions.haha.filter((id) => id !== uid),
          wow: post.reactions.wow.filter((id) => id !== uid),
        };
        if (!alreadySame) {
          cleaned[type] = [...cleaned[type], uid];
        }
        return { ...post, reactions: cleaned };
      }),
    }));
  };

  const addComment = (postId: string, content: string, parentCommentId?: string) => {
    const newComment: PostComment = {
      id: `cmt-${Date.now()}`,
      authorId: state.currentUserId,
      content,
      createdAt: 'Vừa xong',
      likes: [],
      replies: [],
    };
    let updatedPostForSync: SocialPost | undefined;
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((post) => {
        if (post.id !== postId) return post;
        let nextPost: SocialPost;
        if (!parentCommentId) {
          nextPost = { ...post, comments: [...post.comments, newComment] };
        } else {
          nextPost = {
            ...post,
            comments: post.comments.map((c) =>
              c.id === parentCommentId ? { ...c, replies: [...(c.replies || []), newComment] } : c
            ),
          };
        }
        updatedPostForSync = nextPost;
        return nextPost;
      }),
    }));
    if (updatedPostForSync) {
      dispatchGranularSync('/api/sync/posts', { post: updatedPostForSync });
    }
  };

  const toggleBookmark = (postId: string) => {
    const uid = state.currentUserId;
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => {
        if (p.id !== postId) return p;
        const exists = p.bookmarkedBy.includes(uid);
        return {
          ...p,
          bookmarkedBy: exists ? p.bookmarkedBy.filter((x) => x !== uid) : [...p.bookmarkedBy, uid],
        };
      }),
    }));
  };

  const togglePinPost = (postId: string) => {
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId ? { ...p, pinned: !p.pinned } : p)),
    }));
    showToast('Đã cập nhật trạng thái ghim bài viết');
  };

  const confirmReadPost = (postId: string) => {
    const uid = state.currentUserId;
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => {
        if (p.id !== postId) return p;
        const list = p.readConfirmedBy || [];
        if (list.includes(uid)) return p;
        return { ...p, readConfirmedBy: [...list, uid] };
      }),
    }));
    showToast('Đã xác nhận bạn đã đọc thông báo chính thức');
  };

  const votePoll = (postId: string, optionId: string) => {
    const uid = state.currentUserId;
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => {
        if (p.id !== postId || !p.poll) return p;
        const allowMultiple = p.poll.allowMultiple;
        const nextOptions = p.poll.options.map((opt) => {
          if (opt.id === optionId) {
            const hasVoted = opt.voterIds.includes(uid);
            return {
              ...opt,
              voterIds: hasVoted ? opt.voterIds.filter((id) => id !== uid) : [...opt.voterIds, uid],
            };
          }
          return allowMultiple ? opt : { ...opt, voterIds: opt.voterIds.filter((id) => id !== uid) };
        });
        return { ...p, poll: { ...p.poll, options: nextOptions } };
      }),
    }));
  };

  const sharePost = (postId: string) => {
    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId ? { ...p, sharesCount: p.sharesCount + 1 } : p)),
    }));
    showToast('Đã chia sẻ bài viết nội bộ');
  };

  const toggleJoinGroup = (groupId: string) => {
    const uid = state.currentUserId;
    setState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => {
        if (g.id !== groupId) return g;
        const joined = g.memberIds.includes(uid);
        return {
          ...g,
          memberIds: joined ? g.memberIds.filter((x) => x !== uid) : [...g.memberIds, uid],
        };
      }),
    }));
  };

  const createGroup = (
    name: string,
    description: string,
    privacy: 'public' | 'private',
    category: 'department' | 'project' | 'club'
  ) => {
    const gradients = [
      'from-emerald-600 via-teal-600 to-cyan-500',
      'from-blue-600 via-indigo-600 to-purple-500',
      'from-orange-500 via-amber-500 to-rose-500',
    ];
    const newGrp: DiscussionGroup = {
      id: `grp-${Date.now()}`,
      name,
      description,
      privacy,
      category,
      coverGradient: gradients[state.groups.length % gradients.length],
      memberIds: [state.currentUserId],
      adminIds: [state.currentUserId],
      postsCount: 0,
    };
    setState((prev) => ({ ...prev, groups: [newGrp, ...prev.groups] }));
    showToast(`Đã tạo nhóm thảo luận "${name}"`);
  };

  const sendMessage = (
    channelId: string,
    content: string,
    attachment?: ChatMessage['attachment'],
    replyToId?: string
  ) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const fullDateTimeStr = `${dateStr} ${timeStr}`;
    const msg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      channelId,
      senderId: stateRef.current.currentUserId,
      content,
      createdAt: fullDateTimeStr,
      attachment,
      replyToId,
    };

    const existingCh = stateRef.current.channels.find((c) => c.id === channelId);
    const updatedCh = existingCh ? { ...existingCh, lastMessageAt: fullDateTimeStr } : undefined;

    setState((prev) => ({
      ...prev,
      messages: [...prev.messages, msg],
      channels: prev.channels.map((ch) =>
        ch.id === channelId ? { ...ch, lastMessageAt: fullDateTimeStr, unreadCount: 0 } : ch
      ),
    }));

    // Deliver real-time message directly to other participants via SSE + BroadcastChannel and persist in SQLite
    const targets = existingCh
      ? existingCh.participantIds.filter((id) => id !== stateRef.current.currentUserId)
      : stateRef.current.employees
          .filter((e) => e.id !== stateRef.current.currentUserId)
          .map((e) => e.id);
    if (targets.length > 0) {
      postCallSignal(
        {
          type: 'chat-message',
          message: msg,
          channel: updatedCh,
        },
        targets
      );
    }
  };

  const markChannelRead = (channelId: string) => {
    setState((prev) => ({
      ...prev,
      channels: prev.channels.map((c) => (c.id === channelId ? { ...c, unreadCount: 0 } : c)),
    }));
  };

  const createTask = (input: NewTaskInput): WorkTask => {
    const newTask: WorkTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      code: `1W-${120 + stateRef.current.tasks.length + Math.floor(Math.random() * 5)}`,
      title: input.title,
      description: input.description,
      projectId: input.projectId,
      assigneeId: input.assigneeId,
      creatorId: state.currentUserId,
      status: 'todo',
      priority: input.priority,
      progress: 0,
      startDate: getLocalDateStr(),
      dueDate: input.dueDate,
      tags: input.tags,
      crmCustomerName: input.crmCustomerName,
      sourceChatMessageId: input.sourceChatMessageId,
      sourcePostId: input.sourcePostId,
      meetingId: input.meetingId,
    };

    setState((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
      messages: input.sourceChatMessageId
        ? prev.messages.map((m) => (m.id === input.sourceChatMessageId ? { ...m, convertedTaskId: newTask.id } : m))
        : prev.messages,
    }));
    if (!input.sourceChatMessageId) {
      dispatchGranularSync('/api/sync/tasks', { task: newTask });
    }
    showToast(`Đã tạo đầu việc ${newTask.code} trên 1Work!`);
    return newTask;
  };

  const updateTaskStatus = (taskId: string, status: TaskStatus) => {
    let updatedTaskForSync: WorkTask | undefined;
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextTask: WorkTask = {
          ...t,
          status,
          progress: status === 'done' ? 100 : status === 'review' ? 85 : status === 'in_progress' ? Math.max(t.progress, 40) : t.progress,
        };
        updatedTaskForSync = nextTask;
        return nextTask;
      }),
    }));
    if (updatedTaskForSync) {
      dispatchGranularSync('/api/sync/tasks', { task: updatedTaskForSync });
    }
  };

  const updateTaskProgress = (taskId: string, progress: number) => {
    let updatedTaskForSync: WorkTask | undefined;
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextTask: WorkTask = {
          ...t,
          progress,
          status: progress === 100 ? 'done' : progress > 0 && t.status === 'todo' ? 'in_progress' : t.status,
        };
        updatedTaskForSync = nextTask;
        return nextTask;
      }),
    }));
    if (updatedTaskForSync) {
      dispatchGranularSync('/api/sync/tasks', { task: updatedTaskForSync });
    }
  };

  const approveWorkflow = (wfId: string, decision: 'approve' | 'reject') => {
    const timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    let syncedWorkflow: ApprovalWorkflow | undefined;
    setState((prev) => ({
      ...prev,
      workflows: prev.workflows.map((wf) => {
        if (wf.id !== wfId) return wf;
        if (decision === 'reject') {
          const rejectedWf: ApprovalWorkflow = {
            ...wf,
            status: 'rejected',
            steps: wf.steps.map((s) => (s.state === 'current' ? { ...s, state: 'rejected', timestamp: timeStr } : s)),
          };
          syncedWorkflow = rejectedWf;
          return rejectedWf;
        }
        const currentIdx = wf.steps.findIndex((s) => s.state === 'current');
        if (currentIdx === -1) return wf;
        const nextSteps = wf.steps.map((s, idx) => {
          if (idx === currentIdx) return { ...s, state: 'done' as const, timestamp: timeStr };
          if (idx === currentIdx + 1) return { ...s, state: 'current' as const };
          return s;
        });
        const allDone = currentIdx === wf.steps.length - 1;
        const nextWf: ApprovalWorkflow = {
          ...wf,
          status: allDone ? 'approved' : 'pending_finance',
          steps: nextSteps,
        };
        syncedWorkflow = nextWf;
        return nextWf;
      }),
    }));
    if (syncedWorkflow) {
      dispatchGranularSync('/api/sync/workflows', { workflow: syncedWorkflow });
    }
    showToast(decision === 'approve' ? 'Đã phê duyệt đề xuất thành công!' : 'Đã từ chối đề xuất.');
  };

  const createWorkflow = (
    type: ApprovalWorkflow['type'],
    title: string,
    reason: string,
    amount?: number,
    dateRange?: string
  ) => {
    const prefix = type === 'leave' ? 'NP' : type === 'payment' ? 'DX' : type === 'purchase' ? 'MS' : 'CT';
    const newWf: ApprovalWorkflow = {
      id: `wf-${Date.now()}`,
      code: `${prefix}-2026-${300 + state.workflows.length}`,
      type,
      title,
      requesterId: state.currentUserId,
      department: currentUser.department,
      amount,
      dateRange,
      reason,
      status: 'pending_manager',
      createdAt: 'Vừa xong',
      steps: [
        { label: 'Người đề xuất', approverName: currentUser.name, state: 'done', timestamp: 'Vừa xong' },
        { label: 'Quản lý trực tiếp', approverName: 'Nguyễn Minh Quân', state: 'current' },
        { label: type === 'leave' ? 'Phòng Nhân sự (1HRM)' : 'Kế toán trưởng', approverName: type === 'leave' ? 'Trần Thu Hà' : 'Vũ Ngọc Ánh', state: 'waiting' },
      ],
    };
    setState((prev) => ({ ...prev, workflows: [newWf, ...prev.workflows] }));
    dispatchGranularSync('/api/sync/workflows', { workflow: newWf });
    showToast(`Đã gửi đơn ${newWf.code} vào quy trình duyệt 1BPA!`);
  };

  const updateAttendanceLocationConfig = (config: AttendanceLocationConfig) => {
    setState((prev) => ({
      ...prev,
      attendanceLocationConfig: config,
    }));
    addAuditLog(
      currentUser?.name || 'Quản trị viên',
      `Cấu hình vị trí chấm công GPS: ${config.name} (Bán kính ${config.radiusMeters}m)`,
      '1HRM Geofence',
      'info'
    );
    showToast(`Đã lưu vị trí chấm công cố định (Bán kính ${config.radiusMeters} mét)!`);
  };

  const checkInTodayWithGps = async (
    forcedCoords?: { latitude: number; longitude: number; accuracy?: number }
  ): Promise<{ success: boolean; distance?: number; message: string; record?: AttendanceRecord }> => {
    const locConfig = state.attendanceLocationConfig || DEFAULT_OFFICE_LOCATION;
    const pCfg = state.payrollConfig || DEFAULT_PAYROLL_CONFIG;
    const now = new Date();
    const todayStr = getLocalDateStr(now);
    const todayPeriod = todayStr.slice(0, 7);
    if (isPayrollPeriodLocked(todayPeriod)) {
      const msg = `Kỳ lương tháng ${todayPeriod} đã bị khóa. Không thể chấm công vào kỳ đã chốt.`;
      showToast(`⚠️ ${msg}`);
      return { success: false, message: msg };
    }
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    let lat = forcedCoords?.latitude;
    let lng = forcedCoords?.longitude;

    if (lat === undefined || lng === undefined) {
      try {
        const gps = await getCurrentGpsPosition(8000);
        lat = gps.latitude;
        lng = gps.longitude;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Không thể lấy tọa độ GPS từ thiết bị.';
        showToast(errMsg);
        return { success: false, message: errMsg };
      }
    }

    const distance = calculateGpsDistanceMeters(lat, lng, locConfig.latitude, locConfig.longitude);
    const radiusLimit = locConfig.radiusMeters || 2;
    const isWithinRadius = !locConfig.enabled || distance <= radiusLimit;

    if (!isWithinRadius) {
      const msg = `Chấm công thất bại! Bạn đang cách vị trí văn phòng ${distance}m (Yêu cầu phải trong bán kính ≤ ${radiusLimit}m).`;
      addAuditLog(
        currentUser?.name || 'Nhân viên',
        `Chấm công ngoài bán kính cho phép: ${distance}m > ${radiusLimit}m`,
        '1HRM GPS Block',
        'warning'
      );
      showToast(msg);
      return { success: false, distance, message: msg };
    }

    let createdRecord: AttendanceRecord | undefined;
    const hadExistingToday = Boolean(
      state.attendance.find((a) => a.employeeId === state.currentUserId && a.date === todayStr)
    );

    setState((prev) => {
      const existing = prev.attendance.find(
        (a) => a.employeeId === prev.currentUserId && a.date === todayStr
      );

      if (existing) {
        const workHours = calculateWorkHours(existing.checkIn, timeStr);
        const updated: AttendanceRecord = {
          ...existing,
          checkOut: timeStr,
          checkOutLat: lat,
          checkOutLng: lng,
          checkOutDistance: distance,
          workHours,
          verifiedWithinRadius: true,
          location: `${lat.toFixed(6)}, ${lng.toFixed(6)} (Cách VP: ${distance}m)`,
        };
        createdRecord = updated;
        return {
          ...prev,
          attendance: prev.attendance.map((a) => (a.id === existing.id ? updated : a)),
        };
      }

      const startMins = parseTimeToMinutes(pCfg.standardStartTime) ?? 8 * 60 + 30;
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const isLate = nowMins > startMins;
      const record: AttendanceRecord = {
        id: `attd-${Date.now()}`,
        employeeId: prev.currentUserId,
        date: todayStr,
        checkIn: timeStr,
        checkInLat: lat,
        checkInLng: lng,
        checkInDistance: distance,
        method: 'GPS',
        location: `${lat.toFixed(6)}, ${lng.toFixed(6)} (Cách VP: ${distance}m)`,
        status: isLate ? 'late' : 'on_time',
        verifiedWithinRadius: true,
        notes: `Định vị GPS chuẩn xác: Cách điểm quy định ${distance}m (≤ ${radiusLimit}m)`,
      };
      createdRecord = record;
      return { ...prev, attendance: [record, ...prev.attendance] };
    });

    const actionLabel = hadExistingToday ? 'Ra ca (Check-out)' : 'Vào ca (Check-in)';
    const successMsg = `Chấm công ${actionLabel} thành công lúc ${timeStr}! Khoảng cách tới vị trí văn phòng: ${distance}m (≤ ${radiusLimit}m).`;
    addAuditLog(
      currentUser?.name || 'Nhân viên',
      `Chấm công ${actionLabel} GPS thành công: ${distance}m`,
      '1HRM GPS Check-in',
      'info'
    );
    if (createdRecord) {
      dispatchGranularSync('/api/sync/attendance', { record: createdRecord });
    }
    showToast(successMsg);
    return { success: true, distance, message: successMsg, record: createdRecord };
  };

  const checkInToday = (method: AttendanceRecord['method'], location: string) => {
    const now = new Date();
    const todayStr = getLocalDateStr(now);
    const todayPeriod = todayStr.slice(0, 7);
    if (isPayrollPeriodLocked(todayPeriod)) {
      showToast(`⚠️ Kỳ lương tháng ${todayPeriod} đã bị khóa. Không thể chấm công vào kỳ đã chốt.`);
      return;
    }
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const pCfg = state.payrollConfig || DEFAULT_PAYROLL_CONFIG;
    const startMins = parseTimeToMinutes(pCfg.standardStartTime) ?? 8 * 60 + 30;
    const isLate = now.getHours() * 60 + now.getMinutes() > startMins;

    let syncedRecord: AttendanceRecord | undefined;
    setState((prev) => {
      const existing = prev.attendance.find((a) => a.employeeId === prev.currentUserId && a.date === todayStr);
      if (existing) {
        const workHours = calculateWorkHours(existing.checkIn, timeStr);
        const updated: AttendanceRecord = { ...existing, checkOut: timeStr, workHours, method, location };
        syncedRecord = updated;
        return {
          ...prev,
          attendance: prev.attendance.map((a) => (a.id === existing.id ? updated : a)),
        };
      }
      const record: AttendanceRecord = {
        id: `attd-${Date.now()}`,
        employeeId: prev.currentUserId,
        date: todayStr,
        checkIn: timeStr,
        method,
        location,
        status: isLate ? 'late' : 'on_time',
        verifiedWithinRadius: true,
      };
      syncedRecord = record;
      return { ...prev, attendance: [record, ...prev.attendance] };
    });
    if (syncedRecord) {
      dispatchGranularSync('/api/sync/attendance', { record: syncedRecord });
    }
    showToast(`Chấm công ${method} thành công lúc ${timeStr} (${todayStr})!`);
  };

  const updateAttendanceRecord = (recordId: string, patch: Partial<AttendanceRecord>) => {
    const targetRec = state.attendance.find((r) => r.id === recordId);
    const targetPeriod = (patch.date || targetRec?.date || '').slice(0, 7);
    if (targetPeriod && isPayrollPeriodLocked(targetPeriod)) {
      showToast(`⚠️ Kỳ lương tháng ${targetPeriod} đã bị khóa. Mở khóa trước khi đối soát công.`);
      return;
    }
    let syncedRecord: AttendanceRecord | undefined;
    setState((prev) => ({
      ...prev,
      attendance: prev.attendance.map((rec) => {
        if (rec.id !== recordId) return rec;
        const merged = { ...rec, ...patch };
        if (patch.checkIn !== undefined || patch.checkOut !== undefined) {
          const calcHours = calculateWorkHours(merged.checkIn, merged.checkOut);
          if (calcHours > 0) merged.workHours = calcHours;
        }
        syncedRecord = merged;
        return merged;
      }),
    }));
    if (syncedRecord) {
      dispatchGranularSync('/api/sync/attendance', { record: syncedRecord });
    }
    addAuditLog(
      currentUser?.name || 'Nhân sự (HR)',
      'Đối soát / Hiệu chỉnh bản ghi chấm công',
      recordId,
      'info'
    );
    showToast('Đã cập nhật & lưu đối soát chấm công!');
  };

  const addManualAttendanceRecord = (input: Omit<AttendanceRecord, 'id'>) => {
    const targetPeriod = (input.date || '').slice(0, 7);
    if (targetPeriod && isPayrollPeriodLocked(targetPeriod)) {
      showToast(`⚠️ Kỳ lương tháng ${targetPeriod} đã bị khóa. Không thể bổ sung chấm công.`);
      return;
    }
    const calcHours =
      input.workHours !== undefined
        ? input.workHours
        : input.status === 'leave'
        ? 8
        : calculateWorkHours(input.checkIn, input.checkOut);
    const newRecord: AttendanceRecord = {
      ...input,
      id: `attd-hr-${Date.now()}`,
      workHours: calcHours,
      verifiedWithinRadius: input.verifiedWithinRadius ?? true,
      hrVerified: input.hrVerified ?? true,
    };
    setState((prev) => ({
      ...prev,
      attendance: [newRecord, ...prev.attendance],
    }));
    dispatchGranularSync('/api/sync/attendance', { record: newRecord });
    addAuditLog(
      currentUser?.name || 'Nhân sự (HR)',
      'Bổ sung bản ghi chấm công / nghỉ phép',
      `${input.employeeId} (${input.date})`,
      'info'
    );
    showToast(`Đã bổ sung dữ liệu chấm công ngày ${input.date}!`);
  };

  const moveDealStage = (dealId: string, stage: CrmDeal['stage']) => {
    const probMap: Record<CrmDeal['stage'], number> = {
      lead: 20,
      consulting: 40,
      quoted: 60,
      negotiation: 80,
      won: 100,
    };
    setState((prev) => ({
      ...prev,
      deals: prev.deals.map((d) =>
        d.id === dealId ? { ...d, stage, probability: probMap[stage], lastActivity: 'Vừa cập nhật giai đoạn' } : d
      ),
    }));
  };

  const createDeal = (title: string, companyName: string, contactName: string, contactPhone: string, value: number) => {
    const deal: CrmDeal = {
      id: `deal-${Date.now()}`,
      title,
      companyName,
      contactName,
      contactPhone,
      ownerId: state.currentUserId,
      stage: 'lead',
      value,
      probability: 20,
      expectedClose: '2026-12-20',
      source: 'Nhập trực tiếp 1CRM',
      lastActivity: 'Vừa khởi tạo cơ hội',
    };
    setState((prev) => ({ ...prev, deals: [deal, ...prev.deals] }));
    showToast(`Đã thêm cơ hội "${title}" vào phễu 1CRM!`);
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const toggleModuleEnabled = (id: ModuleId) => {
    setState((prev) => ({
      ...prev,
      modules: prev.modules.map((m) => (m.id === id && !m.locked ? { ...m, enabled: !m.enabled } : m)),
    }));
    showToast('Đã cập nhật cấu hình phân hệ No-code');
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState({
      currentUserId: 'emp-3',
      isLoggedOut: true,
      posts: SEED_POSTS,
      groups: SEED_GROUPS,
      channels: SEED_CHANNELS,
      messages: SEED_MESSAGES,
      projects: SEED_PROJECTS,
      tasks: SEED_TASKS,
      workflows: SEED_WORKFLOWS,
      attendance: SEED_ATTENDANCE,
    attendanceLocationConfig: DEFAULT_OFFICE_LOCATION,
      deals: SEED_DEALS,
      customers: SEED_CUSTOMERS,
      notifications: SEED_NOTIFICATIONS,
      modules: DEFAULT_MODULE_CONFIGS,
      employees: SEED_EMPLOYEES,
      auditLogs: DEFAULT_AUDIT_LOGS,
      securityPolicy: DEFAULT_SECURITY_POLICY,
      departmentPermissions: DEFAULT_DEPARTMENT_PERMISSIONS,
      callHistory: DEFAULT_CALL_HISTORY,
      alertRules: DEFAULT_ALERT_RULES,
      insuranceConfig: DEFAULT_INSURANCE_CONFIG,
      payrollConfig: DEFAULT_PAYROLL_CONFIG,
      payrollAdjustments: [],
      hrContracts: SEED_HR_CONTRACTS,
      companyAssets: SEED_ASSETS,
      companyDocuments: SEED_DOCUMENTS,
      warehouseItems: SEED_WAREHOUSE_ITEMS,
      crmContracts: SEED_CRM_CONTRACTS,
      financeTransactions: SEED_FINANCE_TXNS,
      meetings: SEED_MEETINGS,
      jobPostings: SEED_JOB_POSTINGS,
      candidates: SEED_CANDIDATES,
      signDocuments: SEED_SIGN_DOCUMENTS,
      aiStatus: DEFAULT_AI_STATUS,
      caStatus: DEFAULT_CA_STATUS,
    });
    setActiveCall(null);
    showToast('Đã khôi phục toàn bộ dữ liệu mẫu 1Tech!');
  };

  const departmentPermissions = state.departmentPermissions || DEFAULT_DEPARTMENT_PERMISSIONS;

  const currentDeptPermission: DepartmentPermission =
    departmentPermissions.find((d) => d.department === currentUser.department) || {
      department: currentUser.department,
      allowedModules: ['social', 'chat', 'work'],
      canViewAllDepartments: false,
      canPostOfficial: false,
      canApproveWorkflow: false,
      canViewAllPayroll: false,
    };

  const canAccessModule = (modId: ModuleId): boolean => {
    const modEnabled = state.modules.find((m) => m.id === modId)?.enabled ?? true;
    if (!modEnabled) return false;
    // Mọi nhân viên đều được vào 1HRM để chấm công GPS & xem Phiếu lương cá nhân (giới hạn quyền ở tầng tab)
    if (modId === 'hrm') return true;
    return currentDeptPermission.allowedModules.includes(modId);
  };

  useEffect(() => {
    if (!state.isLoggedOut && currentUser.isLocked) {
      setState((prev) => ({ ...prev, isLoggedOut: true }));
    }
  }, [currentUser.isLocked, state.isLoggedOut]);

  useEffect(() => {
    if (!canAccessModule(activeModule)) {
      setActiveModule('social');
    }
  }, [currentUser.department, departmentPermissions, state.modules, activeModule]);

  const addAuditLog = (
    actor: string,
    action: string,
    target: string,
    severity: AuditLogEntry['severity'] = 'info'
  ) => {
    const now = new Date();
    const stamp = `${now.toLocaleDateString('vi-VN')} ${now.toLocaleTimeString('vi-VN', { hour12: false })}`;
    const entry: AuditLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: stamp,
      actor,
      action,
      target,
      ip: '10.0.0.1 (IT-Console)',
      severity,
    };
    setState((prev) => ({
      ...prev,
      auditLogs: [entry, ...(prev.auditLogs || [])].slice(0, 100),
    }));
  };

  const addEmployee = (input: {
    userId: string;
    name: string;
    role: string;
    department: string;
    branch: string;
    email: string;
    phone: string;
    password?: string;
  }): { ok: boolean; error?: string } => {
    const rawId = (input.userId || '').trim();
    if (!rawId) {
      return { ok: false, error: 'Vui lòng nhập ID User (Mã nhân viên / ID định danh).' };
    }
    const cleanId = rawId.toLowerCase();
    if (!/^[a-zA-Z0-9._-]+$/.test(rawId)) {
      return {
        ok: false,
        error: 'ID User chỉ được chứa chữ cái, chữ số, gạch ngang (-), gạch dưới (_) hoặc dấu chấm (.), không chứa khoảng trắng.',
      };
    }

    // Check duplicate ID user against all existing employees (id, code, handle)
    const duplicateId = state.employees.some(
      (e) =>
        (e.id && e.id.toLowerCase() === cleanId) ||
        (e.code && e.code.toLowerCase() === cleanId) ||
        (e.handle && e.handle.toLowerCase() === cleanId)
    );
    if (duplicateId) {
      return {
        ok: false,
        error: `ID User "${rawId}" đã tồn tại trong hệ thống. Vui lòng chọn một ID khác (ID không được trùng lặp).`,
      };
    }

    const cleanEmail = input.email.trim().toLowerCase();
    if (!cleanEmail) {
      return { ok: false, error: 'Vui lòng nhập Email công ty cho nhân sự.' };
    }
    const duplicateEmail = state.employees.some(
      (e) => e.email.toLowerCase() === cleanEmail
    );
    if (duplicateEmail) {
      return {
        ok: false,
        error: `Email "${input.email.trim()}" đã được đăng ký cho một tài khoản khác.`,
      };
    }

    const parts = input.name.trim().split(/\s+/);
    const initials =
      parts.length >= 2
        ? `${parts[parts.length - 2][0]}${parts[parts.length - 1][0]}`.toUpperCase()
        : input.name.slice(0, 2).toUpperCase();
    const handleBase = rawId.toLowerCase();
    const colors = ['#2563EB', '#16A34A', '#0D9488', '#EA580C', '#7C3AED', '#0284C7'];

    const newEmpId = rawId.toLowerCase();
    const newEmpCode = rawId.toUpperCase();
    const newEmp: Employee = {
      id: newEmpId,
      code: newEmpCode,
      name: input.name.trim(),
      handle: handleBase,
      role: input.role.trim() || 'Chuyên viên',
      department: input.department,
      branch: input.branch,
      email: input.email.trim(),
      phone: input.phone.trim() || '0900 123 456',
      avatarColor: colors[state.employees.length % colors.length],
      initials,
      status: 'online',
      joinDate: new Date().toISOString().slice(0, 10),
      birthday: '01-01',
      yearsOfService: 0,
      kudosPoints: 50,
      baseSalary: 22000000,
      allowance: 2500000,
      kpiScore: 90,
      contractType: 'Hợp đồng Thử việc 2 tháng',
      assets: ['Laptop cấp mới (IT Provisioned)'],
      password: input.password?.trim() || '123456',
      isLocked: false,
    };
    setState((prev) => ({
      ...prev,
      employees: [...prev.employees, newEmp],
      channels: prev.channels.map((c) =>
        c.id === 'ch-general' && !c.participantIds.includes(newEmp.id)
          ? { ...c, participantIds: [...c.participantIds, newEmp.id] }
          : c
      ),
    }));
    addAuditLog('ADMIN (IT)', 'Cấp phát tài khoản & mật khẩu nhân sự mới', `${newEmp.code} (ID: ${newEmp.id}) — ${newEmp.name} (${newEmp.department})`, 'info');
    showToast(`Đã tạo tài khoản ${newEmp.name} (ID: ${newEmp.id})`);
    return { ok: true };
  };

  const adminUpdateEmployee = (
    empId: string,
    patch: Partial<Employee>
  ) => {
    const target = state.employees.find((e) => e.id === empId);
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) => (e.id === empId ? { ...e, ...patch } : e)),
    }));
    if (target) {
      const detailInfo = [
        patch.name && `Tên: ${patch.name}`,
        patch.department && `Phòng ban: ${patch.department}`,
        patch.branch && `Cơ sở: ${patch.branch}`,
        patch.role && `Chức vụ: ${patch.role}`,
        patch.isLocked !== undefined && (patch.isLocked ? 'Khóa tài khoản' : 'Mở khóa'),
      ].filter(Boolean).join(' | ');
      addAuditLog('ADMIN (IT)', 'Cập nhật hồ sơ & quyền nhân sự (IAM)', `${target.code} — ${patch.name || target.name}${detailInfo ? ` (${detailInfo})` : ''}`, 'warning');
      showToast(`Đã cập nhật thông tin nhân sự ${patch.name || target.name}`);
    }
    void syncNowToDb();
  };

  const updateDepartmentPermission = (department: string, patch: Partial<DepartmentPermission>) => {
    setState((prev) => ({
      ...prev,
      departmentPermissions: (prev.departmentPermissions || DEFAULT_DEPARTMENT_PERMISSIONS).map((dp) =>
        dp.department === department ? { ...dp, ...patch } : dp
      ),
    }));
    addAuditLog('ADMIN (IT)', 'Cập nhật phân quyền bộ phận', department, 'warning');
    showToast(`Đã lưu phân quyền cho ${department}`);
  };

  const addDepartmentPermission = (input: DepartmentPermission): { ok: boolean; error?: string } => {
    const cleanName = input.department.trim();
    if (!cleanName) return { ok: false, error: 'Tên bộ phận không được để trống.' };
    const existing = (state.departmentPermissions || DEFAULT_DEPARTMENT_PERMISSIONS).some(
      (d) => d.department.toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) {
      return { ok: false, error: 'Bộ phận này đã tồn tại trong hệ thống.' };
    }
    const newDept: DepartmentPermission = { ...input, department: cleanName };
    setState((prev) => ({
      ...prev,
      departmentPermissions: [...(prev.departmentPermissions || DEFAULT_DEPARTMENT_PERMISSIONS), newDept],
    }));
    addAuditLog('ADMIN (IT)', 'Tạo bộ phận / phòng ban mới', cleanName, 'info');
    showToast(`Đã tạo bộ phận "${cleanName}"!`);
    return { ok: true };
  };

  const deleteDepartmentPermission = (department: string) => {
    const hasMembers = state.employees.some((e) => e.department === department);
    if (hasMembers) {
      showToast('Không thể xóa bộ phận đang có nhân sự trực thuộc.');
      return;
    }
    setState((prev) => ({
      ...prev,
      departmentPermissions: (prev.departmentPermissions || DEFAULT_DEPARTMENT_PERMISSIONS).filter(
        (dp) => dp.department !== department
      ),
    }));
    addAuditLog('ADMIN (IT)', 'Xóa bộ phận trống', department, 'warning');
    showToast(`Đã xóa bộ phận "${department}"`);
  };

  const updateEmployeeStatus = (empId: string, status: Employee['status']) => {
    const target = state.employees.find((e) => e.id === empId);
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) => (e.id === empId ? { ...e, status } : e)),
    }));
    if (target) {
      addAuditLog('ADMIN (IT)', `Đổi trạng thái phiên (${status})`, `${target.name} (${target.code})`, 'info');
    }
  };

  const deleteEmployee = (empId: string) => {
    if (state.employees.length <= 1) return;
    const target = state.employees.find((e) => e.id === empId);
    setState((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.id !== empId),
      currentUserId: prev.currentUserId === empId ? prev.employees.find((e) => e.id !== empId)!.id : prev.currentUserId,
    }));
    if (target) {
      addAuditLog('ADMIN (IT)', 'Thu hồi & xóa tài khoản nhân sự', `${target.code} — ${target.name}`, 'critical');
      showToast(`Đã thu hồi tài khoản ${target.name}`);
    }
  };

  const deletePost = (postId: string) => {
    const target = state.posts.find((p) => p.id === postId);
    setState((prev) => ({
      ...prev,
      posts: prev.posts.filter((p) => p.id !== postId),
    }));
    const actor = currentUser ? `${currentUser.name} (${currentUser.role})` : 'ADMIN (IT)';
    addAuditLog(actor, 'Xóa bài viết trên Mạng nội bộ', target?.title || target?.content?.slice(0, 50) || postId, 'warning');
    showToast('Đã xóa bài viết thành công');
    void syncNowToDb();
  };

  const deleteChatMessage = (msgId: string) => {
    const target = state.messages.find((m) => m.id === msgId);
    setState((prev) => ({
      ...prev,
      messages: prev.messages.filter((m) => m.id !== msgId),
    }));
    addAuditLog(
      'ADMIN (IT)',
      'Xóa / Kiểm duyệt tin nhắn 1Chat',
      target ? `${target.channelId}: ${target.content.slice(0, 50)}` : msgId,
      'critical'
    );
    showToast('Đã gỡ tin nhắn vi phạm khỏi 1Chat!');
  };

  const togglePinChatMessage = (msgId: string) => {
    setState((prev) => ({
      ...prev,
      messages: prev.messages.map((m) => (m.id === msgId ? { ...m, isPinned: !m.isPinned } : m)),
    }));
    addAuditLog('ADMIN (IT)', 'Ghim / Bỏ ghim tin nhắn 1Chat', msgId, 'info');
    showToast('Đã cập nhật trạng thái ghim tin nhắn!');
  };

  const updateSecurityPolicy = (patch: Partial<SecurityPolicy>) => {
    setState((prev) => ({
      ...prev,
      securityPolicy: { ...(prev.securityPolicy || DEFAULT_SECURITY_POLICY), ...patch },
    }));
    addAuditLog('ADMIN (IT)', 'Cập nhật chính sách bảo mật hệ thống', Object.keys(patch).join(', '), 'warning');
    showToast('Đã lưu cấu hình bảo mật IT');
  };

  const importSystemBackup = (jsonStr: string): boolean => {
    try {
      const parsed = JSON.parse(jsonStr) as PersistedState;
      if (!parsed.employees || !parsed.posts || !parsed.modules) return false;
      setState({
        ...parsed,
        auditLogs: parsed.auditLogs || DEFAULT_AUDIT_LOGS,
        securityPolicy: parsed.securityPolicy || DEFAULT_SECURITY_POLICY,
        departmentPermissions: parsed.departmentPermissions || DEFAULT_DEPARTMENT_PERMISSIONS,
      });
      addAuditLog('ADMIN (IT)', 'Khôi phục dữ liệu từ bản sao lưu JSON', 'Full System Snapshot', 'critical');
      showToast('Đã khôi phục dữ liệu từ tệp Backup!');
      return true;
    } catch {
      return false;
    }
  };

  const loginWithPassword = async (
    identifier: string,
    password: string,
    otpCode?: string
  ): Promise<{
    ok: boolean;
    error?: string;
    requires2FA?: boolean;
    tempOtp?: string;
    employeeName?: string;
  }> => {
    const idClean = identifier.trim().toLowerCase();
    if (!idClean || !password) {
      return { ok: false, error: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu.' };
    }

    const isMaintenance = Boolean(state.securityPolicy?.maintenanceMode);
    const require2FA = Boolean(state.securityPolicy?.require2FA);

    // Try authoritative SQLite backend login first (critical for external networks & newly created accounts)
    let backendReachable = false;
    const tryRemoteLogin = async (loginEndpoint: string) => {
      const res = await fetchWithTimeout(
        loginEndpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: identifier.trim(), password }),
        },
        4500
      );
      backendReachable = true;
      return (await res.json()) as {
        initialized?: boolean;
        ok?: boolean;
        error?: string;
        token?: string;
        employee?: Employee;
        state?: Partial<PersistedState>;
      };
    };

    let targetEmp: Employee | null = null;
    let remoteState: Partial<PersistedState> | null = null;
    let remoteToken: string | null = null;

    try {
      let data: Awaited<ReturnType<typeof tryRemoteLogin>> | null = null;
      try {
        data = await tryRemoteLogin(apiUrl('/api/auth/login'));
      } catch {
        if (isNativeAndroid()) {
          const fallbackBase = await resolveWorkingServerUrl(2500);
          if (fallbackBase) {
            data = await tryRemoteLogin(`${fallbackBase}/api/auth/login`);
          }
        }
      }

      if (data?.initialized) {
        if (!data.ok || !data.employee) {
          return { ok: false, error: data.error || 'Tài khoản hoặc mật khẩu không chính xác.' };
        }
        targetEmp = data.employee;
        remoteState = data.state || null;
        remoteToken = data.token || null;
      }
    } catch {
      // Fallback handled below
    }

    if (!targetEmp) {
      const found =
        state.employees.find((e) => (e.id && e.id.toLowerCase() === idClean)) ||
        state.employees.find((e) => e.email.toLowerCase() === idClean) ||
        state.employees.find((e) => e.handle.toLowerCase() === idClean) ||
        state.employees.find((e) => e.code.toLowerCase() === idClean);
      if (!found) {
        if (!backendReachable) {
          return {
            ok: false,
            error: isNativeAndroid()
              ? `Không kết nối được tới máy chủ SQLite (${getConfiguredServerUrl()}). Nếu dùng 4G hãy kiểm tra Tunnel 2office.dpdns.org; nếu dùng Wi-Fi công ty hãy kiểm tra Firewall cổng 3001 hoặc bấm "Đổi URL".`
              : 'Không kết nối được tới máy chủ SQLite (port 3001) và tài khoản không có trong dữ liệu cục bộ.',
          };
        }
        addAuditLog(idClean, 'Đăng nhập thất bại (Không tìm thấy tài khoản)', idClean, 'warning');
        return { ok: false, error: 'Tài khoản không tồn tại trong hệ thống.' };
      }
      if (found.isLocked) {
        addAuditLog(found.name, 'Từ chối đăng nhập (Tài khoản đang bị khóa)', found.email, 'critical');
        return { ok: false, error: 'Tài khoản này đang bị Quản trị viên IT khóa. Vui lòng liên hệ IT.' };
      }
      if ((found.password || '123456') !== password) {
        addAuditLog(found.name, 'Đăng nhập sai mật khẩu', found.email, 'warning');
        return { ok: false, error: 'Mật khẩu không chính xác.' };
      }
      targetEmp = found;
    }

    // 1. CHECK MAINTENANCE MODE
    if (isMaintenance && targetEmp.id !== 'ADMIN' && targetEmp.department !== 'Công nghệ thông tin') {
      addAuditLog(targetEmp.name, 'Từ chối đăng nhập (Chế độ Bảo trì Hệ thống)', targetEmp.email, 'warning');
      return {
        ok: false,
        error: '⚠️ Hệ thống đang bảo trì kỹ thuật định kỳ. Vui lòng quay lại sau.',
      };
    }

    // 2. CHECK 2FA / OTP ENFORCEMENT
    if (require2FA) {
      const cleanOtp = (otpCode || '').trim();
      const pending = pendingOtpMapRef.current.get(targetEmp.id);
      if (!cleanOtp) {
        const code = Math.floor(100000 + Math.random() * 900000).toString();
        pendingOtpMapRef.current.set(targetEmp.id, {
          code,
          expiresAt: Date.now() + 120000,
          emp: targetEmp,
        });
        return {
          ok: false,
          requires2FA: true,
          tempOtp: code,
          employeeName: targetEmp.name,
        };
      }

      const isOtpValid = cleanOtp === '123456' || (pending && pending.code === cleanOtp && Date.now() <= pending.expiresAt);
      if (!isOtpValid) {
        return {
          ok: false,
          requires2FA: true,
          tempOtp: pending?.code || '123456',
          employeeName: targetEmp.name,
          error: 'Mã xác thực OTP không chính xác hoặc đã hết hạn.',
        };
      }
      pendingOtpMapRef.current.delete(targetEmp.id);
    }

    // COMPLETE LOGIN
    if (remoteState) {
      skipNextSyncRef.current = true;
    }
    setState((prev) => ({
      ...prev,
      ...(remoteState || {}),
      currentUserId: targetEmp!.id,
      isLoggedOut: false,
      employees: (remoteState?.employees || prev.employees).map((e) =>
        e.id === targetEmp!.id ? { ...e, status: 'online' } : e
      ),
    }));
    setActiveModule('social');
    try {
      sessionStorage.removeItem('oneoffice_it_admin_authed');
      sessionStorage.removeItem('oneoffice_admin_token');
      if (remoteToken) {
        sessionStorage.setItem('oneoffice_session_token', remoteToken);
      } else {
        sessionStorage.removeItem('oneoffice_session_token');
      }
    } catch {
      // Ignore
    }
    setDbStatus({ connected: true, lastSyncAt: new Date().toISOString(), syncing: false });
    addAuditLog(targetEmp.name, 'Đăng nhập thành công', `${targetEmp.email} (${targetEmp.department})`, 'info');
    showToast(`Xin chào ${targetEmp.name} (${targetEmp.department})!`);
    return { ok: true };
  };

  const changeMyPassword = (oldPass: string, newPass: string): { ok: boolean; error?: string } => {
    const minLen = state.securityPolicy?.passwordMinLength || 8;
    if (newPass.trim().length < minLen) {
      return {
        ok: false,
        error: `Mật khẩu mới phải có tối thiểu ${minLen} ký tự theo chính sách bảo mật hệ thống.`,
      };
    }
    const token = sessionStorage.getItem('oneoffice_session_token') || '';
    if (token) {
      fetch(apiUrl('/api/auth/change-password'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ oldPassword: oldPass, newPassword: newPass }),
      })
        .then(async (res) => {
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            showToast(data.error || 'Mật khẩu hiện tại không đúng.');
          } else {
            showToast('Đã đổi mật khẩu tài khoản thành công!');
          }
        })
        .catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) => (e.id === currentUser.id ? { ...e, password: newPass } : e)),
    }));
    addAuditLog(currentUser.name, 'Người dùng tự đổi mật khẩu riêng', currentUser.email, 'info');
    showToast('Đã lưu cập nhật mật khẩu mới!');
    return { ok: true };
  };

  const clearDemoAnswerTimer = () => {
    if (demoAnswerTimerRef.current !== null) {
      window.clearTimeout(demoAnswerTimerRef.current);
      demoAnswerTimerRef.current = null;
    }
  };

  const recordCallFinish = (call: CallSession, finalStatus: 'completed' | 'missed' | 'declined', durationSeconds: number) => {
    const now = new Date();
    const stamp = `Hôm nay ${now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
    const historyEntry: CallHistoryRecord = {
      id: call.id,
      channelId: call.channelId,
      channelName: call.channelName,
      mode: call.mode,
      callerId: call.callerId,
      participantIds: call.participantIds,
      status: finalStatus,
      durationSeconds,
      timestamp: stamp,
    };
    const mins = String(Math.floor(durationSeconds / 60)).padStart(2, '0');
    const secs = String(durationSeconds % 60).padStart(2, '0');
    const summaryLabel =
      finalStatus === 'completed'
        ? `${call.mode === 'video' ? 'Cuộc gọi Video' : 'Cuộc gọi thoại'} đã kết thúc • ${mins}:${secs}`
        : finalStatus === 'declined'
        ? `${call.mode === 'video' ? 'Cuộc gọi Video' : 'Cuộc gọi thoại'} bị từ chối`
        : `${call.mode === 'video' ? 'Cuộc gọi Video' : 'Cuộc gọi thoại'} nhỡ`;

    const callMsg: ChatMessage = {
      id: `msg-call-${Date.now()}`,
      channelId: call.channelId,
      senderId: call.callerId,
      content: summaryLabel,
      createdAt: now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      callRecord: {
        mode: call.mode,
        durationSeconds,
        status: finalStatus,
      },
    };

    setState((prev) => {
      if ((prev.callHistory || []).some((h) => h.id === call.id)) return prev;
      return {
        ...prev,
        callHistory: [historyEntry, ...(prev.callHistory || [])].slice(0, 50),
        messages: [...prev.messages, callMsg],
        channels: prev.channels.map((c) =>
          c.id === call.channelId ? { ...c, lastMessageAt: 'Vừa xong' } : c
        ),
      };
    });
  };

  const NO_DEMO_CALL_EMAILS = new Set(['van@1office.com', 'phong@1office.com', 'van@1tech.vn', 'phong@1tech.vn']);

  const postCallSignal = (payload: Record<string, unknown>, explicitTargets?: string[]) => {
    const envelope = { ...payload, from: currentUser.id };
    try {
      signalChannelRef.current?.postMessage(envelope);
    } catch {
      // Ignore BroadcastChannel errors
    }
    const cur = activeCallRef.current;
    const callObj = (payload.call as CallSession | undefined) || cur;
    const targets =
      explicitTargets ||
      (callObj ? callObj.participantIds.filter((id) => id !== currentUser.id) : []);
    if (targets.length > 0) {
      fetch(apiUrl('/api/calls/signal'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...envelope, targetUserIds: targets }),
      }).catch(() => {});
    }
  };

  useEffect(() => {
    const handleSignalData = (data: Record<string, unknown> | null) => {
      if (!data || typeof data.type !== 'string') return;
      if (data.from && data.from === currentUser.id) return;
      const cur = activeCallRef.current;

      if (data.type === 'call-invite') {
        const incoming = data.call as CallSession | undefined;
        if (!incoming) return;
        if (state.isLoggedOut) return;
        if (incoming.callerId === currentUser.id) return;
        if (!incoming.participantIds.includes(currentUser.id)) return;
        if (cur?.id === incoming.id) return;
        if (cur) {
          postCallSignal({ type: 'call-decline', callId: incoming.id, by: currentUser.id }, [incoming.callerId]);
          return;
        }
        setActiveCall({
          ...incoming,
          status: 'ringing_in',
          isMinimized: false,
          isRealPeer: true,
        });
        const caller = stateRef.current.employees.find((e) => e.id === incoming.callerId);
        void showAppNotification({
          title: `Cuộc gọi ${incoming.mode === 'video' ? 'Video' : 'Thoại'} đến`,
          body: `${caller?.name || incoming.channelName} đang gọi cho bạn trên 1Tech`,
          tag: `call-${incoming.id}`,
          channelType: 'messages',
        });
      } else if (data.type === 'call-accept') {
        const callId = data.callId as string;
        const mode = (data.mode as CallMode | undefined) || cur?.mode || 'audio';
        if (cur && cur.id === callId && cur.status === 'ringing_out') {
          clearDemoAnswerTimer();
          playCallChime('connected');
          setActiveCall({
            ...cur,
            mode,
            status: 'connected',
            connectedAtMs: Date.now(),
            isRealPeer: true,
          });
        }
      } else if (data.type === 'call-decline') {
        const callId = data.callId as string;
        if (cur && cur.id === callId) {
          clearDemoAnswerTimer();
          recordCallFinish(cur, 'declined', 0);
          playCallChime('ended');
          setActiveCall(null);
          showToast('Đồng nghiệp đang bận và đã từ chối cuộc gọi.');
        }
      } else if (data.type === 'call-end') {
        const callId = data.callId as string;
        if (cur && cur.id === callId) {
          clearDemoAnswerTimer();
          const duration = cur.connectedAtMs ? Math.max(1, Math.round((Date.now() - cur.connectedAtMs) / 1000)) : 0;
          recordCallFinish(cur, cur.status === 'connected' ? 'completed' : 'missed', duration);
          playCallChime('ended');
          setActiveCall(null);
          showToast('Cuộc gọi đã kết thúc.');
        }
      } else if (data.type === 'call-mode') {
        const callId = data.callId as string;
        const mode = data.mode as CallMode;
        if (cur && cur.id === callId) {
          setActiveCall({ ...cur, mode });
        }
      } else if (data.type === 'chat-message') {
        const incomingMsg = data.message as ChatMessage | undefined;
        const incomingCh = data.channel as ChatChannel | undefined;
        if (!incomingMsg || !incomingMsg.id || incomingMsg.senderId === currentUser.id) return;
        const isCurrentlyViewing =
          activeModuleRef.current === 'chat' && activeChatChannelIdRef.current === incomingMsg.channelId;

        skipNextSyncRef.current = true;
        setState((prev) => {
          if (prev.messages.some((m) => m.id === incomingMsg.id)) {
            return prev;
          }
          const hasCh = prev.channels.some((c) => c.id === incomingMsg.channelId);
          const baseChannels = hasCh
            ? prev.channels
            : incomingCh
              ? [{ ...incomingCh, unreadCount: 0 }, ...prev.channels]
              : prev.channels;

          return {
            ...prev,
            messages: [...prev.messages, incomingMsg],
            channels: baseChannels.map((c) =>
              c.id === incomingMsg.channelId
                ? {
                    ...c,
                    lastMessageAt: incomingMsg.createdAt,
                    unreadCount: isCurrentlyViewing ? 0 : (c.unreadCount || 0) + 1,
                  }
                : c
            ),
          };
        });

        const sender = stateRef.current.employees.find((e) => e.id === incomingMsg.senderId);
        const shouldNotify =
          !isCurrentlyViewing || (typeof document !== 'undefined' && document.hidden);
        if (shouldNotify && !state.isLoggedOut) {
          void showAppNotification({
            title: `${sender?.name || 'Tin nhắn mới'} (1Chat)`,
            body: incomingMsg.content,
            tag: `chat-${incomingMsg.channelId}`,
            channelType: 'messages',
          });
        }
        if (!isCurrentlyViewing && !state.isLoggedOut) {
          showToast(
            `Tin nhắn mới từ ${sender?.name || 'đồng nghiệp'}: ${incomingMsg.content.slice(0, 42)}`
          );
        }
      } else if (data.type === 'db-updated') {
        if (data.clientId && data.clientId === tabClientIdRef.current) return;
        void refreshFromDb();
      } else if (data.type.startsWith('webrtc-')) {
        window.dispatchEvent(new CustomEvent('1office-webrtc-signal', { detail: data }));
      }
    };

    const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CALL_SIGNAL_CHANNEL) : null;
    signalChannelRef.current = bc;
    if (bc) {
      bc.onmessage = (event) => handleSignalData(event.data as Record<string, unknown> | null);
    }

    let es: EventSource | null = null;
    if (!state.isLoggedOut && typeof EventSource !== 'undefined') {
      es = new EventSource(apiUrl(`/api/calls/stream?userId=${encodeURIComponent(currentUser.id)}`));
      es.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data) as Record<string, unknown>;
          handleSignalData(parsed);
        } catch {
          // Ignore malformed keepalive frames
        }
      };
    }

    return () => {
      bc?.close();
      signalChannelRef.current = null;
      es?.close();
    };
  }, [currentUser.id, state.isLoggedOut]);

  const launchOutgoingCall = (ch: ChatChannel, displayName: string, mode: CallMode) => {
    const isRealAccountCall = ch.participantIds.some((pid) => {
      const emp = state.employees.find((e) => e.id === pid);
      return emp ? NO_DEMO_CALL_EMAILS.has(emp.email.toLowerCase()) : false;
    });

    const session: CallSession = {
      id: `call-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      channelId: ch.id,
      channelName: displayName,
      isGroup: ch.type === 'group',
      mode,
      status: 'ringing_out',
      callerId: currentUser.id,
      participantIds: ch.participantIds,
      startedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      isMinimized: false,
      isRealPeer: isRealAccountCall,
    };

    setActiveChatChannelId(ch.id);
    setActiveCall(session);
    postCallSignal({ type: 'call-invite', call: session }, ch.participantIds.filter((id) => id !== currentUser.id));

    clearDemoAnswerTimer();
    if (!isRealAccountCall) {
      demoAnswerTimerRef.current = window.setTimeout(() => {
        setActiveCall((prev) => {
          if (!prev || prev.id !== session.id || prev.status !== 'ringing_out') return prev;
          playCallChime('connected');
          return {
            ...prev,
            status: 'connected',
            connectedAtMs: Date.now(),
            isRealPeer: false,
          };
        });
      }, 2200);
    } else {
      // Real account-to-account call: ring genuinely up to 45s without fake demo answer
      demoAnswerTimerRef.current = window.setTimeout(() => {
        if (activeCallRef.current?.id === session.id && activeCallRef.current.status === 'ringing_out') {
          endCall('missed');
          showToast(`${displayName} không nhấc máy.`);
        }
      }, 45000);
    }
  };

  const startCall = (channelId: string, mode: CallMode) => {
    if (activeCallRef.current) {
      setActiveCall((prev) => (prev ? { ...prev, isMinimized: false } : prev));
      showToast('Bạn đang trong một cuộc gọi khác.');
      return;
    }
    const ch = state.channels.find((c) => c.id === channelId);
    if (!ch) return;
    const peer =
      ch.type === 'dm'
        ? state.employees.find((e) => e.id !== currentUser.id && ch.participantIds.includes(e.id))
        : undefined;
    launchOutgoingCall(ch, ch.type === 'dm' ? peer?.name || ch.name : ch.name, mode);
  };

  const ensureDirectChannel = (employeeId: string): { channel: ChatChannel; targetEmp: Employee } | null => {
    const targetEmp = state.employees.find((e) => e.id === employeeId);
    if (!targetEmp) return null;
    const existingDm = state.channels.find(
      (c) =>
        c.type === 'dm' &&
        c.participantIds.includes(currentUser.id) &&
        c.participantIds.includes(employeeId)
    );
    if (existingDm) {
      return { channel: existingDm, targetEmp };
    }
    const newCh: ChatChannel = {
      id: `ch-dm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: 'dm',
      name: targetEmp.name,
      participantIds: [currentUser.id, employeeId],
      unreadCount: 0,
      lastMessageAt: 'Vừa xong',
    };
    setState((prev) => ({
      ...prev,
      channels: [newCh, ...prev.channels],
    }));
    return { channel: newCh, targetEmp };
  };

  const openDirectChatWithUser = (employeeId: string, openFullChat = true) => {
    if (!canAccessModule('chat')) {
      showToast('Phòng ban của bạn chưa được cấp quyền sử dụng 1Chat.');
      return;
    }
    if (employeeId === currentUser.id) {
      setProfileEmployeeId(currentUser.id);
      return;
    }
    const ensured = ensureDirectChannel(employeeId);
    if (!ensured) return;
    setActiveChatChannelId(ensured.channel.id);
    if (openFullChat) {
      setMiniChatOpen(false);
      setActiveModule('chat');
    } else if (activeModule !== 'chat') {
      setMiniChatOpen(true);
    }
  };

  const createChatGroup = (
    name: string,
    participantIds: string[],
    departmentTag?: string,
    description?: string
  ): ChatChannel => {
    const trimmedName = name.trim();
    const uniqueParticipants = Array.from(
      new Set([stateRef.current.currentUserId, ...participantIds.filter(Boolean)])
    );
    const newCh: ChatChannel = {
      id: `ch-grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName || 'Nhóm trò chuyện mới',
      type: 'group',
      departmentTag: departmentTag?.trim() || undefined,
      description: description?.trim() || undefined,
      participantIds: uniqueParticipants,
      adminIds: [stateRef.current.currentUserId],
      unreadCount: 0,
      lastMessageAt: 'Vừa xong',
    };

    const initialMsg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      channelId: newCh.id,
      senderId: stateRef.current.currentUserId,
      content: `🎉 ${currentUser.name} đã tạo nhóm chat "${newCh.name}" với ${uniqueParticipants.length} thành viên.`,
      createdAt: `${new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
      reactions: { '👏': [stateRef.current.currentUserId] },
    };

    setState((prev) => ({
      ...prev,
      channels: [newCh, ...prev.channels],
      messages: [...prev.messages, initialMsg],
      activeChatChannelId: newCh.id,
    }));

    // Broadcast SSE signal to all participants and insert into SQLite
    const recipients = uniqueParticipants.filter((id) => id !== stateRef.current.currentUserId);
    void fetch(apiUrl('/api/calls/signal'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'chat-message',
        from: stateRef.current.currentUserId,
        targetUserIds: recipients,
        channel: newCh,
        message: initialMsg,
      }),
    }).catch(() => {});

    showToast(`Đã tạo nhóm chat "${newCh.name}" thành công!`);
    return newCh;
  };

  const addMembersToChatGroup = (channelId: string, memberIds: string[]) => {
    const ch = stateRef.current.channels.find((c) => c.id === channelId);
    if (!ch) return;
    const newMemberIds = memberIds.filter((id) => !ch.participantIds.includes(id));
    if (newMemberIds.length === 0) {
      showToast('Tất cả nhân sự được chọn đã có trong nhóm.');
      return;
    }
    const updatedParticipants = [...ch.participantIds, ...newMemberIds];
    const updatedCh: ChatChannel = {
      ...ch,
      participantIds: updatedParticipants,
      lastMessageAt: 'Vừa xong',
    };

    const memberNames = newMemberIds
      .map((id) => stateRef.current.employees.find((e) => e.id === id)?.name || id)
      .join(', ');

    const sysMsg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      channelId: channelId,
      senderId: stateRef.current.currentUserId,
      content: `👋 ${currentUser.name} đã thêm ${memberNames} vào nhóm chat.`,
      createdAt: `${new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
    };

    setState((prev) => ({
      ...prev,
      channels: prev.channels.map((c) => (c.id === channelId ? updatedCh : c)),
      messages: [...prev.messages, sysMsg],
    }));

    const recipients = updatedParticipants.filter((id) => id !== stateRef.current.currentUserId);
    void fetch(apiUrl('/api/calls/signal'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'chat-message',
        from: stateRef.current.currentUserId,
        targetUserIds: recipients,
        channel: updatedCh,
        message: sysMsg,
      }),
    }).catch(() => {});

    showToast(`Đã thêm ${newMemberIds.length} thành viên vào nhóm`);
  };

  const leaveChatGroup = (channelId: string) => {
    const ch = stateRef.current.channels.find((c) => c.id === channelId);
    if (!ch) return;
    const remainingParticipants = ch.participantIds.filter((id) => id !== currentUser.id);

    const leaveMsg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      channelId: channelId,
      senderId: stateRef.current.currentUserId,
      content: `🚪 ${currentUser.name} đã rời khỏi nhóm chat.`,
      createdAt: `${new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
    };

    const updatedCh: ChatChannel = {
      ...ch,
      participantIds: remainingParticipants,
      lastMessageAt: 'Vừa xong',
    };

    setState((prev) => {
      const nextVisible = prev.channels.filter((c) => c.id !== channelId && (currentDeptPermission.canViewAllDepartments || c.participantIds.includes(currentUser.id)));
      return {
        ...prev,
        channels: prev.channels.map((c) => (c.id === channelId ? updatedCh : c)),
        messages: [...prev.messages, leaveMsg],
        activeChatChannelId: nextVisible[0]?.id || '',
      };
    });

    if (remainingParticipants.length > 0) {
      void fetch(apiUrl('/api/calls/signal'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'chat-message',
          from: stateRef.current.currentUserId,
          targetUserIds: remainingParticipants,
          channel: updatedCh,
          message: leaveMsg,
        }),
      }).catch(() => {});
    }

    showToast(`Đã rời khỏi nhóm "${ch.name}"`);
  };

  const updateMyProfile = (
    patch: Partial<Pick<Employee, 'name' | 'phone' | 'bio' | 'avatarUrl' | 'avatarColor'>>
  ) => {
    const cleanName = patch.name !== undefined ? patch.name.trim() : undefined;
    let nextInitials: string | undefined;
    if (cleanName) {
      const parts = cleanName.split(/\s+/);
      nextInitials =
        parts.length >= 2
          ? `${parts[parts.length - 2][0]}${parts[parts.length - 1][0]}`.toUpperCase()
          : cleanName.slice(0, 2).toUpperCase();
    }
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) =>
        e.id === currentUser.id
          ? {
              ...e,
              ...patch,
              name: cleanName && cleanName.length > 0 ? cleanName : e.name,
              initials: nextInitials || e.initials,
            }
          : e
      ),
    }));
    addAuditLog(currentUser.name, 'Cập nhật Trang cá nhân / Ảnh đại diện', currentUser.email, 'info');
    showToast('Đã lưu cập nhật Trang cá nhân & Avatar!');
  };

  const startDirectCallWithUser = (employeeId: string, mode: CallMode) => {
    if (activeCallRef.current) {
      setActiveCall((prev) => (prev ? { ...prev, isMinimized: false } : prev));
      showToast('Bạn đang trong một cuộc gọi khác.');
      return;
    }
    if (employeeId === currentUser.id) {
      showToast('Không thể tự gọi cho chính mình.');
      return;
    }
    if (!canAccessModule('chat')) {
      showToast('Phòng ban của bạn chưa được cấp quyền sử dụng tính năng gọi 1Chat.');
      return;
    }
    const ensured = ensureDirectChannel(employeeId);
    if (!ensured) return;
    launchOutgoingCall(ensured.channel, ensured.targetEmp.name, mode);
  };

  const acceptCall = (asMode?: CallMode) => {
    const cur = activeCallRef.current;
    if (!cur || cur.status !== 'ringing_in') return;
    const finalMode = asMode || cur.mode;
    playCallChime('connected');
    setActiveCall({
      ...cur,
      mode: finalMode,
      status: 'connected',
      connectedAtMs: Date.now(),
      isRealPeer: true,
    });
    postCallSignal({ type: 'call-accept', callId: cur.id, calleeId: currentUser.id, mode: finalMode });
  };

  const declineCall = () => {
    const cur = activeCallRef.current;
    if (!cur) return;
    postCallSignal({ type: 'call-decline', callId: cur.id, by: currentUser.id });
    recordCallFinish(cur, 'declined', 0);
    playCallChime('ended');
    setActiveCall(null);
  };

  const endCall = (reason?: 'completed' | 'missed' | 'declined') => {
    const cur = activeCallRef.current;
    if (!cur) return;
    clearDemoAnswerTimer();
    const duration = cur.connectedAtMs ? Math.max(1, Math.round((Date.now() - cur.connectedAtMs) / 1000)) : 0;
    const finalStatus = reason || (cur.status === 'connected' ? 'completed' : 'missed');
    recordCallFinish(cur, finalStatus, duration);
    postCallSignal({ type: 'call-end', callId: cur.id });
    playCallChime('ended');
    setActiveCall(null);
  };

  const toggleCallMinimized = () => {
    setActiveCall((prev) => (prev ? { ...prev, isMinimized: !prev.isMinimized } : prev));
  };

  const switchCallMode = (mode: CallMode) => {
    setActiveCall((prev) => {
      if (!prev) return prev;
      postCallSignal({ type: 'call-mode', callId: prev.id, mode });
      return { ...prev, mode };
    });
  };

  const alertRules = state.alertRules || DEFAULT_ALERT_RULES;
  const insuranceConfig = state.insuranceConfig || DEFAULT_INSURANCE_CONFIG;
  const payrollConfig = state.payrollConfig || DEFAULT_PAYROLL_CONFIG;
  const payrollAdjustments = state.payrollAdjustments || [];
  const hrContracts = state.hrContracts || SEED_HR_CONTRACTS;
  const companyAssets = state.companyAssets || SEED_ASSETS;
  const companyDocuments = state.companyDocuments || SEED_DOCUMENTS;
  const warehouseItems = state.warehouseItems || SEED_WAREHOUSE_ITEMS;
  const crmContracts = state.crmContracts || SEED_CRM_CONTRACTS;
  const financeTransactions = state.financeTransactions || SEED_FINANCE_TXNS;

  const activeAlerts = useMemo<ActiveAlertItem[]>(() => {
    const alerts: ActiveAlertItem[] = [];
    const todayMs = new Date('2026-11-12').getTime();

    const workRule = alertRules.find((r) => r.id === 'alert-rule-work-due' && r.enabled);
    if (workRule) {
      state.tasks.forEach((t) => {
        if (t.status === 'done') return;
        const diffDays = Math.ceil((new Date(t.dueDate).getTime() - todayMs) / (1000 * 60 * 60 * 24));
        if (diffDays <= workRule.thresholdValue) {
          const owner = state.employees.find((e) => e.id === t.assigneeId);
          alerts.push({
            id: `al-task-${t.id}`,
            ruleId: workRule.id,
            targetModule: 'work',
            ruleModule: 'work',
            targetCode: t.code,
            title: `${t.code}: ${t.title}`,
            detail: diffDays < 0 ? `Quá hạn ${Math.abs(diffDays)} ngày (${t.dueDate})` : `Còn ${diffDays} ngày đến hạn (${t.dueDate})`,
            severity: diffDays <= 1 ? 'critical' : workRule.severity,
            channels: workRule.channels,
            ownerName: owner?.name,
          });
        }
      });
    }

    const hrRule = alertRules.find((r) => r.id === 'alert-rule-hr-contract' && r.enabled);
    if (hrRule) {
      hrContracts
        .filter((c) => c.status === 'Sắp hết hạn')
        .forEach((c) => {
          const emp = state.employees.find((e) => e.id === c.employeeId);
          alerts.push({
            id: `al-hrc-${c.id}`,
            ruleId: hrRule.id,
            targetModule: 'hrm',
            ruleModule: 'hrm',
            targetCode: c.code,
            title: `${c.code} — ${emp?.name || 'Nhân sự'}`,
            detail: `${c.type} sắp hết hạn vào ${c.endDate || 'tháng này'}`,
            severity: hrRule.severity,
            channels: hrRule.channels,
            ownerName: emp?.name,
          });
        });
    }

    const attRule = alertRules.find((r) => r.id === 'alert-rule-attendance-late' && r.enabled);
    if (attRule) {
      state.attendance
        .filter((a) => a.status === 'late')
        .forEach((a) => {
          const emp = state.employees.find((e) => e.id === a.employeeId);
          alerts.push({
            id: `al-att-${a.id}`,
            ruleId: attRule.id,
            targetModule: 'hrm',
            ruleModule: 'hrm',
            targetCode: emp?.code || a.employeeId,
            title: `Đi muộn ca làm việc — ${emp?.name || a.employeeId}`,
            detail: `Ngày ${a.date} vào ca lúc ${a.checkIn || '--:--'} (${a.method})`,
            severity: attRule.severity,
            channels: attRule.channels,
            ownerName: emp?.name,
          });
        });
    }

    const invRule = alertRules.find((r) => r.id === 'alert-rule-inventory-min' && r.enabled);
    if (invRule) {
      warehouseItems
        .filter((item) => item.stock <= item.minStock)
        .forEach((item) => {
          alerts.push({
            id: `al-wh-${item.id}`,
            ruleId: invRule.id,
            targetModule: 'crm',
            ruleModule: 'inventory',
            targetCode: item.sku,
            title: `Tồn kho thấp: ${item.name}`,
            detail: `${item.warehouse} chỉ còn ${item.stock} ${item.unit} (Định mức tối thiểu: ${item.minStock})`,
            severity: invRule.severity,
            channels: invRule.channels,
          });
        });
    }

    const crmRule = alertRules.find((r) => r.id === 'alert-rule-crm-contract' && r.enabled);
    if (crmRule) {
      crmContracts
        .filter((c) => c.status === 'Sắp hết hạn')
        .forEach((c) => {
          alerts.push({
            id: `al-crmc-${c.id}`,
            ruleId: crmRule.id,
            targetModule: 'crm',
            ruleModule: 'crm',
            targetCode: c.code,
            title: `${c.code} — ${c.customerName}`,
            detail: `Hợp đồng hết hạn ${c.expiryDate} • Giá trị ${c.value.toLocaleString('vi-VN')} đ`,
            severity: crmRule.severity,
            channels: crmRule.channels,
          });
        });
    }

    const assetRule = alertRules.find((r) => r.id === 'alert-rule-asset-maint' && r.enabled);
    if (assetRule) {
      companyAssets
        .filter((a) => a.status === 'Bảo dưỡng')
        .forEach((a) => {
          alerts.push({
            id: `al-ast-${a.id}`,
            ruleId: assetRule.id,
            targetModule: 'work',
            ruleModule: 'asset',
            targetCode: a.code,
            title: `Thiết bị cần bảo dưỡng: ${a.name}`,
            detail: `Vị trí: ${a.location} • Mã ${a.code}`,
            severity: assetRule.severity,
            channels: assetRule.channels,
          });
        });
    }

    return alerts;
  }, [alertRules, state.tasks, state.employees, state.attendance, hrContracts, warehouseItems, crmContracts, companyAssets]);

  const toggleAlertRule = (ruleId: string) => {
    setState((prev) => ({
      ...prev,
      alertRules: (prev.alertRules || DEFAULT_ALERT_RULES).map((r) =>
        r.id === ruleId ? { ...r, enabled: !r.enabled } : r
      ),
    }));
    showToast('Đã cập nhật trạng thái quy tắc Cảnh báo thông minh!');
  };

  const addAlertRule = (input: Omit<SmartAlertRule, 'id'>) => {
    const rule: SmartAlertRule = { ...input, id: `alert-rule-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      alertRules: [rule, ...(prev.alertRules || DEFAULT_ALERT_RULES)],
    }));
    showToast(`Đã tạo quy tắc cảnh báo "${input.name}"!`);
  };

  const dispatchAlertToSystem = (alert: ActiveAlertItem) => {
    const newNotif: AppNotification = {
      id: `notif-alert-${Date.now()}`,
      title: `[Cảnh báo] ${alert.title}`,
      description: alert.detail,
      module: alert.targetModule,
      createdAt: 'Vừa xong',
      read: false,
    };
    setState((prev) => ({
      ...prev,
      notifications: [newNotif, ...prev.notifications],
    }));
    addAuditLog(currentUser.name, 'Gửi tác vụ cảnh báo Hệ thống / Email', `${alert.targetCode}: ${alert.detail}`, 'warning');
    showToast(`Đã đẩy cảnh báo "${alert.targetCode}" vào Thông báo Hệ thống & Email!`);
    void showAppNotification({
      title: newNotif.title,
      body: newNotif.description,
      tag: newNotif.id,
      channelType: 'alerts',
    });
  };

  const updateInsuranceConfig = (patch: Partial<InsuranceConfig>) => {
    setState((prev) => ({
      ...prev,
      insuranceConfig: { ...(prev.insuranceConfig || DEFAULT_INSURANCE_CONFIG), ...patch },
    }));
    showToast('Đã cập nhật tỷ lệ Bảo hiểm (BHXH / BHYT / BHTN)!');
  };

  const updatePayrollConfig = (patch: Partial<PayrollConfig>) => {
    setState((prev) => ({
      ...prev,
      payrollConfig: { ...(prev.payrollConfig || DEFAULT_PAYROLL_CONFIG), ...patch },
    }));
    addAuditLog(currentUser?.name || 'Nhân sự (HR)', 'Cập nhật quy tắc tính công & bảng lương', '1HRM Payroll', 'info');
    showToast('Đã lưu quy tắc tính công & tính lương vào hệ thống!');
  };

  const upsertPayrollAdjustment = (input: Omit<PayrollAdjustment, 'id'>) => {
    if (isPayrollPeriodLocked(input.period)) {
      showToast(`⚠️ Kỳ lương tháng ${input.period} đã bị khóa. Vui lòng mở khóa trước khi chỉnh sửa.`);
      return;
    }
    const id = `${input.period}_${input.employeeId}`;
    const record: PayrollAdjustment = {
      ...input,
      id,
      verifiedBy: input.status === 'verified' || input.status === 'paid' ? input.verifiedBy || currentUser?.name : undefined,
      verifiedAt:
        input.status === 'verified' || input.status === 'paid'
          ? input.verifiedAt || new Date().toLocaleString('vi-VN')
          : undefined,
    };
    setState((prev) => {
      const existingList = prev.payrollAdjustments || [];
      const exists = existingList.some((x) => x.id === id);
      const nextList = exists
        ? existingList.map((x) => (x.id === id ? record : x))
        : [record, ...existingList];
      return { ...prev, payrollAdjustments: nextList };
    });
    dispatchGranularSync('/api/sync/payroll', { adjustment: record });
    showToast('Đã lưu điều chỉnh / trạng thái lương nhân sự!');
  };

  const verifyAllPayrollPeriod = (period: string, employeeIds: string[]) => {
    if (isPayrollPeriodLocked(period)) {
      showToast(`⚠️ Kỳ lương tháng ${period} đã bị khóa.`);
      return;
    }
    const nowLabel = new Date().toLocaleString('vi-VN');
    const actor = currentUser?.name || 'Nhân sự (HR)';
    setState((prev) => {
      const map = new Map((prev.payrollAdjustments || []).map((x) => [x.id, x]));
      employeeIds.forEach((empId) => {
        const id = `${period}_${empId}`;
        const prevItem = map.get(id);
        map.set(id, {
          id,
          period,
          employeeId: empId,
          manualBonus: prevItem?.manualBonus || 0,
          manualDeduction: prevItem?.manualDeduction || 0,
          overtimeHours: prevItem?.overtimeHours || 0,
          paidLeaveDays: prevItem?.paidLeaveDays,
          note: prevItem?.note,
          status: 'verified',
          verifiedBy: actor,
          verifiedAt: nowLabel,
        });
      });
      return { ...prev, payrollAdjustments: Array.from(map.values()) };
    });
    addAuditLog(actor, `Chốt duyệt bảng lương kỳ ${period} (${employeeIds.length} nhân sự)`, '1HRM Payroll', 'info');
    showToast(`Đã đối soát & duyệt bảng lương kỳ ${period} cho ${employeeIds.length} nhân sự!`);
  };

  const togglePayrollPeriodLock = async (
    period: string,
    action: 'lock' | 'unlock',
    note?: string
  ): Promise<boolean> => {
    const actorName = currentUser?.name || 'Nhân sự (HR)';
    const nowStr = new Date().toLocaleString('vi-VN');

    if (dbReadyRef.current) {
      const res = await syncToServer<{ lock: PayrollPeriodLock; payrollPeriodLocks: PayrollPeriodLock[] }>(
        '/api/sync/payroll-locks',
        { period, action, note },
        tabClientIdRef.current
      );
      if (res.ok && res.data?.payrollPeriodLocks) {
        skipNextSyncRef.current = true;
        setState((prev) => ({
          ...prev,
          payrollPeriodLocks: res.data!.payrollPeriodLocks,
        }));
        dbSyncChannelRef.current?.postMessage({ type: 'db-updated' });
        showToast(
          action === 'lock'
            ? `Đã khóa kỳ lương tháng ${period}! Mọi chỉnh sửa công & lương tháng này đã được bảo vệ.`
            : `Đã mở khóa kỳ lương tháng ${period}!`
        );
        return true;
      }
      if (res.status === 403) {
        showToast(`⚠️ ${res.error || 'Bạn không có quyền khóa/mở khóa kỳ lương.'}`);
        return false;
      }
    }

    // Fallback cục bộ / chưa kết nối backend
    setState((prev) => {
      const existing = prev.payrollPeriodLocks || [];
      const prevItem = existing.find((l) => l.period === period);
      const nextLock: PayrollPeriodLock = {
        period,
        status: action === 'lock' ? 'locked' : 'open',
        lockedBy: action === 'lock' ? actorName : prevItem?.lockedBy,
        lockedAt: action === 'lock' ? nowStr : prevItem?.lockedAt,
        unlockedBy: action === 'unlock' ? actorName : prevItem?.unlockedBy,
        unlockedAt: action === 'unlock' ? nowStr : prevItem?.unlockedAt,
        note: note || (action === 'lock' ? 'Chốt & khóa kỳ lương' : 'Mở khóa kỳ lương'),
      };
      return {
        ...prev,
        payrollPeriodLocks: [nextLock, ...existing.filter((l) => l.period !== period)],
      };
    });
    addAuditLog(
      actorName,
      action === 'lock' ? `Khóa kỳ lương tháng ${period}` : `Mở khóa kỳ lương tháng ${period}`,
      note ? `${period} (${note})` : period,
      action === 'lock' ? 'info' : 'warning'
    );
    showToast(action === 'lock' ? `Đã khóa kỳ lương tháng ${period}!` : `Đã mở khóa kỳ lương tháng ${period}!`);
    return true;
  };

  const createHrContract = (input: Omit<HrContract, 'id' | 'code'>) => {
    const newContract: HrContract = {
      ...input,
      id: `hrc-${Date.now()}`,
      code: `HĐLĐ-2026-${String(hrContracts.length + 101).padStart(3, '0')}`,
    };
    setState((prev) => ({
      ...prev,
      hrContracts: [newContract, ...(prev.hrContracts || SEED_HR_CONTRACTS)],
    }));
    showToast(`Đã tạo Hợp đồng lao động ${newContract.code}!`);
  };

  const updateHrContractStatus = (id: string, status: HrContract['status']) => {
    setState((prev) => ({
      ...prev,
      hrContracts: (prev.hrContracts || SEED_HR_CONTRACTS).map((c) => (c.id === id ? { ...c, status } : c)),
    }));
    showToast(`Đã cập nhật trạng thái HĐLĐ thành "${status}"!`);
  };

  const createCompanyAsset = (input: Omit<CompanyAsset, 'id' | 'code'>) => {
    const newAsset: CompanyAsset = {
      ...input,
      id: `ast-${Date.now()}`,
      code: `TS-${String(companyAssets.length + 30).padStart(3, '0')}`,
    };
    setState((prev) => ({
      ...prev,
      companyAssets: [newAsset, ...(prev.companyAssets || SEED_ASSETS)],
    }));
    showToast(`Đã ghi nhận tài sản mới ${newAsset.code}!`);
  };

  const assignCompanyAsset = (assetId: string, assigneeId: string | undefined, status: CompanyAsset['status']) => {
    setState((prev) => ({
      ...prev,
      companyAssets: (prev.companyAssets || SEED_ASSETS).map((a) =>
        a.id === assetId ? { ...a, assigneeId, status } : a
      ),
    }));
    showToast('Đã cập nhật trạng thái & người giữ tài sản!');
  };

  const addCompanyDocument = (input: Omit<CompanyDocument, 'id' | 'code' | 'updated'>) => {
    const newDoc: CompanyDocument = {
      ...input,
      id: `doc-${Date.now()}`,
      code: `VB-2026-${String(companyDocuments.length + 115).padStart(3, '0')}`,
      updated: 'Vừa xong',
    };
    setState((prev) => ({
      ...prev,
      companyDocuments: [newDoc, ...(prev.companyDocuments || SEED_DOCUMENTS)],
    }));
    showToast(`Đã lưu văn bản "${newDoc.title}" vào Kho Tài liệu!`);
  };

  const adjustWarehouseStock = (itemId: string, delta: number) => {
    const nowLabel = `Hôm nay ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
    setState((prev) => ({
      ...prev,
      warehouseItems: (prev.warehouseItems || SEED_WAREHOUSE_ITEMS).map((item) =>
        item.id === itemId
          ? { ...item, stock: Math.max(0, item.stock + delta), lastUpdated: nowLabel }
          : item
      ),
    }));
    showToast(delta >= 0 ? `Đã nhập thêm +${delta} đơn vị vào kho!` : `Đã xuất kho ${Math.abs(delta)} đơn vị!`);
  };

  const addWarehouseItem = (input: Omit<WarehouseItem, 'id' | 'lastUpdated'>) => {
    const item: WarehouseItem = {
      ...input,
      id: `wh-${Date.now()}`,
      lastUpdated: 'Vừa tạo',
    };
    setState((prev) => ({
      ...prev,
      warehouseItems: [item, ...(prev.warehouseItems || SEED_WAREHOUSE_ITEMS)],
    }));
    showToast(`Đã thêm vật tư "${item.name}" vào kho!`);
  };

  const createCrmContract = (input: Omit<CrmContract, 'id' | 'code'>) => {
    const newCt: CrmContract = {
      ...input,
      id: `crmc-${Date.now()}`,
      code: `HD-2026-${String(crmContracts.length + 101).padStart(3, '0')}`,
    };
    setState((prev) => ({
      ...prev,
      crmContracts: [newCt, ...(prev.crmContracts || SEED_CRM_CONTRACTS)],
    }));
    showToast(`Đã tạo Hợp đồng kinh tế ${newCt.code}!`);
  };

  const updateCrmContractStatus = (id: string, status: CrmContract['status']) => {
    setState((prev) => ({
      ...prev,
      crmContracts: (prev.crmContracts || SEED_CRM_CONTRACTS).map((c) => (c.id === id ? { ...c, status } : c)),
    }));
    showToast(`Đã chuyển trạng thái hợp đồng sang "${status}"!`);
  };

  const addFinanceTransaction = (input: Omit<FinanceTransaction, 'id' | 'code' | 'creatorName'>) => {
    const prefix = input.type === 'income' ? 'PT' : 'PC';
    const txn: FinanceTransaction = {
      ...input,
      id: `fin-${Date.now()}`,
      code: `${prefix}-2026-${1110 + financeTransactions.length}`,
      creatorName: currentUser.name,
    };
    setState((prev) => ({
      ...prev,
      financeTransactions: [txn, ...(prev.financeTransactions || SEED_FINANCE_TXNS)],
    }));
    showToast(`Đã lập ${input.type === 'income' ? 'Phiếu Thu' : 'Phiếu Chi'} ${txn.code}!`);
  };

  const canManageRecruitment = Boolean(
    currentUser.isHR || currentDeptPermission.canApproveWorkflow || currentDeptPermission.canViewAllDepartments
  );

  const meetings = state.meetings || [];
  const jobPostings = state.jobPostings || [];
  const candidates = state.candidates || [];
  const aiStatus = state.aiStatus || DEFAULT_AI_STATUS;

  const callProtectedAiApi = async <T,>(
    endpoint: string,
    payload: unknown
  ): Promise<{ ok: true; data: T } | { ok: false; error: string; code?: string }> => {
    try {
      const headers = getAuthHeaders();
      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; code?: string } & T;
      if (!res.ok || json.ok === false) {
        const errMsg = json.error || 'Không thể kết nối dịch vụ AI.';
        showToast(errMsg);
        return { ok: false, error: errMsg, code: json.code };
      }
      return { ok: true, data: json };
    } catch {
      const errMsg = 'Mất kết nối tới máy chủ AI.';
      showToast(errMsg);
      return { ok: false, error: errMsg };
    }
  };

  const createMeeting = (input: Omit<MeetingRecord, 'id' | 'code' | 'createdAt' | 'organizerId'>): MeetingRecord => {
    const newMeeting: MeetingRecord = {
      ...input,
      id: `meet-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      code: `HOP-${new Date().getFullYear()}-${String((stateRef.current.meetings || []).length + 1).padStart(2, '0')}`,
      organizerId: stateRef.current.currentUserId,
      createdAt: `${getLocalDateStr()} ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
    };
    const nextMeetings = [newMeeting, ...(stateRef.current.meetings || [])];
    setState((prev) => ({ ...prev, meetings: nextMeetings }));
    dispatchGranularSync('/api/sync/meetings', { meetings: nextMeetings });
    showToast(`Đã tạo cuộc họp ${newMeeting.code}`);
    return newMeeting;
  };

  const updateMeeting = (meetingId: string, patch: Partial<MeetingRecord>) => {
    const nextMeetings = (stateRef.current.meetings || []).map((m) => (m.id === meetingId ? { ...m, ...patch } : m));
    setState((prev) => ({ ...prev, meetings: nextMeetings }));
    dispatchGranularSync('/api/sync/meetings', { meetings: nextMeetings });
  };

  const deleteMeeting = (meetingId: string) => {
    const nextMeetings = (stateRef.current.meetings || []).filter((m) => m.id !== meetingId);
    setState((prev) => ({ ...prev, meetings: nextMeetings }));
    dispatchGranularSync('/api/sync/meetings', { meetings: nextMeetings });
    showToast('Đã xóa cuộc họp');
  };

  const analyzeMeetingWithAi = async (meetingId: string): Promise<{ ok: boolean; error?: string; code?: string }> => {
    const target = (stateRef.current.meetings || []).find((m) => m.id === meetingId);
    if (!target) return { ok: false, error: 'Không tìm thấy cuộc họp.' };
    const res = await callProtectedAiApi<{
      analysis: {
        providerUsed: string;
        summary: string;
        decisions: string[];
        actionItems: MeetingActionItem[];
        transcriptAdditions?: MeetingRecord['transcriptLines'];
      };
    }>('/api/ai/meeting/analyze', { meeting: target });
    if (!res.ok) return { ok: false, error: res.error, code: res.code };
    const a = res.data.analysis;
    const mergedLines = [...target.transcriptLines, ...(a.transcriptAdditions || [])];
    updateMeeting(meetingId, {
      transcriptLines: mergedLines,
      summary: a.summary || target.summary,
      decisions: a.decisions?.length ? a.decisions : target.decisions,
      actionItems: a.actionItems?.length ? a.actionItems : target.actionItems,
      aiProviderUsed: a.providerUsed,
      aiAnalyzedAt: new Date().toLocaleString('vi-VN'),
      status: 'completed',
    });
    showToast('1AI Meeting đã tóm tắt và trích xuất Action Items!');
    return { ok: true };
  };

  const syncMeetingActionItemsToWork = (meetingId: string, selectedIds?: string[]): WorkTask[] => {
    const target = (stateRef.current.meetings || []).find((m) => m.id === meetingId);
    if (!target) return [];
    const candidatesToCreate = selectActionItemsToSync(target.actionItems || [], selectedIds);
    if (candidatesToCreate.length === 0) {
      showToast('Không có Action Item mới nào cần đẩy sang 1Work.');
      return [];
    }
    const defaultProjId = target.projectId || stateRef.current.projects[0]?.id || 'proj-1';
    const createdTasks: WorkTask[] = [];
    const linkMap = new Map<string, string>();
    const today = getLocalDateStr();

    candidatesToCreate.forEach((item, idx) => {
      const taskObj: WorkTask = {
        id: `task-m-${Date.now()}-${idx + 1}`,
        code: `1W-${120 + stateRef.current.tasks.length + idx}`,
        title: item.title,
        description: `Tạo từ cuộc họp ${target.code}: ${target.title}`,
        projectId: defaultProjId,
        assigneeId: item.assigneeId || stateRef.current.currentUserId,
        creatorId: stateRef.current.currentUserId,
        status: 'todo',
        priority: item.priority || 'medium',
        progress: 0,
        startDate: today,
        dueDate: item.deadline || today,
        tags: ['1AI Meeting', target.code],
        meetingId: target.id,
      };
      createdTasks.push(taskObj);
      linkMap.set(item.id, taskObj.id);
    });

    const nextMeetings = (stateRef.current.meetings || []).map((m) =>
      m.id !== meetingId
        ? m
        : {
            ...m,
            actionItems: m.actionItems.map((ai) =>
              linkMap.has(ai.id) ? { ...ai, linkedTaskId: linkMap.get(ai.id) } : ai
            ),
          }
    );

    setState((prev) => ({
      ...prev,
      tasks: [...createdTasks, ...prev.tasks],
      meetings: nextMeetings,
    }));
    createdTasks.forEach((t) => dispatchGranularSync('/api/sync/tasks', { task: t }));
    dispatchGranularSync('/api/sync/meetings', { meetings: nextMeetings });
    showToast(`Đã giao ${createdTasks.length} đầu việc từ cuộc họp sang 1Work!`);
    return createdTasks;
  };

  const createJobPosting = (input: Omit<JobPosting, 'id' | 'code' | 'createdAt' | 'createdBy'>): JobPosting => {
    const newJob: JobPosting = {
      ...input,
      id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      code: `TD-${new Date().getFullYear()}-${String((stateRef.current.jobPostings || []).length + 1).padStart(2, '0')}`,
      createdBy: stateRef.current.currentUserId,
      createdAt: getLocalDateStr(),
    };
    const nextJobs = [newJob, ...(stateRef.current.jobPostings || [])];
    setState((prev) => ({ ...prev, jobPostings: nextJobs }));
    dispatchGranularSync('/api/sync/recruitment', { jobPostings: nextJobs, candidates: stateRef.current.candidates || [] });
    showToast(`Đã tạo tin tuyển dụng ${newJob.code}`);
    return newJob;
  };

  const updateJobPosting = (jobId: string, patch: Partial<JobPosting>) => {
    const nextJobs = (stateRef.current.jobPostings || []).map((j) => (j.id === jobId ? { ...j, ...patch } : j));
    setState((prev) => ({ ...prev, jobPostings: nextJobs }));
    dispatchGranularSync('/api/sync/recruitment', { jobPostings: nextJobs, candidates: stateRef.current.candidates || [] });
  };

  const generateJdWithAi = async (input: {
    title: string;
    department: string;
    level: string;
    skillsHint: string;
    extraNotes?: string;
  }) => {
    const res = await callProtectedAiApi<{
      jd: {
        description: string;
        requirements: string;
        benefits: string;
        requiredSkills: string[];
        preferredSkills: string[];
      };
    }>('/api/ai/talent/generate-jd', input);
    if (!res.ok) return { ok: false, error: res.error, code: res.code };
    showToast('1AI Talent đã tạo nội dung JD hoàn chỉnh!');
    return { ok: true, jd: res.data.jd };
  };

  const addCandidate = (
    input: Omit<
      CandidateProfile,
      'id' | 'interviews' | 'emailLogs' | 'appliedAt' | 'stageUpdatedAt' | 'matchScore' | 'matchedSkills' | 'missingSkills'
    >
  ): CandidateProfile => {
    const today = getLocalDateStr();
    const newCand: CandidateProfile = {
      ...input,
      id: `cand-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      matchScore: null,
      matchedSkills: [],
      missingSkills: [],
      interviews: [],
      emailLogs: [],
      appliedAt: today,
      stageUpdatedAt: today,
    };
    const nextCandidates = [newCand, ...(stateRef.current.candidates || [])];
    setState((prev) => ({ ...prev, candidates: nextCandidates }));
    dispatchGranularSync('/api/sync/recruitment', {
      jobPostings: stateRef.current.jobPostings || [],
      candidates: nextCandidates,
    });
    showToast(`Đã tiếp nhận hồ sơ ứng viên ${newCand.name}`);
    return newCand;
  };

  const updateCandidate = (candidateId: string, patch: Partial<CandidateProfile>) => {
    const nextCandidates = (stateRef.current.candidates || []).map((c) =>
      c.id === candidateId ? { ...c, ...patch } : c
    );
    setState((prev) => ({ ...prev, candidates: nextCandidates }));
    dispatchGranularSync('/api/sync/recruitment', {
      jobPostings: stateRef.current.jobPostings || [],
      candidates: nextCandidates,
    });
  };

  const moveCandidateStage = (candidateId: string, stage: CandidateStage, rejectedReason?: string) => {
    updateCandidate(candidateId, {
      stage,
      stageUpdatedAt: getLocalDateStr(),
      ...(rejectedReason !== undefined ? { rejectedReason } : {}),
    });
  };

  const screenCandidateWithAi = async (candidateId: string) => {
    const cand = (stateRef.current.candidates || []).find((c) => c.id === candidateId);
    if (!cand) return { ok: false, error: 'Không tìm thấy ứng viên.' };
    const job = (stateRef.current.jobPostings || []).find((j) => j.id === cand.jobId);
    if (!job) return { ok: false, error: 'Không tìm thấy JD tương ứng.' };
    const res = await callProtectedAiApi<{
      screening: { matchScore: number; matchedSkills: string[]; missingSkills: string[]; evaluation: string };
    }>('/api/ai/talent/screen-cv', { job, candidate: cand });
    if (!res.ok) return { ok: false, error: res.error, code: res.code };
    const s = res.data.screening;
    updateCandidate(candidateId, {
      matchScore: s.matchScore,
      matchedSkills: s.matchedSkills,
      missingSkills: s.missingSkills,
      aiEvaluation: s.evaluation,
    });
    showToast(`1AI Talent chấm điểm ${cand.name}: ${s.matchScore}% Match`);
    return { ok: true };
  };

  const draftCandidateEmailWithAi = async (
    candidateId: string,
    templateType: CandidateEmailLog['templateType'],
    interview?: CandidateInterview | null
  ) => {
    const cand = (stateRef.current.candidates || []).find((c) => c.id === candidateId);
    if (!cand) return { ok: false, error: 'Không tìm thấy ứng viên.' };
    const job = (stateRef.current.jobPostings || []).find((j) => j.id === cand.jobId);
    if (!job) return { ok: false, error: 'Không tìm thấy JD tương ứng.' };
    const res = await callProtectedAiApi<{ email: { subject: string; body: string } }>('/api/ai/talent/draft-email', {
      templateType,
      job,
      candidate: cand,
      interview: interview || null,
    });
    if (!res.ok) return { ok: false, error: res.error, code: res.code };
    const logEntry: CandidateEmailLog = {
      id: `eml-${Date.now()}`,
      templateType,
      subject: res.data.email.subject,
      body: res.data.email.body,
      createdAt: new Date().toLocaleString('vi-VN'),
      createdBy: stateRef.current.currentUserId,
    };
    updateCandidate(candidateId, {
      emailLogs: [logEntry, ...(cand.emailLogs || [])],
    });
    showToast('1AI Talent đã soạn xong Email cá nhân hóa!');
    return { ok: true, email: logEntry };
  };

  const summarizeInterviewWithAi = async (candidateId: string, interviewId: string, rawNotes: string) => {
    const cand = (stateRef.current.candidates || []).find((c) => c.id === candidateId);
    if (!cand) return { ok: false, error: 'Không tìm thấy ứng viên.' };
    const job = (stateRef.current.jobPostings || []).find((j) => j.id === cand.jobId);
    if (!job) return { ok: false, error: 'Không tìm thấy JD tương ứng.' };
    const res = await callProtectedAiApi<{ result: { summary: string; recommendation: string } }>(
      '/api/ai/talent/summarize-interview',
      { job, candidate: cand, rawNotes }
    );
    if (!res.ok) return { ok: false, error: res.error, code: res.code };
    const combined = `${res.data.result.summary}\nĐề xuất: ${res.data.result.recommendation}`;
    updateCandidate(candidateId, {
      interviews: cand.interviews.map((i) => (i.id === interviewId ? { ...i, notes: rawNotes, aiSummary: combined } : i)),
    });
    showToast('1AI Talent đã tóm tắt biên bản phỏng vấn!');
    return { ok: true, summary: combined };
  };

  const onboardCandidateToHrm = (
    candidateId: string,
    empInput: {
      userId: string;
      name: string;
      role: string;
      department: string;
      branch: string;
      email: string;
      phone: string;
      password?: string;
    }
  ): { ok: boolean; error?: string } => {
    const res = addEmployee(empInput);
    if (!res.ok) return res;
    const newEmpId = empInput.userId.trim().toLowerCase();
    updateCandidate(candidateId, {
      stage: 'onboarded',
      stageUpdatedAt: getLocalDateStr(),
      hiredEmployeeId: newEmpId,
    });
    showToast(`Đã tiếp nhận ${empInput.name} vào Danh bạ Nhân sự 1HRM!`);
    return { ok: true };
  };

  // ==================== 1SIGN DIGITAL SIGNATURE ACTIONS ====================
  const signDocuments = state.signDocuments || [];
  const caStatus = state.caStatus || DEFAULT_CA_STATUS;

  const createSignDocument = (input: {
    title: string;
    category: SignDocument['category'];
    linkedType?: SignDocument['linkedType'];
    linkedId?: string;
    contentSummary: string;
    attachment?: SignDocument['attachment'];
    flowMode: SignFlowMode;
    deadline: string;
    signers: { signerId: string; role: SignSignerStep['role'] }[];
  }): SignDocument => {
    const stamp = new Date().toLocaleString('vi-VN');
    const newDoc: SignDocument = {
      id: `sign-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      code: `SIGN-${new Date().getFullYear()}-${String((stateRef.current.signDocuments || []).length + 1).padStart(2, '0')}`,
      title: input.title,
      category: input.category,
      linkedType: input.linkedType,
      linkedId: input.linkedId,
      contentSummary: input.contentSummary,
      attachment: input.attachment,
      creatorId: stateRef.current.currentUserId,
      flowMode: input.flowMode,
      status: 'in_progress',
      deadline: input.deadline || getLocalDateStr(),
      signers: input.signers.map((s, idx) => ({
        id: `ss-${Date.now()}-${idx + 1}`,
        order: idx + 1,
        signerId: s.signerId,
        role: s.role,
        status: input.flowMode === 'parallel' || idx === 0 ? 'pending' : 'waiting',
      })),
      comments: [],
      auditTrail: [
        {
          id: `sa-${Date.now()}`,
          timestamp: stamp,
          actorId: stateRef.current.currentUserId,
          actorName: currentUser.name,
          action: 'Khởi tạo hồ sơ trình ký 1Sign',
          detail: `${input.flowMode === 'sequential' ? 'Tuần tự' : 'Song song'} • ${input.signers.length} người ký`,
        },
      ],
      createdAt: getLocalDateStr(),
    };
    const nextDocs = [newDoc, ...(stateRef.current.signDocuments || [])];
    setState((prev) => ({ ...prev, signDocuments: nextDocs }));
    dispatchGranularSync('/api/sync/sign', { signDocuments: nextDocs });
    showToast(`Đã tạo hồ sơ trình ký ${newDoc.code}`);
    return newDoc;
  };

  const addSignComment = (docId: string, content: string) => {
    const clean = content.trim();
    if (!clean) return;
    const stamp = new Date().toLocaleString('vi-VN');
    const nextDocs = (stateRef.current.signDocuments || []).map((d) =>
      d.id !== docId
        ? d
        : {
            ...d,
            comments: [
              ...d.comments,
              { id: `sc-${Date.now()}`, authorId: stateRef.current.currentUserId, content: clean, createdAt: stamp },
            ],
          }
    );
    setState((prev) => ({ ...prev, signDocuments: nextDocs }));
    dispatchGranularSync('/api/sync/sign', { signDocuments: nextDocs });
  };

  const requestSignOtp = async (docId: string): Promise<{ ok: boolean; otpCode?: string; error?: string }> => {
    try {
      const res = await fetch(apiUrl('/api/sign/request-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ docId }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; otpCode?: string; error?: string };
      if (!res.ok || !json.ok) {
        const msg = json.error || 'Không thể cấp mã OTP.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      return { ok: true, otpCode: json.otpCode };
    } catch {
      return { ok: false, error: 'Lỗi kết nối máy chủ OTP.' };
    }
  };

  const executeSignStep = async (input: {
    docId: string;
    stepId: string;
    otpCode: string;
    signatureDataUrl: string;
    signMethod: 'canvas' | 'image' | 'cloud_ca';
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch(apiUrl('/api/sign/execute'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Id': tabClientIdRef.current,
          ...getAuthHeaders(),
        },
        body: JSON.stringify(input),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        doc?: SignDocument;
        signDocuments?: SignDocument[];
        crmContracts?: PersistedState['crmContracts'];
        hrContracts?: PersistedState['hrContracts'];
      };
      if (!res.ok || !json.ok) {
        const msg = json.error || 'Không thể thực hiện ký số.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      skipNextSyncRef.current = true;
      setState((prev) => ({
        ...prev,
        signDocuments: json.signDocuments || prev.signDocuments,
        crmContracts: json.crmContracts || prev.crmContracts,
        hrContracts: json.hrContracts || prev.hrContracts,
      }));
      showToast(
        json.doc?.status === 'completed'
          ? `Hồ sơ ${json.doc.code} đã hoàn tất ký số & niêm phong SHA-256!`
          : 'Đã ghi nhận chữ ký xác thực OTP thành công!'
      );
      return { ok: true };
    } catch {
      return { ok: false, error: 'Mất kết nối máy chủ ký số.' };
    }
  };

  const rejectSignStep = async (input: {
    docId: string;
    stepId: string;
    reason: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch(apiUrl('/api/sign/reject'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Id': tabClientIdRef.current,
          ...getAuthHeaders(),
        },
        body: JSON.stringify(input),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        signDocuments?: SignDocument[];
      };
      if (!res.ok || !json.ok) {
        const msg = json.error || 'Không thể từ chối văn bản.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      skipNextSyncRef.current = true;
      setState((prev) => ({ ...prev, signDocuments: json.signDocuments || prev.signDocuments }));
      showToast('Đã từ chối ký văn bản.');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Mất kết nối máy chủ.' };
    }
  };

  const logoutUser = () => {
    if (activeCallRef.current) {
      endCall();
    }
    addAuditLog(currentUser.name, 'Đăng xuất khỏi 1Tech Workplace', currentUser.email, 'info');
    try {
      sessionStorage.removeItem('oneoffice_it_admin_authed');
      sessionStorage.removeItem('oneoffice_admin_token');
      sessionStorage.removeItem('oneoffice_session_token');
    } catch {
      // Ignore
    }
    setState((prev) => ({
      ...prev,
      isLoggedOut: true,
    }));
  };

  // 5. SESSION IDLE TIMEOUT AUTO-LOGOUT
  useEffect(() => {
    if (state.isLoggedOut || !state.currentUserId) return;
    const timeoutMinutes = state.securityPolicy?.sessionTimeoutMinutes || 60;
    const timeoutMs = timeoutMinutes * 60 * 1000;
    let lastActive = Date.now();

    const onUserActivity = () => {
      lastActive = Date.now();
    };

    window.addEventListener('pointerdown', onUserActivity, { passive: true });
    window.addEventListener('keydown', onUserActivity, { passive: true });
    window.addEventListener('scroll', onUserActivity, { passive: true });
    window.addEventListener('touchstart', onUserActivity, { passive: true });

    const checkInterval = window.setInterval(() => {
      if (Date.now() - lastActive >= timeoutMs) {
        logoutUser();
        showToast(`Phiên làm việc đã hết hạn sau ${timeoutMinutes} phút không tương tác.`);
        addAuditLog(
          'HỆ THỐNG (IT)',
          'Tự động kết thúc phiên (Session Idle Timeout)',
          `Tài khoản không tương tác trong ${timeoutMinutes} phút`,
          'warning'
        );
      }
    }, 5000);

    return () => {
      window.removeEventListener('pointerdown', onUserActivity);
      window.removeEventListener('keydown', onUserActivity);
      window.removeEventListener('scroll', onUserActivity);
      window.removeEventListener('touchstart', onUserActivity);
      window.clearInterval(checkInterval);
    };
  }, [state.isLoggedOut, state.currentUserId, state.securityPolicy?.sessionTimeoutMinutes]);

  return (
    <AppContext.Provider
      value={{
        ...state,
        callHistory: state.callHistory || DEFAULT_CALL_HISTORY,
        auditLogs: state.auditLogs || DEFAULT_AUDIT_LOGS,
        securityPolicy: state.securityPolicy || DEFAULT_SECURITY_POLICY,
        departmentPermissions,
        currentDeptPermission,
        canAccessModule,
        alertRules,
        activeAlerts,
        toggleAlertRule,
        addAlertRule,
        dispatchAlertToSystem,
        insuranceConfig,
        updateInsuranceConfig,
        payrollConfig,
        updatePayrollConfig,
        payrollAdjustments,
        upsertPayrollAdjustment,
        verifyAllPayrollPeriod,
        payrollPeriodLocks,
        isPayrollPeriodLocked,
        togglePayrollPeriodLock,
        hrContracts,
        createHrContract,
        updateHrContractStatus,
        companyAssets,
        createCompanyAsset,
        assignCompanyAsset,
        companyDocuments,
        addCompanyDocument,
        warehouseItems,
        adjustWarehouseStock,
        addWarehouseItem,
        crmContracts,
        createCrmContract,
        updateCrmContractStatus,
        financeTransactions,
        addFinanceTransaction,
        canManageRecruitment,
        meetings,
        jobPostings,
        candidates,
        aiStatus,
        createMeeting,
        updateMeeting,
        deleteMeeting,
        analyzeMeetingWithAi,
        syncMeetingActionItemsToWork,
        createJobPosting,
        updateJobPosting,
        generateJdWithAi,
        addCandidate,
        updateCandidate,
        moveCandidateStage,
        screenCandidateWithAi,
        draftCandidateEmailWithAi,
        summarizeInterviewWithAi,
        onboardCandidateToHrm,
        signDocuments,
        caStatus,
        createSignDocument,
        addSignComment,
        requestSignOtp,
        executeSignStep,
        rejectSignStep,
        dbStatus,
        syncNowToDb,
        refreshFromDb,
        activeModule,
        setActiveModule,
        globalSearch,
        setGlobalSearch,
        currentUser,
        switchUser,
        getEmployee,
        toastMessage,
        showToast,
        createPost,
        toggleReaction,
        addComment,
        toggleBookmark,
        togglePinPost,
        confirmReadPost,
        votePoll,
        sharePost,
        toggleJoinGroup,
        createGroup,
        activeChatChannelId,
        setActiveChatChannelId,
        miniChatOpen,
        setMiniChatOpen,
        sendMessage,
        markChannelRead,
        createChatGroup,
        addMembersToChatGroup,
        leaveChatGroup,
        activeCall,
        startCall,
        startDirectCallWithUser,
        openDirectChatWithUser,
        profileEmployeeId,
        setProfileEmployeeId,
        updateMyProfile,
        acceptCall,
        declineCall,
        endCall,
        toggleCallMinimized,
        switchCallMode,
        createTask,
        updateTaskStatus,
        updateTaskProgress,
        approveWorkflow,
        createWorkflow,
        attendanceLocationConfig: state.attendanceLocationConfig || DEFAULT_OFFICE_LOCATION,
        updateAttendanceLocationConfig,
        checkInTodayWithGps,
        checkInToday,
        updateAttendanceRecord,
        addManualAttendanceRecord,
        moveDealStage,
        createDeal,
        markNotificationRead,
        markAllNotificationsRead,
        toggleModuleEnabled,
        resetDemoData,
        addAuditLog,
        addEmployee,
        adminUpdateEmployee,
        updateDepartmentPermission,
        addDepartmentPermission,
        deleteDepartmentPermission,
        updateEmployeeStatus,
        deleteEmployee,
        deletePost,
        deleteChatMessage,
        togglePinChatMessage,
        updateSecurityPolicy,
        importSystemBackup,
        loginWithPassword,
        changeMyPassword,
        logoutUser,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};
