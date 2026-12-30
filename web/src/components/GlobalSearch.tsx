import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, User, FileText, MapPin, Lightbulb } from 'lucide-react';
import type { SearchItem } from '../lib/vault';

interface Props {
  items: SearchItem[];
}

export default function GlobalSearch({ items }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return items
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.tags.some((t) => t.toLowerCase().includes(q))
      )
      .slice(0, 12);
  }, [query, items]);

  const renderIcon = (kind: SearchItem['kind']) => {
    switch (kind) {
      case 'persona':
        return <User size={14} />;
      case 'fuente':
        return <FileText size={14} />;
      case 'lugar':
        return <MapPin size={14} />;
      case 'pista':
        return <Lightbulb size={14} />;
    }
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative', width: '100%', maxWidth: '280px' }}>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <Search
          size={15}
          style={{
            position: 'absolute',
            left: '0.65rem',
            color: 'var(--text-muted)',
            pointerEvents: 'none',
          }}
        />
        <input
          type="search"
          value={query}
          placeholder="Buscar en toda la bóveda…"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          style={{
            width: '100%',
            padding: '0.4rem 1.7rem 0.4rem 2rem',
            borderRadius: '9999px',
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-page)',
            color: 'var(--text-primary)',
            fontSize: '0.83rem',
          }}
        />
        {query && (
          <button
            type="button"
            aria-label="Limpiar"
            onClick={() => setQuery('')}
            style={{
              position: 'absolute',
              right: '0.45rem',
              border: 'none',
              background: 'transparent',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'flex',
              padding: 2,
            }}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {open && query.trim().length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            right: 0,
            width: '340px',
            maxWidth: '90vw',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: '10px',
            boxShadow: 'var(--shadow-lg)',
            maxHeight: '380px',
            overflowY: 'auto',
            zIndex: 60,
          }}
        >
          {results.length === 0 ? (
            <div style={{ padding: '0.85rem', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Sin resultados para «{query}».
            </div>
          ) : (
            results.map((item) => (
              <a
                key={`${item.kind}-${item.id}`}
                href={item.href}
                onClick={() => setOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.55rem',
                  padding: '0.6rem 0.8rem',
                  borderBottom: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  textDecoration: 'none',
                }}
              >
                <span style={{ marginTop: 2, color: 'var(--text-muted)' }}>{renderIcon(item.kind)}</span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem' }}>
                  <strong style={{ fontSize: '0.86rem' }}>{item.title}</strong>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{item.subtitle}</span>
                </span>
              </a>
            ))
          )}
        </div>
      )}
    </div>
  );
}
