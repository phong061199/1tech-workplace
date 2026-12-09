import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, Eye, EyeOff, Globe, KeyRound, Lock, RefreshCw, ShieldAlert, ShieldCheck, Smartphone, UserCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiUrl, getConfiguredServerUrl, isNativeAndroid, setConfiguredServerUrl } from '../../utils/apiClient';

interface LoginCardProps {
  onSuccess?: () => void;
  fullPage?: boolean;
}

export const LoginCard: React.FC<LoginCardProps> = ({ onSuccess, fullPage = false }) => {
  const { loginWithPassword, securityPolicy } = useApp();

  const [identifier, setIdentifier] = useState('');
  const [accountPass, setAccountPass] = useState('');
  const [showAccPass, setShowAccPass] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const nativeAndroid = isNativeAndroid();
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getConfiguredServerUrl());
  const [serverCheckStatus, setServerCheckStatus] = useState<string>('');

  // 2FA / OTP State
  const [loginStep, setLoginStep] = useState<'credentials' | '2fa'>('credentials');
  const [pendingOtp, setPendingOtp] = useState<string>('');
  const [targetEmpName, setTargetEmpName] = useState<string>('');
  const [enteredOtp, setEnteredOtp] = useState<string>('');
  const [otpTimer, setOtpTimer] = useState<number>(60);

  useEffect(() => {
    if (loginStep !== '2fa') return;
    const interval = window.setInterval(() => {
      setOtpTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [loginStep]);

  const handleTestServer = async (targetUrl?: string) => {
    const clean = setConfiguredServerUrl(targetUrl || serverUrlInput);
    setServerUrlInput(clean);
    setServerCheckStatus('Đang kiểm tra kết nối...');
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(apiUrl('/api/health'), { signal: controller.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      setServerCheckStatus('Kết nối thành công tới SQLite Server!');
    } catch {
      setServerCheckStatus('Không kết nối được tới máy chủ này (kiểm tra Tunnel/Wi-Fi).');
    } finally {
      window.clearTimeout(timer);
    }
  };

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (nativeAndroid && serverUrlInput.trim()) {
      setConfiguredServerUrl(serverUrlInput);
    }
    setIsSubmitting(true);
    try {
      const res = await loginWithPassword(identifier, accountPass);
      if (!res.ok) {
        if (res.requires2FA) {
          setLoginStep('2fa');
          setPendingOtp(res.tempOtp || '123456');
          setTargetEmpName(res.employeeName || identifier);
          setEnteredOtp('');
          setOtpTimer(60);
          setErrorMsg('');
          return;
        }
        setErrorMsg(res.error || 'Đăng nhập thất bại.');
        return;
      }
      setErrorMsg('');
      onSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await loginWithPassword(identifier, accountPass, enteredOtp);
      if (!res.ok) {
        setErrorMsg(res.error || 'Mã OTP không chính xác.');
        return;
      }
      setErrorMsg('');
      onSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setIsSubmitting(true);
    try {
      const res = await loginWithPassword(identifier, accountPass);
      if (res.requires2FA) {
        setPendingOtp(res.tempOtp || '123456');
        setOtpTimer(60);
        setErrorMsg('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const card = (
    <div className="w-full max-w-sm sm:max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden shrink-0">
      <div className="px-4 sm:px-6 py-3.5 sm:py-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-blue-50/50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
            {loginStep === '2fa' ? <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" /> : <UserCheck className="w-4 h-4 sm:w-5 sm:h-5" />}
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              {loginStep === '2fa' ? 'Xác thực 2 lớp (2FA / OTP)' : 'Đăng nhập Hệ thống'}
            </h2>
            {loginStep === '2fa' && (
              <p className="text-[11px] text-slate-500 font-medium">Nhân sự: {targetEmpName}</p>
            )}
          </div>
        </div>
        {loginStep === '2fa' && (
          <button
            type="button"
            onClick={() => {
              setLoginStep('credentials');
              setErrorMsg('');
            }}
            className="text-xs text-slate-500 hover:text-slate-800 font-semibold inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại
          </button>
        )}
      </div>

      <div className="p-4 sm:p-6 space-y-3 sm:space-y-4">
        {errorMsg && (
          <div className="p-2.5 sm:p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loginStep === 'credentials' ? (
          <form onSubmit={handleAccountSubmit} className="space-y-3 sm:space-y-4">
            <div>
              <label htmlFor="acc-id-input" className="block text-xs font-bold text-slate-700 mb-1">
                Tài khoản
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                <input
                  id="acc-id-input"
                  type="text"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  autoFocus={!nativeAndroid}
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="Email, ID user hoặc Mã NV"
                  className="w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-blue-500 outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="acc-pass-input" className="block text-xs font-bold text-slate-700 mb-1">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                <input
                  id="acc-pass-input"
                  type={showAccPass ? 'text' : 'password'}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  required
                  value={accountPass}
                  onChange={(e) => {
                    setAccountPass(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="Mật khẩu"
                  className="w-full pl-10 pr-10 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-blue-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowAccPass(!showAccPass)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                  aria-label="Hiện/Ẩn mật khẩu"
                >
                  {showAccPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-extrabold shadow-xs transition-colors shrink-0 cursor-pointer"
            >
              {isSubmitting ? 'Đang xác thực tài khoản...' : 'Đăng nhập 1Tech Workplace'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleOtpSubmit} className="space-y-3.5 sm:space-y-4">
            <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-medium">Mã xác thực OTP (Mô phỏng):</span>
                <button
                  type="button"
                  onClick={() => setEnteredOtp(pendingOtp)}
                  className="px-2 py-0.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold hover:bg-blue-700 transition-colors shadow-2xs"
                >
                  Điền nhanh
                </button>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-base font-extrabold text-blue-700 tracking-wider">
                  {pendingOtp}
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  {otpTimer > 0 ? `Hiệu lực: ${otpTimer}s` : 'Hết hạn'}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="otp-input" className="block text-xs font-bold text-slate-700 mb-1">
                Nhập mã OTP 6 chữ số
              </label>
              <input
                id="otp-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                required
                autoFocus
                value={enteredOtp}
                onChange={(e) => {
                  setEnteredOtp(e.target.value.replace(/\D/g, ''));
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="• • • • • •"
                className="w-full text-center text-lg font-mono font-bold tracking-[0.35em] py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-blue-500 outline-none"
              />
            </div>

            <div className="flex items-center justify-between text-xs pt-0.5">
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={otpTimer > 0 || isSubmitting}
                className="text-blue-600 hover:text-blue-800 disabled:text-slate-400 font-bold inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Gửi lại mã OTP
              </button>
              <span className="text-[11px] text-slate-400">Chính sách 2FA IT</span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || enteredOtp.length < 6}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-extrabold shadow-xs transition-colors shrink-0 cursor-pointer"
            >
              {isSubmitting ? 'Đang xác thực OTP...' : 'Xác nhận & Vào hệ thống'}
            </button>
          </form>
        )}
      </div>
    </div>
  );

  if (fullPage) {
    return (
      <div className="h-[100dvh] min-h-[100dvh] w-full overflow-y-auto overscroll-contain bg-gradient-to-br from-slate-50 via-blue-50/40 to-emerald-50/40 flex flex-col items-center justify-start sm:justify-center p-3 sm:p-4 pt-4 sm:pt-8 pb-56 sm:pb-8 gap-3 sm:gap-5">
        <div className="flex items-center gap-2.5 shrink-0 pt-1 sm:pt-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-600 to-blue-600 text-white font-black text-base flex items-center justify-center shadow-sm">
            1T
          </div>
          <div>
            <div className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
              1Tech <span className="text-emerald-600">Workplace</span>
            </div>
            <div className="text-[11px] sm:text-xs text-slate-500">Nền tảng Quản trị Tổng thể Doanh nghiệp</div>
          </div>
        </div>
        {card}
      </div>
    );
  }

  return card;
};
