import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { api, formatBytes } from '../api';
import type { CleanupSuggestion } from '../types';

export function CleanupWizard() {
  const [suggestions, setSuggestions] = useState<CleanupSuggestion[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const load = async (clearStatus = true) => {
    if (loading) return;
    setLoading(true);
    if (clearStatus) setResultMsg(null);
    try {
      const data = await api.cleanupSuggestions();
      setSuggestions(data.suggestions);
    } catch (err) {
      setResultMsg(err instanceof Error ? err.message : 'Failed to load cleanup suggestions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggle = (path: string) => {
    setSelected((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const selectedPaths = Object.entries(selected)
    .filter(([, v]) => v)
    .map(([k]) => k);

  const handleClean = async () => {
    if (selectedPaths.length === 0) return;
    if (!window.confirm(`Move ${selectedPaths.length} selected item(s) to the Recycle Bin?`)) return;
    setCleaning(true);
    try {
      const res = await api.recyclePaths(selectedPaths);
      const recycledSet = new Set(res.recycled.map((p) => p.toLowerCase()));
      if (recycledSet.size > 0) {
        setSuggestions((prev) =>
          prev.map((group) => {
            const removed = group.top_items.filter((it) => recycledSet.has(it.path.toLowerCase()));
            const removedBytes = removed.reduce((sum, it) => sum + it.size_bytes, 0);
            return {
              ...group,
              total_bytes: Math.max(0, group.total_bytes - removedBytes),
              item_count: Math.max(0, group.item_count - removed.length),
              top_items: group.top_items.filter((it) => !recycledSet.has(it.path.toLowerCase())),
            };
          }),
        );
      }
      setResultMsg(
        `Recycled ${res.recycled.length} items (${formatBytes(res.freed_bytes)} freed).` +
          (res.errors.length ? ` ${res.errors.length} item(s) skipped (in use).` : ''),
      );
      setSelected({});
      await load(false);
    } catch (err) {
      setResultMsg(err instanceof Error ? err.message : 'Cleanup failed');
    } finally {
      setCleaning(false);
    }
  };

  const allVisiblePaths = suggestions.flatMap((g) => g.top_items.map((i) => i.path));
  const allSelected = allVisiblePaths.length > 0 && allVisiblePaths.every((p) => selected[p]);

  const toggleAll = () => {
    if (allSelected) {
      setSelected({});
    } else {
      const next: Record<string, boolean> = {};
      allVisiblePaths.forEach((p) => {
        next[p] = true;
      });
      setSelected(next);
    }
  };

  const toggleGroup = (paths: string[]) => {
    const groupSelected = paths.length > 0 && paths.every((p) => selected[p]);
    setSelected((prev) => {
      const next = { ...prev };
      paths.forEach((p) => {
        next[p] = !groupSelected;
      });
      return next;
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ padding: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={22} color="#10b981" />
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>Safe Cleanup Wizard</div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              Everything here is moved to the Recycle Bin / Trash — never permanently erased.
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            className="btn"
            onClick={toggleAll}
            disabled={allVisiblePaths.length === 0 || loading || cleaning}
          >
            {allSelected ? 'Deselect All' : `Select All (${allVisiblePaths.length})`}
          </button>
          <button className="btn" onClick={() => load()} disabled={loading || cleaning}>
            {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
            {loading ? 'Scanning...' : 'Refresh'}
          </button>
          <button className="btn btn-primary" disabled={selectedPaths.length === 0 || cleaning} onClick={handleClean}>
            {cleaning ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
            {cleaning ? 'Recycling...' : `Recycle Selected (${selectedPaths.length})`}
          </button>
        </div>
      </div>

      {loading && (
        <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <Loader2 size={15} className="spin" color="var(--accent)" />
            <span>Scanning temp and cache folders...</span>
          </div>
          <div className="loader-bar" />
        </div>
      )}

      {resultMsg && (
        <div className="card" style={{ padding: 12, borderColor: 'rgba(16,185,129,0.4)', color: '#6ee7b7', fontSize: 13 }}>
          {resultMsg}
        </div>
      )}

      {suggestions.map((group) => {
        const groupPaths = group.top_items.map((i) => i.path);
        const groupAllSelected = groupPaths.length > 0 && groupPaths.every((p) => selected[p]);
        return (
        <div key={group.path} className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={groupAllSelected}
                disabled={groupPaths.length === 0}
                onChange={() => toggleGroup(groupPaths)}
              />
              <div>
                <div style={{ fontWeight: 600 }}>{group.label}</div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{group.path}</div>
              </div>
            </label>
            <div style={{ fontWeight: 700, color: '#34d399' }}>{formatBytes(group.total_bytes)}</div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {group.top_items.map((item) => (
              <label
                key={item.path}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 10px',
                  borderRadius: 8,
                  background: 'rgba(255,255,255,0.03)',
                  cursor: 'pointer',
                  fontSize: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(selected[item.path])}
                    onChange={() => toggle(item.path)}
                  />
                  <span>{item.name}</span>
                </div>
                <span className="mono" style={{ color: 'var(--muted)' }}>{formatBytes(item.size_bytes)}</span>
              </label>
            ))}
          </div>
        </div>
        );
      })}
    </div>
  );
}
