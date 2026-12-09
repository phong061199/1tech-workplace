export const formatChatDateTime = (raw?: string): string => {
  if (!raw) return '';
  const trimmed = raw.trim();
  // Pattern 1: HH:mm (e.g. "08:45" or "10:28") -> default to today's date
  if (/^\d{1,2}:\d{2}$/.test(trimmed)) {
    return `${formatDateVi(getLocalDateStr())} • ${trimmed}`;
  }
  // Pattern 2: dd/MM/yyyy HH:mm
  if (/^\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}/.test(trimmed)) {
    const parts = trimmed.split(/\s+/);
    return `${parts[0]} • ${parts[1]}`;
  }
  // Pattern 3: ISO string or Date parseable
  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) {
    const dateStr = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const timeStr = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    return `${dateStr} • ${timeStr}`;
  }
  return trimmed;
};

/** Trả về chuỗi ngày YYYY-MM-DD theo múi giờ địa phương */
export function getLocalDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Trả về chuỗi tháng YYYY-MM theo múi giờ địa phương */
export function getLocalMonthStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** Định dạng YYYY-MM-DD -> DD/MM/YYYY */
export function formatDateVi(isoDate?: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/** Định dạng YYYY-MM -> Tháng MM/YYYY */
export function formatMonthVi(period?: string): string {
  if (!period) return '';
  const [y, m] = period.split('-');
  if (!y || !m) return period;
  return `Tháng ${m}/${y}`;
}

/** Chuyển 'HH:mm' thành tổng số phút trong ngày */
export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/** Tính số giờ làm thực tế giữa giờ vào và giờ ra */
export function calculateWorkHours(checkIn?: string, checkOut?: string): number {
  const inMins = parseTimeToMinutes(checkIn);
  const outMins = parseTimeToMinutes(checkOut);
  if (inMins === null || outMins === null || outMins <= inMins) return 0;
  return Math.round(((outMins - inMins) / 60) * 10) / 10;
}
