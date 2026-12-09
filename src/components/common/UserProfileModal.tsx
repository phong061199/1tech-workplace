import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  Camera,
  Check,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Trash2,
  UserCheck,
  Video,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from './Avatar';
import { Modal } from './Modal';

const AVATAR_SWATCHES = ['#2563EB', '#16A34A', '#0D9488', '#EA580C', '#7C3AED', '#DB2777', '#0284C7', '#334155'];

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = reject;
      img.src = String(reader.result || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const UserProfileModal: React.FC = () => {
  const {
    profileEmployeeId,
    setProfileEmployeeId,
    employees,
    currentUser,
    posts,
    canAccessModule,
    openDirectChatWithUser,
    startDirectCallWithUser,
    updateMyProfile,
    showToast,
  } = useApp();

  const targetEmp = useMemo(
    () => employees.find((e) => e.id === profileEmployeeId) || null,
    [employees, profileEmployeeId]
  );

  const isMe = targetEmp?.id === currentUser.id;

  const [nameDraft, setNameDraft] = useState('');
  const [phoneDraft, setPhoneDraft] = useState('');
  const [bioDraft, setBioDraft] = useState('');
  const [avatarUrlDraft, setAvatarUrlDraft] = useState<string | undefined>(undefined);
  const [avatarColorDraft, setAvatarColorDraft] = useState('#2563EB');

  useEffect(() => {
    if (!targetEmp) return;
    setNameDraft(targetEmp.name);
    setPhoneDraft(targetEmp.phone || '');
    setBioDraft(targetEmp.bio || '');
    setAvatarUrlDraft(targetEmp.avatarUrl);
    setAvatarColorDraft(targetEmp.avatarColor || '#2563EB');
  }, [targetEmp?.id]);

  const userPosts = useMemo(() => {
    if (!targetEmp) return [];
    return posts.filter((p) => p.authorId === targetEmp.id).slice(0, 4);
  }, [posts, targetEmp]);

  if (!targetEmp) return null;

  const previewEmployee = isMe
    ? {
        ...targetEmp,
        name: nameDraft || targetEmp.name,
        avatarUrl: avatarUrlDraft,
        avatarColor: avatarColorDraft,
      }
    : targetEmp;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP...).');
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setAvatarUrlDraft(dataUrl);
      updateMyProfile({ avatarUrl: dataUrl });
    } catch {
      showToast('Không thể đọc tệp ảnh đại diện.');
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMe) return;
    updateMyProfile({
      name: nameDraft.trim() || targetEmp.name,
      phone: phoneDraft.trim(),
      bio: bioDraft.trim(),
      avatarUrl: avatarUrlDraft,
      avatarColor: avatarColorDraft,
    });
    setProfileEmployeeId(null);
  };

  return (
    <Modal
      open={Boolean(targetEmp)}
      onClose={() => setProfileEmployeeId(null)}
      title={isMe ? 'Trang cá nhân & Cập nhật Avatar' : `Trang cá nhân — ${targetEmp.name}`}
      subtitle={`${targetEmp.code} • ${targetEmp.department}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="divide-y divide-slate-100">
        {/* Profile Hero Header */}
        <div className="p-6 space-y-5">
          <div className="h-24 rounded-2xl bg-gradient-to-r from-blue-600 via-teal-600 to-emerald-500 relative overflow-hidden">
            <div className="absolute right-4 bottom-3 px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-xs text-white text-[11px] font-bold">
              {targetEmp.branch}
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 -mt-12 px-2 relative z-10">
            <div className="flex items-end gap-4">
              <div className="relative">
                <Avatar employee={previewEmployee} size="xl" />
                {isMe && (
                  <label
                    className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-md cursor-pointer ring-2 ring-white"
                    title="Tải ảnh đại diện mới"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                  </label>
                )}
              </div>
              <div className="pb-1">
                <h3 className="text-lg font-extrabold text-slate-900">{previewEmployee.name}</h3>
                <p className="text-xs font-semibold text-blue-600">
                  {targetEmp.role} • @{targetEmp.handle}
                </p>
              </div>
            </div>

            {!isMe && canAccessModule('chat') && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const id = targetEmp.id;
                    setProfileEmployeeId(null);
                    openDirectChatWithUser(id, true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs"
                >
                  <MessageCircle className="w-4 h-4" />
                  Nhắn tin 1Chat
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = targetEmp.id;
                    setProfileEmployeeId(null);
                    startDirectCallWithUser(id, 'audio');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                >
                  <Phone className="w-4 h-4" />
                  Gọi thoại
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = targetEmp.id;
                    setProfileEmployeeId(null);
                    startDirectCallWithUser(id, 'video');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs"
                >
                  <Video className="w-4 h-4" />
                  Video
                </button>
              </div>
            )}
          </div>

          {/* Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs">
            <div className="flex items-center gap-2 text-slate-700">
              <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                Phòng ban: <strong className="text-slate-900">{targetEmp.department}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <Mail className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate">
                Email: <strong className="text-slate-900">{targetEmp.email}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <MapPin className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Chi nhánh: <strong className="text-slate-900">{targetEmp.branch}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <Award className="w-4 h-4 text-purple-600 shrink-0" />
              <span>
                Thâm niên {targetEmp.yearsOfService} năm • <strong className="text-amber-600">{targetEmp.kudosPoints} Kudos</strong>
              </span>
            </div>
          </div>

          {isMe ? (
            <form onSubmit={handleSaveProfile} className="space-y-4 pt-1">
              <div className="p-4 rounded-2xl border border-blue-100 bg-blue-50/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">Ảnh đại diện (Avatar)</div>
                    <div className="text-[11px] text-slate-500">
                      Tải ảnh từ máy tính để cập nhật trên Bảng tin, 1Chat & Cuộc gọi
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer">
                      <Camera className="w-3.5 h-3.5" />
                      Chọn ảnh Avatar
                      <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                    </label>
                    {avatarUrlDraft && (
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarUrlDraft(undefined);
                          updateMyProfile({ avatarUrl: '' });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Xóa ảnh
                      </button>
                    )}
                  </div>
                </div>

                {!avatarUrlDraft && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] font-bold text-slate-600">Màu nền Avatar chữ cái:</span>
                    {AVATAR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setAvatarColorDraft(c)}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-white ring-2 ring-white shadow-2xs"
                        style={{ backgroundColor: c }}
                        aria-label={`Chọn màu ${c}`}
                      >
                        {avatarColorDraft === c && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Họ và tên hiển thị</label>
                  <input
                    type="text"
                    required
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Số điện thoại liên hệ</label>
                  <input
                    type="text"
                    value={phoneDraft}
                    onChange={(e) => setPhoneDraft(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Giới thiệu bản thân / Trạng thái công việc</label>
                <textarea
                  rows={2}
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  placeholder="VD: Phụ trách triển khai sản phẩm & hỗ trợ kỹ thuật nội bộ..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setProfileEmployeeId(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  <UserCheck className="w-4 h-4" />
                  Lưu Trang cá nhân
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-700">
                <span className="font-bold text-slate-900">Giới thiệu: </span>
                {targetEmp.bio || `${targetEmp.role} tại ${targetEmp.department}. Sẵn sàng trao đổi công việc trên 1Chat.`}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Briefcase className="w-4 h-4 text-slate-400" />
                <span>Điện thoại: <strong className="text-slate-900">{targetEmp.phone}</strong></span>
              </div>
            </div>
          )}
        </div>

        {/* User's Recent Posts */}
        {userPosts.length > 0 && (
          <div className="p-6 bg-slate-50/50 space-y-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Hoạt động gần đây trên Mạng nội bộ
            </div>
            {userPosts.map((p) => (
              <div key={p.id} className="p-3 rounded-xl bg-white border border-slate-200 text-xs space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-bold text-blue-700">{p.scope}</span>
                  <span>{p.createdAt}</span>
                </div>
                {p.title && <div className="font-bold text-slate-900">{p.title}</div>}
                <p className="text-slate-600 line-clamp-2">{p.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
