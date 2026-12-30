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
  const transformRef = useRef(transform);
  transformRef.current = transform;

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
    if (rect.width <= 0 || rect.height <= 0) return;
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
        setTransform({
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
          setTransform((prev) => ({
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
    el.addEventListener('click', onClickCapture, true);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('gesturestart', preventSafariGesture);
      el.removeEventListener('gesturechange', preventSafariGesture);
      el.removeEventListener('click', onClickCapture, true);
    };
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

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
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
      setTransform((prev) => ({
        ...prev,
        x: state.tx + dx,
        y: state.ty + dy,
      }));
      suppressClickUntilRef.current = Date.now() + 200;
    }
  }, []);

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
