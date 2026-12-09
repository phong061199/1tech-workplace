import {
  ApprovalWorkflow,
  AttendanceRecord,
  Employee,
  InsuranceConfig,
  PayrollAdjustment,
  PayrollConfig,
} from '../types';
import { calculateWorkHours, parseTimeToMinutes } from './dateUtils';

export interface AttendanceEvaluation {
  record: AttendanceRecord;
  workedHours: number;
  isLate: boolean;
  lateMinutes: number;
  isGeofenceValid: boolean;
  hasCheckOut: boolean;
  hasTimeConflict: boolean;
  issueTags: string[];
  hasPendingIssue: boolean;
  autoDayCredit: number;
  effectiveDayCredit: number;
}

export interface EmployeePayrollSummary {
  employee: Employee;
  period: string;
  standardWorkDays: number;
  recordBreakdowns: AttendanceEvaluation[];
  attendanceDaysCount: number;
  actualWorkDays: number;
  approvedLeaveDays: number;
  approvedTravelDays: number;
  extraPaidLeaveDays: number;
  periodLocked: boolean;
  totalPayableDays: number;
  totalWorkedHours: number;
  lateCount: number;
  totalLateMinutes: number;
  missingCheckOutCount: number;
  invalidGeofenceCount: number;
  timeConflictCount: number;
  unverifiedIssueCount: number;
  dailyRate: number;
  hourlyRate: number;
  salaryByAttendance: number;
  extraDays: number;
  extraDaysPay: number;
  overtimeHours: number;
  overtimePay: number;
  allowancePay: number;
  kpiBonus: number;
  attendanceBonus: number;
  manualBonus: number;
  grossIncome: number;
  insuranceEmp: number;
  insuranceCorp: number;
  latePenalty: number;
  manualDeduction: number;
  totalDeductions: number;
  netSalary: number;
  status: PayrollAdjustment['status'];
  adjustment?: PayrollAdjustment;
}

/**
 * Đánh giá một bản ghi chấm công trên web theo quy chế GPS, giờ vào/ra và xác nhận của HR.
 */
export function evaluateAttendanceRecord(
  rec: AttendanceRecord,
  config: PayrollConfig,
  radiusLimitMeters: number
): AttendanceEvaluation {
  const inMins = parseTimeToMinutes(rec.checkIn);
  const outMins = parseTimeToMinutes(rec.checkOut);
  const startMins = parseTimeToMinutes(config.standardStartTime) ?? 8 * 60 + 30;

  const hasCheckOut = Boolean(rec.checkOut);
  const hasTimeConflict = inMins !== null && outMins !== null && outMins <= inMins;

  let workedHours = 0;
  if (rec.status === 'leave') {
    workedHours = 8;
  } else if (inMins !== null && outMins !== null && !hasTimeConflict) {
    workedHours = calculateWorkHours(rec.checkIn, rec.checkOut);
  } else if (!hasTimeConflict && typeof rec.workHours === 'number' && rec.workHours > 0) {
    workedHours = rec.workHours;
  }

  const lateMinutes =
    rec.status === 'leave' || rec.status === 'remote' || inMins === null
      ? 0
      : Math.max(0, inMins - startMins);
  const isLate = rec.status === 'late' || lateMinutes > 0;

  const inOutOfBounds =
    rec.checkInDistance !== undefined && rec.checkInDistance > radiusLimitMeters;
  const outOutOfBounds =
    rec.checkOutDistance !== undefined && rec.checkOutDistance > radiusLimitMeters;
  const isGeofenceValid =
    rec.verifiedWithinRadius !== false && !inOutOfBounds && !outOutOfBounds;

  const issueTags: string[] = [];
  if (!isGeofenceValid) {
    issueTags.push(`Vượt bán kính GPS (> ${radiusLimitMeters}m)`);
  }
  if (hasTimeConflict) {
    issueTags.push(`Giờ ra (${rec.checkOut}) <= Giờ vào (${rec.checkIn})`);
  }
  if (!hasCheckOut && rec.status !== 'leave') {
    issueTags.push('Thiếu giờ ra (Check-out)');
  }
  if (isLate) {
    issueTags.push(lateMinutes > 0 ? `Đi muộn ${lateMinutes} phút` : 'Đi muộn');
  }

  const hasPendingIssue =
    !rec.hrVerified && (!isGeofenceValid || hasTimeConflict || (!hasCheckOut && rec.status !== 'leave'));

  let autoDayCredit = 0;
  if (config.requireValidGeofence && !isGeofenceValid && !rec.hrVerified) {
    autoDayCredit = 0;
  } else if (rec.status === 'leave') {
    autoDayCredit = 1;
  } else if (rec.status === 'remote') {
    autoDayCredit = config.allowRemoteStatusCredit ? 1 : 0;
  } else if (hasCheckOut) {
    if (hasTimeConflict) {
      autoDayCredit = rec.hrVerified ? config.checkInOnlyCredit : 0;
    } else if (workedHours >= config.fullDayMinHours) {
      autoDayCredit = 1;
    } else if (workedHours >= config.halfDayMinHours) {
      autoDayCredit = 0.5;
    } else {
      autoDayCredit = 0;
    }
  } else if (rec.checkIn) {
    autoDayCredit = config.checkInOnlyCredit;
  }

  const effectiveDayCredit =
    rec.dayCreditOverride !== undefined ? rec.dayCreditOverride : autoDayCredit;

  return {
    record: rec,
    workedHours: Math.round(workedHours * 10) / 10,
    isLate,
    lateMinutes,
    isGeofenceValid,
    hasCheckOut,
    hasTimeConflict,
    issueTags,
    hasPendingIssue,
    autoDayCredit,
    effectiveDayCredit,
  };
}

function toIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseWorkflowDateToken(token: string): Date | null {
  const dmy = token.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]), 12, 0, 0);
  }
  const ymd = token.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (ymd) {
    return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 12, 0, 0);
  }
  return null;
}

function expandWorkflowDatesInPeriod(dateRange: string, period: string): string[] {
  const raw = (dateRange || '').trim();
  if (!raw) return [];

  const rangeMatch = raw.match(
    /(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{1,2}-\d{1,2})\s*(?:-|→|đến|to)\s*(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{1,2}-\d{1,2})/i
  );
  if (rangeMatch) {
    const start = parseWorkflowDateToken(rangeMatch[1]);
    const end = parseWorkflowDateToken(rangeMatch[2]);
    if (start && end && start <= end) {
      const result: string[] = [];
      const cursor = new Date(start.getTime());
      for (let i = 0; i < 62 && cursor <= end; i++) {
        const iso = toIsoDateLocal(cursor);
        if (iso.startsWith(period)) {
          result.push(iso);
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      return result;
    }
  }

  const singleMatch = raw.match(/(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{1,2}-\d{1,2})/);
  if (singleMatch) {
    const d = parseWorkflowDateToken(singleMatch[1]);
    if (d) {
      const iso = toIsoDateLocal(d);
      return iso.startsWith(period) ? [iso] : [];
    }
  }

  return [];
}

/**
 * Liên thông đơn nghỉ phép (`leave`) và công tác (`travel`) đã phê duyệt trên 1BPA thuộc kỳ YYYY-MM,
 * đối chiếu theo từng ngày để mỗi ngày cộng tối đa 1.0 công (không cộng đúp nếu đã chấm công hợp lệ).
 */
function calculateWorkflowPayableCredits(
  empId: string,
  period: string,
  workflows: ApprovalWorkflow[],
  recordBreakdowns: AttendanceEvaluation[]
): { approvedLeaveDays: number; approvedTravelDays: number; extraLeaveDays: number; extraTravelDays: number } {
  const creditByDate = new Map<string, number>();
  for (const item of recordBreakdowns) {
    const cur = creditByDate.get(item.record.date) ?? 0;
    creditByDate.set(item.record.date, Math.max(cur, item.effectiveDayCredit));
  }

  let extraLeaveDays = 0;
  let extraTravelDays = 0;
  let totalLeaveDaysInWf = 0;
  let totalTravelDaysInWf = 0;

  for (const wf of workflows) {
    if (wf.requesterId !== empId || wf.status !== 'approved') continue;
    if (wf.type !== 'leave' && wf.type !== 'travel') continue;

    const dates = expandWorkflowDatesInPeriod(wf.dateRange || '', period);
    for (const dateStr of dates) {
      const existingCredit = creditByDate.get(dateStr) ?? 0;
      const roomLeft = Math.max(0, Math.round((1 - existingCredit) * 10) / 10);
      if (wf.type === 'leave') {
        totalLeaveDaysInWf += roomLeft > 0 ? roomLeft : 0;
        extraLeaveDays += roomLeft;
      } else {
        totalTravelDaysInWf += roomLeft > 0 ? roomLeft : 0;
        extraTravelDays += roomLeft;
      }
      if (roomLeft > 0) {
        creditByDate.set(dateStr, Math.min(1, existingCredit + roomLeft));
      }
    }
  }

  return {
    approvedLeaveDays: Math.round(totalLeaveDaysInWf * 10) / 10,
    approvedTravelDays: Math.round(totalTravelDaysInWf * 10) / 10,
    extraLeaveDays: Math.round(extraLeaveDays * 10) / 10,
    extraTravelDays: Math.round(extraTravelDays * 10) / 10,
  };
}

/**
 * Tính bảng lương chi tiết cho 1 nhân sự dựa trên dữ liệu chấm công thực tế trên web.
 */
export function computeEmployeePayroll(
  employee: Employee,
  period: string,
  allAttendance: AttendanceRecord[],
  workflows: ApprovalWorkflow[],
  insuranceConfig: InsuranceConfig,
  payrollConfig: PayrollConfig,
  adjustment: PayrollAdjustment | undefined,
  radiusLimitMeters: number,
  periodLocked = false
): EmployeePayrollSummary {
  const empRecords = allAttendance
    .filter((a) => a.employeeId === employee.id && a.date.startsWith(period))
    .sort((a, b) => b.date.localeCompare(a.date));

  const recordBreakdowns = empRecords.map((rec) =>
    evaluateAttendanceRecord(rec, payrollConfig, radiusLimitMeters)
  );

  const attendanceDaysCount = recordBreakdowns.length;
  const actualWorkDays =
    Math.round(recordBreakdowns.reduce((sum, item) => sum + item.effectiveDayCredit, 0) * 10) / 10;

  const leaveRecordsInAttendance = recordBreakdowns.filter(
    (item) => item.record.status === 'leave'
  ).length;
  const wfCredits = calculateWorkflowPayableCredits(employee.id, period, workflows, recordBreakdowns);
  const approvedLeaveDays = Math.round(Math.max(leaveRecordsInAttendance, wfCredits.approvedLeaveDays) * 10) / 10;
  const approvedTravelDays = wfCredits.approvedTravelDays;
  const extraPaidLeaveDays =
    adjustment?.paidLeaveDays !== undefined
      ? adjustment.paidLeaveDays
      : Math.round((wfCredits.extraLeaveDays + wfCredits.extraTravelDays) * 10) / 10;

  const totalPayableDays = Math.round((actualWorkDays + extraPaidLeaveDays) * 10) / 10;
  const totalWorkedHours =
    Math.round(recordBreakdowns.reduce((sum, item) => sum + item.workedHours, 0) * 10) / 10;

  const lateCount = recordBreakdowns.filter((item) => item.isLate).length;
  const totalLateMinutes = recordBreakdowns.reduce((sum, item) => sum + item.lateMinutes, 0);
  const missingCheckOutCount = recordBreakdowns.filter(
    (item) => !item.hasCheckOut && item.record.status !== 'leave'
  ).length;
  const invalidGeofenceCount = recordBreakdowns.filter((item) => !item.isGeofenceValid).length;
  const timeConflictCount = recordBreakdowns.filter((item) => item.hasTimeConflict).length;
  const unverifiedIssueCount = recordBreakdowns.filter((item) => item.hasPendingIssue).length;

  const standardWorkDays = Math.max(1, payrollConfig.standardWorkDays || 22);
  const dailyRate = Math.round(employee.baseSalary / standardWorkDays);
  const hourlyRate = Math.round(dailyRate / 8);

  const regularDays = Math.min(totalPayableDays, standardWorkDays);
  const extraDays = Math.round(Math.max(0, totalPayableDays - standardWorkDays) * 10) / 10;

  const salaryByAttendance = Math.round(employee.baseSalary * (regularDays / standardWorkDays));
  const extraDaysPay = Math.round(extraDays * dailyRate * payrollConfig.overtimeMultiplier);

  const overtimeHours = adjustment?.overtimeHours || 0;
  const overtimePay = Math.round(overtimeHours * hourlyRate * payrollConfig.overtimeMultiplier);

  const allowancePay = payrollConfig.allowanceByWorkDays
    ? Math.round(employee.allowance * Math.min(1, totalPayableDays / standardWorkDays))
    : employee.allowance;

  const kpiBonus =
    totalPayableDays > 0
      ? Math.max(0, Math.round((employee.baseSalary * (employee.kpiScore - 85)) / 200))
      : 0;

  const attendanceBonus =
    totalPayableDays >= standardWorkDays && lateCount === 0 && totalPayableDays > 0
      ? payrollConfig.attendanceBonusAmount
      : 0;

  const manualBonus = adjustment?.manualBonus || 0;

  const grossIncome =
    salaryByAttendance +
    extraDaysPay +
    overtimePay +
    allowancePay +
    kpiBonus +
    attendanceBonus +
    manualBonus;

  const empInsurancePct = insuranceConfig.bhxhEmp + insuranceConfig.bhytEmp + insuranceConfig.bhtnEmp;
  const corpInsurancePct = insuranceConfig.bhxhCorp + insuranceConfig.bhytCorp + insuranceConfig.bhtnCorp;
  const minInsDays = payrollConfig.minWorkDaysForInsurance ?? 14;
  const eligibleForInsurance = totalPayableDays > 0 && totalPayableDays >= minInsDays;

  const insuranceEmp = eligibleForInsurance
    ? Math.round(employee.baseSalary * (empInsurancePct / 100))
    : 0;
  const insuranceCorp = eligibleForInsurance
    ? Math.round(employee.baseSalary * (corpInsurancePct / 100))
    : 0;

  const latePenalty = lateCount * payrollConfig.latePenaltyPerTime;
  const manualDeduction = adjustment?.manualDeduction || 0;
  const totalDeductions = insuranceEmp + latePenalty + manualDeduction;
  const netSalary = Math.max(0, grossIncome - totalDeductions);

  return {
    employee,
    period,
    standardWorkDays,
    recordBreakdowns,
    attendanceDaysCount,
    actualWorkDays,
    approvedLeaveDays,
    approvedTravelDays,
    extraPaidLeaveDays,
    periodLocked,
    totalPayableDays,
    totalWorkedHours,
    lateCount,
    totalLateMinutes,
    missingCheckOutCount,
    invalidGeofenceCount,
    timeConflictCount,
    unverifiedIssueCount,
    dailyRate,
    hourlyRate,
    salaryByAttendance,
    extraDays,
    extraDaysPay,
    overtimeHours,
    overtimePay,
    allowancePay,
    kpiBonus,
    attendanceBonus,
    manualBonus,
    grossIncome,
    insuranceEmp,
    insuranceCorp,
    latePenalty,
    manualDeduction,
    totalDeductions,
    netSalary,
    status: adjustment?.status || 'draft',
    adjustment,
  };
}
