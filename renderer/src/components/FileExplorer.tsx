import { useState } from 'react';
import { ArrowUp, Folder, File, Search, Trash2, RefreshCw, Loader2 } from 'lucide-react';
import { ResponsiveContainer, Treemap, Tooltip } from 'recharts';
import { api, formatBytes } from '../api';
import type { ScanItem, ScanResult } from '../types';
import { SafetyBadge } from './SafetyBadge';

interface FileExplorerProps {
  initialPath: string;
  onAskAI: (item: ScanItem) => void;
}

const SAFETY_COLORS = {
  safe: '#10b981',
  review: '#f59e0b',
  danger: '#ef4444',
};

function TreemapCell(props: any) {
  const { x, y, width, height, name, fill } = props;
  if (!width || !height || width < 32 || height < 22) return <g />;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={fill} fillOpacity={0.78} stroke="#090b10" rx={4} />
      <text x={x + 6} y={y + 16} fill="#fff" fontSize={11} fontWeight={500}>
        {String(name ?? '').slice(0, Math.floor(width / 7))}
      </text>
    </g>
  );
}

export function FileExplorer({ initialPath, onAskAI }: FileExplorerProps) {
  const [pathInput, setPathInput] = useState(initialPath);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const runScan = async (target: string) => {
    setLoading(true);
    setError(null);
    setStatusMsg(null);
    try {
      const data = await api.scan(target);
      setResult(data);
      setPathInput(data.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRecycle = async (item: ScanItem) => {
    if (item.safety === 'danger') return;
    if (!window.confirm(`Send "${item.name}" (${formatBytes(item.size_bytes)}) to Recycle Bin?`)) return;
    try {
      const res = await api.recyclePaths([item.path]);
      if (res.recycled.length > 0) {
        setStatusMsg(`Moved "${item.name}" to Recycle Bin (${formatBytes(res.freed_bytes)}).`);
        await runScan(pathInput);
      } else if (res.blocked.length > 0) {
        setError(res.blocked[0].reason);
      } else if (res.errors.length > 0) {
        setError(res.errors[0].error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recycle failed');
    }
  };

  const treemapData =
    result?.children
      .filter((c) => c.size_bytes > 0)
      .slice(0, 24)
      .map((c) => ({
        name: c.name,
        size: c.size_bytes,
        fill: SAFETY_COLORS[c.safety],
      })) ?? [];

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
        <input
          className="input mono"
          style={{ flex: 1 }}
          value={pathInput}
          onChange={(e) => setPathInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && runScan(pathInput)}
          placeholder="Enter folder or drive path (e.g. C:\Users\...)"
        />
        <button className="btn btn-primary" disabled={loading} onClick={() => runScan(pathInput)}>
          {loading ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
          {loading ? 'Scanning...' : 'Scan'}
        </button>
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
            <div className="card" style={{ padding: 16, height: 220 }}>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Storage Treemap (Top Items)</div>
              <ResponsiveContainer width="100%" height="88%">
                <Treemap
                  data={treemapData}
                  dataKey="size"
                  stroke="#090b10"
                  content={<TreemapCell />}
                >
                  <Tooltip
                    formatter={(val: number) => formatBytes(val)}
                    contentStyle={{ background: '#111520', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8 }}
                  />
                </Treemap>
              </ResponsiveContainer>
            </div>
          )}

          <div className="card" style={{ overflow: 'hidden' }}>
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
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
                        <button className="btn" onClick={() => onAskAI(item)} title="Inspect item">
                          <Search size={13} /> Inspect
                        </button>
                        <button
                          className="btn btn-danger"
                          disabled={item.safety === 'danger'}
                          onClick={() => handleRecycle(item)}
                          title={item.safety === 'danger' ? 'Protected system item' : 'Move to Recycle Bin'}
                        >
                          <Trash2 size={13} />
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
