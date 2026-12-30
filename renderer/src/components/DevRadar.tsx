import { useState } from 'react';
import { Code2, ExternalLink, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { api, formatBytes } from '../api';
import type { DevRadarResponse } from '../types';
import { PathInput } from './PathInput';

export function DevRadar({ defaultPath }: { defaultPath: string }) {
  const [pathInput, setPathInput] = useState(defaultPath);
  const [data, setData] = useState<DevRadarResponse | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'name' | 'size' | 'age'>('size');
  const [sortAsc, setSortAsc] = useState(false);

  const toggleSort = (col: 'name' | 'size' | 'age') => {
    if (sortBy === col) setSortAsc((p) => !p);
    else {
      setSortBy(col);
      setSortAsc(col === 'name');
    }
  };
  const sortIcon = (col: 'name' | 'size' | 'age') => (sortBy === col ? (sortAsc ? ' ↑' : ' ↓') : '');

  const sortedItems = [...(data?.items ?? [])].sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'name') cmp = `${a.project}/${a.name}`.localeCompare(`${b.project}/${b.name}`);
    else if (sortBy === 'size') cmp = a.size_bytes - b.size_bytes;
    else cmp = a.inactive_days - b.inactive_days;
    return sortAsc ? cmp : -cmp;
  });

  const scan = async (target = pathInput, clearStatus = true) => {
    if (loading) return;
    setLoading(true);
    setError(null);
    if (clearStatus) setStatus(null);
    try {
      const res = await api.devRadar(target);
      setData(res);
      setPathInput(res.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dev radar scan failed');
    } finally {
      setLoading(false);
    }
  };

  const toggle = (path: string) => {
    setSelected((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const selectedPaths = Object.entries(selected)
    .filter(([, v]) => v)
    .map(([k]) => k);

  const handleRecycle = async () => {
    if (selectedPaths.length === 0) return;
    if (!window.confirm(`Send ${selectedPaths.length} dev cache folder(s) to Recycle Bin?`)) return;
    setCleaning(true);
    setError(null);
    try {
      const res = await api.recyclePaths(selectedPaths);
      const recycledSet = new Set(res.recycled.map((p) => p.toLowerCase()));
      if (recycledSet.size > 0 && data) {
        const remaining = data.items.filter((i) => !recycledSet.has(i.path.toLowerCase()));
        setData({
          ...data,
          count: remaining.length,
          total_bytes: remaining.reduce((s, i) => s + i.size_bytes, 0),
          stale_bytes: remaining.filter((i) => i.stale).reduce((s, i) => s + i.size_bytes, 0),
          items: remaining,
        });
      }
      setStatus(`Recycled ${res.recycled.length} cache folder(s), freed ${formatBytes(res.freed_bytes)}.`);
      setSelected({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cleanup failed');
    } finally {
      setCleaning(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ padding: 14, display: 'flex', gap: 10, alignItems: 'center' }}>
        <PathInput
          value={pathInput}
          onChange={setPathInput}
          onSubmit={(val) => scan(val)}
          placeholder="Workspace root folder (e.g. C:\Users\...\Documents)"
        />
        <button className="btn btn-primary" disabled={loading} onClick={() => scan()}>
          {loading ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
          {loading ? 'Scanning...' : 'Scan Caches'}
        </button>
        <button
          className="btn btn-danger"
          disabled={selectedPaths.length === 0 || cleaning}
          onClick={handleRecycle}
        >
          {cleaning ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
          Recycle ({selectedPaths.length})
        </button>
      </div>

      {loading && (
        <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <Loader2 size={15} className="spin" color="var(--accent)" />
            <span>Scanning for node_modules, .venv, .gradle, and build caches...</span>
          </div>
          <div className="loader-bar" />
        </div>
      )}

      {error && (
        <div className="card" style={{ padding: 12, borderColor: 'rgba(239,68,68,0.4)', color: '#fca5a5', fontSize: 13 }}>
          {error}
        </div>
      )}
      {status && (
        <div className="card" style={{ padding: 12, borderColor: 'rgba(16,185,129,0.4)', color: '#6ee7b7', fontSize: 13 }}>
          {status}
        </div>
      )}

      {!data && !loading && (
        <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--muted)' }}>
          Click <strong>Scan Caches</strong> to find heavy <span className="mono">node_modules</span>,{' '}
          <span className="mono">.venv</span>, <span className="mono">.gradle</span>, and build caches in{' '}
          <span className="mono">{pathInput}</span>.
        </div>
      )}

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Caches Found</div>
              <div className="tabular" style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{data.count}</div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>{data.elapsed_ms} ms</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--accent)' }}>Total Reclaimable</div>
              <div className="mono" style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{formatBytes(data.total_bytes)}</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: '#fbbf24' }}>Stale (30d+ Untouched)</div>
              <div className="mono" style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{formatBytes(data.stale_bytes)}</div>
            </div>
          </div>

          <div className="card" style={{ overflow: 'hidden' }}>
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
                  <th style={{ padding: '10px 14px', width: 34 }}>
                    <input
                      type="checkbox"
                      checked={data.items.length > 0 && data.items.every((i) => selected[i.path])}
                      onChange={() => {
                        const allChecked = data.items.every((i) => selected[i.path]);
                        if (allChecked) {
                          setSelected({});
                        } else {
                          const next: Record<string, boolean> = {};
                          data.items.forEach((i) => {
                            next[i.path] = true;
                          });
                          setSelected(next);
                        }
                      }}
                      title="Select all"
                    />
                  </th>
                  <th style={{ padding: '10px 14px', cursor: 'pointer' }} onClick={() => toggleSort('name')}>Project / Folder{sortIcon('name')}</th>
                  <th style={{ padding: '10px 14px' }}>Type</th>
                  <th style={{ padding: '10px 14px', cursor: 'pointer' }} onClick={() => toggleSort('size')}>Size{sortIcon('size')}</th>
                  <th style={{ padding: '10px 14px', cursor: 'pointer' }} onClick={() => toggleSort('age')}>Last Touched{sortIcon('age')}</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Open</th>
                </tr>
              </thead>
              <tbody>
                {sortedItems.map((item) => (
                  <tr key={item.path} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '10px 14px' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(selected[item.path])}
                        onChange={() => toggle(item.path)}
                      />
                    </td>
                    <td style={{ padding: '10px 14px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                        <Code2 size={15} color="var(--accent)" />
                        <span>{item.project} / {item.name}</span>
                      </div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{item.path}</div>
                    </td>
                    <td style={{ padding: '10px 14px', color: 'var(--muted)' }}>{item.kind}</td>
                    <td className="mono" style={{ padding: '10px 14px', fontWeight: 600 }}>{formatBytes(item.size_bytes)}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 600,
                          background: item.stale ? 'rgba(245, 158, 11, 0.14)' : 'rgba(56, 189, 248, 0.12)',
                          color: item.stale ? '#fbbf24' : '#38bdf8',
                        }}
                      >
                        {item.inactive_days}d ago ({item.last_modified})
                      </span>
                    </td>
                    <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                      <button
                        className="btn"
                        style={{ padding: '5px 8px' }}
                        onClick={() => api.openInOS(item.path)}
                        title="Open in OS File Explorer"
                      >
                        <ExternalLink size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
