import React from 'react';
import type { LucideIcon } from '@pranora/ui';

export type Tone = 'default' | 'warning' | 'danger';

const TONES: Record<Tone, string> = {
  default: 'bg-app-tinted text-accent',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};

const SIZES = {
  md: { box: 'h-10 w-10 rounded-xl', icon: 'h-5 w-5' },
  lg: { box: 'h-14 w-14 rounded-2xl', icon: 'h-7 w-7' },
};

interface IconTileProps {
  Icon: LucideIcon;
  tone?: Tone;
  size?: keyof typeof SIZES;
  className?: string;
}

/** An icon on a tinted square. Decoration only: the text beside it carries the meaning. */
export function IconTile({ Icon, tone = 'default', size = 'md', className = '' }: IconTileProps) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center ${SIZES[size].box} ${TONES[tone]} ${className}`}
    >
      <Icon className={SIZES[size].icon} />
    </span>
  );
}
