import React, { useState } from 'react';
import { ArrowLeft, Globe, Lock, Plus, Users, Pin } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DiscussionGroup, Employee, SocialPost } from '../../types';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';
import { PostCard } from './PostCard';
import { PostComposer } from './PostComposer';

interface GroupsViewProps {
  selectedGroupId: string | null;
  onSelectGroup: (id: string | null) => void;
  onSelectEmployee: (emp: Employee) => void;
  onCreateTaskFromPost: (post: SocialPost) => void;
}

const CATEGORY_LABELS: Record<DiscussionGroup['category'], string> = {
  department: 'Phòng ban',
  project: 'Dự án',
  club: 'Câu lạc bộ & Sở thích',
};

export const GroupsView: React.FC<GroupsViewProps> = ({
  selectedGroupId,
  onSelectGroup,
  onSelectEmployee,
  onCreateTaskFromPost,
}) => {
  const { currentUser, currentDeptPermission, groups, posts, employees, toggleJoinGroup, createGroup } = useApp();
  const [filterCat, setFilterCat] = useState<'all' | DiscussionGroup['category']>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPrivacy, setNewPrivacy] = useState<'public' | 'private'>('public');
  const [newCategory, setNewCategory] = useState<DiscussionGroup['category']>('club');

  const activeGroup = groups.find((g) => g.id === selectedGroupId);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    createGroup(newName.trim(), newDesc.trim() || 'Nhóm thảo luận nội bộ 1Tech.', newPrivacy, newCategory);
    setNewName('');
    setNewDesc('');
    setShowCreateModal(false);
  };

  if (activeGroup) {
    const isMember = activeGroup.memberIds.includes(currentUser.id);
    const groupPosts = posts.filter((p) => p.groupId === activeGroup.id);

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onSelectGroup(null)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-blue-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại danh sách Nhóm thảo luận
        </button>

        {/* Group Banner */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className={`h-32 bg-gradient-to-r ${activeGroup.coverGradient} p-6 flex flex-col justify-between text-white`}>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-xs text-xs font-semibold">
                {activeGroup.privacy === 'public' ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {activeGroup.privacy === 'public' ? 'Nhóm Công khai' : 'Nhóm Riêng tư'} •{' '}
                {CATEGORY_LABELS[activeGroup.category]}
              </span>
              <span className="text-xs font-semibold bg-black/20 px-2.5 py-1 rounded-full">
                {activeGroup.memberIds.length} thành viên
              </span>
            </div>
            <h2 className="text-xl font-extrabold">{activeGroup.name}</h2>
          </div>

          <div className="p-4 flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-600 max-w-xl">{activeGroup.description}</p>
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2">
                {activeGroup.memberIds.slice(0, 5).map((mid) => {
                  const m = employees.find((e) => e.id === mid);
                  return m ? <Avatar key={mid} employee={m} size="sm" showStatus={false} /> : null;
                })}
              </div>
              <button
                type="button"
                onClick={() => toggleJoinGroup(activeGroup.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                  isMember
                    ? 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-600'
                    : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-2xs'
                }`}
              >
                {isMember ? 'Đã tham gia (Rời nhóm)' : '+ Tham gia nhóm'}
              </button>
            </div>
          </div>

          {activeGroup.pinnedNotice && (
            <div className="mx-4 mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-900">
              <Pin className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Ghim nhóm: </span>
                {activeGroup.pinnedNotice}
              </div>
            </div>
          )}
        </div>

        <PostComposer defaultGroupId={activeGroup.id} defaultScope={activeGroup.name} />

        {groupPosts.length > 0 ? (
          <div className="space-y-4">
            {groupPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onHashtagClick={() => {}}
                onSelectEmployee={onSelectEmployee}
                onCreateTaskFromPost={onCreateTaskFromPost}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
            <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <div className="text-sm font-bold text-slate-700">Chưa có bài viết nào trong nhóm này</div>
            <p className="text-xs text-slate-500 mt-1">Hãy là người đầu tiên khởi tạo cuộc thảo luận!</p>
          </div>
        )}
      </div>
    );
  }

  const filtered = groups.filter(
    (g) =>
      (currentDeptPermission.canViewAllDepartments || g.privacy === 'public' || g.memberIds.includes(currentUser.id)) &&
      (filterCat === 'all' || g.category === filterCat)
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Nhóm thảo luận & Cộng đồng (Communities)</h2>
          <p className="text-xs text-slate-500">Kết nối theo phòng ban, dự án và câu lạc bộ sở thích nội bộ</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          Tạo nhóm mới
        </button>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: 'Tất cả nhóm' },
          { id: 'department', label: 'Phòng ban' },
          { id: 'project', label: 'Dự án' },
          { id: 'club', label: 'CLB Sở thích' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilterCat(item.id as typeof filterCat)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
              filterCat === item.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((grp) => {
          const isMember = grp.memberIds.includes(currentUser.id);
          return (
            <div
              key={grp.id}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col"
            >
              <div className={`h-24 bg-gradient-to-r ${grp.coverGradient} p-4 flex items-start justify-between text-white`}>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-[11px] font-semibold">
                  {grp.privacy === 'public' ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  {grp.privacy === 'public' ? 'Công khai' : 'Riêng tư'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-black/25 text-[11px] font-semibold">
                  {CATEGORY_LABELS[grp.category]}
                </span>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectGroup(grp.id)}
                    className="text-sm font-extrabold text-slate-900 hover:text-blue-600 text-left"
                  >
                    {grp.name}
                  </button>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{grp.description}</p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-xs text-slate-500 font-medium">
                    {grp.memberIds.length} thành viên • {grp.postsCount} bài viết
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleJoinGroup(grp.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        isMember
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                      }`}
                    >
                      {isMember ? 'Đã tham gia' : 'Tham gia'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectGroup(grp.id)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/70 text-xs font-bold transition-colors"
                    >
                      Mở nhóm
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Group Modal */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Tạo Nhóm thảo luận mới"
        subtitle="Thiết lập không gian kết nối cho phòng ban, dự án hoặc câu lạc bộ"
      >
        <form onSubmit={handleCreate} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên nhóm *</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="VD: Hội Bóng đá 1FC Hà Nội"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Mô tả nhóm</label>
            <textarea
              rows={3}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Mục đích hoạt động của nhóm..."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phân loại</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as DiscussionGroup['category'])}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="department">Phòng ban</option>
                <option value="project">Dự án</option>
                <option value="club">Câu lạc bộ / Sở thích</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Quyền riêng tư</label>
              <select
                value={newPrivacy}
                onChange={(e) => setNewPrivacy(e.target.value as 'public' | 'private')}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="public">Công khai (Mọi nhân viên)</option>
                <option value="private">Riêng tư (Theo thành viên)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors"
            >
              Khởi tạo nhóm
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
