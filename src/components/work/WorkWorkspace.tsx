import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GitBranch,
  Laptop,
  LayoutList,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ApprovalWorkflow, CompanyAsset, CompanyDocument, TaskPriority, TaskStatus } from '../../types';
import { exportToExcelCsv } from '../../utils/exportExcel';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';

type WorkTab = 'tasks' | 'projects' | 'bpa' | 'docs' | 'assets' | 'calendar';
type TaskViewMode = 'kanban' | 'list' | 'gantt';

const STATUS_COLUMNS: { id: TaskStatus; label: string; color: string; badge: string }[] = [
  { id: 'todo', label: 'Cần làm', color: 'border-slate-300', badge: 'bg-slate-100 text-slate-700' },
  { id: 'in_progress', label: 'Đang thực hiện', color: 'border-blue-400', badge: 'bg-blue-50 text-blue-700' },
  { id: 'review', label: 'Chờ nghiệm thu', color: 'border-amber-400', badge: 'bg-amber-50 text-amber-700' },
  { id: 'done', label: 'Hoàn thành', color: 'border-emerald-400', badge: 'bg-emerald-50 text-emerald-700' },
];

const PRIORITY_STYLE: Record<TaskPriority, { label: string; cls: string }> = {
  urgent: { label: 'Khẩn cấp', cls: 'bg-rose-100 text-rose-700' },
  high: { label: 'Cao', cls: 'bg-orange-100 text-orange-700' },
  medium: { label: 'Trung bình', cls: 'bg-blue-100 text-blue-700' },
  low: { label: 'Thấp', cls: 'bg-slate-100 text-slate-600' },
};

export const WorkWorkspace: React.FC = () => {
  const {
    currentUser,
    currentDeptPermission,
    tasks,
    projects,
    workflows,
    employees,
    globalSearch,
    createTask,
    updateTaskStatus,
    updateTaskProgress,
    approveWorkflow,
    createWorkflow,
    activeAlerts,
    companyAssets,
    createCompanyAsset,
    assignCompanyAsset,
    companyDocuments,
    addCompanyDocument,
  } = useApp();

  const [tab, setTab] = useState<WorkTab>('tasks');
  const [viewMode, setViewMode] = useState<TaskViewMode>('kanban');
  const [showNewTaskModal, setShowNewTaskModal] = useState(false);
  const [showNewWfModal, setShowNewWfModal] = useState(false);
  const [showNewAssetModal, setShowNewAssetModal] = useState(false);
  const [showNewDocModal, setShowNewDocModal] = useState(false);
  const [docTypeFilter, setDocTypeFilter] = useState<string>('all');

  // Asset form
  const [aName, setAName] = useState('');
  const [aCategory, setACategory] = useState<CompanyAsset['category']>('Laptop & CNTT');
  const [aSerial, setASerial] = useState('');
  const [aValue, setAValue] = useState('28000000');
  const [aLocation, setALocation] = useState('Trụ sở Hà Nội');

  // Document form
  const [docTitle, setDocTitle] = useState('');
  const [docFolder, setDocFolder] = useState('Văn bản Hành chính');
  const [docType, setDocType] = useState<CompanyDocument['docType']>('Công văn đến');

  // Task form
  const [tTitle, setTTitle] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tProj, setTProj] = useState(projects[0]?.id || 'proj-1');
  const [tAssignee, setTAssignee] = useState('emp-5');
  const [tPriority, setTPriority] = useState<TaskPriority>('high');
  const [tDue, setTDue] = useState('2026-11-22');

  // Workflow form
  const [wfType, setWfType] = useState<ApprovalWorkflow['type']>('payment');
  const [wfTitle, setWfTitle] = useState('');
  const [wfAmount, setWfAmount] = useState('15000000');
  const [wfDateRange, setWfDateRange] = useState('25/11/2026 - 26/11/2026');
  const [wfReason, setWfReason] = useState('');

  const visibleProjects = useMemo(() => {
    if (currentDeptPermission.canViewAllDepartments) return projects;
    return projects.filter(
      (p) => p.department === currentUser.department || p.ownerId === currentUser.id
    );
  }, [projects, currentDeptPermission.canViewAllDepartments, currentUser.department, currentUser.id]);

  const filteredTasks = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return tasks.filter((t) => {
      if (!currentDeptPermission.canViewAllDepartments) {
        const proj = projects.find((p) => p.id === t.projectId);
        const assignee = employees.find((e) => e.id === t.assigneeId);
        const belongsToDept =
          proj?.department === currentUser.department ||
          assignee?.department === currentUser.department ||
          t.assigneeId === currentUser.id ||
          t.creatorId === currentUser.id;
        if (!belongsToDept) return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        (t.crmCustomerName || '').toLowerCase().includes(q)
      );
    });
  }, [
    tasks,
    projects,
    employees,
    globalSearch,
    currentDeptPermission.canViewAllDepartments,
    currentUser.department,
    currentUser.id,
  ]);

  const visibleWorkflows = useMemo(() => {
    if (currentDeptPermission.canViewAllDepartments) return workflows;
    return workflows.filter((wf) => {
      const req = employees.find((e) => e.id === wf.requesterId);
      return wf.requesterId === currentUser.id || req?.department === currentUser.department;
    });
  }, [workflows, employees, currentDeptPermission.canViewAllDepartments, currentUser.department, currentUser.id]);

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    createTask({
      title: tTitle.trim(),
      description: tDesc.trim() || 'Đầu việc tạo mới trên phân hệ 1Work.',
      projectId: tProj,
      assigneeId: tAssignee,
      priority: tPriority,
      dueDate: tDue,
      tags: ['1Work'],
    });
    setTTitle('');
    setTDesc('');
    setShowNewTaskModal(false);
  };

  const handleCreateWorkflow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wfTitle.trim()) return;
    createWorkflow(
      wfType,
      wfTitle.trim(),
      wfReason.trim() || 'Đề xuất gửi qua luồng phê duyệt tự động 1BPA.',
      wfType === 'payment' || wfType === 'purchase' ? Number(wfAmount) || 0 : undefined,
      wfType === 'leave' || wfType === 'travel' ? wfDateRange : undefined
    );
    setWfTitle('');
    setWfReason('');
    setShowNewWfModal(false);
  };

  const alertByTaskId = useMemo(() => {
    const map = new Map<string, string>();
    activeAlerts.forEach((a) => {
      if (a.id.startsWith('al-task-')) {
        map.set(a.id.replace('al-task-', ''), a.detail);
      }
    });
    return map;
  }, [activeAlerts]);

  const handleCreateAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aName.trim()) return;
    createCompanyAsset({
      name: aName.trim(),
      category: aCategory,
      serialNo: aSerial.trim() || `SN-${Date.now().toString().slice(-5)}`,
      originalValue: Number(aValue) || 0,
      status: 'Sẵn kho',
      purchaseDate: '2026-11-12',
      location: aLocation,
    });
    setAName('');
    setASerial('');
    setShowNewAssetModal(false);
  };

  const handleCreateDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) return;
    addCompanyDocument({
      title: docTitle.trim(),
      folder: docFolder,
      docType,
      owner: currentUser.name,
      size: '1.1 MB',
    });
    setDocTitle('');
    setShowNewDocModal(false);
  };

  const exportTasksExcel = () => {
    exportToExcelCsv(
      '1work-danh-sach-cong-viec.csv',
      ['Mã', 'Tên công việc', 'Ưu tiên', 'Tiến độ (%)', 'Hạn chót', 'Trạng thái'],
      filteredTasks.map((t) => [t.code, t.title, PRIORITY_STYLE[t.priority].label, t.progress, t.dueDate, t.status])
    );
  };

  return (
    <div className="w-full max-w-[1400px] mx-auto px-2 sm:px-4 py-3 sm:py-5 space-y-5 min-w-0 overflow-x-hidden">
      {/* Sub-navigation bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 -mx-1 px-1 no-scrollbar w-full md:w-auto">
          {[
            { id: 'tasks' as WorkTab, label: 'Công việc', icon: FolderKanban },
            { id: 'projects' as WorkTab, label: 'Dự án', icon: SlidersHorizontal },
            { id: 'bpa' as WorkTab, label: 'Quy trình 1BPA', icon: GitBranch, count: visibleWorkflows.filter((w) => w.status.startsWith('pending')).length },
            { id: 'docs' as WorkTab, label: 'Văn bản', icon: FileText },
            { id: 'assets' as WorkTab, label: 'Tài sản', icon: Laptop },
            { id: 'calendar' as WorkTab, label: 'Lịch biểu', icon: Calendar },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold shrink-0 transition-colors ${
                  active ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {item.label}
                {item.count !== undefined && item.count > 0 && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active ? 'bg-white text-blue-700' : 'bg-rose-500 text-white'}`}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2 w-full md:w-auto overflow-x-auto">
          {tab === 'tasks' && (
            <div className="flex items-center bg-slate-100 p-1 rounded-xl shrink-0">
              {[
                { id: 'kanban' as TaskViewMode, label: 'Kanban', icon: FolderKanban },
                { id: 'list' as TaskViewMode, label: 'Danh sách', icon: LayoutList },
                { id: 'gantt' as TaskViewMode, label: 'Gantt', icon: Clock },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setViewMode(m.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      viewMode === m.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            {tab === 'tasks' && (
              <button
                type="button"
                onClick={exportTasksExcel}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
                title="Xuất danh sách công việc ra file Excel"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                Xuất Excel
              </button>
            )}

            {tab === 'bpa' ? (
              <button
                type="button"
                onClick={() => setShowNewWfModal(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Tạo 1BPA
              </button>
            ) : tab === 'assets' ? (
              <button
                type="button"
                onClick={() => setShowNewAssetModal(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Thêm tài sản
              </button>
            ) : tab === 'docs' ? (
              <button
                type="button"
                onClick={() => setShowNewDocModal(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Thêm văn bản
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowNewTaskModal(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Giao việc
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TAB 1: TASKS (Kanban / List / Gantt) */}
      {tab === 'tasks' && viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {STATUS_COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            return (
              <div key={col.id} className="bg-slate-100/80 rounded-2xl p-3 border border-slate-200/80 space-y-3">
                <div className={`flex items-center justify-between px-1 pb-2 border-b-2 ${col.color}`}>
                  <span className="text-xs font-extrabold text-slate-800">{col.label}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${col.badge}`}>
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colTasks.map((task) => {
                    const assignee = employees.find((e) => e.id === task.assigneeId);
                    const pri = PRIORITY_STYLE[task.priority];
                    const alertDetail = alertByTaskId.get(task.id);
                    return (
                      <div
                        key={task.id}
                        className={`rounded-xl border p-3.5 shadow-2xs hover:shadow-sm transition-shadow space-y-2.5 ${
                          alertDetail ? 'bg-rose-50/70 border-rose-300' : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-blue-600">{task.code}</span>
                          <div className="flex items-center gap-1">
                            {alertDetail && (
                              <span
                                title={alertDetail}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold"
                              >
                                <AlertTriangle className="w-2.5 h-2.5" />
                                Sắp hạn
                              </span>
                            )}
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${pri.cls}`}>
                              {pri.label}
                            </span>
                          </div>
                        </div>

                        <h4 className="text-xs font-bold text-slate-900 leading-snug">{task.title}</h4>

                        {task.crmCustomerName && (
                          <div className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md inline-block">
                            KH: {task.crmCustomerName}
                          </div>
                        )}

                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] text-slate-500 font-medium">
                            <span>Tiến độ</span>
                            <span>{task.progress}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-600 rounded-full transition-all"
                              style={{ width: `${task.progress}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <div className="flex items-center gap-1.5">
                            <Avatar employee={assignee} size="xs" showStatus={false} />
                            <span className="text-[11px] font-semibold text-slate-600 truncate max-w-[100px]">
                              {assignee?.name}
                            </span>
                          </div>
                          <select
                            value={task.status}
                            onChange={(e) => updateTaskStatus(task.id, e.target.value as TaskStatus)}
                            className="text-[11px] font-semibold bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1 text-slate-700"
                            aria-label="Chuyển trạng thái công việc"
                          >
                            {STATUS_COLUMNS.map((s) => (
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

      {tab === 'tasks' && viewMode === 'list' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Mã</th>
                <th className="py-3 px-4">Tên công việc</th>
                <th className="py-3 px-4">Người thực hiện</th>
                <th className="py-3 px-4">Ưu tiên</th>
                <th className="py-3 px-4">Tiến độ</th>
                <th className="py-3 px-4">Hạn chót</th>
                <th className="py-3 px-4">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredTasks.map((task) => {
                const assignee = employees.find((e) => e.id === task.assigneeId);
                const pri = PRIORITY_STYLE[task.priority];
                const alertDetail = alertByTaskId.get(task.id);
                return (
                  <tr
                    key={task.id}
                    className={alertDetail ? 'bg-rose-50/70 hover:bg-rose-50' : 'hover:bg-slate-50/70'}
                  >
                    <td className="py-3 px-4">
                      <div className="font-extrabold text-blue-600">{task.code}</div>
                      {alertDetail && (
                        <span className="inline-flex items-center gap-0.5 mt-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                          <AlertTriangle className="w-2.5 h-2.5" /> Cảnh báo
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{task.title}</div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">{task.description}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Avatar employee={assignee} size="xs" showStatus={false} />
                        <span className="font-semibold text-slate-700">{assignee?.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${pri.cls}`}>{pri.label}</span>
                    </td>
                    <td className="py-3 px-4 w-40">
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={task.progress}
                          onChange={(e) => updateTaskProgress(task.id, Number(e.target.value))}
                          className="w-24 accent-blue-600"
                        />
                        <span className="font-bold text-slate-700 w-8">{task.progress}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-600">{task.dueDate}</td>
                    <td className="py-3 px-4">
                      <select
                        value={task.status}
                        onChange={(e) => updateTaskStatus(task.id, e.target.value as TaskStatus)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
                      >
                        {STATUS_COLUMNS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'tasks' && viewMode === 'gantt' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Biểu đồ Tiến độ Gantt Chart — Tháng 11/2026</h3>
              <p className="text-xs text-slate-500">Theo dõi tiến độ thực tế và đường găng của từng đầu việc</p>
            </div>
            <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">
              01/11 — 30/11/2026
            </span>
          </div>
          <div className="space-y-3 overflow-x-auto">
            {filteredTasks.map((task, idx) => {
              const assignee = employees.find((e) => e.id === task.assigneeId);
              const startOffset = (idx * 8) % 35;
              const barWidth = Math.max(24, 55 - idx * 4);
              return (
                <div key={task.id} className="grid grid-cols-12 gap-3 items-center py-2 border-b border-slate-100">
                  <div className="col-span-4 flex items-center gap-2 min-w-0">
                    <Avatar employee={assignee} size="xs" showStatus={false} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">
                        {task.code}: {task.title}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {task.startDate} → {task.dueDate}
                      </div>
                    </div>
                  </div>
                  <div className="col-span-8 bg-slate-100 h-7 rounded-lg relative overflow-hidden">
                    <div
                      className={`h-full rounded-lg flex items-center px-2.5 text-[11px] font-bold text-white shadow-xs ${
                        task.status === 'done'
                          ? 'bg-emerald-600'
                          : task.status === 'review'
                          ? 'bg-amber-500'
                          : 'bg-blue-600'
                      }`}
                      style={{ marginLeft: `${startOffset}%`, width: `${barWidth}%` }}
                    >
                      <span className="truncate">{task.progress}%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: PROJECTS */}
      {tab === 'projects' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {visibleProjects.map((proj) => {
            const owner = employees.find((e) => e.id === proj.ownerId);
            const projTasks = tasks.filter((t) => t.projectId === proj.id);
            return (
              <div key={proj.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-[11px] font-bold">
                    {proj.department}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold">
                    Đang chạy
                  </span>
                </div>
                <h3 className="text-sm font-extrabold text-slate-900">{proj.name}</h3>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-slate-600">
                    <span>Tiến độ tổng thể</span>
                    <span>{proj.progress}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${proj.progress}%` }} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-400 block">Ngân sách</span>
                    <span className="font-bold text-slate-800">{proj.budget}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Deadline</span>
                    <span className="font-bold text-slate-800">{proj.deadline}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-2">
                    <Avatar employee={owner} size="xs" showStatus={false} />
                    <span className="font-semibold text-slate-700">{owner?.name}</span>
                  </div>
                  <span className="text-slate-500 font-semibold">{projTasks.length} đầu việc</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: 1BPA WORKFLOWS */}
      {tab === 'bpa' && (
        <div className="space-y-4">
          {visibleWorkflows.map((wf) => {
            const req = employees.find((e) => e.id === wf.requesterId);
            const isPending = wf.status === 'pending_manager' || wf.status === 'pending_finance';
            return (
              <div key={wf.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Avatar employee={req} size="md" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-blue-600">{wf.code}</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                          {wf.type === 'leave'
                            ? 'Nghỉ phép'
                            : wf.type === 'payment'
                            ? 'Tạm ứng / Thanh toán'
                            : wf.type === 'purchase'
                            ? 'Mua sắm tài sản'
                            : 'Công tác'}
                        </span>
                        <span className="text-xs text-slate-400">• {wf.createdAt}</span>
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900 mt-1">{wf.title}</h3>
                      <p className="text-xs text-slate-600 mt-1">{wf.reason}</p>
                      {wf.amount && (
                        <div className="mt-1.5 text-xs font-extrabold text-emerald-700">
                          Số tiền đề xuất: {wf.amount.toLocaleString('vi-VN')} đ
                        </div>
                      )}
                      {wf.dateRange && (
                        <div className="mt-1.5 text-xs font-bold text-blue-700">Thời gian: {wf.dateRange}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isPending ? (
                      currentDeptPermission.canApproveWorkflow ? (
                        <>
                          <button
                            type="button"
                            onClick={() => approveWorkflow(wf.id, 'reject')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold"
                          >
                            <XCircle className="w-4 h-4" /> Từ chối
                          </button>
                          <button
                            type="button"
                            onClick={() => approveWorkflow(wf.id, 'approve')}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                          >
                            <ShieldCheck className="w-4 h-4" /> Phê duyệt & Ký số
                          </button>
                        </>
                      ) : (
                        <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                          Đang chờ bộ phận có quyền duyệt
                        </span>
                      )
                    ) : (
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold ${
                          wf.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {wf.status === 'approved' ? '✓ Đã hoàn tất phê duyệt' : '✕ Đã từ chối'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Visual Approval Pipeline Steps */}
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-2 pt-3 border-t border-slate-100">
                  {wf.steps.map((step, i) => (
                    <div
                      key={i}
                      className={`p-3 rounded-xl border text-xs ${
                        step.state === 'done'
                          ? 'bg-emerald-50/70 border-emerald-200'
                          : step.state === 'current'
                          ? 'bg-blue-50 border-blue-300 ring-1 ring-blue-200'
                          : step.state === 'rejected'
                          ? 'bg-rose-50 border-rose-200'
                          : 'bg-slate-50 border-slate-200 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold text-slate-800">
                        <span>
                          Bước {i + 1}: {step.label}
                        </span>
                        {step.state === 'done' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1">{step.approverName}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {step.timestamp || (step.state === 'current' ? 'Đang chờ xử lý...' : 'Chờ tới lượt')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: DOCUMENT & DISPATCH REPOSITORY */}
      {tab === 'docs' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Kho Tài liệu & Quản lý Công văn Văn bản</h3>
              <p className="text-xs text-slate-500">Số hóa công văn đến/đi, quy trình nội quy và liên kết trực tiếp với 1Work</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'Công văn đến', 'Công văn đi', 'Quy trình / Nội quy', 'Tài liệu dự án'].map((dt) => (
                <button
                  key={dt}
                  type="button"
                  onClick={() => setDocTypeFilter(dt)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                    docTypeFilter === dt
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {dt === 'all' ? 'Tất cả' : dt}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {companyDocuments
              .filter((d) => docTypeFilter === 'all' || d.docType === docTypeFilter)
              .map((doc) => (
                <div key={doc.id} className="p-4 rounded-xl border border-slate-200 hover:border-blue-300 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                      {doc.title.endsWith('.xlsx') ? (
                        <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <FileText className="w-5 h-5 text-blue-600" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-[10px] font-extrabold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                          {doc.code}
                        </span>
                        <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                          {doc.docType}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 truncate">{doc.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {doc.folder} • {doc.owner} • {doc.size}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-400 shrink-0">{doc.updated}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 5: ASSET MANAGEMENT (1ASSET) */}
      {tab === 'assets' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Quản lý Vòng đời Tài sản Nội bộ (1Asset)</h3>
              <p className="text-xs text-slate-500">
                Theo dõi cấp phát, thu hồi, bảo dưỡng và nguyên giá thiết bị công ty theo phòng ban
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportToExcelCsv(
                  '1tech-danh-muc-tai-san.csv',
                  ['Mã TS', 'Tên tài sản', 'Danh mục', 'Serial', 'Nguyên giá', 'Trạng thái', 'Người sử dụng', 'Vị trí'],
                  companyAssets.map((a) => [
                    a.code,
                    a.name,
                    a.category,
                    a.serialNo,
                    a.originalValue,
                    a.status,
                    employees.find((e) => e.id === a.assigneeId)?.name || 'Chưa cấp phát',
                    a.location,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              Xuất Excel Tài sản
            </button>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                <th className="py-3 px-4">Mã TS</th>
                <th className="py-3 px-4">Tên tài sản & Serial</th>
                <th className="py-3 px-4">Nguyên giá</th>
                <th className="py-3 px-4">Người giữ / Bộ phận</th>
                <th className="py-3 px-4">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {companyAssets.map((asset) => {
                const isMaint = asset.status === 'Bảo dưỡng';
                return (
                  <tr key={asset.id} className={isMaint ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}>
                    <td className="py-3 px-4 font-extrabold text-blue-600">
                      <div>{asset.code}</div>
                      {isMaint && (
                        <span className="inline-flex items-center gap-0.5 mt-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          <AlertTriangle className="w-2.5 h-2.5" /> Cần bảo dưỡng
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{asset.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {asset.category} • SN: {asset.serialNo} • {asset.location}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">
                      {asset.originalValue.toLocaleString('vi-VN')} đ
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Người giữ tài sản ${asset.code}`}
                        value={asset.assigneeId || ''}
                        onChange={(e) => {
                          const empId = e.target.value || undefined;
                          assignCompanyAsset(asset.id, empId, empId ? 'Đang sử dụng' : 'Sẵn kho');
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
                      >
                        <option value="">-- Trong kho (Thu hồi) --</option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Trạng thái tài sản ${asset.code}`}
                        value={asset.status}
                        onChange={(e) =>
                          assignCompanyAsset(
                            asset.id,
                            e.target.value === 'Sẵn kho' ? undefined : asset.assigneeId,
                            e.target.value as CompanyAsset['status']
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg border font-bold ${
                          asset.status === 'Đang sử dụng'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : asset.status === 'Bảo dưỡng'
                            ? 'bg-amber-100 border-amber-300 text-amber-800'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <option value="Đang sử dụng">Đang sử dụng</option>
                        <option value="Sẵn kho">Sẵn kho</option>
                        <option value="Bảo dưỡng">Bảo dưỡng</option>
                        <option value="Thanh lý">Thanh lý</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 5: CALENDAR */}
      {tab === 'calendar' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900">Lịch biểu Tổ chức & Deadline Tuần này</h3>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {[
              { day: 'Thứ 2 (11/11)', events: ['08:30 Chúc mừng sinh nhật Q4', '14:00 Họp giao ban đầu tuần'] },
              { day: 'Thứ 3 (12/11)', events: ['10:00 UAT luồng 1BPA — Tập đoàn An Phú', '16:00 Review thiết kế 1Work'] },
              { day: 'Thứ 4 (13/11)', events: ['09:30 Demo 1HRM cho Nhà thuốc An Khang', 'Deadline: 1W-108'] },
              { day: 'Thứ 5 (14/11)', events: ['14:00 Workshop Khách hàng Enterprise', 'Deadline: 1W-104'] },
              { day: 'Thứ 6 (15/11)', events: ['16:30 Tech-Talk React Performance', 'Chốt danh sách Khám sức khỏe'] },
            ].map((d) => (
              <div key={d.day} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-xs font-extrabold text-blue-700">{d.day}</div>
                {d.events.map((ev, i) => (
                  <div key={i} className="p-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700">
                    {ev}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      <Modal open={showNewTaskModal} onClose={() => setShowNewTaskModal(false)} title="Giao việc mới trên 1Work">
        <form onSubmit={handleCreateTask} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên công việc *</label>
            <input
              type="text"
              required
              value={tTitle}
              onChange={(e) => setTTitle(e.target.value)}
              placeholder="VD: Chuẩn bị slide báo cáo OKR Quý IV"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Mô tả chi tiết</label>
            <textarea
              rows={2}
              value={tDesc}
              onChange={(e) => setTDesc(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Dự án</label>
              <select
                value={tProj}
                onChange={(e) => setTProj(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Người thực hiện</label>
              <select
                value={tAssignee}
                onChange={(e) => setTAssignee(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Độ ưu tiên</label>
              <select
                value={tPriority}
                onChange={(e) => setTPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="urgent">Khẩn cấp</option>
                <option value="high">Cao</option>
                <option value="medium">Trung bình</option>
                <option value="low">Thấp</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Hạn hoàn thành</label>
              <input
                type="date"
                value={tDue}
                onChange={(e) => setTDue(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewTaskModal(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold">
              Tạo đầu việc
            </button>
          </div>
        </form>
      </Modal>

      {/* Create 1BPA Workflow Modal */}
      <Modal open={showNewWfModal} onClose={() => setShowNewWfModal(false)} title="Gửi Đề xuất / Đơn từ (1BPA)">
        <form onSubmit={handleCreateWorkflow} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Loại quy trình</label>
            <select
              value={wfType}
              onChange={(e) => setWfType(e.target.value as ApprovalWorkflow['type'])}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            >
              <option value="payment">Đề xuất tạm ứng / thanh toán</option>
              <option value="leave">Đơn xin nghỉ phép</option>
              <option value="purchase">Đề xuất mua sắm thiết bị</option>
              <option value="travel">Tờ trình đi công tác</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tiêu đề đề xuất *</label>
            <input
              type="text"
              required
              value={wfTitle}
              onChange={(e) => setWfTitle(e.target.value)}
              placeholder="VD: Đề xuất thanh toán chi phí thuê server Cloud tháng 11"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          {(wfType === 'payment' || wfType === 'purchase') ? (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Số tiền dự kiến (VNĐ)</label>
              <input
                type="number"
                value={wfAmount}
                onChange={(e) => setWfAmount(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Khoảng thời gian</label>
              <input
                type="text"
                value={wfDateRange}
                onChange={(e) => setWfDateRange(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Lý do / Diễn giải</label>
            <textarea
              rows={2}
              value={wfReason}
              onChange={(e) => setWfReason(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewWfModal(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
              Gửi duyệt 1BPA
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Asset Modal */}
      <Modal open={showNewAssetModal} onClose={() => setShowNewAssetModal(false)} title="Ghi tăng Tài sản Mới (1Asset)">
        <form onSubmit={handleCreateAsset} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên tài sản / Thiết bị *</label>
            <input
              type="text"
              required
              value={aName}
              onChange={(e) => setAName(e.target.value)}
              placeholder="VD: MacBook Pro 14 M4"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Danh mục</label>
              <select
                value={aCategory}
                onChange={(e) => setACategory(e.target.value as CompanyAsset['category'])}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="Laptop & CNTT">Laptop & CNTT</option>
                <option value="Thiết bị VP">Thiết bị VP</option>
                <option value="Phương tiện">Phương tiện</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Số Serial</label>
              <input
                type="text"
                value={aSerial}
                onChange={(e) => setASerial(e.target.value)}
                placeholder="SN-..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nguyên giá (VNĐ)</label>
              <input
                type="number"
                value={aValue}
                onChange={(e) => setAValue(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Vị trí lưu kho</label>
              <input
                type="text"
                value={aLocation}
                onChange={(e) => setALocation(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewAssetModal(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold">
              Lưu tài sản
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Document / Dispatch Modal */}
      <Modal open={showNewDocModal} onClose={() => setShowNewDocModal(false)} title="Thêm Văn bản / Công văn mới">
        <form onSubmit={handleCreateDoc} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tên văn bản / Trích yếu *</label>
            <input
              type="text"
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="VD: Công văn điều chỉnh lịch nghỉ Tết 2027.pdf"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Loại văn bản</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as CompanyDocument['docType'])}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="Công văn đến">Công văn đến</option>
                <option value="Công văn đi">Công văn đi</option>
                <option value="Quy trình / Nội quy">Quy trình / Nội quy</option>
                <option value="Tài liệu dự án">Tài liệu dự án</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Thư mục lưu trữ</label>
              <input
                type="text"
                value={docFolder}
                onChange={(e) => setDocFolder(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewDocModal(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">
              Hủy
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold">
              Lưu văn bản
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
