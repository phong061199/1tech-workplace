import { AttendanceRecord, Employee } from '../types';
import { EmployeePayrollSummary } from './payroll';

// Export tabular data to UTF-8 BOM CSV compatible with Microsoft Excel (Vietnamese font-safe)

function escapeCsvCell(value: string | number | boolean | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportToExcelCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | undefined | null)[][]
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Xuất Báo cáo Chấm công chi tiết cho Kế toán & Phòng Nhân sự tính công lương
 */
export function exportAttendanceReportToExcel(
  records: AttendanceRecord[],
  employees: Employee[],
  options?: {
    dateFilterLabel?: string;
    department?: string;
    locationName?: string;
    radiusLimitMeters?: number;
  }
): void {
  const headers = [
    'STT',
    'Mã Nhân viên',
    'Họ và Tên',
    'Phòng ban',
    'Chức vụ',
    'Ngày chấm công',
    'Giờ vào ca',
    'Khoảng cách vào (m)',
    'Tọa độ GPS vào',
    'Giờ ra ca',
    'Khoảng cách ra (m)',
    'Tọa độ GPS ra',
    'Đạt bán kính (<= 2m)',
    'Trạng thái chuyên cần',
    'Tổng giờ làm việc',
    'Ngày công tính lương',
    'Hình thức chấm công',
    'Ghi chú xác thực',
  ];

  const empMap = new Map(employees.map((e) => [e.id, e]));
  const radiusLimit = options?.radiusLimitMeters ?? 2;

  const rows = records.map((rec, index) => {
    const emp = empMap.get(rec.employeeId);
    const code = emp?.code || emp?.id || rec.employeeId;
    const name = emp?.name || 'Nhân viên';
    const dept = emp?.department || 'Chưa phân bổ';
    const role = emp?.role || '';

    // Check-in details
    const checkInTime = rec.checkIn || 'Chưa vào';
    const inDist =
      rec.checkInDistance !== undefined
        ? `${rec.checkInDistance}m`
        : rec.verifiedWithinRadius
        ? '≤ 2.0m'
        : 'N/A';
    const inGps =
      rec.checkInLat && rec.checkInLng
        ? `${rec.checkInLat.toFixed(6)}, ${rec.checkInLng.toFixed(6)}`
        : rec.location || '';

    // Check-out details
    const checkOutTime = rec.checkOut || 'Chưa ra';
    const outDist =
      rec.checkOutDistance !== undefined
        ? `${rec.checkOutDistance}m`
        : rec.checkOut
        ? '≤ 2.0m'
        : 'N/A';
    const outGps =
      rec.checkOutLat && rec.checkOutLng
        ? `${rec.checkOutLat.toFixed(6)}, ${rec.checkOutLng.toFixed(6)}`
        : '';

    // Status translation
    let statusLabel = 'Đúng giờ';
    if (rec.status === 'late') statusLabel = 'Đi muộn';
    else if (rec.status === 'remote') statusLabel = 'Từ xa (Remote)';
    else if (rec.status === 'leave') statusLabel = 'Nghỉ phép';

    // Calculation of work hours and day credit
    let hours = rec.workHours;
    if (!hours && rec.checkIn && rec.checkOut) {
      const [hIn, mIn] = rec.checkIn.split(':').map(Number);
      const [hOut, mOut] = rec.checkOut.split(':').map(Number);
      if (!isNaN(hIn) && !isNaN(hOut)) {
        const diffMinutes = hOut * 60 + mOut - (hIn * 60 + mIn);
        hours = Math.max(0, Math.round((diffMinutes / 60) * 10) / 10);
      }
    }
    const workHoursDisplay = hours !== undefined ? hours : rec.checkIn ? 8.0 : 0;
    const dayCredit = workHoursDisplay >= 7.5 ? 1.0 : workHoursDisplay >= 3.5 ? 0.5 : 0.0;

    const isWithin2m =
      (rec.checkInDistance !== undefined && rec.checkInDistance <= radiusLimit) ||
      rec.verifiedWithinRadius
        ? 'HỢP LỆ (≤ 2m)'
        : 'Cần kiểm tra lại';

    return [
      index + 1,
      code,
      name,
      dept,
      role,
      rec.date,
      checkInTime,
      inDist,
      inGps,
      checkOutTime,
      outDist,
      outGps,
      isWithin2m,
      statusLabel,
      workHoursDisplay > 0 ? `${workHoursDisplay} giờ` : '0',
      dayCredit,
      rec.method || 'GPS',
      rec.notes || `Xác thực vị trí: ${options?.locationName || 'Trụ sở công ty'}`,
    ];
  });

  const nowStr = new Date().toISOString().slice(0, 10);
  const filterSuffix = options?.department ? `_${options.department.replace(/\s+/g, '_')}` : '';
  const filename = `1Tech_BangChamCong_${options?.dateFilterLabel || nowStr}${filterSuffix}`;

  exportToExcelCsv(filename, headers, rows);
}

/**
 * Xuất Bảng Lương Tổng hợp Liên thông Chấm công Web cho Kế toán & Phòng Nhân sự
 */
export function exportPayrollToExcel(
  summaries: EmployeePayrollSummary[],
  period: string,
  empInsurancePct: number
): void {
  const headers = [
    'STT',
    'Mã NV',
    'Họ và Tên',
    'Phòng ban',
    'Cơ sở',
    'Kỳ lương',
    'Công chuẩn',
    'Bản ghi chấm công web',
    'Công chấm công thực tế',
    'Phép & Công tác bù',
    'Tổng công tính lương',
    'Tổng giờ làm (h)',
    'Số lần đi muộn',
    'Bản ghi cần kiểm tra',
    'Lương cơ bản (VNĐ)',
    'Lương theo ngày công',
    'Phụ cấp',
    'Thưởng KPI',
    'Thưởng chuyên cần',
    'Lương tăng ca / Vượt công',
    'Thưởng khác',
    'Tổng thu nhập (Gross)',
    `BHXH/YT/TN NLĐ (${empInsurancePct.toFixed(1)}%)`,
    'Phạt đi muộn',
    'Khấu trừ / Tạm ứng khác',
    'Thực lĩnh chuyển khoản (Net)',
    'Bảo hiểm DN đóng',
    'Trạng thái đối soát',
    'Ghi chú Nhân sự',
  ];

  const rows = summaries.map((s, idx) => {
    const statusLabel = `${
      s.status === 'paid' ? 'Đã chi lương' : s.status === 'verified' ? 'Đã duyệt công & lương' : 'Nháp / Chờ đối soát'
    }${s.periodLocked ? ' (Đã khóa kỳ)' : ''}`;
    return [
      idx + 1,
      s.employee.code,
      s.employee.name,
      s.employee.department,
      s.employee.branch,
      period,
      s.standardWorkDays,
      s.attendanceDaysCount,
      s.actualWorkDays,
      s.extraPaidLeaveDays,
      s.totalPayableDays,
      s.totalWorkedHours,
      s.lateCount,
      s.unverifiedIssueCount,
      s.employee.baseSalary,
      s.salaryByAttendance,
      s.allowancePay,
      s.kpiBonus,
      s.attendanceBonus,
      s.overtimePay + s.extraDaysPay,
      s.manualBonus,
      s.grossIncome,
      s.insuranceEmp,
      s.latePenalty,
      s.manualDeduction,
      s.netSalary,
      s.insuranceCorp,
      statusLabel,
      s.adjustment?.note || '',
    ];
  });

  exportToExcelCsv(`1Tech_BangLuong_DoiSoatChamCong_${period}`, headers, rows);
}
