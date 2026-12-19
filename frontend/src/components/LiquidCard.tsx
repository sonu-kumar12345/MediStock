import React, { useCallback, useRef } from 'react';

interface LiquidCardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  strong?: boolean;
  children: React.ReactNode;
}

/**
 * Liquid Glass container with optical blur, luminous specular bevel,
 * and rAF-batched pointer-tracking refractive sheen highlight (zero layout thrash).
 */
export function LiquidCard({
  interactive = false,
  strong = false,
  className = '',
  children,
  onMouseEnter,
  onMouseMove,
  ...rest
}: LiquidCardProps) {
  const rectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number | null>(null);
  const posRef = useRef({ x: 0, y: 0 });

  const handleEnter = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      rectRef.current = e.currentTarget.getBoundingClientRect();
      onMouseEnter?.(e);
    },
    [onMouseEnter]
  );

  const handleMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      const rect = rectRef.current || el.getBoundingClientRect();
      rectRef.current = rect;
      posRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };

      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(() => {
          el.style.setProperty('--mx', `${posRef.current.x}px`);
          el.style.setProperty('--my', `${posRef.current.y}px`);
          rafRef.current = null;
        });
      }
      onMouseMove?.(e);
    },
    [onMouseMove]
  );

  return (
    <div
      onMouseEnter={handleEnter}
      onMouseMove={handleMove}
      className={[
        'rounded-3xl liquid-sheen',
        strong ? 'liquid-glass-strong' : 'liquid-glass',
        interactive ? 'liquid-glass-interactive cursor-pointer' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
}
