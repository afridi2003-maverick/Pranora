'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { BiText } from './BiText';
import {
  PawPrint,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  Siren,
  ArrowUpRight,
} from '@pranora/ui';
import { useSession } from '../hooks/useSession';

export function LanguageHeader() {
  const { locale, setLocale, isBangla } = useLocale();
  // Compare pages without regard to the language in the address
  const pathname = (usePathname() || '/').replace(/^\/(bn|en)(?=\/|$)/, `/${locale}`);
  const router = useRouter();
  const { isAuthenticated, isDemo, user, profile, signOut } = useSession();
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Ignore which language the URL names, so the home header stays the same while switching
  const isHome = /^\/(bn|en)?\/?$/.test(pathname);

  useEffect(() => {
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem('pranora-theme') : null;
    const initial: 'light' | 'dark' = saved === 'light' ? 'light' : 'dark';
    setTheme(initial);
    document.documentElement.setAttribute('data-theme', initial);
    document.documentElement.classList.toggle('dark', initial === 'dark');
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleThemeToggle = () => {
    const next: 'light' | 'dark' = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('pranora-theme', next);
    }
    document.documentElement.setAttribute('data-theme', next);
    document.documentElement.classList.toggle('dark', next === 'dark');
  };

  // Change the address too, so a reload or a shared link opens in the same language.
  // replaceState keeps the page mounted, so a half-filled form is not lost.
  const handleLanguageToggle = () => {
    const next = isBangla ? 'en' : 'bn';
    void setLocale(next);
    const { pathname: path, search, hash } = window.location;
    window.history.replaceState(
      null,
      '',
      path.replace(/^\/(bn|en)(?=\/|$)/, `/${next}`) + search + hash
    );
  };

  const dashboardLink: { href: string; bn: string; en: string; exact?: boolean } = {
    href: `/${locale}/dashboard`,
    bn: 'ড্যাশবোর্ড',
    en: 'Dashboard',
  };
  const dashboardActive = /^\/(bn|en)\/(dashboard|admin|superadmin)(\/|$)/.test(pathname);

  const memberLinks: { href: string; bn: string; en: string; exact?: boolean }[] = [
    { href: `/${locale}`, bn: 'হোম', en: 'Home', exact: true },
    { href: `/${locale}/pets`, bn: 'পোষা প্রাণী', en: 'Pets' },
    { href: `/${locale}/clinics`, bn: 'ক্লিনিক', en: 'Clinics' },
    { href: `/${locale}/services`, bn: 'সেবাসমূহ', en: 'Services' },
    { href: `/${locale}/shop`, bn: 'পেট শপ', en: 'Shop' },
    { href: `/${locale}/adoption`, bn: 'দত্তক', en: 'Adoption' },
    { href: `/${locale}/rescue/report`, bn: 'উদ্ধার', en: 'Rescue' },
    { href: `/${locale}/assistant`, bn: 'AI সহায়ক', en: 'AI Vet' },
  ];

  // Visitors read about the services on the home page; the services themselves need an account
  const visitorLinks: typeof memberLinks = [
    { href: `/${locale}`, bn: 'হোম', en: 'Home', exact: true },
    { href: `/${locale}#all-services`, bn: 'সেবাসমূহ', en: 'Services' },
    { href: `/${locale}#emergency-info`, bn: 'জরুরি তথ্য', en: 'Emergency Info' },
    { href: `/${locale}#faq`, bn: 'প্রশ্নোত্তর', en: 'FAQ' },
  ];
  const navLinks = isAuthenticated ? memberLinks : visitorLinks;

  const extraDrawerLinks = [
    { href: `/${locale}/bookings`, bn: 'আমার বুকিং', en: 'My Bookings' },
    { href: `/${locale}/reminders`, bn: 'রিমাইন্ডার', en: 'Reminders' },
    { href: `/${locale}/vaccination`, bn: 'টিকা ও স্বাস্থ্য', en: 'Vaccines & Health' },
    { href: `/${locale}/verify-email`, bn: 'ইমেইল যাচাই', en: 'Verify Email' },
    { href: `/${locale}/provider/dashboard`, bn: 'প্রোভাইডার পোর্টাল', en: 'Provider Portal' },
  ];

  const handleSignOut = async () => {
    await signOut();
    if (typeof window !== 'undefined') {
      window.location.assign('/');
    } else {
      router.replace('/');
    }
  };

  // Over the hero photo at top of home page, use light-on-dark glass styling regardless of theme
  const overHero = isHome && !scrolled;

  const headerWrapperClass = isHome
    ? `fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
        scrolled ? 'px-3 pt-2' : 'px-5 sm:px-7 pt-5 sm:pt-6'
      }`
    : 'sticky top-0 z-40 border-b border-stroke-subtle bg-app-glass backdrop-blur-md';

  const headerInnerClass = isHome
    ? `max-w-[1280px] mx-auto px-3 sm:px-4 py-2 rounded-full flex items-center justify-between gap-2 transition-all duration-300 ${
        scrolled
          ? 'bg-app-glass backdrop-blur-xl border border-stroke-glass'
          : 'bg-transparent'
      }`
    : 'max-w-[1280px] mx-auto px-4 py-2.5 flex items-center justify-between gap-3';

  return (
    <header className={headerWrapperClass}>
      <div className={headerInnerClass}>
        {/* Left: Brand Logo */}
        <Link
          href={`/${locale}`}
          className="flex min-h-[48px] items-center gap-2.5 shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-full pr-1"
        >
          <span className="w-9 h-9 rounded-full bg-green-600 text-white flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
            <PawPrint className="w-[18px] h-[18px] text-white fill-white" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span
            className={`text-base sm:text-[17px] font-semibold tracking-tight whitespace-nowrap ${
              overHero ? 'text-white' : 'text-content-primary'
            }`}
          >
            <BiText block bn="প্রাণোরা" en="Pranora" />
          </span>
        </Link>

        {/* Center: Glass Pill Navigation. Signed-in visitors have more buttons, so theirs needs a wider screen */}
        <nav
          className={`hidden ${isAuthenticated ? 'xl:flex' : 'lg:flex'} items-center gap-0.5 p-1 rounded-full backdrop-blur-md border transition-colors ${
            overHero
              ? 'bg-black/30 border-white/15'
              : 'bg-app-card/80 border-stroke-subtle'
          }`}
          aria-label="Main navigation"
        >
          {navLinks.map((item) => {
            const active = item.exact ? isHome : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-2.5 xl:px-3 py-1.5 rounded-full text-[12px] xl:text-[13px] font-medium whitespace-nowrap transition-all ${
                  active
                    ? overHero
                      ? 'bg-white text-green-ink font-semibold'
                      : 'bg-btn-primary text-btn-primary-text font-semibold'
                    : overHero
                      ? 'text-white/85 hover:text-white hover:bg-white/10'
                      : 'text-content-secondary hover:text-content-primary hover:bg-app-elevated'
                }`}
              >
                <BiText bn={item.bn} en={item.en} />
              </Link>
            );
          })}
        </nav>

        {/* Right: Compact Icon Controls + Emergency + Auth */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Compact utility pill: Language + Theme + Bell */}
          <div
            className={`hidden sm:flex items-center gap-0.5 p-1 rounded-full backdrop-blur-md border ${
              overHero
                ? 'bg-black/30 border-white/15 text-white'
                : 'bg-app-card/85 border-stroke-subtle text-content-primary'
            }`}
          >
            <button
              type="button"
              onClick={handleLanguageToggle}
              aria-label={isBangla ? 'Switch to English' : 'বাংলায় দেখুন'}
              title={isBangla ? 'Switch to English' : 'বাংলায় দেখুন'}
              className={`h-7 px-2 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                overHero
                  ? 'hover:bg-white/15 text-white'
                  : 'hover:bg-app-elevated text-content-primary'
              }`}
            >
              <BiText bn="EN" en="বাং" />
            </button>

            <button
              type="button"
              onClick={handleThemeToggle}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                overHero
                  ? 'hover:bg-white/15 text-white'
                  : 'hover:bg-app-elevated text-content-primary'
              }`}
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>

            {isAuthenticated && (
              <Link
                href={`/${locale}/notifications`}
                aria-label={isBangla ? 'নোটিফিকেশন' : 'Notifications'}
                title={isBangla ? 'নোটিফিকেশন' : 'Notifications'}
                className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors ${
                  pathname.includes('/notifications')
                    ? 'bg-white text-green-ink'
                    : overHero
                      ? 'hover:bg-white/15 text-white'
                      : 'hover:bg-app-elevated text-content-primary'
                }`}
              >
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          {/* Emergency SOS — always visible on mobile and desktop */}
          <Link
            href={isAuthenticated ? `/${locale}/emergency` : `/${locale}#emergency-info`}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emergency-600 hover:bg-emergency-700 text-white text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <Siren className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span><BiText bn="জরুরি" en="SOS" /></span>
          </Link>

          {/* Login / Account */}
          {isAuthenticated ? (
            <div className="hidden sm:flex items-center gap-1.5">
              {isDemo && (
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                    overHero
                      ? 'bg-amber-400/20 text-amber-100 border border-amber-300/40'
                      : 'bg-warning-soft text-warning border border-warning-line'
                  }`}
                >
                  {isBangla ? 'ডেমো মোড' : 'Demo Mode'}
                </span>
              )}
              {!isDemo && !profile?.email_verified && (
                <Link
                  href={`/${locale}/verify-email`}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    overHero
                      ? 'bg-amber-400/20 text-amber-100 border border-amber-300/40 hover:bg-amber-400/30'
                      : 'bg-warning-soft text-warning hover:opacity-90'
                  }`}
                >
                  ✉️ {isBangla ? 'ইমেইল যাচাই' : 'Verify Email'}
                </Link>
              )}
              <Link
                href={dashboardLink.href}
                aria-current={dashboardActive ? 'page' : undefined}
                className={`hidden md:inline-flex items-center px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  overHero
                    ? 'border-white/30 bg-black/25 text-white hover:bg-white/15 backdrop-blur-md'
                    : 'border-stroke-medium bg-app-card text-content-primary hover:bg-app-elevated'
                }`}
              >
                <BiText bn={dashboardLink.bn} en={dashboardLink.en} />
              </Link>
              <span
                className={`hidden 2xl:inline-block text-xs font-medium max-w-[96px] truncate ${
                  overHero ? 'text-white/85' : 'text-content-secondary'
                }`}
              >
                {profile?.full_name || user?.phone || user?.email || (isBangla ? 'অ্যাকাউন্ট' : 'Account')}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  overHero
                    ? 'bg-white text-green-ink hover:bg-white/90'
                    : 'bg-app-card border border-stroke-medium text-content-primary hover:bg-app-elevated'
                }`}
              >
                <BiText bn="লগআউট" en="Sign Out" />
              </button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5">
              <Link
                href={`/${locale}/login`}
                className={`inline-flex items-center px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  overHero
                    ? 'border-white/30 bg-black/25 text-white hover:bg-white/15 backdrop-blur-md'
                    : 'border-stroke-medium bg-app-card text-content-primary hover:bg-app-elevated'
                }`}
              >
                <BiText bn="লগইন" en="Sign In" />
              </Link>
              <Link
                href={`/${locale}/signup`}
                className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors group ${
                  overHero
                    ? 'bg-white text-green-ink hover:bg-white/90'
                    : 'bg-btn-primary text-btn-primary-text hover:opacity-90'
                }`}
              >
                <span><BiText bn="সাইন আপ" en="Sign Up" /></span>
                <ArrowUpRight className="w-3.5 h-3.5 arrow-nudge" aria-hidden="true" />
              </Link>
            </div>
          )}

          {/* Mobile/Tablet Hamburger Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={isBangla ? 'মেনু খুলুন' : 'Toggle menu'}
            className={`${isAuthenticated ? 'xl:hidden' : 'lg:hidden'} inline-flex items-center justify-center w-12 h-12 rounded-full border backdrop-blur-md transition-colors cursor-pointer ${
              overHero
                ? 'bg-black/35 border-white/20 text-white hover:bg-black/50'
                : 'bg-app-card border-stroke-subtle text-content-primary hover:border-stroke-medium'
            }`}
          >
            {mobileMenuOpen ? (
              <X className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Menu className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Responsive Mobile/Tablet Drawer */}
      {mobileMenuOpen && (
        <div
          className={`${isAuthenticated ? 'xl:hidden' : 'lg:hidden'} mt-2 mx-auto max-w-[1280px] rounded-[20px] border border-stroke-medium bg-app-card p-4 space-y-4 shadow-3`}
        >
          <nav className="grid grid-cols-2 gap-2" aria-label="Mobile navigation">
            {(isAuthenticated ? [dashboardLink, ...navLinks] : navLinks).map((item) => {
              const active = item.exact
                ? isHome
                : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`${item === dashboardLink ? 'md:hidden ' : ''}px-3 py-2.5 rounded-[12px] text-sm font-medium border transition-colors ${
                    active
                      ? 'bg-btn-primary text-btn-primary-text border-transparent font-semibold'
                      : 'border-stroke-subtle text-content-primary hover:bg-app-elevated'
                  }`}
                >
                  <BiText bn={item.bn} en={item.en} />
                </Link>
              );
            })}
          </nav>

          {isAuthenticated && (
            <div className="border-t border-stroke-subtle pt-3 grid grid-cols-2 gap-2">
              {extraDrawerLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="px-3 py-2 rounded-[12px] text-xs font-medium text-content-secondary hover:text-content-primary hover:bg-app-elevated transition-colors"
                >
                  <BiText bn={item.bn} en={item.en} />
                </Link>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stroke-subtle pt-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleLanguageToggle}
                className="px-3 py-1.5 rounded-full border border-stroke-subtle bg-app-elevated text-xs font-semibold text-content-primary cursor-pointer"
              >
                <BiText bn="English" en="বাংলা" />
              </button>
              <button
                type="button"
                onClick={handleThemeToggle}
                className="w-12 h-12 rounded-full border border-stroke-subtle bg-app-elevated inline-flex items-center justify-center text-content-primary cursor-pointer"
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              {isAuthenticated && (
                <Link
                  href={`/${locale}/notifications`}
                  className="w-12 h-12 rounded-full border border-stroke-subtle bg-app-elevated inline-flex items-center justify-center text-content-primary"
                  aria-label={isBangla ? 'নোটিফিকেশন' : 'Notifications'}
                >
                  <Bell className="w-4 h-4" />
                </Link>
              )}
            </div>

            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                {isDemo && (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-warning-soft text-warning border border-warning-line">
                    <BiText bn="ডেমো মোড" en="Demo Mode" />
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-4 py-1.5 rounded-full border border-stroke-medium text-xs font-semibold text-content-primary cursor-pointer"
                >
                  <BiText bn="লগআউট" en="Sign Out" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href={`/${locale}/login`}
                  className="px-3.5 py-1.5 rounded-full border border-stroke-medium bg-app-card text-content-primary text-xs font-semibold"
                >
                  <BiText bn="লগইন" en="Sign In" />
                </Link>
                <Link
                  href={`/${locale}/signup`}
                  className="px-3.5 py-1.5 rounded-full bg-btn-primary text-btn-primary-text text-xs font-semibold"
                >
                  <BiText bn="সাইন আপ" en="Sign Up" />
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
