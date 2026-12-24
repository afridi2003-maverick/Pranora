import React from 'react';

export function CheckField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-3 min-h-[48px] text-content-primary cursor-pointer">
      <input
        type="checkbox"
        className="w-5 h-5 accent-green-600"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}
