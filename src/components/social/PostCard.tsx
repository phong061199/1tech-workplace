import React, { useState } from 'react';
import {
  Award,
  Bookmark,
  Briefcase,
  Cake,
  CheckCircle2,
  Clapperboard,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Globe,
  Heart,
  Laugh,
  Lock,
  Megaphone,
  MessageSquare,
  MoreHorizontal,
  Pin,
  Send,
  Share2,
  Sparkles,
  ThumbsUp,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AttachmentFile, Employee, ReactionType, SocialPost } from '../../types';
import { resolveMediaUrl } from '../../utils/apiClient';
import { Avatar } from '../common/Avatar';
import { FormattedContent } from '../common/FormattedContent';
import { Modal } from '../common/Modal';

interface PostCardProps {
  post: SocialPost;
  onHashtagClick: (tag: string) => void;
  onSelectEmployee: (emp: Employee) => void;
  onCreateTaskFromPost: (post: SocialPost) => void;
}

const REACTION_META: { type: ReactionType; label: string; color: string; bg: string; icon: React.FC<{ className?: string }> }[] = [
  { type: 'like', label: 'Thích', color: 'text-sky-700', bg: 'bg-sky-50', icon: ThumbsUp },
  { type: 'love', label: 'Yêu thích', color: 'text-rose-600', bg: 'bg-rose-50', icon: Heart },
  { type: 'clap', label: 'Vỗ tay', color: 'text-teal-700', bg: 'bg-teal-50', icon: Sparkles },
  { type: 'haha', label: 'Haha', color: 'text-amber-700', bg: 'bg-amber-50', icon: Laugh },
  { type: 'wow', label: 'Ấn tượng', color: 'text-indigo-700', bg: 'bg-indigo-50', icon: Trophy },
];

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onHashtagClick,
  onSelectEmployee,
  onCreateTaskFromPost,
}) => {
  const {
    currentUser,
    employees,
    getEmployee,
    toggleReaction,
    addComment,
    toggleBookmark,
    togglePinPost,
    confirmReadPost,
    votePoll,
    sharePost,
    deletePost,
  } = useApp();

  const author = getEmployee(post.authorId);
  const [showReactionTray, setShowReactionTray] = useState(false);
  const [showComments, setShowComments] = useState(post.comments.length > 0);
  const [commentText, setCommentText] = useState('');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<AttachmentFile | null>(null);
  const [showReadersModal, setShowReadersModal] = useState(false);

  const totalReactions = Object.values(post.reactions).reduce((acc, arr) => acc + arr.length, 0);
  const myReaction = REACTION_META.find((r) => post.reactions[r.type].includes(currentUser.id));
  const isBookmarked = post.bookmarkedBy.includes(currentUser.id);
  const hasConfirmedRead = post.readConfirmedBy?.includes(currentUser.id);

  const totalComments =
    post.comments.length + post.comments.reduce((acc, c) => acc + (c.replies?.length || 0), 0);

  const totalPollVotes = post.poll
    ? new Set(post.poll.options.flatMap((o) => o.voterIds)).size
    : 0;

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    addComment(post.id, commentText.trim());
    setCommentText('');
    setShowComments(true);
  };

  const handleReplySubmit = (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    addComment(post.id, replyText.trim(), parentId);
    setReplyText('');
    setReplyingToId(null);
  };

  const quickCelebrate = () => {
    const target = post.celebrationUserId ? getEmployee(post.celebrationUserId) : author;
    addComment(
      post.id,
      `Chúc mừng ${target ? `@${target.handle}` : 'đồng nghiệp'} thật nhiều sức khỏe, niềm vui và thành công rực rỡ!`
    );
    setShowComments(true);
  };

  return (
    <>
      <article
        className={`bg-white rounded-2xl border shadow-xs transition-shadow hover:shadow-sm ${
          post.isOfficial
            ? 'border-indigo-100 ring-1 ring-indigo-50/70'
            : post.pinned
            ? 'border-amber-100/90'
            : 'border-slate-200/80'
        }`}
      >
        {/* Official Announcement or Pinned Banner */}
        {(post.isOfficial || post.pinned || post.category === 'celebration' || post.category === 'kudos') && (
          <div
            className={`px-4 py-2.5 rounded-t-2xl flex flex-wrap items-center justify-between gap-2 text-xs font-bold border-b ${
              post.isOfficial
                ? 'bg-gradient-to-r from-sky-50/90 via-indigo-50/60 to-purple-50/50 text-indigo-950 border-indigo-100/80'
                : post.category === 'kudos'
                ? 'bg-gradient-to-r from-amber-50/80 to-orange-50/60 text-amber-900 border-amber-100/80'
                : post.category === 'celebration'
                ? 'bg-gradient-to-r from-rose-50/80 to-pink-50/60 text-rose-900 border-rose-100/80'
                : 'bg-amber-50/60 text-amber-900 border-amber-100/80'
            }`}
          >
            <div className="flex items-center gap-1.5">
              {post.isOfficial && (
                <div className="flex items-center gap-2 text-indigo-900">
                  <span className="w-6 h-6 rounded-lg bg-indigo-100/90 text-indigo-700 flex items-center justify-center shrink-0 border border-indigo-200/50">
                    <Megaphone className="w-3.5 h-3.5" />
                  </span>
                  <span className="font-extrabold tracking-tight">THÔNG BÁO CHÍNH THỨC TỪ BAN LÃNH ĐẠO / HR</span>
                </div>
              )}
              {!post.isOfficial && post.category === 'kudos' && (
                <>
                  <Award className="w-4 h-4 text-amber-600" />
                  <span>VINH DANH & KHEN THƯỞNG NỘI BỘ</span>
                </>
              )}
              {!post.isOfficial && post.category === 'celebration' && (
                <>
                  <Cake className="w-4 h-4 text-rose-500" />
                  <span>CHÚC MỪNG SINH NHẬT & KỶ NIỆM THÂM NIÊN</span>
                </>
              )}
              {!post.isOfficial && post.category === 'general' && post.pinned && (
                <>
                  <Pin className="w-3.5 h-3.5" />
                  <span>BÀI VIẾT ĐƯỢC GHIM</span>
                </>
              )}
            </div>

            {post.pinned && (
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                post.isOfficial
                  ? 'bg-white/90 text-indigo-700 border-indigo-200/60 shadow-2xs'
                  : 'bg-white/90 text-slate-600 border-slate-200/60 shadow-2xs'
              }`}>
                <Pin className="w-3 h-3 text-amber-500" /> Đã ghim
              </span>
            )}
          </div>
        )}

        {/* Header */}
        <div className="p-4 pb-3 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <button type="button" onClick={() => author && onSelectEmployee(author)} className="shrink-0">
              <Avatar employee={author} size="md" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => author && onSelectEmployee(author)}
                  className="text-sm font-bold text-slate-900 hover:text-blue-600 transition-colors"
                >
                  {author?.name || 'Thành viên 1Tech'}
                </button>
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs font-medium text-slate-500 truncate">{author?.role}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-slate-400">
                <span>{post.createdAt}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                  {post.groupId ? <Users className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                  {post.scope}
                </span>
              </div>
            </div>
          </div>

          {/* Actions menu */}
          <div className="relative flex items-center gap-1">
            <button
              type="button"
              onClick={() => toggleBookmark(post.id)}
              className={`p-1.5 rounded-lg transition-colors ${
                isBookmarked ? 'text-amber-500 bg-amber-50' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
              }`}
              title={isBookmarked ? 'Bỏ lưu bài viết' : 'Lưu bài viết'}
              aria-label="Lưu bài viết"
            >
              <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
            </button>

            <button
              type="button"
              onClick={() => setShowMenu(!showMenu)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              aria-label="Tùy chọn bài viết"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {showMenu && (
              <div className="absolute right-0 top-9 w-56 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-20">
                <button
                  type="button"
                  onClick={() => {
                    onCreateTaskFromPost(post);
                    setShowMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                >
                  <Briefcase className="w-4 h-4 text-blue-600" />
                  Giao việc trên 1Work từ bài viết
                </button>
                <button
                  type="button"
                  onClick={() => {
                    togglePinPost(post.id);
                    setShowMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Pin className="w-4 h-4 text-amber-500" />
                  {post.pinned ? 'Bỏ ghim bài viết' : 'Ghim lên đầu Bảng tin'}
                </button>
                {(post.authorId === currentUser.id ||
                  currentUser.role.toLowerCase().includes('admin') ||
                  currentUser.isLeadership) && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      setShowDeleteModal(true);
                    }}
                    className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 border-t border-slate-100 transition-colors"
                  >
                    <Trash2 className="w-4 h-4 text-rose-500" />
                    {post.authorId === currentUser.id ? 'Xóa bài viết của tôi' : 'Xóa bài viết (Quyền Quản trị)'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Post Title & Content */}
        <div className="px-4 pb-3 space-y-2.5">
          {post.title && <h4 className="text-[15px] font-bold text-slate-900 leading-snug">{post.title}</h4>}

          <FormattedContent
            text={post.content}
            employees={employees}
            onHashtagClick={onHashtagClick}
            onMentionClick={onSelectEmployee}
          />

          {/* Explicit Hashtag pills if not already clicked */}
          {post.hashtags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {post.hashtags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onHashtagClick(tag)}
                  className="px-2.5 py-0.5 rounded-full bg-teal-50/80 text-teal-800 hover:bg-teal-100/80 border border-teal-200/60 text-xs font-semibold transition-colors"
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}

          {/* Kudos Recipient Card */}
          {post.category === 'kudos' && post.kudosRecipientIds && post.kudosRecipientIds.length > 0 && (
            <div className="mt-2 p-3.5 rounded-xl bg-gradient-to-r from-amber-50/60 via-orange-50/40 to-yellow-50/40 border border-amber-100/90 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 border border-amber-200/60 flex items-center justify-center shadow-2xs">
                  <Trophy className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-amber-900">{post.kudosBadge || 'Vinh danh xuất sắc'}</div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    {post.kudosRecipientIds.map((id) => {
                      const rec = getEmployee(id);
                      if (!rec) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelectEmployee(rec)}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/90 border border-amber-200/70 text-xs font-semibold text-slate-800 hover:border-amber-300 shadow-2xs"
                        >
                          <Avatar employee={rec} size="xs" showStatus={false} />
                          {rec.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              {post.kudosPointsAwarded && (
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200/70 text-xs font-extrabold shadow-2xs">
                  +{post.kudosPointsAwarded} Kudos
                </span>
              )}
            </div>
          )}

          {/* Birthday quick celebration button */}
          {post.category === 'celebration' && (
            <div className="pt-1">
              <button
                type="button"
                onClick={quickCelebrate}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50/90 hover:bg-rose-100/80 text-rose-700 border border-rose-200/70 text-xs font-bold transition-colors"
              >
                <Cake className="w-3.5 h-3.5" />
                Gửi lời chúc mừng ngay
              </button>
            </div>
          )}

          {/* Poll Interactive Widget */}
          {post.poll && (
            <div className="mt-2 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h5 className="text-sm font-bold text-slate-900">{post.poll.question}</h5>
                <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-500">
                  Hạn: {post.poll.expiresAt}
                </span>
              </div>
              <div className="space-y-2">
                {post.poll.options.map((opt) => {
                  const voted = opt.voterIds.includes(currentUser.id);
                  const pct = totalPollVotes > 0 ? Math.round((opt.voterIds.length / totalPollVotes) * 100) : 0;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => votePoll(post.id, opt.id)}
                      className={`relative w-full text-left rounded-xl border p-3 overflow-hidden transition-all ${
                        voted
                          ? 'border-emerald-500 bg-white ring-1 ring-emerald-200'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                          voted ? 'bg-emerald-100/70' : 'bg-slate-100/80'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                      <div className="relative flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2 font-semibold text-slate-800">
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              voted ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 bg-white'
                            }`}
                          >
                            {voted && <CheckCircle2 className="w-3 h-3" />}
                          </span>
                          <span>{opt.text}</span>
                        </div>
                        <span className="font-bold text-slate-700 shrink-0">
                          {pct}% ({opt.voterIds.length})
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {totalPollVotes} nhân sự đã bình chọn •{' '}
                  {post.poll.allowMultiple ? 'Cho phép chọn nhiều' : 'Chọn 1 phương án'}
                </span>
                {post.poll.anonymous && (
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Ẩn danh
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Video Player */}
          {post.videoUrl && (
            <div className="rounded-xl overflow-hidden bg-black/95 border border-slate-200 mt-2">
              <video
                src={resolveMediaUrl(post.videoUrl)}
                controls
                playsInline
                className="w-full max-h-[480px] object-contain rounded-xl"
              />
              {post.videoTitle && (
                <div className="p-2.5 bg-slate-900/90 text-white text-xs font-semibold flex items-center justify-between">
                  <span className="truncate">{post.videoTitle}</span>
                  <span className="text-[10px] text-slate-400 font-mono">Video 1Tech</span>
                </div>
              )}
            </div>
          )}

          {/* Media Images */}
          {post.images && post.images.length > 0 && (
            <div className={`grid gap-2 pt-1 ${post.images.length === 1 ? 'grid-cols-1' : post.images.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
              {post.images.map((img) => {
                const resolvedImgUrl = resolveMediaUrl(img.url);
                return resolvedImgUrl ? (
                  <div key={img.id} className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 group max-h-96">
                    <img
                      src={resolvedImgUrl}
                      alt={img.caption || img.title || 'Ảnh bài viết'}
                      className="w-full h-full max-h-96 object-cover rounded-xl hover:scale-[1.02] transition-transform duration-200 cursor-pointer"
                      onClick={() => window.open(resolvedImgUrl, '_blank')}
                      title="Bấm để xem ảnh gốc"
                    />
                    {img.caption && (
                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/75 to-transparent p-2 text-white text-xs">
                        {img.caption}
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    key={img.id}
                    className={`relative h-52 rounded-xl bg-gradient-to-br ${img.gradient || 'from-indigo-400 to-blue-500'} p-5 flex flex-col justify-between text-white overflow-hidden`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-xs text-[11px] font-semibold">
                        1Tech Media
                      </span>
                      <Clapperboard className="w-5 h-5 opacity-70" />
                    </div>
                    <div>
                      <div className="text-base font-bold">{img.title}</div>
                      {img.caption && <p className="text-xs text-white/90 mt-1">{img.caption}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Attachments */}
          {post.attachments && post.attachments.length > 0 && (
            <div className="space-y-2 pt-1">
              {post.attachments.map((att) => {
                const fileHref = resolveMediaUrl(att.url);
                return (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-300 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                        {att.type === 'xlsx' ? (
                          <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                        ) : (
                          <FileText className="w-5 h-5 text-blue-600" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 truncate">{att.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {att.type.toUpperCase()} • {att.size}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {fileHref && (
                        <a
                          href={fileHref}
                          download={att.name}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 hover:bg-blue-100 text-xs font-semibold text-blue-700 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Tải về
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(att)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-blue-50 hover:text-blue-700 text-xs font-semibold text-slate-700 shrink-0 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Xem nhanh
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Official Read Confirmation Bar */}
          {post.isOfficial && (
            <div className="mt-2 p-3 rounded-xl bg-sky-50/70 border border-sky-100/90 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowReadersModal(true)}
                className="text-xs text-sky-900 font-semibold hover:underline flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4 text-sky-700" />
                Đã xác nhận đọc: {post.readConfirmedBy?.length || 0}/{employees.length} nhân sự
              </button>
              <button
                type="button"
                onClick={() => confirmReadPost(post.id)}
                disabled={hasConfirmedRead}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  hasConfirmedRead
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/70 cursor-default'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs'
                }`}
              >
                {hasConfirmedRead ? '✓ Bạn đã xác nhận' : 'Xác nhận đã đọc'}
              </button>
            </div>
          )}
        </div>

        {/* Reaction & Comment Stats */}
        <div className="px-4 py-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            {totalReactions > 0 ? (
              <div className="flex items-center gap-1.5">
                <div className="flex -space-x-1">
                  {REACTION_META.filter((r) => post.reactions[r.type].length > 0).map((r) => {
                    const Icon = r.icon;
                    return (
                      <span
                        key={r.type}
                        className={`w-5 h-5 rounded-full ${r.bg} ${r.color} flex items-center justify-center ring-2 ring-white`}
                      >
                        <Icon className="w-3 h-3" />
                      </span>
                    );
                  })}
                </div>
                <span className="font-medium text-slate-600">{totalReactions} lượt tương tác</span>
              </div>
            ) : (
              <span>Hãy là người đầu tiên bày tỏ cảm xúc</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowComments(!showComments)}
              className="hover:underline font-medium"
            >
              {totalComments} bình luận
            </button>
            <span>{post.sharesCount} chia sẻ</span>
          </div>
        </div>

        {/* Action Buttons Bar */}
        <div className="px-2 py-1.5 border-t border-slate-100 grid grid-cols-3 gap-1 relative">
          <div
            className="relative"
            onMouseEnter={() => setShowReactionTray(true)}
            onMouseLeave={() => setShowReactionTray(false)}
          >
            <button
              type="button"
              onClick={() => toggleReaction(post.id, myReaction ? myReaction.type : 'like')}
              className={`w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-colors ${
                myReaction
                  ? `${myReaction.bg} ${myReaction.color}`
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {myReaction ? (
                <>
                  <myReaction.icon className="w-4 h-4" />
                  {myReaction.label}
                </>
              ) : (
                <>
                  <ThumbsUp className="w-4 h-4" />
                  Thích
                </>
              )}
            </button>

            {showReactionTray && (
              <div className="absolute bottom-full left-2 pb-1.5 z-20">
                <div className="flex items-center gap-1 p-1.5 rounded-full bg-white border border-slate-200 shadow-xl">
                  {REACTION_META.map((r) => {
                    const Icon = r.icon;
                    return (
                      <button
                        key={r.type}
                        type="button"
                        onClick={() => {
                          toggleReaction(post.id, r.type);
                          setShowReactionTray(false);
                        }}
                        title={r.label}
                        className={`p-2 rounded-full ${r.bg} ${r.color} hover:scale-125 transition-transform`}
                      >
                        <Icon className="w-4 h-4" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowComments(!showComments)}
            className="flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <MessageSquare className="w-4 h-4" />
            Bình luận
          </button>

          <button
            type="button"
            onClick={() => sharePost(post.id)}
            className="flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <Share2 className="w-4 h-4" />
            Chia sẻ
          </button>
        </div>

        {/* Comments Section */}
        {showComments && (
          <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-100 rounded-b-2xl space-y-3">
            {post.comments.map((cmt) => {
              const cAuthor = getEmployee(cmt.authorId);
              return (
                <div key={cmt.id} className="space-y-2">
                  <div className="flex items-start gap-2.5">
                    <Avatar employee={cAuthor} size="sm" showStatus={false} />
                    <div className="flex-1 min-w-0">
                      <div className="inline-block max-w-full rounded-2xl bg-white border border-slate-200/80 px-3.5 py-2 shadow-2xs">
                        <div className="text-xs font-bold text-slate-900">{cAuthor?.name}</div>
                        <FormattedContent
                          text={cmt.content}
                          employees={employees}
                          onHashtagClick={onHashtagClick}
                          onMentionClick={onSelectEmployee}
                        />
                      </div>
                      <div className="flex items-center gap-3 mt-1 px-2 text-[11px] text-slate-500 font-medium">
                        <span>{cmt.createdAt}</span>
                        <button
                          type="button"
                          onClick={() => setReplyingToId(replyingToId === cmt.id ? null : cmt.id)}
                          className="hover:text-blue-600 font-semibold"
                        >
                          Phản hồi
                        </button>
                      </div>

                      {/* Nested Replies */}
                      {cmt.replies?.map((rep) => {
                        const rAuthor = getEmployee(rep.authorId);
                        return (
                          <div key={rep.id} className="flex items-start gap-2 mt-2 pl-2 border-l-2 border-slate-200">
                            <Avatar employee={rAuthor} size="xs" showStatus={false} />
                            <div className="rounded-xl bg-white border border-slate-200/80 px-3 py-1.5 text-xs">
                              <span className="font-bold text-slate-900 mr-1.5">{rAuthor?.name}</span>
                              <FormattedContent
                                text={rep.content}
                                employees={employees}
                                onHashtagClick={onHashtagClick}
                                onMentionClick={onSelectEmployee}
                              />
                            </div>
                          </div>
                        );
                      })}

                      {replyingToId === cmt.id && (
                        <form onSubmit={(e) => handleReplySubmit(e, cmt.id)} className="mt-2 flex gap-2">
                          <input
                            type="text"
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder={`Phản hồi ${cAuthor?.name}...`}
                            className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
                          >
                            Gửi
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Add Comment Box */}
            <form onSubmit={handleCommentSubmit} className="flex items-center gap-2.5 pt-1">
              <Avatar employee={currentUser} size="sm" showStatus={false} />
              <div className="flex-1 flex items-center gap-2 bg-white border border-slate-200 rounded-full px-3.5 py-1.5 focus-within:border-blue-500">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Viết bình luận... (gõ @handle để nhắc đồng nghiệp)"
                  className="flex-1 text-xs bg-transparent outline-none text-slate-800 placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!commentText.trim()}
                  className="text-indigo-600 disabled:text-slate-300 hover:text-indigo-700 transition-colors"
                  aria-label="Gửi bình luận"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        )}
      </article>

      {/* Document Preview Modal */}
      <Modal
        open={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.name || 'Xem tài liệu'}
        subtitle={previewDoc ? `${previewDoc.type.toUpperCase()} • ${previewDoc.size}` : undefined}
      >
        <div className="p-6 space-y-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 leading-relaxed">
            <div className="font-bold text-slate-900 mb-1">Tóm tắt nội dung văn bản nội bộ:</div>
            <p>{previewDoc?.previewSummary || 'Tài liệu lưu trữ nội bộ bảo mật trên kho 1Tech Drive.'}</p>
          </div>
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-2">
            <span>Tài liệu được mã hóa & phân quyền nội bộ trên 1Tech.</span>
            {previewDoc?.url ? (
              <a
                href={resolveMediaUrl(previewDoc.url)}
                download={previewDoc.name}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Tải tệp xuống
              </a>
            ) : (
              <span className="font-bold">Bảo mật cấp Doanh nghiệp</span>
            )}
          </div>
        </div>
      </Modal>

      {/* Confirmed Readers Modal */}
      <Modal
        open={showReadersModal}
        onClose={() => setShowReadersModal(false)}
        title="Danh sách nhân sự đã xác nhận đọc thông báo"
        subtitle={`${post.readConfirmedBy?.length || 0} / ${employees.length} nhân sự đã xác nhận`}
      >
        <div className="p-4 divide-y divide-slate-100">
          {employees.map((emp) => {
            const read = post.readConfirmedBy?.includes(emp.id);
            return (
              <div key={emp.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar employee={emp} size="sm" />
                  <div>
                    <div className="text-xs font-bold text-slate-800">{emp.name}</div>
                    <div className="text-[11px] text-slate-500">{emp.department}</div>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    read ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {read ? 'Đã xác nhận' : 'Chưa xác nhận'}
                </span>
              </div>
            );
          })}
        </div>
      </Modal>

      {/* Confirm Delete Post Modal */}
      <Modal
        open={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Xác nhận xóa bài viết"
        subtitle="Hành động này sẽ gỡ bài viết vĩnh viễn khỏi Bảng tin Mạng nội bộ"
      >
        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-700 leading-relaxed">
            Bạn có chắc chắn muốn xóa bài viết này không? Bài viết và toàn bộ phản hồi, tệp đính kèm sẽ bị gỡ bỏ vĩnh viễn khỏi hệ thống.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowDeleteModal(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => {
                deletePost(post.id);
                setShowDeleteModal(false);
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Trash2 className="w-4 h-4" /> Xác nhận xóa bài viết
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};
