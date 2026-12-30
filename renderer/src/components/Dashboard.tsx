import { HardDrive, ShieldCheck, Sparkles, Cpu, FolderSearch } from 'lucide-react';
import { formatBytes } from '../api';
import type { SystemOverview } from '../types';

interface DashboardProps {
  overview: SystemOverview | null;
  onScanPath: (path: string) => void;
  onNavigate: (tab: 'explorer' | 'applications' | 'processes' | 'duplicates' | 'cleanup' | 'ai') => void;
}

export function Dashboard({ overview, onScanPath, onNavigate }: DashboardProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="card" style={{ padding: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: -0.3 }}>
            Syslens
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--muted)', fontSize: 14 }}>
            See your PC clearly — inspect disk hogs, understand what&apos;s safe to remove, and monitor running processes.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {overview && (
            <button className="btn btn-primary" onClick={() => onScanPath(overview.home_dir)}>
              <FolderSearch size={16} /> Scan Home Folder
            </button>
          )}
          <button className="btn" onClick={() => onNavigate('cleanup')}>
            <ShieldCheck size={16} /> Safe Cleanup
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        {overview?.drives.map((d) => (
          <div key={d.mountpoint} className="card" style={{ padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <HardDrive size={20} color="#22d3ee" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>Drive {d.mountpoint}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>{d.fstype}</div>
                </div>
              </div>
              <span style={{ fontSize: 13, fontWeight: 600, color: d.percent_used > 85 ? '#f87171' : '#22d3ee' }}>
                {d.percent_used}% used
              </span>
            </div>

            <div style={{ marginTop: 14, height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${d.percent_used}%`,
                  height: '100%',
                  background: d.percent_used > 85 ? 'var(--danger)' : 'var(--accent)',
                }}
              />
            </div>

            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)' }}>
              <span>{formatBytes(d.used_bytes)} used</span>
              <span>{formatBytes(d.free_bytes)} free of {formatBytes(d.total_bytes)}</span>
            </div>

            <button
              className="btn"
              style={{ marginTop: 14, width: '100%', justifyContent: 'center' }}
              onClick={() => onScanPath(d.mountpoint)}
            >
              Explore {d.mountpoint}
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        <div className="card" style={{ padding: 18, cursor: 'pointer' }} onClick={() => onNavigate('applications')}>
          <HardDrive size={20} color="#38bdf8" />
          <div style={{ marginTop: 10, fontWeight: 600 }}>Applications</div>
          <div style={{ marginTop: 4, fontSize: 12, color: 'var(--muted)' }}>
            Inspect installed &amp; system apps, tech stack, live RAM, and unused apps.
          </div>
        </div>
        <div className="card" style={{ padding: 18, cursor: 'pointer' }} onClick={() => onNavigate('processes')}>
          <Cpu size={20} color="#a855f7" />
          <div style={{ marginTop: 10, fontWeight: 600 }}>Process Intelligence</div>
          <div style={{ marginTop: 4, fontSize: 12, color: 'var(--muted)' }}>
            See what&apos;s running, identify Windows critical tasks, and safely end bloat.
          </div>
        </div>
        <div className="card" style={{ padding: 18, cursor: 'pointer' }} onClick={() => onNavigate('duplicates')}>
          <FolderSearch size={20} color="#ec4899" />
          <div style={{ marginTop: 10, fontWeight: 600 }}>Duplicate Finder</div>
          <div style={{ marginTop: 4, fontSize: 12, color: 'var(--muted)' }}>
            SHA-256 exact duplicate scan to reclaim wasted gigabytes.
          </div>
        </div>
        <div className="card" style={{ padding: 18, cursor: 'pointer' }} onClick={() => onNavigate('ai')}>
          <Sparkles size={20} color="#22d3ee" />
          <div style={{ marginTop: 10, fontWeight: 600 }}>
            Smart Inspector (100% Local)
          </div>
          <div style={{ marginTop: 4, fontSize: 12, color: 'var(--muted)' }}>
            Inspect any file, folder, or process locally with zero cloud or AI API calls.
          </div>
        </div>
      </div>
    </div>
  );
}
