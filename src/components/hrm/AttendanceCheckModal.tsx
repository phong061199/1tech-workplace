import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AttendanceRecord, Employee } from '../../types';
import { formatDateVi, formatMonthVi, getLocalDateStr } from '../../utils/dateUtils';
import { AttendanceEvaluation, evaluateAttendanceRecord } from '../../utils/payroll';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';

interface AttendanceCheckModalProps {
  open: boolean;
  onClose: () => void;
  employee: Employee | null;
  period: string; // YYYY-MM
  canEdit: boolean;
}

export const AttendanceCheckModal: React.FC<AttendanceCheckModalProps> = ({
  open,
  onClose,
  employee,
  period,
  canEdit,
}) => {
  const {
    attendance,
    payrollConfig,
    attendanceLocationConfig,
    updateAttendanceRecord,
    addManualAttendanceRecord,
  } = useApp();

  const radiusLimit = attendanceLocationConfig?.radiusMeters ?? 2;

  const evaluations = useMemo<AttendanceEvaluation[]>(() => {
    if (!employee) return [];
    return attendance
      .filter((a) => a.employeeId === employee.id && a.date.startsWith(period))
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((rec) => evaluateAttendanceRecord(rec, payrollConfig, radiusLimit));
  }, [attendance, employee, period, payrollConfig, radiusLimit]);

  const [editingRecId, setEditingRecId] = useState<string | null>(null);
  const [editCheckIn, setEditCheckIn] = useState('08:00');
  const [editCheckOut, setEditCheckOut] = useState('17:30');
  const [editStatus, setEditStatus] = useState<AttendanceRecord['status']>('on_time');
  const [editCreditMode, setEditCreditMode] = useState<'auto' | '1' | '0.5' | '0'>('auto');
  const [editVerified, setEditVerified] = useState(true);
  const [editNote, setEditNote] = useState('');

  // Quick manual supplement form
  const [showAddForm, setShowAddForm] = useState(false);
  const defaultNewDate = getLocalDateStr().startsWith(period) ? getLocalDateStr() : `${period}-11`;
  const [addDate, setAddDate] = useState(defaultNewDate);
  const [addCheckIn, setAddCheckIn] = useState('08:15');
  const [addCheckOut, setAddCheckOut] = useState('17:30');
  const [addStatus, setAddStatus] = useState<AttendanceRecord['status']>('on_time');
  const [addNote, setAddNote] = useState('HR xác nhận bổ sung chấm công hợp lệ');

  const startEditRow = (ev: AttendanceEvaluation) => {
    const r = ev.record;
    setEditingRecId(r.id);
    setEditCheckIn(r.checkIn || '08:00');
    setEditCheckOut(r.checkOut || '17:30');
    setEditStatus(r.status);
    setEditCreditMode(
      r.dayCreditOverride === undefined ? 'auto' : (String(r.dayCreditOverride) as '1' | '0.5' | '0')
    );
    setEditVerified(r.hrVerified ?? true);
    setEditNote(r.hrNote || '');
  };

  const handleSaveRow = (recId: string) => {
    updateAttendanceRecord(recId, {
      checkIn: editStatus === 'leave' ? undefined : editCheckIn.trim() || undefined,
      checkOut: editStatus === 'leave' ? undefined : editCheckOut.trim() || undefined,
      status: editStatus,
      dayCreditOverride: editCreditMode === 'auto' ? undefined : Number(editCreditMode),
      hrVerified: editVerified,
      hrNote: editNote.trim() || undefined,
    });
    setEditingRecId(null);
  };

  const handleQuickVerify = (ev: AttendanceEvaluation, credit: number, noteText: string) => {
    updateAttendanceRecord(ev.record.id, {
      dayCreditOverride: credit,
      hrVerified: true,
      hrNote: noteText,
    });
  };

  const handleCreateManualRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !addDate) return;
    addManualAttendanceRecord({
      employeeId: employee.id,
      date: addDate,
      checkIn: addStatus === 'leave' ? undefined : addCheckIn,
      checkOut: addStatus === 'leave' ? undefined : addCheckOut,
      method: 'GPS',
      location:
        addStatus === 'leave'
          ? 'Nghỉ phép có lương (HR xác nhận)'
          : `${employee.branch} (HR bổ sung công)`,
      status: addStatus,
      hrVerified: true,
      hrNote: addNote.trim() || 'HR bổ sung dữ liệu chấm công',
      notes: addNote.trim() || 'HR bổ sung dữ liệu chấm công',
    });
    setShowAddForm(false);
  };

  if (!employee) return null;

  const totalDayCredit =
    Math.round(evaluations.reduce((s, e) => s + e.effectiveDayCredit, 0) * 10) / 10;
  const totalHours = Math.round(evaluations.reduce((s, e) => s + e.workedHours, 0) * 10) / 10;
  const issueCount = evaluations.filter((e) => e.hasPendingIssue).length;

  return (
    <Modal
      open={open}
      onClose={() => {
        setEditingRecId(null);
        setShowAddForm(false);
        onClose();
      }}
      title={`Đối soát Chấm công Web — ${formatMonthVi(period)}`}
      subtitle={`${employee.code} • ${employee.name} • ${employee.department} • ${employee.branch}`}
      maxWidthClass="max-w-4xl"
    >
      <div className="p-5 sm:p-6 space-y-4 text-xs">
        {/* Employee Summary Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
          <div className="flex items-center gap-3">
            <Avatar employee={employee} size="md" />
            <div>
              <div className="text-sm font-extrabold text-slate-900">{employee.name}</div>
              <div className="text-[11px] text-slate-500">
                {employee.role} • Bán kính GPS quy định: ≤ {radiusLimit}m
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-center">
              <div className="text-[10px] text-slate-400">Số bản ghi web</div>
              <div className="font-extrabold text-slate-900">{evaluations.length} ngày</div>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-center">
              <div className="text-[10px] text-slate-400">Tổng giờ làm</div>
              <div className="font-extrabold text-blue-700">{totalHours} giờ</div>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
              <div className="text-[10px] text-emerald-700">Công tính lương</div>
              <div className="font-extrabold text-emerald-800">{totalDayCredit} công</div>
            </div>
            {issueCount > 0 && (
              <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-center">
                <div className="text-[10px] text-amber-700">Cần HR check</div>
                <div className="font-extrabold text-amber-800">{issueCount} lỗi</div>
              </div>
            )}
          </div>
        </div>

        {/* HR Action Bar */}
        {!canEdit && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-50/70 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
            <Lock className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              Đang ở chế độ <strong>Chỉ xem</strong> (kỳ lương {formatMonthVi(period)} đã được khóa hoặc tài khoản không có quyền chỉnh sửa công).
            </span>
          </div>
        )}
        {canEdit && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Kiểm tra giờ vào/ra, khoảng cách GPS và chốt số công hợp lệ đồng bộ trực tiếp sang Bảng lương.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-2xs transition-colors"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              {showAddForm ? 'Đóng form bổ sung' : '+ Bổ sung chấm công / Phép'}
            </button>
          </div>
        )}

        {/* Quick Add Attendance Form */}
        {canEdit && showAddForm && (
          <form
            onSubmit={handleCreateManualRecord}
            className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-3"
          >
            <div className="font-extrabold text-blue-900 flex items-center gap-1.5">
              <CalendarPlus className="w-4 h-4" />
              Bổ sung bản ghi chấm công / Nghỉ phép có lương ({employee.name})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Ngày</label>
                <input
                  type="date"
                  required
                  value={addDate}
                  onChange={(e) => setAddDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Loại công</label>
                <select
                  value={addStatus}
                  onChange={(e) => setAddStatus(e.target.value as AttendanceRecord['status'])}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  <option value="on_time">Làm tại VP (Đúng giờ)</option>
                  <option value="late">Đi muộn</option>
                  <option value="remote">Làm từ xa (Remote)</option>
                  <option value="leave">Nghỉ phép có lương</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Giờ vào</label>
                <input
                  type="time"
                  disabled={addStatus === 'leave'}
                  value={addCheckIn}
                  onChange={(e) => setAddCheckIn(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Giờ ra</label>
                <input
                  type="time"
                  disabled={addStatus === 'leave'}
                  value={addCheckOut}
                  onChange={(e) => setAddCheckOut(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono disabled:bg-slate-100"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={addNote}
                onChange={(e) => setAddNote(e.target.value)}
                placeholder="Lý do / Ghi chú đối soát HR..."
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                Lưu vào SQLite
              </button>
            </div>
          </form>
        )}

        {/* Attendance Records Table */}
        {evaluations.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 text-center space-y-2">
            <Clock className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="font-bold text-slate-700">
              Chưa có bản ghi chấm công nào của {employee.name} trong {formatMonthVi(period)}.
            </div>
            <p className="text-[11px] text-slate-500">
              Nhân viên có thể tự chấm công GPS tại tab &quot;Chấm công &amp; Phép&quot;, hoặc Nhân sự bấm &quot;+ Bổ sung chấm công / Phép&quot; ở trên.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                  <th className="py-2.5 px-3">Ngày</th>
                  <th className="py-2.5 px-3">Vào / Ra</th>
                  <th className="py-2.5 px-3">GPS &amp; Hình thức</th>
                  <th className="py-2.5 px-3">Giờ làm</th>
                  <th className="py-2.5 px-3">Cảnh báo kiểm tra</th>
                  <th className="py-2.5 px-3">Công chốt</th>
                  {canEdit && <th className="py-2.5 px-3 text-right">Thao tác HR</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {evaluations.map((ev) => {
                  const r = ev.record;
                  const isEditing = editingRecId === r.id;

                  return (
                    <React.Fragment key={r.id}>
                      <tr className={ev.hasPendingIssue ? 'bg-amber-50/50' : 'hover:bg-slate-50/70'}>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                          {formatDateVi(r.date)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {r.status === 'leave' ? (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[11px]">
                              Nghỉ phép
                            </span>
                          ) : (
                            <div className="font-mono">
                              <span className="font-bold text-slate-900">{r.checkIn || '--:--'}</span>
                              <span className="text-slate-400 mx-1">→</span>
                              <span className={r.checkOut ? 'font-bold text-slate-700' : 'text-rose-600 font-bold'}>
                                {r.checkOut || 'Chưa ra'}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1 font-semibold text-slate-700">
                            <MapPin className="w-3 h-3 text-blue-600 shrink-0" />
                            <span>{r.method}</span>
                            {r.checkInDistance !== undefined && (
                              <span className="font-mono text-[10px] text-slate-500">
                                ({r.checkInDistance}m)
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate max-w-[180px]" title={r.location}>
                            {r.location}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-700 whitespace-nowrap">
                          {ev.workedHours}h
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {ev.issueTags.length === 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                <Check className="w-2.5 h-2.5" /> Hợp lệ
                              </span>
                            ) : (
                              ev.issueTags.map((tag, i) => (
                                <span
                                  key={i}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    tag.includes('Vượt') || tag.includes('<=')
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                  {tag}
                                </span>
                              ))
                            )}
                            {r.hrVerified && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold border border-blue-200">
                                <CheckCircle2 className="w-2.5 h-2.5" /> HR đã duyệt
                              </span>
                            )}
                          </div>
                          {r.hrNote && (
                            <div className="text-[10px] text-slate-500 mt-0.5 italic">Ghi chú: {r.hrNote}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full font-extrabold ${
                              ev.effectiveDayCredit >= 1
                                ? 'bg-emerald-100 text-emerald-800'
                                : ev.effectiveDayCredit > 0
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {ev.effectiveDayCredit} công
                          </span>
                          {r.dayCreditOverride !== undefined && (
                            <div className="text-[10px] text-blue-600 font-semibold mt-0.5">Chốt tay HR</div>
                          )}
                        </td>
                        {canEdit && (
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {!r.hrVerified && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleQuickVerify(
                                      ev,
                                      1,
                                      'HR xác nhận đủ 1.0 công hợp lệ'
                                    )
                                  }
                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px]"
                                  title="Duyệt nhanh 1.0 công"
                                >
                                  Duyệt 1 công
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => (isEditing ? setEditingRecId(null) : startEditRow(ev))}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-[11px]"
                              >
                                <Sliders className="w-3 h-3" />
                                {isEditing ? 'Đóng' : 'Sửa'}
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>

                      {canEdit && isEditing && (
                        <tr className="bg-blue-50/50">
                          <td colSpan={7} className="p-3 border-t border-blue-100">
                            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-1">Trạng thái</label>
                                <select
                                  value={editStatus}
                                  onChange={(e) => setEditStatus(e.target.value as AttendanceRecord['status'])}
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                                >
                                  <option value="on_time">Đúng giờ</option>
                                  <option value="late">Đi muộn</option>
                                  <option value="remote">Từ xa</option>
                                  <option value="leave">Nghỉ phép</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-1">Giờ vào</label>
                                <input
                                  type="time"
                                  disabled={editStatus === 'leave'}
                                  value={editCheckIn}
                                  onChange={(e) => setEditCheckIn(e.target.value)}
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-1">Giờ ra</label>
                                <input
                                  type="time"
                                  disabled={editStatus === 'leave'}
                                  value={editCheckOut}
                                  onChange={(e) => setEditCheckOut(e.target.value)}
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-1">Chốt công ngày</label>
                                <select
                                  value={editCreditMode}
                                  onChange={(e) => setEditCreditMode(e.target.value as 'auto' | '1' | '0.5' | '0')}
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-bold"
                                >
                                  <option value="auto">Tự động ({ev.autoDayCredit})</option>
                                  <option value="1">1.0 công</option>
                                  <option value="0.5">0.5 công</option>
                                  <option value="0">0 công (Không tính)</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-1">Ghi chú HR</label>
                                <input
                                  type="text"
                                  value={editNote}
                                  onChange={(e) => setEditNote(e.target.value)}
                                  placeholder="Ghi chú kiểm tra..."
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white"
                                />
                              </div>
                              <div className="flex items-center gap-1.5 justify-end">
                                <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 mr-1">
                                  <input
                                    type="checkbox"
                                    checked={editVerified}
                                    onChange={(e) => setEditVerified(e.target.checked)}
                                  />
                                  Duyệt
                                </label>
                                <button
                                  type="button"
                                  onClick={() => handleSaveRow(r.id)}
                                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
                                >
                                  Lưu
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );
};
