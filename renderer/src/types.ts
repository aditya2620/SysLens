export type SafetyLevel = 'safe' | 'review' | 'danger';
export type ProcessRisk = 'critical' | 'trusted' | 'safe_to_end' | 'unknown';

export interface DriveInfo {
  device: string;
  mountpoint: string;
  fstype: string;
  total_bytes: number;
  used_bytes: number;
  free_bytes: number;
  percent_used: number;
}

export interface SystemOverview {
  home_dir: string;
  drives: DriveInfo[];
  local_engine: boolean;
}

export interface ScanItem {
  name: string;
  path: string;
  is_dir: boolean;
  size_bytes: number;
  item_count: number;
  safety: SafetyLevel;
  category: string;
  reason: string;
}

export interface ScanResult {
  path: string;
  parent: string | null;
  total_bytes: number;
  summary: {
    safe_bytes: number;
    review_bytes: number;
    danger_bytes: number;
  };
  elapsed_ms: number;
  total_children: number;
  children: ScanItem[];
}

export interface ProcessItem {
  pid: number;
  name: string;
  exe: string | null;
  memory_mb: number;
  cpu_percent: number;
  status: string;
  username: string | null;
  risk: ProcessRisk;
  description: string;
  can_terminate: boolean;
}

export interface DuplicateGroup {
  hash: string;
  size_bytes: number;
  wasted_bytes: number;
  keep: string;
  duplicates: string[];
  all_paths: string[];
}

export interface DuplicateResult {
  path: string;
  scanned_files: number;
  duplicate_groups: number;
  total_wasted_bytes: number;
  groups: DuplicateGroup[];
}

export interface CleanupSuggestion {
  label: string;
  path: string;
  total_bytes: number;
  item_count: number;
  top_items: { name: string; path: string; size_bytes: number }[];
}

export interface AIExplainResponse {
  source: string;
  safety: SafetyLevel;
  category: string;
  explanation: string;
}

export interface AppItem {
  name: string;
  category: 'installed' | 'system';
  publisher: string;
  version: string;
  stack: string;
  install_location: string | null;
  install_date: string | null;
  size_mb: number | null;
  is_running: boolean;
  pids: number[];
  ram_mb: number;
  cpu_percent: number;
  inactive_days: number | null;
  last_active: string | null;
  activity_status: 'running' | 'recent' | 'idle' | 'unused_long_time' | 'unknown';
}

export interface ApplicationsResponse {
  count: number;
  installed_count: number;
  system_count: number;
  running_count: number;
  unused_count: number;
  applications: AppItem[];
}

export interface StartupItem {
  name: string;
  command: string;
  source: string;
  impact: 'system' | 'optional';
  is_running: boolean;
  ram_mb: number;
  pids: number[];
}

export interface StartupResponse {
  count: number;
  running_count: number;
  total_ram_mb: number;
  items: StartupItem[];
}

export interface PortItem {
  pid: number;
  process_name: string;
  protocol: 'TCP' | 'UDP';
  local_addr: string;
  port: number;
  remote_addr: string;
  status: string;
}

export interface DevCacheItem {
  name: string;
  kind: string;
  project: string;
  path: string;
  size_bytes: number;
  inactive_days: number;
  last_modified: string;
  stale: boolean;
}

export interface DevRadarResponse {
  path: string;
  count: number;
  total_bytes: number;
  stale_bytes: number;
  elapsed_ms: number;
  items: DevCacheItem[];
}
