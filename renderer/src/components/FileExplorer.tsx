import { useEffect, useState } from 'react';
import { ArrowUp, ExternalLink, Folder, File, Search, Trash2, RefreshCw, Loader2, X } from 'lucide-react';
import { ResponsiveContainer, Treemap, Tooltip } from 'recharts';
import { api, formatBytes } from '../api';
import type { ScanItem, ScanResult } from '../types';
import { PathInput } from './PathInput';
import { SafetyBadge } from './SafetyBadge';

interface FileExplorerProps {
  initialPath: string;
}

const TREEMAP_PALETTE = [
  '#0284c7', // sky
  '#0d9488', // teal
  '#d97706', // amber
  '#4f46e5', // indigo
  '#059669', // emerald
  '#e11d48', // rose
  '#7c3aed', // violet
  '#2563eb', // blue
  '#ca8a04', // gold
  '#db2777', // pink
];

function TreemapCell(props: any) {
  const { x, y, width, height, name, size, fill, is_dir, path, onDive } = props;
  const clickable = Boolean(is_dir && path && onDive);
  const handleClick = () => {
    if (clickable) onDive(path);
  };

  if (!width || !height || width < 44 || height < 24) {
    return (
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill={fill}
        fillOpacity={0.85}
        stroke="#0a0c10"
        strokeWidth={2}
        rx={4}
        style={{ cursor: clickable ? 'pointer' : 'default' }}
        onClick={handleClick}
      />
    );
  }
  const maxChars = Math.max(3, Math.floor((width - 14) / 7));
  const label = String(name ?? '');
  const clipped = label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;

  return (
    <g style={{ cursor: clickable ? 'pointer' : 'default' }} onClick={handleClick}>
      <rect x={x} y={y} width={width} height={height} fill={fill} fillOpacity={0.88} stroke="#0a0c10" strokeWidth={2} rx={4} />
      <text
        x={x + 7}
        y={y + 17}
        fill="#ffffff"
        stroke="rgba(0,0,0,0.75)"
        strokeWidth={3}
        paintOrder="stroke"
        fontSize={11}
        fontWeight={600}
        style={{ pointerEvents: 'none' }}
      >
        {clipped}
      </text>
      {height >= 40 && width >= 68 && typeof size === 'number' && (
        <text
          x={x + 7}
          y={y + 32}
          fill="rgba(255,255,255,0.92)"
          stroke="rgba(0,0,0,0.75)"
          strokeWidth={2.5}
          paintOrder="stroke"
          fontSize={10}
          fontWeight={500}
          style={{ pointerEvents: 'none' }}
        >
          {formatBytes(size)}
        </text>
      )}
    </g>
  );
}

function TreemapTooltip({ active, payload }: any) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div
      style={{
        background: '#11141b',
        border: '1px solid rgba(255,255,255,0.16)',
        borderRadius: 8,
        padding: '8px 12px',
        color: '#f3f4f6',
        fontSize: 12,
        boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
      }}
    >
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{item.name}</div>
      <div className="mono" style={{ color: '#38bdf8', fontWeight: 600 }}>
        {formatBytes(item.size)}
      </div>
      {item.is_dir && (
        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
          Click to open folder
        </div>
      )}
    </div>
  );
}

export function FileExplorer({ initialPath }: FileExplorerProps) {
  const [pathInput, setPathInput] = useState(initialPath);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [recyclingPath, setRecyclingPath] = useState<string | null>(null);
  const [bulkRecycling, setBulkRecycling] = useState(false);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [inspectedItem, setInspectedItem] = useState<ScanItem | null>(null);
  const [lockingProcs, setLockingProcs] = useState<{ pid: number; name: string; match: string }[]>([]);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const inspectItem = async (item: ScanItem) => {
    setInspectedItem(item);
    setLockingProcs([]);
    setInspectLoading(true);
    try {
      const res = await api.lockingProcesses(item.path);
      setLockingProcs(res.processes);
    } catch {
      setLockingProcs([]);
    } finally {
      setInspectLoading(false);
    }
  };

  const runScan = async (target: string, clearStatus = true) => {
    if (loading) return null;
    setLoading(true);
    setError(null);
    setSelected({});
    if (clearStatus) setStatusMsg(null);
    try {
      const data = await api.scan(target);
      setResult(data);
      setPathInput(data.path);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed');
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPath) {
      runScan(initialPath);
    }
  }, [initialPath]);

  const handleRecycle = async (item: ScanItem) => {
    if (item.safety === 'danger') return;
    if (!window.confirm(`Send "${item.name}" (${formatBytes(item.size_bytes)}) to Recycle Bin?`)) return;
    setError(null);
    setStatusMsg(null);
    setRecyclingPath(item.path);
    try {
      const res = await api.recyclePaths([item.path]);
      if (res.recycled.length > 0) {
        setResult((prev) =>
          prev
            ? {
                ...prev,
                total_bytes: Math.max(0, prev.total_bytes - item.size_bytes),
                children: prev.children.filter((c) => c.path.toLowerCase() !== item.path.toLowerCase()),
              }
            : prev,
        );
        setStatusMsg(`Moved "${item.name}" to Recycle Bin (${formatBytes(res.freed_bytes)}).`);
        const refreshed = await runScan(result?.path || pathInput, false);
        const stillExists = refreshed?.children.some((c) => c.path.toLowerCase() === item.path.toLowerCase());
        if (stillExists) {
          setStatusMsg(null);
          setError(
            `"${item.name}" was recycled, but it still exists on disk (a running process like Gradle/IDE/OneDrive may have locked or recreated it).`,
          );
        }
      } else if (res.blocked.length > 0) {
        setError(res.blocked[0].reason);
      } else if (res.errors.length > 0) {
        setError(res.errors[0].error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recycle failed');
    } finally {
      setRecyclingPath(null);
    }
  };

  const selectableItems = result?.children.filter((c) => c.safety !== 'danger') ?? [];
  const selectedPaths = Object.entries(selected)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const allSelectableChecked =
    selectableItems.length > 0 && selectableItems.every((c) => selected[c.path]);

  const handleRecycleSelected = async () => {
    if (selectedPaths.length === 0) return;
    if (!window.confirm(`Send ${selectedPaths.length} selected item(s) to Recycle Bin?`)) return;
    setBulkRecycling(true);
    setError(null);
    try {
      const res = await api.recyclePaths(selectedPaths);
      const recycledSet = new Set(res.recycled.map((p) => p.toLowerCase()));
      if (recycledSet.size > 0) {
        setResult((prev) =>
          prev
            ? {
                ...prev,
                total_bytes: Math.max(0, prev.total_bytes - res.freed_bytes),
                children: prev.children.filter((c) => !recycledSet.has(c.path.toLowerCase())),
              }
            : prev,
        );
        setStatusMsg(`Moved ${res.recycled.length} item(s) to Recycle Bin (${formatBytes(res.freed_bytes)}).`);
        setSelected({});
        await runScan(result?.path || pathInput, false);
      } else if (res.errors.length > 0) {
        setError(res.errors[0].error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk recycle failed');
    } finally {
      setBulkRecycling(false);
    }
  };

  const treemapData =
    result?.children
      .filter((c) => c.size_bytes > 0)
      .slice(0, 80)
      .map((c, idx) => ({
        name: c.name,
        size: c.size_bytes,
        safety: c.safety,
        is_dir: c.is_dir,
        path: c.path,
        fill: TREEMAP_PALETTE[idx % TREEMAP_PALETTE.length],
      })) ?? [];

  const breadcrumbs = (() => {
    if (!result?.path) return [];
    const sep = result.path.includes('\\') ? '\\' : '/';
    const parts = result.path.split(sep).filter(Boolean);
    const crumbs: { label: string; path: string }[] = [];
    if (sep === '/') {
      crumbs.push({ label: '/', path: '/' });
      parts.forEach((p, idx) => {
        crumbs.push({ label: p, path: '/' + parts.slice(0, idx + 1).join('/') });
      });
    } else {
      parts.forEach((p, idx) => {
        const joined = parts.slice(0, idx + 1).join('\\');
        crumbs.push({ label: idx === 0 ? `${p}\\` : p, path: idx === 0 ? `${p}\\` : joined });
      });
    }
    return crumbs;
  })();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ padding: 14, display: 'flex', gap: 10, alignItems: 'center' }}>
        <button
          className="btn"
          disabled={!result?.parent || loading}
          onClick={() => result?.parent && runScan(result.parent)}
          title="Up one folder"
        >
          <ArrowUp size={15} />
        </button>
        <PathInput
          value={pathInput}
          onChange={setPathInput}
          onSubmit={(val) => runScan(val)}
          placeholder="Enter folder or drive path (e.g. C:\)"
        />
        <button className="btn btn-primary" disabled={loading} onClick={() => runScan(pathInput)}>
          {loading ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
          {loading ? 'Scanning...' : 'Scan'}
        </button>
        {result?.path && (
          <button
            className="btn"
            onClick={() => api.openInOS(result.path)}
            title="Open current folder in OS File Explorer"
          >
            <ExternalLink size={14} /> Open
          </button>
        )}
        {selectedPaths.length > 0 && (
          <button
            className="btn btn-danger"
            disabled={bulkRecycling || loading}
            onClick={handleRecycleSelected}
          >
            {bulkRecycling ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
            Recycle Selected ({selectedPaths.length})
          </button>
        )}
      </div>

      {loading && (
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <Loader2 size={16} className="spin" color="var(--accent)" />
            <span>Scanning <span className="mono">{pathInput}</span> and computing folder sizes...</span>
          </div>
          <div className="loader-bar" />
        </div>
      )}

      {error && (
        <div className="card" style={{ padding: 12, borderColor: 'rgba(239,68,68,0.4)', color: '#fca5a5', fontSize: 13 }}>
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="card" style={{ padding: 12, borderColor: 'rgba(16,185,129,0.4)', color: '#6ee7b7', fontSize: 13 }}>
          {statusMsg}
        </div>
      )}

      {!result && !loading && (
        <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--muted)' }}>
          Click <strong>Scan</strong> to analyze <span className="mono">{pathInput}</span>.
        </div>
      )}

      {result && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Total Scanned</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{formatBytes(result.total_bytes)}</div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>{result.elapsed_ms} ms</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: '#34d399' }}>Safe to Clean</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{formatBytes(result.summary.safe_bytes)}</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: '#fbbf24' }}>Review First</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{formatBytes(result.summary.review_bytes)}</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 12, color: '#f87171' }}>Protected</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{formatBytes(result.summary.danger_bytes)}</div>
            </div>
          </div>

          {treemapData.length > 0 && (
            <div className="card" style={{ padding: 16, height: 310 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', fontSize: 12 }}>
                  <span style={{ color: 'var(--muted)', marginRight: 4 }}>Treemap:</span>
                  {breadcrumbs.map((b, idx) => (
                    <span key={b.path} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {idx > 0 && <span style={{ color: 'var(--muted)' }}>/</span>}
                      <button
                        type="button"
                        onClick={() => runScan(b.path)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          padding: '2px 5px',
                          borderRadius: 4,
                          color: idx === breadcrumbs.length - 1 ? 'var(--text)' : 'var(--accent)',
                          fontWeight: idx === breadcrumbs.length - 1 ? 600 : 500,
                          cursor: 'pointer',
                          fontSize: 12,
                        }}
                      >
                        {b.label}
                      </button>
                    </span>
                  ))}
                </div>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                  Click any folder block to dive inside
                </span>
              </div>
              <ResponsiveContainer width="100%" height="86%">
                <Treemap
                  data={treemapData}
                  dataKey="size"
                  stroke="#090b10"
                  content={<TreemapCell onDive={(p: string) => runScan(p)} />}
                >
                  <Tooltip content={<TreemapTooltip />} />
                </Treemap>
              </ResponsiveContainer>
            </div>
          )}

          {inspectedItem && (
            <div className="card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong style={{ fontSize: 14 }}>{inspectedItem.name}</strong>
                  <SafetyBadge level={inspectedItem.safety} />
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>{inspectedItem.category}</span>
                </div>
                <button className="btn" style={{ padding: 4 }} onClick={() => setInspectedItem(null)}>
                  <X size={14} />
                </button>
              </div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>{inspectedItem.path}</div>
              <div style={{ fontSize: 13, marginBottom: 8 }}>{inspectedItem.reason}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                {inspectLoading ? (
                  <span>Checking active file locks...</span>
                ) : lockingProcs.length > 0 ? (
                  <span style={{ color: '#fbbf24' }}>
                    Locked/used by: {lockingProcs.map((p) => `${p.name} (PID ${p.pid})`).join(', ')}
                  </span>
                ) : (
                  <span>No active process locks detected.</span>
                )}
              </div>
            </div>
          )}

          <div className="card" style={{ overflow: 'hidden' }}>
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
                  <th style={{ padding: '10px 14px', width: 34 }}>
                    <input
                      type="checkbox"
                      checked={allSelectableChecked}
                      disabled={selectableItems.length === 0}
                      onChange={() => {
                        if (allSelectableChecked) {
                          setSelected({});
                        } else {
                          const next: Record<string, boolean> = {};
                          selectableItems.forEach((c) => {
                            next[c.path] = true;
                          });
                          setSelected(next);
                        }
                      }}
                      title="Select all non-protected items"
                    />
                  </th>
                  <th style={{ padding: '10px 14px' }}>Name</th>
                  <th style={{ padding: '10px 14px' }}>Size</th>
                  <th style={{ padding: '10px 14px' }}>Safety</th>
                  <th style={{ padding: '10px 14px' }}>Category</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {result.children.map((item) => (
                  <tr key={item.path} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '10px 14px' }}>
                      <input
                        type="checkbox"
                        disabled={item.safety === 'danger'}
                        checked={Boolean(selected[item.path])}
                        onChange={() =>
                          setSelected((prev) => ({ ...prev, [item.path]: !prev[item.path] }))
                        }
                        title={item.safety === 'danger' ? 'Protected system item' : 'Select item'}
                      />
                    </td>
                    <td style={{ padding: '10px 14px' }}>
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: item.is_dir ? 'pointer' : 'default' }}
                        onClick={() => item.is_dir && runScan(item.path)}
                      >
                        {item.is_dir ? <Folder size={16} color="#22d3ee" /> : <File size={16} color="#94a3b8" />}
                        <span style={{ fontWeight: item.is_dir ? 600 : 400 }}>{item.name}</span>
                      </div>
                    </td>
                    <td className="mono" style={{ padding: '10px 14px' }}>{formatBytes(item.size_bytes)}</td>
                    <td style={{ padding: '10px 14px' }}><SafetyBadge level={item.safety} /></td>
                    <td style={{ padding: '10px 14px', color: 'var(--muted)' }} title={item.reason}>{item.category}</td>
                    <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button className="btn" onClick={() => inspectItem(item)} title="Inspect locks & safety">
                          <Search size={13} /> Inspect
                        </button>
                        <button
                          className="btn btn-danger"
                          disabled={item.safety === 'danger' || recyclingPath === item.path}
                          onClick={() => handleRecycle(item)}
                          title={item.safety === 'danger' ? 'Protected system item' : 'Move to Recycle Bin'}
                        >
                          {recyclingPath === item.path ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
                        </button>
                      </div>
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
