import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Sliding selection indicator for segmented controls and the tab bar.
 * Place it as the first child of a positioned container; it tracks the child
 * matching `selector` and glides to it whenever `dep` changes.
 */
export function SegThumb({ dep, selector = '[aria-pressed="true"]' }) {
  const ref = useRef(null);

  const place = (animate) => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!parent) return;
    const target = parent.querySelector(`:scope > ${selector}`);
    if (!target) {
      el.style.opacity = '0';
      return;
    }
    if (!animate) el.style.transition = 'none';
    el.style.opacity = '1';
    el.style.width = `${target.offsetWidth}px`;
    el.style.height = `${target.offsetHeight}px`;
    el.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
    if (!animate) {
      void el.offsetWidth; // commit the jump before restoring transitions
      el.style.transition = '';
    }
  };

  // Glide on selection change (jump on first paint).
  useLayoutEffect(() => {
    const el = ref.current;
    place(el?.dataset.placed === '1');
    if (el) el.dataset.placed = '1';
  });

  // Follow layout changes (rotation, resize) without animating.
  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent || typeof ResizeObserver === 'undefined') return undefined;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) { first = false; return; }
      place(false);
    });
    ro.observe(parent);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <span ref={ref} className="seg-thumb" aria-hidden="true" data-dep={String(dep)} />;
}

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/** Animated number: counts from the previous value (0 on mount) to `value`. */
export function CountUp({ value, format, duration = 700 }) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));
  const fromRef = useRef(prefersReducedMotion() ? value : 0);

  useEffect(() => {
    if (!Number.isFinite(value) || prefersReducedMotion()) {
      setShown(value);
      fromRef.current = value;
      return undefined;
    }
    const from = Number.isFinite(fromRef.current) ? fromRef.current : 0;
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const v = from + (value - from) * easeOutCubic(t);
      setShown(v);
      fromRef.current = v;
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  // Screen readers get the final value, not every frame.
  return (
    <>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}
