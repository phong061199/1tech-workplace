import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eraser,
  FileCheck2,
  FileSignature,
  FileText,
  KeyRound,
  Lock,
  MessageSquare,
  PenTool,
  Plus,
  Printer,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  SignDocument,
  SignFlowMode,
  SignSignerStep,
  SignStepRole,
} from '../../types';
import { resolveMediaUrl, uploadFileToServer } from '../../utils/apiClient';
import { getLocalDateStr } from '../../utils/dateUtils';
import { Modal } from '../common/Modal';

type SignFilterTab = 'my_turn' | 'waiting_others' | 'completed' | 'rejected' | 'all';

const ROLE_LABELS: Record<SignStepRole, string> = {
  initial: 'Ký nháy',
  approve: 'Phê duyệt',
  sign: 'Ký chính',
  seal: 'Đóng dấu',
};

const CA_PROVIDER_LABELS: Record<string, string> = {
  internal_sha256: 'Niêm phong SHA-256 Nội bộ',
  vnpt_smartca: 'VNPT SmartCA',
  viettel_mysign: 'Viettel MySign',
  bkav_ca: 'BKAV CA',
  fpt_ca: 'FPT CA',
};

export const SignWorkspace: React.FC = () => {
  const {
    signDocuments,
    caStatus,
    employees,
    crmContracts,
    hrContracts,
    currentUser,
    createSignDocument,
    addSignComment,
    requestSignOtp,
    executeSignStep,
    rejectSignStep,
    showToast,
  } = useApp();

  const [filterTab, setFilterTab] = useState<SignFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string>(() => signDocuments[0]?.id || '');
  const [commentInput, setCommentInput] = useState('');

  // Create modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<SignDocument['category']>('Hợp đồng Kinh doanh');
  const [newLinkedKey, setNewLinkedKey] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newFlowMode, setNewFlowMode] = useState<SignFlowMode>('sequential');
  const [newDeadline, setNewDeadline] = useState(() => getLocalDateStr());
  const [newAttachment, setNewAttachment] = useState<SignDocument['attachment'] | undefined>(undefined);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [newSigners, setNewSigners] = useState<{ signerId: string; role: SignStepRole }[]>([
    { signerId: currentUser.id, role: 'sign' },
  ]);

  // Sign Execution Modal (Canvas / Image + OTP)
  const [signStepTarget, setSignStepTarget] = useState<{ doc: SignDocument; step: SignSignerStep } | null>(null);
  const [signMethod, setSignMethod] = useState<'canvas' | 'image' | 'cloud_ca'>('canvas');
  const [uploadedSigImg, setUploadedSigImg] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [issuedDemoOtp, setIssuedDemoOtp] = useState<string | null>(null);
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);
  const [isSubmittingSign, setIsSubmittingSign] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);

  // Reject Modal
  const [rejectTarget, setRejectTarget] = useState<{ doc: SignDocument; step: SignSignerStep } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Audit Certificate Modal
  const [showCertModal, setShowCertModal] = useState(false);

  // Canvas drawing refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasDrawnRef = useRef(false);

  useEffect(() => {
    if (!selectedDocId && signDocuments.length > 0) {
      setSelectedDocId(signDocuments[0].id);
    } else if (selectedDocId && !signDocuments.some((d) => d.id === selectedDocId) && signDocuments.length > 0) {
      setSelectedDocId(signDocuments[0].id);
    }
  }, [signDocuments, selectedDocId]);

  const myPendingCount = useMemo(
    () =>
      signDocuments.filter(
        (d) => d.status === 'in_progress' && d.signers.some((s) => s.signerId === currentUser.id && s.status === 'pending')
      ).length,
    [signDocuments, currentUser.id]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return signDocuments.filter((d) => {
      if (filterTab === 'my_turn') {
        const mine = d.status === 'in_progress' && d.signers.some((s) => s.signerId === currentUser.id && s.status === 'pending');
        if (!mine) return false;
      } else if (filterTab === 'waiting_others') {
        const mine = d.signers.some((s) => s.signerId === currentUser.id && s.status === 'pending');
        if (d.status !== 'in_progress' || mine) return false;
      } else if (filterTab === 'completed') {
        if (d.status !== 'completed') return false;
      } else if (filterTab === 'rejected') {
        if (d.status !== 'rejected') return false;
      }
      if (!q) return true;
      return d.title.toLowerCase().includes(q) || d.code.toLowerCase().includes(q) || d.contentSummary.toLowerCase().includes(q);
    });
  }, [signDocuments, filterTab, searchQuery, currentUser.id]);

  const activeDoc = signDocuments.find((d) => d.id === selectedDocId) || null;
  const activeMyPendingStep =
    activeDoc && activeDoc.status === 'in_progress'
      ? activeDoc.signers.find((s) => s.signerId === currentUser.id && s.status === 'pending') || null
      : null;

  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1e293b';
    hasDrawnRef.current = false;
  };

  useEffect(() => {
    if (signStepTarget) {
      setTimeout(initCanvas, 60);
    }
  }, [signStepTarget]);

  const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerCoords(e);
    drawingRef.current = true;
    hasDrawnRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleUploadDocFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingDoc(true);
    try {
      const up = await uploadFileToServer(file);
      if (!up.ok || !up.url) {
        showToast(up.error || 'Tải tệp hợp đồng thất bại.');
        return;
      }
      setNewAttachment({
        id: up.id || `sign-att-${Date.now()}`,
        name: up.name || file.name,
        size: up.size || '500 KB',
        type: up.type || 'pdf',
        url: up.url,
      });
      if (!newTitle.trim()) setNewTitle(file.name.replace(/\.[^.]+$/, ''));
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleLinkedContractSelect = (val: string) => {
    setNewLinkedKey(val);
    if (!val) return;
    const [kind, id] = val.split(':');
    if (kind === 'crm_contract') {
      const found = crmContracts.find((c) => c.id === id);
      if (found) {
        setNewTitle(`${found.code} — ${found.title}`);
        setNewCategory('Hợp đồng Kinh doanh');
        setNewSummary(`Khách hàng: ${found.customerName} • Giá trị: ${found.value.toLocaleString('vi-VN')} đ`);
      }
    } else if (kind === 'hr_contract') {
      const found = hrContracts.find((c) => c.id === id);
      const emp = found ? employees.find((e) => e.id === found.employeeId) : undefined;
      if (found) {
        setNewTitle(`${found.code} — ${found.type} (${emp?.name || ''})`);
        setNewCategory('Hợp đồng Lao động');
        setNewSummary(`Nhân sự: ${emp?.name || ''} • Mức lương HĐ: ${found.salary.toLocaleString('vi-VN')} đ`);
      }
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || newSigners.length === 0) return;
    const [linkedType, linkedId] = newLinkedKey ? (newLinkedKey.split(':') as [SignDocument['linkedType'], string]) : [undefined, undefined];
    const created = createSignDocument({
      title: newTitle.trim(),
      category: newCategory,
      linkedType,
      linkedId,
      contentSummary: newSummary.trim() || newTitle.trim(),
      attachment: newAttachment,
      flowMode: newFlowMode,
      deadline: newDeadline || getLocalDateStr(),
      signers: newSigners,
    });
    setSelectedDocId(created.id);
    setNewTitle('');
    setNewLinkedKey('');
    setNewSummary('');
    setNewAttachment(undefined);
    setShowCreateModal(false);
  };

  const openSignModal = (doc: SignDocument, step: SignSignerStep) => {
    setSignStepTarget({ doc, step });
    setSignMethod(caStatus.provider !== 'internal_sha256' && caStatus.configured ? 'cloud_ca' : 'canvas');
    setUploadedSigImg('');
    setOtpInput('');
    setIssuedDemoOtp(null);
    setSignError(null);
  };

  const handleRequestOtp = async () => {
    if (!signStepTarget) return;
    setIsRequestingOtp(true);
    setSignError(null);
    const res = await requestSignOtp(signStepTarget.doc.id);
    setIsRequestingOtp(false);
    if (!res.ok || !res.otpCode) {
      setSignError(res.error || 'Không thể lấy mã OTP.');
      return;
    }
    setIssuedDemoOtp(res.otpCode);
    showToast(`Mã OTP 1Sign (hiệu lực 5 phút): ${res.otpCode}`);
  };

  const handleConfirmSign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signStepTarget) return;
    setSignError(null);
    let sigData = uploadedSigImg;
    if (signMethod === 'canvas' || signMethod === 'cloud_ca') {
      const canvas = canvasRef.current;
      if (!canvas || (!hasDrawnRef.current && !uploadedSigImg)) {
        if (signMethod === 'cloud_ca') {
          // Tạo tem chữ ký Cloud CA tự động nếu người dùng không vẽ thêm nét
          const temp = document.createElement('canvas');
          temp.width = 320;
          temp.height = 100;
          const ctx = temp.getContext('2d');
          if (ctx) {
            ctx.strokeStyle = '#4f46e5';
            ctx.lineWidth = 2;
            ctx.strokeRect(4, 4, 312, 92);
            ctx.fillStyle = '#312e81';
            ctx.font = 'bold 14px Inter, sans-serif';
            ctx.fillText(`SIGNED BY: ${currentUser.name}`, 16, 36);
            ctx.font = '12px Inter, sans-serif';
            ctx.fillText(`${CA_PROVIDER_LABELS[caStatus.provider] || caStatus.provider}`, 16, 60);
            ctx.fillText(`OTP VERIFIED • ${getLocalDateStr()}`, 16, 80);
            sigData = temp.toDataURL('image/png');
          }
        } else {
          setSignError('Vui lòng vẽ chữ ký tay trên khung bên trên.');
          return;
        }
      } else if (hasDrawnRef.current && canvas) {
        sigData = canvas.toDataURL('image/png');
      }
    }
    if (!sigData) {
      setSignError('Vui lòng chọn ảnh chữ ký hoặc vẽ chữ ký tay.');
      return;
    }
    setIsSubmittingSign(true);
    const res = await executeSignStep({
      docId: signStepTarget.doc.id,
      stepId: signStepTarget.step.id,
      otpCode: otpInput.trim(),
      signatureDataUrl: sigData,
      signMethod,
    });
    setIsSubmittingSign(false);
    if (!res.ok) {
      setSignError(res.error || 'Ký số thất bại.');
      return;
    }
    setSignStepTarget(null);
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || !rejectReason.trim()) return;
    const res = await rejectSignStep({
      docId: rejectTarget.doc.id,
      stepId: rejectTarget.step.id,
      reason: rejectReason.trim(),
    });
    if (res.ok) {
      setRejectReason('');
      setRejectTarget(null);
    }
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-2 sm:px-4 py-3 sm:py-5 space-y-4 min-w-0">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
            <FileSignature className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900">1Sign — Ký Số &amp; Hợp Đồng Điện Tử</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {CA_PROVIDER_LABELS[caStatus.provider] || caStatus.provider}
                {caStatus.accountLabel ? ` • ${caStatus.accountLabel}` : ''}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Trình ký nội bộ đa cấp (tuần tự/song song), ký Canvas/Ảnh xác thực OTP 6 số, niêm phong SHA-256 &amp; liên thông 1CRM/1HRM.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs shrink-0"
        >
          <Plus className="w-4 h-4" /> Tạo trình ký mới
        </button>
      </div>

      {/* Stats + Filter Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2.5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {[
            { id: 'all' as SignFilterTab, label: `Tất cả (${signDocuments.length})` },
            { id: 'my_turn' as SignFilterTab, label: 'Cần tôi ký', count: myPendingCount },
            { id: 'waiting_others' as SignFilterTab, label: 'Chờ người khác' },
            { id: 'completed' as SignFilterTab, label: 'Hoàn tất & Đã niêm phong' },
            { id: 'rejected' as SignFilterTab, label: 'Từ chối' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-colors ${
                filterTab === t.id ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
              {t.count !== undefined && t.count > 0 && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${filterTab === t.id ? 'bg-white text-emerald-700' : 'bg-rose-500 text-white'}`}>
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="relative min-w-[230px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm mã SIGN, tiêu đề hợp đồng..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs"
          />
        </div>
      </div>

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left list */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-3 space-y-2 shadow-xs max-h-[700px] overflow-y-auto">
          {filteredDocs.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">Không có hồ sơ ký phù hợp bộ lọc.</div>
          ) : (
            filteredDocs.map((doc) => {
              const active = doc.id === activeDoc?.id;
              const needMe = doc.status === 'in_progress' && doc.signers.some((s) => s.signerId === currentUser.id && s.status === 'pending');
              const signedCount = doc.signers.filter((s) => s.status === 'signed').length;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedDocId(doc.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-all space-y-1.5 ${
                    active ? 'bg-emerald-50/70 border-emerald-300 shadow-2xs' : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-emerald-700">{doc.code}</span>
                    {doc.status === 'completed' ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">Hoàn tất</span>
                    ) : doc.status === 'rejected' ? (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">Từ chối</span>
                    ) : needMe ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">Đến lượt tôi ký</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 font-bold">Đang trình ký</span>
                    )}
                  </div>
                  <div className="text-xs font-extrabold text-slate-900 line-clamp-2">{doc.title}</div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{doc.category}</span>
                    <span>
                      {signedCount}/{doc.signers.length} chữ ký
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right detail */}
        <div className="lg:col-span-8 space-y-4">
          {!activeDoc ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              Chọn một hồ sơ trình ký bên trái hoặc bấm &quot;Tạo trình ký mới&quot;.
            </div>
          ) : (
            <>
              {/* Doc Summary & Actions */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-bold text-emerald-700">{activeDoc.code}</span>
                      <span>•</span>
                      <span>{activeDoc.category}</span>
                      <span>•</span>
                      <span>Luồng: {activeDoc.flowMode === 'sequential' ? 'Tuần tự từng cấp' : 'Song song đồng thời'}</span>
                      <span>•</span>
                      <span>Hạn ký: {activeDoc.deadline}</span>
                    </div>
                    <h2 className="text-base font-extrabold text-slate-900 mt-1">{activeDoc.title}</h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeMyPendingStep && (
                      <>
                        <button
                          type="button"
                          onClick={() => openSignModal(activeDoc, activeMyPendingStep)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                        >
                          <PenTool className="w-3.5 h-3.5" /> Ký văn bản (OTP)
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectTarget({ doc: activeDoc, step: activeMyPendingStep })}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Từ chối
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowCertModal(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Chứng thư &amp; Audit Trail
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-line">
                  {activeDoc.contentSummary}
                </div>

                {activeDoc.attachment?.url && (
                  <a
                    href={resolveMediaUrl(activeDoc.attachment.url)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs font-bold hover:underline"
                  >
                    <FileText className="w-3.5 h-3.5" /> Xem / Tải tài liệu gốc: {activeDoc.attachment.name} ({activeDoc.attachment.size})
                  </a>
                )}

                {activeDoc.status === 'completed' && activeDoc.documentHash && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                    <div className="font-extrabold flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-emerald-600" /> Tài liệu đã hoàn tất ký số &amp; khóa chỉnh sửa vĩnh viễn
                    </div>
                    <div className="font-mono text-[11px] break-all text-emerald-800">
                      SHA-256: {activeDoc.documentHash}
                    </div>
                  </div>
                )}
              </div>

              {/* Signing Steps Timeline */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-emerald-600" /> Tiến trình Người ký trong Doanh nghiệp
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeDoc.signers.map((step) => {
                    const emp = employees.find((e) => e.id === step.signerId);
                    return (
                      <div
                        key={step.id}
                        className={`p-3 rounded-xl border text-xs space-y-2 ${
                          step.status === 'signed'
                            ? 'bg-emerald-50/50 border-emerald-200'
                            : step.status === 'pending'
                              ? 'bg-amber-50/60 border-amber-300'
                              : step.status === 'rejected'
                                ? 'bg-rose-50/60 border-rose-200'
                                : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-extrabold text-slate-900">
                            #{step.order} {emp?.name || step.signerId}
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                            {ROLE_LABELS[step.role]}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {emp?.role || ''} • {emp?.department || ''}
                        </div>
                        {step.status === 'signed' && (
                          <div className="space-y-1.5 pt-1 border-t border-emerald-200/70">
                            <div className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Đã ký lúc {step.signedAt} ({step.signMethod})
                            </div>
                            {step.signatureDataUrl && (
                              <img
                                src={step.signatureDataUrl}
                                alt="Chữ ký điện tử"
                                className="h-14 object-contain bg-white border border-emerald-200 rounded-lg px-2 py-1"
                              />
                            )}
                          </div>
                        )}
                        {step.status === 'pending' && (
                          <div className="text-[11px] font-bold text-amber-700 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> Đang chờ người này thực hiện ký
                          </div>
                        )}
                        {step.status === 'waiting' && (
                          <div className="text-[11px] text-slate-400">Chờ hoàn tất bước trước</div>
                        )}
                        {step.status === 'rejected' && (
                          <div className="text-[11px] font-bold text-rose-700">
                            Từ chối ({step.signedAt}): {step.rejectReason}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Comments & Discussion */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-sky-600" /> Trao đổi &amp; Thảo luận trên Hợp đồng ({activeDoc.comments.length})
                </h3>
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {activeDoc.comments.length === 0 ? (
                    <div className="text-xs text-slate-400">Chưa có ý kiến trao đổi nào.</div>
                  ) : (
                    activeDoc.comments.map((c) => {
                      const author = employees.find((e) => e.id === c.authorId);
                      return (
                        <div key={c.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-slate-900">{author?.name || c.authorId}</span>
                            <span className="text-slate-400">{c.createdAt}</span>
                          </div>
                          <p className="text-slate-700 mt-1">{c.content}</p>
                        </div>
                      );
                    })
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSignComment(activeDoc.id, commentInput);
                        setCommentInput('');
                      }
                    }}
                    placeholder="Gửi ý kiến rà soát điều khoản..."
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      addSignComment(activeDoc.id, commentInput);
                      setCommentInput('');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* MODAL: CREATE SIGN DOCUMENT */}
      <Modal open={showCreateModal} onClose={() => setShowCreateModal(false)} title="Khởi tạo Hồ sơ Trình Ký 1Sign">
        <form onSubmit={handleCreateSubmit} className="p-5 space-y-3 text-xs max-h-[80vh] overflow-y-auto">
          <div>
            <label className="block font-bold mb-1">Liên kết nhanh Hợp đồng có sẵn (Tùy chọn)</label>
            <select
              value={newLinkedKey}
              onChange={(e) => handleLinkedContractSelect(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
            >
              <option value="">-- Tạo văn bản trình ký độc lập --</option>
              <optgroup label="Hợp đồng 1CRM">
                {crmContracts.map((c) => (
                  <option key={c.id} value={`crm_contract:${c.id}`}>
                    [1CRM] {c.code} — {c.customerName} ({c.status})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Hợp đồng Nhân sự 1HRM">
                {hrContracts.map((c) => (
                  <option key={c.id} value={`hr_contract:${c.id}`}>
                    [1HRM] {c.code} — {c.type} ({c.status})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-bold mb-1">Tiêu đề văn bản / Hợp đồng *</label>
              <input required type="text" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            </div>
            <div>
              <label className="block font-bold mb-1">Phân loại</label>
              <select value={newCategory} onChange={(e) => setNewCategory(e.target.value as SignDocument['category'])} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white">
                <option value="Hợp đồng Kinh doanh">Hợp đồng Kinh doanh</option>
                <option value="Hợp đồng Lao động">Hợp đồng Lao động</option>
                <option value="Văn bản Nội bộ">Văn bản Nội bộ</option>
                <option value="Quyết định / Tờ trình">Quyết định / Tờ trình</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-bold mb-1">Luồng trình ký</label>
              <select value={newFlowMode} onChange={(e) => setNewFlowMode(e.target.value as SignFlowMode)} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white">
                <option value="sequential">Tuần tự (Xong người trước mới tới người sau)</option>
                <option value="parallel">Song song (Tất cả cùng lúc)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Hạn hoàn tất ký</label>
              <input type="date" value={newDeadline} onChange={(e) => setNewDeadline(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-slate-700">Đính kèm file hợp đồng gốc (PDF/DOCX)</div>
              {newAttachment && <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">✓ {newAttachment.name}</div>}
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-emerald-600" />
              {isUploadingDoc ? 'Đang tải...' : 'Tải tệp lên'}
              <input type="file" accept=".pdf,.doc,.docx,.txt" onChange={handleUploadDocFile} className="hidden" />
            </label>
          </div>

          <div>
            <label className="block font-bold mb-1">Nội dung tóm tắt / Điều khoản chính</label>
            <textarea rows={2} value={newSummary} onChange={(e) => setNewSummary(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-200" />
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900">Danh sách Người ký Nội bộ</span>
              <button
                type="button"
                onClick={() => setNewSigners((prev) => [...prev, { signerId: employees[0]?.id || 'emp-1', role: 'sign' }])}
                className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold"
              >
                + Thêm người ký
              </button>
            </div>
            {newSigners.map((s, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="w-6 text-center font-bold text-slate-400">#{idx + 1}</span>
                <select
                  value={s.signerId}
                  onChange={(e) =>
                    setNewSigners((prev) => prev.map((item, i) => (i === idx ? { ...item, signerId: e.target.value } : item)))
                  }
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.role})
                    </option>
                  ))}
                </select>
                <select
                  value={s.role}
                  onChange={(e) =>
                    setNewSigners((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, role: e.target.value as SignStepRole } : item))
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                >
                  {Object.entries(ROLE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                {newSigners.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setNewSigners((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold">
              Gửi Trình Ký
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: SIGN CANVAS / IMAGE + OTP */}
      <Modal
        open={Boolean(signStepTarget)}
        onClose={() => setSignStepTarget(null)}
        title={signStepTarget ? `Thực hiện Ký số: ${signStepTarget.doc.code}` : ''}
        subtitle={signStepTarget ? `Vai trò: ${ROLE_LABELS[signStepTarget.step.role]} • Người ký: ${currentUser.name}` : undefined}
      >
        {signStepTarget && (
          <form onSubmit={handleConfirmSign} className="p-5 space-y-4 text-xs">
            {signError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">{signError}</div>
            )}

            <div className="flex bg-slate-100 p-1 rounded-xl font-bold">
              <button
                type="button"
                onClick={() => setSignMethod('canvas')}
                className={`flex-1 py-1.5 rounded-lg ${signMethod === 'canvas' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600'}`}
              >
                Vẽ chữ ký Canvas
              </button>
              <button
                type="button"
                onClick={() => setSignMethod('image')}
                className={`flex-1 py-1.5 rounded-lg ${signMethod === 'image' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600'}`}
              >
                Tải ảnh chữ ký / Dấu
              </button>
              {caStatus.provider !== 'internal_sha256' && (
                <button
                  type="button"
                  onClick={() => setSignMethod('cloud_ca')}
                  className={`flex-1 py-1.5 rounded-lg ${signMethod === 'cloud_ca' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'}`}
                >
                  Ký {CA_PROVIDER_LABELS[caStatus.provider]}
                </button>
              )}
            </div>

            {signMethod === 'image' ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center space-y-2">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => setUploadedSigImg(String(reader.result || ''));
                    reader.readAsDataURL(f);
                  }}
                />
                {uploadedSigImg && (
                  <img src={uploadedSigImg} alt="Preview" className="h-20 mx-auto object-contain bg-white p-1 border rounded-lg" />
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700">
                    {signMethod === 'cloud_ca' ? 'Ký nháy kèm tem Cloud CA (tùy chọn vẽ thêm):' : 'Ký trực tiếp vào khung bên dưới:'}
                  </span>
                  <button
                    type="button"
                    onClick={initCanvas}
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 font-bold"
                  >
                    <Eraser className="w-3.5 h-3.5" /> Xóa vẽ lại
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={460}
                  height={150}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="w-full h-36 rounded-xl border-2 border-dashed border-slate-300 bg-white touch-none cursor-crosshair"
                />
              </div>
            )}

            {/* OTP Verification Step */}
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-amber-950 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-amber-600" /> Xác thực OTP 6 số trước khi ký số
                </span>
                <button
                  type="button"
                  disabled={isRequestingOtp}
                  onClick={handleRequestOtp}
                  className="px-3 py-1 rounded-lg bg-amber-600 text-white font-bold disabled:opacity-60"
                >
                  {isRequestingOtp ? 'Đang tạo OTP...' : 'Lấy mã OTP'}
                </button>
              </div>
              {issuedDemoOtp && (
                <div className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg">
                  Mã OTP xác thực phiên nội bộ của bạn là: <span className="font-mono text-sm">{issuedDemoOtp}</span>
                </div>
              )}
              <input
                required
                type="text"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                placeholder="Nhập mã OTP 6 số..."
                className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white font-mono text-sm tracking-widest"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSignStepTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSubmittingSign}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold disabled:opacity-60"
              >
                {isSubmittingSign ? 'Đang niêm phong...' : 'Xác nhận & Ký số'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL: REJECT SIGNING */}
      <Modal open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} title="Từ chối Ký Văn bản">
        <form onSubmit={handleConfirmReject} className="p-5 space-y-3 text-xs">
          <div>
            <label className="block font-bold mb-1">Lý do từ chối (bắt buộc) *</label>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ghi rõ điều khoản cần chỉnh sửa..."
              className="w-full p-2.5 rounded-xl border border-slate-200"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold">
              Xác nhận Từ chối
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: AUDIT CERTIFICATE */}
      <Modal
        open={Boolean(showCertModal && activeDoc)}
        onClose={() => setShowCertModal(false)}
        title="Biên bản Chứng thực Ký số (Audit Trail)"
        subtitle={activeDoc ? `${activeDoc.code} — ${activeDoc.title}` : undefined}
      >
        {activeDoc && (
          <div className="p-5 space-y-3 text-xs max-h-[75vh] overflow-y-auto">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1 font-mono text-[11px]">
              <div>Trạng thái: {activeDoc.status.toUpperCase()}</div>
              <div>Document Hash (SHA-256): {activeDoc.documentHash || 'Chưa phát sinh chữ ký'}</div>
              <div>HMAC Seal: {activeDoc.sealSignature || 'Chưa niêm phong'}</div>
            </div>
            <div className="space-y-2">
              {activeDoc.auditTrail.map((ev) => (
                <div key={ev.id} className="p-2.5 rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>{ev.action}</span>
                    <span className="text-[11px] font-normal text-slate-400">{ev.timestamp}</span>
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    {ev.actorName} — {ev.detail}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white font-bold"
              >
                <Printer className="w-3.5 h-3.5" /> In Biên bản Chứng thực
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
