import type {
  AIExplainResponse,
  ApplicationsResponse,
  CleanupSuggestion,
  DevRadarResponse,
  DuplicateResult,
  PortItem,
  ProcessItem,
  ScanResult,
  StartupResponse,
  SystemOverview,
} from './types';

const API_BASE = 'http://127.0.0.1:8000';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  health: () => request<{ status: string }>('/api/health'),
  overview: () => request<SystemOverview>('/api/system/overview'),
  scan: (path: string) =>
    request<ScanResult>(`/api/scan?path=${encodeURIComponent(path)}`),
  suggestPaths: (q: string, includeFiles = false) =>
    request<{ suggestions: string[] }>(
      `/api/paths/suggest?q=${encodeURIComponent(q)}&include_files=${includeFiles}`,
    ),
  processes: () =>
    request<{ count: number; processes: ProcessItem[] }>('/api/processes'),
  applications: () =>
    request<ApplicationsResponse>('/api/applications'),
  startup: () =>
    request<StartupResponse>('/api/startup'),
  ports: () =>
    request<{ count: number; ports: PortItem[] }>('/api/ports'),
  lockingProcesses: (path: string) =>
    request<{ path: string; processes: { pid: number; name: string; match: string }[] }>(
      `/api/processes/locking?path=${encodeURIComponent(path)}`,
    ),
  devRadar: (path: string) =>
    request<DevRadarResponse>(`/api/dev-radar?path=${encodeURIComponent(path)}`),
  openInOS: (path: string) =>
    request<{ opened: string }>('/api/system/open-folder', {
      method: 'POST',
      body: JSON.stringify({ path }),
    }),
  killProcess: (pid: number) =>
    request<{ terminated: boolean; pid: number; name: string }>(
      `/api/processes/${pid}/kill`,
      { method: 'POST' },
    ),
  duplicates: (path: string) =>
    request<DuplicateResult>(`/api/duplicates?path=${encodeURIComponent(path)}`),
  cleanupSuggestions: () =>
    request<{ suggestions: CleanupSuggestion[] }>('/api/cleanup/suggestions'),
  recyclePaths: (paths: string[]) =>
    request<{
      recycled: string[];
      blocked: { path: string; reason: string }[];
      errors: { path: string; error: string }[];
      freed_bytes: number;
    }>('/api/cleanup/recycle', {
      method: 'POST',
      body: JSON.stringify({ paths }),
    }),
  explainAI: (payload: {
    query: string;
    target_path?: string;
    process_name?: string;
  }) =>
    request<AIExplainResponse>('/api/ai/explain', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(val >= 10 || i === 0 ? 1 : 2)} ${units[i]}`;
}
