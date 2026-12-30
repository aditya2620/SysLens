import { useEffect, useRef, useState } from 'react';
import { Folder, X } from 'lucide-react';
import { api } from '../api';

interface PathInputProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit?: (val: string) => void;
  placeholder?: string;
  includeFiles?: boolean;
  style?: React.CSSProperties;
}

export function PathInput({
  value,
  onChange,
  onSubmit,
  placeholder,
  includeFiles = false,
  style,
}: PathInputProps) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(async () => {
      try {
        const res = await api.suggestPaths(value, includeFiles);
        setSuggestions(res.suggestions);
        setActiveIndex(-1);
      } catch {
        setSuggestions([]);
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [value, open, includeFiles]);

  const selectPath = (path: string, submitAfter = false) => {
    onChange(path);
    setActiveIndex(-1);
    if (submitAfter) {
      setOpen(false);
      onSubmit?.(path);
    } else {
      setOpen(true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) {
      if (e.key === 'Enter') {
        setOpen(false);
        onSubmit?.(value);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Tab' && activeIndex >= 0) {
      e.preventDefault();
      const chosen = suggestions[activeIndex];
      const sep = chosen.includes('\\') ? '\\' : '/';
      selectPath(chosen.endsWith(sep) ? chosen : `${chosen}${sep}`, false);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0) {
        selectPath(suggestions[activeIndex], true);
      } else {
        setOpen(false);
        onSubmit?.(value);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative', flex: 1, ...style }}>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <input
          className="input mono"
          style={{ width: '100%', paddingRight: value ? 30 : 12 }}
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setOpen(true);
            }}
            style={{
              position: 'absolute',
              right: 8,
              background: 'transparent',
              border: 'none',
              color: 'var(--muted)',
              cursor: 'pointer',
              display: 'flex',
              padding: 2,
            }}
            title="Clear path"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {open && suggestions.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 50,
            background: '#161a23',
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            maxHeight: 280,
            overflowY: 'auto',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.55)',
            padding: 4,
          }}
        >
          {suggestions.map((item, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={item}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectPath(item, true);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className="mono"
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  border: 'none',
                  borderRadius: 6,
                  background: active ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                  color: 'var(--text)',
                  fontSize: 13,
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <Folder size={14} color="var(--muted)" style={{ flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
