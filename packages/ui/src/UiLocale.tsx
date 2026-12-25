import { createContext, useContext } from 'react';

const UiLocaleContext = createContext<'bn' | 'en'>('bn');

/** Language of the few words these components bring themselves, such as "Close". */
export const UiLocaleProvider = UiLocaleContext.Provider;

/** Picks the Bangla or the English word for the language around the component. */
export function useUiText(): (bn: string, en: string) => string {
  const locale = useContext(UiLocaleContext);
  return (bn, en) => (locale === 'bn' ? bn : en);
}
