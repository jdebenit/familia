import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeTreeLayout, type TreePersonDTO } from '../lib/treeLayout';
import { TITULAR_ID } from '../lib/config';
import { getActiveFamilyMember, type ActiveFamilyMember } from '../lib/accessConfig';
import { normalizeSearchText } from '../lib/text';
import TreeToolbar from './tree/TreeToolbar';
import TreeNodeCard from './tree/TreeNodeCard';
import TreeInspector from './tree/TreeInspector';
import TreeControls from './tree/TreeControls';
import { useTreeViewport } from './tree/useTreeViewport';
import './FamilyTreeExplorer.css';

interface Props {
  persons: TreePersonDTO[];
  initialFocusId?: string;
}

function buildElbowPath(fromX: number, fromY: number, toX: number, toY: number) {
  const midY = fromY + (toY - fromY) * 0.5;
  return `M ${fromX} ${fromY} C ${fromX} ${midY}, ${toX} ${midY}, ${toX} ${toY}`;
}

export default function FamilyTreeExplorer({ persons, initialFocusId = TITULAR_ID }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hasAutoCenteredRef = useRef(false);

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

  const handleEscape = useCallback(() => setSelectedId(null), []);
  const handleEscapeInput = useCallback(() => setSearchOpen(false), []);

  const { transform, viewportSize, centerOnNode, fitToView, zoomIn, zoomOut, pointerHandlers } =
    useTreeViewport({
      containerRef,
      layout,
      onEscape: handleEscape,
      onEscapeInput: handleEscapeInput,
    });

  // Viewport culling: prevents giant GPU compositing layers on iPad/Android tablets when zoomed in
  const visibleWorld = useMemo(() => {
    if (viewportSize.width <= 0 || viewportSize.height <= 0) {
      return null;
    }
    const pad = 360;
    const invScale = 1 / Math.max(0.1, transform.scale);
    return {
      minX: (-transform.x - pad) * invScale,
      maxX: (viewportSize.width - transform.x + pad) * invScale,
      minY: (-transform.y - pad) * invScale,
      maxY: (viewportSize.height - transform.y + pad) * invScale,
    };
  }, [viewportSize, transform]);

  const visibleNodes = useMemo(() => {
    if (!visibleWorld) return layout.nodes;
    return layout.nodes.filter(
      (n) =>
        n.x + n.width >= visibleWorld.minX &&
        n.x <= visibleWorld.maxX &&
        n.y + n.height >= visibleWorld.minY &&
        n.y <= visibleWorld.maxY
    );
  }, [layout.nodes, visibleWorld]);

  const visibleBands = useMemo(() => {
    if (!visibleWorld) return layout.bands;
    return layout.bands.filter(
      (b) => b.y + b.height >= visibleWorld.minY && b.y <= visibleWorld.maxY
    );
  }, [layout.bands, visibleWorld]);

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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const qFocus = new URLSearchParams(window.location.search).get('focus');
    if (qFocus && personsById[qFocus]) {
      setFocusId(qFocus);
      setSelectedId(qFocus);
      return;
    }
    const active = getActiveFamilyMember();
    if (active && personsById[active.id]) {
      setFocusId(active.id);
      setSelectedId(active.id);
    } else if (window.innerWidth <= 768) {
      setSelectedId(null);
    }
  }, [personsById]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onMemberSelected = (ev: Event) => {
      const detail = (ev as CustomEvent<ActiveFamilyMember>).detail;
      if (detail?.id && personsById[detail.id]) {
        setFocusId(detail.id);
        setSelectedId(detail.id);
        if (layout.nodesById[detail.id]) {
          centerOnNode(detail.id, 0.78);
        }
      }
    };
    window.addEventListener('familia:member-selected', onMemberSelected);
    return () => window.removeEventListener('familia:member-selected', onMemberSelected);
  }, [personsById, layout.nodesById, centerOnNode]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || hasAutoCenteredRef.current || layout.nodes.length === 0) return;

    const tryCenter = () => {
      if (hasAutoCenteredRef.current) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      hasAutoCenteredRef.current = true;
      const activeId = getActiveFamilyMember()?.id;
      const targetId =
        activeId && layout.nodesById[activeId] ? activeId : focusId;
      if (layout.nodesById[targetId]) centerOnNode(targetId, 0.78);
      else fitToView();
    };

    tryCenter();
    if (hasAutoCenteredRef.current || typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver(() => {
      tryCenter();
      if (hasAutoCenteredRef.current) ro.disconnect();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout, focusId, centerOnNode, fitToView]);

  useEffect(() => {
    if (!hasAutoCenteredRef.current) return;
    if (mode === 'focus' && layout.nodesById[focusId]) centerOnNode(focusId, 0.85);
    else fitToView();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, focusId, ramaFilter, ancestorsOnTop]);

  const searchResults = useMemo(() => {
    const q = normalizeSearchText(searchQuery.trim());
    if (!q) return [];
    return persons
      .filter(
        (p) =>
          normalizeSearchText(p.title).includes(q) ||
          normalizeSearchText(p.subtitle).includes(q) ||
          p.tags.some((t) => normalizeSearchText(t).includes(q))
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
      setTimeout(() => setFocusId(personId), 30);
    } else {
      centerOnNode(personId, Math.max(transform.scale, 0.92));
    }
  };

  const focusOnPerson = (personId: string) => {
    setFocusId(personId);
    setMode('focus');
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      setSelectedId(null);
    }
  };

  const selectedPerson = selectedId ? personsById[selectedId] : null;

  return (
    <div className="tree-shell">
      <TreeToolbar
        mode={mode}
        onModeChange={(next) => {
          if (next === 'focus' && selectedId) setFocusId(selectedId);
          setMode(next);
        }}
        ramaFilter={ramaFilter}
        onRamaFilterChange={setRamaFilter}
        includeHypotheses={includeHypotheses}
        onIncludeHypothesesChange={setIncludeHypotheses}
        ancestorsOnTop={ancestorsOnTop}
        onToggleAncestorsOnTop={() => setAncestorsOnTop((v) => !v)}
        privacyMode={privacyMode}
        onTogglePrivacyMode={() => setPrivacyMode((v) => !v)}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        searchOpen={searchOpen}
        onSearchOpenChange={setSearchOpen}
        searchResults={searchResults}
        onSelectSearchResult={jumpToPerson}
      />

      <div className="tree-viewport-wrap">
        <div ref={containerRef} className="tree-canvas" {...pointerHandlers}>
          {/* Viewport-sized SVG prevents giant-texture GPU eviction on tablets when zooming */}
          <svg className="tree-svg" aria-hidden="true">
            <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.scale})`}>
              {visibleBands.map((band) => (
                <line
                  key={`band-line-${band.generacion}`}
                  x1={layout.bounds.minX}
                  y1={band.y}
                  x2={layout.bounds.maxX}
                  y2={band.y}
                  className="tree-gen-band__line"
                />
              ))}

              {layout.parentChildEdges.map((edge) => {
                const isRelated =
                  !highlightedIds ||
                  (highlightedIds.has(edge.childId) &&
                    edge.parentIds.some((pid) => highlightedIds.has(pid)));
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
            </g>
          </svg>

          <div
            className="tree-stage"
            style={{
              transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
            }}
          >
            {visibleBands.map((band) => {
              const bandLeft = visibleWorld
                ? Math.max(layout.bounds.minX, visibleWorld.minX + 360)
                : layout.bounds.minX;
              return (
                <div
                  key={band.generacion}
                  className="tree-gen-band"
                  style={{
                    top: band.y,
                    left: bandLeft,
                  }}
                >
                  <span className="tree-gen-band__label">{band.label}</span>
                </div>
              );
            })}

            {visibleNodes.map((node) => (
              <TreeNodeCard
                key={node.person.id}
                node={node}
                isSelected={selectedId === node.person.id}
                isFocused={mode === 'focus' && focusId === node.person.id}
                isDimmed={highlightedIds !== null && !highlightedIds.has(node.person.id)}
                privacyMode={privacyMode}
                onSelect={setSelectedId}
                onFocus={focusOnPerson}
              />
            ))}
          </div>
        </div>

        <TreeControls
          scale={transform.scale}
          visibleCount={layout.nodes.length}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          onFitToView={fitToView}
          onCenterTitular={() => {
            setSelectedId(TITULAR_ID);
            if (layout.nodesById[TITULAR_ID]) centerOnNode(TITULAR_ID, 0.88);
            else {
              setMode('full');
              setRamaFilter('todas');
            }
          }}
        />

        {selectedPerson && (
          <TreeInspector
            person={selectedPerson}
            personsById={personsById}
            privacyMode={privacyMode}
            onClose={() => setSelectedId(null)}
            onFocus={focusOnPerson}
            onJumpToPerson={jumpToPerson}
          />
        )}
      </div>
    </div>
  );
}
