import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { TreeLayoutResult } from '../../lib/treeLayout';

interface UseTreeViewportOptions {
  containerRef: React.RefObject<HTMLDivElement | null>;
  layout: TreeLayoutResult;
  onEscape: () => void;
  onEscapeInput: () => void;
}

const DRAG_THRESHOLD_PX = 6;

export function useTreeViewport({
  containerRef,
  layout,
  onEscape,
  onEscapeInput,
}: UseTreeViewportOptions) {
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 0.72 });
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const transformRef = useRef(transform);
  transformRef.current = transform;

  // Keep viewportSize synced via ResizeObserver (used for culling + center-zoom)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize((prev) =>
          Math.abs(prev.width - rect.width) > 1 || Math.abs(prev.height - rect.height) > 1
            ? { width: rect.width, height: rect.height }
            : prev
        );
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [containerRef]);

  // Clamp transform so the tree can never be flung completely off-screen
  const clampTransform = useCallback(
    (next: { x: number; y: number; scale: number }) => {
      const scale = Number.isFinite(next.scale)
        ? Math.max(0.18, Math.min(2.2, next.scale))
        : transformRef.current.scale;
      let x = Number.isFinite(next.x) ? next.x : transformRef.current.x;
      let y = Number.isFinite(next.y) ? next.y : transformRef.current.y;

      const el = containerRef.current;
      const { bounds } = layout;
      if (el && bounds.width > 0 && bounds.height > 0) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const marginX = Math.min(140, rect.width * 0.25);
          const marginY = Math.min(120, rect.height * 0.25);
          const minX = marginX - bounds.maxX * scale;
          const maxX = rect.width - marginX - bounds.minX * scale;
          const minY = marginY - bounds.maxY * scale;
          const maxY = rect.height - marginY - bounds.minY * scale;

          if (minX <= maxX) x = Math.max(minX, Math.min(maxX, x));
          else x = (minX + maxX) / 2;

          if (minY <= maxY) y = Math.max(minY, Math.min(maxY, y));
          else y = (minY + maxY) / 2;
        }
      }

      return { x, y, scale };
    },
    [containerRef, layout]
  );

  const commitTransform = useCallback(
    (updater: { x: number; y: number; scale: number } | ((prev: { x: number; y: number; scale: number }) => { x: number; y: number; scale: number })) => {
      const prev = transformRef.current;
      const raw = typeof updater === 'function' ? updater(prev) : updater;
      const clamped = clampTransform(raw);
      transformRef.current = clamped;
      setTransform(clamped);
    },
    [clampTransform]
  );

  // Mouse / pen pan state
  const mousePanRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    tx: number;
    ty: number;
    dragging: boolean;
  } | null>(null);

  // Suppress accidental click right after a drag/pinch
  const suppressClickUntilRef = useRef(0);

  const centerOnNode = useCallback(
    (nodeId: string, targetScale?: number) => {
      const el = containerRef.current;
      const node = layout.nodesById[nodeId];
      if (!el || !node) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const s = targetScale ?? Math.max(transformRef.current.scale, 0.88);
      commitTransform({
        x: rect.width / 2 - (node.x + node.width / 2) * s,
        y: rect.height / 2 - (node.y + node.height / 2) * s,
        scale: s,
      });
    },
    [containerRef, layout.nodesById, commitTransform]
  );

  const fitToView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const { bounds } = layout;
    if (bounds.width <= 0 || bounds.height <= 0) return;
    const nextScale = Math.max(
      0.22,
      Math.min(1.05, Math.min((rect.width - 48) / bounds.width, (rect.height - 48) / bounds.height))
    );
    commitTransform({
      x: rect.width / 2 - ((bounds.minX + bounds.maxX) / 2) * nextScale,
      y: rect.height / 2 - ((bounds.minY + bounds.maxY) / 2) * nextScale,
      scale: nextScale,
    });
  }, [containerRef, layout, commitTransform]);

  // Zoom around the center of the viewport (prevents tree jumping off-screen on + / -)
  const zoomBy = useCallback(
    (factor: number) => {
      const el = containerRef.current;
      commitTransform((prev) => {
        const nextScale = Math.max(0.18, Math.min(2.2, prev.scale * factor));
        if (!el) return { ...prev, scale: nextScale };
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return { ...prev, scale: nextScale };
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        const ratio = nextScale / prev.scale;
        return {
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
          scale: nextScale,
        };
      });
    },
    [containerRef, commitTransform]
  );

  const zoomIn = useCallback(() => zoomBy(1.2), [zoomBy]);
  const zoomOut = useCallback(() => zoomBy(0.82), [zoomBy]);

  // Mouse wheel & trackpad pinch zoom around cursor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement)?.closest('.tree-inspector')) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      commitTransform((prev) => {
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
  }, [containerRef, commitTransform]);

  // Native Touch Events (1-finger pan + 2-finger pinch-to-zoom) for iPadOS / iOS / Android tablets
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let touchPan: { startX: number; startY: number; tx: number; ty: number; dragging: boolean } | null = null;
    let touchPinch: {
      dist: number;
      midX: number;
      midY: number;
      tx: number;
      ty: number;
      scale: number;
    } | null = null;

    const isBlockedOverlay = (target: EventTarget | null) =>
      Boolean((target as HTMLElement | null)?.closest('.tree-inspector, .tree-floating-controls'));

    const onTouchStart = (e: TouchEvent) => {
      if (isBlockedOverlay(e.target)) return;

      if (e.touches.length === 1) {
        touchPinch = null;
        const t = e.touches[0];
        touchPan = {
          startX: t.clientX,
          startY: t.clientY,
          tx: transformRef.current.x,
          ty: transformRef.current.y,
          dragging: false,
        };
      } else if (e.touches.length >= 2) {
        e.preventDefault();
        touchPan = null;
        const rect = el.getBoundingClientRect();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        touchPinch = {
          dist: Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY)),
          midX: (t0.clientX + t1.clientX) / 2 - rect.left,
          midY: (t0.clientY + t1.clientY) / 2 - rect.top,
          tx: transformRef.current.x,
          ty: transformRef.current.y,
          scale: transformRef.current.scale,
        };
        suppressClickUntilRef.current = Date.now() + 300;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (isBlockedOverlay(e.target) && !touchPinch && !touchPan?.dragging) return;

      if (e.touches.length >= 2) {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
        const midX = (t0.clientX + t1.clientX) / 2 - rect.left;
        const midY = (t0.clientY + t1.clientY) / 2 - rect.top;

        if (!touchPinch) {
          touchPinch = {
            dist,
            midX,
            midY,
            tx: transformRef.current.x,
            ty: transformRef.current.y,
            scale: transformRef.current.scale,
          };
          touchPan = null;
          return;
        }

        const nextScale = Math.max(0.18, Math.min(2.2, touchPinch.scale * (dist / touchPinch.dist)));
        const ratio = nextScale / touchPinch.scale;
        commitTransform({
          x: midX - (touchPinch.midX - touchPinch.tx) * ratio,
          y: midY - (touchPinch.midY - touchPinch.ty) * ratio,
          scale: nextScale,
        });
        suppressClickUntilRef.current = Date.now() + 300;
      } else if (e.touches.length === 1 && touchPan) {
        const t = e.touches[0];
        const dx = t.clientX - touchPan.startX;
        const dy = t.clientY - touchPan.startY;
        if (!touchPan.dragging && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
          touchPan.dragging = true;
        }
        if (touchPan.dragging) {
          e.preventDefault();
          commitTransform((prev) => ({
            ...prev,
            x: touchPan!.tx + dx,
            y: touchPan!.ty + dy,
          }));
          suppressClickUntilRef.current = Date.now() + 250;
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        // Transition smoothly from 2-finger pinch back to 1-finger pan
        touchPinch = null;
        const t = e.touches[0];
        touchPan = {
          startX: t.clientX,
          startY: t.clientY,
          tx: transformRef.current.x,
          ty: transformRef.current.y,
          dragging: true,
        };
      } else if (e.touches.length === 0) {
        touchPinch = null;
        touchPan = null;
      }
    };

    // Prevent Safari iPadOS page-level pinch gesture on the tree canvas
    const preventSafariGesture = (e: Event) => {
      if (!isBlockedOverlay(e.target)) {
        e.preventDefault();
      }
    };

    // Block synthetic click immediately after a pan/pinch gesture
    const onClickCapture = (e: MouseEvent) => {
      if (Date.now() < suppressClickUntilRef.current) {
        e.stopPropagation();
        e.preventDefault();
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('gesturestart', preventSafariGesture, { passive: false });
    el.addEventListener('gesturechange', preventSafariGesture, { passive: false });
    el.addEventListener('gestureend', preventSafariGesture, { passive: false });
    el.addEventListener('click', onClickCapture, true);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('gesturestart', preventSafariGesture);
      el.removeEventListener('gesturechange', preventSafariGesture);
      el.removeEventListener('gestureend', preventSafariGesture);
      el.removeEventListener('click', onClickCapture, true);
    };
  }, [containerRef, commitTransform]);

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
        zoomBy(1.18);
      } else if (e.key === '-') {
        zoomBy(0.85);
      } else if (e.key === '0') {
        fitToView();
      } else if (e.key === 'Escape') {
        onEscape();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fitToView, zoomBy, onEscape, onEscapeInput]);

  // Mouse & stylus pan handlers (touch is handled natively above)
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if ((e.target as HTMLElement).closest('.tree-inspector, .tree-floating-controls')) {
      return;
    }
    mousePanRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      tx: transformRef.current.x,
      ty: transformRef.current.y,
      dragging: false,
    };
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch') return;
      const state = mousePanRef.current;
      if (!state || state.pointerId !== e.pointerId) return;

      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      if (!state.dragging && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
        state.dragging = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }

      if (state.dragging) {
        commitTransform((prev) => ({
          ...prev,
          x: state.tx + dx,
          y: state.ty + dy,
        }));
        suppressClickUntilRef.current = Date.now() + 200;
      }
    },
    [commitTransform]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const state = mousePanRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    if (state.dragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    mousePanRef.current = null;
  }, []);

  return {
    transform,
    viewportSize,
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
