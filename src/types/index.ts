export type ModuleId = 'social' | 'chat' | 'work' | 'meeting' | 'sign' | 'hrm' | 'crm' | 'bi' | 'nocode';

export type ReactionType = 'like' | 'love' | 'clap' | 'haha' | 'wow';

export interface Employee {
  id: string;
  code: string;
  name: string;
  handle: string;
  role: string;
  department: string;
  branch: string;
  email: string;
  phone: string;
  avatarColor: string;
  avatarUrl?: string;
  bio?: string;
  initials: string;
  status: 'online' | 'busy' | 'away' | 'offline';
  joinDate: string;
  birthday: string; // MM-DD
  yearsOfService: number;
  kudosPoints: number;
  baseSalary: number;
  allowance: number;
  kpiScore: number;
  contractType: string;
  isLeadership?: boolean;
  isHR?: boolean;
  assets: string[];
  leaveQuota?: number;
  leaveUsed?: number;
  seniorityBonusLeave?: number;
  password?: string;
  isLocked?: boolean;
}

export interface AttachmentFile {
  id: string;
  name: string;
  size: string;
  type: 'pdf' | 'docx' | 'xlsx' | 'image' | 'video';
  url?: string;
  previewSummary?: string;
}

export interface PollOption {
  id: string;
  text: string;
  voterIds: string[];
}

export interface PollData {
  question: string;
  options: PollOption[];
  allowMultiple: boolean;
  anonymous: boolean;
  expiresAt: string;
}

export interface PostComment {
  id: string;
  authorId: string;
  content: string;
  createdAt: string;
  likes: string[];
  replies?: PostComment[];
}

export type PostCategory = 'general' | 'announcement' | 'kudos' | 'poll' | 'celebration';

export interface SocialPost {
  id: string;
  authorId: string;
  category: PostCategory;
  title?: string;
  content: string;
  hashtags: string[];
  mentions: string[];
  scope: string; // e.g. "Toàn công ty", "Khối Kỹ thuật", or Group Name
  groupId?: string;
  pinned?: boolean;
  isOfficial?: boolean;
  readConfirmedBy?: string[];
  kudosBadge?: string;
  kudosRecipientIds?: string[];
  kudosPointsAwarded?: number;
  celebrationType?: 'birthday' | 'anniversary';
  celebrationUserId?: string;
  attachments?: AttachmentFile[];
  images?: { id: string; title?: string; gradient?: string; url?: string; caption?: string }[];
  videoUrl?: string;
  videoTitle?: string;
  poll?: PollData;
  reactions: Record<ReactionType, string[]>;
  comments: PostComment[];
  bookmarkedBy: string[];
  createdAt: string;
  sharesCount: number;
}

export interface DiscussionGroup {
  id: string;
  name: string;
  description: string;
  privacy: 'public' | 'private';
  category: 'department' | 'project' | 'club';
  coverGradient: string;
  memberIds: string[];
  adminIds: string[];
  postsCount: number;
  pinnedNotice?: string;
}

export type CallMode = 'audio' | 'video';
export type CallStatus = 'ringing_out' | 'ringing_in' | 'connected';

export interface CallRecordSummary {
  mode: CallMode;
  durationSeconds: number;
  status: 'completed' | 'missed' | 'declined';
}

export interface CallSession {
  id: string;
  channelId: string;
  channelName: string;
  isGroup: boolean;
  mode: CallMode;
  status: CallStatus;
  callerId: string;
  participantIds: string[];
  startedAt: string;
  connectedAtMs?: number;
  isMinimized?: boolean;
  isRealPeer?: boolean;
}

export interface CallHistoryRecord {
  id: string;
  channelId: string;
  channelName: string;
  mode: CallMode;
  callerId: string;
  participantIds: string[];
  status: 'completed' | 'missed' | 'declined';
  durationSeconds: number;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  senderId: string;
  content: string;
  createdAt: string;
  replyToId?: string;
  attachment?: AttachmentFile;
  reactions?: Record<string, string[]>;
  convertedTaskId?: string;
  isPinned?: boolean;
  callRecord?: CallRecordSummary;
}

export interface ChatChannel {
  id: string;
  type: 'dm' | 'group';
  name: string;
  departmentTag?: string;
  description?: string;
  participantIds: string[];
  adminIds?: string[];
  unreadCount: number;
  lastMessageAt: string;
}

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';
export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';

export interface WorkTask {
  id: string;
  code: string;
  title: string;
  description: string;
  projectId: string;
  assigneeId: string;
  creatorId: string;
  status: TaskStatus;
  priority: TaskPriority;
  progress: number;
  startDate: string;
  dueDate: string;
  tags: string[];
  crmCustomerName?: string;
  sourceChatMessageId?: string;
  sourcePostId?: string;
  meetingId?: string;
}

export interface WorkProject {
  id: string;
  name: string;
  department: string;
  progress: number;
  status: 'active' | 'at_risk' | 'completed';
  ownerId: string;
  deadline: string;
  budget: string;
}

export interface ApprovalWorkflow {
  id: string;
  code: string;
  type: 'leave' | 'payment' | 'purchase' | 'travel';
  title: string;
  requesterId: string;
  department: string;
  amount?: number;
  dateRange?: string;
  reason: string;
  status: 'pending_manager' | 'pending_finance' | 'approved' | 'rejected';
  steps: {
    label: string;
    approverName: string;
    state: 'done' | 'current' | 'waiting' | 'rejected';
    timestamp?: string;
  }[];
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  checkInLat?: number;
  checkInLng?: number;
  checkInDistance?: number;
  checkOutLat?: number;
  checkOutLng?: number;
  checkOutDistance?: number;
  method: 'GPS' | 'FaceID' | 'Vân tay';
  location: string;
  status: 'on_time' | 'late' | 'remote' | 'leave';
  workHours?: number;
  notes?: string;
  verifiedWithinRadius?: boolean;
  /** Nhân sự / Kế toán xác nhận đối soát bản ghi chấm công này hợp lệ để tính lương */
  hrVerified?: boolean;
  /** Ghi chú kiểm tra / hiệu chỉnh công từ Phòng Nhân sự */
  hrNote?: string;
  /** Số công ngày được HR chốt thủ công (ghi đè tự động: 1, 0.5, 0) */
  dayCreditOverride?: number;
}

export interface AttendanceLocationConfig {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeters: number; // Mặc định 2m theo yêu cầu người dùng
  enabled: boolean;
}

export interface CrmDeal {
  id: string;
  title: string;
  companyName: string;
  contactName: string;
  contactPhone: string;
  ownerId: string;
  stage: 'lead' | 'consulting' | 'quoted' | 'negotiation' | 'won';
  value: number;
  probability: number;
  expectedClose: string;
  source: string;
  lastActivity: string;
}

export interface CrmCustomer {
  id: string;
  code: string;
  companyName: string;
  industry: string;
  tier: 'VIP' | 'Enterprise' | 'SME';
  ownerId: string;
  phone: string;
  email: string;
  totalRevenue: number;
  contractStatus: 'Đang hiệu lực' | 'Chờ gia hạn' | 'Tiềm năng';
  lastContact: string;
}

export interface AppNotification {
  id: string;
  title: string;
  description: string;
  module: ModuleId;
  createdAt: string;
  read: boolean;
  targetPostId?: string;
}

export interface ModuleConfig {
  id: ModuleId;
  name: string;
  shortDesc: string;
  enabled: boolean;
  locked?: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  ip: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface SecurityPolicy {
  require2FA: boolean;
  passwordMinLength: number;
  sessionTimeoutMinutes: number;
  ipWhitelistEnabled: boolean;
  maintenanceMode: boolean;
  ipWhitelist?: string[];
  simulateBlockedIp?: boolean;
}

export interface DepartmentPermission {
  department: string;
  allowedModules: ModuleId[];
  canViewAllDepartments: boolean;
  canPostOfficial: boolean;
  canApproveWorkflow: boolean;
  canViewAllPayroll: boolean;
}

export type AlertRuleModule = 'work' | 'hrm' | 'crm' | 'inventory' | 'asset';
export type AlertChannel = 'list' | 'system' | 'email';

export interface SmartAlertRule {
  id: string;
  name: string;
  module: AlertRuleModule;
  conditionText: string;
  thresholdValue: number;
  severity: 'warning' | 'critical';
  channels: AlertChannel[];
  enabled: boolean;
}

export interface ActiveAlertItem {
  id: string;
  ruleId: string;
  targetModule: ModuleId;
  ruleModule: AlertRuleModule;
  targetCode: string;
  title: string;
  detail: string;
  severity: 'warning' | 'critical';
  channels: AlertChannel[];
  ownerName?: string;
}

export interface InsuranceConfig {
  bhxhEmp: number;
  bhytEmp: number;
  bhtnEmp: number;
  bhxhCorp: number;
  bhytCorp: number;
  bhtnCorp: number;
}

export interface PayrollConfig {
  standardWorkDays: number;
  standardStartTime: string;
  standardEndTime: string;
  fullDayMinHours: number;
  halfDayMinHours: number;
  checkInOnlyCredit: number; // Công quy đổi tự động khi mới check-in chưa check-out (0 | 0.5 | 1)
  requireValidGeofence: boolean;
  allowRemoteStatusCredit: boolean;
  latePenaltyPerTime: number;
  attendanceBonusAmount: number;
  overtimeMultiplier: number;
  allowanceByWorkDays: boolean;
  minWorkDaysForInsurance?: number; // Luật BHXH VN: mặc định 14 ngày công mới trích BHXH tháng
}

export interface PayrollAdjustment {
  id: string; // `${period}_${employeeId}`
  period: string; // YYYY-MM
  employeeId: string;
  manualBonus: number;
  manualDeduction: number;
  overtimeHours: number;
  paidLeaveDays?: number;
  note?: string;
  status: 'draft' | 'verified' | 'paid';
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface HrContract {
  id: string;
  code: string;
  employeeId: string;
  type: 'HĐ Thử việc' | 'HĐ Xác định 1 năm' | 'HĐ Không xác định thời hạn';
  startDate: string;
  endDate?: string;
  salary: number;
  status: 'Đang hiệu lực' | 'Sắp hết hạn' | 'Đã thanh lý';
}

export interface CompanyAsset {
  id: string;
  code: string;
  name: string;
  category: 'Laptop & CNTT' | 'Thiết bị VP' | 'Phương tiện';
  serialNo: string;
  originalValue: number;
  status: 'Đang sử dụng' | 'Sẵn kho' | 'Bảo dưỡng' | 'Thanh lý';
  assigneeId?: string;
  purchaseDate: string;
  location: string;
}

export interface CompanyDocument {
  id: string;
  code: string;
  title: string;
  folder: string;
  docType: 'Công văn đi' | 'Công văn đến' | 'Quy trình / Nội quy' | 'Tài liệu dự án';
  owner: string;
  size: string;
  updated: string;
}

export interface WarehouseItem {
  id: string;
  sku: string;
  name: string;
  warehouse: 'Kho Hà Nội' | 'Kho TP.HCM';
  unit: string;
  stock: number;
  minStock: number;
  unitPrice: number;
  lastUpdated: string;
}

export interface CrmContract {
  id: string;
  code: string;
  customerName: string;
  title: string;
  value: number;
  signedDate: string;
  expiryDate: string;
  status: 'Đã ký số & Hiệu lực' | 'Sắp hết hạn' | 'Chờ ký duyệt';
}

export interface FinanceTransaction {
  id: string;
  code: string;
  type: 'income' | 'expense';
  category: string;
  description: string;
  amount: number;
  date: string;
  creatorName: string;
}

export interface PayrollPeriodLock {
  period: string; // YYYY-MM
  status: 'open' | 'locked';
  lockedBy?: string;
  lockedAt?: string;
  unlockedBy?: string;
  unlockedAt?: string;
  note?: string;
}


export interface MeetingTranscriptLine {
  id: string;
  speakerId?: string;
  speakerName: string;
  timestamp: string;
  text: string;
}

export interface MeetingActionItem {
  id: string;
  title: string;
  assigneeId?: string;
  deadline: string;
  priority: TaskPriority;
  completed?: boolean;
  linkedTaskId?: string;
  selected?: boolean;
}

export interface MeetingRecord {
  id: string;
  code: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  durationMinutes: number;
  organizerId: string;
  projectId?: string;
  participantIds: string[];
  status: 'scheduled' | 'in_progress' | 'completed';
  transcriptLines: MeetingTranscriptLine[];
  attachments: AttachmentFile[];
  summary: string;
  decisions: string[];
  actionItems: MeetingActionItem[];
  aiProviderUsed?: string;
  aiAnalyzedAt?: string;
  createdAt: string;
}

export type JobStatus = 'open' | 'paused' | 'closed';

export interface JobPosting {
  id: string;
  code: string;
  title: string;
  department: string;
  level: string;
  headcount: number;
  budgetCost: number;
  deadline: string; // YYYY-MM-DD
  status: JobStatus;
  requiredSkills: string[];
  preferredSkills: string[];
  description: string;
  requirements: string;
  benefits: string;
  createdBy: string;
  createdAt: string; // YYYY-MM-DD
  aiGenerated?: boolean;
}

export type CandidateStage = 'applied' | 'interview' | 'offer' | 'onboarded' | 'rejected';

export interface CandidateInterview {
  id: string;
  scheduledAt: string; // YYYY-MM-DD HH:MM
  mode: 'online' | 'offline';
  locationOrLink: string;
  interviewerIds: string[];
  notes: string;
  aiSummary?: string;
  result?: 'pending' | 'pass' | 'fail';
}

export interface CandidateEmailLog {
  id: string;
  templateType: 'interview' | 'offer' | 'reject';
  subject: string;
  body: string;
  createdAt: string;
  createdBy: string;
}

export interface CandidateProfile {
  id: string;
  jobId: string;
  name: string;
  email: string;
  phone: string;
  source: 'TopCV' | 'LinkedIn' | 'Referral' | 'Website' | 'Khác';
  stage: CandidateStage;
  cvFile?: AttachmentFile;
  cvText: string;
  matchScore: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  aiEvaluation?: string;
  interviews: CandidateInterview[];
  emailLogs: CandidateEmailLog[];
  rejectedReason?: string;
  hiredEmployeeId?: string;
  appliedAt: string; // YYYY-MM-DD
  stageUpdatedAt: string; // YYYY-MM-DD
}

export type AiProvider = 'gemini' | 'openai';

export interface AiPublicStatus {
  configured: boolean;
  provider: AiProvider;
  model: string;
  maskedKey: string;
  hasEnvKey?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}


export type SignFlowMode = 'sequential' | 'parallel';
export type SignStepRole = 'initial' | 'approve' | 'sign' | 'seal';
export type SignStepStatus = 'waiting' | 'pending' | 'signed' | 'rejected';

export interface SignSignerStep {
  id: string;
  order: number;
  signerId: string;
  role: SignStepRole;
  status: SignStepStatus;
  signedAt?: string;
  signMethod?: 'canvas' | 'image' | 'cloud_ca';
  signatureDataUrl?: string;
  otpVerified?: boolean;
  caProviderUsed?: string;
  rejectReason?: string;
  ipAddress?: string;
}

export interface SignComment {
  id: string;
  authorId: string;
  content: string;
  createdAt: string;
}

export interface SignAuditEvent {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  action: string;
  detail: string;
  hashSnapshot?: string;
}

export type SignDocumentStatus = 'draft' | 'in_progress' | 'completed' | 'rejected';

export interface SignDocument {
  id: string;
  code: string;
  title: string;
  category: 'Hợp đồng Lao động' | 'Hợp đồng Kinh doanh' | 'Văn bản Nội bộ' | 'Quyết định / Tờ trình';
  linkedType?: 'crm_contract' | 'hr_contract' | 'company_doc';
  linkedId?: string;
  contentSummary: string;
  attachment?: AttachmentFile;
  creatorId: string;
  flowMode: SignFlowMode;
  status: SignDocumentStatus;
  deadline: string; // YYYY-MM-DD
  signers: SignSignerStep[];
  comments: SignComment[];
  auditTrail: SignAuditEvent[];
  documentHash?: string;
  sealSignature?: string;
  createdAt: string;
  completedAt?: string;
}

export type CaProvider = 'internal_sha256' | 'vnpt_smartca' | 'viettel_mysign' | 'bkav_ca' | 'fpt_ca';

export interface CaPublicStatus {
  configured: boolean;
  provider: CaProvider;
  accountLabel: string;
  maskedSecret: string;
  updatedAt?: string;
  updatedBy?: string;
}
