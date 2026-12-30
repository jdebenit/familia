import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Crosshair,
  Search,
  Eye,
  EyeOff,
  GitBranch,
  Users,
  X,
  ArrowUpDown,
  FileText,
  MapPin,
  Lightbulb,
  ExternalLink,
  Compass,
} from 'lucide-react';
import {
  computeTreeLayout,
  type TreePersonDTO,
  type PositionedNode,
} from '../lib/treeLayout';
import { withBase } from '../lib/url';
import SuggestCorrectionButton from './SuggestCorrectionButton';
import './FamilyTreeExplorer.css';

interface Props {
  persons: TreePersonDTO[];
  initialFocusId?: string;
}

const TITULAR_ID = 'Jorge_Francisco_de_Benito_Montoya';

function getReliabilityTone(val: number): 'high' | 'med' | 'low' {
  if (val >= 85) return 'high';
  if (val >= 70) return 'med';
  return 'low';
}

function getRamaLabel(rama: string): string {
  const map: Record<string, string> = {
    titular: 'Titular',
    paterna: 'Paterna',
    materna: 'Materna',
    politica: 'Política',
    colateral: 'Colateral',
    candidato: 'Candidato',
  };
  return map[rama] || rama;
}

export default function FamilyTreeExplorer({ persons, initialFocusId = TITULAR_ID }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<'full' | 'focus'>('full');
  const [focusId, setFocusId] = useState<string>(initialFocusId);
  const [selectedId, setSelectedId] = useState<string | null>(initialFocusId);
  const [ramaFilter, setRamaFilter] = useState<string>('todas');
  const [includeHypotheses, setIncludeHypotheses] = useState<boolean>(true);
  const [includeCandidates, setIncludeCandidates] = useState<boolean>(false);
  const [ancestorsOnTop, setAncestorsOnTop] = useState<boolean>(true);
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  // Pan & zoom transform state
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 0.72 });
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const hasAutoCenteredRef = useRef(false);

  const personsById = useMemo(
    () => Object.fromEntries(persons.map((p) => [p.id, p])),
    [persons]
  );

  const layout = useMemo(
    () =>
      computeTreeLayout(persons, {
        mode,
        focusId,
        ramaFilter,
        includeHypotheses,
        includeCandidates,
        ancestorsOnTop,
      }),
    [persons, mode, focusId, ramaFilter, includeHypotheses, includeCandidates, ancestorsOnTop]
  );

  // Highlighted lineage set when a node is selected (immediate family + direct ancestors/descendants)
  const highlightedIds = useMemo(() => {
    if (!selectedId) return null;
    const set = new Set<string>([selectedId]);
    const p = personsById[selectedId];
    if (!p) return set;
    for (const r of [...p.parents, ...p.spouses, ...p.children, ...p.siblings]) {
      set.add(r.targetId);
    }
    return set;
  }, [selectedId, personsById]);

  const centerOnNode = useCallback(
    (nodeId: string, targetScale?: number) => {
      const el = containerRef.current;
      const node = layout.nodesById[nodeId];
      if (!el || !node) return;
      const rect = el.getBoundingClientRect();
      const s = targetScale ?? Math.max(transform.scale, 0.88);
      const cx = node.x + node.width / 2;
      const cy = node.y + node.height / 2;
      setTransform({
        x: rect.width / 2 - cx * s,
        y: rect.height / 2 - cy * s,
        scale: s,
      });
    },
    [layout.nodesById, transform.scale]
  );

  const fitToView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const { bounds } = layout;
    if (bounds.width <= 0 || bounds.height <= 0) return;
    const scaleX = (rect.width - 48) / bounds.width;
    const scaleY = (rect.height - 48) / bounds.height;
    const nextScale = Math.max(0.22, Math.min(1.05, Math.min(scaleX, scaleY)));
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    setTransform({
      x: rect.width / 2 - centerX * nextScale,
      y: rect.height / 2 - centerY * nextScale,
      scale: nextScale,
    });
  }, [layout]);

  // Initial center on Jorge (or URL query param ?focus=...)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const qFocus = params.get('focus');
      if (qFocus && personsById[qFocus]) {
        setFocusId(qFocus);
        setSelectedId(qFocus);
      }
    }
  }, [personsById]);

  useEffect(() => {
    if (!hasAutoCenteredRef.current && layout.nodes.length > 0) {
      hasAutoCenteredRef.current = true;
      if (layout.nodesById[focusId]) {
        centerOnNode(focusId, 0.78);
      } else {
        fitToView();
      }
    }
  }, [layout, focusId, centerOnNode, fitToView]);

  // Re-fit smoothly when switching mode or branch filter
  useEffect(() => {
    if (!hasAutoCenteredRef.current) return;
    if (mode === 'focus' && layout.nodesById[focusId]) {
      centerOnNode(focusId, 0.85);
    } else {
      fitToView();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, focusId, ramaFilter, ancestorsOnTop]);

  // Wheel zoom centered on cursor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;

      setTransform((prev) => {
        const nextScale = Math.max(0.18, Math.min(2.2, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        return {
          x: mouseX - (mouseX - prev.x) * ratio,
          y: mouseY - (mouseY - prev.y) * ratio,
          scale: nextScale,
        };
      });
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') {
        if (e.key === 'Escape') {
          (document.activeElement as HTMLElement).blur();
          setSearchOpen(false);
        }
        return;
      }
      if (e.key === '+' || e.key === '=') {
        setTransform((p) => ({ ...p, scale: Math.min(2.2, p.scale * 1.18) }));
      } else if (e.key === '-') {
        setTransform((p) => ({ ...p, scale: Math.max(0.18, p.scale * 0.85) }));
      } else if (e.key === '0') {
        fitToView();
      } else if (e.key === 'Escape') {
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fitToView]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.tree-node, .tree-inspector, .tree-floating-controls')) {
      return;
    }
    isPanningRef.current = true;
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      tx: transform.x,
      ty: transform.y,
    };
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanningRef.current) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    setTransform((prev) => ({
      ...prev,
      x: panStartRef.current.tx + dx,
      y: panStartRef.current.ty + dy,
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanningRef.current) {
      isPanningRef.current = false;
      try {
        (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return persons
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.subtitle.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      )
      .slice(0, 10);
  }, [searchQuery, persons]);

  const jumpToPerson = (personId: string) => {
    setSelectedId(personId);
    setSearchOpen(false);
    setSearchQuery('');
    if (!layout.nodesById[personId]) {
      setRamaFilter('todas');
      setIncludeHypotheses(true);
      setIncludeCandidates(true);
      setMode('full');
      setTimeout(() => {
        setFocusId(personId);
      }, 30);
    } else {
      centerOnNode(personId, Math.max(transform.scale, 0.92));
    }
  };

  const selectedPerson = selectedId ? personsById[selectedId] : null;

  const formatDisplayDate = (p: TreePersonDTO) => {
    if (privacyMode && p.isLiving) return 'Persona viva (privacidad activa)';
    return p.lifespan || 'Fechas pendientes';
  };

  const buildElbowPath = (fromX: number, fromY: number, toX: number, toY: number) => {
    const midY = fromY + (toY - fromY) * 0.5;
    return `M ${fromX} ${fromY} C ${fromX} ${midY}, ${toX} ${midY}, ${toX} ${toY}`;
  };

  return (
    <div className="tree-shell">
      {/* Top interactive toolbar */}
      <div className="tree-toolbar">
        <div className="tree-toolbar__group">
          <div className="tree-segmented" role="group" aria-label="Modo de vista">
            <button
              type="button"
              className={`tree-segmented__btn ${mode === 'full' ? 'is-active' : ''}`}
              onClick={() => setMode('full')}
            >
              <Users size={15} />
              Árbol completo
            </button>
            <button
              type="button"
              className={`tree-segmented__btn ${mode === 'focus' ? 'is-active' : ''}`}
              onClick={() => {
                if (selectedId) setFocusId(selectedId);
                setMode('focus');
              }}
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
              onChange={(e) => setRamaFilter(e.target.value)}
            >
              <option value="todas">Todas las ramas</option>
              <option value="paterna">Rama Paterna (De Benito – Gutiérrez)</option>
              <option value="materna">Rama Materna (Montoya – Sánchez)</option>
              <option value="politica">Rama Política (Egarmin)</option>
              <option value="colateral">Colaterales</option>
            </select>
          )}
        </div>

        {/* Search inside tree */}
        <div className="tree-search">
          <Search size={15} className="tree-search__icon" />
          <input
            type="text"
            className="tree-search__input"
            placeholder="Buscar persona en el árbol…"
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
          />
          {searchQuery && (
            <button
              type="button"
              className="tree-search__clear"
              aria-label="Limpiar búsqueda"
              onClick={() => setSearchQuery('')}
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
                  onClick={() => jumpToPerson(p.id)}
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

        <div className="tree-toolbar__group">
          <label className="tree-toggle">
            <input
              type="checkbox"
              checked={includeHypotheses}
              onChange={(e) => setIncludeHypotheses(e.target.checked)}
            />
            <span>Hipótesis (&lt;75%)</span>
          </label>

          <button
            type="button"
            className={`btn ${ancestorsOnTop ? '' : 'btn--active'}`}
            onClick={() => setAncestorsOnTop((v) => !v)}
            title="Invertir dirección vertical (ancestros arriba o abajo)"
          >
            <ArrowUpDown size={15} />
            <span>{ancestorsOnTop ? 'G5 → G-1' : 'G-1 → G5'}</span>
          </button>

          <button
            type="button"
            className={`btn ${privacyMode ? 'btn--active' : ''}`}
            onClick={() => setPrivacyMode((v) => !v)}
            title="Ocultar fechas sensibles de personas vivas"
          >
            {privacyMode ? <EyeOff size={15} /> : <Eye size={15} />}
            <span>Privacidad</span>
          </button>
        </div>
      </div>

      {/* Main interactive canvas */}
      <div
        ref={containerRef}
        className="tree-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div
          className="tree-stage"
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          }}
        >
          {/* Generation background guide labels */}
          {layout.bands.map((band) => (
            <div
              key={band.generacion}
              className="tree-gen-band"
              style={{
                top: band.y,
                left: layout.bounds.minX,
                width: layout.bounds.width,
                height: band.height,
              }}
            >
              <span className="tree-gen-band__label">{band.label}</span>
            </div>
          ))}

          {/* SVG edges layer */}
          <svg
            className="tree-svg"
            style={{
              left: layout.bounds.minX,
              top: layout.bounds.minY,
              width: layout.bounds.width,
              height: layout.bounds.height,
            }}
            viewBox={`${layout.bounds.minX} ${layout.bounds.minY} ${layout.bounds.width} ${layout.bounds.height}`}
          >
            {/* Parent-child curves */}
            {layout.parentChildEdges.map((edge) => {
              const isRelated =
                !highlightedIds ||
                highlightedIds.has(edge.childId) &&
                  edge.parentIds.some((pid) => highlightedIds.has(pid));
              return (
                <path
                  key={edge.id}
                  d={buildElbowPath(edge.fromX, edge.fromY, edge.toX, edge.toY)}
                  className={`tree-edge ${edge.isHypothesis ? 'tree-edge--hyp' : ''} ${
                    highlightedIds ? (isRelated ? 'tree-edge--highlight' : 'tree-edge--dim') : ''
                  }`}
                />
              );
            })}

            {/* Marriage bars */}
            {layout.marriages.map((m) => {
              const isRelated =
                !highlightedIds || (highlightedIds.has(m.sourceId) && highlightedIds.has(m.targetId));
              return (
                <g
                  key={m.id}
                  className={
                    highlightedIds ? (isRelated ? 'tree-marriage--highlight' : 'tree-edge--dim') : ''
                  }
                >
                  <line
                    x1={m.x1}
                    y1={m.y1}
                    x2={m.x2}
                    y2={m.y2}
                    className={`tree-marriage-line ${m.isHypothesis ? 'tree-edge--hyp' : ''}`}
                  />
                  <circle cx={m.midX} cy={m.midY} r={4.5} className="tree-marriage-dot" />
                </g>
              );
            })}
          </svg>

          {/* Interactive Person Cards */}
          {layout.nodes.map((node: PositionedNode) => {
            const p = node.person;
            const isSelected = selectedId === p.id;
            const isFocused = mode === 'focus' && focusId === p.id;
            const isDimmed = highlightedIds !== null && !highlightedIds.has(p.id);
            const isHyp = p.fiabilidadVinculo > 0 && p.fiabilidadVinculo < 75;
            const tone = getReliabilityTone(p.fiabilidadVinculo);

            return (
              <button
                key={p.id}
                type="button"
                className={`tree-node tree-node--${p.rama} ${isSelected ? 'is-selected' : ''} ${
                  isFocused ? 'is-focused' : ''
                } ${isDimmed ? 'is-dimmed' : ''} ${isHyp ? 'is-hypothesis' : ''}`}
                style={{
                  left: node.x,
                  top: node.y,
                  width: node.width,
                  height: node.height,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId(p.id);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setFocusId(p.id);
                  setMode('focus');
                }}
              >
                <div className="tree-node__top">
                  <span className="tree-node__gen">
                    {p.generacion !== null ? `G${p.generacion}` : 'Cand.'}
                    {!p.isLiving && (
                      <span className="tree-node__deceased" title="Fallecido/a" aria-label="Fallecido">
                        {' '}✝
                      </span>
                    )}
                    {p.attachments.length > 0 ? ` · 📄${p.attachments.length}` : ''}
                  </span>
                  <span className={`tree-node__rel tree-node__rel--${tone}`}>
                    {p.fiabilidadVinculo ? `${p.fiabilidadVinculo}%` : '—'}
                  </span>
                </div>
                <div className="tree-node__body">
                  {p.fotoUrl && !(privacyMode && p.isLiving) && (
                    <img
                      src={p.fotoUrl}
                      alt={p.shortName}
                      className="tree-node__avatar"
                      loading="lazy"
                    />
                  )}
                  <div className="tree-node__text">
                    <div className="tree-node__name">{p.shortName}</div>
                    <div className="tree-node__dates">{formatDisplayDate(p)}</div>
                    {p.subtitle && !(privacyMode && p.isLiving) && (
                      <div className="tree-node__sub">{p.subtitle}</div>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Floating zoom & navigation controls */}
        <div className="tree-floating-controls">
          <button
            type="button"
            className="btn btn--icon"
            title="Acercar (+)"
            onClick={() => setTransform((p) => ({ ...p, scale: Math.min(2.2, p.scale * 1.2) }))}
          >
            <ZoomIn size={16} />
          </button>
          <span className="tree-zoom-readout">{Math.round(transform.scale * 100)}%</span>
          <button
            type="button"
            className="btn btn--icon"
            title="Alejar (-)"
            onClick={() => setTransform((p) => ({ ...p, scale: Math.max(0.18, p.scale * 0.82) }))}
          >
            <ZoomOut size={16} />
          </button>
          <button
            type="button"
            className="btn btn--icon"
            title="Encajar todo en pantalla (0)"
            onClick={fitToView}
          >
            <Maximize2 size={16} />
          </button>
          <button
            type="button"
            className="btn btn--icon"
            title="Centrar en Jorge (Titular)"
            onClick={() => {
              setSelectedId(TITULAR_ID);
              if (layout.nodesById[TITULAR_ID]) {
                centerOnNode(TITULAR_ID, 0.88);
              } else {
                setMode('full');
                setRamaFilter('todas');
              }
            }}
          >
            <Crosshair size={16} />
          </button>
        </div>

        {/* Bottom-left legend */}
        <div className="tree-legend">
          <span className="tree-legend__item">
            <i className="tree-legend__swatch swatch--paterna" /> Paterna
          </span>
          <span className="tree-legend__item">
            <i className="tree-legend__swatch swatch--materna" /> Materna
          </span>
          <span className="tree-legend__item">
            <i className="tree-legend__swatch swatch--titular" /> Titular
          </span>
          <span className="tree-legend__item">
            <i className="tree-legend__swatch swatch--politica" /> Política
          </span>
          <span className="tree-legend__item">
            <i className="tree-legend__line line--solid" /> ≥75%
          </span>
          <span className="tree-legend__item">
            <i className="tree-legend__line line--dashed" /> Hipótesis
          </span>
          <span className="tree-legend__item">
            <span className="tree-node__deceased">✝</span> Fallecido/a
          </span>
          <span className="tree-legend__count">
            {layout.nodes.length} personas visibles
          </span>
        </div>

        {/* Slide-over Inspector Drawer */}
        {selectedPerson && (
          <aside className="tree-inspector" aria-label="Detalle de persona">
            <div className="tree-inspector__header">
              <div className="tree-inspector__head-row">
                {selectedPerson.fotoUrl && !(privacyMode && selectedPerson.isLiving) && (
                  <img
                    src={selectedPerson.fotoUrl}
                    alt={selectedPerson.shortName}
                    className="tree-inspector__avatar"
                  />
                )}
                <div>
                  <div className="tree-inspector__badges">
                    <span className={`badge badge--${selectedPerson.rama}`}>
                      {getRamaLabel(selectedPerson.rama)}
                    </span>
                    {selectedPerson.generacion !== null && (
                      <span className="badge badge--mono">G{selectedPerson.generacion}</span>
                    )}
                    {!selectedPerson.isLiving && (
                      <span className="badge badge--deceased" title="Fallecido/a">
                        ✝ Fallecido/a
                      </span>
                    )}
                    <span
                      className={`badge badge--mono badge--rel-${getReliabilityTone(
                        selectedPerson.fiabilidadVinculo
                      )}`}
                    >
                      Vínculo {selectedPerson.fiabilidadVinculo}%
                    </span>
                  </div>
                  <h2 className="tree-inspector__title">{selectedPerson.title}</h2>
                </div>
              </div>
              <button
                type="button"
                className="btn btn--icon"
                aria-label="Cerrar panel"
                onClick={() => setSelectedId(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="tree-inspector__actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  setFocusId(selectedPerson.id);
                  setMode('focus');
                }}
              >
                <Compass size={15} />
                Centrar árbol aquí
              </button>
              <a href={withBase(`/persona/${selectedPerson.slug}/`)} className="btn">
                <ExternalLink size={15} />
                Ver ficha completa
              </a>
              <SuggestCorrectionButton
                personId={selectedPerson.id}
                personName={selectedPerson.title}
                compact={true}
              />
            </div>

            <div className="tree-inspector__body">
              <div className="tree-inspector__section">
                <h3>Datos vitales</h3>
                <dl className="tree-dl">
                  <dt>Fechas</dt>
                  <dd>{formatDisplayDate(selectedPerson)}</dd>
                  {selectedPerson.lugarNacimiento && !(privacyMode && selectedPerson.isLiving) && (
                    <>
                      <dt>Nacimiento</dt>
                      <dd>{selectedPerson.lugarNacimiento}</dd>
                    </>
                  )}
                  {selectedPerson.lugarDefuncion && (
                    <>
                      <dt>Defunción</dt>
                      <dd>{selectedPerson.lugarDefuncion}</dd>
                    </>
                  )}
                  <dt>Fiabilidad</dt>
                  <dd>
                    Datos <strong>{selectedPerson.fiabilidadDatos}%</strong> · Vínculo{' '}
                    <strong>{selectedPerson.fiabilidadVinculo}%</strong> ({selectedPerson.estadoEvidencia})
                  </dd>
                  {selectedPerson.subtitle && !(privacyMode && selectedPerson.isLiving) && (
                    <>
                      <dt>Notas</dt>
                      <dd>{selectedPerson.subtitle}</dd>
                    </>
                  )}
                </dl>
              </div>

              {/* Clickable relatives */}
              {[
                { label: 'Padres', items: selectedPerson.parents },
                { label: 'Cónyuge(s)', items: selectedPerson.spouses },
                { label: 'Hijos', items: selectedPerson.children },
                { label: 'Hermanos', items: selectedPerson.siblings },
              ].map(
                (group) =>
                  group.items.length > 0 && (
                    <div key={group.label} className="tree-inspector__section">
                      <h3>{group.label}</h3>
                      <ul className="tree-rel-list">
                        {group.items.map((rel) => {
                          const target = personsById[rel.targetId];
                          if (!target) return null;
                          return (
                            <li key={rel.targetId}>
                              <button
                                type="button"
                                className="tree-rel-btn"
                                onClick={() => jumpToPerson(target.id)}
                              >
                                <span>{target.shortName}</span>
                                <span
                                  className={`tree-rel-pct ${
                                    rel.isHypothesis ? 'is-hyp' : ''
                                  }`}
                                >
                                  {rel.confidence}%
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )
              )}

              {/* Downloaded official attachments */}
              {selectedPerson.attachments.length > 0 && (
                <div className="tree-inspector__section">
                  <h3>Documentos descargados ({selectedPerson.attachments.length})</h3>
                  <div className="tree-links-stack">
                    {selectedPerson.attachments.map((att) => (
                      <a
                        key={att.href}
                        href={att.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tree-ref-chip chip--pdf"
                      >
                        <FileText size={13} />
                        <span>
                          {att.title}
                          {att.page ? ` (p. ${att.page})` : ''}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Original external source / archive links */}
              {selectedPerson.externalLinks.length > 0 && (
                <div className="tree-inspector__section">
                  <h3>Fuentes originales online ({selectedPerson.externalLinks.length})</h3>
                  <div className="tree-links-stack">
                    {selectedPerson.externalLinks.map((link) => (
                      <a
                        key={link.url}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tree-ref-chip"
                        title={link.url}
                      >
                        <ExternalLink size={12} />
                        <span>
                          {link.label} <em style={{ opacity: 0.7 }}>({link.host})</em>
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Linked vault references */}
              {(selectedPerson.linkedFuentes.length > 0 ||
                selectedPerson.linkedPistas.length > 0 ||
                selectedPerson.linkedLugares.length > 0) && (
                <div className="tree-inspector__section">
                  <h3>Archivo vinculado</h3>
                  <div className="tree-links-stack">
                    {selectedPerson.linkedFuentes.map((f) => (
                      <a key={f.id} href={f.href} className="tree-ref-chip chip--fuente">
                        <FileText size={13} />
                        <span>{f.title}</span>
                      </a>
                    ))}
                    {selectedPerson.linkedPistas.map((p) => (
                      <a key={p.id} href={p.href} className="tree-ref-chip chip--pista">
                        <Lightbulb size={13} />
                        <span>{p.title}</span>
                      </a>
                    ))}
                    {selectedPerson.linkedLugares.map((l) => (
                      <a key={l.id} href={l.href} className="tree-ref-chip chip--lugar">
                        <MapPin size={13} />
                        <span>{l.title}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
