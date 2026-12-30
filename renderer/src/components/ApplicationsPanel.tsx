import { useEffect, useState } from 'react';
import { AppWindow, FolderOpen, Loader2, RefreshCw, X } from 'lucide-react';
import { api } from '../api';
import type { AppItem, ApplicationsResponse, StartupResponse } from '../types';

interface ApplicationsPanelProps {
  onExplorePath: (path: string) => void;
}

function ActivityBadge({ app }: { app: AppItem }) {
  if (app.is_running) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '3px 9px',
          borderRadius: 999,
          fontSize: 11,
          fontWeight: 600,
          background: 'rgba(16, 185, 129, 0.14)',
          color: '#34d399',
        }}
      >
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#34d399' }} />
        Running
      </span>
    );
  }
  if (app.activity_status === 'unused_long_time') {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          padding: '3px 9px',
          borderRadius: 999,
          fontSize: 11,
          fontWeight: 600,
          background: 'rgba(245, 158, 11, 0.14)',
          color: '#fbbf24',
        }}
      >
        Inactive {app.inactive_days}d
      </span>
    );
  }
  if (app.activity_status === 'idle') {
    return (
      <span style={{ fontSize: 12, color: 'var(--muted)' }}>
        Idle ({app.inactive_days}d)
      </span>
    );
  }
  if (app.activity_status === 'recent') {
    return (
      <span style={{ fontSize: 12, color: '#38bdf8' }}>
        Recent ({app.inactive_days}d)
      </span>
    );
  }
  return <span style={{ fontSize: 12, color: 'var(--muted)' }}>Stopped</span>;
}

export function ApplicationsPanel({ onExplorePath }: ApplicationsPanelProps) {
  const [data, setData] = useState<ApplicationsResponse | null>(null);
  const [startupData, setStartupData] = useState<StartupResponse | null>(null);
  const [category, setCategory] = useState<'installed' | 'system' | 'startup'>('installed');
  const [activityFilter, setActivityFilter] = useState<'all' | 'running' | 'unused_long_time'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'ram' | 'size' | 'last_active'>('ram');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedApp, setSelectedApp] = useState<AppItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (targetCategory = category) => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      if (targetCategory === 'startup') {
        const res = await api.startup();
        setStartupData(res);
      } else {
        const res = await api.applications();
        setData(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const switchCategory = (next: 'installed' | 'system' | 'startup') => {
    setCategory(next);
    setSelectedApp(null);
    if (next === 'startup' && !startupData) {
      load('startup');
    }
  };

  const toggleSort = (col: 'name' | 'ram' | 'size' | 'last_active') => {
    if (sortBy === col) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(col);
      setSortAsc(col === 'name');
    }
  };

  const sortIcon = (col: 'name' | 'ram' | 'size' | 'last_active') =>
    sortBy === col ? (sortAsc ? ' ↑' : ' ↓') : '';

  const apps = data?.applications ?? [];
  const categoryApps = apps.filter((a) => a.category === category);
  const visible = categoryApps
    .filter((a) => {
      if (activityFilter === 'running' && !a.is_running) return false;
      if (activityFilter === 'unused_long_time' && a.activity_status !== 'unused_long_time') return false;
      if (search) {
        const q = search.toLowerCase();
        return a.name.toLowerCase().includes(q) || a.publisher.toLowerCase().includes(q);
      }
      return true;
    })
    .sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'ram') cmp = a.ram_mb - b.ram_mb;
      else if (sortBy === 'size') cmp = (a.size_mb ?? -1) - (b.size_mb ?? -1);
      else cmp = (a.last_active ?? '').localeCompare(b.last_active ?? '');
      return sortAsc ? cmp : -cmp;
    });

  const runningInCategory = categoryApps.filter((a) => a.is_running);
  const totalRamMb = runningInCategory.reduce((sum, a) => sum + a.ram_mb, 0);
  const unusedInCategory = categoryApps.filter((a) => a.activity_status === 'unused_long_time').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Toggle & Controls */}
      <div className="card" style={{ padding: 14, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div
          style={{
            display: 'inline-flex',
            padding: 3,
            borderRadius: 9,
            background: 'var(--bg)',
            border: '1px solid var(--border)',
          }}
        >
          <button
            className={`btn ${category === 'installed' ? 'btn-primary' : ''}`}
            style={{ border: 'none', padding: '6px 12px' }}
            onClick={() => switchCategory('installed')}
          >
            Installed Apps ({data?.installed_count ?? 0})
          </button>
          <button
            className={`btn ${category === 'system' ? 'btn-primary' : ''}`}
            style={{ border: 'none', padding: '6px 12px' }}
            onClick={() => switchCategory('system')}
          >
            System Apps ({data?.system_count ?? 0})
          </button>
          <button
            className={`btn ${category === 'startup' ? 'btn-primary' : ''}`}
            style={{ border: 'none', padding: '6px 12px' }}
            onClick={() => switchCategory('startup')}
          >
            Startup Apps ({startupData?.count ?? '…'})
          </button>
        </div>

        <input
          className="input"
          style={{ flex: 1, minWidth: 180 }}
          placeholder="Search app or publisher..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {category !== 'startup' &&
          (['all', 'running', 'unused_long_time'] as const).map((f) => (
            <button
              key={f}
              className={`btn ${activityFilter === f ? 'btn-primary' : ''}`}
              onClick={() => setActivityFilter(f)}
            >
              {f === 'all' ? 'All' : f === 'running' ? 'Running Now' : 'Inactive 60d+'}
            </button>
          ))}

        <button className="btn" onClick={() => load()} disabled={loading}>
          {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
          {loading ? 'Scanning...' : 'Refresh'}
        </button>
      </div>

      {loading && (
        <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <Loader2 size={15} className="spin" color="var(--accent)" />
            <span>Inspecting installed &amp; system apps, RAM usage, and last activity...</span>
          </div>
          <div className="loader-bar" />
        </div>
      )}

      {error && (
        <div className="card" style={{ padding: 12, borderColor: 'rgba(239,68,68,0.4)', color: '#fca5a5', fontSize: 13 }}>
          {error}
        </div>
      )}

      {category === 'startup' ? (
        <div className="card" style={{ overflow: 'hidden' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
                <th style={{ padding: '10px 14px' }}>Startup Item</th>
                <th style={{ padding: '10px 14px' }}>Source</th>
                <th style={{ padding: '10px 14px' }}>Status</th>
                <th style={{ padding: '10px 14px' }}>Live RAM</th>
                <th style={{ padding: '10px 14px' }}>Command</th>
              </tr>
            </thead>
            <tbody>
              {(startupData?.items ?? [])
                .filter((s) => !search || s.name.toLowerCase().includes(search.toLowerCase()) || s.command.toLowerCase().includes(search.toLowerCase()))
                .map((s) => (
                  <tr key={`${s.source}-${s.name}`} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '10px 14px', fontWeight: 600 }}>{s.name}</td>
                    <td style={{ padding: '10px 14px', color: 'var(--muted)' }}>{s.source}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <span
                        style={{
                          padding: '3px 9px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 600,
                          background: s.is_running ? 'rgba(16, 185, 129, 0.14)' : 'rgba(148, 163, 184, 0.12)',
                          color: s.is_running ? '#34d399' : 'var(--muted)',
                        }}
                      >
                        {s.is_running ? 'Running' : 'Idle'}
                      </span>
                    </td>
                    <td className="mono" style={{ padding: '10px 14px' }}>
                      {s.is_running ? `${s.ram_mb} MB` : '—'}
                    </td>
                    <td className="mono" style={{ padding: '10px 14px', fontSize: 11, color: 'var(--muted)', maxWidth: 340, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={s.command}>
                      {s.command}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
      {/* Summary Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            {category === 'installed' ? 'Installed Apps' : 'System Apps'}
          </div>
          <div className="tabular" style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
            {categoryApps.length}
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: '#34d399' }}>Currently Running</div>
          <div className="tabular" style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
            {runningInCategory.length}
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: 'var(--accent)' }}>Live RAM Used</div>
          <div className="mono" style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
            {totalRamMb.toFixed(1)} MB
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: '#fbbf24' }}>Inactive 60+ Days</div>
          <div className="tabular" style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
            {unusedInCategory}
          </div>
        </div>
      </div>

      {/* Main Table + Detail Drawer */}
      <div style={{ display: 'grid', gridTemplateColumns: selectedApp ? '1fr 340px' : '1fr', gap: 16, alignItems: 'start' }}>
        <div className="card" style={{ overflow: 'hidden' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
                <th style={{ padding: '10px 14px', cursor: 'pointer' }} onClick={() => toggleSort('name')}>Application{sortIcon('name')}</th>
                <th style={{ padding: '10px 14px' }}>Status</th>
                <th style={{ padding: '10px 14px', cursor: 'pointer' }} onClick={() => toggleSort('ram')}>RAM{sortIcon('ram')}</th>
                <th style={{ padding: '10px 14px', cursor: 'pointer' }} onClick={() => toggleSort('size')}>Disk Size{sortIcon('size')}</th>
                <th style={{ padding: '10px 14px', cursor: 'pointer' }} onClick={() => toggleSort('last_active')}>Last Active{sortIcon('last_active')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((app) => (
                <tr
                  key={`${app.category}-${app.name}`}
                  onClick={() => setSelectedApp(app)}
                  style={{
                    borderBottom: '1px solid var(--border)',
                    cursor: 'pointer',
                    background: selectedApp?.name === app.name ? 'rgba(56, 189, 248, 0.08)' : undefined,
                  }}
                >
                  <td style={{ padding: '10px 14px' }}>
                    <div style={{ fontWeight: 600 }}>{app.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {app.publisher} · v{app.version}
                    </div>
                  </td>
                  <td style={{ padding: '10px 14px' }}>
                    <ActivityBadge app={app} />
                  </td>
                  <td className="mono" style={{ padding: '10px 14px' }}>
                    {app.is_running ? `${app.ram_mb} MB` : '—'}
                  </td>
                  <td className="mono" style={{ padding: '10px 14px', color: 'var(--muted)' }}>
                    {app.size_mb !== null ? `${app.size_mb} MB` : '—'}
                  </td>
                  <td className="mono" style={{ padding: '10px 14px', color: 'var(--muted)' }}>
                    {app.last_active ?? '—'}
                  </td>
                </tr>
              ))}
              {visible.length === 0 && !loading && (
                <tr>
                  <td colSpan={5} style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>
                    No matching applications found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {selectedApp && (
          <div className="card" style={{ padding: 18, position: 'sticky', top: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AppWindow size={18} color="var(--accent)" />
                <div style={{ fontWeight: 700, fontSize: 15 }}>{selectedApp.name}</div>
              </div>
              <button className="btn" style={{ padding: 4 }} onClick={() => setSelectedApp(null)}>
                <X size={14} />
              </button>
            </div>

            <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
              <div><span style={{ color: 'var(--muted)' }}>Category:</span> <strong>{selectedApp.category === 'system' ? 'System Application' : 'Installed Application'}</strong></div>
              <div><span style={{ color: 'var(--muted)' }}>Publisher:</span> {selectedApp.publisher}</div>
              <div><span style={{ color: 'var(--muted)' }}>Version:</span> <span className="mono">{selectedApp.version}</span></div>
              <div><span style={{ color: 'var(--muted)' }}>Status:</span> <ActivityBadge app={selectedApp} /></div>
              <div><span style={{ color: 'var(--muted)' }}>Live RAM / CPU:</span> <span className="mono">{selectedApp.is_running ? `${selectedApp.ram_mb} MB / ${selectedApp.cpu_percent}%` : 'Not running'}</span></div>
              {selectedApp.pids.length > 0 && (
                <div><span style={{ color: 'var(--muted)' }}>Active PIDs:</span> <span className="mono">{selectedApp.pids.join(', ')}</span></div>
              )}
              <div><span style={{ color: 'var(--muted)' }}>Disk Size:</span> <span className="mono">{selectedApp.size_mb !== null ? `${selectedApp.size_mb} MB` : 'Unknown'}</span></div>
              <div><span style={{ color: 'var(--muted)' }}>Installed On:</span> <span className="mono">{selectedApp.install_date ?? 'Unknown'}</span></div>
              <div><span style={{ color: 'var(--muted)' }}>Last Active:</span> <span className="mono">{selectedApp.last_active ?? 'Unknown'}</span></div>
              {selectedApp.install_location && (
                <div>
                  <div style={{ color: 'var(--muted)', marginBottom: 4 }}>Install Location:</div>
                  <div className="mono" style={{ wordBreak: 'break-all', fontSize: 11, color: '#cbd5e1' }}>
                    {selectedApp.install_location}
                  </div>
                  <button
                    className="btn"
                    style={{ marginTop: 10, width: '100%', justifyContent: 'center' }}
                    onClick={() => onExplorePath(selectedApp.install_location!)}
                  >
                    <FolderOpen size={14} /> Open in Disk Explorer
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
