import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Bookmark,
  Cake,
  Flame,
  Hash,
  Megaphone,
  MessageCircle,
  Newspaper,
  Phone,
  Pin,
  Sparkles,
  Trophy,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Employee, SocialPost } from '../../types';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';
import { GroupsView } from './GroupsView';
import { PostCard } from './PostCard';
import { PostComposer } from './PostComposer';

type SocialTab = 'feed' | 'announcements' | 'kudos' | 'polls' | 'groups' | 'saved';

export const SocialWorkspace: React.FC = () => {
  const {
    currentUser,
    currentDeptPermission,
    employees,
    posts,
    groups,
    globalSearch,
    openDirectChatWithUser,
    startDirectCallWithUser,
    setProfileEmployeeId,
    createTask,
    projects,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<SocialTab>('feed');
  const [activeHashtag, setActiveHashtag] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [taskFromPost, setTaskFromPost] = useState<SocialPost | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('emp-5');
  const [newTaskDue, setNewTaskDue] = useState('2026-11-20');

  const trendingHashtags = useMemo(() => {
    const counts: Record<string, number> = {};
    posts.forEach((p) => {
      p.hashtags.forEach((h) => {
        counts[h] = (counts[h] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [posts]);

  const kudosLeaderboard = useMemo(
    () => [...employees].sort((a, b) => b.kudosPoints - a.kudosPoints).slice(0, 5),
    [employees]
  );

  const birthdayCelebrants = useMemo(
    () => employees.filter((e) => e.birthday === '11-11'),
    [employees]
  );

  const anniversaryCelebrants = useMemo(
    () => employees.filter((e) => e.joinDate.endsWith('11-11')),
    [employees]
  );

  const visibleGroups = useMemo(
    () =>
      groups.filter(
        (g) =>
          currentDeptPermission.canViewAllDepartments ||
          g.privacy === 'public' ||
          g.memberIds.includes(currentUser.id)
      ),
    [groups, currentDeptPermission.canViewAllDepartments, currentUser.id]
  );

  const visiblePosts = useMemo(() => {
    const visibleGroupIds = new Set(visibleGroups.map((g) => g.id));
    return posts.filter((p) => {
      if (currentDeptPermission.canViewAllDepartments) return true;
      if (p.authorId === currentUser.id) return true;
      if (p.groupId) return visibleGroupIds.has(p.groupId);
      return p.scope === 'Toàn công ty' || p.scope === currentUser.department;
    });
  }, [posts, visibleGroups, currentDeptPermission.canViewAllDepartments, currentUser.id, currentUser.department]);

  const filteredPosts = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    const list = visiblePosts.filter((p) => {
      if (tab === 'announcements' && !p.isOfficial) return false;
      if (tab === 'kudos' && p.category !== 'kudos' && p.category !== 'celebration') return false;
      if (tab === 'polls' && p.category !== 'poll') return false;
      if (tab === 'saved' && !p.bookmarkedBy.includes(currentUser.id)) return false;
      if (activeHashtag && !p.hashtags.some((h) => h.toLowerCase() === activeHashtag.toLowerCase())) {
        return false;
      }
      if (q) {
        const author = employees.find((e) => e.id === p.authorId);
        const hay = `${p.title || ''} ${p.content} ${p.hashtags.join(' ')} ${author?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Pinned posts stay at top on general feed
    return [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  }, [visiblePosts, tab, activeHashtag, globalSearch, currentUser.id, employees]);

  const openChatWith = (emp: Employee) => {
    openDirectChatWithUser(emp.id, true);
  };

  const handleOpenTaskModal = (post: SocialPost) => {
    setTaskFromPost(post);
    setNewTaskTitle(post.title || post.content.slice(0, 72));
  };

  const handleConfirmCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskFromPost || !newTaskTitle.trim()) return;
    createTask({
      title: newTaskTitle.trim(),
      description: `Khởi tạo từ bài viết Mạng nội bộ: "${taskFromPost.content.slice(0, 160)}..."`,
      projectId: projects[0]?.id || 'proj-1',
      assigneeId: newTaskAssignee,
      priority: 'high',
      dueDate: newTaskDue,
      tags: ['Từ Newsfeed', ...taskFromPost.hashtags.slice(0, 2)],
      sourcePostId: taskFromPost.id,
    });
    setTaskFromPost(null);
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)_280px] xl:grid-cols-[300px_minmax(0,1fr)_300px] gap-6 items-start min-w-0">
      {/* LEFT SIDEBAR: Navigation, Groups & Hashtags */}
      <aside
        className="hidden lg:block w-full min-w-0 space-y-4 max-h-[calc(100vh-5.5rem)] overflow-y-auto pr-1"
        style={{ position: 'sticky', top: '5rem', alignSelf: 'start', zIndex: 10 }}
      >
        {/* User Summary Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <button
            type="button"
            onClick={() => setProfileEmployeeId(currentUser.id)}
            className="w-full flex items-center gap-3 text-left hover:opacity-85 transition-opacity"
            title="Mở Trang cá nhân & Cập nhật Avatar"
          >
            <Avatar employee={currentUser} size="lg" />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-900 truncate">{currentUser.name}</div>
              <div className="text-xs text-slate-500 truncate">{currentUser.role}</div>
              <div className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50/80 text-amber-800 border border-amber-200/50 text-[11px] font-bold">
                <Trophy className="w-3 h-3 text-amber-500" /> {currentUser.kudosPoints} điểm Kudos
              </div>
            </div>
          </button>

          <div className="mt-4 pt-3 border-t border-slate-100 space-y-1">
            {[
              { id: 'feed' as SocialTab, label: 'Bảng tin chung', icon: Newspaper, badge: posts.length },
              {
                id: 'announcements' as SocialTab,
                label: 'Thông báo chính thức',
                icon: Megaphone,
                badge: posts.filter((p) => p.isOfficial).length,
              },
              { id: 'kudos' as SocialTab, label: 'Vinh danh & Sinh nhật', icon: Award },
              { id: 'polls' as SocialTab, label: 'Khảo sát / Bình chọn', icon: BarChart3 },
              { id: 'groups' as SocialTab, label: 'Nhóm thảo luận', icon: Users, badge: groups.length },
              {
                id: 'saved' as SocialTab,
                label: 'Bài viết đã lưu',
                icon: Bookmark,
                badge: posts.filter((p) => p.bookmarkedBy.includes(currentUser.id)).length,
              },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    if (item.id !== 'groups') setSelectedGroupId(null);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                    active ? 'bg-indigo-50/80 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        active ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* My Groups Quick Access */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Nhóm của tôi</h3>
            <button
              type="button"
              onClick={() => {
                setTab('groups');
                setSelectedGroupId(null);
              }}
              className="text-xs font-bold text-indigo-600 hover:underline"
            >
              Xem tất cả
            </button>
          </div>
          <div className="space-y-1.5">
            {groups.slice(0, 4).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setTab('groups');
                  setSelectedGroupId(g.id);
                }}
                className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-50 text-left transition-colors"
              >
                <span className={`w-8 h-8 rounded-lg bg-gradient-to-br ${g.coverGradient} shrink-0 flex items-center justify-center text-white text-xs font-bold`}>
                  {g.name.charAt(0)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-800 truncate">{g.name}</div>
                  <div className="text-[11px] text-slate-400">{g.memberIds.length} thành viên</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Trending Hashtags */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center gap-1.5 mb-3">
            <Flame className="w-4 h-4 text-orange-500" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Chủ đề nổi bật</h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {trendingHashtags.map(([tag, count]) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setActiveHashtag(activeHashtag === tag ? null : tag);
                  setTab('feed');
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                  activeHashtag === tag
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                <Hash className="w-3 h-3" />
                {tag}
                <span className="opacity-70 text-[10px]">({count})</span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* CENTER COLUMN: Newsfeed or Groups */}
      <main className="w-full min-w-0 space-y-4">
        {/* Mobile Quick Category Switcher */}
        <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {[
            { id: 'feed' as SocialTab, label: 'Bảng tin chung', icon: Newspaper },
            { id: 'announcements' as SocialTab, label: 'Thông báo', icon: Megaphone },
            { id: 'kudos' as SocialTab, label: 'Vinh danh', icon: Award },
            { id: 'polls' as SocialTab, label: 'Khảo sát', icon: BarChart3 },
            { id: 'groups' as SocialTab, label: 'Nhóm', icon: Users },
            { id: 'saved' as SocialTab, label: 'Đã lưu', icon: Bookmark },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id !== 'groups') setSelectedGroupId(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shrink-0 transition-colors ${
                  active
                    ? 'bg-indigo-50 text-indigo-800 border border-indigo-200/80 shadow-2xs'
                    : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {tab === 'groups' ? (
          <GroupsView
            selectedGroupId={selectedGroupId}
            onSelectGroup={setSelectedGroupId}
            onSelectEmployee={(emp) => setProfileEmployeeId(emp.id)}
            onCreateTaskFromPost={handleOpenTaskModal}
          />
        ) : (
          <>
            <PostComposer />

            {/* Active Hashtag / Filter Banner */}
            {(activeHashtag || tab !== 'feed') && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2.5 rounded-xl border border-slate-200/80 text-xs shadow-2xs">
                <div className="flex items-center gap-2 font-semibold text-slate-700">
                  <span>Đang xem:</span>
                  {tab !== 'feed' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-100 font-bold">
                      {tab === 'announcements'
                        ? 'Thông báo chính thức'
                        : tab === 'kudos'
                        ? 'Vinh danh & Sinh nhật'
                        : tab === 'polls'
                        ? 'Khảo sát / Bình chọn'
                        : 'Bài viết đã lưu'}
                    </span>
                  )}
                  {activeHashtag && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200/70 font-bold">
                      #{activeHashtag}
                      <button type="button" onClick={() => setActiveHashtag(null)} aria-label="Bỏ lọc hashtag">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveHashtag(null);
                    setTab('feed');
                  }}
                  className="text-indigo-600 font-bold hover:underline"
                >
                  Hiển thị tất cả
                </button>
              </div>
            )}

            {filteredPosts.length > 0 ? (
              <div className="space-y-4">
                {filteredPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    onHashtagClick={(tag) => {
                      setActiveHashtag(tag);
                      setTab('feed');
                    }}
                    onSelectEmployee={(emp) => setProfileEmployeeId(emp.id)}
                    onCreateTaskFromPost={handleOpenTaskModal}
                  />
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
                <Pin className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <div className="text-sm font-bold text-slate-700">Không tìm thấy bài viết phù hợp</div>
                <p className="text-xs text-slate-500 mt-1">Thử thay đổi bộ lọc hoặc tạo bài viết mới.</p>
              </div>
            )}
          </>
        )}
      </main>

      {/* RIGHT SIDEBAR: Birthdays, Kudos Leaderboard & Online Colleagues */}
      <aside
        className="hidden lg:block w-full min-w-0 space-y-4 max-h-[calc(100vh-5.5rem)] overflow-y-auto pl-1"
        style={{ position: 'sticky', top: '5rem', alignSelf: 'start', zIndex: 10 }}
      >
        {/* Birthday & Work Anniversary Celebration Widget */}
        <div className="bg-gradient-to-br from-rose-50/50 via-white to-amber-50/40 rounded-2xl border border-rose-100/80 p-4 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-xl bg-rose-100/90 text-rose-600 border border-rose-200/60 flex items-center justify-center">
              <Cake className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-extrabold text-slate-800">Sinh nhật & Thâm niên hôm nay</h3>
              <p className="text-[11px] text-rose-500 font-medium">11/11/2026 • Tự động từ 1HRM</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {birthdayCelebrants.map((emp) => (
              <div key={emp.id} className="flex items-center justify-between gap-2 bg-white/95 p-2.5 rounded-xl border border-rose-100/70 shadow-2xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar employee={emp} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{emp.name}</div>
                    <div className="text-[11px] text-rose-500 font-medium">Chúc mừng sinh nhật!</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => showToast(`Đã gửi lời chúc mừng sinh nhật tới ${emp.name}!`)}
                  className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100/80 text-rose-700 border border-rose-200/70 text-[11px] font-bold shrink-0 transition-colors"
                >
                  Chúc mừng
                </button>
              </div>
            ))}

            {anniversaryCelebrants.map((emp) => (
              <div key={`ann-${emp.id}`} className="flex items-center justify-between gap-2 bg-white/95 p-2.5 rounded-xl border border-amber-100/70 shadow-2xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar employee={emp} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{emp.name}</div>
                    <div className="text-[11px] text-amber-700 font-medium">Kỷ niệm {emp.yearsOfService} năm gắn bó</div>
                  </div>
                </div>
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              </div>
            ))}
          </div>
        </div>

        {/* Kudos Leaderboard */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" /> Bảng vàng Kudos
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">Tháng 11</span>
          </div>
          <div className="space-y-2.5">
            {kudosLeaderboard.map((emp, idx) => (
              <button
                key={emp.id}
                type="button"
                onClick={() => setProfileEmployeeId(emp.id)}
                className="w-full flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-50 transition-colors text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-extrabold flex items-center justify-center shrink-0 border ${
                      idx === 0
                        ? 'bg-amber-100 text-amber-800 border-amber-200/70'
                        : idx === 1
                        ? 'bg-slate-100 text-slate-700 border-slate-200/70'
                        : idx === 2
                        ? 'bg-orange-100 text-orange-800 border-orange-200/70'
                        : 'bg-slate-50 text-slate-500 border-slate-100'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <Avatar employee={emp} size="sm" showStatus={false} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{emp.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">{emp.department}</div>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-amber-700 shrink-0">{emp.kudosPoints} đ</span>
              </button>
            ))}
          </div>
        </div>

        {/* Online Colleagues (Quick 1Chat) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Đang hoạt động (1Chat)</h3>
            <span className="text-[11px] font-bold text-emerald-600">
              {employees.filter((e) => e.status === 'online').length} online
            </span>
          </div>
          <div className="space-y-1.5">
            {employees
              .filter((e) => e.id !== currentUser.id && !e.isLocked)
              .map((emp) => (
                <div
                  key={emp.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setProfileEmployeeId(emp.id)}
                    className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                  >
                    <Avatar employee={emp} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">{emp.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">{emp.department}</div>
                    </div>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openChatWith(emp)}
                      className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors"
                      title={`Nhắn tin 1Chat với ${emp.name}`}
                      aria-label={`Nhắn tin với ${emp.name}`}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startDirectCallWithUser(emp.id, 'audio')}
                      className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors"
                      title={`Gọi thoại với ${emp.name}`}
                      aria-label={`Gọi thoại với ${emp.name}`}
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startDirectCallWithUser(emp.id, 'video')}
                      className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors"
                      title={`Gọi Video với ${emp.name}`}
                      aria-label={`Gọi Video với ${emp.name}`}
                    >
                      <Video className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </aside>

      {/* Convert Social Post to 1Work Task Modal */}
      <Modal
        open={!!taskFromPost}
        onClose={() => setTaskFromPost(null)}
        title="Giao việc trên 1Work từ bài viết"
        subtitle="Liên thông dữ liệu trực tiếp từ Mạng xã hội nội bộ sang Quản lý công việc"
      >
        <form onSubmit={handleConfirmCreateTask} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên đầu việc *</label>
            <input
              type="text"
              required
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Người thực hiện</label>
              <select
                value={newTaskAssignee}
                onChange={(e) => setNewTaskAssignee(e.target.value)}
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
                value={newTaskDue}
                onChange={(e) => setNewTaskDue(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTaskFromPost(null)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              Tạo đầu việc 1Work
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
