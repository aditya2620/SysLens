import { useState } from 'react';
import { Loader2, Send, Sparkles } from 'lucide-react';
import { api } from '../api';
import type { AIExplainResponse } from '../types';
import { PathInput } from './PathInput';
import { SafetyBadge } from './SafetyBadge';

interface AIAssistantProps {
  initialTargetPath?: string;
  initialProcessName?: string;
}

export function AIAssistant({ initialTargetPath, initialProcessName }: AIAssistantProps) {
  const [query, setQuery] = useState(
    initialTargetPath
      ? `What is "${initialTargetPath}" and is it safe to delete?`
      : initialProcessName
      ? `What is "${initialProcessName}" and should I keep it running?`
      : '',
  );
  const [targetPath, setTargetPath] = useState(initialTargetPath ?? '');
  const [processName, setProcessName] = useState(initialProcessName ?? '');
  const [answer, setAnswer] = useState<AIExplainResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.explainAI({
        query,
        target_path: targetPath.trim() || undefined,
        process_name: processName.trim() || undefined,
      });
      setAnswer(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inspection request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Sparkles size={18} color="#22d3ee" />
          <div style={{ fontWeight: 700, fontSize: 16 }}>Syslens Smart Inspector (Local)</div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
          <PathInput
            value={targetPath}
            onChange={setTargetPath}
            includeFiles
            placeholder="Optional file/folder path..."
          />
          <input
            className="input mono"
            placeholder="Optional process name (e.g. svchost.exe)..."
            value={processName}
            onChange={(e) => setProcessName(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <input
            className="input"
            style={{ flex: 1 }}
            placeholder='Ask anything, e.g. "What is AppData\Local\Temp and can I delete it?"'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && ask()}
          />
          <button className="btn btn-primary" disabled={loading} onClick={ask}>
            {loading ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
            {loading ? 'Inspecting...' : 'Inspect'}
          </button>
        </div>
      </div>

      {error && (
        <div className="card" style={{ padding: 12, borderColor: 'rgba(239,68,68,0.4)', color: '#fca5a5', fontSize: 13 }}>
          {error}
        </div>
      )}

      {answer && (
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <SafetyBadge level={answer.safety} />
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>{answer.category}</span>
            </div>
            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
              via {answer.source}
            </span>
          </div>
          <div style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{answer.explanation}</div>
        </div>
      )}
    </div>
  );
}
