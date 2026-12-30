import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { TreeLayoutResult } from '../../lib/treeLayout';

interface UseTreeViewportOptions {
  containerRef: React.RefObject<HTMLDivElement | null>;
  layout: TreeLayoutResult;
  onEscape: () => void;
  onEscapeInput: () => void;
}

export function useTreeViewport({
  containerRef,
  layout,
  onEscape,
  onEscapeInput,
}: UseTreeViewportOptions) {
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

  const centerOnNode = useCallback(
    (nodeId: string, targetScale?: number) => {
      const el = containerRef.current;
      const node = layout.nodesById[nodeId];
      if (!el || !node) return;
      const rect = el.getBoundingClientRect();
      const s = targetScale ?? Math.max(transformRef.current.scale, 0.88);
      setTransform({
        x: rect.width / 2 - (node.x + node.width / 2) * s,
        y: rect.height / 2 - (node.y + node.height / 2) * s,
        scale: s,
      });
    },
    [containerRef, layout.nodesById]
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
  }, [containerRef, layout]);

  const zoomIn = useCallback(() => {
    setTransform((p) => ({ ...p, scale: Math.min(2.2, p.scale * 1.2) }));
  }, []);

  const zoomOut = useCallback(() => {
    setTransform((p) => ({ ...p, scale: Math.max(0.18, p.scale * 0.82) }));
  }, []);

  // Mouse wheel zoom around cursor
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
  }, [containerRef]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') {
        if (e.key === 'Escape') {
          (document.activeElement as HTMLElement).blur();
          onEscapeInput();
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
        onEscape();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fitToView, onEscape, onEscapeInput]);

  // Multi-touch pan & pinch-to-zoom pointer handlers
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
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
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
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
  }, []);

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.delete(e.pointerId);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const remaining = [...activePointersRef.current.values()];
    if (remaining.length === 1) {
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
  }, []);

  return {
    transform,
    centerOnNode,
    fitToView,
    zoomIn,
    zoomOut,
    pointerHandlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handlePointerUp,
    },
  };
}
