import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeTreeLayout, type TreePersonDTO } from '../lib/treeLayout';
import TreeToolbar from './tree/TreeToolbar';
import TreeNodeCard from './tree/TreeNodeCard';
import TreeInspector from './tree/TreeInspector';
import TreeControls from './tree/TreeControls';
import './FamilyTreeExplorer.css';

interface Props {
  persons: TreePersonDTO[];
  initialFocusId?: string;
}

const TITULAR_ID = 'Jorge_Francisco_de_Benito_Montoya';

function buildElbowPath(fromX: number, fromY: number, toX: number, toY: number) {
  const midY = fromY + (toY - fromY) * 0.5;
  return `M ${fromX} ${fromY} C ${fromX} ${midY}, ${toX} ${midY}, ${toX} ${toY}`;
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

  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 0.72 });
  const transformRef = useRef(transform);
  transformRef.current = transform;

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panStartRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const pinchStartRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    tx: number;
    ty: number;
    scale: number;
  } | null>(null);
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
      setTransform({
        x: rect.width / 2 - (node.x + node.width / 2) * s,
        y: rect.height / 2 - (node.y + node.height / 2) * s,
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
    const nextScale = Math.max(
      0.22,
      Math.min(1.05, Math.min((rect.width - 48) / bounds.width, (rect.height - 48) / bounds.height))
    );
    setTransform({
      x: rect.width / 2 - ((bounds.minX + bounds.maxX) / 2) * nextScale,
      y: rect.height / 2 - ((bounds.minY + bounds.maxY) / 2) * nextScale,
      scale: nextScale,
    });
  }, [layout]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const qFocus = new URLSearchParams(window.location.search).get('focus');
      if (qFocus && personsById[qFocus]) {
        setFocusId(qFocus);
        setSelectedId(qFocus);
      } else if (window.innerWidth <= 768) {
        // On mobile, start with the inspector closed so the tree is immediately visible
        setSelectedId(null);
      }
    }
  }, [personsById]);

  useEffect(() => {
    if (!hasAutoCenteredRef.current && layout.nodes.length > 0) {
      hasAutoCenteredRef.current = true;
      if (layout.nodesById[focusId]) centerOnNode(focusId, 0.78);
      else fitToView();
    }
  }, [layout, focusId, centerOnNode, fitToView]);

  useEffect(() => {
    if (!hasAutoCenteredRef.current) return;
    if (mode === 'focus' && layout.nodesById[focusId]) centerOnNode(focusId, 0.85);
    else fitToView();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, focusId, ramaFilter, ancestorsOnTop]);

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
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const pointers = [...activePointersRef.current.values()];
    if (pointers.length === 1) {
      pinchStartRef.current = null;
      panStartRef.current = {
        x: pointers[0].x,
        y: pointers[0].y,
        tx: transformRef.current.x,
        ty: transformRef.current.y,
      };
    } else if (pointers.length === 2) {
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = pointers[1].x - pointers[0].x;
      const dy = pointers[1].y - pointers[0].y;
      pinchStartRef.current = {
        dist: Math.max(10, Math.hypot(dx, dy)),
        midX: (pointers[0].x + pointers[1].x) / 2 - rect.left,
        midY: (pointers[0].y + pointers[1].y) / 2 - rect.top,
        tx: transformRef.current.x,
        ty: transformRef.current.y,
        scale: transformRef.current.scale,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const pointers = [...activePointersRef.current.values()];
    if (pointers.length === 1 && !pinchStartRef.current) {
      setTransform((prev) => ({
        ...prev,
        x: panStartRef.current.tx + (pointers[0].x - panStartRef.current.x),
        y: panStartRef.current.ty + (pointers[0].y - panStartRef.current.y),
      }));
    } else if (pointers.length >= 2 && pinchStartRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = pointers[1].x - pointers[0].x;
      const dy = pointers[1].y - pointers[0].y;
      const dist = Math.max(10, Math.hypot(dx, dy));
      const midX = (pointers[0].x + pointers[1].x) / 2 - rect.left;
      const midY = (pointers[0].y + pointers[1].y) / 2 - rect.top;
      const start = pinchStartRef.current;

      const nextScale = Math.max(0.18, Math.min(2.2, start.scale * (dist / start.dist)));
      const ratio = nextScale / start.scale;
      setTransform({
        x: midX - (start.midX - start.tx) * ratio,
        y: midY - (start.midY - start.ty) * ratio,
        scale: nextScale,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.delete(e.pointerId);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const remaining = [...activePointersRef.current.values()];
    if (remaining.length === 1) {
      // Seamlessly transition from pinch back to 1-finger pan
      pinchStartRef.current = null;
      panStartRef.current = {
        x: remaining[0].x,
        y: remaining[0].y,
        tx: transformRef.current.x,
        ty: transformRef.current.y,
      };
    } else if (remaining.length === 0) {
      pinchStartRef.current = null;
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
      setTimeout(() => setFocusId(personId), 30);
    } else {
      centerOnNode(personId, Math.max(transform.scale, 0.92));
    }
  };

  const focusOnPerson = (personId: string) => {
    setFocusId(personId);
    setMode('focus');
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
          </svg>

          {layout.nodes.map((node) => (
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

        <TreeControls
          scale={transform.scale}
          visibleCount={layout.nodes.length}
          onZoomIn={() => setTransform((p) => ({ ...p, scale: Math.min(2.2, p.scale * 1.2) }))}
          onZoomOut={() => setTransform((p) => ({ ...p, scale: Math.max(0.18, p.scale * 0.82) }))}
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
