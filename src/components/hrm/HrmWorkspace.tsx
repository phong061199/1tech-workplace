import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  Crosshair,
  Download,
  FileSignature,
  FileSpreadsheet,
  Laptop,
  Lock,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Target,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AttendanceRecord, Employee, HrContract } from '../../types';
import { formatDateVi, formatMonthVi, getLocalDateStr, getLocalMonthStr } from '../../utils/dateUtils';
import { TalentSection } from './TalentSection';
import { exportAttendanceReportToExcel, exportToExcelCsv } from '../../utils/exportExcel';
import {
  calculateGpsDistanceMeters,
  DEFAULT_OFFICE_LOCATION,
  formatGpsCoords,
  getCurrentGpsPosition,
} from '../../utils/geolocation';
import { computeEmployeePayroll, evaluateAttendanceRecord } from '../../utils/payroll';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';
import { AttendanceCheckModal } from './AttendanceCheckModal';
import { PayrollSection } from './PayrollSection';

type HrmTab = 'directory' | 'attendance' | 'payroll' | 'contracts' | 'okr' | 'recruitment';

export const HrmWorkspace: React.FC = () => {
  const {
    currentUser,
    currentDeptPermission,
    employees,
    attendance,
    workflows,
    globalSearch,
    attendanceLocationConfig,
    updateAttendanceLocationConfig,
    checkInTodayWithGps,
    showToast,
    startDirectCallWithUser,
    canAccessModule,
    insuranceConfig,
    payrollConfig,
    payrollAdjustments,
    isPayrollPeriodLocked,
    hrContracts,
    createHrContract,
    updateHrContractStatus,
  } = useApp();
  const [tab, setTab] = useState<HrmTab>('directory');
  const [deptFilter, setDeptFilter] = useState('all');
  const [selectedEmp, setSelectedEmp] = useState<Employee | null>(null);
  const [checkingAttEmp, setCheckingAttEmp] = useState<Employee | null>(null);
  const [checkingAttPeriod, setCheckingAttPeriod] = useState<string>(getLocalMonthStr());
  const [checkInMethod, setCheckInMethod] = useState<AttendanceRecord['method']>('GPS');
  const [showNewContractModal, setShowNewContractModal] = useState(false);

  const todayStr = getLocalDateStr();
  const currentMonthStr = getLocalMonthStr();
  const canVerifyAttendance = currentDeptPermission.canViewAllPayroll || currentDeptPermission.canApproveWorkflow;

  // Office Location & 2m Geofence Config State
  const locConfig = attendanceLocationConfig || DEFAULT_OFFICE_LOCATION;
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [locName, setLocName] = useState(locConfig.name);
  const [locAddress, setLocAddress] = useState(locConfig.address);
  const [locLat, setLocLat] = useState(locConfig.latitude);
  const [locLng, setLocLng] = useState(locConfig.longitude);
  const [locRadius, setLocRadius] = useState(locConfig.radiusMeters || 2);
  const [locCapturing, setLocCapturing] = useState(false);

  useEffect(() => {
    if (locConfig) {
      setLocName(locConfig.name);
      setLocAddress(locConfig.address);
      setLocLat(locConfig.latitude);
      setLocLng(locConfig.longitude);
      setLocRadius(locConfig.radiusMeters || 2);
    }
  }, [locConfig]);

  // GPS measurement state
  const [gpsMeasuring, setGpsMeasuring] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number; accuracy?: number } | null>(null);
  const [gpsDistance, setGpsDistance] = useState<number | null>(null);

  // Attendance table filters
  const [attFilterDate, setAttFilterDate] = useState<'today' | 'month' | 'all'>(() =>
    attendance.some((a) => a.date === todayStr) ? 'today' : 'all'
  );
  const [attFilterDept, setAttFilterDept] = useState('all');

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonthStr]);
    attendance.forEach((a) => {
      if (a.date && /^\d{4}-\d{2}/.test(a.date)) {
        set.add(a.date.slice(0, 7));
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [attendance, currentMonthStr]);

  const [summaryPeriod, setSummaryPeriod] = useState<string>(() => {
    if (attendance.some((a) => a.date.startsWith(currentMonthStr))) return currentMonthStr;
    const latest = attendance
      .map((a) => a.date.slice(0, 7))
      .filter((m) => /^\d{4}-\d{2}$/.test(m))
      .sort((a, b) => b.localeCompare(a))[0];
    return latest || currentMonthStr;
  });

  // Measure actual device GPS
  const handleMeasureRealGps = async () => {
    setGpsMeasuring(true);
    setGpsError(null);
    try {
      const pos = await getCurrentGpsPosition();
      setUserCoords(pos);
      const dist = calculateGpsDistanceMeters(
        pos.latitude,
        pos.longitude,
        locConfig.latitude,
        locConfig.longitude
      );
      setGpsDistance(dist);
      if (dist <= locConfig.radiusMeters) {
        showToast(`📍 Vị trí hợp lệ: Cách văn phòng ${dist}m (≤ ${locConfig.radiusMeters}m)!`);
      } else {
        showToast(`⚠️ Ngoài bán kính: Cách văn phòng ${dist}m (Vượt quá ${locConfig.radiusMeters}m)!`);
      }
    } catch (err: any) {
      setGpsError(err.message || 'Không thể lấy tọa độ GPS từ thiết bị.');
    } finally {
      setGpsMeasuring(false);
    }
  };

  // Test simulation: near desk (1.2m) or outside office (18.5m)
  const handleSimulateGps = (distMeters: number) => {
    setGpsError(null);
    // 1 deg latitude is approx 111,320 meters
    const offsetDeg = distMeters / 111320;
    const simCoords = {
      latitude: locConfig.latitude + offsetDeg,
      longitude: locConfig.longitude,
      accuracy: 3.5,
    };
    setUserCoords(simCoords);
    setGpsDistance(distMeters);
    if (distMeters <= locConfig.radiusMeters) {
      showToast(`🟢 Giả lập GPS tại bàn: Cách văn phòng ${distMeters}m (≤ ${locConfig.radiusMeters}m - HỢP LỆ)!`);
    } else {
      showToast(`🔴 Giả lập GPS ngoài công ty: Cách văn phòng ${distMeters}m (> ${locConfig.radiusMeters}m - TỪ CHỐI)!`);
    }
  };

  // Check-in or Check-out with GPS Geofencing (2m rule)
  const handleCheckInWithGps = async () => {
    setGpsMeasuring(true);
    try {
      const res = await checkInTodayWithGps(userCoords || undefined);
      if (res.distance !== undefined) {
        setGpsDistance(res.distance);
      }
    } finally {
      setGpsMeasuring(false);
    }
  };

  // Capture current GPS for office configuration
  const handleCaptureOfficeLocation = async () => {
    setLocCapturing(true);
    try {
      const pos = await getCurrentGpsPosition();
      setLocLat(pos.latitude);
      setLocLng(pos.longitude);
      showToast(`🎯 Đã lấy tọa độ GPS hiện tại: ${pos.latitude.toFixed(6)}, ${pos.longitude.toFixed(6)}`);
    } catch (err: any) {
      showToast(`⚠️ ${err.message || 'Không thể lấy GPS'}`);
    } finally {
      setLocCapturing(false);
    }
  };

  // Save office location config
  const handleSaveLocationConfig = (e: React.FormEvent) => {
    e.preventDefault();
    updateAttendanceLocationConfig({
      name: locName.trim() || 'Văn phòng Trụ sở chính',
      address: locAddress.trim() || 'Trụ sở công ty',
      latitude: Number(locLat),
      longitude: Number(locLng),
      radiusMeters: Math.max(0.5, Number(locRadius) || 2),
      enabled: true,
    });
    setShowLocationModal(false);
  };

  // New HR contract form
  const [cEmpId, setCEmpId] = useState('emp-5');
  const [cType, setCType] = useState<HrContract['type']>('HĐ Xác định 1 năm');
  const [cStart, setCStart] = useState('2026-11-12');
  const [cEnd, setCEnd] = useState('2027-11-12');
  const [cSalary, setCSalary] = useState('32000000');

  const departments = useMemo(
    () => ['all', ...Array.from(new Set(employees.map((e) => e.department)))],
    [employees]
  );

  const filteredEmployees = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (deptFilter !== 'all' && e.department !== deptFilter) return false;
      if (q) {
        const hay = `${e.name} ${e.code} ${e.role} ${e.department}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [employees, deptFilter, globalSearch]);

  const myTodayAttendance = attendance.find(
    (a) => a.employeeId === currentUser.id && a.date === todayStr
  );

  const filteredAttendance = useMemo(() => {
    return attendance.filter((rec) => {
      if (attFilterDate === 'today' && rec.date !== todayStr) return false;
      if (attFilterDate === 'month' && !rec.date.startsWith(currentMonthStr)) return false;
      if (attFilterDept !== 'all') {
        const emp = employees.find((e) => e.id === rec.employeeId);
        if (emp?.department !== attFilterDept) return false;
      }
      return true;
    });
  }, [attendance, attFilterDate, attFilterDept, employees, todayStr, currentMonthStr]);

  const handleExportAttendanceExcel = () => {
    exportAttendanceReportToExcel(filteredAttendance, employees, {
      locationName: locConfig.name,
      radiusLimitMeters: locConfig.radiusMeters,
      department: attFilterDept === 'all' ? undefined : attFilterDept,
      dateFilterLabel:
        attFilterDate === 'today'
          ? `Hom_nay_${todayStr}`
          : attFilterDate === 'month'
          ? `Thang_${currentMonthStr}`
          : 'Toan_bo_du_lieu',
    });
    showToast('📊 Đã xuất file Excel chấm công (UTF-8 BOM) cho Kế toán & HR!');
  };

  const monthlySummaries = useMemo(() => {
    const adjMap = new Map(
      payrollAdjustments.filter((x) => x.period === summaryPeriod).map((x) => [x.employeeId, x])
    );
    return employees.map((emp) =>
      computeEmployeePayroll(
        emp,
        summaryPeriod,
        attendance,
        workflows,
        insuranceConfig,
        payrollConfig,
        adjMap.get(emp.id),
        locConfig.radiusMeters
      )
    );
  }, [
    employees,
    summaryPeriod,
    attendance,
    workflows,
    insuranceConfig,
    payrollConfig,
    payrollAdjustments,
    locConfig.radiusMeters,
  ]);

  const handleCreateHrContract = (e: React.FormEvent) => {
    e.preventDefault();
    createHrContract({
      employeeId: cEmpId,
      type: cType,
      startDate: cStart,
      endDate: cType === 'HĐ Không xác định thời hạn' ? undefined : cEnd,
      salary: Number(cSalary) || 0,
      status: 'Đang hiệu lực',
    });
    setShowNewContractModal(false);
  };

  return (
    <div className="w-full max-w-[1400px] mx-auto px-2 sm:px-4 py-3 sm:py-5 space-y-5 min-w-0 overflow-x-hidden">
      {/* Sub-navigation */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 -mx-1 px-1 no-scrollbar w-full md:w-auto">
          {[
            { id: 'directory' as HrmTab, label: 'Hồ sơ Nhân sự', icon: Users },
            { id: 'attendance' as HrmTab, label: 'Chấm công & Phép', icon: MapPin },
            { id: 'contracts' as HrmTab, label: 'Hợp đồng LĐ', icon: FileSignature },
            {
              id: 'payroll' as HrmTab,
              label: currentDeptPermission.canViewAllPayroll ? 'Bảng lương & Đối soát công' : 'Phiếu lương của tôi',
              icon: Calculator,
            },
            { id: 'okr' as HrmTab, label: 'KPI / OKR', icon: Target },
            { id: 'recruitment' as HrmTab, label: 'Tuyển dụng', icon: UserCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold shrink-0 transition-colors ${
                  active ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="text-xs font-bold text-slate-500 px-3">
          Tổng nhân sự: <span className="text-slate-900">{employees.length} CBNV</span>
        </div>
      </div>

      {/* TAB 1: DIRECTORY */}
      {tab === 'directory' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {departments.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDeptFilter(d)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                  deptFilter === d
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {d === 'all' ? 'Tất cả phòng ban' : d}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredEmployees.map((emp) => (
              <div
                key={emp.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <Avatar employee={emp} size="lg" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                        {emp.code}
                      </span>
                      <span className="text-[11px] text-slate-400">{emp.branch}</span>
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 mt-1 truncate">{emp.name}</h3>
                    <p className="text-xs font-semibold text-blue-600 truncate">{emp.role}</p>
                    <p className="text-xs text-slate-500 truncate">{emp.department}</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 text-center text-xs">
                  <div>
                    <div className="text-[10px] text-slate-400">Thâm niên</div>
                    <div className="font-bold text-slate-800">{emp.yearsOfService} năm</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">KPI</div>
                    <div className="font-bold text-emerald-600">{emp.kpiScore}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Kudos</div>
                    <div className="font-bold text-amber-600">{emp.kudosPoints}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedEmp(emp)}
                    className="flex-1 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
                  >
                    Xem Hồ sơ & Tài sản
                  </button>
                  {emp.id !== currentUser.id && canAccessModule('chat') && (
                    <>
                      <button
                        type="button"
                        onClick={() => startDirectCallWithUser(emp.id, 'audio')}
                        className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                        title={`Gọi thoại cho ${emp.name}`}
                      >
                        <Phone className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startDirectCallWithUser(emp.id, 'video')}
                        className="p-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700"
                        title={`Video Call với ${emp.name}`}
                      >
                        <Video className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: ATTENDANCE GEOFENCE GPS (2m), SQLITE DATABASE & EXCEL EXPORT */}
      {tab === 'attendance' && (
        <div className="space-y-5">
          {/* Geofence Configuration Summary Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Target className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm font-extrabold text-slate-900 truncate">{locConfig.name}</h4>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-extrabold border border-emerald-200">
                    <ShieldCheck className="w-3 h-3" />
                    Bán kính quy định: ≤ {locConfig.radiusMeters} mét
                  </span>
                </div>
                <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                  <span className="truncate">{locConfig.address}</span>
                  <span className="text-slate-300">•</span>
                  <span className="font-mono text-slate-700 font-semibold">
                    {formatGpsCoords(locConfig.latitude, locConfig.longitude)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowLocationModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors shadow-2xs"
                title="Thay đổi vị trí văn phòng hoặc điều chỉnh bán kính chấm công"
              >
                <Sliders className="w-3.5 h-3.5 text-blue-600" />
                Cấu hình Tọa độ & Bán kính (2m)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN: Personal Clock-in & GPS Geofence Radar */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">Chấm công Định vị GPS</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                  Hôm nay: {formatDateVi(todayStr)}
                </span>
              </div>

              {/* Attendance Status Banner */}
              <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white space-y-2 shadow-xs">
                <div className="text-xs opacity-90 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" /> {locConfig.name}
                  </span>
                  <span className="text-[10px] font-bold bg-white/20 px-2 py-0.5 rounded-full">
                    R = {locConfig.radiusMeters}m
                  </span>
                </div>
                <div className="text-2xl font-extrabold tracking-tight">
                  {myTodayAttendance?.checkIn ? `Vào ca: ${myTodayAttendance.checkIn}` : 'Chưa chấm công vào ca'}
                </div>
                {myTodayAttendance?.checkOut && (
                  <div className="text-xs font-semibold text-emerald-100 flex items-center justify-between">
                    <span>Ra ca: {myTodayAttendance.checkOut}</span>
                    {myTodayAttendance.workHours && (
                      <span className="bg-emerald-800/60 px-2 py-0.5 rounded text-[11px]">
                        Làm {myTodayAttendance.workHours}h
                      </span>
                    )}
                  </div>
                )}
                {myTodayAttendance?.checkInDistance !== undefined && (
                  <div className="text-[11px] text-emerald-100 flex items-center gap-1 pt-0.5 border-t border-white/20">
                    <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                    Khoảng cách khi vào: {myTodayAttendance.checkInDistance}m (Đạt chuẩn ≤ {locConfig.radiusMeters}m)
                  </div>
                )}
              </div>

              {/* LIVE GPS RADAR & DISTANCE METER */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-blue-600 animate-spin-slow" />
                    Đo khoảng cách GPS thực tế
                  </span>
                  {gpsDistance !== null && (
                    <span
                      className={`text-xs font-black px-2 py-0.5 rounded-full ${
                        gpsDistance <= locConfig.radiusMeters
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-rose-100 text-rose-800 border border-rose-300'
                      }`}
                    >
                      {gpsDistance} mét
                    </span>
                  )}
                </div>

                {/* Radar Distance feedback badge */}
                {gpsDistance !== null ? (
                  gpsDistance <= locConfig.radiusMeters ? (
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <strong>Trong bán kính hợp lệ ({gpsDistance}m ≤ {locConfig.radiusMeters}m)!</strong>
                        <div className="text-[10px] text-emerald-600">Đủ điều kiện ghi nhận công làm việc.</div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <div>
                        <strong>Ngoài bán kính cho phép ({gpsDistance}m &gt; {locConfig.radiusMeters}m)!</strong>
                        <div className="text-[10px] text-rose-600">Hệ thống sẽ từ chối chấm công. Vui lòng di chuyển lại gần văn phòng.</div>
                      </div>
                    </div>
                  )
                ) : (
                  <p className="text-xs text-slate-500">
                    Bấm nút bên dưới để lấy GPS thực tế hoặc bấm nút giả lập để kiểm tra quy tắc bán kính 2 mét.
                  </p>
                )}

                {userCoords && (
                  <div className="text-[11px] font-mono text-slate-600 bg-white p-2 rounded-lg border border-slate-200">
                    <div>GPS: {userCoords.latitude.toFixed(6)}, {userCoords.longitude.toFixed(6)}</div>
                    <div className="text-[10px] text-slate-400">Độ chính xác: ±{userCoords.accuracy || 3}m</div>
                  </div>
                )}

                {gpsError && (
                  <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                    {gpsError}
                  </div>
                )}

                {/* Location Action Buttons */}
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={handleMeasureRealGps}
                    disabled={gpsMeasuring}
                    className="w-full py-2 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${gpsMeasuring ? 'animate-spin' : ''}`} />
                    {gpsMeasuring ? 'Đang nhận tín hiệu GPS...' : '📍 Lấy GPS thiết bị thực tế của tôi'}
                  </button>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleSimulateGps(1.2)}
                      className="py-1.5 px-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold border border-emerald-200 transition-colors"
                      title="Giả lập vị trí tại bàn làm việc (1.2m, đạt chuẩn)"
                    >
                      🟢 Test tại bàn (1.2m)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSimulateGps(18.5)}
                      className="py-1.5 px-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold border border-amber-200 transition-colors"
                      title="Giả lập vị trí ngoài công ty (18.5m, bị từ chối)"
                    >
                      🔴 Test ngoài cty (18.5m)
                    </button>
                  </div>
                </div>
              </div>

              {/* Authentication Method Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">Hình thức chấm công</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['GPS', 'FaceID', 'Vân tay'] as AttendanceRecord['method'][]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCheckInMethod(m)}
                      className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                        checkInMethod === m
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-700 shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {m === 'GPS' && <Crosshair className="w-3.5 h-3.5 inline mr-1" />}
                      {m === 'FaceID' && <Camera className="w-3.5 h-3.5 inline mr-1" />}
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Clock-in / Clock-out Action Button */}
              {isPayrollPeriodLocked(currentMonthStr) && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-800 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  Kỳ lương tháng {currentMonthStr} đã khóa — không thể chấm công mới.
                </div>
              )}
              <button
                type="button"
                onClick={handleCheckInWithGps}
                disabled={
                  gpsMeasuring ||
                  isPayrollPeriodLocked(currentMonthStr) ||
                  (!!myTodayAttendance?.checkIn && !!myTodayAttendance?.checkOut)
                }
                className={`w-full py-3.5 rounded-xl text-xs font-black shadow-sm flex items-center justify-center gap-2 transition-all ${
                  isPayrollPeriodLocked(currentMonthStr) ||
                  (myTodayAttendance?.checkIn && myTodayAttendance?.checkOut)
                    ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white'
                }`}
              >
                <Clock className="w-4 h-4" />
                {isPayrollPeriodLocked(currentMonthStr)
                  ? `Đã khóa kỳ lương ${currentMonthStr}`
                  : myTodayAttendance?.checkIn
                  ? myTodayAttendance?.checkOut
                    ? 'Đã hoàn thành ca làm việc hôm nay'
                    : 'Chấm công Ra ca (Check-out GPS ≤ 2m)'
                  : 'Chấm công Vào ca (GPS Bán kính 2m)'}
              </button>
            </div>

            {/* RIGHT COLUMN: Attendance Records Table & Excel Export */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <span>Bảng theo dõi Chấm công Chi tiết</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                      SQLite Live
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Lưu trữ lịch sử GPS, khoảng cách bán kính và giờ làm việc thực tế
                  </p>
                </div>

                {/* PROMINENT EXCEL EXPORT BUTTON FOR ACCOUNTING & HR */}
                <button
                  type="button"
                  onClick={handleExportAttendanceExcel}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-colors shadow-xs"
                  title="Xuất file CSV UTF-8 BOM chuẩn cho Microsoft Excel dùng cho Kế toán & HR"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Xuất File Excel Chấm công (Kế toán & HR)
                </button>
              </div>

              {/* Filter controls row */}
              <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setAttFilterDate('today')}
                      className={`px-2.5 py-1 rounded-md font-bold text-[11px] transition-colors ${
                        attFilterDate === 'today' ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Hôm nay ({formatDateVi(todayStr)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttFilterDate('month')}
                      className={`px-2.5 py-1 rounded-md font-bold text-[11px] transition-colors ${
                        attFilterDate === 'month' ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {formatMonthVi(currentMonthStr)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttFilterDate('all')}
                      className={`px-2.5 py-1 rounded-md font-bold text-[11px] transition-colors ${
                        attFilterDate === 'all' ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Tất cả ({attendance.length})
                    </button>
                  </div>

                  <select
                    value={attFilterDept}
                    onChange={(e) => setAttFilterDept(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 text-[11px] font-semibold outline-none"
                  >
                    <option value="all">Tất cả phòng ban</option>
                    {departments.filter((d) => d !== 'all').map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div className="text-[11px] font-semibold text-slate-500">
                  Hiển thị <strong className="text-slate-800">{filteredAttendance.length}</strong> bản ghi
                </div>
              </div>

              {/* Records Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                      <th className="py-3 px-4">Nhân sự</th>
                      <th className="py-3 px-4">Ngày</th>
                      <th className="py-3 px-4">Vào / Ra</th>
                      <th className="py-3 px-4">Khoảng cách</th>
                      <th className="py-3 px-4">Giờ làm &amp; Công</th>
                      <th className="py-3 px-4">Trạng thái</th>
                      {canVerifyAttendance && <th className="py-3 px-4 text-right">Check HR</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAttendance.length === 0 ? (
                      <tr>
                        <td colSpan={canVerifyAttendance ? 7 : 6} className="py-8 text-center text-slate-400">
                          Chưa có dữ liệu chấm công trong bộ lọc này. Hãy chấm công GPS hoặc chọn &quot;Tất cả&quot;.
                        </td>
                      </tr>
                    ) : (
                      filteredAttendance.map((rec) => {
                        const emp = employees.find((e) => e.id === rec.employeeId);
                        const ev = evaluateAttendanceRecord(rec, payrollConfig, locConfig.radiusMeters);
                        const inDist = rec.checkInDistance !== undefined ? `${rec.checkInDistance}m` : `≤ ${locConfig.radiusMeters}m`;

                        return (
                          <tr
                            key={rec.id}
                            className={
                              ev.hasPendingIssue
                                ? 'bg-amber-50/70 hover:bg-amber-50'
                                : ev.isLate
                                ? 'bg-amber-50/35 hover:bg-amber-50/60'
                                : 'hover:bg-slate-50/70'
                            }
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <Avatar employee={emp} size="xs" showStatus={false} />
                                <div>
                                  <div className="font-bold text-slate-800">{emp?.name || 'Nhân viên'}</div>
                                  <div className="text-[10px] text-slate-400">{emp?.department}</div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                              {formatDateVi(rec.date)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap font-mono">
                              <span className="font-bold text-slate-800">{rec.checkIn || '--:--'}</span>
                              <span className="text-slate-400 mx-1">→</span>
                              <span className={rec.checkOut ? 'font-bold text-slate-700' : 'text-rose-600 font-semibold'}>
                                {rec.checkOut || 'Chưa ra'}
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-mono text-slate-700 font-semibold">{inDist}</div>
                              <span
                                className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${
                                  ev.isGeofenceValid ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {ev.isGeofenceValid ? (
                                  <>
                                    <Check className="w-2.5 h-2.5" /> Đạt ≤ {locConfig.radiusMeters}m
                                  </>
                                ) : (
                                  <>
                                    <AlertTriangle className="w-2.5 h-2.5" /> Vượt bán kính
                                  </>
                                )}
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-mono font-bold text-slate-800">{ev.workedHours}h</div>
                              <div className="text-[10px] font-extrabold text-emerald-700">
                                {ev.effectiveDayCredit} công {rec.hrVerified ? '✓' : ''}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex flex-wrap gap-1">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    rec.status === 'leave'
                                      ? 'bg-indigo-100 text-indigo-700'
                                      : rec.status === 'remote'
                                      ? 'bg-sky-100 text-sky-700'
                                      : ev.isLate
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-emerald-100 text-emerald-700'
                                  }`}
                                >
                                  {rec.status === 'leave'
                                    ? 'Nghỉ phép'
                                    : rec.status === 'remote'
                                    ? 'Từ xa'
                                    : ev.isLate
                                    ? 'Đi muộn'
                                    : 'Đúng giờ'}
                                </span>
                                {ev.hasTimeConflict && (
                                  <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                                    Sai giờ ra
                                  </span>
                                )}
                              </div>
                            </td>
                            {canVerifyAttendance && (
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {emp && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCheckingAttEmp(emp);
                                      setCheckingAttPeriod(rec.date.slice(0, 7) || currentMonthStr);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px]"
                                  >
                                    Check / Duyệt
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Monthly Timesheet & Annual Leave Quota Summary (Linked to Real Web Attendance Data) */}
            <div className="lg:col-span-12 bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Bảng Tổng hợp Công Thực tế &amp; Quỹ Phép Năm ({formatMonthVi(summaryPeriod)})
                </h3>
                <p className="text-xs text-slate-500">
                  Tổng hợp trực tiếp từ dữ liệu chấm công GPS trên web • Liên thông sang Bảng tính lương
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Chọn tháng tổng hợp công"
                  value={summaryPeriod}
                  onChange={(e) => setSummaryPeriod(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none"
                >
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthVi(m)} ({attendance.filter((a) => a.date.startsWith(m)).length} bản ghi)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setTab('payroll')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-2xs"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  Sang Bảng tính Lương
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportToExcelCsv(
                      `1tech-bang-cong-va-phep-${summaryPeriod}.csv`,
                      [
                        'Mã NV',
                        'Họ tên',
                        'Phòng ban',
                        'Kỳ công',
                        'Công chuẩn',
                        'Công thực tế web',
                        'Giờ làm (h)',
                        'Đi muộn',
                        'Cần kiểm tra',
                        'Tổng phép',
                        'Đã nghỉ',
                        'Phép còn',
                      ],
                      monthlySummaries.map((s) => {
                        const emp = s.employee;
                        const seniority = emp.seniorityBonusLeave ?? Math.floor(emp.yearsOfService / 5);
                        const quota = (emp.leaveQuota ?? 12) + seniority;
                        const used = emp.leaveUsed ?? 2;
                        return [
                          emp.code,
                          emp.name,
                          emp.department,
                          summaryPeriod,
                          s.standardWorkDays,
                          s.totalPayableDays,
                          s.totalWorkedHours,
                          s.lateCount,
                          s.unverifiedIssueCount,
                          quota,
                          used,
                          Math.max(0, quota - used),
                        ];
                      })
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  Xuất Excel Bảng công
                </button>
              </div>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                  <th className="py-3 px-4">Nhân sự</th>
                  <th className="py-3 px-4">Công thực tế / Chuẩn</th>
                  <th className="py-3 px-4">Tổng giờ làm</th>
                  <th className="py-3 px-4">Đi muộn / Cần check</th>
                  <th className="py-3 px-4">Phép năm + Thâm niên</th>
                  <th className="py-3 px-4">Phép còn lại</th>
                  {canVerifyAttendance && <th className="py-3 px-4 text-right">Đối soát</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlySummaries.map((s) => {
                  const emp = s.employee;
                  const seniority = emp.seniorityBonusLeave ?? Math.floor(emp.yearsOfService / 5);
                  const totalQuota = (emp.leaveQuota ?? 12) + seniority;
                  const usedLeave = emp.leaveUsed ?? 2;
                  const remain = Math.max(0, totalQuota - usedLeave);
                  return (
                    <tr
                      key={emp.id}
                      className={s.unverifiedIssueCount > 0 ? 'bg-amber-50/40' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{emp.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {emp.code} • {emp.department}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-extrabold text-slate-800">
                        {s.totalPayableDays} / {s.standardWorkDays} ngày
                        <span className="ml-1.5 text-[10px] font-semibold text-slate-400">
                          ({s.attendanceDaysCount} bản ghi)
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-blue-700">{s.totalWorkedHours}h</td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold ${
                              s.lateCount > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            Muộn {s.lateCount} lần
                          </span>
                          {s.unverifiedIssueCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">
                              {s.unverifiedIssueCount} lỗi cần check
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {emp.leaveQuota ?? 12} + {seniority} ngày (Đã nghỉ {usedLeave})
                      </td>
                      <td className="py-3 px-4 font-extrabold text-blue-700">{remain} ngày</td>
                      {canVerifyAttendance && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setCheckingAttEmp(emp);
                              setCheckingAttPeriod(summaryPeriod);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            Check công
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      )}

      {/* TAB 2B: HR LABOR CONTRACTS */}
      {tab === 'contracts' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Quản lý Hợp đồng Lao động (HĐLĐ)</h3>
              <p className="text-xs text-slate-500">
                Theo dõi hiệu lực hợp đồng, gia hạn, thanh lý & tự động cảnh báo hợp đồng sắp hết hạn
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewContractModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              Tạo HĐLĐ mới
            </button>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                <th className="py-3 px-4">Số HĐ</th>
                <th className="py-3 px-4">Nhân sự</th>
                <th className="py-3 px-4">Loại hợp đồng</th>
                <th className="py-3 px-4">Hiệu lực</th>
                <th className="py-3 px-4">Lương HĐ</th>
                <th className="py-3 px-4">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hrContracts.map((ct) => {
                const emp = employees.find((e) => e.id === ct.employeeId);
                const isExpiring = ct.status === 'Sắp hết hạn';
                return (
                  <tr key={ct.id} className={isExpiring ? 'bg-rose-50/70' : 'hover:bg-slate-50/70'}>
                    <td className="py-3 px-4 font-extrabold text-blue-600">
                      <div>{ct.code}</div>
                      {isExpiring && (
                        <span className="inline-flex items-center gap-0.5 mt-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                          <AlertTriangle className="w-2.5 h-2.5" /> Sắp hết hạn
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{emp?.name || ct.employeeId}</div>
                      <div className="text-[11px] text-slate-400">{emp?.department}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-700">{ct.type}</td>
                    <td className="py-3 px-4 text-slate-600">
                      {ct.startDate} → {ct.endDate || 'Không thời hạn'}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">{ct.salary.toLocaleString('vi-VN')} đ</td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Trạng thái ${ct.code}`}
                        value={ct.status}
                        onChange={(e) => updateHrContractStatus(ct.id, e.target.value as HrContract['status'])}
                        className={`px-2.5 py-1 rounded-lg border font-bold ${
                          isExpiring
                            ? 'bg-rose-100 border-rose-300 text-rose-800'
                            : ct.status === 'Đang hiệu lực'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-100 border-slate-200 text-slate-600'
                        }`}
                      >
                        <option value="Đang hiệu lực">Đang hiệu lực</option>
                        <option value="Sắp hết hạn">Sắp hết hạn</option>
                        <option value="Đã thanh lý">Đã thanh lý</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: PAYROLL & ATTENDANCE VERIFICATION */}
      {tab === 'payroll' && <PayrollSection />}

      {/* TAB 4: OKR / KPI */}
      {tab === 'okr' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              title: 'OKR Công ty Q4: Đạt 15 tỷ doanh thu mới từ gói 1Tech Enterprise',
              owner: 'Nguyễn Minh Quân',
              progress: 82,
              krs: [
                'Chốt 12 hợp đồng Enterprise > 500 user (10/12)',
                'Tỷ lệ gia hạn khách hàng đạt 95% (96%)',
              ],
            },
            {
              title: 'OKR Sản phẩm: Ra mắt 1Tech Social & 1Chat thế hệ mới',
              owner: 'Lê Hoàng Nam',
              progress: 91,
              krs: [
                'Đạt 98% tỷ lệ nhân viên tương tác hàng ngày trên ESN (94%)',
                'Tính năng chuyển tin nhắn thành công việc giảm 40% thời gian giao việc',
              ],
            },
            {
              title: 'OKR Nhân sự: Giữ chân nhân tài & Nâng cao gắn kết văn hóa',
              owner: 'Trần Thu Hà',
              progress: 88,
              krs: [
                'Điểm khảo sát hài lòng nội bộ eNPS > 75 (Hiện tại: 79)',
                '100% nhân sự xác nhận quy chế mới qua Mạng nội bộ',
              ],
            },
            {
              title: 'OKR Kinh doanh 1CRM: Tăng tốc độ chuyển đổi Lead-to-Deal',
              owner: 'Phạm Khánh Linh',
              progress: 104,
              krs: [
                'Doanh số cá nhân & đội nhóm vượt 104% chỉ tiêu tháng 10',
                'Thời gian phản hồi khách hàng tiềm năng dưới 15 phút',
              ],
            },
          ].map((okr, i) => (
            <div key={i} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">{okr.title}</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-extrabold shrink-0">
                  {okr.progress}%
                </span>
              </div>
              <div className="text-xs text-slate-500 font-semibold">Chủ sở hữu: {okr.owner}</div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${Math.min(100, okr.progress)}%` }} />
              </div>
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                {okr.krs.map((kr, j) => (
                  <div key={j} className="flex items-center gap-2 text-xs text-slate-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{kr}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 5: RECRUITMENT (1AI TALENT) */}
      {tab === 'recruitment' && <TalentSection />}

      {/* Employee Detail Modal */}
      <Modal
        open={!!selectedEmp}
        onClose={() => setSelectedEmp(null)}
        title="Hồ sơ Nhân sự Chi tiết (1HRM)"
        subtitle={selectedEmp ? `${selectedEmp.code} • ${selectedEmp.contractType}` : undefined}
      >
        {selectedEmp && (
          <div className="p-6 space-y-4 text-xs">
            <div className="flex items-center gap-4">
              <Avatar employee={selectedEmp} size="xl" />
              <div>
                <h4 className="text-base font-extrabold text-slate-900">{selectedEmp.name}</h4>
                <p className="font-semibold text-blue-600">{selectedEmp.role}</p>
                <p className="text-slate-500">{selectedEmp.department} • {selectedEmp.branch}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div><span className="text-slate-400 block">Ngày gia nhập</span><strong>{selectedEmp.joinDate}</strong></div>
              <div><span className="text-slate-400 block">Loại hợp đồng</span><strong>{selectedEmp.contractType}</strong></div>
              <div><span className="text-slate-400 block">Email</span><strong>{selectedEmp.email}</strong></div>
              <div><span className="text-slate-400 block">Điện thoại</span><strong>{selectedEmp.phone}</strong></div>
            </div>
            <div>
              <div className="font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <Laptop className="w-4 h-4 text-blue-600" /> Tài sản công ty đang cấp phát:
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedEmp.assets.map((a, i) => (
                  <span key={i} className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-800 font-semibold">
                    {a}
                  </span>
                ))}
              </div>
            </div>
            {selectedEmp.id !== currentUser.id && canAccessModule('chat') && (
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    const targetId = selectedEmp.id;
                    setSelectedEmp(null);
                    startDirectCallWithUser(targetId, 'audio');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  <Phone className="w-4 h-4" />
                  Gọi thoại ngay
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetId = selectedEmp.id;
                    setSelectedEmp(null);
                    startDirectCallWithUser(targetId, 'video');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold"
                >
                  <Video className="w-4 h-4" />
                  Gọi Video Call
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Attendance Check Modal for Tab 2 */}
      <AttendanceCheckModal
        open={Boolean(checkingAttEmp)}
        onClose={() => setCheckingAttEmp(null)}
        employee={checkingAttEmp}
        period={checkingAttPeriod}
        canEdit={canVerifyAttendance}
      />

      {/* New HR Contract Modal */}
      <Modal
        open={showNewContractModal}
        onClose={() => setShowNewContractModal(false)}
        title="Tạo mới Hợp đồng Lao động (1HRM)"
      >
        <form onSubmit={handleCreateHrContract} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Nhân sự ký hợp đồng</label>
            <select
              value={cEmpId}
              onChange={(e) => setCEmpId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.code})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Loại hợp đồng</label>
              <select
                value={cType}
                onChange={(e) => setCType(e.target.value as HrContract['type'])}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="HĐ Thử việc">HĐ Thử việc</option>
                <option value="HĐ Xác định 1 năm">HĐ Xác định 1 năm</option>
                <option value="HĐ Không xác định thời hạn">HĐ Không xác định thời hạn</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Mức lương HĐ (VNĐ)</label>
              <input
                type="number"
                value={cSalary}
                onChange={(e) => setCSalary(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Ngày hiệu lực</label>
              <input
                type="date"
                value={cStart}
                onChange={(e) => setCStart(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Ngày hết hạn</label>
              <input
                type="date"
                disabled={cType === 'HĐ Không xác định thời hạn'}
                value={cEnd}
                onChange={(e) => setCEnd(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 disabled:bg-slate-100"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewContractModal(false)} className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
              Lưu Hợp đồng LĐ
            </button>
          </div>
        </form>
      </Modal>

      {/* OFFICE LOCATION & 2M GEOFENCE CONFIG MODAL */}
      <Modal
        open={showLocationModal}
        onClose={() => setShowLocationModal(false)}
        title="Cấu hình Tọa độ GPS Văn phòng & Bán kính Chấm công"
        subtitle="Lưu trữ vĩnh viễn vào CSDL SQLite • Áp dụng cho toàn bộ nhân sự 1Tech"
      >
        <form onSubmit={handleSaveLocationConfig} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Tên địa điểm văn phòng</label>
            <input
              type="text"
              required
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              placeholder="Văn phòng Trụ sở chính 1Tech..."
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 outline-none focus:border-blue-500 font-semibold"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Địa chỉ chi tiết</label>
            <input
              type="text"
              required
              value={locAddress}
              onChange={(e) => setLocAddress(e.target.value)}
              placeholder="Tầng 8, Tòa nhà Diamond Flower..."
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Vĩ độ (Latitude)</label>
              <input
                type="number"
                step="0.000001"
                required
                value={locLat}
                onChange={(e) => setLocLat(parseFloat(e.target.value))}
                className="w-full px-3.5 py-2 text-xs font-mono rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Kinh độ (Longitude)</label>
              <input
                type="number"
                step="0.000001"
                required
                value={locLng}
                onChange={(e) => setLocLng(parseFloat(e.target.value))}
                className="w-full px-3.5 py-2 text-xs font-mono rounded-xl border border-slate-200 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Bán kính chấm công cho phép (mét) <span className="text-emerald-600 font-extrabold">(Mặc định: 2 mét)</span>
            </label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="5000"
              required
              value={locRadius}
              onChange={(e) => setLocRadius(parseFloat(e.target.value))}
              className="w-full px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Nhân viên chỉ được chấm công thành công khi đứng cách tọa độ này ≤ <strong>{locRadius} mét</strong>.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-3">
            <div>
              <div className="font-extrabold text-blue-900">Lấy tọa độ GPS thiết bị hiện tại</div>
              <div className="text-[10px] text-blue-700">Tự động điền vĩ độ/kinh độ chính xác cao từ GPS của bạn</div>
            </div>
            <button
              type="button"
              onClick={handleCaptureOfficeLocation}
              disabled={locCapturing}
              className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shrink-0 flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${locCapturing ? 'animate-spin' : ''}`} />
              {locCapturing ? 'Đang đọc...' : '🎯 Lấy GPS này'}
            </button>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowLocationModal(false)}
              className="px-4 py-2 rounded-xl font-bold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors shadow-xs"
            >
              Lưu Cấu hình SQLite
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
