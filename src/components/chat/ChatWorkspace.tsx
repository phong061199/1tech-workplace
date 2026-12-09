import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Hash,
  Info,
  LogOut,
  Paperclip,
  Phone,
  PhoneMissed,
  Pin,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Smile,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ChatMessage } from '../../types';
import { resolveMediaUrl, uploadFileToServer } from '../../utils/apiClient';
import { formatChatDateTime } from '../../utils/dateUtils';
import { matchesEmployee } from '../../utils/textSearch';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';

export const ChatWorkspace: React.FC = () => {
  const {
    currentUser,
    currentDeptPermission,
    employees,
    channels,
    messages,
    callHistory,
    activeChatChannelId,
    setActiveChatChannelId,
    sendMessage,
    markChannelRead,
    createChatGroup,
    addMembersToChatGroup,
    leaveChatGroup,
    startCall,
    startDirectCallWithUser,
    openDirectChatWithUser,
    setProfileEmployeeId,
    createTask,
    projects,
    tasks,
    setActiveModule,
    showToast,
  } = useApp();

  const [sidebarTab, setSidebarTab] = useState<'chats' | 'calls'>('chats');
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [channelFilter, setChannelFilter] = useState('');
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [taskModalMsg, setTaskModalMsg] = useState<ChatMessage | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('emp-5');
  const [taskDue, setTaskDue] = useState('2026-11-18');

  // Create Chat Group Modal State
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDept, setNewGroupDept] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [memberDeptFilter, setMemberDeptFilter] = useState('all');

  // Group Members Modal State
  const [isGroupMembersModalOpen, setIsGroupMembersModalOpen] = useState(false);
  const [groupModalTab, setGroupModalTab] = useState<'members' | 'add'>('members');
  const [addMemberSearch, setAddMemberSearch] = useState('');
  const [selectedToAddIds, setSelectedToAddIds] = useState<string[]>([]);

  const bottomRef = useRef<HTMLDivElement>(null);

  const visibleChannels = useMemo(
    () =>
      channels.filter(
        (c) =>
          c.id !== 'ch-general' &&
          !c.name.toLowerCase().includes('kênh chung toàn công ty') &&
          (currentDeptPermission.canViewAllDepartments || c.participantIds.includes(currentUser.id))
      ),
    [channels, currentDeptPermission.canViewAllDepartments, currentUser.id]
  );

  const activeChannel = visibleChannels.find((c) => c.id === activeChatChannelId) || visibleChannels[0];

  const channelMessages = useMemo(
    () => messages.filter((m) => m.channelId === activeChannel?.id),
    [messages, activeChannel]
  );

  useEffect(() => {
    if (activeChannel) markChannelRead(activeChannel.id);
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeChannel?.id, channelMessages.length]);

  const formatCallTime = (s: number) => {
    const mins = String(Math.floor(s / 60)).padStart(2, '0');
    const secs = String(s % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  };

  const visibleCallHistory = useMemo(() => {
    const allowedIds = new Set(visibleChannels.map((c) => c.id));
    return callHistory.filter(
      (h) => currentDeptPermission.canViewAllDepartments || allowedIds.has(h.channelId) || h.participantIds.includes(currentUser.id)
    );
  }, [callHistory, visibleChannels, currentDeptPermission.canViewAllDepartments, currentUser.id]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !activeChannel) return;
    sendMessage(activeChannel.id, draft.trim(), undefined, replyingTo?.id);
    setDraft('');
    setReplyingTo(null);
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeChannel) return;
    try {
      const uploaded = await uploadFileToServer(file);
      sendMessage(activeChannel.id, `Đã gửi tệp đính kèm: ${uploaded.name}`, {
        id: uploaded.id,
        name: uploaded.name,
        size: uploaded.size,
        type: uploaded.type,
        url: uploaded.url,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể tải tệp lên máy chủ.');
    } finally {
      e.target.value = '';
    }
  };

  const openConvertToTask = (msg: ChatMessage) => {
    setTaskModalMsg(msg);
    setTaskTitle(msg.content.slice(0, 80));
    setTaskAssignee(msg.senderId);
  };

  const confirmConvertToTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskModalMsg || !taskTitle.trim()) return;
    createTask({
      title: taskTitle.trim(),
      description: `Chuyển đổi từ tin nhắn 1Chat: "${taskModalMsg.content}"`,
      projectId: projects[0]?.id || 'proj-1',
      assigneeId: taskAssignee,
      priority: 'high',
      dueDate: taskDue,
      tags: ['Từ 1Chat'],
      sourceChatMessageId: taskModalMsg.id,
    });
    setTaskModalMsg(null);
  };

  const filteredChannels = visibleChannels.filter((c) =>
    c.name.toLowerCase().includes(channelFilter.trim().toLowerCase())
  );

  const departmentsList = useMemo(() => {
    const set = new Set(employees.map((e) => e.department).filter(Boolean));
    return Array.from(set);
  }, [employees]);

  const candidateEmployees = useMemo(() => {
    return employees.filter((emp) => {
      if (emp.id === currentUser.id || emp.isLocked) return false;
      if (memberDeptFilter !== 'all' && emp.department !== memberDeptFilter) return false;
      if (memberSearchQuery.trim() && !matchesEmployee(emp, memberSearchQuery)) return false;
      return true;
    });
  }, [employees, currentUser.id, memberDeptFilter, memberSearchQuery]);

  const nonMemberEmployees = useMemo(() => {
    if (!activeChannel) return [];
    return employees.filter((emp) => {
      if (activeChannel.participantIds.includes(emp.id) || emp.isLocked) return false;
      if (addMemberSearch.trim() && !matchesEmployee(emp, addMemberSearch)) return false;
      return true;
    });
  }, [employees, activeChannel, addMemberSearch]);

  const toggleSelectMember = (empId: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const selectAllCandidates = () => {
    const candidateIds = candidateEmployees.map((e) => e.id);
    setSelectedMemberIds((prev) => Array.from(new Set([...prev, ...candidateIds])));
  };

  const clearAllSelectedCandidates = () => {
    setSelectedMemberIds([]);
  };

  const handleCreateGroupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    const newCh = createChatGroup(
      newGroupName.trim(),
      selectedMemberIds,
      newGroupDept.trim() || undefined,
      newGroupDesc.trim() || undefined
    );
    setIsCreateGroupOpen(false);
    setNewGroupName('');
    setNewGroupDept('');
    setNewGroupDesc('');
    setSelectedMemberIds([]);
    setMemberSearchQuery('');
    setMemberDeptFilter('all');
    setActiveChatChannelId(newCh.id);
    setMobileShowThread(true);
  };

  const toggleSelectToAdd = (empId: string) => {
    setSelectedToAddIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const handleAddMembersSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChannel || selectedToAddIds.length === 0) return;
    addMembersToChatGroup(activeChannel.id, selectedToAddIds);
    setSelectedToAddIds([]);
    setAddMemberSearch('');
    setGroupModalTab('members');
  };

  const handleLeaveGroup = () => {
    if (!activeChannel || activeChannel.type !== 'group') return;
    if (window.confirm(`Bạn có chắc chắn muốn rời khỏi nhóm "${activeChannel.name}" không?`)) {
      leaveChatGroup(activeChannel.id);
      setIsGroupMembersModalOpen(false);
      setMobileShowThread(false);
    }
  };

  const getPeer = (chId: string) => {
    const ch = channels.find((c) => c.id === chId);
    if (!ch || ch.type !== 'dm') return undefined;
    const peerId = ch.participantIds.find((id) => id !== currentUser.id);
    return employees.find((e) => e.id === peerId);
  };

  const activePeer = activeChannel ? getPeer(activeChannel.id) : undefined;
  const pinnedMessage = channelMessages.find((m) => m.isPinned);

  return (
    <div className="w-full max-w-[1400px] mx-auto px-2 sm:px-4 py-2 sm:py-5 min-w-0 overflow-x-hidden">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100dvh-180px)] sm:h-[calc(100vh-120px)] min-h-[460px]">
        {/* Left Channels List */}
        <aside
          className={`${
            mobileShowThread ? 'hidden md:flex' : 'flex'
          } md:col-span-4 lg:col-span-3 border-r border-slate-200 flex-col bg-slate-50/50 min-h-0`}
        >
          <div className="p-4 border-b border-slate-200 bg-white space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-base font-extrabold text-slate-900 truncate">1Chat Nội bộ</h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold shrink-0">
                  Realtime
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateGroupOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-2xs transition-colors shrink-0"
                title="Tạo nhóm trò chuyện mới"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tạo nhóm</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 text-xs font-bold">
              <button
                type="button"
                onClick={() => setSidebarTab('chats')}
                className={`py-1.5 rounded-lg transition-colors ${
                  sidebarTab === 'chats' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hội thoại
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('calls')}
                className={`py-1.5 rounded-lg transition-colors inline-flex items-center justify-center gap-1 ${
                  sidebarTab === 'calls' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cuộc gọi
                {visibleCallHistory.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-blue-50 text-blue-700 text-[10px]">
                    {visibleCallHistory.length}
                  </span>
                )}
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                placeholder="Tìm đồng nghiệp, nhóm chat..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {sidebarTab === 'calls' ? (
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {visibleCallHistory.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Chưa có lịch sử cuộc gọi nào.
                </div>
              ) : (
                visibleCallHistory
                  .filter((h) => h.channelName.toLowerCase().includes(channelFilter.trim().toLowerCase()))
                  .map((rec) => {
                    const isMissed = rec.status === 'missed' || rec.status === 'declined';
                    return (
                      <div
                        key={rec.id}
                        className="p-3 rounded-xl bg-white border border-slate-200/80 hover:border-blue-300 transition-colors flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => setActiveChatChannelId(rec.channelId)}
                          className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                        >
                          <span
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              isMissed ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
                            }`}
                          >
                            {isMissed ? (
                              <PhoneMissed className="w-4 h-4" />
                            ) : rec.mode === 'video' ? (
                              <Video className="w-4 h-4" />
                            ) : (
                              <Phone className="w-4 h-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">{rec.channelName}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {rec.status === 'completed'
                                ? `${formatCallTime(rec.durationSeconds)} • ${rec.timestamp}`
                                : `${rec.status === 'declined' ? 'Từ chối' : 'Gọi nhỡ'} • ${rec.timestamp}`}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startCall(rec.channelId, 'audio')}
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                            title="Gọi thoại lại"
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startCall(rec.channelId, 'video')}
                            className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700"
                            title="Gọi Video lại"
                          >
                            <Video className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          ) : (
          <div className="flex-1 overflow-y-auto p-2 space-y-4">
            {/* Group Channels */}
            <div>
              <div className="flex items-center justify-between px-2.5 py-1">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Kênh & Nhóm dự án ({filteredChannels.filter((c) => c.type === 'group').length})
                </span>
                <button
                  type="button"
                  onClick={() => setIsCreateGroupOpen(true)}
                  className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                  title="Tạo nhóm trò chuyện mới"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1 mt-1">
                {filteredChannels
                  .filter((c) => c.type === 'group')
                  .map((ch) => {
                    const active = ch.id === activeChannel?.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setActiveChatChannelId(ch.id);
                          setMobileShowThread(true);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left transition-colors ${
                          active ? 'bg-blue-600 text-white shadow-xs' : 'hover:bg-white text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              active ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-600'
                            }`}
                          >
                            <Hash className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{ch.name}</div>
                            <div className={`text-[11px] truncate ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                              {ch.participantIds.length} thành viên • {ch.lastMessageAt}
                            </div>
                          </div>
                        </div>
                        {ch.unreadCount > 0 && !active && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                            {ch.unreadCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Direct Messages */}
            <div>
              <div className="px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Trò chuyện trực tiếp (1-1)
              </div>
              <div className="space-y-1 mt-1">
                {filteredChannels
                  .filter((c) => c.type === 'dm')
                  .map((ch) => {
                    const active = ch.id === activeChannel?.id;
                    const peer = getPeer(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setActiveChatChannelId(ch.id);
                          setMobileShowThread(true);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left transition-colors ${
                          active ? 'bg-blue-600 text-white shadow-xs' : 'hover:bg-white text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar employee={peer} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{peer?.name || ch.name}</div>
                            <div className={`text-[11px] truncate ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                              {peer?.role || ch.lastMessageAt}
                            </div>
                          </div>
                        </div>
                        {ch.unreadCount > 0 && !active && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                            {ch.unreadCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Internal Colleagues Directory for starting new 1-1 Chat / Call */}
            {(() => {
              const dmPeerIds = new Set(
                visibleChannels
                  .filter((c) => c.type === 'dm')
                  .flatMap((c) => c.participantIds)
              );
              const q = channelFilter.trim();
              const directoryMatches = employees.filter((emp) => {
                if (emp.id === currentUser.id || emp.isLocked) return false;
                if (q) return matchesEmployee(emp, q);
                return !dmPeerIds.has(emp.id);
              });
              if (directoryMatches.length === 0) return null;
              return (
                <div>
                  <div className="px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    {q ? 'Kết quả nhân sự nội bộ' : 'Đồng nghiệp chưa nhắn tin'}
                  </div>
                  <div className="space-y-1 mt-1">
                    {directoryMatches.map((emp) => (
                      <div
                        key={emp.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-white transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            openDirectChatWithUser(emp.id, true);
                            setMobileShowThread(true);
                          }}
                          className="flex items-center gap-2 min-w-0 text-left flex-1"
                        >
                          <Avatar employee={emp} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-800 truncate">{emp.name}</div>
                            <div className="text-[11px] text-slate-400 truncate">
                              @{emp.handle} • {emp.department}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startDirectCallWithUser(emp.id, 'audio')}
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                            title={`Gọi thoại với ${emp.name}`}
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startDirectCallWithUser(emp.id, 'video')}
                            className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700"
                            title={`Video Call với ${emp.name}`}
                          >
                            <Video className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
          )}
        </aside>

        {/* Right Conversation Thread */}
        <section
          className={`${
            mobileShowThread ? 'flex' : 'hidden md:flex'
          } md:col-span-8 lg:col-span-9 flex-col bg-white min-h-0`}
        >
          {/* Chat Header */}
          <div className="px-3 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileShowThread(false)}
                className="md:hidden p-1.5 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
                aria-label="Quay lại danh sách chat"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              {activeChannel?.type === 'dm' && activePeer ? (
                <button
                  type="button"
                  onClick={() => setProfileEmployeeId(activePeer.id)}
                  className="flex items-center gap-3 min-w-0 text-left hover:opacity-85 transition-opacity"
                  title="Xem trang cá nhân"
                >
                  <Avatar employee={activePeer} size="md" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-slate-900 truncate">{activePeer.name}</h3>
                    <p className="text-xs text-slate-500 truncate">
                      {activePeer.role} • @{activePeer.handle}
                    </p>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setGroupModalTab('members');
                    setIsGroupMembersModalOpen(true);
                  }}
                  className="flex items-center gap-2.5 min-w-0 text-left hover:bg-slate-50 p-1 -ml-1 rounded-xl transition-colors"
                  title="Xem thành viên & quản lý nhóm"
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-extrabold text-slate-900 truncate">{activeChannel?.name}</h3>
                      <span className="px-1.5 py-0.2 rounded bg-blue-100 text-blue-700 text-[10px] font-bold shrink-0">
                        Nhóm
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate flex items-center gap-1.5">
                      <span className="font-semibold text-slate-600">{activeChannel?.participantIds.length} thành viên</span>
                      <span>•</span>
                      <span>{activeChannel?.departmentTag || 'Kênh nội bộ'}</span>
                      <span>•</span>
                      <span className="text-blue-600 font-semibold hover:underline">Chi tiết & Thêm</span>
                    </p>
                  </div>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {activeChannel?.type === 'group' && (
                <button
                  type="button"
                  onClick={() => {
                    setGroupModalTab('add');
                    setIsGroupMembersModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
                  title="Thêm thành viên vào nhóm chat"
                >
                  <UserPlus className="w-4 h-4 text-blue-600" />
                  <span className="hidden sm:inline">Thêm thành viên</span>
                </button>
              )}
              <button
                type="button"
                disabled={!activeChannel}
                onClick={() => activeChannel && startCall(activeChannel.id, 'audio')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-emerald-50 hover:border-emerald-200 text-xs font-bold text-slate-700 disabled:opacity-40"
                title="Gọi thoại nội bộ"
              >
                <Phone className="w-4 h-4 text-emerald-600" />
                <span className="hidden sm:inline">Gọi thoại</span>
              </button>
              <button
                type="button"
                disabled={!activeChannel}
                onClick={() => activeChannel && startCall(activeChannel.id, 'video')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-700 disabled:opacity-40"
                title="Gọi Video Call nội bộ"
              >
                <Video className="w-4 h-4" />
                <span className="hidden sm:inline">Video Call</span>
              </button>
            </div>
          </div>

          {/* Pinned Message Banner */}
          {pinnedMessage && (
            <div className="px-5 py-2 bg-amber-50/80 border-b border-amber-100 flex items-center gap-2 text-xs text-amber-900">
              <Pin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="font-bold shrink-0">Tin nhắn ghim:</span>
              <span className="truncate">{pinnedMessage.content}</span>
            </div>
          )}

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/40">
            {channelMessages.map((msg) => {
              const sender = employees.find((e) => e.id === msg.senderId);
              const isMe = msg.senderId === currentUser.id;
              const linkedTask = msg.convertedTaskId ? tasks.find((t) => t.id === msg.convertedTaskId) : undefined;
              const repliedMsg = msg.replyToId ? messages.find((m) => m.id === msg.replyToId) : undefined;

              return (
                <div
                  key={msg.id}
                  className={`group flex items-start gap-3 ${isMe ? 'flex-row-reverse' : ''}`}
                >
                  <Avatar employee={sender} size="sm" />
                  <div className={`max-w-[75%] space-y-1 ${isMe ? 'items-end flex flex-col' : ''}`}>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 px-1">
                      <span className="font-bold text-slate-700">{sender?.name}</span>
                      <span className="text-[10px] text-slate-400 font-medium" title={formatChatDateTime(msg.createdAt)}>
                        {formatChatDateTime(msg.createdAt)}
                      </span>
                    </div>

                    <div
                      className={`relative rounded-2xl px-4 py-2.5 text-sm shadow-2xs ${
                        isMe
                          ? 'bg-blue-600 text-white rounded-tr-xs'
                          : 'bg-white border border-slate-200 text-slate-800 rounded-tl-xs'
                      }`}
                    >
                      {repliedMsg && (
                        <div
                          className={`mb-2 px-2.5 py-1 rounded-lg text-xs border-l-2 ${
                            isMe
                              ? 'bg-blue-700/60 border-white/60 text-blue-100'
                              : 'bg-slate-50 border-blue-500 text-slate-500'
                          }`}
                        >
                          {repliedMsg.content}
                        </div>
                      )}

                      {msg.callRecord ? (
                        <div className={`flex items-center gap-2.5 sm:gap-3 py-0.5 ${isMe ? 'text-white' : 'text-slate-900'}`}>
                          <div
                            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              msg.callRecord.status === 'missed'
                                ? isMe
                                  ? 'bg-rose-500/25 text-rose-200'
                                  : 'bg-rose-50 border border-rose-200 text-rose-600'
                                : msg.callRecord.status === 'completed'
                                ? isMe
                                  ? 'bg-emerald-500/25 text-emerald-200'
                                  : 'bg-emerald-50 border border-emerald-200 text-emerald-600'
                                : isMe
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {msg.callRecord.status === 'missed' ? (
                              <PhoneMissed className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                            ) : msg.callRecord.mode === 'video' ? (
                              <Video className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                            ) : (
                              <Phone className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0 pr-1">
                            <div className="text-[13px] sm:text-sm font-extrabold leading-tight truncate">
                              {msg.callRecord.mode === 'video' ? 'Cuộc gọi Video' : 'Cuộc gọi thoại'}
                              {msg.callRecord.status === 'missed' ? (isMe ? ' (Không nhấc máy)' : ' nhỡ') : ''}
                              {msg.callRecord.status === 'declined' ? ' (Bị từ chối)' : ''}
                              {msg.callRecord.status === 'completed' ? ' thành công' : ''}
                            </div>
                            <div className={`text-[11px] font-medium mt-0.5 truncate ${isMe ? 'text-blue-100' : 'text-slate-500'}`}>
                              {msg.callRecord.status === 'completed'
                                ? `Thời lượng ${formatCallTime(msg.callRecord.durationSeconds)}`
                                : msg.callRecord.status === 'declined'
                                ? 'Đã từ chối cuộc gọi'
                                : isMe
                                ? 'Không có phản hồi'
                                : 'Nhấn gọi lại để liên hệ'}
                            </div>
                          </div>
                          {activeChannel && (
                            <button
                              type="button"
                              onClick={() => startCall(activeChannel.id, msg.callRecord!.mode)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all shadow-xs cursor-pointer ${
                                isMe
                                  ? 'bg-white text-blue-700 hover:bg-blue-50 active:scale-95'
                                  : 'bg-blue-600 hover:bg-blue-700 active:scale-95 text-white'
                              }`}
                            >
                              Gọi lại
                            </button>
                          )}
                        </div>
                      ) : (
                        <p className="whitespace-pre-line leading-relaxed text-[13.5px]">{msg.content}</p>
                      )}

                      {msg.attachment && (
                        <div
                          className={`mt-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs ${
                            isMe ? 'bg-blue-700/70 text-white' : 'bg-slate-50 border border-slate-200 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-4 h-4 shrink-0" />
                            <span className="font-semibold truncate">{msg.attachment.name}</span>
                            <span className="opacity-75 shrink-0">({msg.attachment.size})</span>
                          </div>
                          {msg.attachment.url && (
                            <a
                              href={resolveMediaUrl(msg.attachment.url)}
                              download={msg.attachment.name}
                              target="_blank"
                              rel="noreferrer"
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-bold shrink-0 ${
                                isMe
                                  ? 'bg-white/20 hover:bg-white/30 text-white'
                                  : 'bg-blue-50 hover:bg-blue-100 text-blue-700'
                              }`}
                              title="Tải tệp từ máy chủ"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Tải
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Linked 1Work Task Pill OR Quick Action Bar */}
                    <div className="flex flex-wrap items-center gap-2 px-1">
                      {linkedTask ? (
                        <button
                          type="button"
                          onClick={() => setActiveModule('work')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đã tạo việc {linkedTask.code}: {linkedTask.title.slice(0, 32)}...
                        </button>
                      ) : (
                        <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openConvertToTask(msg)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-slate-200 hover:border-blue-400 hover:text-blue-600 text-[11px] font-bold text-slate-600 shadow-2xs"
                          >
                            <Briefcase className="w-3 h-3" />
                            Biến thành công việc (1Work)
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyingTo(msg)}
                            className="px-2 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                          >
                            Trả lời
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {/* Input Area */}
          <form onSubmit={handleSend} className="p-2.5 sm:p-3.5 border-t border-slate-200 bg-white space-y-2">
            {replyingTo && (
              <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-100 text-xs text-slate-600">
                <span className="truncate">
                  Đang trả lời: <strong>{replyingTo.content}</strong>
                </span>
                <button type="button" onClick={() => setReplyingTo(null)} className="text-slate-400 hover:text-slate-700 font-bold">
                  Hủy
                </button>
              </div>
            )}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <label
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-blue-600 cursor-pointer transition-colors shrink-0"
                title="Gửi tệp tin"
              >
                <Paperclip className="w-5 h-5" />
                <input type="file" className="hidden" onChange={handleFileAttach} />
              </label>
              <button
                type="button"
                onClick={() => setDraft((d) => `${d} 👍`)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-amber-500 transition-colors shrink-0"
                title="Chèn biểu cảm"
              >
                <Smile className="w-5 h-5" />
              </button>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Nhắn tin tới ${activeChannel?.type === 'dm' ? activePeer?.name : activeChannel?.name}...`}
                className="flex-1 min-w-0 px-3 sm:px-4 py-2 sm:py-2.5 text-sm rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold transition-colors shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Gửi</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Convert Chat Message -> 1Work Task Modal */}
      <Modal
        open={!!taskModalMsg}
        onClose={() => setTaskModalMsg(null)}
        title="Biến tin nhắn 1Chat thành Đầu việc (1Work)"
        subtitle="Tính năng đặc trưng của 1Tech giúp rút ngắn khoảng cách từ thảo luận sang hành động"
      >
        <form onSubmit={confirmConvertToTask} className="p-6 space-y-4">
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-900">
            <span className="font-bold">Nội dung tin nhắn gốc: </span>"{taskModalMsg?.content}"
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên công việc *</label>
            <input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Người phụ trách</label>
              <select
                value={taskAssignee}
                onChange={(e) => setTaskAssignee(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Hạn hoàn thành</label>
              <input
                type="date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTaskModalMsg(null)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              Tạo công việc & Liên kết
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: TẠO NHÓM CHAT MỚI */}
      <Modal
        open={isCreateGroupOpen}
        onClose={() => setIsCreateGroupOpen(false)}
        title="Tạo nhóm trò chuyện mới (1Chat)"
        subtitle="Kết nối trao đổi công việc, phòng ban hoặc đội ngũ dự án"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreateGroupSubmit} className="p-4 sm:p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Tên nhóm trò chuyện <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              autoFocus
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="VD: Dự án ERP 2026, Ban Dự án Marketing, Team Triển khai..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Phòng ban / Dự án gắn kèm
              </label>
              <select
                value={newGroupDept}
                onChange={(e) => setNewGroupDept(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
              >
                <option value="">Không phân loại (Nhóm tự do)</option>
                {departmentsList.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Mục đích / Mô tả ngắn
              </label>
              <input
                type="text"
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder="VD: Thảo luận tiến độ, báo cáo hàng tuần..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Member Selection Section */}
          <div className="border-t border-slate-200 pt-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-extrabold text-slate-900">
                  Thành viên nhóm ({selectedMemberIds.length} người được chọn)
                </label>
                <p className="text-[11px] text-slate-500">
                  Bạn mặc định là người tạo nhóm. Hãy chọn thêm đồng nghiệp cùng tham gia.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllCandidates}
                  className="px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                >
                  Chọn tất cả ({candidateEmployees.length})
                </button>
                {selectedMemberIds.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllSelectedCandidates}
                    className="px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:text-rose-600 bg-slate-100 hover:bg-rose-50 rounded-lg transition-colors"
                  >
                    Bỏ chọn
                  </button>
                )}
              </div>
            </div>

            {/* Selected Member Chips */}
            {selectedMemberIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-slate-50 border border-slate-200 max-h-24 overflow-y-auto">
                {selectedMemberIds.map((id) => {
                  const emp = employees.find((e) => e.id === id);
                  if (!emp) return null;
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-0.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 shadow-2xs"
                    >
                      <Avatar employee={emp} size="xs" />
                      <span className="font-semibold truncate max-w-[120px]">{emp.name}</span>
                      <button
                        type="button"
                        onClick={() => toggleSelectMember(id)}
                        className="text-slate-400 hover:text-rose-600"
                        title="Bỏ chọn"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Search and Department Filter */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-8 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={memberSearchQuery}
                  onChange={(e) => setMemberSearchQuery(e.target.value)}
                  placeholder="Tìm đồng nghiệp theo tên, @handle, chức danh..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 outline-none focus:border-blue-500"
                />
              </div>
              <div className="sm:col-span-4">
                <select
                  value={memberDeptFilter}
                  onChange={(e) => setMemberDeptFilter(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
                >
                  <option value="all">Tất cả phòng ban</option>
                  {departmentsList.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Candidate Employees List */}
            <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white">
              {candidateEmployees.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Không tìm thấy nhân sự phù hợp với bộ lọc.
                </div>
              ) : (
                candidateEmployees.map((emp) => {
                  const isChecked = selectedMemberIds.includes(emp.id);
                  return (
                    <label
                      key={emp.id}
                      className={`flex items-center justify-between gap-3 px-3 py-2 cursor-pointer transition-colors ${
                        isChecked ? 'bg-blue-50/70 hover:bg-blue-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectMember(emp.id)}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
                        />
                        <Avatar employee={emp} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                            <span>{emp.name}</span>
                            <span className="text-[11px] text-slate-400 font-normal">@{emp.handle}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {emp.role} • {emp.department}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                        {emp.code}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <span className="text-xs text-slate-500 font-medium">
              Nhóm gồm: <strong className="text-slate-800">{selectedMemberIds.length + 1} người</strong> (kèm bạn)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsCreateGroupOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!newGroupName.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo nhóm chat</span>
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* MODAL: XEM & QUẢN LÝ THÀNH VIÊN NHÓM CHAT */}
      <Modal
        open={isGroupMembersModalOpen && !!activeChannel && activeChannel.type === 'group'}
        onClose={() => setIsGroupMembersModalOpen(false)}
        title={activeChannel?.name || 'Chi tiết nhóm chat'}
        subtitle={`${activeChannel?.participantIds.length || 0} thành viên • ${activeChannel?.departmentTag || 'Kênh nội bộ 1Tech'}`}
        maxWidthClass="max-w-2xl"
      >
        <div className="p-4 sm:p-6 space-y-4">
          {/* Tab Navigation */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 text-xs font-bold">
            <button
              type="button"
              onClick={() => setGroupModalTab('members')}
              className={`py-2 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 ${
                groupModalTab === 'members'
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Thành viên ({activeChannel?.participantIds.length || 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setGroupModalTab('add')}
              className={`py-2 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 ${
                groupModalTab === 'add'
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Thêm thành viên (+{nonMemberEmployees.length})</span>
            </button>
          </div>

          {/* TAB 1: DANH SÁCH THÀNH VIÊN HIỆN TẠI */}
          {groupModalTab === 'members' ? (
            <div className="space-y-3">
              <div className="max-h-80 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white">
                {activeChannel?.participantIds.map((memberId) => {
                  const emp = employees.find((e) => e.id === memberId);
                  const isMe = memberId === currentUser.id;
                  const isCreator =
                    activeChannel.adminIds?.includes(memberId) ||
                    memberId === activeChannel.participantIds[0];

                  return (
                    <div
                      key={memberId}
                      className="flex items-center justify-between gap-3 p-3 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar employee={emp} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {emp?.name || memberId}
                            </span>
                            {isMe && (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                Bạn
                              </span>
                            )}
                            {isCreator && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 text-[10px] font-bold inline-flex items-center gap-0.5">
                                <ShieldCheck className="w-3 h-3 text-amber-600" />
                                Quản trị
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {emp?.role || 'Nhân sự'} • {emp?.department || '1Tech'}
                          </div>
                        </div>
                      </div>

                      {/* Quick action with member */}
                      {!isMe && emp && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setIsGroupMembersModalOpen(false);
                              openDirectChatWithUser(emp.id, true);
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                            title={`Nhắn tin 1-1 với ${emp.name}`}
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsGroupMembersModalOpen(false);
                              startDirectCallWithUser(emp.id, 'audio');
                            }}
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                            title={`Gọi thoại với ${emp.name}`}
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsGroupMembersModalOpen(false);
                              startDirectCallWithUser(emp.id, 'video');
                            }}
                            className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700"
                            title={`Video call với ${emp.name}`}
                          >
                            <Video className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Danger Zone: Leave Group */}
              <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleLeaveGroup}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors"
                  title="Rời khỏi nhóm trò chuyện này"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Rời nhóm chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsGroupMembersModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Đóng
                </button>
              </div>
            </div>
          ) : (
            /* TAB 2: THÊM THÀNH VIÊN VÀO NHÓM */
            <form onSubmit={handleAddMembersSubmit} className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={addMemberSearch}
                  onChange={(e) => setAddMemberSearch(e.target.value)}
                  placeholder="Tìm đồng nghiệp chưa tham gia nhóm..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 outline-none focus:border-blue-500"
                />
              </div>

              {selectedToAddIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-slate-50 border border-slate-200 max-h-20 overflow-y-auto">
                  {selectedToAddIds.map((id) => {
                    const emp = employees.find((e) => e.id === id);
                    if (!emp) return null;
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1 pl-1.5 pr-2 py-0.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 shadow-2xs"
                      >
                        <Avatar employee={emp} size="xs" />
                        <span className="font-semibold truncate max-w-[120px]">{emp.name}</span>
                        <button
                          type="button"
                          onClick={() => toggleSelectToAdd(id)}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white">
                {nonMemberEmployees.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    Tất cả nhân sự trong công ty đều đã tham gia nhóm hoặc không tìm thấy.
                  </div>
                ) : (
                  nonMemberEmployees.map((emp) => {
                    const isChecked = selectedToAddIds.includes(emp.id);
                    return (
                      <label
                        key={emp.id}
                        className={`flex items-center justify-between gap-3 px-3 py-2 cursor-pointer transition-colors ${
                          isChecked ? 'bg-blue-50/70 hover:bg-blue-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectToAdd(emp.id)}
                            className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
                          />
                          <Avatar employee={emp} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                              <span>{emp.name}</span>
                              <span className="text-[11px] text-slate-400 font-normal">@{emp.handle}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {emp.role} • {emp.department}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-400 font-semibold">{emp.code}</span>
                      </label>
                    );
                  })
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-xs text-slate-500">
                  Đã chọn: <strong className="text-slate-800">{selectedToAddIds.length}</strong> nhân sự
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setGroupModalTab('members')}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                  >
                    Quay lại
                  </button>
                  <button
                    type="submit"
                    disabled={selectedToAddIds.length === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold shadow-xs transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Thêm vào nhóm</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
};
