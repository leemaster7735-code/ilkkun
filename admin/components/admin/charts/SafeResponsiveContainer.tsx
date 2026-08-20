import React, { useEffect, useRef, useState } from 'react';
import { ResponsiveContainer } from 'recharts';

/**
 * Recharts ResponsiveContainer throws warnings when its parent measures to 0 (or temporarily hidden).
 * This wrapper waits until the container has a valid (>0) width & height before rendering the chart.
 *
 * - Prevents "width(-1) and height(-1)" warnings in flex/hidden/tab switch scenarios.
 * - Keeps existing design intact (renders an empty box while measuring).
 */
type Props = {
  children?: React.ReactNode;
  width?: string | number;  // default: '100%'
  height?: string | number; // default: '100%'
  minWidth?: number;        // default: 0
  minHeight?: number;       // default: 1
  aspect?: number;
  className?: string;
  /** If you already set height via Tailwind (e.g. h-64), you can omit this. */
  style?: React.CSSProperties;
};

export default function SafeResponsiveContainer({
  children,
  width = '100%',
  height = '100%',
  minWidth = 0,
  minHeight = 1,
  aspect,
  className,
  style,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  // Recharts warns on initial mount because ResponsiveContainer starts with
  // internal width/height = -1 until its own ResizeObserver runs.
  // To eliminate the warning completely, we measure size ourselves and pass
  // numeric width/height.
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const check = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      // If parent is display:none/hidden, width/height can be 0. Wait.
      if (w > 0 && h > 0) {
        setSize({ w, h });
      }
    };

    check();

    // ResizeObserver is supported in modern browsers; safe in AI Studio preview.
    const ro = new ResizeObserver(() => check());
    ro.observe(el);

    // Also re-check on next frame (tab switches can settle after paint).
    const raf = requestAnimationFrame(check);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div ref={ref} className={className} style={style}>
      {size ? (
        <ResponsiveContainer
          // Pass numeric dimensions to avoid initial -1 warning in Recharts.
          width={typeof width === 'number' ? width : size.w}
          height={typeof height === 'number' ? height : size.h}
          minWidth={minWidth}
          minHeight={minHeight}
          // If aspect is provided, ResponsiveContainer will derive one dimension.
          // We keep it as-is for backward compatibility.
          aspect={aspect}
        >
          {children as any}
        </ResponsiveContainer>
      ) : null}
    </div>
  );
}