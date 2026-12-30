import { useState } from 'react';
import {
  Search,
  Eye,
  EyeOff,
  GitBranch,
  Users,
  X,
  ArrowUpDown,
  SlidersHorizontal,
} from 'lucide-react';
import type { TreePersonDTO } from '../../lib/treeLayout';
import { getRamaLabel } from '../../lib/personMeta';

interface Props {
  mode: 'full' | 'focus';
  onModeChange: (mode: 'full' | 'focus') => void;
  ramaFilter: string;
  onRamaFilterChange: (rama: string) => void;
  includeHypotheses: boolean;
  onIncludeHypothesesChange: (val: boolean) => void;
  ancestorsOnTop: boolean;
  onToggleAncestorsOnTop: () => void;
  privacyMode: boolean;
  onTogglePrivacyMode: () => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  searchOpen: boolean;
  onSearchOpenChange: (open: boolean) => void;
  searchResults: TreePersonDTO[];
  onSelectSearchResult: (id: string) => void;
}

export default function TreeToolbar({
  mode,
  onModeChange,
  ramaFilter,
  onRamaFilterChange,
  includeHypotheses,
  onIncludeHypothesesChange,
  ancestorsOnTop,
  onToggleAncestorsOnTop,
  privacyMode,
  onTogglePrivacyMode,
  searchQuery,
  onSearchQueryChange,
  searchOpen,
  onSearchOpenChange,
  searchResults,
  onSelectSearchResult,
}: Props) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  const hasCustomFilters =
    mode === 'focus' ||
    ramaFilter !== 'todas' ||
    !includeHypotheses ||
    !ancestorsOnTop ||
    privacyMode;

  return (
    <div className="tree-toolbar">
      <div className="tree-toolbar__mobile-row">
        <div className="tree-search">
          <Search size={15} className="tree-search__icon" />
          <input
            type="text"
            className="tree-search__input"
            placeholder="Buscar persona en el árbol…"
            value={searchQuery}
            onFocus={() => onSearchOpenChange(true)}
            onChange={(e) => {
              onSearchQueryChange(e.target.value);
              onSearchOpenChange(true);
            }}
          />
          {searchQuery && (
            <button
              type="button"
              className="tree-search__clear"
              aria-label="Limpiar búsqueda"
              onClick={() => onSearchQueryChange('')}
            >
              <X size={14} />
            </button>
          )}
          {searchOpen && searchResults.length > 0 && (
            <div className="tree-search__dropdown">
              {searchResults.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="tree-search__item"
                  onClick={() => onSelectSearchResult(p.id)}
                >
                  <span className="tree-search__item-name">{p.shortName}</span>
                  <span className="tree-search__item-meta">
                    {p.generacion !== null ? `G${p.generacion}` : 'Cand.'} · {getRamaLabel(p.rama)}
                    {p.lifespan && !(privacyMode && p.isLiving) ? ` · ${p.lifespan}` : ''}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className={`btn tree-toolbar__filter-btn ${filtersOpen ? 'btn--active' : ''}`}
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
          aria-label="Mostrar u ocultar filtros del árbol"
        >
          <SlidersHorizontal size={15} />
          <span>Filtros</span>
          {hasCustomFilters && <span className="tree-toolbar__dot" aria-hidden="true" />}
        </button>
      </div>

      <div className={`tree-toolbar__collapsible ${filtersOpen ? 'is-open' : ''}`}>
        <div className="tree-toolbar__group tree-toolbar__group--left">
          <div className="tree-segmented" role="group" aria-label="Modo de vista">
            <button
              type="button"
              className={`tree-segmented__btn ${mode === 'full' ? 'is-active' : ''}`}
              onClick={() => onModeChange('full')}
            >
              <Users size={15} />
              Árbol completo
            </button>
            <button
              type="button"
              className={`tree-segmented__btn ${mode === 'focus' ? 'is-active' : ''}`}
              onClick={() => onModeChange('focus')}
            >
              <GitBranch size={15} />
              Vista focalizada
            </button>
          </div>

          {mode === 'full' && (
            <select
              className="tree-select"
              aria-label="Filtrar por rama"
              value={ramaFilter}
              onChange={(e) => onRamaFilterChange(e.target.value)}
            >
              <option value="todas">Todas las ramas</option>
              <option value="paterna">Rama Paterna (De Benito – Gutiérrez)</option>
              <option value="materna">Rama Materna (Montoya – Sánchez)</option>
              <option value="politica">Rama Política (Egarmin – Tsvirenko)</option>
              <option value="colateral">Colaterales</option>
            </select>
          )}
        </div>

        <div className="tree-toolbar__group tree-toolbar__group--right">
          <label className="tree-toggle">
            <input
              type="checkbox"
              checked={includeHypotheses}
              onChange={(e) => onIncludeHypothesesChange(e.target.checked)}
            />
            <span>Hipótesis (&lt;75%)</span>
          </label>

          <button
            type="button"
            className={`btn ${ancestorsOnTop ? '' : 'btn--active'}`}
            onClick={onToggleAncestorsOnTop}
            title="Invertir dirección vertical (ancestros arriba o abajo)"
          >
            <ArrowUpDown size={15} />
            <span>{ancestorsOnTop ? 'G5 → G-1' : 'G-1 → G5'}</span>
          </button>

          <button
            type="button"
            className={`btn ${privacyMode ? 'btn--active' : ''}`}
            onClick={onTogglePrivacyMode}
            title="Ocultar fechas sensibles de personas vivas"
          >
            {privacyMode ? <EyeOff size={15} /> : <Eye size={15} />}
            <span>Privacidad</span>
          </button>
        </div>
      </div>
    </div>
  );
}
