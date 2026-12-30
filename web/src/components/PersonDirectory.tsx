import { useMemo, useState } from 'react';
import { Search, GitBranch } from 'lucide-react';
import type { TreePersonDTO } from '../lib/treeLayout';
import { withBase } from '../lib/url';
import { getRamaLabel, getReliabilityTone, normalizeRama } from '../lib/personMeta';
import { normalizeSearchText } from '../lib/text';
import './PersonDirectory.css';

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
    const q = normalizeSearchText(query.trim());
    return persons.filter((p) => {
      if (rama !== 'todas' && normalizeRama(p.rama) !== rama) return false;
      if (gen !== 'todas') {
        const gKey = p.generacion !== null ? String(p.generacion) : 'candidato';
        if (gKey !== gen) return false;
      }
      if (q) {
        const hay = normalizeSearchText(`${p.title} ${p.subtitle} ${p.lifespan} ${p.tags.join(' ')}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [persons, query, rama, gen]);

  return (
    <div>
      <div className="card person-dir__filters">
        <div className="person-dir__search-wrap">
          <Search size={15} className="person-dir__search-icon" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por nombre, lugar, profesión o etiqueta…"
            className="person-dir__search-input"
          />
        </div>

        <select
          value={rama}
          onChange={(e) => setRama(e.target.value)}
          aria-label="Rama"
          className="person-dir__select"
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
          className="person-dir__select"
        >
          <option value="todas">Todas las generaciones</option>
          {generations.map((g) => (
            <option key={g} value={g}>
              {g === 'candidato' ? 'Candidatos / Sin gen.' : `Generación ${g}`}
            </option>
          ))}
        </select>

        <span className="person-dir__count">
          {filtered.length} / {persons.length}
        </span>
      </div>

      <div className="person-dir__grid">
        {filtered.map((p) => {
          const baseRama = normalizeRama(p.rama);
          const tone = getReliabilityTone(p.fiabilidadVinculo);
          return (
            <article key={p.id} className={`card person-dir__card person-dir__card--${baseRama}`}>
              <div>
                <div className="person-dir__badges">
                  <span className={`badge badge--${baseRama}`}>{getRamaLabel(p.rama)}</span>
                  <span className="badge badge--mono">
                    {p.generacion !== null ? `G${p.generacion}` : 'Cand.'}
                  </span>
                  {!p.isLiving && (
                    <span className="badge person-dir__deceased" title="Fallecido/a">
                      ✝
                    </span>
                  )}
                  <span className={`badge badge--mono badge--rel-${tone}`}>
                    {p.fiabilidadVinculo}%
                  </span>
                </div>
                <div className="person-dir__head">
                  {p.fotoUrl && (
                    <img
                      src={p.fotoUrl}
                      alt={p.shortName}
                      loading="lazy"
                      className="person-dir__avatar"
                    />
                  )}
                  <h3 className="person-dir__title">
                    <a href={withBase(`/persona/${p.slug}/`)}>{p.title}</a>
                  </h3>
                </div>
                {p.lifespan && <div className="person-dir__dates">{p.lifespan}</div>}
                {p.subtitle && <p className="person-dir__subtitle">{p.subtitle}</p>}
              </div>

              <div className="person-dir__actions">
                <a href={withBase(`/persona/${p.slug}/`)} className="btn person-dir__open-btn">
                  Abrir ficha
                </a>
                <a
                  href={`${withBase('/')}?focus=${encodeURIComponent(p.id)}`}
                  className="btn person-dir__tree-btn"
                  title="Ver en el árbol interactivo"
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
