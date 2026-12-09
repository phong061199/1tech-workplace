import React, { useState } from 'react';
import { BellRing, Blocks, Check, CheckCircle2, GitBranch, Plus, RotateCcw, Settings2, Sliders } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AlertRulesConfigPanel } from '../common/SmartAlertsModal';

export const NoCodeWorkspace: React.FC = () => {
  const { modules, toggleModuleEnabled, resetDemoData, showToast, tasks, workflows } = useApp();
  const [customFields, setCustomFields] = useState([
    { id: 'f1', label: 'Mã dự án xây dựng / công trình', type: 'Text', required: true },
    { id: 'f2', label: 'Ngân sách dự kiến (VNĐ)', type: 'Currency', required: true },
    { id: 'f3', label: 'Cấp phê duyệt tự động (1BPA)', type: 'Select (2 cấp / 3 cấp)', required: false },
  ]);
  const [newFieldLabel, setNewFieldLabel] = useState('');

  const addCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldLabel.trim()) return;
    setCustomFields((prev) => [
      ...prev,
      { id: `f-${Date.now()}`, label: newFieldLabel.trim(), type: 'Text', required: false },
    ]);
    setNewFieldLabel('');
    showToast('Đã thêm trường dữ liệu No-code mới vào biểu mẫu!');
  };

  return (
    <div className="w-full max-w-[1200px] mx-auto px-2 sm:px-4 py-3 sm:py-5 space-y-5 min-w-0 overflow-x-hidden">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-blue-600" />
            1Tech No-code Studio — Tùy biến Hệ thống
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Bật/tắt linh hoạt các phân hệ theo nhu cầu thực tế của doanh nghiệp & tự dựng biểu mẫu không cần viết mã
          </p>
        </div>

        <button
          type="button"
          onClick={resetDemoData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
        >
          <RotateCcw className="w-4 h-4" />
          Khôi phục dữ liệu mẫu
        </button>
      </div>

      {/* Module On/Off Grid */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Blocks className="w-4 h-4 text-emerald-600" />
          Cấu hình Bật / Tắt Phân hệ (On/Off Modules)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {modules.map((mod) => (
            <div
              key={mod.id}
              className={`p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                mod.enabled ? 'bg-white border-blue-200 shadow-2xs' : 'bg-slate-50 border-slate-200 opacity-75'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">{mod.name}</h3>
                  <button
                    type="button"
                    disabled={mod.locked}
                    onClick={() => toggleModuleEnabled(mod.id)}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                      mod.enabled ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
                    } ${mod.locked ? 'opacity-60 cursor-not-allowed' : ''}`}
                    aria-label={`Bật/tắt ${mod.name}`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-1.5">{mod.shortDesc}</p>
              </div>
              <div className="text-[11px] font-bold">
                {mod.locked ? (
                  <span className="text-slate-400">Phân hệ lõi (Mặc định bật)</span>
                ) : mod.enabled ? (
                  <span className="text-emerald-700 inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Đang kích hoạt trên thanh điều hướng
                  </span>
                ) : (
                  <span className="text-slate-500">Đã ẩn khỏi thanh điều hướng</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* No-code Form Builder Preview */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Sliders className="w-4 h-4 text-blue-600" />
          Thiết kế Trường dữ liệu Biểu mẫu 1BPA (Không cần lập trình)
        </div>

        <div className="space-y-2">
          {customFields.map((f, idx) => (
            <div key={f.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-lg bg-white border border-slate-200 flex items-center justify-center font-bold text-slate-500">
                  {idx + 1}
                </span>
                <div>
                  <div className="font-bold text-slate-900">{f.label}</div>
                  <div className="text-[11px] text-slate-500">Kiểu dữ liệu: {f.type}</div>
                </div>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full font-bold ${f.required ? 'bg-rose-50 text-rose-700' : 'bg-slate-200 text-slate-600'}`}>
                {f.required ? 'Bắt buộc' : 'Tùy chọn'}
              </span>
            </div>
          ))}
        </div>

        <form onSubmit={addCustomField} className="flex gap-2 pt-2">
          <input
            type="text"
            value={newFieldLabel}
            onChange={(e) => setNewFieldLabel(e.target.value)}
            placeholder="Nhập tên trường dữ liệu mới (VD: Số hợp đồng liên kết)..."
            className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-slate-200 outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
          >
            <Plus className="w-4 h-4" />
            Thêm trường
          </button>
        </form>
      </div>

      {/* Smart Alerts Configuration Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <BellRing className="w-4 h-4 text-amber-600" />
              Cài đặt Tác vụ Cảnh báo Thông minh (Tự động)
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Cấu hình cảnh báo trên nền danh sách, thông báo hệ thống & email cho Công việc, Hợp đồng, Chấm công, Kho & Tài sản
            </p>
          </div>
        </div>
        <AlertRulesConfigPanel />
      </div>

      {/* Luồng Liên thông Dữ liệu All-in-One (Cross-Module Workflow Engine) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <GitBranch className="w-4 h-4 text-indigo-600" />
            Luồng Liên thông Dữ liệu All-in-One (Cross-Module Workflows)
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
            Real-time Active
          </span>
        </div>
        <p className="text-xs text-slate-500">
          Quy trình tự động kích hoạt và trao đổi dữ liệu không đứt gãy giữa Mạng nội bộ, 1Chat, 1Work, 1HRM, 1CRM và Tài chính.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {[
            {
              from: 'Mạng nội bộ & 1Chat → 1Work',
              desc: 'Tạo đầu việc trực tiếp từ tin nhắn & thông báo',
              count: `${tasks.filter((t) => t.sourceChatMessageId || t.sourcePostId).length} liên kết`,
            },
            {
              from: '1CRM → 1HRM (Hoa hồng)',
              desc: 'Tự động tính thưởng doanh số vào phiếu lương',
              count: '100% tự động',
            },
            {
              from: '1HRM → ESN (Văn hóa)',
              desc: 'Tự động chúc mừng sinh nhật & thâm niên nhân sự',
              count: 'Đang kích hoạt',
            },
            {
              from: '1BPA → Tài chính & Ngân quỹ',
              desc: 'Phê duyệt đề xuất tạm ứng & chi phí 3 cấp',
              count: `${workflows.length} hồ sơ`,
            },
          ].map((row, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200 flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  {row.from}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{row.desc}</div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-indigo-700 shrink-0">
                {row.count}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
