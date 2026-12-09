import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, BellRing, Mail, Palette, Plus, ShieldAlert } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AlertChannel, AlertRuleModule } from '../../types';
import { Modal } from './Modal';

const MODULE_TAG: Record<AlertRuleModule, { label: string; cls: string }> = {
  work: { label: '1Work (Công việc)', cls: 'bg-blue-50 text-blue-700' },
  hrm: { label: '1HRM (Nhân sự)', cls: 'bg-emerald-50 text-emerald-700' },
  crm: { label: '1CRM (Hợp đồng)', cls: 'bg-orange-50 text-orange-700' },
  inventory: { label: 'Kho Tồn kho', cls: 'bg-rose-50 text-rose-700' },
  asset: { label: '1Asset (Tài sản)', cls: 'bg-purple-50 text-purple-700' },
};

const CHANNEL_BADGE: Record<AlertChannel, { label: string; icon: React.FC<{ className?: string }> }> = {
  list: { label: 'Nền danh sách', icon: Palette },
  system: { label: 'Hệ thống', icon: BellRing },
  email: { label: 'Email', icon: Mail },
};

export const AlertRulesConfigPanel: React.FC = () => {
  const { alertRules, toggleAlertRule, addAlertRule } = useApp();
  const [name, setName] = useState('');
  const [ruleModule, setRuleModule] = useState<AlertRuleModule>('work');
  const [conditionText, setConditionText] = useState('');
  const [thresholdValue, setThresholdValue] = useState('3');
  const [severity, setSeverity] = useState<'warning' | 'critical'>('warning');
  const [channels, setChannels] = useState<AlertChannel[]>(['list', 'system']);

  const toggleChannel = (ch: AlertChannel) => {
    setChannels((prev) =>
      prev.includes(ch) ? (prev.length > 1 ? prev.filter((c) => c !== ch) : prev) : [...prev, ch]
    );
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addAlertRule({
      name: name.trim(),
      module: ruleModule,
      conditionText: conditionText.trim() || `Ngưỡng kích hoạt cảnh báo: ${thresholdValue}`,
      thresholdValue: Number(thresholdValue) || 1,
      severity,
      channels,
      enabled: true,
    });
    setName('');
    setConditionText('');
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        {alertRules.map((rule) => {
          const modInfo = MODULE_TAG[rule.module];
          return (
            <div
              key={rule.id}
              className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 transition-colors ${
                rule.enabled ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200/80 opacity-70'
              }`}
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${modInfo.cls}`}>
                    {modInfo.label}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      rule.severity === 'critical' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {rule.severity === 'critical' ? 'Khẩn cấp' : 'Nhắc nhở'}
                  </span>
                  <span className="text-xs font-extrabold text-slate-900">{rule.name}</span>
                </div>
                <p className="text-[11px] text-slate-500">{rule.conditionText}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {rule.channels.map((ch) => {
                    const meta = CHANNEL_BADGE[ch];
                    const Icon = meta.icon;
                    return (
                      <span
                        key={ch}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold"
                      >
                        <Icon className="w-3 h-3" />
                        {meta.label}
                      </span>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => toggleAlertRule(rule.id)}
                aria-label={`Bật/tắt quy tắc ${rule.name}`}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                  rule.enabled ? 'bg-blue-600 justify-end' : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleCreateRule} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
        <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
          <Plus className="w-3.5 h-3.5 text-blue-600" />
          Thiết lập Tác vụ Cảnh báo Mới
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên cảnh báo (VD: HĐ sắp hết hạn 15 ngày)"
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
          />
          <select
            value={ruleModule}
            onChange={(e) => setRuleModule(e.target.value as AlertRuleModule)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="work">1Work — Công việc & Dự án</option>
            <option value="hrm">1HRM — Nhân sự & Hợp đồng LĐ</option>
            <option value="crm">1CRM — Hợp đồng Kinh tế</option>
            <option value="inventory">1CRM — Kho & Tồn kho</option>
            <option value="asset">1Work — Tài sản & Bảo dưỡng</option>
          </select>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={conditionText}
            onChange={(e) => setConditionText(e.target.value)}
            placeholder="Điều kiện chi tiết..."
            className="sm:col-span-2 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
          />
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as 'warning' | 'critical')}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
          >
            <option value="warning">Mức độ: Cảnh báo vàng</option>
            <option value="critical">Mức độ: Khẩn cấp đỏ</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-600 mr-1">Kênh cảnh báo:</span>
            {(['list', 'system', 'email'] as AlertChannel[]).map((ch) => {
              const selected = channels.includes(ch);
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => toggleChannel(ch)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    selected
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  {CHANNEL_BADGE[ch].label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              value={thresholdValue}
              onChange={(e) => setThresholdValue(e.target.value)}
              className="w-16 px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
              title="Ngưỡng ngày/số lượng"
            />
            <button
              type="submit"
              disabled={!name.trim()}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm quy tắc
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

interface SmartAlertsModalProps {
  open: boolean;
  onClose: () => void;
}

export const SmartAlertsModal: React.FC<SmartAlertsModalProps> = ({ open, onClose }) => {
  const { activeAlerts, canAccessModule, setActiveModule, dispatchAlertToSystem } = useApp();
  const [tab, setTab] = useState<'active' | 'rules'>('active');

  const visibleAlerts = useMemo(
    () => activeAlerts.filter((a) => canAccessModule(a.targetModule)),
    [activeAlerts, canAccessModule]
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Trung tâm Cảnh báo Thông minh (1Tech Smart Alerts)"
      subtitle="Tự động nhắc hạn công việc, hợp đồng sắp hết hạn, đi muộn & tồn kho dưới định mức"
      maxWidthClass="max-w-3xl"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
              tab === 'active' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            Cảnh báo đang kích hoạt ({visibleAlerts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('rules')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
              tab === 'rules' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <BellRing className="w-4 h-4" />
            Cài đặt Tác vụ Cảnh báo
          </button>
        </div>

        {tab === 'active' ? (
          <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
            {visibleAlerts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Hiện không có cảnh báo rủi ro nào trong phạm vi phân hệ của bạn.
              </div>
            ) : (
              visibleAlerts.map((alert) => {
                const isCritical = alert.severity === 'critical';
                const modInfo = MODULE_TAG[alert.ruleModule];
                return (
                  <div
                    key={alert.id}
                    className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                      isCritical
                        ? 'bg-rose-50/80 border-rose-200'
                        : 'bg-amber-50/70 border-amber-200'
                    }`}
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <AlertTriangle
                          className={`w-4 h-4 shrink-0 ${isCritical ? 'text-rose-600' : 'text-amber-600'}`}
                        />
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${modInfo.cls}`}>
                          {modInfo.label}
                        </span>
                        <span className="text-xs font-extrabold text-slate-900">{alert.title}</span>
                      </div>
                      <p className="text-xs text-slate-700 pl-6">{alert.detail}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => dispatchAlertToSystem(alert)}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-bold text-slate-700"
                        title="Gửi vào Thông báo hệ thống & Email"
                      >
                        Đẩy Email / TB
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModule(alert.targetModule);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold"
                      >
                        Xử lý ngay
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto pr-1">
            <AlertRulesConfigPanel />
          </div>
        )}
      </div>
    </Modal>
  );
};
