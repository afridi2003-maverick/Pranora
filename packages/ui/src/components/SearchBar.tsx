import React, { useState } from 'react';
import { Search, X } from 'lucide-react';
import { useUiText } from '../UiLocale';

export interface SearchBarProps extends React.InputHTMLAttributes<HTMLInputElement> {
  onClear?: () => void;
  shortcutHint?: string;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  onClear,
  placeholder: givenPlaceholder,
  shortcutHint,
  className = '',
  disabled,
  ...props
}) => {
  const text = useUiText();
  const placeholder = givenPlaceholder ?? text('সার্চ করুন...', 'Search...');
  const [internalVal, setInternalVal] = useState(value || '');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInternalVal(e.target.value);
    onChange?.(e);
  };

  const handleClear = () => {
    setInternalVal('');
    onClear?.();
  };

  const hasContent = Boolean(value !== undefined ? value : internalVal);

  return (
    <div className={`relative flex items-center w-full ${className}`}>
      <span className="absolute left-3.5 text-content-secondary pointer-events-none">
        <Search className="w-5 h-5" />
      </span>

      <input
        type="search"
        value={value !== undefined ? value : internalVal}
        onChange={handleChange}
        placeholder={placeholder}
        aria-label={placeholder}
        disabled={disabled}
        className="w-full min-h-[48px] pl-10 pr-16 py-2.5 rounded-pill text-base bg-app-card text-content-primary border border-stroke-subtle
          placeholder:text-content-secondary hover:border-stroke-medium focus:outline-none focus:ring-2 focus:ring-stroke-focus focus:border-transparent
          disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-150 shadow-1"
        {...props}
      />

      <div className="absolute right-3.5 flex items-center gap-1.5">
        {hasContent && (
          <button
            type="button"
            onClick={handleClear}
            className="-mr-3.5 inline-flex h-12 w-12 items-center justify-center rounded-full text-content-secondary hover:text-content-primary hover:bg-app-tinted transition-colors"
            aria-label={text('লেখা মুছুন', 'Clear search')}
          >
            <X className="w-4 h-4" />
          </button>
        )}
        {shortcutHint && (
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[11px] font-semibold text-content-secondary bg-app-bg border border-stroke-subtle rounded">
            {shortcutHint}
          </kbd>
        )}
      </div>
    </div>
  );
};
