import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileAudio,
  ListChecks,
  Mic,
  MicOff,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MeetingActionItem, MeetingRecord, TaskPriority } from '../../types';
import { resolveMediaUrl, uploadFileToServer } from '../../utils/apiClient';
import { getLocalDateStr } from '../../utils/dateUtils';
import { computeMeetingQualityStats } from '../../utils/meetingUtils';
import { Modal } from '../common/Modal';

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const PRIORITY_LABELS: Record<TaskPriority, { label: string; cls: string }> = {
  urgent: { label: 'Khẩn cấp', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  high: { label: 'Cao', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  medium: { label: 'Trung bình', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  low: { label: 'Thấp', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
};

const STATUS_BADGES: Record<MeetingRecord['status'], { label: string; cls: string }> = {
  scheduled: { label: 'Sắp diễn ra', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  in_progress: { label: 'Đang họp', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  completed: { label: 'Đã hoàn tất', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export const MeetingWorkspace: React.FC = () => {
  const {
    meetings,
    tasks,
    projects,
    employees,
    currentUser,
    aiStatus,
    createMeeting,
    updateMeeting,
    deleteMeeting,
    analyzeMeetingWithAi,
    syncMeetingActionItemsToWork,
    setActiveModule,
    showToast,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(() => meetings[0]?.id || '');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create Meeting modal state
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState(() => getLocalDateStr());
  const [newStartTime, setNewStartTime] = useState('09:00');
  const [newDuration, setNewDuration] = useState(45);
  const [newProjectId, setNewProjectId] = useState(() => projects[0]?.id || '');
  const [newParticipants, setNewParticipants] = useState<string[]>([currentUser.id]);

  // Live transcription / Speaker input state
  const [speakerId, setSpeakerId] = useState<string>(currentUser.id);
  const [customSpeakerName, setCustomSpeakerName] = useState('');
  const [manualSpeechText, setManualSpeechText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [newDecisionText, setNewDecisionText] = useState('');
  const [newActionTitle, setNewActionTitle] = useState('');
  const [aiErrorBanner, setAiErrorBanner] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const activeMeetingRef = useRef<MeetingRecord | undefined>(undefined);

  useEffect(() => {
    if (!selectedId && meetings.length > 0) {
      setSelectedId(meetings[0].id);
    } else if (selectedId && !meetings.some((m) => m.id === selectedId) && meetings.length > 0) {
      setSelectedId(meetings[0].id);
    }
  }, [meetings, selectedId]);

  const filteredMeetings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return meetings;
    return meetings.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q)
    );
  }, [meetings, searchQuery]);

  const activeMeeting = meetings.find((m) => m.id === selectedId);
  activeMeetingRef.current = activeMeeting;

  const qualityStats = useMemo(() => computeMeetingQualityStats(meetings, tasks), [meetings, tasks]);
  const tasksById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const stopRecording = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setIsRecording(false);
    setInterimText('');
  };

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const appendTranscriptLine = (meeting: MeetingRecord, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const emp = employees.find((e) => e.id === speakerId);
    const resolvedName =
      speakerId === '__guest__'
        ? customSpeakerName.trim() || 'Khách mời'
        : emp?.name || currentUser.name;
    const timestamp = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    updateMeeting(meeting.id, {
      status: meeting.status === 'scheduled' ? 'in_progress' : meeting.status,
      transcriptLines: [
        ...meeting.transcriptLines,
        {
          id: `trl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          speakerId: speakerId === '__guest__' ? undefined : speakerId,
          speakerName: resolvedName,
          timestamp,
          text: clean,
        },
      ],
    });
  };

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (!activeMeeting) return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Trình duyệt hiện tại không hỗ trợ nhận diện giọng nói trực tiếp. Bạn hãy dán nội dung họp hoặc tải lên file ghi âm.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'vi-VN';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let interim = '';
        let finalized = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const item = event.results[i];
          const txt = item?.[0]?.transcript || '';
          if (item?.isFinal) finalized += `${txt} `;
          else interim += txt;
        }
        setInterimText(interim.trim());
        if (finalized.trim() && activeMeetingRef.current) {
          appendTranscriptLine(activeMeetingRef.current, finalized.trim());
        }
      };
      rec.onerror = (evt) => {
        showToast(`Lỗi microphone (${evt.error}). Bạn có thể nhập tay hoặc tải file âm thanh.`);
        stopRecording();
      };
      rec.onend = () => {
        setIsRecording(false);
        setInterimText('');
      };
      rec.start();
      recognitionRef.current = rec;
      setIsRecording(true);
      showToast('Đang lắng nghe tiếng Việt (vi-VN)...');
    } catch {
      showToast('Không thể khởi động microphone. Kiểm tra quyền micro của trình duyệt.');
    }
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeMeeting) return;
    setIsUploading(true);
    try {
      const res = await uploadFileToServer(file);
      if (!res.ok || !res.url) {
        showToast(res.error || 'Tải tệp cuộc họp thất bại.');
        return;
      }
      updateMeeting(activeMeeting.id, {
        attachments: [
          ...activeMeeting.attachments,
          {
            id: res.id || `att-${Date.now()}`,
            name: res.name || file.name,
            size: res.size || '1 MB',
            type: res.type || 'docx',
            url: res.url,
          },
        ],
      });
      showToast(`Đã đính kèm ${res.name || file.name}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleAnalyzeWithAi = async () => {
    if (!activeMeeting) return;
    setIsAnalyzing(true);
    setAiErrorBanner(null);
    const res = await analyzeMeetingWithAi(activeMeeting.id);
    if (!res.ok) {
      setAiErrorBanner(res.error || 'Không thể chạy phân tích AI.');
    }
    setIsAnalyzing(false);
  };

  const handleCreateMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const created = createMeeting({
      title: newTitle.trim(),
      date: newDate || getLocalDateStr(),
      startTime: newStartTime || '09:00',
      durationMinutes: Number(newDuration) || 30,
      projectId: newProjectId || undefined,
      participantIds: newParticipants.length > 0 ? newParticipants : [currentUser.id],
      status: 'scheduled',
      transcriptLines: [],
      attachments: [],
      summary: '',
      decisions: [],
      actionItems: [],
    });
    setSelectedId(created.id);
    setNewTitle('');
    setShowCreateModal(false);
  };

  const updateActionItem = (itemId: string, patch: Partial<MeetingActionItem>) => {
    if (!activeMeeting) return;
    updateMeeting(activeMeeting.id, {
      actionItems: activeMeeting.actionItems.map((a) => (a.id === itemId ? { ...a, ...patch } : a)),
    });
  };

  const addManualActionItem = () => {
    if (!activeMeeting || !newActionTitle.trim()) return;
    const item: MeetingActionItem = {
      id: `mai-${Date.now()}`,
      title: newActionTitle.trim(),
      assigneeId: currentUser.id,
      deadline: getLocalDateStr(),
      priority: 'medium',
      selected: true,
    };
    updateMeeting(activeMeeting.id, {
      actionItems: [...activeMeeting.actionItems, item],
    });
    setNewActionTitle('');
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-2 sm:px-4 py-3 sm:py-5 space-y-4 min-w-0">
      {/* Header + AI Status Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900">1AI Meeting — Trợ lý Họp Thông Minh</h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  aiStatus.configured
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                {aiStatus.configured
                  ? `AI Sẵn sàng (${aiStatus.provider.toUpperCase()} • ${aiStatus.model})`
                  : 'Chưa cấu hình API Key AI'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Ghi âm gỡ băng tiếng Việt theo người nói, tóm tắt quyết định bằng AI và đẩy Action Items trực tiếp sang 1Work.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveModule('work')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Mở bảng việc 1Work
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs"
          >
            <Plus className="w-4 h-4" /> Tạo cuộc họp mới
          </button>
        </div>
      </div>

      {/* Warning banner when Gemini/OpenAI key is missing */}
      {(!aiStatus.configured || aiErrorBanner) && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-3.5 flex items-start gap-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold">
              {aiErrorBanner || 'Chức năng phân tích/tóm tắt tự động yêu cầu Gemini hoặc OpenAI API Key.'}
            </div>
            <div className="text-amber-700">
              Vui lòng nhờ Quản trị viên IT cấu hình API Key tại cổng <span className="font-mono font-bold">/admin</span> →{' '}
              <strong>Bảo mật &amp; Cấu hình AI</strong>. Các tính năng tạo biên bản thủ công, ghi chú &amp; giao việc 1Work vẫn hoạt động bình thường.
            </div>
          </div>
        </div>
      )}

      {/* Meeting Quality Analytics Strip (REQ-004) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Tổng cuộc họp / Đã xong</div>
          <div className="text-xl font-extrabold text-slate-900 mt-1">
            {qualityStats.totalMeetings} <span className="text-xs font-semibold text-emerald-600">({qualityStats.completedMeetings} hoàn tất)</span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Thời lượng trung bình</div>
          <div className="text-xl font-extrabold text-indigo-700 mt-1">{qualityStats.avgDurationMinutes} phút</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Quyết định &amp; Action Items</div>
          <div className="text-xl font-extrabold text-slate-900 mt-1">
            {qualityStats.totalDecisions} QĐ • {qualityStats.totalActionItems} việc
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Hoàn thành việc hậu họp (1Work)</div>
          <div className="text-xl font-extrabold text-emerald-600 mt-1">
            {qualityStats.completionRatePct}%{' '}
            <span className="text-xs font-semibold text-slate-500">
              ({qualityStats.completedActionItems}/{qualityStats.totalActionItems})
            </span>
          </div>
        </div>
      </div>

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-xs">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm cuộc họp theo tên, mã HOP..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-indigo-400"
            />
          </div>

          <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
            {filteredMeetings.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">Chưa có cuộc họp nào phù hợp.</div>
            ) : (
              filteredMeetings.map((m) => {
                const active = m.id === activeMeeting?.id;
                const st = STATUS_BADGES[m.status];
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      stopRecording();
                      setSelectedId(m.id);
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition-all ${
                      active
                        ? 'bg-indigo-50/70 border-indigo-300 shadow-2xs'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-indigo-600">{m.code}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 mt-1 line-clamp-2">{m.title}</div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2">
                      <span>
                        {m.date} • {m.startTime} ({m.durationMinutes}p)
                      </span>
                      <span>{m.actionItems.length} Action Items</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail */}
        <div className="lg:col-span-8 space-y-4">
          {!activeMeeting ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              Chọn một cuộc họp ở danh sách bên trái hoặc bấm &quot;Tạo cuộc họp mới&quot;.
            </div>
          ) : (
            <>
              {/* Meeting Detail Header */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-bold text-indigo-600">{activeMeeting.code}</span>
                      <span>•</span>
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>
                        {activeMeeting.date} lúc {activeMeeting.startTime} ({activeMeeting.durationMinutes} phút)
                      </span>
                      <span>•</span>
                      <Users className="w-3.5 h-3.5" />
                      <span>{activeMeeting.participantIds.length} người tham gia</span>
                    </div>
                    <h2 className="text-base font-extrabold text-slate-900 mt-1">{activeMeeting.title}</h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={handleAnalyzeWithAi}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-bold shadow-xs disabled:opacity-60"
                    >
                      <Sparkles className="w-4 h-4" />
                      {isAnalyzing ? 'AI đang phân tích...' : 'Phân tích & Tóm tắt AI'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMeeting(activeMeeting.id)}
                      className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Xóa cuộc họp"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Attachments + Upload */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-indigo-600" />
                    {isUploading ? 'Đang tải...' : 'Tải Audio / Biên bản (.mp3, .wav, .pdf, .docx)'}
                    <input
                      type="file"
                      accept=".mp3,.wav,.m4a,.ogg,.webm,.mp4,.pdf,.doc,.docx,.txt,.md"
                      onChange={handleUploadAttachment}
                      className="hidden"
                    />
                  </label>
                  {activeMeeting.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={resolveMediaUrl(att.url || '')}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold hover:underline"
                    >
                      <FileAudio className="w-3 h-3" /> {att.name} ({att.size})
                    </a>
                  ))}
                </div>
              </div>

              {/* Section 1: Speech-to-Text & Speaker Diarization */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Mic className="w-4 h-4 text-indigo-600" />
                    Ghi âm Speech-to-Text &amp; Phân tách Người nói (Diarization)
                  </h3>
                  <button
                    type="button"
                    onClick={toggleRecording}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                      isRecording
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100'
                    }`}
                  >
                    {isRecording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    {isRecording ? 'Dừng ghi âm Micro' : 'Bắt đầu Ghi âm (vi-VN)'}
                  </button>
                </div>

                {interimText && (
                  <div className="px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-800 italic">
                    Đang nhận diện: &quot;{interimText}&quot;
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-4">
                    <select
                      value={speakerId}
                      onChange={(e) => setSpeakerId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800"
                    >
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({emp.department})
                        </option>
                      ))}
                      <option value="__guest__">+ Khách mời ngoài...</option>
                    </select>
                  </div>
                  {speakerId === '__guest__' && (
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        value={customSpeakerName}
                        onChange={(e) => setCustomSpeakerName(e.target.value)}
                        placeholder="Tên khách mời"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                  )}
                  <div className={speakerId === '__guest__' ? 'sm:col-span-5 flex gap-2' : 'sm:col-span-8 flex gap-2'}>
                    <input
                      type="text"
                      value={manualSpeechText}
                      onChange={(e) => setManualSpeechText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          appendTranscriptLine(activeMeeting, manualSpeechText);
                          setManualSpeechText('');
                        }
                      }}
                      placeholder="Nhập hoặc dán lời phát biểu của người nói được chọn..."
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        appendTranscriptLine(activeMeeting, manualSpeechText);
                        setManualSpeechText('');
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto bg-slate-50/70 rounded-xl p-3 border border-slate-200">
                  {activeMeeting.transcriptLines.length === 0 ? (
                    <div className="text-center py-4 text-xs text-slate-400">
                      Chưa có lời thoại nào. Hãy bật Micro tiếng Việt, nhập lời phát biểu hoặc tải file ghi âm.
                    </div>
                  ) : (
                    activeMeeting.transcriptLines.map((line) => (
                      <div key={line.id} className="bg-white rounded-xl border border-slate-200 p-2.5 flex items-start justify-between gap-2 text-xs">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold text-[11px]">
                              {line.speakerName}
                            </span>
                            <span className="text-[11px] text-slate-400">{line.timestamp}</span>
                          </div>
                          <p className="text-slate-700 mt-1">{line.text}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateMeeting(activeMeeting.id, {
                              transcriptLines: activeMeeting.transcriptLines.filter((t) => t.id !== line.id),
                            })
                          }
                          className="text-slate-300 hover:text-rose-500 p-1"
                          title="Xóa dòng"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Section 2: AI Summary & Decisions */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <ClipboardList className="w-4 h-4 text-emerald-600" />
                    Tóm tắt Điều hành &amp; Quyết định Cuộc họp
                  </h3>
                  {activeMeeting.aiProviderUsed && (
                    <span className="text-[11px] font-semibold text-slate-400">
                      Sinh bởi {activeMeeting.aiProviderUsed} ({activeMeeting.aiAnalyzedAt})
                    </span>
                  )}
                </div>

                <textarea
                  rows={3}
                  value={activeMeeting.summary}
                  onChange={(e) => updateMeeting(activeMeeting.id, { summary: e.target.value })}
                  placeholder="Nội dung tóm tắt cuộc họp (có thể chỉnh sửa hoặc bấm Phân tích & Tóm tắt AI)..."
                  className="w-full p-3 rounded-xl border border-slate-200 text-xs text-slate-800 bg-slate-50/50 focus:bg-white"
                />

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-600">Các quyết định chính đã chốt:</div>
                  {activeMeeting.decisions.map((dec, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{dec}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateMeeting(activeMeeting.id, {
                            decisions: activeMeeting.decisions.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-emerald-600 hover:text-rose-600 text-[11px] font-bold"
                      >
                        Xóa
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={newDecisionText}
                      onChange={(e) => setNewDecisionText(e.target.value)}
                      placeholder="Thêm quyết định mới..."
                      className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newDecisionText.trim()) return;
                        updateMeeting(activeMeeting.id, {
                          decisions: [...activeMeeting.decisions, newDecisionText.trim()],
                        });
                        setNewDecisionText('');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      + Thêm QĐ
                    </button>
                  </div>
                </div>
              </div>

              {/* Section 3: Reviewable Action Items -> 1Work (Q-03) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                      <ListChecks className="w-4 h-4 text-blue-600" />
                      Action Items Đề Xuất &amp; Đồng Bộ Sang 1Work
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Kiểm tra/chỉnh sửa đầu việc, người phụ trách, hạn chót rồi bấm giao sang 1Work (không tạo trùng lặp).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => syncMeetingActionItemsToWork(activeMeeting.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" /> Giao việc đã chọn sang 1Work
                  </button>
                </div>

                <div className="space-y-2">
                  {activeMeeting.actionItems.map((item) => {
                    const linkedTask = item.linkedTaskId ? tasksById.get(item.linkedTaskId) : undefined;
                    return (
                      <div key={item.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            disabled={Boolean(item.linkedTaskId)}
                            checked={item.linkedTaskId ? true : item.selected !== false}
                            onChange={(e) => updateActionItem(item.id, { selected: e.target.checked })}
                            className="mt-1 rounded border-slate-300"
                          />
                          <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <input
                              type="text"
                              value={item.title}
                              disabled={Boolean(item.linkedTaskId)}
                              onChange={(e) => updateActionItem(item.id, { title: e.target.value })}
                              className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                            />
                            <select
                              value={item.assigneeId || ''}
                              disabled={Boolean(item.linkedTaskId)}
                              onChange={(e) => updateActionItem(item.id, { assigneeId: e.target.value })}
                              className="sm:col-span-3 px-2 py-1.5 rounded-lg border border-slate-200 bg-white"
                            >
                              <option value="">Chọn người làm...</option>
                              {employees.map((e) => (
                                <option key={e.id} value={e.id}>
                                  {e.name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="date"
                              value={item.deadline}
                              disabled={Boolean(item.linkedTaskId)}
                              onChange={(e) => updateActionItem(item.id, { deadline: e.target.value })}
                              className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 bg-white"
                            />
                            <select
                              value={item.priority}
                              disabled={Boolean(item.linkedTaskId)}
                              onChange={(e) => updateActionItem(item.id, { priority: e.target.value as TaskPriority })}
                              className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 bg-white"
                            >
                              {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {linkedTask && (
                          <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-800">
                            <span>
                              Đã liên kết công việc <strong>{linkedTask.code}</strong> trên 1Work
                            </span>
                            <span className="font-bold">
                              Tiến độ: {linkedTask.progress}% (
                              {linkedTask.status === 'done'
                                ? 'Hoàn thành'
                                : linkedTask.status === 'in_progress'
                                  ? 'Đang làm'
                                  : linkedTask.status === 'review'
                                    ? 'Chờ duyệt'
                                    : 'Chờ làm'}
                              )
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={newActionTitle}
                      onChange={(e) => setNewActionTitle(e.target.value)}
                      placeholder="Thêm Action Item thủ công..."
                      className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={addManualActionItem}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-bold"
                    >
                      + Thêm việc
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create Meeting Modal */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Tạo Cuộc họp 1AI Meeting mới"
        subtitle="Lưu bền vững vào SQLite và kết nối tạo việc 1Work"
      >
        <form onSubmit={handleCreateMeeting} className="p-5 space-y-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tiêu đề cuộc họp *</label>
            <input
              required
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Ví dụ: Họp Sprint Review Tuần 2..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Ngày họp</label>
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Giờ bắt đầu</label>
              <input
                type="time"
                value={newStartTime}
                onChange={(e) => setNewStartTime(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Thời lượng (phút)</label>
              <input
                type="number"
                min={5}
                max={480}
                value={newDuration}
                onChange={(e) => setNewDuration(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Dự án 1Work liên kết</label>
            <select
              value={newProjectId}
              onChange={(e) => setNewProjectId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Thành viên tham gia</label>
            <div className="max-h-32 overflow-y-auto border border-slate-200 rounded-xl p-2 grid grid-cols-2 gap-1.5">
              {employees.map((e) => {
                const checked = newParticipants.includes(e.id);
                return (
                  <label key={e.id} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setNewParticipants((prev) =>
                          prev.includes(e.id) ? prev.filter((id) => id !== e.id) : [...prev, e.id]
                        )
                      }
                    />
                    <span className="truncate">{e.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold"
            >
              Tạo cuộc họp
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
