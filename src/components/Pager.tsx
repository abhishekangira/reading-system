import { Children, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { haptic } from '../lib/gestures';

interface PagerProps {
  index: number;
  /** Called once a swipe settles on a different page. */
  onIndexChange(index: number): void;
  /** Called every frame while the pages move, with a fractional page position (e.g. 1.4). */
  onProgress?(position: number): void;
  children: ReactNode;
}

/**
 * Horizontal pager built on native scroll snapping, so the page follows the finger with the
 * platform's own physics and momentum. Its height follows the page(s) currently on screen.
 */
export function Pager({ index, onIndexChange, onProgress, children }: PagerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const settled = useRef(index);
  const cbs = useRef({ onIndexChange, onProgress });
  cbs.current = { onIndexChange, onProgress };
  const pages = Children.toArray(children);

  // Start on the requested page without animating.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollLeft = index * el.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Index changed from outside (a tab tap): glide there.
  useEffect(() => {
    const el = ref.current;
    if (!el || index === settled.current) return;
    settled.current = index;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: index * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  }, [index]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    let settleTimer = 0;
    const panes = () => Array.from(el.children) as HTMLElement[];

    const fitHeight = (pos: number) => {
      const p = panes();
      const a = p[Math.floor(pos)];
      const b = p[Math.ceil(pos)];
      const h = Math.max(a?.offsetHeight ?? 0, b?.offsetHeight ?? 0);
      if (h) el.style.height = `${h}px`;
      p.forEach((pane, i) => {
        const visible = i === Math.floor(pos) || i === Math.ceil(pos);
        pane.toggleAttribute('inert', !visible);
        pane.setAttribute('aria-hidden', String(!visible));
      });
    };

    const settle = () => {
      const w = el.clientWidth || 1;
      const i = Math.round(el.scrollLeft / w);
      fitHeight(i);
      if (i !== settled.current) {
        settled.current = i;
        haptic(5);
        cbs.current.onIndexChange(i);
      }
    };

    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const pos = el.scrollLeft / (el.clientWidth || 1);
        cbs.current.onProgress?.(pos);
        fitHeight(pos);
      });
      // Fallback for browsers without `scrollend`.
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(settle, 140);
    };

    const ro = new ResizeObserver(() => {
      const pos = el.scrollLeft / (el.clientWidth || 1);
      fitHeight(Math.round(pos) === pos ? pos : Math.round(pos));
      cbs.current.onProgress?.(pos);
    });
    panes().forEach((p) => ro.observe(p));
    ro.observe(el);

    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('scrollend', settle);
    fitHeight(settled.current);
    cbs.current.onProgress?.(settled.current);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settleTimer);
      ro.disconnect();
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('scrollend', settle);
    };
  }, [pages.length]);

  return (
    <div className="pager" ref={ref}>
      {pages.map((page, i) => (
        <div className="pane" key={i}>
          {page}
        </div>
      ))}
    </div>
  );
}
