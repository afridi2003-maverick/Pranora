'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from '@pranora/ui';

interface DropdownFieldProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** A list of choices that looks the same in every browser, open and closed. Works by keyboard like a select. */
export function DropdownField<T extends string>({ label, value, options, onChange }: DropdownFieldProps<T>) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const chosen = Math.max(0, options.findIndex((option) => option.value === value));
  const [active, setActive] = useState(chosen);

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [isOpen]);

  function open() {
    setActive(chosen);
    setIsOpen(true);
  }

  function choose(index: number) {
    setIsOpen(false);
    if (index !== chosen) onChange(options[index]!.value);
  }

  function handleKey(event: React.KeyboardEvent) {
    const last = options.length - 1;
    const target: Record<string, number> = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      Home: 0,
      End: last,
    };
    if (event.key === 'Escape' || event.key === 'Tab') setIsOpen(false);
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (isOpen) choose(active);
      else open();
    } else if (event.key in target) {
      event.preventDefault();
      if (isOpen) setActive(target[event.key]!);
      else open();
    }
  }

  return (
    <div ref={box} className="relative w-full">
      <span id={`${id}-label`} className="mb-1.5 block text-sm font-medium text-content-primary">
        {label}
      </span>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={`${id}-list`}
        aria-labelledby={`${id}-label`}
        aria-activedescendant={isOpen ? `${id}-${active}` : undefined}
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        onKeyDown={handleKey}
        onBlur={() => setIsOpen(false)}
        className={`flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border bg-app-card px-4 text-left text-base font-medium text-content-primary shadow-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus ${
          isOpen ? 'border-stroke-active' : 'border-stroke-subtle hover:border-stroke-medium'
        }`}
      >
        <span className="min-w-0 truncate">{options[chosen]?.label}</span>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-accent transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      <ul
        id={`${id}-list`}
        role="listbox"
        aria-labelledby={`${id}-label`}
        hidden={!isOpen}
        // Keeps the focus on the button, which would otherwise close the list before the click
        onMouseDown={(event) => event.preventDefault()}
        className="absolute inset-x-0 top-full z-30 mt-2 max-h-72 overflow-y-auto rounded-2xl border border-stroke-medium bg-app-card p-1.5 shadow-2"
      >
        {options.map((option, index) => (
          <li
            key={option.value}
            id={`${id}-${index}`}
            role="option"
            aria-selected={index === chosen}
            onClick={() => choose(index)}
            onPointerMove={() => setActive(index)}
            className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl px-3 text-base ${
              index === active ? 'bg-app-tinted' : ''
            } ${index === chosen ? 'font-semibold text-accent' : 'text-content-primary'}`}
          >
            {option.label}
            {index === chosen && <Check className="h-5 w-5 shrink-0" aria-hidden="true" />}
          </li>
        ))}
      </ul>
    </div>
  );
}
