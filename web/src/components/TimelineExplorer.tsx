import { useMemo, useState } from 'react';
import { Search, X, ArrowUpDown } from 'lucide-react';
import { normalizeSearchText } from '../lib/text';
import './TimelineExplorer.css';

export interface TimelineItemDTO {
  id: string;
  dateText: string;
  year: number | null;
  century: 'xix' | 'xx' | 'xxi' | 'otro';
  certainty: 'alta' | 'media' | 'hipotesis';
  branches: string[];
  searchText: string;
  eventHtml: string;
  peopleHtml: string;
  placeHtml: string;
  sourceHtml: string;
  reliabilityText: string;
}

interface Props {
  items: TimelineItemDTO[];
}

export default function TimelineExplorer({ items }: Props) {
  const [query, setQuery] = useState('');
  const [branch, setBranch] = useState('todas');
  const [century, setCentury] = useState('todos');
  const [certainty, setCertainty] = useState('todas');
  const [newestFirst, setNewestFirst] = useState(false);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(query.trim());
    const list = items.filter((item) => {
      if (branch !== 'todas' && !item.branches.includes(branch)) return false;
      if (century !== 'todos' && item.century !== century) return false;
      if (certainty !== 'todas' && item.certainty !== certainty) return false;
      if (q && !item.searchText.includes(q)) return false;
      return true;
    });
    return newestFirst ? [...list].reverse() : list;
  }, [items, query, branch, century, certainty, newestFirst]);

  const hasFilters = query.trim() !== '' || branch !== 'todas' || century !== 'todos' || certainty !== 'todas';

  const resetFilters = () => {
    setQuery('');
    setBranch('todas');
    setCentury('todos');
    setCertainty('todas');
  };

  return (
    <div>
      <div className="card timeline-filters print-hide">
        <div className="timeline-filters__search-wrap">
          <Search size={15} className="timeline-filters__search-icon" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar persona, lugar, hecho o fuente…"
            className="timeline-filters__search-input"
          />
          {query && (
            <button
              type="button"
              className="timeline-filters__clear"
              aria-label="Limpiar búsqueda"
              onClick={() => setQuery('')}
            >
              <X size={14} />
            </button>
          )}
        </div>

        <select
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
          aria-label="Filtrar por rama"
          className="timeline-filters__select"
        >
          <option value="todas">Todas las ramas</option>
          <option value="paterna">Rama Paterna</option>
          <option value="materna">Rama Materna</option>
          <option value="politica">Rama Política</option>
          <option value="colateral">Colaterales</option>
          <option value="titular">Titular</option>
        </select>

        <select
          value={century}
          onChange={(e) => setCentury(e.target.value)}
          aria-label="Filtrar por siglo"
          className="timeline-filters__select"
        >
          <option value="todos">Todos los siglos</option>
          <option value="xix">Siglo XIX (1800–1899)</option>
          <option value="xx">Siglo XX (1900–1999)</option>
          <option value="xxi">Siglo XXI (2000–2026)</option>
        </select>

        <select
          value={certainty}
          onChange={(e) => setCertainty(e.target.value)}
          aria-label="Filtrar por certeza"
          className="timeline-filters__select"
        >
          <option value="todas">Cualquier certeza</option>
          <option value="alta">Alta (≥90%)</option>
          <option value="media">Media (75–89%)</option>
          <option value="hipotesis">Hipótesis (&lt;75%)</option>
        </select>

        <div className="timeline-filters__meta">
          <button
            type="button"
            className={`btn ${newestFirst ? 'btn--active' : ''}`}
            onClick={() => setNewestFirst((v) => !v)}
            title="Invertir orden cronológico"
          >
            <ArrowUpDown size={14} />
            <span>{newestFirst ? '2026 → 1843' : '1843 → 2026'}</span>
          </button>

          <span className="timeline-filters__count">
            {filtered.length} / {items.length}
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card timeline-empty">
          <p style={{ margin: '0 0 0.75rem' }}>
            No hay hitos cronológicos que coincidan con los filtros seleccionados.
          </p>
          {hasFilters && (
            <button type="button" className="btn" onClick={resetFilters}>
              Restablecer filtros
            </button>
          )}
        </div>
      ) : (
        <ol className="timeline">
          {filtered.map((evt) => (
            <li key={evt.id} className="timeline__item">
              <div className="timeline__date">{evt.dateText}</div>
              <div className="timeline__card card">
                <div className="timeline__event" dangerouslySetInnerHTML={{ __html: evt.eventHtml }} />
                <div className="timeline__meta">
                  <div>
                    <span className="timeline__label">Personas:</span>{' '}
                    <span dangerouslySetInnerHTML={{ __html: evt.peopleHtml }} />
                  </div>
                  {evt.placeHtml && evt.placeHtml !== '—' && (
                    <div>
                      <span className="timeline__label">Lugar:</span>{' '}
                      <span dangerouslySetInnerHTML={{ __html: evt.placeHtml }} />
                    </div>
                  )}
                  <div>
                    <span className="timeline__label">Fuente:</span>{' '}
                    <span dangerouslySetInnerHTML={{ __html: evt.sourceHtml }} />
                  </div>
                  <div className={`timeline__rel timeline__rel--${evt.certainty}`}>
                    {evt.reliabilityText}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
