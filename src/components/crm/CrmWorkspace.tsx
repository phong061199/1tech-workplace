import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  BarChart2,
  Bell,
  Gift,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  FileCheck2,
  Flame,
  Layers,
  Package,
  Phone,
  PieChart,
  Plus,
  RefreshCw,
  Star,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CrmContract, CrmDeal, WarehouseItem } from '../../types';
import { exportToExcelCsv } from '../../utils/exportExcel';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';

type CrmTab = 'report' | 'pipeline' | 'customers' | 'contracts' | 'inventory' | 'finance';

const STAGES: { id: CrmDeal['stage']; label: string; color: string }[] = [
  { id: 'lead', label: 'Tiếp cận (Lead)', color: 'border-slate-300' },
  { id: 'consulting', label: 'Tư vấn & Demo', color: 'border-blue-400' },
  { id: 'quoted', label: 'Đã gửi Báo giá', color: 'border-amber-400' },
  { id: 'negotiation', label: 'Đàm phán HĐ', color: 'border-purple-400' },
  { id: 'won', label: 'Chốt đơn (Won)', color: 'border-emerald-500' },
];

export const CrmWorkspace: React.FC = () => {
  const {
    deals,
    customers,
    employees,
    globalSearch,
    moveDealStage,
    createDeal,
    warehouseItems,
    adjustWarehouseStock,
    addWarehouseItem,
    crmContracts,
    createCrmContract,
    updateCrmContractStatus,
    financeTransactions,
    addFinanceTransaction,
  } = useApp();
  const [tab, setTab] = useState<CrmTab>('report');
  const [showNewDealModal, setShowNewDealModal] = useState(false);
  const [showNewContractModal, setShowNewContractModal] = useState(false);
  const [showNewWarehouseModal, setShowNewWarehouseModal] = useState(false);
  const [showNewFinanceModal, setShowNewFinanceModal] = useState(false);
  const [whFilter, setWhFilter] = useState<'all' | WarehouseItem['warehouse']>('all');
  // CRM new modals
  const [showAutoModal, setShowAutoModal] = useState(false);
  const [showKpiDetail, setShowKpiDetail] = useState<string | null>(null);
  const [showTimeline, setShowTimeline] = useState<string | null>(null); // customer name
  // Automation form state
  const [autoName, setAutoName] = useState('');
  const [autoTrigger, setAutoTrigger] = useState('birthday');
  const [autoAction, setAutoAction] = useState('send_sms');
  const [autoDelay, setAutoDelay] = useState('0');
  const [autoRules, setAutoRules] = useState([
    { id: 1, name: 'Chúc mừng sinh nhật KH', trigger: 'Sinh nhật khách hàng', action: 'Gửi SMS + Email', active: true },
    { id: 2, name: 'Nhắc gia hạn hợp đồng', trigger: '30 ngày trước hết hạn HĐ', action: 'Thông báo cho Sales', active: true },
    { id: 3, name: 'Cảnh báo deal nguội', trigger: 'Không tương tác > 7 ngày', action: 'Gửi cảnh báo cho Sales', active: false },
  ]);

  const [dTitle, setDTitle] = useState('');
  const [dCompany, setDCompany] = useState('');
  const [dContact, setDContact] = useState('');
  const [dPhone, setDPhone] = useState('');
  const [dValue, setDValue] = useState('350000000');

  // Contract form
  const [ctCustomer, setCtCustomer] = useState('Tập đoàn An Phú');
  const [ctTitle, setCtTitle] = useState('');
  const [ctValue, setCtValue] = useState('450000000');
  const [ctExpiry, setCtExpiry] = useState('2027-11-12');

  // Warehouse item form
  const [wSku, setWSku] = useState('');
  const [wName, setWName] = useState('');
  const [wHouse, setWHouse] = useState<WarehouseItem['warehouse']>('Kho Hà Nội');
  const [wUnit, setWUnit] = useState('Bộ');
  const [wStock, setWStock] = useState('12');
  const [wMinStock, setWMinStock] = useState('5');
  const [wPrice, setWPrice] = useState('4500000');

  // Finance txn form
  const [fType, setFType] = useState<'income' | 'expense'>('income');
  const [fCategory, setFCategory] = useState('Thu tiền hợp đồng 1CRM');
  const [fDesc, setFDesc] = useState('');
  const [fAmount, setFAmount] = useState('150000000');

  const filteredDeals = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return deals;
    return deals.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.companyName.toLowerCase().includes(q) ||
        d.contactName.toLowerCase().includes(q)
    );
  }, [deals, globalSearch]);

  const totalPipelineValue = deals.reduce((acc, d) => acc + d.value, 0);
  const wonValue = deals.filter((d) => d.stage === 'won').reduce((acc, d) => acc + d.value, 0);

  const handleCreateDeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dTitle.trim() || !dCompany.trim()) return;
    createDeal(dTitle.trim(), dCompany.trim(), dContact.trim() || 'Đại diện DN', dPhone.trim() || '0900 000 000', Number(dValue) || 0);
    setDTitle('');
    setDCompany('');
    setDContact('');
    setDPhone('');
    setShowNewDealModal(false);
  };

  const totalIncome = financeTransactions.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
  const totalExpense = financeTransactions.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
  const fundBalance = 3232000000 + totalIncome - totalExpense;
  const lowStockCount = warehouseItems.filter((w) => w.stock <= w.minStock).length;

  const handleCreateContract = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ctTitle.trim()) return;
    createCrmContract({
      customerName: ctCustomer,
      title: ctTitle.trim(),
      value: Number(ctValue) || 0,
      signedDate: '2026-11-12',
      expiryDate: ctExpiry,
      status: 'Chờ ký duyệt',
    });
    setCtTitle('');
    setShowNewContractModal(false);
  };

  const handleCreateWarehouseItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wName.trim()) return;
    addWarehouseItem({
      sku: wSku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
      name: wName.trim(),
      warehouse: wHouse,
      unit: wUnit.trim() || 'Cái',
      stock: Number(wStock) || 0,
      minStock: Number(wMinStock) || 5,
      unitPrice: Number(wPrice) || 0,
    });
    setWSku('');
    setWName('');
    setShowNewWarehouseModal(false);
  };

  const handleCreateFinanceTxn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fDesc.trim()) return;
    addFinanceTransaction({
      type: fType,
      category: fCategory,
      description: fDesc.trim(),
      amount: Number(fAmount) || 0,
      date: '2026-11-12',
    });
    setFDesc('');
    setShowNewFinanceModal(false);
  };

  return (
    <div className="w-full max-w-[1400px] mx-auto px-2 sm:px-4 py-3 sm:py-5 space-y-5 min-w-0 overflow-x-hidden">
      {/* Sub-navigation + Summary KPI */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 -mx-1 px-1 no-scrollbar w-full md:w-auto">
          {[
            { id: 'report' as CrmTab, label: 'Báo cáo 360°', icon: BarChart2 },
            { id: 'pipeline' as CrmTab, label: 'Phễu Cơ hội', icon: Layers },
            { id: 'customers' as CrmTab, label: 'Khách hàng', icon: Building2 },
            { id: 'contracts' as CrmTab, label: 'Hợp đồng', icon: FileCheck2 },
            { id: 'inventory' as CrmTab, label: 'Kho & Tồn kho', icon: Package, badge: lowStockCount },
            { id: 'finance' as CrmTab, label: 'Thu chi & Sổ quỹ', icon: Coins },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold shrink-0 transition-colors ${
                  active ? 'bg-orange-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {item.label}
                {item.badge !== undefined && item.badge > 0 && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active ? 'bg-white text-orange-700' : 'bg-rose-500 text-white'}`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="text-xs px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-slate-500">Tổng Pipeline: </span>
            <strong className="text-slate-900">{(totalPipelineValue / 1e9).toFixed(2)} tỷ đ</strong>
            <span className="mx-2 text-slate-300">|</span>
            <span className="text-emerald-700 font-bold">Đã chốt: {(wonValue / 1e9).toFixed(2)} tỷ đ</span>
          </div>
          {tab === 'contracts' ? (
            <button
              type="button"
              onClick={() => setShowNewContractModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              Tạo Hợp đồng mới
            </button>
          ) : tab === 'inventory' ? (
            <button
              type="button"
              onClick={() => setShowNewWarehouseModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              Thêm Vật tư / Hàng hóa
            </button>
          ) : tab === 'finance' ? (
            <button
              type="button"
              onClick={() => setShowNewFinanceModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              Lập Phiếu Thu / Chi
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowNewDealModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              Thêm cơ hội
            </button>
          )}
        </div>
      </div>

      {/* TAB 0: BÁO CÁO 360° TÌNH HÌNH KINH DOANH */}
      {tab === 'report' && (() => {
        // --- Computed report data ---
        const wonDeals = deals.filter((d) => d.stage === 'won');
        const totalCustomers = customers.length;
        const newCustomers = 36;        // simulate monthly new customers
        const purchasingCustomers = wonDeals.length;
        const firstTimeBuyers = 7;
        const repeatBuyers = 29;
        const totalWonValue = wonDeals.reduce((a, d) => a + d.value, 0);
        const totalPipeline = deals.reduce((a, d) => a + d.value, 0);
        const convRate = totalPipeline > 0 ? ((totalWonValue / totalPipeline) * 100).toFixed(1) : '0';

        // Monthly revenue target vs actual (ty dong)
        const monthlyData = [
          { m: 1, target: 450, actual: 480 },
          { m: 2, target: 480, actual: 490 },
          { m: 3, target: 500, actual: 760 },
          { m: 4, target: 520, actual: 620 },
          { m: 5, target: 540, actual: 580 },
          { m: 6, target: 560, actual: 610 },
          { m: 7, target: 700, actual: 900 },
          { m: 8, target: 720, actual: 820 },
          { m: 9, target: 740, actual: 850 },
          { m: 10, target: 760, actual: 880 },
          { m: 11, target: 800, actual: 760 },
          { m: 12, target: 850, actual: 980 },
        ];
        const maxY = 1000;

        // Top salesperson
        const topSales = [
          { name: 'Nguyễn Thị Thanh Hà', dept: 'Phòng KD 01', amount: 450000000, empId: 'emp-4' },
          { name: 'Nguyễn Nhật Linh',    dept: 'Phòng KD 01', amount: 350000000, empId: 'emp-1' },
          { name: 'Trần Minh Trang',     dept: 'Phòng KD 02', amount: 320000000, empId: 'emp-3' },
          { name: 'Phạm Thị Yến',        dept: 'Phòng KD 02', amount: 300000000, empId: 'emp-2' },
        ];

        // Helper: polar to cartesian for SVG arcs
        const polarToCartesian = (cx: number, cy: number, r: number, deg: number) => {
          const rad = (deg * Math.PI) / 180;
          return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
        };

        // Source breakdown (donut data)
        const sources = [
          { label: 'Khách tự tìm đến', pct: 9.4, color: '#6366f1' },
          { label: 'Nhân viên kinh doanh', pct: 35.6, color: '#f59e0b' },
          { label: 'Khách được giới thiệu', pct: 15.3, color: '#10b981' },
          { label: 'Thông qua hội thảo', pct: 20.6, color: '#3b82f6' },
          { label: 'Khác', pct: 19.1, color: '#94a3b8' },
        ];

        // Revenue by customer type
        const custTypes = [
          { label: 'Khách hàng thường', valA: 98, valB: 20, colorA: '#3b82f6', colorB: '#fbbf24' },
          { label: 'Khách hàng bán lẻ', valA: 80, valB: 30, colorA: '#3b82f6', colorB: '#fbbf24' },
          { label: 'Khách hàng đại lý', valA: 80, valB: 10, colorA: '#3b82f6', colorB: '#fbbf24' },
          { label: 'Khách CTV', valA: 70, valB: 15, colorA: '#3b82f6', colorB: '#fbbf24' },
          { label: 'Khách hàng dùng', valA: 60, valB: 8, colorA: '#3b82f6', colorB: '#fbbf24' },
        ];

        // Upcoming birthday customers
        const birthdayCustomers = [
          { name: 'Trần Thúy', date: '15/05/1993', daysLeft: '8', phone: '0901xxx' },
          { name: 'Xuân Liên', date: '05/06/1994', daysLeft: '29', phone: '0912xxx' },
          { name: 'Minh Tuấn', date: '12/06/1990', daysLeft: '11 tuổi', phone: '0938xxx' },
          { name: 'Thiện Dung', date: '20/06/1996', daysLeft: '11 tuổi', phone: '0945xxx' },
          { name: 'Phát Tài',   date: '12/09/1803', daysLeft: '11 tuổi', phone: '0922xxx' },
        ];

        // Sales capacity (open vs overdue) mock
        const salesCapacity = [
          { name: 'Tảo Văn Thiên', open: 400, overdue: 200, openPct: 67.1, overduePct: 32.3 },
          { name: 'Nguyễn Thị Thanh', open: 300, overdue: 100, openPct: 75, overduePct: 25 },
          { name: 'Trần Văn Quảng', open: 250, overdue: 50, openPct: 83, overduePct: 17 },
          { name: 'Kiều Nhật Nam', open: 200, overdue: 20, openPct: 91, overduePct: 9 },
        ];
        const maxCap = 600;

        return (
          <div className="space-y-5">
            {/* Row 1: KPI Overview Cards (Pastel Tone) */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                {
                  label: 'Tổng khách hàng',
                  value: (totalCustomers + 5227).toLocaleString(),
                  change: '+3.2%',
                  up: true,
                  bg: 'bg-indigo-50/70 border border-indigo-200/80',
                  textLabel: 'text-indigo-900/70',
                  textVal: 'text-indigo-950',
                  badge: 'bg-indigo-100/80 text-indigo-700',
                  icon: Users,
                  iconCls: 'text-indigo-600 bg-indigo-100/70',
                },
                {
                  label: 'Khách hàng tạo mới',
                  value: newCustomers.toString(),
                  change: '+8%',
                  up: true,
                  bg: 'bg-amber-50/70 border border-amber-200/80',
                  textLabel: 'text-amber-900/70',
                  textVal: 'text-amber-950',
                  badge: 'bg-amber-100/80 text-amber-700',
                  icon: Plus,
                  iconCls: 'text-amber-600 bg-amber-100/70',
                },
                {
                  label: 'Khách hàng mua hàng',
                  value: purchasingCustomers.toString(),
                  change: '+5.1%',
                  up: true,
                  bg: 'bg-emerald-50/70 border border-emerald-200/80',
                  textLabel: 'text-emerald-900/70',
                  textVal: 'text-emerald-950',
                  badge: 'bg-emerald-100/80 text-emerald-700',
                  icon: CheckCircle2,
                  iconCls: 'text-emerald-600 bg-emerald-100/70',
                },
                {
                  label: 'KH lần đầu',
                  value: firstTimeBuyers.toString(),
                  change: '19.4%',
                  up: true,
                  bg: 'bg-sky-50/70 border border-sky-200/80',
                  textLabel: 'text-sky-900/70',
                  textVal: 'text-sky-950',
                  badge: 'bg-sky-100/80 text-sky-700',
                  icon: Star,
                  iconCls: 'text-sky-600 bg-sky-100/70',
                },
                {
                  label: 'Khách hàng mua lại',
                  value: repeatBuyers.toString(),
                  change: '80.6%',
                  up: true,
                  bg: 'bg-rose-50/70 border border-rose-200/80',
                  textLabel: 'text-rose-900/70',
                  textVal: 'text-rose-950',
                  badge: 'bg-rose-100/80 text-rose-700',
                  icon: RefreshCw,
                  iconCls: 'text-rose-600 bg-rose-100/70',
                },
                {
                  label: 'Tỷ lệ chuyển đổi',
                  value: `${convRate}%`,
                  change: 'Pipeline',
                  up: true,
                  bg: 'bg-purple-50/70 border border-purple-200/80',
                  textLabel: 'text-purple-900/70',
                  textVal: 'text-purple-950',
                  badge: 'bg-purple-100/80 text-purple-700',
                  icon: Target,
                  iconCls: 'text-purple-600 bg-purple-100/70',
                },
              ].map((kpi) => {
                const KpiIcon = kpi.icon;
                return (
                  <div
                    key={kpi.label}
                    className={`${kpi.bg} rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-1.5 cursor-pointer hover:shadow-sm active:scale-[0.98] transition-all`}
                    onClick={() => setShowKpiDetail(kpi.label)}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`text-[11px] font-bold ${kpi.textLabel}`}>{kpi.label}</span>
                      <span className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${kpi.iconCls}`}>
                        <KpiIcon className="w-4 h-4" />
                      </span>
                    </div>
                    <div className={`text-2xl font-black ${kpi.textVal}`}>{kpi.value}</div>
                    <div className="flex items-center gap-1">
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${kpi.badge}`}>
                        {kpi.up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {kpi.change}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Row 2: Line Chart + Top Sales + Map/Birthday */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Line Chart: Chỉ tiêu doanh số */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Tinh hình thực hiện chỉ tiêu doanh số</h3>
                    <p className="text-xs text-slate-500">Năm nay • So sánh Mục tiêu vs Thực hiện theo tháng (Tỷ đồng)</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-orange-50 text-orange-700 text-[11px] font-bold">Năm 2026</span>
                </div>
                {/* SVG Chart */}
                <div className="relative overflow-x-auto">
                  <svg viewBox="0 0 700 220" className="w-full" style={{ minWidth: 400 }}>
                    {/* Y-axis grid lines */}
                    {[0, 200, 400, 600, 800, 1000].map((v) => {
                      const y = 200 - (v / maxY) * 185 + 10;
                      return (
                        <g key={v}>
                          <line x1="40" y1={y} x2="680" y2={y} stroke="#f1f5f9" strokeWidth="1" />
                          <text x="35" y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">{v}</text>
                        </g>
                      );
                    })}
                    {/* Month labels */}
                    {monthlyData.map((d, i) => {
                      const x = 40 + i * 54;
                      return (
                        <text key={d.m} x={x} y="215" textAnchor="middle" fontSize="10" fill="#94a3b8">{d.m}</text>
                      );
                    })}
                    {/* Target line (blue) */}
                    <polyline
                      fill="none"
                      stroke="#3b82f6"
                      strokeWidth="2"
                      strokeDasharray="6,3"
                      points={monthlyData.map((d, i) => {
                        const x = 40 + i * 54;
                        const y = 200 - (d.target / maxY) * 185 + 10;
                        return `${x},${y}`;
                      }).join(' ')}
                    />
                    {/* Actual line (cyan) */}
                    <polyline
                      fill="none"
                      stroke="#06b6d4"
                      strokeWidth="2.5"
                      points={monthlyData.map((d, i) => {
                        const x = 40 + i * 54;
                        const y = 200 - (d.actual / maxY) * 185 + 10;
                        return `${x},${y}`;
                      }).join(' ')}
                    />
                    {/* Dots on actual */}
                    {monthlyData.map((d, i) => {
                      const x = 40 + i * 54;
                      const y = 200 - (d.actual / maxY) * 185 + 10;
                      const isHighlight = d.actual > d.target;
                      return (
                        <circle key={i} cx={x} cy={y} r="4"
                          fill={isHighlight ? '#06b6d4' : '#94a3b8'}
                          stroke="white" strokeWidth="1.5" />
                      );
                    })}
                    {/* July tooltip highlight */}
                    {(() => {
                      const idx = 6; // July
                      const d = monthlyData[idx];
                      const x = 40 + idx * 54;
                      const y = 200 - (d.actual / maxY) * 185 + 10;
                      return (
                        <>
                          <rect x={x - 48} y={y - 52} width="110" height="46" rx="8" fill="white" stroke="#e2e8f0" strokeWidth="1" filter="url(#shadow)" />
                          <text x={x - 44} y={y - 36} fontSize="10" fill="#64748b" fontWeight="bold">Tháng 7</text>
                          <text x={x - 44} y={y - 22} fontSize="10" fill="#3b82f6">Mục tiêu: 700 tỷ</text>
                          <text x={x - 44} y={y - 10} fontSize="10" fill="#06b6d4" fontWeight="bold">Thực hiện: 900 tỷ (128,57%)</text>
                        </>
                      );
                    })()}
                    {/* Legend */}
                    <circle cx="45" cy="8" r="4" fill="none" stroke="#3b82f6" strokeWidth="2" strokeDasharray="3,2" />
                    <text x="52" y="12" fontSize="10" fill="#64748b">Mục tiêu</text>
                    <circle cx="105" cy="8" r="4" fill="#06b6d4" />
                    <text x="112" y="12" fontSize="10" fill="#64748b">Thực hiện</text>
                  </svg>
                </div>
              </div>

              {/* Top Salesperson + Birthday */}
              <div className="lg:col-span-5 grid grid-rows-2 gap-4">
                {/* Top Sales */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-amber-500" />
                        Nhân viên xuất sắc
                      </h4>
                      <p className="text-[11px] text-slate-500">Công ty cổ phần MISA · Tháng này</p>
                    </div>
                    <span className="text-[11px] text-orange-600 font-bold">Chi tiết</span>
                  </div>
                  <div className="space-y-2.5">
                    {topSales.map((s, i) => {
                      const emp = employees.find((e) => e.id === s.empId);
                      return (
                        <div key={s.name} className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar employee={emp} size="sm" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">{s.name}</div>
                              <div className="text-[11px] text-slate-400">{s.dept}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={`text-xs font-extrabold ${i === 0 ? 'text-amber-600' : 'text-slate-700'}`}>
                              {s.amount.toLocaleString('vi-VN')}đ
                            </span>
                            {i === 0 && <Flame className="w-3.5 h-3.5 text-amber-500" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Birthday CRM customers */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                      🎂 <span>Khách hàng sinh nhật</span>
                      <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">7</span>
                    </h4>
                    <span className="text-[11px] text-orange-600 font-bold">Xem tất cả</span>
                  </div>
                  <div className="space-y-2">
                      {birthdayCustomers.slice(0, 4).map((b) => (
                      <div key={b.name} className="flex items-center justify-between gap-2 text-[11px]">
                        <div>
                          <span className="font-bold text-slate-800 cursor-pointer hover:text-orange-600" onClick={() => setShowTimeline(b.name)}>{b.name}</span>
                          <span className="text-slate-400 ml-1.5">{b.date}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 text-slate-500">
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 font-bold">· {b.daysLeft} tuổi</span>
                          <button className="p-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100">
                            <Phone className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Row 3: Sales capacity + Sources + Customer type breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Sales capacity bar chart */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900">Năng lực nhân viên</h4>
                    <p className="text-[11px] text-slate-500">Tháng này</p>
                  </div>
                  <span className="text-[11px] text-orange-600 font-bold">Chi tiết</span>
                </div>
                <div className="space-y-3">
                  {salesCapacity.map((s) => (
                    <div key={s.name} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold text-slate-700 truncate">{s.name}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="flex-1 h-4 bg-slate-100 rounded-full overflow-hidden flex">
                          <div
                            className="h-full bg-emerald-500 rounded-l-full transition-all"
                            style={{ width: `${(s.open / maxCap) * 100}%` }}
                          />
                          <div
                            className="h-full bg-rose-400 transition-all"
                            style={{ width: `${(s.overdue / maxCap) * 100}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span className="text-emerald-600 font-semibold">SL cơ hội đang: {s.open} ({s.openPct}%)</span>
                        <span className="text-rose-500 font-semibold">Quá hạn: {s.overdue} ({s.overduePct}%)</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-3 text-[10px]">
                  <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"/><span>Cơ hội tiếp cận</span></span>
                  <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-rose-400 inline-block"/><span>Cơ hội thừa</span></span>
                </div>
              </div>

              {/* Source breakdown donut */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900">Số lượng KH mua hàng theo nguồn gốc</h4>
                    <p className="text-[11px] text-slate-500">360 · <span className="text-emerald-600 font-bold">+30%</span></p>
                  </div>
                  <span className="text-[11px] text-orange-600 font-bold">Chi tiết</span>
                </div>
                <div className="flex items-center gap-3">
                  {/* Simple pie chart via SVG */}
                  <div className="shrink-0">
                    <svg viewBox="0 0 80 80" className="w-20 h-20">
                      {(() => {
                        let cumulative = 0;
                        return sources.map((s) => {
                          const startAngle = (cumulative / 100) * 360 - 90;
                          cumulative += s.pct;
                          const endAngle = (cumulative / 100) * 360 - 90;
                          const start = polarToCartesian(40, 40, 32, startAngle);
                          const end = polarToCartesian(40, 40, 32, endAngle);
                          const largeArc = s.pct > 50 ? 1 : 0;
                          return (
                            <path
                              key={s.label}
                              d={`M40,40 L${start.x},${start.y} A32,32 0 ${largeArc},1 ${end.x},${end.y} Z`}
                              fill={s.color}
                              stroke="white" strokeWidth="1"
                            />
                          );
                        });
                      })()}
                    </svg>
                  </div>
                  <div className="flex flex-col gap-1 text-[11px]">
                    {sources.map((s) => (
                      <div key={s.label} className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
                        <span className="text-slate-700 truncate">{s.label}</span>
                        <span className="font-bold text-slate-900 ml-auto">{s.pct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Customer type stacked bars */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900">Số lượng KH mua hàng theo loại khách hàng</h4>
                    <p className="text-[11px] text-slate-500">320 · <span className="text-emerald-600 font-bold">+31%</span></p>
                  </div>
                  <span className="text-[11px] text-orange-600 font-bold">Chi tiết</span>
                </div>
                <div className="space-y-2.5">
                  {custTypes.map((ct) => {
                    const total = ct.valA + ct.valB;
                    return (
                      <div key={ct.label}>
                        <div className="text-[11px] font-semibold text-slate-600 mb-0.5">{ct.label}</div>
                        <div className="flex h-5 rounded-full overflow-hidden gap-0.5">
                          <div className="h-full bg-blue-500 transition-all" style={{ width: `${(ct.valA / 120) * 100}%` }} />
                          <div className="h-full bg-amber-400 transition-all" style={{ width: `${(ct.valB / 120) * 100}%` }} />
                        </div>
                        <div className="flex justify-between text-[10px] mt-0.5 text-slate-500">
                          <span className="text-blue-600 font-semibold">{ct.valA}</span>
                          <span className="text-amber-600 font-semibold">{ct.valB}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex items-center gap-3 text-[10px]">
                  <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-blue-500 inline-block"/>Khách hàng cũ</span>
                  <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-400 inline-block"/>Khách hàng mới</span>
                </div>
              </div>
            </div>

            {/* Row 4: Revenue by customer segment */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-900">Doanh số khách hàng theo loại khách hàng</h4>
                  <p className="text-[11px] text-slate-500">
                    360 tỷ · <span className="text-emerald-600 font-bold">+20%</span> so với tháng trước
                  </p>
                </div>
                <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700">
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  Xuất Excel
                </button>
              </div>
              <div className="grid grid-cols-5 gap-3 text-xs">
                {[
                  { label: 'Khách hàng thường', val: 98, color: '#3b82f6' },
                  { label: 'Khách hàng bán lẻ', val: 80, color: '#6366f1' },
                  { label: 'Khách hàng đại lý', val: 80, color: '#8b5cf6' },
                  { label: 'Khách CTV', val: 70, color: '#ec4899' },
                  { label: 'Khách hàng dùng', val: 60, color: '#f59e0b' },
                ].map((item) => (
                  <div key={item.label} className="text-center">
                    <div className="text-[11px] text-slate-500 mb-1 h-8 flex items-center justify-center">{item.label}</div>
                    <div className="flex justify-center">
                      <div className="w-12 bg-slate-100 rounded-full overflow-hidden flex flex-col-reverse" style={{ height: 80 }}>
                        <div
                          className="rounded-full transition-all"
                          style={{
                            height: `${(item.val / 100) * 80}px`,
                            background: item.color,
                          }}
                        />
                      </div>
                    </div>
                    <div className="text-xs font-extrabold mt-1" style={{ color: item.color }}>{item.val} tỷ</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Row 5: Automation rules banner (Pastel Tone) */}
            <div className="bg-gradient-to-r from-amber-50/90 via-orange-50/80 to-rose-50/90 rounded-2xl p-5 border border-amber-200/70 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900 mb-1">
                  <span className="w-6 h-6 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
                    <Zap className="w-4 h-4" />
                  </span>
                  Tự động hóa & Cảnh báo chăm sóc khách hàng (1CRM Auto)
                </div>
                <p className="text-xs text-slate-600 max-w-xl">
                  Thiết lập quy trình nhắc lịch tự động, cảnh báo chốt deal, gửi chúc mừng sinh nhật khách hàng,
                  nhắc gia hạn hợp đồng và theo dõi KPI doanh số realtime.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  className="px-4 py-2 rounded-xl bg-orange-600 text-white font-bold text-xs hover:bg-orange-700 shadow-xs transition-colors"
                  onClick={() => setShowAutoModal(true)}
                >
                  + Tạo quy trình tự động
                </button>
                <button
                  type="button"
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 transition-colors"
                  onClick={() => setShowAutoModal(true)}
                >
                  Xem cảnh báo
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 1: SALES PIPELINE KANBAN */}
      {tab === 'pipeline' && (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3.5 items-start">
          {STAGES.map((stage) => {
            const stageDeals = filteredDeals.filter((d) => d.stage === stage.id);
            const stageSum = stageDeals.reduce((a, b) => a + b.value, 0);
            return (
              <div key={stage.id} className="bg-slate-100/80 rounded-2xl p-3 border border-slate-200 space-y-3">
                <div className={`pb-2 border-b-2 ${stage.color}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-800">{stage.label}</span>
                    <span className="px-2 py-0.5 rounded-full bg-white text-[11px] font-bold text-slate-600">
                      {stageDeals.length}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-orange-700 mt-0.5">
                    {(stageSum / 1e6).toLocaleString('vi-VN')} tr đ
                  </div>
                </div>

                <div className="space-y-2.5">
                  {stageDeals.map((deal) => {
                    const owner = employees.find((e) => e.id === deal.ownerId);
                    return (
                      <div key={deal.id} className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-2">
                        <div className="text-[11px] font-bold text-blue-600">{deal.companyName}</div>
                        <h4 className="text-xs font-extrabold text-slate-900 leading-snug">{deal.title}</h4>
                        <div className="text-xs font-extrabold text-emerald-700">
                          {deal.value.toLocaleString('vi-VN')} đ
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {deal.contactName}
                        </div>
                        <div className="text-[11px] text-slate-400 italic">{deal.lastActivity}</div>
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                          <Avatar employee={owner} size="xs" showStatus={false} />
                          <select
                            value={deal.stage}
                            onChange={(e) => moveDealStage(deal.id, e.target.value as CrmDeal['stage'])}
                            className="text-[11px] font-semibold bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1 text-slate-700 max-w-[125px]"
                          >
                            {STAGES.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: CUSTOMERS */}
      {tab === 'customers' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                <th className="py-3 px-4">Mã KH</th>
                <th className="py-3 px-4">Doanh nghiệp</th>
                <th className="py-3 px-4">Ngành nghề</th>
                <th className="py-3 px-4">Phân hạng</th>
                <th className="py-3 px-4">Phụ trách</th>
                <th className="py-3 px-4">Doanh thu lũy kế</th>
                <th className="py-3 px-4">Trạng thái HĐ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => {
                const owner = employees.find((e) => e.id === c.ownerId);
                return (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-blue-600">{c.code}</td>
                    <td className="py-3 px-4">
                      <div className="font-extrabold text-slate-900">{c.companyName}</div>
                      <div className="text-[11px] text-slate-400">{c.email} • {c.phone}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{c.industry}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold">{c.tier}</span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Avatar employee={owner} size="xs" showStatus={false} />
                        <span className="font-semibold">{owner?.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-extrabold text-slate-900">
                      {c.totalRevenue.toLocaleString('vi-VN')} đ
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-bold ${
                          c.contractStatus === 'Đang hiệu lực'
                            ? 'bg-emerald-100 text-emerald-700'
                            : c.contractStatus === 'Chờ gia hạn'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {c.contractStatus}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: CONTRACTS */}
      {tab === 'contracts' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Hợp đồng Kinh tế & Báo giá Khách hàng (1CRM)</h3>
              <p className="text-xs text-slate-500">
                Theo dõi ký số, ngày hết hạn và tự động cảnh báo các hợp đồng sắp đến kỳ tái ký
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportToExcelCsv(
                  '1crm-hop-dong-kinh-te.csv',
                  ['Mã HĐ', 'Khách hàng', 'Nội dung', 'Giá trị (VNĐ)', 'Ngày ký', 'Hết hạn', 'Trạng thái'],
                  crmContracts.map((c) => [c.code, c.customerName, c.title, c.value, c.signedDate, c.expiryDate, c.status])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              Xuất Excel Hợp đồng
            </button>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                <th className="py-3 px-4">Số HĐ / Báo giá</th>
                <th className="py-3 px-4">Khách hàng & Nội dung</th>
                <th className="py-3 px-4">Giá trị</th>
                <th className="py-3 px-4">Hiệu lực</th>
                <th className="py-3 px-4">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {crmContracts.map((ct) => {
                const isExpiring = ct.status === 'Sắp hết hạn';
                return (
                  <tr key={ct.id} className={isExpiring ? 'bg-amber-50/75' : 'hover:bg-slate-50/70'}>
                    <td className="py-3 px-4 font-extrabold text-orange-600">
                      <div>{ct.code}</div>
                      {isExpiring && (
                        <span className="inline-flex items-center gap-0.5 mt-0.5 px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-900 text-[10px] font-bold">
                          <AlertTriangle className="w-2.5 h-2.5" /> Cần gia hạn
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-extrabold text-slate-900">{ct.customerName}</div>
                      <div className="text-[11px] text-slate-500">{ct.title}</div>
                    </td>
                    <td className="py-3 px-4 font-extrabold text-emerald-700">
                      {ct.value.toLocaleString('vi-VN')} đ
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {ct.signedDate} → {ct.expiryDate}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Trạng thái ${ct.code}`}
                        value={ct.status}
                        onChange={(e) => updateCrmContractStatus(ct.id, e.target.value as CrmContract['status'])}
                        className={`px-2.5 py-1 rounded-lg border font-bold ${
                          isExpiring
                            ? 'bg-amber-100 border-amber-300 text-amber-900'
                            : ct.status === 'Đã ký số & Hiệu lực'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-blue-50 border-blue-200 text-blue-700'
                        }`}
                      >
                        <option value="Đã ký số & Hiệu lực">Đã ký số & Hiệu lực</option>
                        <option value="Sắp hết hạn">Sắp hết hạn</option>
                        <option value="Chờ ký duyệt">Chờ ký duyệt</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: WAREHOUSE & INVENTORY */}
      {tab === 'inventory' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Quản lý Kho Hàng hóa & Cảnh báo Tồn kho (Xuất - Nhập - Tồn)</h3>
              <p className="text-xs text-slate-500">
                Tự động cảnh báo đỏ trên danh sách khi số lượng tồn chạm hoặc dưới định mức tối thiểu
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'Kho Hà Nội', 'Kho TP.HCM'] as const).map((wh) => (
                <button
                  key={wh}
                  type="button"
                  onClick={() => setWhFilter(wh)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                    whFilter === wh
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  {wh === 'all' ? 'Tất cả kho' : wh}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  exportToExcelCsv(
                    '1tech-ton-kho-hang-hoa.csv',
                    ['Mã SKU', 'Tên vật tư', 'Kho', 'Đơn vị', 'Tồn kho', 'Định mức tối thiểu', 'Đơn giá', 'Cập nhật'],
                    warehouseItems.map((i) => [i.sku, i.name, i.warehouse, i.unit, i.stock, i.minStock, i.unitPrice, i.lastUpdated])
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                Xuất Excel Kho
              </button>
            </div>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4">Hàng hóa / Thiết bị</th>
                <th className="py-3 px-4">Kho lưu trữ</th>
                <th className="py-3 px-4">Tồn hiện tại / Tối thiểu</th>
                <th className="py-3 px-4">Đơn giá</th>
                <th className="py-3 px-4 text-right">Phiếu Xuất / Nhập</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {warehouseItems
                .filter((item) => whFilter === 'all' || item.warehouse === whFilter)
                .map((item) => {
                  const isLow = item.stock <= item.minStock;
                  return (
                    <tr key={item.id} className={isLow ? 'bg-rose-50/75 hover:bg-rose-50' : 'hover:bg-slate-50/70'}>
                      <td className="py-3 px-4 font-mono font-extrabold text-blue-600">
                        <div>{item.sku}</div>
                        {isLow && (
                          <span className="inline-flex items-center gap-0.5 mt-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-sans font-bold">
                            <AlertTriangle className="w-2.5 h-2.5" /> Sắp hết hàng
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{item.name}</div>
                        <div className="text-[11px] text-slate-400">Cập nhật: {item.lastUpdated}</div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">{item.warehouse}</td>
                      <td className="py-3 px-4">
                        <span className={`font-extrabold text-sm ${isLow ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {item.stock}
                        </span>{' '}
                        <span className="text-slate-500">
                          {item.unit} (ĐM: {item.minStock})
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold">{item.unitPrice.toLocaleString('vi-VN')} đ</td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustWarehouseStock(item.id, -1)}
                            disabled={item.stock <= 0}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold disabled:opacity-40"
                          >
                            - Xuất 1
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustWarehouseStock(item.id, 5)}
                            className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold"
                          >
                            + Nhập 5
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 5: FINANCE LEDGER */}
      {tab === 'finance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-600" /> Tổng Thu Kỳ Tháng 11/2026
              </div>
              <div className="text-2xl font-extrabold text-emerald-700 mt-2">
                {totalIncome.toLocaleString('vi-VN')} đ
              </div>
              <div className="text-xs text-slate-400 mt-1">Liên thông tự động từ hợp đồng 1CRM</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-rose-600" /> Tổng Chi Vận hành & Mua sắm
              </div>
              <div className="text-2xl font-extrabold text-rose-600 mt-2">
                {totalExpense.toLocaleString('vi-VN')} đ
              </div>
              <div className="text-xs text-slate-400 mt-1">Đồng bộ từ đề xuất 1BPA & Tài sản</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-blue-600" /> Số dư Quỹ Doanh nghiệp
              </div>
              <div className="text-2xl font-extrabold text-blue-700 mt-2">
                {fundBalance.toLocaleString('vi-VN')} đ
              </div>
              <div className="text-xs text-slate-400 mt-1">Cập nhật thời gian thực theo từng phiếu thu/chi</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Sổ Chi tiết Thu / Chi Quỹ Doanh nghiệp</h3>
              <button
                type="button"
                onClick={() =>
                  exportToExcelCsv(
                    '1tech-so-quy-thu-chi.csv',
                    ['Mã phiếu', 'Loại', 'Hạng mục', 'Nội dung', 'Số tiền', 'Ngày', 'Người lập'],
                    financeTransactions.map((t) => [
                      t.code,
                      t.type === 'income' ? 'Phiếu Thu' : 'Phiếu Chi',
                      t.category,
                      t.description,
                      t.amount,
                      t.date,
                      t.creatorName,
                    ])
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                Xuất Excel Sổ quỹ
              </button>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                  <th className="py-3 px-4">Mã phiếu</th>
                  <th className="py-3 px-4">Phân loại & Nội dung</th>
                  <th className="py-3 px-4">Ngày lập</th>
                  <th className="py-3 px-4">Người lập</th>
                  <th className="py-3 px-4 text-right">Số tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {financeTransactions.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-extrabold text-slate-700">{t.code}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{t.category}</div>
                      <div className="text-[11px] text-slate-500">{t.description}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{t.date}</td>
                    <td className="py-3 px-4 font-semibold text-slate-700">{t.creatorName}</td>
                    <td className="py-3 px-4 text-right">
                      <span
                        className={`inline-flex items-center gap-1 font-extrabold ${
                          t.type === 'income' ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {t.type === 'income' ? (
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        )}
                        {t.type === 'income' ? '+' : '-'}
                        {t.amount.toLocaleString('vi-VN')} đ
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Deal Modal */}
      <Modal open={showNewDealModal} onClose={() => setShowNewDealModal(false)} title="Thêm Cơ hội Bán hàng (1CRM)">
        <form onSubmit={handleCreateDeal} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên cơ hội / Gói sản phẩm *</label>
            <input
              type="text"
              required
              value={dTitle}
              onChange={(e) => setDTitle(e.target.value)}
              placeholder="VD: Gói 1Tech All-in-One 300 User"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên Công ty Khách hàng *</label>
            <input
              type="text"
              required
              value={dCompany}
              onChange={(e) => setDCompany(e.target.value)}
              placeholder="VD: Công ty CP Tập đoàn Sao Mai"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Người liên hệ</label>
              <input
                type="text"
                value={dContact}
                onChange={(e) => setDContact(e.target.value)}
                placeholder="Ông/Bà..."
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Số điện thoại</label>
              <input
                type="text"
                value={dPhone}
                onChange={(e) => setDPhone(e.target.value)}
                placeholder="09xx xxx xxx"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Giá trị dự kiến (VNĐ)</label>
            <input
              type="number"
              value={dValue}
              onChange={(e) => setDValue(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewDealModal(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold">
              Lưu cơ hội
            </button>
          </div>
        </form>
      </Modal>

      {/* Create CRM Contract Modal */}
      <Modal open={showNewContractModal} onClose={() => setShowNewContractModal(false)} title="Tạo mới Hợp đồng Kinh tế (1CRM)">
        <form onSubmit={handleCreateContract} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Khách hàng *</label>
            <input
              type="text"
              required
              value={ctCustomer}
              onChange={(e) => setCtCustomer(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nội dung Hợp đồng *</label>
            <input
              type="text"
              required
              value={ctTitle}
              onChange={(e) => setCtTitle(e.target.value)}
              placeholder="VD: Hợp đồng cung cấp bản quyền 1Tech 2027"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Giá trị (VNĐ)</label>
              <input
                type="number"
                value={ctValue}
                onChange={(e) => setCtValue(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Ngày hết hạn</label>
              <input
                type="date"
                value={ctExpiry}
                onChange={(e) => setCtExpiry(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewContractModal(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold">
              Lưu Hợp đồng
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Warehouse Item Modal */}
      <Modal open={showNewWarehouseModal} onClose={() => setShowNewWarehouseModal(false)} title="Thêm Vật tư / Hàng hóa vào Kho">
        <form onSubmit={handleCreateWarehouseItem} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mã SKU</label>
              <input
                type="text"
                value={wSku}
                onChange={(e) => setWSku(e.target.value)}
                placeholder="VD: TB-ROUTER-01"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Kho lưu trữ</label>
              <select
                value={wHouse}
                onChange={(e) => setWHouse(e.target.value as WarehouseItem['warehouse'])}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="Kho Hà Nội">Kho Hà Nội</option>
                <option value="Kho TP.HCM">Kho TP.HCM</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên hàng hóa / Vật tư *</label>
            <input
              type="text"
              required
              value={wName}
              onChange={(e) => setWName(e.target.value)}
              placeholder="VD: Thiết bị Router Wifi Enterprise"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tồn đầu</label>
              <input type="number" value={wStock} onChange={(e) => setWStock(e.target.value)} className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Định mức cảnh báo</label>
              <input type="number" value={wMinStock} onChange={(e) => setWMinStock(e.target.value)} className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Đơn vị tính</label>
              <input type="text" value={wUnit} onChange={(e) => setWUnit(e.target.value)} className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Đơn giá (VNĐ)</label>
            <input type="number" value={wPrice} onChange={(e) => setWPrice(e.target.value)} className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewWarehouseModal(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold">
              Lưu vào kho
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Finance Voucher Modal */}
      <Modal open={showNewFinanceModal} onClose={() => setShowNewFinanceModal(false)} title="Lập Phiếu Thu / Phiếu Chi (Sổ quỹ)">
        <form onSubmit={handleCreateFinanceTxn} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Loại phiếu</label>
              <select
                value={fType}
                onChange={(e) => setFType(e.target.value as 'income' | 'expense')}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="income">Phiếu Thu (+)</option>
                <option value="expense">Phiếu Chi (-)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Số tiền (VNĐ)</label>
              <input
                type="number"
                required
                value={fAmount}
                onChange={(e) => setFAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Hạng mục</label>
            <input
              type="text"
              value={fCategory}
              onChange={(e) => setFCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Diễn giải nội dung *</label>
            <input
              type="text"
              required
              value={fDesc}
              onChange={(e) => setFDesc(e.target.value)}
              placeholder="VD: Thu thanh toán hợp đồng đợt 1..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewFinanceModal(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold">
              Ghi Sổ quỹ
            </button>
          </div>
        </form>
      </Modal>

      {/* ============================================================
          MODAL: Automation / Quy trình tự động 1CRM Auto
      ============================================================ */}
      <Modal open={showAutoModal} onClose={() => setShowAutoModal(false)} title="⚡ Quản lý Quy trình Tự động (1CRM Auto)">
        <div className="space-y-5">
          {/* Active rules list */}
          <div>
            <h4 className="text-xs font-extrabold text-slate-700 mb-2 uppercase tracking-wide">Quy trình đang hoạt động</h4>
            <div className="space-y-2">
              {autoRules.map((rule) => (
                <div key={rule.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex-1">
                    <div className="text-xs font-bold text-slate-900">{rule.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      🎯 Trigger: <span className="text-slate-700 font-semibold">{rule.trigger}</span>
                      {' · '}⚡ Action: <span className="text-slate-700 font-semibold">{rule.action}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoRules(autoRules.map((r) => r.id === rule.id ? { ...r, active: !r.active } : r))}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${rule.active ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-slate-200 text-slate-500 hover:bg-slate-300'}`}
                  >
                    {rule.active ? '✓ Đang bật' : 'Tắt'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Create new rule form */}
          <div className="border-t border-slate-200 pt-4">
            <h4 className="text-xs font-extrabold text-slate-700 mb-3 uppercase tracking-wide">+ Tạo quy trình mới</h4>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên quy trình</label>
                <input
                  type="text"
                  value={autoName}
                  onChange={(e) => setAutoName(e.target.value)}
                  placeholder="VD: Nhắc lịch gặp sau 3 ngày..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Điều kiện kích hoạt</label>
                  <select value={autoTrigger} onChange={(e) => setAutoTrigger(e.target.value)} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200">
                    <option value="birthday">Sinh nhật khách hàng</option>
                    <option value="contract_expiry">Sắp hết hạn hợp đồng</option>
                    <option value="no_contact">Không liên lạc {'>'} 7 ngày</option>
                    <option value="deal_won">Deal vừa được chốt</option>
                    <option value="new_customer">Khách hàng mới tạo</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Hành động thực hiện</label>
                  <select value={autoAction} onChange={(e) => setAutoAction(e.target.value)} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200">
                    <option value="send_sms">Gửi SMS cho khách hàng</option>
                    <option value="send_email">Gửi Email tự động</option>
                    <option value="notify_sales">Thông báo cho Sales</option>
                    <option value="create_task">Tạo đầu việc 1Work</option>
                    <option value="send_chat">Gửi tin nhắn 1Chat</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Thực hiện sau (ngày)</label>
                <input
                  type="number"
                  min="0"
                  value={autoDelay}
                  onChange={(e) => setAutoDelay(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  placeholder="0 = ngay lập tức"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAutoModal(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!autoName.trim()) return;
                    const triggerLabels: Record<string, string> = {
                      birthday: 'Sinh nhật khách hàng',
                      contract_expiry: 'Sắp hết hạn HĐ',
                      no_contact: 'Không liên lạc > 7 ngày',
                      deal_won: 'Deal vừa chốt',
                      new_customer: 'Khách hàng mới',
                    };
                    const actionLabels: Record<string, string> = {
                      send_sms: 'Gửi SMS',
                      send_email: 'Gửi Email tự động',
                      notify_sales: 'Thông báo Sales',
                      create_task: 'Tạo đầu việc 1Work',
                      send_chat: 'Gửi tin 1Chat',
                    };
                    setAutoRules([...autoRules, {
                      id: Date.now(),
                      name: autoName.trim(),
                      trigger: triggerLabels[autoTrigger] || autoTrigger,
                      action: actionLabels[autoAction] || autoAction,
                      active: true,
                    }]);
                    setAutoName('');
                    setAutoTrigger('birthday');
                    setAutoAction('send_sms');
                    setAutoDelay('0');
                  }}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
                >
                  ⚡ Lưu Quy trình
                </button>
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* ============================================================
          MODAL: KPI Drill-down Detail
      ============================================================ */}
      {showKpiDetail && (
        <Modal open={!!showKpiDetail} onClose={() => setShowKpiDetail(null)} title={`📊 Chi tiết: ${showKpiDetail}`}>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              {['Tháng này', 'Tháng trước', 'Cùng kỳ năm ngoái'].map((period, i) => (
                <div key={period} className="bg-slate-50 rounded-xl p-3 text-center border border-slate-200">
                  <div className="text-[11px] text-slate-500 font-semibold mb-1">{period}</div>
                  <div className="text-lg font-extrabold text-slate-900">
                    {showKpiDetail === 'Tổng khách hàng' ? (5231 - i * 180).toLocaleString() :
                     showKpiDetail === 'Tỷ lệ chuyển đổi' ? `${37 - i * 3}%` :
                     showKpiDetail === 'Khách hàng tạo mới' ? (36 - i * 5).toString() :
                     (10 - i * 2).toString()}
                  </div>
                  <div className={`text-[10px] font-bold mt-0.5 ${i === 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                    {i === 0 ? '▲ tốt nhất' : i === 1 ? '— cơ sở' : '▼ so sánh'}
                  </div>
                </div>
              ))}
            </div>
            {/* Mini chart */}
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs font-extrabold text-slate-700 mb-3">Xu hướng 6 tháng gần nhất</div>
              <div className="flex items-end gap-2 h-20">
                {[62, 70, 58, 80, 85, 100].map((h, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full rounded-t-lg bg-gradient-to-t from-orange-500 to-amber-400 transition-all" style={{ height: `${h}%` }} />
                    <span className="text-[9px] text-slate-400 font-bold">T{i + 6}</span>
                  </div>
                ))}
              </div>
            </div>
            {/* Top contributing deals/customers */}
            <div>
              <div className="text-xs font-extrabold text-slate-700 mb-2">Top 3 đóng góp nhiều nhất</div>
              <div className="space-y-1.5">
                {['Tập đoàn An Phú', 'Công ty CP MISA', 'Vingroup Corp'].map((name, i) => (
                  <div key={name} className="flex items-center justify-between text-xs bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold text-white ${['bg-amber-500', 'bg-slate-400', 'bg-orange-700'][i]}`}>{i + 1}</span>
                      <span className="font-semibold text-slate-800">{name}</span>
                    </div>
                    <span className="font-bold text-orange-600">{(450 - i * 60).toLocaleString()}M đ</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end">
              <button onClick={() => setShowKpiDetail(null)} className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold">
                Đóng
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ============================================================
          MODAL: Timeline 360° Khách hàng
      ============================================================ */}
      {showTimeline && (
        <Modal open={!!showTimeline} onClose={() => setShowTimeline(null)} title={`🕐 Timeline 360° — ${showTimeline}`}>
          <div className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              {['Tất cả', 'Cuộc gọi', 'Email', 'Báo giá', 'Giao dịch', 'Ghi chú'].map((f) => (
                <button key={f} className="px-3 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 hover:bg-orange-100 hover:text-orange-700 transition-colors">
                  {f}
                </button>
              ))}
            </div>
            {/* Timeline items */}
            <div className="relative">
              <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-slate-200" />
              <div className="space-y-4 pl-10">
                {[
                  { type: 'call', icon: '📞', title: 'Cuộc gọi tư vấn sản phẩm', time: '10/11/2026 09:30', desc: 'Trao đổi về gói Enterprise. Khách hàng quan tâm mô-đun HRM. Thời lượng: 12 phút.', by: 'Nguyễn Thị Thanh Hà', color: 'bg-emerald-500' },
                  { type: 'quote', icon: '📄', title: 'Gửi báo giá BQ-2026-0089', time: '08/11/2026 14:15', desc: 'Báo giá tổng: 450.000.000đ. Gói 1Tech Enterprise 50 user/năm. Chờ phê duyệt nội bộ.', by: 'Nguyễn Thị Thanh Hà', color: 'bg-blue-500' },
                  { type: 'email', icon: '✉️', title: 'Email follow-up sau demo', time: '05/11/2026 10:00', desc: 'Gửi tài liệu giới thiệu sản phẩm và case study tham khảo cho khách hàng.', by: 'System Auto', color: 'bg-purple-500' },
                  { type: 'meet', icon: '🤝', title: 'Demo sản phẩm trực tiếp', time: '03/11/2026 15:00', desc: 'Demo các tính năng 1Chat, 1Work, 1CRM. 3 stakeholder tham dự. Phản hồi tốt.', by: 'Phạm Thị Yến', color: 'bg-amber-500' },
                  { type: 'deal', icon: '💰', title: 'Tiếp cận lần đầu (Lead)', time: '28/10/2026 09:00', desc: 'Khách hàng liên hệ qua Form website. Phân công Sales: Nguyễn Thị Thanh Hà.', by: 'System CRM', color: 'bg-slate-400' },
                ].map((item, i) => (
                  <div key={i} className="relative">
                    <div className={`absolute -left-6 w-5 h-5 rounded-full ${item.color} flex items-center justify-center text-[10px]`}>
                      {item.icon}
                    </div>
                    <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-extrabold text-slate-900">{item.title}</div>
                        <span className="text-[10px] text-slate-400 shrink-0 whitespace-nowrap">{item.time}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
                      <div className="text-[10px] text-slate-400 mt-1.5 font-semibold">👤 {item.by}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-slate-200">
              <button className="px-4 py-2 rounded-xl bg-orange-100 text-orange-700 text-xs font-bold hover:bg-orange-200">
                + Ghi chú tương tác mới
              </button>
              <button onClick={() => setShowTimeline(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200">
                Đóng
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
