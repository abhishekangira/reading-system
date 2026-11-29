import { useEffect, useRef, useState, type RefObject } from 'react';

/** Light haptic tick where the device supports it (Android). iOS ignores it silently. */
export function haptic(ms = 8) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** True when the touch started inside something that should keep its own horizontal gestures. */
function startsInHorizontalScroller(target: EventTarget | null, root: HTMLElement): boolean {
  let el = target as HTMLElement | null;
  while (el && el !== root) {
    if (el.matches?.('input[type="range"], .tabs, .no-swipe')) return true;
    if (el.scrollWidth > el.clientWidth + 1) {
      const ox = getComputedStyle(el).overflowX;
      if (ox === 'auto' || ox === 'scroll') return true;
    }
    el = el.parentElement;
  }
  return false;
}

interface SwipeOptions {
  onLeft?: () => void;
  onRight?: () => void;
  /** Only react to swipes that start within this many px of the left screen edge (for "back"). */
  fromLeftEdge?: number;
  minDistance?: number;
  enabled?: boolean;
}

/**
 * Horizontal swipe detection on an element. Ignores mostly-vertical drags (scrolling),
 * and drags that start in inputs or sideways-scrolling strips.
 */
export function useSwipe(ref: RefObject<HTMLElement | null>, opts: SwipeOptions) {
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let x0 = 0;
    let y0 = 0;
    let t0 = 0;
    let tracking = false;

    const start = (e: TouchEvent) => {
      const o = optsRef.current;
      if (o.enabled === false || e.touches.length !== 1) return;
      const t = e.touches[0];
      if (o.fromLeftEdge != null && t.clientX > o.fromLeftEdge) return;
      if (o.fromLeftEdge == null && startsInHorizontalScroller(e.target, el)) return;
      x0 = t.clientX;
      y0 = t.clientY;
      t0 = Date.now();
      tracking = true;
    };
    const end = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const o = optsRef.current;
      const t = e.changedTouches[0];
      const dx = t.clientX - x0;
      const dy = t.clientY - y0;
      const fast = Date.now() - t0 < 600;
      const min = o.minDistance ?? 60;
      if (Math.abs(dx) < min || Math.abs(dy) > Math.abs(dx) * 0.6 || !fast) return;
      if (dx < 0) o.onLeft?.();
      else o.onRight?.();
    };
    const cancel = () => {
      tracking = false;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchend', end, { passive: true });
    el.addEventListener('touchcancel', cancel, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', cancel);
    };
  }, [ref]);
}

/**
 * Pull down at the top of the page to refresh. Returns the current pull distance (for the
 * indicator) and whether a refresh is running.
 */
export function usePullToRefresh(onRefresh: () => Promise<void>, enabled = true) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;
  const THRESHOLD = 70;

  useEffect(() => {
    if (!enabled) return;
    let y0: number | null = null;
    let dist = 0;
    let busy = false;

    const start = (e: TouchEvent) => {
      if (busy || window.scrollY > 0 || e.touches.length !== 1) return;
      if ((e.target as HTMLElement).closest?.('dialog, input, textarea, select')) return;
      y0 = e.touches[0].clientY;
      dist = 0;
    };
    const move = (e: TouchEvent) => {
      if (y0 == null) return;
      const dy = e.touches[0].clientY - y0;
      if (dy <= 0 || window.scrollY > 0) {
        if (dist) setPull(0);
        dist = 0;
        return;
      }
      dist = Math.min(110, dy * 0.5); // resistance
      setPull(dist);
    };
    const end = async () => {
      if (y0 == null) return;
      y0 = null;
      if (dist >= THRESHOLD) {
        busy = true;
        setRefreshing(true);
        setPull(THRESHOLD);
        haptic();
        try {
          await cb.current();
        } finally {
          busy = false;
          setRefreshing(false);
          setPull(0);
        }
      } else setPull(0);
      dist = 0;
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end, { passive: true });
    window.addEventListener('touchcancel', end, { passive: true });
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
    };
  }, [enabled]);

  return { pull, refreshing, ready: pull >= THRESHOLD };
}

/**
 * Drag a bottom sheet down to dismiss it. Attach to the sheet's grab area; the returned
 * offset is applied as a translateY on the sheet while dragging.
 */
export function useDragToDismiss(handleRef: RefObject<HTMLElement | null>, scrollRef: RefObject<HTMLElement | null>, onDismiss: () => void) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const cb = useRef(onDismiss);
  cb.current = onDismiss;

  useEffect(() => {
    const handle = handleRef.current;
    const body = scrollRef.current;
    if (!handle) return;
    let y0: number | null = null;
    let t0 = 0;
    let dy = 0;

    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const fromBody = body && body.contains(e.target as Node);
      // From the body, only start when it is scrolled to the top (so normal scrolling still works).
      if (fromBody && body.scrollTop > 0) return;
      if ((e.target as HTMLElement).closest?.('input, textarea, select, button, a')) return;
      y0 = e.touches[0].clientY;
      t0 = Date.now();
      dy = 0;
    };
    const move = (e: TouchEvent) => {
      if (y0 == null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      if (dy > 4) {
        setDragging(true);
        setOffset(dy);
        if (e.cancelable) e.preventDefault();
      }
    };
    const end = () => {
      if (y0 == null) return;
      y0 = null;
      const flick = dy > 40 && Date.now() - t0 < 250;
      setDragging(false);
      if (dy > 120 || flick) {
        haptic();
        cb.current();
      } else setOffset(0);
    };
    const targets = [handle, body].filter(Boolean) as HTMLElement[];
    for (const t of targets) {
      t.addEventListener('touchstart', start, { passive: true });
      t.addEventListener('touchmove', move, { passive: false });
      t.addEventListener('touchend', end, { passive: true });
      t.addEventListener('touchcancel', end, { passive: true });
    }
    return () => {
      for (const t of targets) {
        t.removeEventListener('touchstart', start);
        t.removeEventListener('touchmove', move);
        t.removeEventListener('touchend', end);
        t.removeEventListener('touchcancel', end);
      }
    };
  }, [handleRef, scrollRef]);

  return { offset, dragging, animate: !dragging && !reducedMotion() };
}
