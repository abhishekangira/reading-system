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
 * Pull down at the top of the page to refresh. Moves `contentRef` and `indicatorRef` with
 * transforms written straight to the DOM each frame (no React re-render, no layout change),
 * locks to vertical once the drag direction is clear, and holds the page while refreshing.
 */
export function usePullToRefresh(
  contentRef: RefObject<HTMLElement | null>,
  indicatorRef: RefObject<HTMLElement | null>,
  onRefresh: () => Promise<void>,
  enabled = true,
) {
  const [refreshing, setRefreshing] = useState(false);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;

  useEffect(() => {
    if (!enabled) return;
    const THRESHOLD = 72;
    const HOLD = 56;
    const MAX = 120;
    let x0 = 0;
    let y0 = 0;
    let state: 'idle' | 'maybe' | 'pulling' | 'busy' = 'idle';
    let dist = 0;
    let frame = 0;
    let armed = false;

    const paint = (d: number, animate: boolean) => {
      const content = contentRef.current;
      const ind = indicatorRef.current;
      const ease = animate && !reducedMotion() ? 'transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.25s' : 'none';
      if (content) {
        content.style.transition = ease;
        content.style.transform = d ? `translate3d(0, ${d}px, 0)` : '';
      }
      if (ind) {
        ind.style.transition = ease;
        ind.style.opacity = String(Math.min(1, d / THRESHOLD));
        ind.style.transform = `translate3d(0, ${d - 48}px, 0) rotate(${(d / THRESHOLD) * 270}deg)`;
      }
    };

    const start = (e: TouchEvent) => {
      if (state === 'busy' || e.touches.length !== 1 || window.scrollY > 0) return;
      // Starting on the shelf pager is fine: the direction lock below leaves sideways swipes alone.
      if ((e.target as HTMLElement).closest?.('dialog, input, textarea, select')) return;
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
      state = 'maybe';
      dist = 0;
      armed = false;
    };

    const move = (e: TouchEvent) => {
      if (state !== 'maybe' && state !== 'pulling') return;
      const dx = e.touches[0].clientX - x0;
      const dy = e.touches[0].clientY - y0;
      if (state === 'maybe') {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        // Horizontal or upward: not ours.
        if (Math.abs(dx) > Math.abs(dy) || dy < 0 || window.scrollY > 0) {
          state = 'idle';
          return;
        }
        state = 'pulling';
      }
      if (e.cancelable) e.preventDefault(); // stop the browser's own bounce/scroll while we pull
      dist = Math.min(MAX, Math.max(0, dy) * 0.5);
      const nowArmed = dist >= THRESHOLD;
      if (nowArmed !== armed) {
        armed = nowArmed;
        if (armed) haptic(6);
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => paint(dist, false));
    };

    const end = async () => {
      if (state !== 'pulling') {
        if (state === 'maybe') state = 'idle';
        return;
      }
      cancelAnimationFrame(frame);
      if (dist >= THRESHOLD) {
        state = 'busy';
        setRefreshing(true);
        paint(HOLD, true);
        try {
          await Promise.all([cb.current(), new Promise((r) => setTimeout(r, 450))]);
        } finally {
          setRefreshing(false);
          paint(0, true);
          state = 'idle';
        }
      } else {
        paint(0, true);
        state = 'idle';
      }
      dist = 0;
    };

    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end, { passive: true });
    window.addEventListener('touchcancel', end, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
    };
  }, [enabled, contentRef, indicatorRef]);

  return { refreshing };
}

/**
 * Drag a bottom sheet down to dismiss it. Listens on the sheet's grab area and body (the body
 * only when scrolled to the top) and moves `sheetRef` with direct transforms each frame.
 */
export function useDragToDismiss(
  sheetRef: RefObject<HTMLElement | null>,
  handleRef: RefObject<HTMLElement | null>,
  scrollRef: RefObject<HTMLElement | null>,
  onDismiss: () => void,
  /** Return false to refuse the dismiss: the sheet springs back and `onDismiss` is not called. */
  canDismiss?: () => boolean,
) {
  const cb = useRef(onDismiss);
  cb.current = onDismiss;
  const can = useRef(canDismiss);
  can.current = canDismiss;

  useEffect(() => {
    const handle = handleRef.current;
    const body = scrollRef.current;
    if (!handle) return;
    let y0: number | null = null;
    let t0 = 0;
    let dy = 0;
    let dragging = false;
    let frame = 0;

    const paint = (d: number, animate: boolean) => {
      const sheet = sheetRef.current;
      if (!sheet) return;
      sheet.style.transition = animate && !reducedMotion() ? 'transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1)' : 'none';
      sheet.style.transform = d ? `translate3d(0, ${d}px, 0)` : '';
    };

    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const fromBody = body && body.contains(e.target as Node);
      // From the body, only start when it is scrolled to the top (so normal scrolling still works).
      if (fromBody && body.scrollTop > 0) return;
      if ((e.target as HTMLElement).closest?.('input, textarea, select, button, a')) return;
      y0 = e.touches[0].clientY;
      t0 = Date.now();
      dy = 0;
      dragging = false;
    };
    const move = (e: TouchEvent) => {
      if (y0 == null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      if (!dragging && dy > 6) dragging = true;
      if (!dragging) return;
      if (e.cancelable) e.preventDefault();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => paint(dy, false));
    };
    const end = () => {
      if (y0 == null) return;
      y0 = null;
      cancelAnimationFrame(frame);
      if (!dragging) return;
      const flick = dy > 40 && Date.now() - t0 < 250;
      if ((dy > 120 || flick) && can.current?.() === false) {
        paint(0, true);
      } else if (dy > 120 || flick) {
        haptic();
        paint(window.innerHeight, true);
        setTimeout(() => cb.current(), 180);
      } else paint(0, true);
    };
    const targets = [handle, body].filter(Boolean) as HTMLElement[];
    for (const t of targets) {
      t.addEventListener('touchstart', start, { passive: true });
      t.addEventListener('touchmove', move, { passive: false });
      t.addEventListener('touchend', end, { passive: true });
      t.addEventListener('touchcancel', end, { passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      for (const t of targets) {
        t.removeEventListener('touchstart', start);
        t.removeEventListener('touchmove', move);
        t.removeEventListener('touchend', end);
        t.removeEventListener('touchcancel', end);
      }
    };
  }, [sheetRef, handleRef, scrollRef]);
}
