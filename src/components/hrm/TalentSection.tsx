import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  Calendar,
  CheckCircle2,
  Copy,
  FileText,
  Mail,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Upload,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CandidateEmailLog, CandidateInterview, CandidateProfile, CandidateStage, JobPosting } from '../../types';
import { resolveMediaUrl, uploadFileToServer } from '../../utils/apiClient';
import { getLocalDateStr } from '../../utils/dateUtils';
import { computeRecruitmentAnalytics, rankCandidatesForJob } from '../../utils/talentAnalytics';
import { Modal } from '../common/Modal';

type TalentSubTab = 'pipeline' | 'jobs' | 'analytics';

const STAGES: { id: CandidateStage; label: string; cls: string; badge: string }[] = [
  { id: 'applied', label: 'Hồ sơ ứng tuyển', cls: 'bg-slate-100/80 border-slate-200', badge: 'bg-white text-slate-700' },
  { id: 'interview', label: 'Phỏng vấn chuyên môn', cls: 'bg-sky-50/80 border-sky-200', badge: 'bg-sky-600 text-white' },
  { id: 'offer', label: 'Gửi thư mời (Offer)', cls: 'bg-violet-50/80 border-violet-200', badge: 'bg-violet-600 text-white' },
  { id: 'onboarded', label: 'Nhận việc (Onboard)', cls: 'bg-emerald-50/80 border-emerald-200', badge: 'bg-emerald-600 text-white' },
  { id: 'rejected', label: 'Chưa phù hợp', cls: 'bg-rose-50/60 border-rose-200', badge: 'bg-rose-600 text-white' },
];

export const TalentSection: React.FC = () => {
  const {
    jobPostings,
    candidates,
    employees,
    departmentPermissions,
    canManageRecruitment,
    aiStatus,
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
    showToast,
  } = useApp();

  const [subTab, setSubTab] = useState<TalentSubTab>('pipeline');
  const [selectedJobFilter, setSelectedJobFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'kanban' | 'ranking'>('kanban');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [showJdModal, setShowJdModal] = useState(false);
  const [showCandModal, setShowCandModal] = useState(false);
  const [selectedCandId, setSelectedCandId] = useState<string | null>(null);
  const [onboardTarget, setOnboardTarget] = useState<CandidateProfile | null>(null);

  // JD form
  const [jdTitle, setJdTitle] = useState('');
  const [jdDept, setJdDept] = useState('Phòng Công nghệ & Sản phẩm');
  const [jdLevel, setJdLevel] = useState('Middle');
  const [jdHeadcount, setJdHeadcount] = useState(1);
  const [jdBudget, setJdBudget] = useState(10000000);
  const [jdDeadline, setJdDeadline] = useState(() => getLocalDateStr());
  const [jdSkillsHint, setJdSkillsHint] = useState('');
  const [jdRequiredSkills, setJdRequiredSkills] = useState('');
  const [jdPreferredSkills, setJdPreferredSkills] = useState('');
  const [jdDescription, setJdDescription] = useState('');
  const [jdRequirements, setJdRequirements] = useState('');
  const [jdBenefits, setJdBenefits] = useState('');
  const [isGeneratingJd, setIsGeneratingJd] = useState(false);

  // Add Candidate form
  const [candJobId, setCandJobId] = useState(() => jobPostings[0]?.id || '');
  const [candName, setCandName] = useState('');
  const [candEmail, setCandEmail] = useState('');
  const [candPhone, setCandPhone] = useState('');
  const [candSource, setCandSource] = useState<CandidateProfile['source']>('TopCV');
  const [candCvText, setCandCvText] = useState('');
  const [candCvFile, setCandCvFile] = useState<CandidateProfile['cvFile'] | undefined>(undefined);
  const [isUploadingCv, setIsUploadingCv] = useState(false);

  // Candidate Detail interactive state
  const [isScreening, setIsScreening] = useState(false);
  const [intDateTime, setIntDateTime] = useState(() => `${getLocalDateStr()} 14:00`);
  const [intMode, setIntMode] = useState<'online' | 'offline'>('online');
  const [intLocation, setIntLocation] = useState('https://meet.1tech.vn/interview');
  const [intNotesDraft, setIntNotesDraft] = useState<Record<string, string>>({});
  const [isSummarizingInt, setIsSummarizingInt] = useState(false);
  const [isDraftingEmail, setIsDraftingEmail] = useState(false);
  const [emailTemplateType, setEmailTemplateType] = useState<CandidateEmailLog['templateType']>('interview');
  const [aiFeedbackError, setAiFeedbackError] = useState<string | null>(null);

  // Onboard modal form
  const [obUserId, setObUserId] = useState('');
  const [obRole, setObRole] = useState('');
  const [obDept, setObDept] = useState('Phòng Công nghệ & Sản phẩm');
  const [obBranch, setObBranch] = useState('Trụ sở Hà Nội');
  const [obError, setObError] = useState<string | null>(null);

  const selectedCand = candidates.find((c) => c.id === selectedCandId) || null;
  const todayStr = getLocalDateStr();

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      if (selectedJobFilter !== 'all' && c.jobId !== selectedJobFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.matchedSkills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [candidates, selectedJobFilter, searchQuery]);

  const rankedList = useMemo(
    () => rankCandidatesForJob(filteredCandidates, selectedJobFilter === 'all' ? undefined : selectedJobFilter),
    [filteredCandidates, selectedJobFilter]
  );

  const analytics = useMemo(
    () => computeRecruitmentAnalytics(jobPostings, candidates, todayStr),
    [jobPostings, candidates, todayStr]
  );

  const handleGenerateJdAi = async () => {
    if (!jdTitle.trim()) {
      showToast('Vui lòng nhập Tên vị trí trước khi nhờ AI tạo JD.');
      return;
    }
    setIsGeneratingJd(true);
    setAiFeedbackError(null);
    const res = await generateJdWithAi({
      title: jdTitle.trim(),
      department: jdDept,
      level: jdLevel,
      skillsHint: jdSkillsHint || jdRequiredSkills,
    });
    setIsGeneratingJd(false);
    if (!res.ok || !res.jd) {
      setAiFeedbackError(res.error || 'Không thể sinh JD bằng AI.');
      return;
    }
    setJdDescription(res.jd.description);
    setJdRequirements(res.jd.requirements);
    setJdBenefits(res.jd.benefits);
    setJdRequiredSkills(res.jd.requiredSkills.join(', '));
    setJdPreferredSkills(res.jd.preferredSkills.join(', '));
  };

  const handleSaveJd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jdTitle.trim()) return;
    createJobPosting({
      title: jdTitle.trim(),
      department: jdDept,
      level: jdLevel,
      headcount: Number(jdHeadcount) || 1,
      budgetCost: Number(jdBudget) || 0,
      deadline: jdDeadline || getLocalDateStr(),
      status: 'open',
      requiredSkills: jdRequiredSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      preferredSkills: jdPreferredSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      description: jdDescription.trim(),
      requirements: jdRequirements.trim(),
      benefits: jdBenefits.trim(),
      aiGenerated: Boolean(jdDescription),
    });
    setJdTitle('');
    setJdDescription('');
    setJdRequirements('');
    setJdBenefits('');
    setShowJdModal(false);
  };

  const handleUploadCv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingCv(true);
    try {
      const up = await uploadFileToServer(file);
      if (!up.ok || !up.url) {
        showToast(up.error || 'Tải tệp CV thất bại.');
        return;
      }
      setCandCvFile({
        id: up.id || `cv-${Date.now()}`,
        name: up.name || file.name,
        size: up.size || '500 KB',
        type: up.type || 'pdf',
        url: up.url,
      });
      if (/\.txt$|\.md$/i.test(file.name)) {
        const textContent = await file.text().catch(() => '');
        if (textContent) setCandCvText(textContent.slice(0, 6000));
      }
      showToast(`Đã tải CV: ${up.name || file.name}`);
    } finally {
      setIsUploadingCv(false);
    }
  };

  const handleSaveCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!candName.trim() || !candJobId) return;
    const created = addCandidate({
      jobId: candJobId,
      name: candName.trim(),
      email: candEmail.trim(),
      phone: candPhone.trim(),
      source: candSource,
      stage: 'applied',
      cvFile: candCvFile,
      cvText: candCvText.trim(),
    });
    setCandName('');
    setCandEmail('');
    setCandPhone('');
    setCandCvText('');
    setCandCvFile(undefined);
    setShowCandModal(false);
    setSelectedCandId(created.id);
  };

  const openOnboardConfirmModal = (cand: CandidateProfile) => {
    const job = jobPostings.find((j) => j.id === cand.jobId);
    const cleanHandle = (cand.email.split('@')[0] || 'nv.moi').replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase();
    setObUserId(`nv.${cleanHandle}`);
    setObRole(job?.title || 'Chuyên viên');
    setObDept(job?.department || 'Phòng Công nghệ & Sản phẩm');
    setObBranch('Trụ sở Hà Nội');
    setObError(null);
    setOnboardTarget(cand);
  };

  const handleConfirmOnboard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardTarget) return;
    const res = onboardCandidateToHrm(onboardTarget.id, {
      userId: obUserId,
      name: onboardTarget.name,
      role: obRole,
      department: obDept,
      branch: obBranch,
      email: onboardTarget.email,
      phone: onboardTarget.phone,
    });
    if (!res.ok) {
      setObError(res.error || 'Không thể tiếp nhận nhân sự.');
      return;
    }
    setOnboardTarget(null);
  };

  const handleStageChange = (cand: CandidateProfile, nextStage: CandidateStage) => {
    if (nextStage === 'onboarded' && !cand.hiredEmployeeId) {
      openOnboardConfirmModal(cand);
      return;
    }
    moveCandidateStage(cand.id, nextStage);
  };

  const handleScreenAi = async (candId: string) => {
    setIsScreening(true);
    setAiFeedbackError(null);
    const res = await screenCandidateWithAi(candId);
    if (!res.ok) setAiFeedbackError(res.error || 'Sàng lọc CV thất bại.');
    setIsScreening(false);
  };

  const handleScheduleInterview = () => {
    if (!selectedCand) return;
    const entry: CandidateInterview = {
      id: `int-${Date.now()}`,
      scheduledAt: intDateTime,
      mode: intMode,
      locationOrLink: intLocation,
      interviewerIds: [employees[0]?.id || 'emp-1'],
      notes: '',
      result: 'pending',
    };
    updateCandidate(selectedCand.id, {
      stage: selectedCand.stage === 'applied' ? 'interview' : selectedCand.stage,
      stageUpdatedAt: getLocalDateStr(),
      interviews: [entry, ...selectedCand.interviews],
    });
    showToast('Đã lưu lịch phỏng vấn cho ứng viên');
  };

  const handleSummarizeInterview = async (cand: CandidateProfile, interview: CandidateInterview) => {
    const rawNotes = intNotesDraft[interview.id] ?? interview.notes;
    if (!rawNotes.trim()) {
      showToast('Vui lòng nhập ghi chú phỏng vấn trước khi nhờ AI tóm tắt.');
      return;
    }
    setIsSummarizingInt(true);
    setAiFeedbackError(null);
    const res = await summarizeInterviewWithAi(cand.id, interview.id, rawNotes);
    if (!res.ok) setAiFeedbackError(res.error || 'Không thể tóm tắt phỏng vấn.');
    setIsSummarizingInt(false);
  };

  const handleDraftEmail = async (cand: CandidateProfile) => {
    setIsDraftingEmail(true);
    setAiFeedbackError(null);
    const res = await draftCandidateEmailWithAi(cand.id, emailTemplateType, cand.interviews[0] || null);
    if (!res.ok) setAiFeedbackError(res.error || 'Không thể soạn Email AI.');
    setIsDraftingEmail(false);
  };

  // RBAC: nhân viên không có quyền tuyển dụng chỉ xem JD đang tuyển để giới thiệu/ứng tuyển nội bộ
  if (!canManageRecruitment) {
    const openJobs = jobPostings.filter((j) => j.status === 'open');
    return (
      <div className="space-y-4">
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">Chế độ Xem Cơ hội Nghề nghiệp Nội bộ</div>
            <div className="text-amber-700 mt-0.5">
              Chỉ Phòng Nhân sự (HR) và Quản lý được phân quyền tuyển dụng mới truy cập hồ sơ ứng viên, điểm chấm CV và báo cáo chi phí tuyển dụng. Bạn có thể xem các vị trí đang tuyển bên dưới.
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {openJobs.map((job) => (
            <div key={job.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-indigo-600">{job.code}</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px]">
                  Cần tuyển {job.headcount} người
                </span>
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">{job.title}</h3>
              <div className="text-xs text-slate-500">
                {job.department} • Cấp bậc {job.level} • Hạn {job.deadline}
              </div>
              <div className="flex flex-wrap gap-1 pt-1">
                {job.requiredSkills.map((s) => (
                  <span key={s} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-50 border border-violet-200 text-violet-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">1AI Talent — Tuyển Dụng Thông Minh</h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                  aiStatus.configured
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                {aiStatus.configured ? `AI ${aiStatus.provider.toUpperCase()} Sẵn sàng` : 'Chưa gắn API Key AI'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Tạo JD AI, sàng lọc &amp; xếp hạng % Match CV thật, lịch phỏng vấn, Email cá nhân hóa &amp; Onboard thẳng sang 1HRM.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
            {[
              { id: 'pipeline' as TalentSubTab, label: 'Pipeline & Sàng lọc CV', icon: Users },
              { id: 'jobs' as TalentSubTab, label: `Tin tuyển dụng (${jobPostings.length})`, icon: Briefcase },
              { id: 'analytics' as TalentSubTab, label: 'Phân tích & Rủi ro', icon: TrendingUp },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                    subTab === item.id ? 'bg-white text-violet-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowJdModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-700 text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5" /> Tạo JD AI
          </button>
          <button
            type="button"
            onClick={() => {
              if (!candJobId && jobPostings[0]) setCandJobId(jobPostings[0].id);
              setShowCandModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5" /> Thêm Ứng viên &amp; CV
          </button>
        </div>
      </div>

      {(!aiStatus.configured || aiFeedbackError) && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>{aiFeedbackError || 'Cần cấu hình Gemini hoặc OpenAI API Key tại /admin để dùng nút AI.'}</strong>{' '}
            Bạn vẫn có thể tạo JD, tải CV, chuyển vòng Kanban và tiếp nhận nhân sự Onboard bình thường.
          </div>
        </div>
      )}

      {/* SUBTAB 1: PIPELINE & CV RANKING */}
      {subTab === 'pipeline' && (
        <div className="space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-[220px] flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm ứng viên, email, kỹ năng..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>
              <select
                value={selectedJobFilter}
                onChange={(e) => setSelectedJobFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
              >
                <option value="all">Tất cả vị trí ({candidates.length} ứng viên)</option>
                {jobPostings.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.code} — {j.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex bg-slate-100 p-1 rounded-xl font-bold shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`px-3 py-1 rounded-lg ${viewMode === 'kanban' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'}`}
              >
                Bảng Kanban
              </button>
              <button
                type="button"
                onClick={() => setViewMode('ranking')}
                className={`px-3 py-1 rounded-lg ${viewMode === 'ranking' ? 'bg-white text-violet-700 shadow-2xs' : 'text-slate-500'}`}
              >
                Xếp hạng % Match AI
              </button>
            </div>
          </div>

          {viewMode === 'kanban' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
              {STAGES.map((col) => {
                const items = filteredCandidates.filter((c) => c.stage === col.id);
                return (
                  <div key={col.id} className={`rounded-2xl p-3 border space-y-2.5 ${col.cls}`}>
                    <div className="flex items-center justify-between text-xs font-extrabold text-slate-800">
                      <span>{col.label}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] ${col.badge}`}>{items.length}</span>
                    </div>
                    <div className="space-y-2">
                      {items.length === 0 ? (
                        <div className="text-[11px] text-slate-400 text-center py-4">Chưa có ứng viên</div>
                      ) : (
                        items.map((cand) => {
                          const job = jobPostings.find((j) => j.id === cand.jobId);
                          return (
                            <div
                              key={cand.id}
                              className="bg-white rounded-xl border border-slate-200 p-3 text-xs shadow-2xs space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedCandId(cand.id)}
                                  className="text-left font-extrabold text-slate-900 hover:text-violet-700"
                                >
                                  {cand.name}
                                </button>
                                {typeof cand.matchScore === 'number' && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold shrink-0 ${
                                      cand.matchScore >= 80
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : cand.matchScore >= 60
                                          ? 'bg-amber-50 text-amber-700'
                                          : 'bg-rose-50 text-rose-700'
                                    }`}
                                  >
                                    {cand.matchScore}% Match
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-semibold text-slate-600 line-clamp-1">
                                {job?.title || 'Vị trí tuyển dụng'}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                Nguồn: {cand.source} • {cand.appliedAt}
                              </div>
                              <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
                                <button
                                  type="button"
                                  onClick={() => setSelectedCandId(cand.id)}
                                  className="text-[11px] font-bold text-violet-600 hover:underline"
                                >
                                  Chi tiết / AI
                                </button>
                                <select
                                  value={cand.stage}
                                  onChange={(e) => handleStageChange(cand, e.target.value as CandidateStage)}
                                  className="text-[10px] font-bold px-1.5 py-1 rounded-lg border border-slate-200 bg-slate-50"
                                >
                                  {STAGES.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-3">Hạng</th>
                    <th className="py-2.5 px-3">Ứng viên</th>
                    <th className="py-2.5 px-3">Vị trí JD</th>
                    <th className="py-2.5 px-3">% Match AI</th>
                    <th className="py-2.5 px-3">Kỹ năng đạt / Thiếu</th>
                    <th className="py-2.5 px-3">Giai đoạn</th>
                    <th className="py-2.5 px-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rankedList.map(({ candidate: c, rank }) => {
                    const job = jobPostings.find((j) => j.id === c.jobId);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-extrabold text-violet-700">#{rank}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{c.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {c.source} • {c.email}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-700">{job?.title || '-'}</td>
                        <td className="py-2.5 px-3">
                          {typeof c.matchScore === 'number' ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-extrabold">
                              {c.matchScore}%
                            </span>
                          ) : (
                            <span className="text-slate-400">Chưa chấm</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 max-w-xs">
                          <div className="flex flex-wrap gap-1">
                            {c.matchedSkills.map((sk) => (
                              <span key={sk} className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                                ✓ {sk}
                              </span>
                            ))}
                            {c.missingSkills.map((sk) => (
                              <span key={sk} className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-semibold">
                                ✗ {sk}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold">{STAGES.find((s) => s.id === c.stage)?.label}</td>
                        <td className="py-2.5 px-3 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => handleScreenAi(c.id)}
                            className="px-2.5 py-1 rounded-lg bg-violet-50 text-violet-700 font-bold hover:bg-violet-100"
                          >
                            Sàng lọc AI
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedCandId(c.id)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold hover:bg-slate-200"
                          >
                            Chi tiết
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: JOBS MANAGEMENT */}
      {subTab === 'jobs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {jobPostings.map((job) => {
            const count = candidates.filter((c) => c.jobId === job.id).length;
            const hired = candidates.filter((c) => c.jobId === job.id && c.stage === 'onboarded').length;
            return (
              <div key={job.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-violet-600">{job.code}</span>
                  <select
                    value={job.status}
                    onChange={(e) => updateJobPosting(job.id, { status: e.target.value as JobPosting['status'] })}
                    className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 font-bold text-[11px]"
                  >
                    <option value="open">Đang tuyển</option>
                    <option value="paused">Tạm dừng</option>
                    <option value="closed">Đã đóng</option>
                  </select>
                </div>
                <h3 className="text-sm font-extrabold text-slate-900">{job.title}</h3>
                <div className="text-slate-500">
                  {job.department} • {job.level} • Cần {job.headcount} người (Đã nhận {hired}) • Hạn {job.deadline}
                </div>
                <div className="text-slate-600 whitespace-pre-line bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                  {job.description || 'Chưa có mô tả chi tiết'}
                </div>
                <div className="flex flex-wrap gap-1">
                  {job.requiredSkills.map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 font-semibold text-[11px]">
                      {s}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                  <span>Ngân sách: {job.budgetCost.toLocaleString('vi-VN')} đ</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedJobFilter(job.id);
                      setSubTab('pipeline');
                    }}
                    className="font-bold text-violet-600 hover:underline"
                  >
                    Xem {count} ứng viên →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SUBTAB 3: ANALYTICS & RISK ALERTS */}
      {subTab === 'analytics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="text-[11px] font-semibold text-slate-500">Tin đang mở / Tổng hồ sơ</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                {analytics.openJobs} JD • {analytics.totalCandidates} CV
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="text-[11px] font-semibold text-slate-500">Time to Hire (Trung bình)</div>
              <div className="text-xl font-extrabold text-violet-700 mt-1">{analytics.avgTimeToHireDays} ngày</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="text-[11px] font-semibold text-slate-500">Cost per Hire (Chi phí / NS)</div>
              <div className="text-xl font-extrabold text-emerald-700 mt-1">
                {analytics.costPerHire.toLocaleString('vi-VN')} đ
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="text-[11px] font-semibold text-slate-500">Cảnh báo Rủi ro Tuyển dụng</div>
              <div className="text-xl font-extrabold text-rose-600 mt-1">{analytics.risks.length} cảnh báo</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
              <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Award className="w-4 h-4 text-violet-600" />
                Hiệu quả theo Nguồn Tuyển Dụng
              </h3>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">Nguồn</th>
                    <th className="py-2">Hồ sơ</th>
                    <th className="py-2">Vào PV+</th>
                    <th className="py-2">Nhận việc</th>
                    <th className="py-2">% Match TB</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.sourceEfficiency.map((row) => (
                    <tr key={row.source}>
                      <td className="py-2 font-bold text-slate-800">{row.source}</td>
                      <td className="py-2">{row.total}</td>
                      <td className="py-2">{row.interviewedOrLater}</td>
                      <td className="py-2 font-bold text-emerald-600">
                        {row.hired} ({row.hireRatePct}%)
                      </td>
                      <td className="py-2">{row.avgMatchScore !== null ? `${row.avgMatchScore}%` : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
              <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Cảnh báo Rủi ro &amp; Điểm nghẽn Pipeline
              </h3>
              {analytics.risks.length === 0 ? (
                <div className="py-6 text-center text-xs text-emerald-600 font-semibold">
                  ✓ Không phát hiện tin tuyển dụng quá hạn hay ứng viên bị kẹt vòng.
                </div>
              ) : (
                analytics.risks.map((risk) => (
                  <div
                    key={risk.id}
                    className={`p-3 rounded-xl border text-xs ${
                      risk.severity === 'critical'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <div className="font-bold">{risk.title}</div>
                    <div className="text-[11px] opacity-90 mt-0.5">{risk.detail}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE JD + AI JD GENERATOR */}
      <Modal open={showJdModal} onClose={() => setShowJdModal(false)} title="Tạo Tin Tuyển Dụng (1AI Talent)">
        <form onSubmit={handleSaveJd} className="p-5 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-bold mb-1">Tên vị trí *</label>
              <input
                required
                type="text"
                value={jdTitle}
                onChange={(e) => setJdTitle(e.target.value)}
                placeholder="VD: Kỹ sư React Senior"
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Phòng ban</label>
              <select
                value={jdDept}
                onChange={(e) => setJdDept(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              >
                {departmentPermissions.map((d) => (
                  <option key={d.department} value={d.department}>
                    {d.department}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="block font-bold mb-1">Cấp bậc</label>
              <input
                type="text"
                value={jdLevel}
                onChange={(e) => setJdLevel(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Số lượng</label>
              <input
                type="number"
                min={1}
                value={jdHeadcount}
                onChange={(e) => setJdHeadcount(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Ngân sách (đ)</label>
              <input
                type="number"
                min={0}
                value={jdBudget}
                onChange={(e) => setJdBudget(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Hạn tuyển</label>
              <input
                type="date"
                value={jdDeadline}
                onChange={(e) => setJdDeadline(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 items-end bg-violet-50/70 p-3 rounded-xl border border-violet-200">
            <div className="flex-1 w-full">
              <label className="block font-bold text-violet-900 mb-1">Gợi ý nhanh để AI tự viết JD</label>
              <input
                type="text"
                value={jdSkillsHint}
                onChange={(e) => setJdSkillsHint(e.target.value)}
                placeholder="VD: React, TypeScript, SQLite, giao tiếp tốt..."
                className="w-full px-3 py-2 rounded-xl border border-violet-200 bg-white"
              />
            </div>
            <button
              type="button"
              disabled={isGeneratingJd}
              onClick={handleGenerateJdAi}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 text-white font-bold shrink-0 disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isGeneratingJd ? 'Đang tạo JD...' : 'Tạo JD bằng AI'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-bold mb-1">Kỹ năng bắt buộc (cách nhau dấu phẩy)</label>
              <input
                type="text"
                value={jdRequiredSkills}
                onChange={(e) => setJdRequiredSkills(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Kỹ năng ưu tiên</label>
              <input
                type="text"
                value={jdPreferredSkills}
                onChange={(e) => setJdPreferredSkills(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div>
            <label className="block font-bold mb-1">Mô tả công việc</label>
            <textarea rows={3} value={jdDescription} onChange={(e) => setJdDescription(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-200" />
          </div>
          <div>
            <label className="block font-bold mb-1">Yêu cầu ứng viên</label>
            <textarea rows={2} value={jdRequirements} onChange={(e) => setJdRequirements(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-200" />
          </div>
          <div>
            <label className="block font-bold mb-1">Quyền lợi</label>
            <textarea rows={2} value={jdBenefits} onChange={(e) => setJdBenefits(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-200" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowJdModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">
              Đóng
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-violet-600 text-white font-bold">
              Lưu Tin Tuyển Dụng
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ADD CANDIDATE + CV UPLOAD */}
      <Modal open={showCandModal} onClose={() => setShowCandModal(false)} title="Tiếp nhận Hồ sơ Ứng viên & CV">
        <form onSubmit={handleSaveCandidate} className="p-5 space-y-3 text-xs">
          <div>
            <label className="block font-bold mb-1">Ứng tuyển vị trí *</label>
            <select
              required
              value={candJobId}
              onChange={(e) => setCandJobId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
            >
              {jobPostings.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.code} — {j.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-bold mb-1">Họ tên ứng viên *</label>
              <input required type="text" value={candName} onChange={(e) => setCandName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            </div>
            <div>
              <label className="block font-bold mb-1">Nguồn hồ sơ</label>
              <select value={candSource} onChange={(e) => setCandSource(e.target.value as CandidateProfile['source'])} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white">
                <option value="TopCV">TopCV</option>
                <option value="LinkedIn">LinkedIn</option>
                <option value="Referral">Referral (Nội bộ)</option>
                <option value="Website">Website</option>
                <option value="Khác">Khác</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-bold mb-1">Email *</label>
              <input required type="email" value={candEmail} onChange={(e) => setCandEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            </div>
            <div>
              <label className="block font-bold mb-1">Số điện thoại</label>
              <input type="text" value={candPhone} onChange={(e) => setCandPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-700">Đính kèm file CV thật (PDF / DOCX / TXT)</span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 font-bold cursor-pointer hover:bg-slate-100">
                <Upload className="w-3.5 h-3.5 text-violet-600" />
                {isUploadingCv ? 'Đang tải...' : 'Chọn tệp CV'}
                <input type="file" accept=".pdf,.doc,.docx,.txt,.md" onChange={handleUploadCv} className="hidden" />
              </label>
            </div>
            {candCvFile && (
              <div className="text-[11px] font-semibold text-emerald-700">
                ✓ Đã tải tệp: {candCvFile.name} ({candCvFile.size})
              </div>
            )}
          </div>

          <div>
            <label className="block font-bold mb-1">Tóm tắt / Nội dung CV (tùy chọn bổ sung cho AI sàng lọc)</label>
            <textarea rows={4} value={candCvText} onChange={(e) => setCandCvText(e.target.value)} placeholder="Dán kinh nghiệm, kỹ năng, học vấn từ CV..." className="w-full p-2.5 rounded-xl border border-slate-200" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowCandModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-violet-600 text-white font-bold">
              Lưu Ứng viên
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: CANDIDATE 360 DETAIL (AI SCREENING + INTERVIEW + AI EMAIL + ONBOARD) */}
      <Modal
        open={Boolean(selectedCand)}
        onClose={() => setSelectedCandId(null)}
        title={selectedCand ? `Hồ sơ Ứng viên: ${selectedCand.name}` : ''}
        subtitle={selectedCand ? `${selectedCand.email} • ${selectedCand.phone} • Nguồn: ${selectedCand.source}` : undefined}
      >
        {selectedCand && (
          <div className="p-5 space-y-4 text-xs max-h-[78vh] overflow-y-auto">
            {/* CV & AI Screening */}
            <div className="p-4 rounded-2xl bg-violet-50/70 border border-violet-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-600" />
                  <span className="font-extrabold text-violet-950">Sàng lọc &amp; Chấm điểm CV AI</span>
                  {typeof selectedCand.matchScore === 'number' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-violet-300 text-violet-700 font-extrabold">
                      {selectedCand.matchScore}% Match
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isScreening}
                  onClick={() => handleScreenAi(selectedCand.id)}
                  className="px-3 py-1.5 rounded-xl bg-violet-600 text-white font-bold disabled:opacity-60"
                >
                  {isScreening ? 'Đang chấm CV...' : 'Chấm điểm CV bằng AI'}
                </button>
              </div>

              {selectedCand.cvFile?.url && (
                <a
                  href={resolveMediaUrl(selectedCand.cvFile.url)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-violet-700 font-bold hover:underline"
                >
                  <FileText className="w-3.5 h-3.5" /> Mở tệp CV đã tải lên ({selectedCand.cvFile.name})
                </a>
              )}

              {selectedCand.aiEvaluation && (
                <p className="text-slate-700 bg-white rounded-xl p-2.5 border border-violet-100">{selectedCand.aiEvaluation}</p>
              )}

              <div className="flex flex-wrap gap-1.5">
                {selectedCand.matchedSkills.map((s) => (
                  <span key={s} className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                    ✓ Đạt: {s}
                  </span>
                ))}
                {selectedCand.missingSkills.map((s) => (
                  <span key={s} className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-bold text-[11px]">
                    ✗ Thiếu: {s}
                  </span>
                ))}
              </div>
            </div>

            {/* Stage + Onboard to 1HRM */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700">Giai đoạn:</span>
                <select
                  value={selectedCand.stage}
                  onChange={(e) => handleStageChange(selectedCand, e.target.value as CandidateStage)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold"
                >
                  {STAGES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {selectedCand.hiredEmployeeId ? (
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Đã tiếp nhận vào 1HRM ({selectedCand.hiredEmployeeId})
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => openOnboardConfirmModal(selectedCand)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                >
                  <UserCheck className="w-3.5 h-3.5" /> Onboard vào Danh bạ 1HRM
                </button>
              )}
            </div>

            {/* Interview Scheduling & AI Interview Summary */}
            <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200 space-y-3">
              <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-sky-600" /> Lịch Phỏng Vấn &amp; Tóm Tắt Đánh Giá AI
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={intDateTime}
                  onChange={(e) => setIntDateTime(e.target.value)}
                  placeholder="YYYY-MM-DD HH:MM"
                  className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                />
                <select
                  value={intMode}
                  onChange={(e) => setIntMode(e.target.value as 'online' | 'offline')}
                  className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="online">Phỏng vấn Online</option>
                  <option value="offline">Trực tiếp tại VP</option>
                </select>
                <input
                  type="text"
                  value={intLocation}
                  onChange={(e) => setIntLocation(e.target.value)}
                  placeholder="Link họp / Phòng họp"
                  className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                />
                <button
                  type="button"
                  onClick={handleScheduleInterview}
                  className="sm:col-span-2 px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold"
                >
                  + Đặt lịch
                </button>
              </div>

              {selectedCand.interviews.map((interview) => (
                <div key={interview.id} className="bg-white rounded-xl border border-sky-200 p-3 space-y-2">
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span>
                      {interview.scheduledAt} ({interview.mode === 'online' ? 'Online' : 'Trực tiếp'}) — {interview.locationOrLink}
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={intNotesDraft[interview.id] ?? interview.notes}
                    onChange={(e) => setIntNotesDraft((prev) => ({ ...prev, [interview.id]: e.target.value }))}
                    placeholder="Ghi chú buổi phỏng vấn để AI tóm tắt..."
                    className="w-full p-2 rounded-lg border border-slate-200"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={isSummarizingInt}
                      onClick={() => handleSummarizeInterview(selectedCand, interview)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-indigo-600 text-white font-bold disabled:opacity-60"
                    >
                      <Sparkles className="w-3 h-3" /> {isSummarizingInt ? 'Đang tóm tắt...' : 'Tóm tắt Phỏng vấn AI'}
                    </button>
                  </div>
                  {interview.aiSummary && (
                    <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-950 whitespace-pre-line border border-indigo-200">
                      {interview.aiSummary}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* AI Personalized Email Drafting */}
            <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-emerald-600" /> Soạn Email Tuyển Dụng Cá Nhân Hóa (AI)
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={emailTemplateType}
                    onChange={(e) => setEmailTemplateType(e.target.value as CandidateEmailLog['templateType'])}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold"
                  >
                    <option value="interview">Thư mời Phỏng vấn</option>
                    <option value="offer">Thư mời Nhận việc (Offer)</option>
                    <option value="reject">Thư cảm ơn / Từ chối</option>
                  </select>
                  <button
                    type="button"
                    disabled={isDraftingEmail}
                    onClick={() => handleDraftEmail(selectedCand)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold disabled:opacity-60"
                  >
                    {isDraftingEmail ? 'Đang soạn...' : 'Soạn Email AI'}
                  </button>
                </div>
              </div>

              {selectedCand.emailLogs.map((eml) => (
                <div key={eml.id} className="bg-white rounded-xl border border-emerald-200 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{eml.subject}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(`${eml.subject}\n\n${eml.body}`);
                          showToast('Đã sao chép nội dung Email!');
                        }}
                        className="inline-flex items-center gap-1 text-emerald-700 font-bold hover:underline"
                      >
                        <Copy className="w-3 h-3" /> Sao chép
                      </button>
                      <a
                        href={`mailto:${encodeURIComponent(selectedCand.email)}?subject=${encodeURIComponent(eml.subject)}&body=${encodeURIComponent(eml.body)}`}
                        className="text-blue-600 font-bold hover:underline"
                      >
                        Mở ứng dụng Mail
                      </a>
                    </div>
                  </div>
                  <p className="text-slate-600 whitespace-pre-line">{eml.body}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: ONBOARD CANDIDATE -> 1HRM EMPLOYEE DIRECTORY (Q-04) */}
      <Modal
        open={Boolean(onboardTarget)}
        onClose={() => setOnboardTarget(null)}
        title="Xác nhận Tiếp nhận Nhân sự sang Danh bạ 1HRM"
        subtitle={onboardTarget ? `Ứng viên: ${onboardTarget.name} (${onboardTarget.email})` : undefined}
      >
        {onboardTarget && (
          <form onSubmit={handleConfirmOnboard} className="p-5 space-y-3 text-xs">
            {obError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">{obError}</div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block font-bold mb-1">Mã / ID Tài khoản *</label>
                <input
                  required
                  type="text"
                  value={obUserId}
                  onChange={(e) => setObUserId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Chức danh *</label>
                <input
                  required
                  type="text"
                  value={obRole}
                  onChange={(e) => setObRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block font-bold mb-1">Phòng ban</label>
                <select value={obDept} onChange={(e) => setObDept(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white">
                  {departmentPermissions.map((d) => (
                    <option key={d.department} value={d.department}>
                      {d.department}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Chi nhánh</label>
                <input type="text" value={obBranch} onChange={(e) => setObBranch(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
              </div>
            </div>
            <div className="text-[11px] text-slate-500">
              Hệ thống sẽ tạo hồ sơ nhân sự mới trên Danh bạ 1HRM (kiểm tra không trùng ID/Email) và đánh dấu ứng viên ở trạng thái Nhận việc (Onboard).
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOnboardTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">
                Hủy
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold">
                Xác nhận Tiếp nhận sang 1HRM
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
