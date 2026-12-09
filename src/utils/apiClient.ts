import { Capacitor } from '@capacitor/core';

const SERVER_URL_STORAGE_KEY = 'oneoffice_api_base_url';
const DEFAULT_REMOTE_SERVER_URL = 'https://www.2office.dpdns.org';
const NATIVE_FALLBACK_SERVER_URLS = [
  'https://www.2office.dpdns.org',
  'https://2office.dpdns.org',
  'http://10.10.35.234:3001',
  'http://10.10.25.55:3001',
  'http://100.69.165.37:3001',
];

let runtimeResolvedServerUrl: string | null = null;

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getConfiguredServerUrl(): string {
  if (runtimeResolvedServerUrl) {
    return runtimeResolvedServerUrl;
  }
  try {
    const saved = localStorage.getItem(SERVER_URL_STORAGE_KEY);
    if (saved && saved.trim()) {
      const normalized = saved.trim().replace(/\/+$/, '');
      // Auto-upgrade legacy apex URL that is unreachable to the working www subdomain
      if (normalized === 'https://2office.dpdns.org') {
        return DEFAULT_REMOTE_SERVER_URL;
      }
      return normalized;
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_REMOTE_SERVER_URL;
}

export function setConfiguredServerUrl(url: string): string {
  const clean = url.trim().replace(/\/+$/, '') || DEFAULT_REMOTE_SERVER_URL;
  runtimeResolvedServerUrl = clean;
  try {
    localStorage.setItem(SERVER_URL_STORAGE_KEY, clean);
  } catch {
    // Ignore storage write errors
  }
  return clean;
}

export async function resolveWorkingServerUrl(timeoutMs = 2500): Promise<string | null> {
  const candidates = Array.from(new Set([getConfiguredServerUrl(), ...NATIVE_FALLBACK_SERVER_URLS]));
  for (const base of candidates) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${base}/api/health`, { signal: controller.signal });
      if (res.ok) {
        runtimeResolvedServerUrl = base;
        return base;
      }
    } catch {
      // Try next server candidate
    } finally {
      window.clearTimeout(timer);
    }
  }
  return null;
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (isNativeAndroid()) {
    return `${getConfiguredServerUrl()}${normalized}`;
  }
  return normalized;
}

export function wsUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (isNativeAndroid()) {
    return `${getConfiguredServerUrl().replace(/^http/i, 'ws')}${normalized}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${normalized}`;
}

export function getAuthHeaders(): Record<string, string> {
  try {
    const token = sessionStorage.getItem('oneoffice_session_token') || sessionStorage.getItem('oneoffice_admin_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export function resolveMediaUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/api/')) {
    return apiUrl(url);
  }
  return url;
}

export interface UploadedFileResponse {
  ok: boolean;
  id: string;
  name: string;
  size: string;
  type: 'pdf' | 'docx' | 'xlsx' | 'image' | 'video';
  url: string;
  error?: string;
}

export async function uploadFileToServer(file: File): Promise<UploadedFileResponse> {
  const maxBytes = 15 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('Dung lượng tệp vượt quá giới hạn 15 MB.');
  }
  const buf = await file.arrayBuffer();
  const res = await fetch(apiUrl('/api/upload'), {
    method: 'POST',
    headers: {
      ...getAuthHeaders(),
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: buf,
  });
  const data = (await res.json().catch(() => ({}))) as Partial<UploadedFileResponse> & { error?: string };
  if (!res.ok || !data.ok || !data.url) {
    throw new Error(data.error || 'Tải tệp lên máy chủ thất bại.');
  }
  return data as UploadedFileResponse;
}

export async function syncToServer<T = Record<string, unknown>>(
  endpoint: string,
  payload: unknown,
  clientId?: string
): Promise<{ ok: boolean; status: number; error?: string; data?: T }> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    };
    if (clientId) {
      headers['X-Client-Id'] = clientId;
    }
    const res = await fetch(apiUrl(endpoint), {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
    return {
      ok: res.ok && json.ok !== false,
      status: res.status,
      error: json.error,
      data: json,
    };
  } catch {
    return { ok: false, status: 0, error: 'Không kết nối được tới máy chủ.' };
  }
}
