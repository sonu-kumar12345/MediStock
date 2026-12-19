import React, { useCallback } from 'react';

interface LiquidCardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  strong?: boolean;
  children: React.ReactNode;
}

/**
 * Liquid Glass container with optical blur, luminous specular bevel,
 * and subtle pointer-tracking refractive sheen highlight.
 */
export function LiquidCard({
  interactive = false,
  strong = false,
  className = '',
  children,
  onMouseMove,
  ...rest
}: LiquidCardProps) {
  const handleMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
      onMouseMove?.(e);
    },
    [onMouseMove]
  );

  return (
    <div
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
