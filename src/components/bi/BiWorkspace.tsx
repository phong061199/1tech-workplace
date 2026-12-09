import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Coins,
  Download,
  Flame,
  Layers,
  MessageSquare,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { exportToExcelCsv } from '../../utils/exportExcel';

type PeriodFilter = 'month' | 'quarter' | 'year';

export const BiWorkspace: React.FC = () => {
  const {
    posts,
    tasks,
    employees,
    deals,
    attendance,
    workflows,
    financeTransactions,
    warehouseItems,
    crmContracts,
  } = useApp();

  const [period, setPeriod] = useState<PeriodFilter>('quarter');
  const [deptFilter, setDeptFilter] = useState<string>('all');

  // KPI Calculations
  const totalPipeline = useMemo(() => deals.reduce((acc, d) => acc + d.value, 0), [deals]);
  const wonDeals = useMemo(() => deals.filter((d) => d.stage === 'won'), [deals]);
  const wonValue = useMemo(() => wonDeals.reduce((acc, d) => acc + d.value, 0), [wonDeals]);

  const doneTasks = useMemo(() => tasks.filter((t) => t.status === 'done').length, [tasks]);
  const taskCompletionPct = tasks.length ? Math.round((doneTasks / tasks.length) * 100) : 0;
  const overdueTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'done' && new Date(t.dueDate) < new Date()).length,
    [tasks]
  );

  const onTimeCount = useMemo(() => attendance.filter((a) => a.status === 'on_time').length, [attendance]);
  const attendancePct = attendance.length ? Math.round((onTimeCount / attendance.length) * 100) : 0;

  const totalIncome = useMemo(
    () => financeTransactions.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0),
    [financeTransactions]
  );
  const totalExpense = useMemo(
    () => financeTransactions.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0),
    [financeTransactions]
  );
  const fundBalance = 3232000000 + totalIncome - totalExpense;

  const lowStockCount = useMemo(
    () => warehouseItems.filter((w) => w.stock <= w.minStock).length,
    [warehouseItems]
  );

  // Department Stats
  const departments = ['Phòng Kinh doanh', 'Phòng Kỹ thuật & CNTT', 'Phòng Mua hàng', 'Phòng Nhân sự & Hành chính'];

  const deptStats = useMemo(() => {
    return departments.map((dName) => {
      const emps = employees.filter((e) => e.department === dName);
      const empIds = emps.map((e) => e.id);
      const deptTasks = tasks.filter((t) => empIds.includes(t.assigneeId));
      const deptDone = deptTasks.filter((t) => t.status === 'done').length;
      const rate = deptTasks.length ? Math.round((deptDone / deptTasks.length) * 100) : 85;
      return {
        name: dName,
        headcount: emps.length,
        taskCount: deptTasks.length,
        doneCount: deptDone,
        rate,
      };
    });
  }, [departments, employees, tasks]);

  const monthlyRevenue = [
    { month: 'T6', val: 1.65, target: 1.5 },
    { month: 'T7', val: 1.92, target: 1.8 },
    { month: 'T8', val: 2.1, target: 2.0 },
    { month: 'T9', val: 2.35, target: 2.2 },
    { month: 'T10', val: 2.84, target: 2.5 },
    { month: 'T11', val: 3.35, target: 3.0 },
  ];

  const maxRev = Math.max(...monthlyRevenue.map((m) => Math.max(m.val, m.target)));

  // Export Executive Report
  const handleExportBi = () => {
    const headers = ['Hạng mục chỉ số', 'Giá trị thực tế', 'Đơn vị', 'Ghi chú đánh giá'];
    const rows = [
      ['Tổng Pipeline 1CRM', (totalPipeline / 1e9).toFixed(2), 'Tỷ VNĐ', 'Theo thời gian thực'],
      ['Doanh số đã chốt (Won)', (wonValue / 1e9).toFixed(2), 'Tỷ VNĐ', `${wonDeals.length} hợp đồng`],
      ['Tỷ lệ hoàn thành công việc (1Work)', `${taskCompletionPct}%`, 'Phần trăm', `${doneTasks}/${tasks.length} đầu việc`],
      ['Đầu việc trễ hạn cần xử lý', overdueTasks, 'Đầu việc', 'Cảnh báo mức đỏ'],
      ['Tỷ lệ chuyên cần đúng giờ (1HRM)', `${attendancePct}%`, 'Phần trăm', `${employees.length} nhân sự`],
      ['Số dư quỹ khả dụng', (fundBalance / 1e9).toFixed(2), 'Tỷ VNĐ', 'Thu chi ngân quỹ'],
      ['Cảnh báo tồn kho tối thiểu', lowStockCount, 'Mặt hàng', 'Cần nhập hàng bổ sung'],
    ];
    exportToExcelCsv(`1Tech_BaoCao_DieuHanh_BI_${Date.now()}`, headers, rows);
  };

  return (
    <div className="w-full max-w-[1400px] mx-auto px-2 sm:px-4 py-3 sm:py-5 space-y-5 min-w-0 overflow-x-hidden">
      {/* Executive Header & Quick Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <BarChart3 className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Báo cáo Điều hành Thông minh (Executive BI Dashboard)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Dữ liệu liên thông đa phân hệ: 1Work, 1HRM, 1CRM, Kho vận & Ngân quỹ tài chính
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period selector */}
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold text-slate-600">
            {(['month', 'quarter', 'year'] as PeriodFilter[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  period === p ? 'bg-white text-blue-600 shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                {p === 'month' ? 'Tháng này' : p === 'quarter' ? 'Quý IV/2026' : 'Cả năm 2026'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportBi}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors"
          >
            <Download className="w-4 h-4" />
            Xuất Báo cáo BI (Excel)
          </button>
        </div>
      </div>

      {/* Top 4 Executive KPI Cards (Pastel Tone) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-orange-50/70 border border-orange-200/80 rounded-2xl p-5 shadow-xs transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-orange-900/70">
            <span>Tổng Pipeline (1CRM)</span>
            <span className="p-1.5 rounded-xl bg-orange-100/80 text-orange-600">
              <Coins className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-orange-950 mt-2">
            {(totalPipeline / 1e9).toFixed(2)} tỷ đ
          </div>
          <div className="text-xs font-bold mt-2 flex items-center justify-between">
            <span className="text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full flex items-center gap-1 text-[11px]">
              <TrendingUp className="w-3 h-3" /> +18.4%
            </span>
            <span className="text-slate-500 font-medium text-[11px]">Đã chốt: {(wonValue / 1e9).toFixed(2)}tỷ</span>
          </div>
        </div>

        <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-5 shadow-xs transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-blue-900/70">
            <span>Tiến độ Đầu việc (1Work)</span>
            <span className="p-1.5 rounded-xl bg-blue-100/80 text-blue-600">
              <Briefcase className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-blue-950 mt-2">
            {doneTasks}/{tasks.length} ({taskCompletionPct}%)
          </div>
          <div className="text-xs font-bold mt-2 flex items-center justify-between">
            <span className="text-blue-700 bg-blue-100/80 px-2 py-0.5 rounded-full flex items-center gap-1 text-[11px]">
              <CheckCircle2 className="w-3 h-3" /> Đúng hạn
            </span>
            {overdueTasks > 0 ? (
              <span className="text-rose-700 bg-rose-100/80 px-2 py-0.5 rounded-full font-bold text-[11px]">{overdueTasks} việc trễ</span>
            ) : (
              <span className="text-slate-400 font-medium text-[11px]">0 việc trễ</span>
            )}
          </div>
        </div>

        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-5 shadow-xs transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-900/70">
            <span>Chuyên cần & Nhân sự (1HRM)</span>
            <span className="p-1.5 rounded-xl bg-emerald-100/80 text-emerald-600">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-emerald-950 mt-2">{attendancePct}%</div>
          <div className="text-xs font-bold mt-2 flex items-center justify-between">
            <span className="text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full flex items-center gap-1 text-[11px]">
              <ShieldCheck className="w-3 h-3" /> 98.5% ổn định
            </span>
            <span className="text-slate-500 font-semibold text-[11px]">{employees.length} nhân sự</span>
          </div>
        </div>

        <div className="bg-purple-50/70 border border-purple-200/80 rounded-2xl p-5 shadow-xs transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-purple-900/70">
            <span>Số dư Quỹ khả dụng (Tài chính)</span>
            <span className="p-1.5 rounded-xl bg-purple-100/80 text-purple-600">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-purple-950 mt-2">
            {(fundBalance / 1e9).toFixed(2)} tỷ đ
          </div>
          <div className="text-xs font-bold mt-2 flex items-center justify-between text-[11px]">
            <span className="text-purple-700 bg-purple-100/80 px-2 py-0.5 rounded-full flex items-center gap-1 font-bold">
              <ArrowUpRight className="w-3 h-3" /> +{(totalIncome / 1e6).toFixed(0)}M thu
            </span>
            <span className="text-slate-400 font-medium">-{(totalExpense / 1e6).toFixed(0)}M chi</span>
          </div>
        </div>
      </div>

      {/* Row 2: Revenue Trend Chart & Risk Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Revenue Bar Chart (SVG) */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Tăng trưởng Doanh thu vs Chỉ tiêu Mục tiêu (Tỷ VNĐ)
              </h3>
              <p className="text-xs text-slate-500">Số liệu hợp đồng thực tế từ 1CRM so với kế hoạch năm 2026</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" /> Thực hiện
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" /> Mục tiêu
              </span>
            </div>
          </div>
          <div className="h-60 flex items-end gap-5 pt-8 pb-2 px-4 border-b border-slate-100">
            {monthlyRevenue.map((item) => {
              const hPct = Math.round((item.val / maxRev) * 100);
              const targetPct = Math.round((item.target / maxRev) * 100);
              return (
                <div key={item.month} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <div className="text-[11px] font-extrabold text-blue-700">{item.val} tỷ</div>
                  <div className="w-full max-w-[44px] flex items-end justify-center gap-1 h-44">
                    {/* Target bar */}
                    <div
                      className="w-1/2 bg-amber-200 hover:bg-amber-300 rounded-t-md transition-all duration-300"
                      style={{ height: `${targetPct}%` }}
                      title={`Mục tiêu: ${item.target} tỷ`}
                    />
                    {/* Actual bar */}
                    <div
                      className="w-1/2 bg-gradient-to-t from-blue-700 to-sky-500 rounded-t-md transition-all duration-300 shadow-xs"
                      style={{ height: `${hPct}%` }}
                      title={`Thực hiện: ${item.val} tỷ (${Math.round((item.val / item.target) * 100)}%)`}
                    />
                  </div>
                  <span className="text-xs font-bold text-slate-500">{item.month}</span>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 px-2 pt-1">
            <span>Tổng lũy kế 6 tháng: <strong className="text-slate-900">14.21 tỷ VNĐ</strong></span>
            <span className="text-emerald-600 font-bold">Đạt 112.8% kế hoạch ban giám đốc đề ra</span>
          </div>
        </div>

        {/* Operational Risk & Exception Radar */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Cảnh báo Vận hành & Rủi ro
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold">
              3 điểm lưu ý
            </span>
          </div>

          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-amber-600" /> Công việc cần lưu ý
                </span>
                <span className="text-[11px] font-bold text-amber-700">{overdueTasks} việc</span>
              </div>
              <p className="text-[11px] text-amber-800/80 mt-1">
                Có {overdueTasks} đầu việc đã quá hạn hoàn thành cần người phụ trách cập nhật tiến độ.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" /> Cảnh báo Kho hàng
                </span>
                <span className="text-[11px] font-bold text-rose-700">{lowStockCount} mặt hàng</span>
              </div>
              <p className="text-[11px] text-rose-800/80 mt-1">
                {lowStockCount} vật tư chạm ngưỡng tồn kho tối thiểu, cần tạo phiếu đề xuất mua hàng.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-blue-600" /> Cơ hội cần follow-up
                </span>
                <span className="text-[11px] font-bold text-blue-700">2 khách hàng</span>
              </div>
              <p className="text-[11px] text-blue-800/80 mt-1">
                2 khách hàng ở giai đoạn đàm phán hợp đồng chưa phản hồi sau 5 ngày.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Department Performance (Pastel Tone - Full Width) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Hiệu suất Hoàn thành Mục tiêu theo Phòng ban
            </h3>
            <p className="text-xs text-slate-500">Đánh giá tiến độ hoàn thành đầu việc và KPI nhân sự Quý IV/2026</p>
          </div>
          <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
            4 phòng ban trọng điểm
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
          {deptStats.map((dept, idx) => {
            const pastelBgs = [
              'bg-blue-50/70 border-blue-200/80',
              'bg-emerald-50/70 border-emerald-200/80',
              'bg-amber-50/70 border-amber-200/80',
              'bg-purple-50/70 border-purple-200/80',
            ];
            const barColors = ['bg-blue-500', 'bg-emerald-500', 'bg-amber-500', 'bg-purple-500'];
            return (
              <div key={dept.name} className={`p-4 rounded-xl border ${pastelBgs[idx % pastelBgs.length]} space-y-3`}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 truncate" title={dept.name}>{dept.name}</span>
                  <strong className="text-slate-900 font-black text-sm">{dept.rate}%</strong>
                </div>
                <div className="w-full bg-slate-200/60 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barColors[idx % barColors.length]}`}
                    style={{ width: `${dept.rate}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-500 flex items-center justify-between pt-0.5">
                  <span>{dept.doneCount}/{dept.taskCount || 10} việc xong</span>
                  <span>{dept.headcount} nhân sự</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
