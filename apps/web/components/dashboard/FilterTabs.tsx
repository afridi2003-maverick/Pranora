import React from 'react';

interface FilterTabsProps<T extends string> {
  /** Names the group for screen readers. */
  label: string;
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}

/** One choice out of a few, to narrow down the list below it. */
export function FilterTabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: FilterTabsProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-[48px] cursor-pointer rounded-full border px-4 text-base font-medium transition-colors ${
            option.value === value
              ? 'border-stroke-active bg-app-tinted font-semibold text-accent'
              : 'border-stroke-subtle bg-app-card text-content-primary hover:border-stroke-medium'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
