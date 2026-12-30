import { useMemo, useState } from 'react';
import { Search, GitBranch } from 'lucide-react';
import type { TreePersonDTO } from '../lib/treeLayout';
import { withBase } from '../lib/url';
import { getRamaLabel, getReliabilityTone, normalizeRama } from '../lib/personMeta';

interface Props {
  persons: TreePersonDTO[];
}

export default function PersonDirectory({ persons }: Props) {
  const [query, setQuery] = useState('');
  const [rama, setRama] = useState('todas');
  const [gen, setGen] = useState('todas');

  const generations = useMemo(() => {
    const set = new Set(persons.map((p) => (p.generacion !== null ? String(p.generacion) : 'candidato')));
    return [...set].sort((a, b) => {
      if (a === 'candidato') return 1;
      if (b === 'candidato') return -1;
      return Number(a) - Number(b);
    });
  }, [persons]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return persons.filter((p) => {
      if (rama !== 'todas' && normalizeRama(p.rama) !== rama) return false;
      if (gen !== 'todas') {
        const gKey = p.generacion !== null ? String(p.generacion) : 'candidato';
        if (gKey !== gen) return false;
      }
      if (q) {
        const hay = `${p.title} ${p.subtitle} ${p.lifespan} ${p.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [persons, query, rama, gen]);

  return (
    <div>
      <div
        className="card"
        style={{
          padding: '0.9rem 1rem',
          marginBottom: '1.25rem',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.75rem',
          alignItems: 'center',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por nombre, lugar, profesión o etiqueta…"
            style={{
              width: '100%',
              padding: '0.46rem 0.75rem 0.46rem 2.1rem',
              borderRadius: '6px',
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-page)',
              color: 'var(--text-primary)',
              fontSize: '0.88rem',
            }}
          />
        </div>

        <select
          value={rama}
          onChange={(e) => setRama(e.target.value)}
          aria-label="Rama"
          style={{
            flex: '1 1 160px',
            padding: '0.46rem 0.7rem',
            borderRadius: '6px',
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-page)',
            color: 'var(--text-primary)',
            fontSize: '0.86rem',
          }}
        >
          <option value="todas">Todas las ramas</option>
          <option value="titular">Titular</option>
          <option value="paterna">Paterna</option>
          <option value="materna">Materna</option>
          <option value="politica">Política</option>
          <option value="colateral">Colateral</option>
          <option value="candidato">Candidatos</option>
        </select>

        <select
          value={gen}
          onChange={(e) => setGen(e.target.value)}
          aria-label="Generación"
          style={{
            flex: '1 1 160px',
            padding: '0.46rem 0.7rem',
            borderRadius: '6px',
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-page)',
            color: 'var(--text-primary)',
            fontSize: '0.86rem',
          }}
        >
          <option value="todas">Todas las generaciones</option>
          {generations.map((g) => (
            <option key={g} value={g}>
              {g === 'candidato' ? 'Candidatos / Sin gen.' : `Generación ${g}`}
            </option>
          ))}
        </select>

        <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
          {filtered.length} / {persons.length}
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))',
          gap: '0.9rem',
        }}
      >
        {filtered.map((p) => {
          const baseRama = normalizeRama(p.rama);
          const tone = getReliabilityTone(p.fiabilidadVinculo);
          return (
            <article
              key={p.id}
              className="card"
              style={{
                padding: '0.95rem 1rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '0.65rem',
                borderLeft: `4px solid var(--branch-${baseRama}, var(--border-strong))`,
              }}
            >
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.45rem' }}>
                  <span className={`badge badge--${baseRama}`}>{getRamaLabel(p.rama)}</span>
                  <span className="badge badge--mono">
                    {p.generacion !== null ? `G${p.generacion}` : 'Cand.'}
                  </span>
                  {!p.isLiving && (
                    <span
                      className="badge"
                      title="Fallecido/a"
                      style={{ background: 'var(--bg-surface-alt)', color: 'var(--text-secondary)', borderColor: 'var(--border-strong)' }}
                    >
                      ✝
                    </span>
                  )}
                  <span className={`badge badge--mono badge--rel-${tone}`}>
                    {p.fiabilidadVinculo}%
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.25rem' }}>
                  {p.fotoUrl && (
                    <img
                      src={p.fotoUrl}
                      alt={p.shortName}
                      loading="lazy"
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: '1.5px solid var(--border-strong)',
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>
                    <a href={withBase(`/persona/${p.slug}/`)} style={{ color: 'var(--text-primary)' }}>
                      {p.title}
                    </a>
                  </h3>
                </div>
                {p.lifespan && (
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    {p.lifespan}
                  </div>
                )}
                {p.subtitle && (
                  <p style={{ margin: '0.35rem 0 0', fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                    {p.subtitle}
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.2rem' }}>
                <a href={withBase(`/persona/${p.slug}/`)} className="btn" style={{ flex: 1, fontSize: '0.8rem' }}>
                  Abrir ficha
                </a>
                <a
                  href={`${withBase('/')}?focus=${encodeURIComponent(p.id)}`}
                  className="btn"
                  title="Ver en el árbol interactivo"
                  style={{ fontSize: '0.8rem' }}
                >
                  <GitBranch size={14} />
                  Árbol
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
