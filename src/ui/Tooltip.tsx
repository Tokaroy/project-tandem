import type { ReactNode } from 'react';
import { Info } from 'lucide-react';

export interface TooltipProps {
  text: string;
  children?: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
}

/**
 * Lightweight, accessible tooltip component displaying an Info icon with a hover/focus bubble.
 */
export function Tooltip({ text, children, position = 'top' }: TooltipProps) {
  return (
    <span className={`tooltip-wrapper tooltip-pos-${position}`} tabIndex={0}>
      {children || <Info className="icon-xs inline-icon tooltip-icon" />}
      <span className="tooltip-bubble" role="tooltip">
        {text}
      </span>
    </span>
  );
}
