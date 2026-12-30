import { useEffect, useState } from 'react';
import { AppWindow, Copy, Cpu, FolderTree, LayoutDashboard, ShieldCheck, Sparkles } from 'lucide-react';
import { api } from './api';
import { AIAssistant } from './components/AIAssistant';
import { ApplicationsPanel } from './components/ApplicationsPanel';
import { CleanupWizard } from './components/CleanupWizard';
import { Dashboard } from './components/Dashboard';
import { DuplicateFinder } from './components/DuplicateFinder';
import { FileExplorer } from './components/FileExplorer';
import { ProcessPanel } from './components/ProcessPanel';
import type { ProcessItem, ScanItem, SystemOverview } from './types';

type Tab = 'dashboard' | 'explorer' | 'applications' | 'processes' | 'duplicates' | 'cleanup' | 'ai';

export function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [overview, setOverview] = useState<SystemOverview | null>(null);
  const [explorerPath, setExplorerPath] = useState('C:\\');
  const [aiTargetPath, setAiTargetPath] = useState<string | undefined>();
  const [aiProcessName, setAiProcessName] = useState<string | undefined>();
  const [backendError, setBackendError] = useState<string | null>(null);

  useEffect(() => {
    api
      .overview()
      .then((data) => {
        setOverview(data);
        setExplorerPath(data.home_dir);
      })
      .catch((err) => setBackendError(err instanceof Error ? err.message : 'Backend offline'));
  }, []);

  const navItems: { id: Tab; label: string; icon: JSX.Element }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
    { id: 'explorer', label: 'Disk Explorer', icon: <FolderTree size={17} /> },
    { id: 'applications', label: 'Applications', icon: <AppWindow size={17} /> },
    { id: 'processes', label: 'Processes', icon: <Cpu size={17} /> },
    { id: 'duplicates', label: 'Duplicates', icon: <Copy size={17} /> },
    { id: 'cleanup', label: 'Safe Cleanup', icon: <ShieldCheck size={17} /> },
    { id: 'ai', label: 'Inspector', icon: <Sparkles size={17} /> },
  ];

  const handleScanPath = (path: string) => {
    setExplorerPath(path);
    setTab('explorer');
  };

  const handleAskFileAI = (item: ScanItem) => {
    setAiTargetPath(item.path);
    setAiProcessName(undefined);
    setTab('ai');
  };

  const handleAskProcAI = (proc: ProcessItem) => {
    setAiProcessName(proc.name);
    setAiTargetPath(undefined);
    setTab('ai');
  };

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <aside
        style={{
          width: 230,
          background: 'var(--surface)',
          borderRight: '1px solid var(--border)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px', marginBottom: 14 }}>
          <div
            style={{
              width: 26,
              height: 26,
              borderRadius: 7,
              background: 'var(--accent)',
              color: '#081018',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: 14,
            }}
          >
            S
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16, letterSpacing: -0.3 }}>Syslens</div>
            <div style={{ fontSize: 11, color: 'var(--muted)' }}>Disk & Process Utility</div>
          </div>
        </div>

        {navItems.map((n) => (
          <button
            key={n.id}
            onClick={() => setTab(n.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 10,
              border: 'none',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: tab === n.id ? 600 : 500,
              background: tab === n.id ? 'rgba(34, 211, 238, 0.12)' : 'transparent',
              color: tab === n.id ? '#22d3ee' : 'var(--muted)',
              textAlign: 'left',
            }}
          >
            {n.icon}
            {n.label}
          </button>
        ))}
      </aside>

      <main style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
        {backendError && (
          <div className="card" style={{ padding: 14, marginBottom: 16, borderColor: 'rgba(239,68,68,0.45)', color: '#fca5a5', fontSize: 13 }}>
            Backend connection issue: {backendError}. Make sure Python FastAPI is running on port 8000.
          </div>
        )}

        {tab === 'dashboard' && (
          <Dashboard overview={overview} onScanPath={handleScanPath} onNavigate={setTab} />
        )}
        {tab === 'explorer' && (
          <FileExplorer key={explorerPath} initialPath={explorerPath} onAskAI={handleAskFileAI} />
        )}
        {tab === 'applications' && <ApplicationsPanel onExplorePath={handleScanPath} />}
        {tab === 'processes' && <ProcessPanel onAskAI={handleAskProcAI} />}
        {tab === 'duplicates' && (
          <DuplicateFinder
            defaultPath={
              overview
                ? `${overview.home_dir}${overview.home_dir.includes('\\') ? '\\' : '/'}Downloads`
                : '/'
            }
          />
        )}
        {tab === 'cleanup' && <CleanupWizard />}
        {tab === 'ai' && (
          <AIAssistant
            key={`${aiTargetPath ?? ''}-${aiProcessName ?? ''}`}
            initialTargetPath={aiTargetPath}
            initialProcessName={aiProcessName}
          />
        )}
      </main>
    </div>
  );
}
