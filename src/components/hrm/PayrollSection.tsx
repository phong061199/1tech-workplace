import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  FileCheck2,
  Filter,
  Lock,
  Printer,
  Search,
  Settings2,
  Sliders,
  Unlock,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Employee, PayrollAdjustment } from '../../types';
import { formatMonthVi, getLocalMonthStr } from '../../utils/dateUtils';
import { exportPayrollToExcel } from '../../utils/exportExcel';
import { computeEmployeePayroll, EmployeePayrollSummary } from '../../utils/payroll';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';
import { AttendanceCheckModal } from './AttendanceCheckModal';

export const PayrollSection: React.FC = () => {
  const {
    currentUser,
    currentDeptPermission,
    employees,
    attendance,
    workflows,
    insuranceConfig,
    updateInsuranceConfig,
    payrollConfig,
    updatePayrollConfig,
    payrollAdjustments,
    upsertPayrollAdjustment,
    verifyAllPayrollPeriod,
    payrollPeriodLocks,
    isPayrollPeriodLocked,
    togglePayrollPeriodLock,
    attendanceLocationConfig,
    showToast,
  } = useApp();

  const currentMonth = getLocalMonthStr();
  const canManageAll = currentDeptPermission.canViewAllPayroll;
  const radiusLimit = attendanceLocationConfig?.radiusMeters ?? 2;

  const availablePeriods = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    attendance.forEach((a) => {
      if (a.date && /^\d{4}-\d{2}/.test(a.date)) {
        set.add(a.date.slice(0, 7));
      }
    });
    payrollAdjustments.forEach((p) => {
      if (p.period) set.add(p.period);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [attendance, payrollAdjustments, currentMonth]);

  // Mặc định chọn tháng hiện tại nếu có dữ liệu chấm công, ngược lại chọn tháng gần nhất có dữ liệu chấm công
  const [period, setPeriod] = useState<string>(() => {
    const hasCurrent = attendance.some((a) => a.date.startsWith(currentMonth));
    if (hasCurrent) return currentMonth;
    const latestAttMonth = attendance
      .map((a) => a.date.slice(0, 7))
      .filter((m) => /^\d{4}-\d{2}$/.test(m))
      .sort((a, b) => b.localeCompare(a))[0];
    return latestAttMonth || currentMonth;
  });

  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [onlyIssues, setOnlyIssues] = useState<boolean>(false);

  // Modals
  const [checkingEmp, setCheckingEmp] = useState<Employee | null>(null);
  const [payslipSummary, setPayslipSummary] = useState<EmployeePayrollSummary | null>(null);
  const [adjustingSummary, setAdjustingSummary] = useState<EmployeePayrollSummary | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showInsModal, setShowInsModal] = useState(false);

  // Adjustment modal local form state
  const [adjOtHours, setAdjOtHours] = useState<number>(0);
  const [adjBonus, setAdjBonus] = useState<number>(0);
  const [adjDeduction, setAdjDeduction] = useState<number>(0);
  const [adjPaidLeave, setAdjPaidLeave] = useState<number>(0);
  const [adjStatus, setAdjStatus] = useState<PayrollAdjustment['status']>('draft');
  const [adjNote, setAdjNote] = useState<string>('');

  const departments = useMemo(
    () => ['all', ...Array.from(new Set(employees.map((e) => e.department)))],
    [employees]
  );

  const visibleEmployees = useMemo(() => {
    const baseList = canManageAll ? employees : employees.filter((e) => e.id === currentUser.id);
    const q = searchTerm.trim().toLowerCase();
    return baseList.filter((e) => {
      if (deptFilter !== 'all' && e.department !== deptFilter) return false;
      if (q) {
        const hay = `${e.code} ${e.name} ${e.department} ${e.branch} ${e.role}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [canManageAll, employees, currentUser.id, deptFilter, searchTerm]);

  const adjustmentMap = useMemo(
    () => new Map(payrollAdjustments.filter((x) => x.period === period).map((x) => [x.employeeId, x])),
    [payrollAdjustments, period]
  );

  const currentPeriodLock = useMemo(
    () => payrollPeriodLocks.find((l) => l.period === period),
    [payrollPeriodLocks, period]
  );
  const periodLocked = isPayrollPeriodLocked(period);

  const summaries = useMemo(() => {
    const list = visibleEmployees.map((emp) =>
      computeEmployeePayroll(
        emp,
        period,
        attendance,
        workflows,
        insuranceConfig,
        payrollConfig,
        adjustmentMap.get(emp.id),
        radiusLimit,
        periodLocked
      )
    );
    if (onlyIssues) {
      return list.filter((s) => s.unverifiedIssueCount > 0 || s.attendanceDaysCount === 0 || s.lateCount > 0);
    }
    return list;
  }, [
    visibleEmployees,
    period,
    attendance,
    workflows,
    insuranceConfig,
    payrollConfig,
    adjustmentMap,
    radiusLimit,
    periodLocked,
    onlyIssues,
  ]);

  const totals = useMemo(() => {
    const totalNet = summaries.reduce((acc, s) => acc + s.netSalary, 0);
    const totalGross = summaries.reduce((acc, s) => acc + s.grossIncome, 0);
    const totalCorpIns = summaries.reduce((acc, s) => acc + s.insuranceCorp, 0);
    const totalPayableDays = Math.round(summaries.reduce((acc, s) => acc + s.totalPayableDays, 0) * 10) / 10;
    const totalAttRecords = summaries.reduce((acc, s) => acc + s.attendanceDaysCount, 0);
    const totalIssues = summaries.reduce((acc, s) => acc + s.unverifiedIssueCount, 0);
    const verifiedCount = summaries.filter((s) => s.status === 'verified' || s.status === 'paid').length;
    return {
      totalNet,
      totalGross,
      totalCorpIns,
      totalPayableDays,
      totalAttRecords,
      totalIssues,
      verifiedCount,
    };
  }, [summaries]);

  const empInsurancePct = insuranceConfig.bhxhEmp + insuranceConfig.bhytEmp + insuranceConfig.bhtnEmp;
  const corpInsurancePct = insuranceConfig.bhxhCorp + insuranceConfig.bhytCorp + insuranceConfig.bhtnCorp;

  const openAdjustModal = (s: EmployeePayrollSummary) => {
    setAdjustingSummary(s);
    setAdjOtHours(s.overtimeHours);
    setAdjBonus(s.manualBonus);
    setAdjDeduction(s.manualDeduction);
    setAdjPaidLeave(s.extraPaidLeaveDays);
    setAdjStatus(s.status);
    setAdjNote(s.adjustment?.note || '');
  };

  const handleSaveAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingSummary) return;
    upsertPayrollAdjustment({
      period,
      employeeId: adjustingSummary.employee.id,
      overtimeHours: Math.max(0, Number(adjOtHours) || 0),
      manualBonus: Math.max(0, Number(adjBonus) || 0),
      manualDeduction: Math.max(0, Number(adjDeduction) || 0),
      paidLeaveDays: Math.max(0, Number(adjPaidLeave) || 0),
      status: adjStatus,
      note: adjNote.trim() || undefined,
    });
    setAdjustingSummary(null);
  };

  const handleExportPayroll = () => {
    exportPayrollToExcel(summaries, period, empInsurancePct);
    showToast(`📊 Đã xuất file Excel Bảng lương & Đối soát chấm công ${formatMonthVi(period)}!`);
  };

  const handleVerifyAll = () => {
    if (summaries.length === 0) return;
    verifyAllPayrollPeriod(
      period,
      summaries.map((s) => s.employee.id)
    );
  };

  const currentPeriodAttCount = attendance.filter((a) => a.date.startsWith(period)).length;

  return (
    <div className="space-y-4">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Quỹ thực lĩnh ({formatMonthVi(period)})
            </div>
            <div className="text-xl font-black text-blue-700 mt-1">
              {totals.totalNet.toLocaleString('vi-VN')} đ
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Gross: {totals.totalGross.toLocaleString('vi-VN')} đ
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Dữ liệu Chấm công Web
            </div>
            <div className="text-xl font-black text-emerald-700 mt-1">
              {totals.totalPayableDays} công
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {totals.totalAttRecords} bản ghi trên web • Chuẩn {payrollConfig.standardWorkDays} ngày/người
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-5 h-5" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOnlyIssues((prev) => !prev)}
          className={`text-left bg-white rounded-2xl border p-4 shadow-xs flex items-start justify-between gap-3 transition-colors ${
            onlyIssues
              ? 'border-amber-400 ring-2 ring-amber-100'
              : totals.totalIssues > 0
              ? 'border-amber-200 hover:border-amber-300'
              : 'border-slate-200 hover:border-slate-300'
          }`}
          title="Nhấn để lọc nhanh nhân sự cần kiểm tra chấm công"
        >
          <div>
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Cần Nhân sự kiểm tra
            </div>
            <div
              className={`text-xl font-black mt-1 ${
                totals.totalIssues > 0 ? 'text-amber-600' : 'text-emerald-600'
              }`}
            >
              {totals.totalIssues} bản ghi
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {onlyIssues ? 'Đang lọc cảnh báo (bấm để bỏ lọc)' : 'Thiếu check-out / ngoài 2m / sai giờ'}
            </div>
          </div>
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              totals.totalIssues > 0 ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
        </button>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Đối soát &amp; Duyệt lương
            </div>
            <div className="text-xl font-black text-indigo-700 mt-1">
              {totals.verifiedCount} / {summaries.length} NV
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              BHXH DN đóng: {totals.totalCorpIns.toLocaleString('vi-VN')} đ ({corpInsurancePct.toFixed(1)}%)
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Payroll Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 flex-wrap">
              <span>Bảng Tính lương &amp; Đối soát Chấm công Tự động — {formatMonthVi(period)}</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold border border-emerald-200">
                Liên thông Chấm công Web
              </span>
              {periodLocked && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-extrabold border border-rose-200">
                  <Lock className="w-2.5 h-2.5" /> Đã khóa kỳ lương
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {canManageAll
                ? `Tự động tổng hợp công thực tế, đơn phép/công tác 1BPA, bán kính GPS ≤ ${radiusLimit}m & BHXH (${empInsurancePct.toFixed(1)}%).`
                : `Chế độ Phiếu lương cá nhân (${currentUser.department}): chỉ hiển thị dữ liệu công & thu nhập của bạn.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageAll && (
              <>
                <button
                  type="button"
                  onClick={() => setShowRulesModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold transition-colors"
                >
                  <Sliders className="w-3.5 h-3.5 text-indigo-600" />
                  Quy tắc Công &amp; Lương ({payrollConfig.standardWorkDays}c)
                </button>
                <button
                  type="button"
                  onClick={() => setShowInsModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition-colors"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  Bảo hiểm ({empInsurancePct.toFixed(1)}%)
                </button>
                <button
                  type="button"
                  disabled={periodLocked}
                  onClick={handleVerifyAll}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-2xs transition-colors ${
                    periodLocked
                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  }`}
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  Chốt duyệt bảng lương
                </button>
                <button
                  type="button"
                  onClick={() => void togglePayrollPeriodLock(period, periodLocked ? 'unlock' : 'lock')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-2xs transition-colors ${
                    periodLocked
                      ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300'
                      : 'bg-rose-600 hover:bg-rose-700 text-white'
                  }`}
                >
                  {periodLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {periodLocked ? 'Mở khóa kỳ lương' : 'Khóa kỳ lương'}
                </button>
              </>
            )}
            {!canManageAll && summaries[0] && (
              <button
                type="button"
                onClick={() => setPayslipSummary(summaries[0])}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-2xs transition-colors"
              >
                <Wallet className="w-3.5 h-3.5" />
                Xem Phiếu lương của tôi
              </button>
            )}
            <button
              type="button"
              onClick={handleExportPayroll}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất Excel Bảng lương
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-500">Kỳ lương:</span>
              <select
                aria-label="Chọn kỳ lương"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-800 outline-none focus:border-blue-500"
              >
                {availablePeriods.map((p) => {
                  const cnt = attendance.filter((a) => a.date.startsWith(p)).length;
                  return (
                    <option key={p} value={p}>
                      {formatMonthVi(p)} ({cnt} chấm công)
                    </option>
                  );
                })}
              </select>
            </div>

            {canManageAll && (
              <>
                <select
                  aria-label="Lọc theo phòng ban"
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold outline-none"
                >
                  <option value="all">Tất cả phòng ban</option>
                  {departments
                    .filter((d) => d !== 'all')
                    .map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                </select>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Tìm tên, mã NV, cơ sở..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-blue-500 w-48"
                  />
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => setOnlyIssues((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border font-bold transition-colors ${
                onlyIssues
                  ? 'bg-amber-100 border-amber-300 text-amber-900'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Filter className="w-3 h-3" />
              Cảnh báo công ({totals.totalIssues})
            </button>
          </div>

          <div className="text-[11px] text-slate-500">
            Dữ liệu trong {formatMonthVi(period)}:{' '}
            <strong className="text-slate-800">{currentPeriodAttCount} bản ghi chấm công</strong>
          </div>
        </div>

        {/* Locked Period Notice */}
        {periodLocked && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                <strong>Kỳ lương {formatMonthVi(period)} đang bị khóa</strong>
                {currentPeriodLock?.lockedBy ? ` (Khóa bởi ${currentPeriodLock.lockedBy} lúc ${currentPeriodLock.lockedAt})` : ''}.
                Dữ liệu chấm công, đối soát và bảng lương tháng này đã được bảo vệ chống sửa đổi.
              </span>
            </div>
          </div>
        )}

        {/* Notice if selected period has 0 records */}
        {currentPeriodAttCount === 0 && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>{formatMonthVi(period)}</strong> chưa có bản ghi chấm công nào trên web nên ngày công thực tế là{' '}
                <strong>0</strong>. Bạn có thể bấm &quot;Check công&quot; để bổ sung công hoặc chuyển sang kỳ có dữ liệu chấm công.
              </span>
            </div>
            {availablePeriods.some((p) => p !== period && attendance.some((a) => a.date.startsWith(p))) && (
              <div className="flex items-center gap-1.5">
                {availablePeriods
                  .filter((p) => p !== period && attendance.some((a) => a.date.startsWith(p)))
                  .slice(0, 2)
                  .map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriod(p)}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]"
                    >
                      Xem {formatMonthVi(p)} ({attendance.filter((a) => a.date.startsWith(p)).length} bản ghi)
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* Payroll Table */}
        <div className="overflow-x-auto mt-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                <th className="py-3 px-4">Nhân sự</th>
                <th className="py-3 px-4">Check Chấm công Web</th>
                <th className="py-3 px-4">Lương theo Công</th>
                <th className="py-3 px-4">Phụ cấp &amp; Thưởng</th>
                <th className="py-3 px-4">Khấu trừ ({empInsurancePct.toFixed(1)}% BH)</th>
                <th className="py-3 px-4">Thực lĩnh (Net)</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4 text-right">Thao tác HR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summaries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Không có nhân sự phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                summaries.map((s) => {
                  const emp = s.employee;
                  const totalAllowanceAndBonus =
                    s.allowancePay + s.kpiBonus + s.attendanceBonus + s.overtimePay + s.extraDaysPay + s.manualBonus;
                  const hasWarning = s.unverifiedIssueCount > 0;

                  return (
                    <tr
                      key={emp.id}
                      className={hasWarning ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <Avatar employee={emp} size="sm" />
                          <div>
                            <div className="font-bold text-slate-900">
                              {emp.name}{' '}
                              <span className="font-mono text-[11px] text-blue-600">({emp.code})</span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {emp.department} • {emp.branch}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-slate-900">
                            {s.totalPayableDays} / {s.standardWorkDays} công
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">({s.totalWorkedHours}h)</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {s.attendanceDaysCount === 0 && s.extraPaidLeaveDays === 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold">
                              Chưa có dữ liệu chấm công
                            </span>
                          ) : hasWarning ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              {s.unverifiedIssueCount} bản ghi cần check
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                              <CheckCircle2 className="w-2.5 h-2.5" /> Công hợp lệ
                            </span>
                          )}
                          {s.lateCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold">
                              Muộn {s.lateCount} lần
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-slate-900">
                          {s.salaryByAttendance.toLocaleString('vi-VN')} đ
                        </div>
                        <div className="text-[10px] text-slate-400">
                          HĐ/CB: {emp.baseSalary.toLocaleString('vi-VN')} đ
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-emerald-700">
                          +{totalAllowanceAndBonus.toLocaleString('vi-VN')} đ
                        </div>
                        <div className="text-[10px] text-slate-500">
                          PC: {s.allowancePay.toLocaleString('vi-VN')} • KPI: {s.kpiBonus.toLocaleString('vi-VN')}
                          {s.overtimePay > 0 ? ` • OT: ${s.overtimePay.toLocaleString('vi-VN')}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-rose-600">
                          -{s.totalDeductions.toLocaleString('vi-VN')} đ
                        </div>
                        <div className="text-[10px] text-slate-500">
                          BH: {s.insuranceEmp.toLocaleString('vi-VN')}
                          {s.totalPayableDays > 0 && s.totalPayableDays < (payrollConfig.minWorkDaysForInsurance ?? 14)
                            ? ` (< ${payrollConfig.minWorkDaysForInsurance ?? 14} công)`
                            : ''}
                          {s.latePenalty > 0 ? ` • Muộn: ${s.latePenalty.toLocaleString('vi-VN')}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-black text-blue-700 text-sm">
                          {s.netSalary.toLocaleString('vi-VN')} đ
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            s.status === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : s.status === 'verified'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {s.status === 'paid'
                            ? 'Đã chi lương'
                            : s.status === 'verified'
                            ? 'Đã duyệt'
                            : 'Nháp'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCheckingEmp(emp)}
                            className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                              hasWarning
                                ? 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                            }`}
                            title="Kiểm tra dữ liệu chấm công chi tiết trên web của nhân sự này"
                          >
                            Check công ({s.attendanceDaysCount})
                          </button>
                          {canManageAll && (
                            <button
                              type="button"
                              disabled={periodLocked}
                              onClick={() => openAdjustModal(s)}
                              className={`p-1.5 rounded-lg border border-slate-200 ${
                                periodLocked
                                  ? 'text-slate-300 cursor-not-allowed bg-slate-50'
                                  : 'hover:bg-slate-100 text-slate-700'
                              }`}
                              title={
                                periodLocked
                                  ? 'Kỳ lương đã khóa — mở khóa trước khi chỉnh sửa'
                                  : 'Điều chỉnh OT / Thưởng / Khấu trừ / Trạng thái duyệt'
                              }
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPayslipSummary(s)}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold"
                          >
                            Phiếu lương
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Đối soát chấm công chi tiết cho từng NV */}
      <AttendanceCheckModal
        open={Boolean(checkingEmp)}
        onClose={() => setCheckingEmp(null)}
        employee={checkingEmp}
        period={period}
        canEdit={canManageAll && !periodLocked}
      />

      {/* Modal 2: Phiếu lương chi tiết liên thông chấm công */}
      <Modal
        open={Boolean(payslipSummary)}
        onClose={() => setPayslipSummary(null)}
        title={`Phiếu lương & Bảng công Chi tiết — ${formatMonthVi(period)}`}
        subtitle={
          payslipSummary
            ? `${payslipSummary.employee.name} (${payslipSummary.employee.code}) • ${payslipSummary.employee.department}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {payslipSummary && (
          <div className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
            {/* Block 1: Đối soát chấm công */}
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <div className="font-extrabold text-emerald-900 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <CalendarCheck2 className="w-4 h-4 text-emerald-600" />
                  Tổng hợp Dữ liệu Chấm công Web
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const targetEmp = payslipSummary.employee;
                    setPayslipSummary(null);
                    setCheckingEmp(targetEmp);
                  }}
                  className="text-[11px] underline font-bold text-emerald-700 hover:text-emerald-900"
                >
                  Xem {payslipSummary.attendanceDaysCount} ngày chấm công chi tiết →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="bg-white rounded-lg p-2 border border-emerald-100">
                  <div className="text-[10px] text-slate-400">Công thực tế / Chuẩn</div>
                  <div className="font-extrabold text-slate-900">
                    {payslipSummary.totalPayableDays} / {payslipSummary.standardWorkDays} công
                  </div>
                </div>
                <div className="bg-white rounded-lg p-2 border border-emerald-100">
                  <div className="text-[10px] text-slate-400">Tổng giờ làm</div>
                  <div className="font-extrabold text-blue-700">{payslipSummary.totalWorkedHours} giờ</div>
                </div>
                <div className="bg-white rounded-lg p-2 border border-emerald-100">
                  <div className="text-[10px] text-slate-400">Đi muộn</div>
                  <div className="font-extrabold text-amber-700">
                    {payslipSummary.lateCount} lần ({payslipSummary.totalLateMinutes}p)
                  </div>
                </div>
                <div className="bg-white rounded-lg p-2 border border-emerald-100">
                  <div className="text-[10px] text-slate-400">Đơn giá 1 ngày công</div>
                  <div className="font-extrabold text-slate-800">
                    {payslipSummary.dailyRate.toLocaleString('vi-VN')} đ
                  </div>
                </div>
              </div>
            </div>

            {/* Block 2: Thu nhập */}
            <div className="space-y-1.5">
              <div className="font-extrabold text-slate-800 uppercase text-[11px] tracking-wider">
                I. Thu nhập trong kỳ
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">
                  Lương theo ngày công thực tế ({Math.min(payslipSummary.totalPayableDays, payslipSummary.standardWorkDays)} / {payslipSummary.standardWorkDays} ngày × {payslipSummary.employee.baseSalary.toLocaleString('vi-VN')} đ)
                </span>
                <span className="font-bold text-slate-900">
                  {payslipSummary.salaryByAttendance.toLocaleString('vi-VN')} đ
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Phụ cấp (ăn trưa, đi lại, điện thoại)</span>
                <span className="font-bold text-slate-900">
                  {payslipSummary.allowancePay.toLocaleString('vi-VN')} đ
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">
                  Thưởng hiệu suất KPI ({payslipSummary.employee.kpiScore}%)
                </span>
                <span className="font-bold text-emerald-600">
                  +{payslipSummary.kpiBonus.toLocaleString('vi-VN')} đ
                </span>
              </div>
              {payslipSummary.attendanceBonus > 0 && (
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Thưởng chuyên cần (đủ công, 0 đi muộn)</span>
                  <span className="font-bold text-emerald-600">
                    +{payslipSummary.attendanceBonus.toLocaleString('vi-VN')} đ
                  </span>
                </div>
              )}
              {(payslipSummary.overtimePay > 0 || payslipSummary.extraDaysPay > 0) && (
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">
                    Lương làm thêm giờ / Vượt công chuẩn ({payslipSummary.overtimeHours}h OT, {payslipSummary.extraDays} ngày vượt)
                  </span>
                  <span className="font-bold text-emerald-600">
                    +{(payslipSummary.overtimePay + payslipSummary.extraDaysPay).toLocaleString('vi-VN')} đ
                  </span>
                </div>
              )}
              {payslipSummary.manualBonus > 0 && (
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Thưởng khác / Hoa hồng</span>
                  <span className="font-bold text-emerald-600">
                    +{payslipSummary.manualBonus.toLocaleString('vi-VN')} đ
                  </span>
                </div>
              )}
              <div className="flex justify-between py-1.5 font-extrabold text-slate-900">
                <span>Tổng thu nhập (Gross)</span>
                <span>{payslipSummary.grossIncome.toLocaleString('vi-VN')} đ</span>
              </div>
            </div>

            {/* Block 3: Khấu trừ */}
            <div className="space-y-1.5">
              <div className="font-extrabold text-slate-800 uppercase text-[11px] tracking-wider">
                II. Các khoản khấu trừ
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">
                  Khấu trừ BHXH, BHYT, BHTN ({empInsurancePct.toFixed(1)}% trên lương cơ bản)
                  {payslipSummary.totalPayableDays < (payrollConfig.minWorkDaysForInsurance ?? 14) && (
                    <span className="block text-[10px] text-slate-400">
                      Miễn trích tháng do tổng công ({payslipSummary.totalPayableDays}) &lt; {payrollConfig.minWorkDaysForInsurance ?? 14} ngày quy định BHXH
                    </span>
                  )}
                </span>
                <span className="font-bold text-rose-600 whitespace-nowrap">
                  -{payslipSummary.insuranceEmp.toLocaleString('vi-VN')} đ
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">
                  Khấu trừ đi muộn ({payslipSummary.lateCount} lần × {payrollConfig.latePenaltyPerTime.toLocaleString('vi-VN')} đ)
                </span>
                <span className="font-bold text-rose-600">
                  -{payslipSummary.latePenalty.toLocaleString('vi-VN')} đ
                </span>
              </div>
              {payslipSummary.manualDeduction > 0 && (
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Tạm ứng / Khấu trừ khác</span>
                  <span className="font-bold text-rose-600">
                    -{payslipSummary.manualDeduction.toLocaleString('vi-VN')} đ
                  </span>
                </div>
              )}
            </div>

            {/* Block 4: Net */}
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between">
              <div>
                <div className="text-xs font-extrabold text-blue-950">Tổng Thực lĩnh Chuyển khoản (Net)</div>
                {payslipSummary.adjustment?.note && (
                  <div className="text-[11px] text-blue-700 mt-0.5">
                    Ghi chú HR: {payslipSummary.adjustment.note}
                  </div>
                )}
              </div>
              <div className="text-lg font-black text-blue-700">
                {payslipSummary.netSalary.toLocaleString('vi-VN')} đ
              </div>
            </div>

            {/* Chi tiết phép/công tác & in phiếu lương */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="text-[11px] text-slate-500">
                Công chấm web: <strong>{payslipSummary.actualWorkDays}</strong> • Phép/Công tác bù:{' '}
                <strong>{payslipSummary.extraPaidLeaveDays}</strong>
                {payslipSummary.approvedTravelDays > 0 ? ` (gồm ${payslipSummary.approvedTravelDays} ngày công tác)` : ''}
                {payslipSummary.periodLocked ? ' • 🔒 Đã khóa kỳ' : ''}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportPayrollToExcel([payslipSummary], period, empInsurancePct);
                    showToast(`📊 Đã xuất phiếu lương Excel cho ${payslipSummary.employee.name}!`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Xuất Excel
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  In Phiếu lương
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal 3: Điều chỉnh OT / Thưởng / Khấu trừ & Trạng thái duyệt của NV */}
      <Modal
        open={Boolean(adjustingSummary)}
        onClose={() => setAdjustingSummary(null)}
        title={`Điều chỉnh Lương & Đối soát — ${formatMonthVi(period)}`}
        subtitle={
          adjustingSummary
            ? `${adjustingSummary.employee.name} (${adjustingSummary.employee.code}) • Công chấm web: ${adjustingSummary.actualWorkDays} công`
            : undefined
        }
      >
        {adjustingSummary && (
          <form onSubmit={handleSaveAdjustment} className="p-6 space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Số giờ tăng ca OT (hệ số {payrollConfig.overtimeMultiplier}x)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={adjOtHours}
                  onChange={(e) => setAdjOtHours(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Ngày phép hưởng lương bổ sung
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={adjPaidLeave}
                  onChange={(e) => setAdjPaidLeave(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Thưởng khác / Hoa hồng (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={adjBonus}
                  onChange={(e) => setAdjBonus(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-emerald-700"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tạm ứng / Khấu trừ khác (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={adjDeduction}
                  onChange={(e) => setAdjDeduction(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-rose-700"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Trạng thái duyệt bảng lương</label>
              <select
                value={adjStatus}
                onChange={(e) => setAdjStatus(e.target.value as PayrollAdjustment['status'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold"
              >
                <option value="draft">Nháp (Đang chờ đối soát)</option>
                <option value="verified">Đã đối soát công &amp; Duyệt chi</option>
                <option value="paid">Đã thanh toán chuyển khoản</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Ghi chú kế toán / Nhân sự</label>
              <textarea
                rows={2}
                value={adjNote}
                onChange={(e) => setAdjNote(e.target.value)}
                placeholder="VD: Đã đối soát thiếu check-out ngày 11/11, duyệt đủ công..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAdjustingSummary(null)}
                className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Lưu &amp; Tính lại lương
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal 4: Cài đặt Quy tắc Tính công & Lương (PayrollConfig) */}
      <Modal
        open={showRulesModal}
        onClose={() => setShowRulesModal(false)}
        title="Cấu hình Quy tắc Tính công & Tính lương (1HRM)"
        subtitle="Thiết lập tham số chấm công từ dữ liệu GPS trên web và công thức lương"
        maxWidthClass="max-w-2xl"
      >
        <div className="p-6 space-y-4 text-xs max-h-[78vh] overflow-y-auto">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Công chuẩn tháng (ngày)</label>
              <input
                type="number"
                min={1}
                max={31}
                value={payrollConfig.standardWorkDays}
                onChange={(e) => updatePayrollConfig({ standardWorkDays: Math.max(1, Number(e.target.value) || 22) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Giờ vào quy định</label>
              <input
                type="time"
                value={payrollConfig.standardStartTime}
                onChange={(e) => updatePayrollConfig({ standardStartTime: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Giờ ra quy định</label>
              <input
                type="time"
                value={payrollConfig.standardEndTime}
                onChange={(e) => updatePayrollConfig({ standardEndTime: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Giờ tối thiểu 1.0 công</label>
              <input
                type="number"
                step="0.5"
                min={1}
                value={payrollConfig.fullDayMinHours}
                onChange={(e) => updatePayrollConfig({ fullDayMinHours: Number(e.target.value) || 7.5 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Giờ tối thiểu 0.5 công</label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                value={payrollConfig.halfDayMinHours}
                onChange={(e) => updatePayrollConfig({ halfDayMinHours: Number(e.target.value) || 3.5 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Công khi thiếu Check-out</label>
              <select
                value={payrollConfig.checkInOnlyCredit}
                onChange={(e) => updatePayrollConfig({ checkInOnlyCredit: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold"
              >
                <option value={1}>1.0 công (Tạm tính đủ)</option>
                <option value={0.5}>0.5 công (Cảnh báo check)</option>
                <option value={0}>0 công (Bắt buộc Check-out)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Phạt đi muộn (VNĐ/lần)</label>
              <input
                type="number"
                min={0}
                step={10000}
                value={payrollConfig.latePenaltyPerTime}
                onChange={(e) => updatePayrollConfig({ latePenaltyPerTime: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-rose-700"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Thưởng chuyên cần (VNĐ)</label>
              <input
                type="number"
                min={0}
                step={50000}
                value={payrollConfig.attendanceBonusAmount}
                onChange={(e) => updatePayrollConfig({ attendanceBonusAmount: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-emerald-700"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Hệ số OT / Vượt công</label>
              <input
                type="number"
                min={1}
                step="0.1"
                value={payrollConfig.overtimeMultiplier}
                onChange={(e) => updatePayrollConfig({ overtimeMultiplier: Number(e.target.value) || 1.5 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Công tối thiểu trích BHXH tháng (ngày)
              </label>
              <input
                type="number"
                min={0}
                max={31}
                value={payrollConfig.minWorkDaysForInsurance ?? 14}
                onChange={(e) =>
                  updatePayrollConfig({
                    minWorkDaysForInsurance: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Theo Luật BHXH VN: từ 14 ngày công/tháng trở lên mới trích đóng BHXH (đặt 0 nếu muốn luôn trích)
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <div className="font-bold text-slate-800">Bắt buộc đạt bán kính GPS (≤ {radiusLimit}m)</div>
                <div className="text-[11px] text-slate-500">
                  Bản ghi vượt bán kính sẽ không được tính công tự động nếu HR chưa duyệt
                </div>
              </div>
              <input
                type="checkbox"
                checked={payrollConfig.requireValidGeofence}
                onChange={(e) => updatePayrollConfig({ requireValidGeofence: e.target.checked })}
                className="w-4 h-4 accent-emerald-600"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <div className="font-bold text-slate-800">Chia tỷ lệ Phụ cấp theo ngày công thực tế</div>
                <div className="text-[11px] text-slate-500">
                  Tắt tùy chọn này nếu muốn hưởng trọn 100% phụ cấp cố định hàng tháng
                </div>
              </div>
              <input
                type="checkbox"
                checked={payrollConfig.allowanceByWorkDays}
                onChange={(e) => updatePayrollConfig({ allowanceByWorkDays: e.target.checked })}
                className="w-4 h-4 accent-emerald-600"
              />
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setShowRulesModal(false)}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              Xong &amp; Áp dụng
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal 5: Insurance Rate Configuration Modal */}
      <Modal
        open={showInsModal}
        onClose={() => setShowInsModal(false)}
        title="Cài đặt Tỷ lệ Bảo hiểm (1HRM)"
        subtitle="Thay đổi tỷ lệ đóng của Người lao động & Doanh nghiệp áp dụng trực tiếp vào Bảng lương"
      >
        <div className="p-6 space-y-4 text-xs">
          <div className="space-y-3">
            <div className="font-extrabold text-slate-900">
              Tỷ lệ trích trừ Người lao động ({empInsurancePct.toFixed(1)}%)
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-600 mb-1">BHXH (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={insuranceConfig.bhxhEmp}
                  onChange={(e) => updateInsuranceConfig({ bhxhEmp: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">BHYT (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={insuranceConfig.bhytEmp}
                  onChange={(e) => updateInsuranceConfig({ bhytEmp: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">BHTN (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={insuranceConfig.bhtnEmp}
                  onChange={(e) => updateInsuranceConfig({ bhtnEmp: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </div>
            </div>
          </div>
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="font-extrabold text-slate-900">
              Tỷ lệ Doanh nghiệp đóng ({corpInsurancePct.toFixed(1)}%)
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-600 mb-1">BHXH DN (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={insuranceConfig.bhxhCorp}
                  onChange={(e) => updateInsuranceConfig({ bhxhCorp: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">BHYT DN (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={insuranceConfig.bhytCorp}
                  onChange={(e) => updateInsuranceConfig({ bhytCorp: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">BHTN DN (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={insuranceConfig.bhtnCorp}
                  onChange={(e) => updateInsuranceConfig({ bhtnCorp: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </div>
            </div>
          </div>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setShowInsModal(false)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              Xong
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
