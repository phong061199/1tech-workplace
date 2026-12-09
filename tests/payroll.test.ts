import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_INSURANCE_CONFIG, DEFAULT_PAYROLL_CONFIG } from '../src/data/seedData';
import { ApprovalWorkflow, AttendanceRecord, Employee } from '../src/types';
import { calculateWorkHours, parseTimeToMinutes } from '../src/utils/dateUtils';
import { computeEmployeePayroll, evaluateAttendanceRecord } from '../src/utils/payroll';

const sampleEmployee: Employee = {
  id: 'emp-test',
  code: 'NV999',
  name: 'Nhân viên Test SDD',
  handle: 'test.nv',
  role: 'Chuyên viên',
  department: 'Phòng Nhân sự (HR)',
  branch: 'Trụ sở Hà Nội',
  email: 'test@1tech.vn',
  phone: '0900000000',
  avatarColor: '#10b981',
  initials: 'NV',
  status: 'online',
  joinDate: '2024-01-01',
  birthday: '01-01',
  yearsOfService: 2,
  kudosPoints: 100,
  baseSalary: 22000000,
  allowance: 2200000,
  kpiScore: 95,
  contractType: 'HĐ Xác định 1 năm',
  assets: [],
};

test('TC-UTIL-001: parseTimeToMinutes và calculateWorkHours xử lý đúng giờ hợp lệ & giờ bất thường', () => {
  assert.equal(parseTimeToMinutes('08:30'), 510);
  assert.equal(parseTimeToMinutes('25:99'), null);
  assert.equal(calculateWorkHours('08:00', '17:30'), 9.5);
  assert.equal(calculateWorkHours('18:06', '16:09'), 0); // Check-out <= Check-in
});

test('TC-ATT-001: evaluateAttendanceRecord phát hiện thiếu check-out, vượt bán kính GPS và sai giờ ra', () => {
  const missingOut: AttendanceRecord = {
    id: 'a1',
    employeeId: 'emp-test',
    date: '2026-12-01',
    checkIn: '08:15',
    method: 'GPS',
    location: 'VP',
    status: 'on_time',
    verifiedWithinRadius: true,
  };
  const ev1 = evaluateAttendanceRecord(missingOut, DEFAULT_PAYROLL_CONFIG, 2);
  assert.equal(ev1.hasCheckOut, false);
  assert.equal(ev1.hasPendingIssue, true);
  assert.equal(ev1.effectiveDayCredit, 0.5);
  assert.ok(ev1.issueTags.some((t) => t.includes('Thiếu giờ ra')));

  const outOfRadius: AttendanceRecord = {
    id: 'a2',
    employeeId: 'emp-test',
    date: '2026-12-02',
    checkIn: '08:10',
    checkOut: '17:30',
    checkInDistance: 15.2,
    method: 'GPS',
    location: 'Ngoài VP',
    status: 'on_time',
    verifiedWithinRadius: false,
  };
  const ev2 = evaluateAttendanceRecord(outOfRadius, DEFAULT_PAYROLL_CONFIG, 2);
  assert.equal(ev2.isGeofenceValid, false);
  assert.equal(ev2.effectiveDayCredit, 0);

  const hrApproved: AttendanceRecord = {
    ...outOfRadius,
    hrVerified: true,
    dayCreditOverride: 1,
  };
  const ev3 = evaluateAttendanceRecord(hrApproved, DEFAULT_PAYROLL_CONFIG, 2);
  assert.equal(ev3.hasPendingIssue, false);
  assert.equal(ev3.effectiveDayCredit, 1);
});

test('TC-PAY-001: Dưới 14 công được miễn trích BHXH tháng, từ 14 công trở lên trích đủ 10.5%', () => {
  const oneDayRecord: AttendanceRecord = {
    id: 'a3',
    employeeId: 'emp-test',
    date: '2026-12-03',
    checkIn: '08:05',
    checkOut: '17:30',
    method: 'GPS',
    location: 'VP',
    status: 'on_time',
    verifiedWithinRadius: true,
  };

  const under14 = computeEmployeePayroll(
    sampleEmployee,
    '2026-12',
    [oneDayRecord],
    [],
    DEFAULT_INSURANCE_CONFIG,
    DEFAULT_PAYROLL_CONFIG,
    undefined,
    2
  );
  assert.equal(under14.totalPayableDays, 1);
  assert.equal(under14.insuranceEmp, 0);
  assert.equal(under14.salaryByAttendance, 1000000); // 22M * (1/22)

  // Tạo đủ 22 ngày công đúng giờ -> hưởng lương cơ bản + phụ cấp + KPI + chuyên cần, trừ BHXH 10.5%
  const fullMonthRecords: AttendanceRecord[] = Array.from({ length: 22 }, (_, i) => ({
    id: `full-${i}`,
    employeeId: 'emp-test',
    date: `2026-12-${String(i + 1).padStart(2, '0')}`,
    checkIn: '08:15',
    checkOut: '17:30',
    method: 'GPS',
    location: 'VP',
    status: 'on_time',
    verifiedWithinRadius: true,
  }));

  const fullMonth = computeEmployeePayroll(
    sampleEmployee,
    '2026-12',
    fullMonthRecords,
    [],
    DEFAULT_INSURANCE_CONFIG,
    DEFAULT_PAYROLL_CONFIG,
    undefined,
    2
  );
  assert.equal(fullMonth.totalPayableDays, 22);
  assert.equal(fullMonth.salaryByAttendance, 22000000);
  assert.equal(fullMonth.attendanceBonus, 500000);
  assert.equal(fullMonth.insuranceEmp, 2310000); // 22M * 10.5%
  assert.equal(fullMonth.netSalary, 22000000 + 2200000 + 1100000 + 500000 - 2310000);
});

test('TC-PAY-002: Đơn công tác (travel) & nghỉ phép (leave) cộng tối đa 1.0 công/ngày khi trùng chấm công', () => {
  const recFull: AttendanceRecord = {
    id: 'p2-1',
    employeeId: 'emp-test',
    date: '2026-12-01',
    checkIn: '08:10',
    checkOut: '17:30',
    method: 'GPS',
    location: 'VP',
    status: 'on_time',
    verifiedWithinRadius: true,
  };
  const recHalf: AttendanceRecord = {
    id: 'p2-2',
    employeeId: 'emp-test',
    date: '2026-12-02',
    checkIn: '08:15',
    checkOut: '12:30', // 4.25h -> 0.5 công
    method: 'GPS',
    location: 'VP',
    status: 'on_time',
    verifiedWithinRadius: true,
  };
  const travelWf: ApprovalWorkflow = {
    id: 'wf-travel-1',
    code: 'CT-001',
    type: 'travel',
    title: 'Công tác gặp khách hàng',
    requesterId: 'emp-test',
    department: 'Phòng Nhân sự (HR)',
    dateRange: '02/12/2026 - 03/12/2026',
    reason: 'Công tác ngoại tỉnh',
    status: 'approved',
    steps: [],
    createdAt: '2026-12-01',
  };
  const leaveOverlapWf: ApprovalWorkflow = {
    id: 'wf-leave-1',
    code: 'NP-001',
    type: 'leave',
    title: 'Nghỉ phép trùng ngày đã đi làm',
    requesterId: 'emp-test',
    department: 'Phòng Nhân sự (HR)',
    dateRange: '01/12/2026 - 01/12/2026',
    reason: 'Xin phép trước nhưng vẫn đi làm đủ',
    status: 'approved',
    steps: [],
    createdAt: '2026-11-30',
  };

  const summary = computeEmployeePayroll(
    sampleEmployee,
    '2026-12',
    [recFull, recHalf],
    [travelWf, leaveOverlapWf],
    DEFAULT_INSURANCE_CONFIG,
    DEFAULT_PAYROLL_CONFIG,
    undefined,
    2
  );

  // 01/12 chấm công = 1.0 (leave trùng ngày -> +0); 02/12 chấm công 0.5 + travel bù 0.5; 03/12 travel bù 1.0
  assert.equal(summary.actualWorkDays, 1.5);
  assert.equal(summary.approvedTravelDays, 1.5);
  assert.equal(summary.totalPayableDays, 3);
});

test('TC-PAY-003: Đơn phép/công tác qua ranh giới hai tháng chỉ cộng đúng phần ngày thuộc kỳ', () => {
  const crossMonthWf: ApprovalWorkflow = {
    id: 'wf-leave-cross',
    code: 'NP-002',
    type: 'leave',
    title: 'Nghỉ phép cuối tháng',
    requesterId: 'emp-test',
    department: 'Phòng Nhân sự (HR)',
    dateRange: '29/11/2026 - 02/12/2026',
    reason: 'Việc gia đình',
    status: 'approved',
    steps: [],
    createdAt: '2026-11-28',
  };

  const nov = computeEmployeePayroll(
    sampleEmployee,
    '2026-11',
    [],
    [crossMonthWf],
    DEFAULT_INSURANCE_CONFIG,
    DEFAULT_PAYROLL_CONFIG,
    undefined,
    2
  );
  const dec = computeEmployeePayroll(
    sampleEmployee,
    '2026-12',
    [],
    [crossMonthWf],
    DEFAULT_INSURANCE_CONFIG,
    DEFAULT_PAYROLL_CONFIG,
    undefined,
    2
  );

  assert.equal(nov.totalPayableDays, 2); // 29/11, 30/11
  assert.equal(dec.totalPayableDays, 2); // 01/12, 02/12
});
