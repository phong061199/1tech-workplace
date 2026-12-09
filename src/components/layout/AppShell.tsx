import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellRing,
  Bot,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileSignature,
  KeyRound,
  LogOut,
  MessageCircle,
  Newspaper,
  Phone,
  Search,
  Send,
  Settings2,
  Shield,
  UserCircle2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ModuleId } from '../../types';
import {
  AppNotifPermission,
  getAppNotificationPermission,
  requestAppNotificationPermission,
  showAppNotification,
} from '../../utils/pushNotifications';
import { matchesEmployee } from '../../utils/textSearch';
import { formatChatDateTime, getLocalDateStr } from '../../utils/dateUtils';
import { CallOverlayModal } from '../chat/CallOverlayModal';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';
import { SmartAlertsModal } from '../common/SmartAlertsModal';
import { UserProfileModal } from '../common/UserProfileModal';

interface AppShellProps {
  children: React.ReactNode;
}

const MODULE_ICONS: Record<ModuleId, React.FC<{ className?: string }>> = {
  social: Newspaper,
  chat: MessageCircle,
  work: Briefcase,
  meeting: Bot,
  sign: FileSignature,
  hrm: Users,
  crm: Building2,
  bi: BarChart3,
  nocode: Settings2,
};

const MODULE_SHORT_LABELS: Record<ModuleId, string> = {
  social: 'Mạng nội bộ',
  chat: '1Chat',
  work: '1Work',
  meeting: '1AI Meeting',
  sign: '1Sign',
  hrm: '1HRM',
  crm: '1CRM',
  bi: 'Báo cáo BI',
  nocode: 'No-code',
};

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    activeModule,
    setActiveModule,
    modules,
    globalSearch,
    setGlobalSearch,
    currentUser,
    employees,
    switchUser,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    channels,
    messages,
    activeChatChannelId,
    setActiveChatChannelId,
    miniChatOpen,
    setMiniChatOpen,
    sendMessage,
    attendance,
    checkInTodayWithGps,
    toastMessage,
    logoutUser,
    canAccessModule,
    currentDeptPermission,
    changeMyPassword,
    startCall,
    startDirectCallWithUser,
    openDirectChatWithUser,
    setProfileEmployeeId,
    activeAlerts,
    showToast,
  } = useApp();

  const [showNotifs, setShowNotifs] = useState(false);
  const [showAlertsModal, setShowAlertsModal] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showPassModal, setShowPassModal] = useState(false);
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passError, setPassError] = useState('');
  const [miniDraft, setMiniDraft] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifPermission, setNotifPermission] = useState<AppNotifPermission>(() =>
    getAppNotificationPermission()
  );
  const [hideNotifBanner, setHideNotifBanner] = useState(false);

  useEffect(() => {
    const syncPerm = () => setNotifPermission(getAppNotificationPermission());
    const onPermEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ permission?: AppNotifPermission }>).detail;
      if (detail?.permission) setNotifPermission(detail.permission);
      else syncPerm();
    };
    window.addEventListener('1office-notif-permission', onPermEvent);
    document.addEventListener('visibilitychange', syncPerm);
    return () => {
      window.removeEventListener('1office-notif-permission', onPermEvent);
      document.removeEventListener('visibilitychange', syncPerm);
    };
  }, []);

  const handleEnableNotifications = async () => {
    const next = await requestAppNotificationPermission();
    setNotifPermission(next);
    if (next === 'granted') {
      setHideNotifBanner(true);
      showToast('Đã bật quyền thông báo cho tin nhắn 1Chat & hệ thống!');
      void showAppNotification({
        title: '1Tech Workplace đã bật thông báo',
        body: 'Bạn sẽ nhận thông báo khi có tin nhắn 1Chat, cuộc gọi đến hoặc cảnh báo mới.',
        tag: 'notif-enabled',
        channelType: 'alerts',
      });
    } else if (next === 'denied') {
      showToast('Quyền thông báo đang bị chặn. Vui lòng bật lại trong Cài đặt trình duyệt/ứng dụng.');
    } else if (next === 'unsupported') {
      showToast('Trình duyệt hiện tại không hỗ trợ thông báo đẩy.');
    }
  };

  const matchedUsers = globalSearch.trim()
    ? employees.filter((e) => !e.isLocked && matchesEmployee(e, globalSearch))
    : [];

  const renderGlobalSearchBox = (wrapperClassName: string) => (
    <div className={wrapperClassName}>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
        <input
          type="text"
          value={globalSearch}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => {
            window.setTimeout(() => setSearchFocused(false), 180);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setSearchFocused(false);
          }}
          onChange={(e) => {
            setGlobalSearch(e.target.value);
            setSearchFocused(true);
          }}
          placeholder="Tìm nhân sự (@handle, tên, mã NV), bài viết, đầu việc..."
          className="w-full pl-10 pr-8 py-2 text-xs rounded-full bg-slate-100/90 border border-transparent focus:bg-white focus:border-blue-500 outline-none transition-all"
        />
        {globalSearch && (
          <button
            type="button"
            onClick={() => {
              setGlobalSearch('');
              setSearchFocused(false);
            }}
            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
            aria-label="Xóa tìm kiếm"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {searchFocused && globalSearch.trim().length > 0 && (
        <div
          role="region"
          aria-label="Kết quả tìm kiếm nhân sự nội bộ"
          className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden z-50"
        >
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            <span>Nhân sự nội bộ ({matchedUsers.length})</span>
            <span className="hidden sm:inline font-semibold normal-case text-slate-400">
              Nhấn để chat, gọi hoặc xem trang cá nhân
            </span>
          </div>
          {matchedUsers.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400">
              Không tìm thấy nhân sự phù hợp với &quot;{globalSearch}&quot;
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {matchedUsers.map((emp) => {
                const isSelf = emp.id === currentUser.id;
                return (
                  <div
                    key={emp.id}
                    className="px-3 sm:px-4 py-2.5 hover:bg-slate-50 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSearchFocused(false);
                        setProfileEmployeeId(emp.id);
                      }}
                      className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                    >
                      <Avatar employee={emp} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 truncate">
                          {emp.name} {isSelf ? '(Bạn)' : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          @{emp.handle} • {emp.code} • {emp.department}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setSearchFocused(false);
                          setProfileEmployeeId(emp.id);
                        }}
                        className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-600"
                        title={`Trang cá nhân của ${emp.name}`}
                      >
                        <UserCircle2 className="w-4 h-4" />
                      </button>
                      {!isSelf && canAccessModule('chat') && (
                        <>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setSearchFocused(false);
                              openDirectChatWithUser(emp.id, true);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold"
                            title={`Nhắn tin 1Chat với ${emp.name}`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Chat
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setSearchFocused(false);
                              startDirectCallWithUser(emp.id, 'audio');
                            }}
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                            title={`Gọi thoại với ${emp.name}`}
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setSearchFocused(false);
                              startDirectCallWithUser(emp.id, 'video');
                            }}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white"
                            title={`Gọi Video với ${emp.name}`}
                          >
                            <Video className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );

  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const visibleAlertsCount = activeAlerts.filter((a) => canAccessModule(a.targetModule)).length;
  const visibleChannels = channels.filter(
    (c) =>
      c.id !== 'ch-general' &&
      !c.name.toLowerCase().includes('kênh chung toàn công ty') &&
      (currentDeptPermission.canViewAllDepartments || c.participantIds.includes(currentUser.id))
  );
  const unreadChat = visibleChannels.reduce((acc, c) => acc + c.unreadCount, 0);
  const todayDateStr = getLocalDateStr();
  const myAttendance = attendance.find(
    (a) => a.employeeId === currentUser.id && a.date === todayDateStr
  );

  const activeChannel = visibleChannels.find((c) => c.id === activeChatChannelId) || visibleChannels[0];
  const miniMessages = activeChannel
    ? messages.filter((m) => m.channelId === activeChannel.id).slice(-12)
    : [];

  const handleMiniSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!miniDraft.trim() || !activeChannel) return;
    sendMessage(activeChannel.id, miniDraft.trim());
    setMiniDraft('');
  };

  const handleChangePass = (e: React.FormEvent) => {
    e.preventDefault();
    const res = changeMyPassword(oldPass, newPass);
    if (!res.ok) {
      setPassError(res.error || 'Không thể đổi mật khẩu');
      return;
    }
    setPassError('');
    setOldPass('');
    setNewPass('');
    setShowPassModal(false);
  };

  const enabledModules = modules.filter((m) => canAccessModule(m.id));

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F9] w-full max-w-full">
      {/* TOP GLOBAL HEADER */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-[env(safe-area-inset-top)] w-full max-w-full">
        <div className="h-14 sm:h-16 px-2 sm:px-4 flex items-center justify-between gap-1.5 sm:gap-3 w-full max-w-full">
          {/* Brand Logo */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setActiveModule('social')}
              className="flex items-center gap-1.5 sm:gap-2 text-left"
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-600 to-blue-600 text-white font-black text-xs sm:text-base flex items-center justify-center shadow-xs shrink-0">
                1T
              </div>
              <div className="leading-tight">
                <div className="text-xs sm:text-sm font-extrabold tracking-tight text-slate-900 truncate">
                  1Tech <span className="text-emerald-600">Workplace</span>
                </div>
                <div className="hidden sm:block text-[10px] font-semibold text-slate-400">
                  Công ty CP Giải pháp Số 1Tech
                </div>
              </div>
            </button>
          </div>

          {/* Desktop Global Search */}
          {renderGlobalSearchBox('hidden md:block flex-1 max-w-lg mx-2 relative')}

          {/* Right Controls */}
          <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
          {/* Quick GPS Check-in Pill */}
          <button
            type="button"
            onClick={() => void checkInTodayWithGps()}
            className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
              myAttendance?.checkOut
                ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                : myAttendance?.checkIn
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
            }`}
            title="Chấm công nhanh qua GPS 2m (1HRM)"
          >
            <Clock className="w-3.5 h-3.5" />
            {myAttendance?.checkOut
              ? `Hoàn tất ca (${myAttendance.checkIn}–${myAttendance.checkOut})`
              : myAttendance?.checkIn
              ? `Đã vào ca ${myAttendance.checkIn}`
              : 'Chấm công ngay'}
          </button>

          {/* Smart Alerts Center Button */}
          <button
            type="button"
            onClick={() => {
              setShowAlertsModal(true);
              setShowNotifs(false);
              setShowUserMenu(false);
            }}
            className="relative p-2 rounded-xl text-amber-600 hover:bg-amber-50 transition-colors"
            title="Cảnh báo thông minh (1Tech Smart Alerts)"
            aria-label="Cảnh báo thông minh"
          >
            <AlertTriangle className="w-5 h-5" />
            {visibleAlertsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                {visibleAlertsCount}
              </span>
            )}
          </button>

          {/* Quick Mini-1Chat Toggle */}
          <button
            type="button"
            onClick={() => setMiniChatOpen(!miniChatOpen)}
            className="relative p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
            title="Mở nhanh 1Chat"
            aria-label="Mở nhanh 1Chat"
          >
            <MessageCircle className="w-5 h-5" />
            {unreadChat > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold flex items-center justify-center">
                {unreadChat}
              </span>
            )}
          </button>

          {/* Notifications Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotifs(!showNotifs);
                setShowUserMenu(false);
              }}
              className="relative p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
              aria-label="Thông báo"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center">
                  {unreadNotifs}
                </span>
              )}
            </button>
          </div>

          {/* Current User Profile & Department Scope */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowUserMenu(!showUserMenu);
                setShowNotifs(false);
              }}
              className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full hover:bg-slate-100 border border-slate-200 transition-colors"
              aria-label="Tài khoản cá nhân"
            >
              <Avatar employee={currentUser} size="sm" />
              <div className="hidden lg:block text-left">
                <div className="text-xs font-bold text-slate-900 leading-none">{currentUser.name}</div>
                <div className="text-[10px] text-slate-500 mt-0.5 leading-none">
                  {currentUser.department}
                </div>
              </div>
            </button>
          </div>
          </div>
        </div>
        {/* Mobile Full-Width Global Search Bar */}
        {renderGlobalSearchBox('md:hidden px-3 pb-2.5 relative')}
      </header>

      {/* BODY: LEFT APP RAIL + MAIN WORKSPACE */}
      <div className="flex-1 flex min-h-0 w-full max-w-full">
        {/* Desktop Left Navigation Rail */}
        <nav
          aria-label="Phân hệ chính 1Tech"
          className="hidden md:flex flex-col w-20 bg-white border-r border-slate-200 py-3 px-2 gap-1.5 shrink-0 sticky top-14 sm:top-16 h-[calc(100vh-3.5rem)] sm:h-[calc(100vh-4rem)] self-start z-30"
        >
          {enabledModules.map((mod) => {
            const Icon = MODULE_ICONS[mod.id];
            const active = activeModule === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => setActiveModule(mod.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-xl text-[10px] font-bold transition-all ${
                  active
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
                title={mod.shortDesc}
              >
                <Icon className="w-5 h-5" />
                <span className="text-center leading-tight">{MODULE_SHORT_LABELS[mod.id]}</span>
                {mod.id === 'chat' && unreadChat > 0 && (
                  <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Main Workspace Content */}
        <div className="flex-1 min-w-0 w-full max-w-full pb-20 md:pb-6">{children}</div>
      </div>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 flex items-center justify-around overflow-x-auto py-1.5 px-1 pb-[calc(0.375rem+env(safe-area-inset-bottom))]"
      >
        {enabledModules.map((mod) => {
          const Icon = MODULE_ICONS[mod.id];
          const active = activeModule === mod.id;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => setActiveModule(mod.id)}
              className={`relative flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 min-w-[60px] ${
                active ? 'text-indigo-600 bg-indigo-50/80' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate">{MODULE_SHORT_LABELS[mod.id]}</span>
              {mod.id === 'chat' && unreadChat > 0 && (
                <span className="absolute top-0.5 right-3 w-2 h-2 rounded-full bg-rose-500 ring-1 ring-white" />
              )}
            </button>
          );
        })}
      </nav>

      {/* FLOATING MINI-1CHAT POPUP */}
      {miniChatOpen && activeModule !== 'chat' && (
        <div className="fixed bottom-20 sm:bottom-4 left-3 right-3 sm:left-auto sm:right-4 z-50 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[65dvh] sm:max-h-[460px]">
          <div className="px-4 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MessageCircle className="w-4 h-4 shrink-0" />
              <select
                value={activeChannel?.id}
                onChange={(e) => setActiveChatChannelId(e.target.value)}
                className="bg-white/15 text-white text-xs font-bold rounded-lg px-2 py-1 outline-none truncate max-w-[190px]"
              >
                {visibleChannels.map((c) => (
                  <option key={c.id} value={c.id} className="text-slate-900">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1">
              {activeChannel && (
                <>
                  <button
                    type="button"
                    onClick={() => startCall(activeChannel.id, 'audio')}
                    className="p-1.5 rounded-lg hover:bg-white/20"
                    title="Gọi thoại nội bộ"
                    aria-label="Gọi thoại từ Mini-1Chat"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startCall(activeChannel.id, 'video')}
                    className="p-1.5 rounded-lg hover:bg-white/20"
                    title="Video Call nội bộ"
                    aria-label="Video Call từ Mini-1Chat"
                  >
                    <Video className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setMiniChatOpen(false);
                  setActiveModule('chat');
                }}
                className="text-[11px] font-bold px-2 py-1 rounded-lg bg-white/20 hover:bg-white/30"
              >
                Mở rộng
              </button>
              <button
                type="button"
                onClick={() => setMiniChatOpen(false)}
                className="p-1 rounded-lg hover:bg-white/20"
                aria-label="Đóng mini chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-slate-50/70 min-h-[240px]">
            {miniMessages.map((m) => {
              const sender = employees.find((e) => e.id === m.senderId);
              const isMe = m.senderId === currentUser.id;
              return (
                <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                  <span className="text-[10px] text-slate-400 px-1 mb-0.5">
                    {sender?.name} • {formatChatDateTime(m.createdAt)}
                  </span>
                  <div
                    className={`max-w-[85%] px-3 py-2 rounded-2xl text-xs ${
                      isMe ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-800'
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleMiniSend} className="p-2.5 border-t border-slate-200 bg-white flex items-center gap-2">
            <input
              type="text"
              value={miniDraft}
              onChange={(e) => setMiniDraft(e.target.value)}
              placeholder="Nhắn nhanh trên 1Chat..."
              className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-slate-100 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={!miniDraft.trim()}
              className="p-2 rounded-xl bg-blue-600 text-white disabled:bg-slate-200 disabled:text-slate-400"
              aria-label="Gửi tin nhắn"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* CHANGE MY PASSWORD MODAL */}
      <Modal
        open={showPassModal}
        onClose={() => setShowPassModal(false)}
        title="Đổi mật khẩu riêng của tài khoản"
        subtitle={`${currentUser.name} (${currentUser.email})`}
      >
        <form onSubmit={handleChangePass} className="p-6 space-y-4">
          {passError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {passError}
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Mật khẩu hiện tại</label>
            <input
              type="password"
              required
              value={oldPass}
              onChange={(e) => setOldPass(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Mật khẩu mới</label>
            <input
              type="password"
              required
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowPassModal(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              Lưu mật khẩu mới
            </button>
          </div>
        </form>
      </Modal>

      {/* SMART ALERTS CENTER MODAL */}
      <SmartAlertsModal open={showAlertsModal} onClose={() => setShowAlertsModal(false)} />

      {/* USER PERSONAL PROFILE & AVATAR MODAL */}
      <UserProfileModal />

      {/* GLOBAL VOICE & VIDEO CALL OVERLAY */}
      <CallOverlayModal />

      {/* GLOBAL NOTIFICATIONS OVERLAY (Root-Level z-[95] to prevent clipping) */}
      {showNotifs && (
        <div className="fixed inset-0 z-[95]">
          <div
            className="fixed inset-0 bg-slate-900/20 backdrop-blur-[0.5px]"
            onClick={() => setShowNotifs(false)}
          />
          <div className="fixed top-16 inset-x-3 md:inset-x-auto md:right-16 md:w-96 max-h-[75vh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col z-10 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <span className="text-xs font-extrabold text-slate-900">Thông báo hệ thống</span>
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="text-[11px] font-bold text-blue-600 hover:underline"
              >
                Đánh dấu đã đọc tất cả
              </button>
            </div>
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1.5">
                <BellRing className={`w-3.5 h-3.5 ${notifPermission === 'granted' ? 'text-emerald-600' : 'text-amber-600'}`} />
                {notifPermission === 'granted'
                  ? 'Thông báo đẩy: Đang bật'
                  : notifPermission === 'denied'
                    ? 'Thông báo đẩy: Đang bị chặn'
                    : 'Thông báo đẩy: Chưa cấp quyền'}
              </span>
              {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={handleEnableNotifications}
                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-extrabold shrink-0"
                >
                  Bật ngay
                </button>
              )}
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    markNotificationRead(n.id);
                    setActiveModule(n.module);
                    setShowNotifs(false);
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                    !n.read ? 'bg-blue-50/40' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{n.title}</span>
                    {!n.read && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" />}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{n.description}</p>
                  <span className="text-[10px] text-slate-400 mt-1 block">{n.createdAt}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* USER PROFILE & ACCOUNT OVERLAY (Root-Level z-[100] - 100% Guaranteed Above Homepage on Mobile) */}
      {showUserMenu && (
        <div className="fixed inset-0 z-[100]">
          {/* Backdrop blur overlay */}
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] transition-opacity"
            onClick={() => setShowUserMenu(false)}
          />

          {/* MOBILE: Bottom Sheet Drawer (md:hidden) */}
          <div className="md:hidden fixed bottom-0 inset-x-0 z-10 bg-white rounded-t-3xl border-t border-slate-200 shadow-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto animate-in slide-in-from-bottom duration-200 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            {/* Grab handle */}
            <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto" />

            {/* User Profile Card */}
            <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-gradient-to-r from-blue-50/80 to-indigo-50/60 border border-blue-100">
              <Avatar employee={currentUser} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="text-base font-black text-slate-900 leading-tight">{currentUser.name}</div>
                <div className="text-xs text-slate-500 truncate mt-0.5">{currentUser.email}</div>
                <div className="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[11px] font-bold">
                  <Shield className="w-3 h-3 text-blue-600" />
                  {currentUser.department} • {currentUser.role}
                </div>
              </div>
            </div>

            {/* Quick Actions List */}
            <div className="space-y-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  setProfileEmployeeId(currentUser.id);
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-bold transition-colors text-left"
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <UserCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-slate-900 font-extrabold">Trang cá nhân & Cập nhật Avatar</div>
                  <div className="text-[11px] text-slate-500 font-normal">Xem hồ sơ, chức vụ, đổi ảnh đại diện</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  setShowPassModal(true);
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-bold transition-colors text-left"
              >
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-slate-900 font-extrabold">Đổi mật khẩu riêng</div>
                  <div className="text-[11px] text-slate-500 font-normal">Cập nhật mật khẩu đăng nhập cá nhân</div>
                </div>
              </button>

              {/\b(it|admin|quản trị hệ thống|quản trị it)\b/i.test(
                `${currentUser.department} ${currentUser.role} ${currentUser.email}`
              ) && (
                <button
                  type="button"
                  onClick={() => {
                    setShowUserMenu(false);
                    window.history.pushState({}, '', '/admin');
                    window.dispatchEvent(new PopStateEvent('popstate'));
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100/80 text-indigo-900 text-sm font-bold transition-colors text-left"
                >
                  <div className="w-9 h-9 rounded-xl bg-indigo-200 text-indigo-800 flex items-center justify-center shrink-0">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-indigo-950 font-extrabold">Cổng Quản trị IT (/admin)</div>
                    <div className="text-[11px] text-indigo-700 font-normal">Quản lý tài khoản, phân quyền, dữ liệu</div>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  logoutUser();
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100/80 text-rose-700 text-sm font-bold transition-colors text-left"
              >
                <div className="w-9 h-9 rounded-xl bg-rose-200 text-rose-800 flex items-center justify-center shrink-0">
                  <LogOut className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-rose-900 font-extrabold">Đăng xuất tài khoản</div>
                  <div className="text-[11px] text-rose-600 font-normal">Thoát phiên làm việc trên thiết bị này</div>
                </div>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowUserMenu(false)}
              className="w-full py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-100 transition-colors"
            >
              Đóng menu
            </button>
          </div>

          {/* DESKTOP: Anchored Popover Dropdown (hidden md:block) */}
          <div className="hidden md:block fixed top-16 right-4 z-10 w-72 bg-white rounded-2xl border border-slate-200 shadow-2xl p-3 space-y-2.5 animate-in fade-in zoom-in-95 duration-150">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
              <div className="text-xs font-extrabold text-slate-900">{currentUser.name}</div>
              <div className="text-[11px] text-slate-500">{currentUser.email}</div>
              <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                <Shield className="w-3 h-3" />
                {currentUser.department}
              </div>
            </div>

            <div className="pt-1 border-t border-slate-100 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  setProfileEmployeeId(currentUser.id);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-slate-700 hover:bg-slate-100 text-xs font-bold transition-colors"
              >
                <UserCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Trang cá nhân & Cập nhật Avatar
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  setShowPassModal(true);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-slate-700 hover:bg-slate-100 text-xs font-bold transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                Đổi mật khẩu riêng
              </button>
              {/\b(it|admin|quản trị hệ thống|quản trị it)\b/i.test(
                `${currentUser.department} ${currentUser.role} ${currentUser.email}`
              ) && (
                <button
                  type="button"
                  onClick={() => {
                    setShowUserMenu(false);
                    window.history.pushState({}, '', '/admin');
                    window.dispatchEvent(new PopStateEvent('popstate'));
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-slate-700 hover:bg-slate-100 text-xs font-bold transition-colors"
                >
                  <Shield className="w-3.5 h-3.5 text-indigo-600" />
                  Cổng Quản trị IT (/admin)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  logoutUser();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Đăng xuất tài khoản
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-slate-900 text-white text-xs font-bold shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
