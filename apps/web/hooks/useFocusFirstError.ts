'use client';

import { useEffect, useRef } from 'react';

/**
 * Moves focus to the first wrong field of a form. `errors` must be a new value after each failed
 * submit, and must not change while the person is typing. A group of fields is marked with
 * `data-invalid` and `tabIndex={-1}`.
 */
export function useFocusFirstError<T extends HTMLElement>(errors: unknown) {
  const formRef = useRef<T>(null);
  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')
      ?.focus();
  }, [errors]);
  return formRef;
}
