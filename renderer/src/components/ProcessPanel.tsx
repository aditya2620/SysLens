import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, XOctagon } from 'lucide-react';
import { api } from '../api';
import type { PortItem, ProcessItem, ProcessRisk } from '../types';
import { ProcessRiskBadge } from './SafetyBadge';

export function ProcessPanel() {
  const [view, setView] = useState<'processes' | 'ports'>('processes');
  const [processes, setProcesses] = useState<ProcessItem[]>([]);
  const [ports, setPorts] = useState<PortItem[]>([]);
  const [filter, setFilter] = useState<'all' | ProcessRisk>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'pid' | 'memory'>('memory');
  const [sortAsc, setSortAsc] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = async (targetView = view) => {
    if (loading) return;
    setLoading(true);
    setMessage(null);
    try {
      if (targetView === 'ports') {
        const data = await api.ports();
        setPorts(data.ports);
      } else {
        const data = await api.processes();
        setProcesses(data.processes);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to load processes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load('processes');
  }, []);

  const switchView = (next: 'processes' | 'ports') => {
    setView(next);
    if (next === 'ports' && ports.length === 0) {
      load('ports');
    }
  };

  const handleKill = async (proc: ProcessItem) => {
    if (!proc.can_terminate) return;
    if (!window.confirm(`End process "${proc.name}" (PID ${proc.pid})?`)) return;
    try {
      await api.killProcess(proc.pid);
      setMessage(`Terminated ${proc.name} (PID ${proc.pid}).`);
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to terminate process');
    }
  };

  const toggleSort = (col: 'name' | 'pid' | 'memory') => {
    if (sortBy === col) setSortAsc((p) => !p);
    else {
      setSortBy(col);
      setSortAsc(col === 'name');
    }
  };

  const sortIcon = (col: 'name' | 'pid' | 'memory') =>
    sortBy === col ? (sortAsc ? ' ↑' : ' ↓') : '';

  const visible = processes
    .filter((p) => {
      if (filter !== 'all' && p.risk !== filter) return false;
      if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    })
    .sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'pid') cmp = a.pid - b.pid;
      else cmp = a.memory_mb - b.memory_mb;
      return sortAsc ? cmp : -cmp;
    });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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
            className={`btn ${view === 'processes' ? 'btn-primary' : ''}`}
            style={{ border: 'none', padding: '6px 12px' }}
            onClick={() => switchView('processes')}
          >
            Processes ({processes.length})
          </button>
          <button
            className={`btn ${view === 'ports' ? 'btn-primary' : ''}`}
            style={{ border: 'none', padding: '6px 12px' }}
            onClick={() => switchView('ports')}
          >
            Open Ports ({ports.length || '…'})
          </button>
        </div>
        <input
          className="input"
          style={{ flex: 1, minWidth: 200 }}
          placeholder={view === 'ports' ? 'Search port or process...' : 'Search process name...'}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {view === 'processes' &&
          (['all', 'safe_to_end', 'trusted', 'unknown', 'critical'] as const).map((f) => (
            <button
              key={f}
              className={`btn ${filter === f ? 'btn-primary' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f === 'all' ? 'All' : f.replace('_', ' ')}
            </button>
          ))}
        <button className="btn" onClick={() => load()} disabled={loading}>
          {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {loading && (
        <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <Loader2 size={15} className="spin" color="var(--accent)" />
            <span>Reading active Windows processes...</span>
          </div>
          <div className="loader-bar" />
        </div>
      )}

      {message && (
        <div className="card" style={{ padding: 12, fontSize: 13, color: '#22d3ee' }}>
          {message}
        </div>
      )}

      {view === 'ports' ? (
        <div className="card" style={{ overflow: 'hidden' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
                <th style={{ padding: '10px 14px' }}>Port</th>
                <th style={{ padding: '10px 14px' }}>Protocol</th>
                <th style={{ padding: '10px 14px' }}>Process</th>
                <th style={{ padding: '10px 14px' }}>PID</th>
                <th style={{ padding: '10px 14px' }}>Status</th>
                <th style={{ padding: '10px 14px' }}>Local / Remote</th>
              </tr>
            </thead>
            <tbody>
              {ports
                .filter((p) => !search || String(p.port).includes(search) || p.process_name.toLowerCase().includes(search.toLowerCase()))
                .map((p, idx) => (
                  <tr key={`${p.pid}-${p.port}-${idx}`} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td className="mono" style={{ padding: '10px 14px', fontWeight: 700, color: 'var(--accent)' }}>{p.port}</td>
                    <td className="mono" style={{ padding: '10px 14px' }}>{p.protocol}</td>
                    <td style={{ padding: '10px 14px', fontWeight: 600 }}>{p.process_name}</td>
                    <td className="mono" style={{ padding: '10px 14px', color: 'var(--muted)' }}>{p.pid}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 600,
                          background: p.status === 'LISTEN' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(56, 189, 248, 0.12)',
                          color: p.status === 'LISTEN' ? '#34d399' : '#38bdf8',
                        }}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="mono" style={{ padding: '10px 14px', fontSize: 12, color: 'var(--muted)' }}>
                      {p.local_addr}:{p.port} → {p.remote_addr}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
      <div className="card" style={{ overflow: 'hidden' }}>
        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
              <th style={{ padding: '10px 14px', cursor: 'pointer' }} onClick={() => toggleSort('name')}>Process{sortIcon('name')}</th>
              <th style={{ padding: '10px 14px', cursor: 'pointer' }} onClick={() => toggleSort('pid')}>PID{sortIcon('pid')}</th>
              <th style={{ padding: '10px 14px', cursor: 'pointer' }} onClick={() => toggleSort('memory')}>RAM{sortIcon('memory')}</th>
              <th style={{ padding: '10px 14px' }}>Safety</th>
              <th style={{ padding: '10px 14px' }}>What it does</th>
              <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr key={p.pid} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: '10px 14px', fontWeight: 600 }}>{p.name}</td>
                <td className="mono" style={{ padding: '10px 14px', color: 'var(--muted)' }}>{p.pid}</td>
                <td className="mono" style={{ padding: '10px 14px' }}>{p.memory_mb} MB</td>
                <td style={{ padding: '10px 14px' }}><ProcessRiskBadge risk={p.risk} /></td>
                <td style={{ padding: '10px 14px', color: 'var(--muted)', maxWidth: 320 }}>{p.description}</td>
                <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                  <div style={{ display: 'inline-flex', gap: 6 }}>
                    <button
                      className="btn btn-danger"
                      disabled={!p.can_terminate}
                      onClick={() => handleKill(p)}
                      title={p.can_terminate ? 'End task' : 'Protected system process'}
                    >
                      <XOctagon size={13} /> End
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}
