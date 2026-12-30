import { useState } from 'react';
import { Copy, ExternalLink, Loader2, Search, Trash2 } from 'lucide-react';
import { api, formatBytes } from '../api';
import type { DuplicateResult } from '../types';
import { PathInput } from './PathInput';

export function DuplicateFinder({ defaultPath }: { defaultPath: string }) {
  const [pathInput, setPathInput] = useState(defaultPath);
  const [result, setResult] = useState<DuplicateResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const scan = async (clearStatus = true) => {
    if (loading) return;
    setLoading(true);
    if (clearStatus) setStatus(null);
    try {
      const data = await api.duplicates(pathInput);
      setResult(data);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Duplicate scan failed');
    } finally {
      setLoading(false);
    }
  };

  const recycleDuplicates = async (paths: string[]) => {
    if (!window.confirm(`Send ${paths.length} duplicate file(s) to Recycle Bin?`)) return;
    const res = await api.recyclePaths(paths);
    setStatus(`Recycled ${res.recycled.length} file(s), freed ${formatBytes(res.freed_bytes)}.`);
    await scan(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ padding: 14, display: 'flex', gap: 10 }}>
        <PathInput
          value={pathInput}
          onChange={setPathInput}
          onSubmit={() => scan()}
          placeholder="Folder to scan for duplicates..."
        />
        <button className="btn btn-primary" disabled={loading} onClick={() => scan()}>
          {loading ? <Loader2 size={15} className="spin" /> : <Search size={15} />}
          {loading ? 'Hashing...' : 'Find Duplicates'}
        </button>
      </div>

      {loading && (
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <Loader2 size={16} className="spin" color="var(--accent)" />
            <span>Comparing file sizes and SHA-256 hashes in <span className="mono">{pathInput}</span>...</span>
          </div>
          <div className="loader-bar" />
        </div>
      )}

      {status && (
        <div className="card" style={{ padding: 12, fontSize: 13, color: '#22d3ee' }}>
          {status}
        </div>
      )}

      {result && (
        <>
          <div className="card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600 }}>{result.duplicate_groups} duplicate groups found</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                Scanned {result.scanned_files} files • Wasted space: <strong>{formatBytes(result.total_wasted_bytes)}</strong>
              </div>
            </div>
            {result.groups.length > 0 && (
              <button
                className="btn btn-danger"
                onClick={() => recycleDuplicates(result.groups.flatMap((g) => g.duplicates))}
              >
                <Trash2 size={14} /> Recycle All Extras
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {result.groups.map((g) => (
              <div key={g.hash} className="card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                    <Copy size={15} color="#ec4899" />
                    <span>{formatBytes(g.size_bytes)} each</span>
                    <span style={{ color: 'var(--muted)', fontWeight: 400 }}>({formatBytes(g.wasted_bytes)} wasted)</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className="btn"
                      onClick={() => api.openInOS(g.keep)}
                      title="Open folder in OS File Explorer"
                    >
                      <ExternalLink size={13} />
                    </button>
                    <button className="btn btn-danger" onClick={() => recycleDuplicates(g.duplicates)}>
                      <Trash2 size={13} /> Keep 1, Recycle {g.duplicates.length}
                    </button>
                  </div>
                </div>
                <div className="mono" style={{ fontSize: 12, color: '#34d399' }}>KEEP: {g.keep}</div>
                {g.duplicates.map((d) => (
                  <div key={d} className="mono" style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                    DUP: {d}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
