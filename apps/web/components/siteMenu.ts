export interface SiteLink {
  href: string;
  bn: string;
  en: string;
  /** The home link, which is current only at the top of the landing page. */
  exact?: boolean;
  /** Landing page section this link belongs to. */
  section?: string;
}

/**
 * Which links the header and the phone bottom bar show:
 * - landing: the sections of the landing page, the same for visitors and signed-in people
 * - dashboard: the services, beside the sidebar with the person's own pages. Admin pages have none
 * - site: the public pages, for moving between them
 */
export type SiteMenu = 'landing' | 'dashboard' | 'site';

/** Landing page sections with a menu link, in the order of the page, so the highlight moves one way. */
export const LANDING_SECTIONS = ['emergency-info', 'all-services', 'faq', 'get-app'] as const;

export function landingLinks(locale: string): SiteLink[] {
  return [
    { href: `/${locale}`, bn: 'হোম', en: 'Home', exact: true },
    { href: `/${locale}#emergency-info`, bn: 'জরুরি তথ্য', en: 'Emergency Info', section: 'emergency-info' },
    { href: `/${locale}#all-services`, bn: 'সেবাসমূহ', en: 'Services', section: 'all-services' },
    { href: `/${locale}#faq`, bn: 'প্রশ্নোত্তর', en: 'FAQ', section: 'faq' },
    { href: `/${locale}#get-app`, bn: 'অ্যাপ', en: 'Get the app', section: 'get-app' },
  ];
}

/**
 * The services need an account, so only signed-in people get links to them.
 * The AI chat is not here: its floating button is on these pages already.
 */
export function serviceLinks(locale: string): SiteLink[] {
  return [
    { href: `/${locale}`, bn: 'হোম', en: 'Home', exact: true },
    { href: `/${locale}/clinics`, bn: 'ক্লিনিক', en: 'Clinics' },
    { href: `/${locale}/services`, bn: 'সেবাসমূহ', en: 'Services' },
    { href: `/${locale}/shop`, bn: 'পেট শপ', en: 'Shop' },
    { href: `/${locale}/adoption`, bn: 'দত্তক', en: 'Adoption' },
    { href: `/${locale}/map?service=shelter`, bn: 'শেল্টার', en: 'Shelters' },
    { href: `/${locale}/rescue/report`, bn: 'উদ্ধার', en: 'Rescue' },
  ];
}

/** The logo leads home already, and the narrower dashboards need the space. */
export const dashboardLinks = (locale: string): SiteLink[] =>
  serviceLinks(locale).filter((link) => !link.exact);
