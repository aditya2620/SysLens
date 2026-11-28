import type { ProcessRisk, SafetyLevel } from '../types';

export function SafetyBadge({ level }: { level: SafetyLevel }) {
  const styles: Record<SafetyLevel, { bg: string; color: string; label: string }> = {
    safe: { bg: 'rgba(16, 185, 129, 0.14)', color: '#34d399', label: 'Safe' },
    review: { bg: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24', label: 'Review' },
    danger: { bg: 'rgba(239, 68, 68, 0.14)', color: '#f87171', label: 'Protected' },
  };
  const s = styles[level];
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
        background: s.bg,
        color: s.color,
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.color }} />
      {s.label}
    </span>
  );
}

export function ProcessRiskBadge({ risk }: { risk: ProcessRisk }) {
  const styles: Record<ProcessRisk, { bg: string; color: string; label: string }> = {
    critical: { bg: 'rgba(239, 68, 68, 0.14)', color: '#f87171', label: 'Critical System' },
    trusted: { bg: 'rgba(34, 211, 238, 0.14)', color: '#22d3ee', label: 'Trusted App' },
    safe_to_end: { bg: 'rgba(16, 185, 129, 0.14)', color: '#34d399', label: 'Safe to End' },
    unknown: { bg: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24', label: 'Background' },
  };
  const s = styles[risk];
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
        background: s.bg,
        color: s.color,
      }}
    >
      {s.label}
    </span>
  );
}
