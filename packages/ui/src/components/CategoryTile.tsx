import React from 'react';

export interface CategoryTileProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  colorScheme?: 'green' | 'amber' | 'blue' | 'lime' | 'rose';
  onClick?: () => void;
  isActive?: boolean;
  className?: string;
}

export const CategoryTile: React.FC<CategoryTileProps> = ({
  icon,
  title,
  subtitle,
  colorScheme = 'green',
  onClick,
  isActive = false,
  className = '',
}) => {
  const schemeStyles = {
    green: 'bg-app-tinted text-accent border-stroke-medium',
    amber: 'bg-warning-soft text-warning border-warning-line',
    blue: 'bg-app-elevated text-content-primary border-stroke-medium',
    lime: 'bg-app-tinted text-accent border-stroke-medium',
    rose: 'bg-danger-soft text-danger border-danger-line',
  }[colorScheme];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center p-3 sm:p-4 rounded-xl border transition-all duration-200 cursor-pointer text-center select-none min-h-[96px]
        hover:scale-[1.03] active:scale-[0.98] shadow-1 hover:shadow-2
        ${schemeStyles}
        ${isActive ? 'ring-2 ring-stroke-focus font-bold' : ''}
        ${className}
      `}
    >
      <div className="w-12 h-12 rounded-full flex items-center justify-center mb-2 bg-app-card shadow-sm">
        {icon}
      </div>
      <span className="text-xs sm:text-sm font-semibold leading-tight line-clamp-1">{title}</span>
      {subtitle && <span className="text-[11px] opacity-75 mt-0.5">{subtitle}</span>}
    </button>
  );
};
