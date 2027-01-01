'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { isPublicPath } from '@pranora/api';
import { useLocale, type Locale } from '@pranora/i18n';
import {
  Bell,
  BottomNav,
  House,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Megaphone,
  Siren,
  Stethoscope,
  User,
  UserPlus,
} from '@pranora/ui';
import { ChatButton, chatButtonSpace } from './ChatButton';
import { LanguageHeader } from './LanguageHeader';
import { UnreadBadge } from './UnreadBadge';
import type { SiteMenu } from './siteMenu';
import {
  AdminFrame,
  ConsumerFrame,
  DashboardSwitcher,
  isConsumerPage,
  isDashboardPage,
  MemberFrame,
  UnreadNotice,
  useIsAdminFrame,
  useIsOwnerFrame,
  useWorkRoleFor,
  WorkFrame,
  WorkPageGate,
  workRolesForPage,
} from './dashboard';
import { AddPhoneCard } from '../features/auth/AddPhoneCard';
import { useActiveSection } from '../hooks/useActiveSection';
import { useDashboardAccess } from '../hooks/useDashboardAccess';
import { useSession } from '../hooks/useSession';
import { featureForPath, useAppSettings } from '../hooks/useAppSettings';
import { loginHref } from '../lib/auth-redirect';
import { ROLES_PATH, canUseAssistant, rolesForWorkPage } from '../lib/dashboardRoles';

/** Home page sections with a button in the phone bottom bar */
const BAR_SECTIONS = ['all-services'] as const;

/** Dashboards with their own page layout; the others get the role switcher from DashboardShell. */
const STANDALONE_DASHBOARDS = {
  '/provider/dashboard': 'provider',
  '/shelter/dashboard': 'shelter',
} as const;

function isPublicAuthPath(pathname: string): boolean {
  return (
    pathname.endsWith('/login') ||
    pathname.includes('/login/') ||
    pathname.endsWith('/staff-login') ||
    pathname.endsWith('/signup') ||
    pathname.includes('/signup/') ||
    pathname.endsWith('/forgot-password') ||
    pathname.includes('/forgot-password/')
  );
}

function ClosedNotice({ title, text, homeHref }: { title: string; text: string; homeHref?: string }) {
  const { t, locale } = useLocale();
  return (
    <main
      lang={locale}
      className="min-h-screen bg-app-bg text-content-primary flex items-center justify-center p-6"
    >
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-base text-content-secondary">{text}</p>
        {homeHref && (
          <Link
            href={homeHref}
            className="inline-flex min-h-[48px] items-center px-5 font-semibold text-accent underline"
          >
            {t('common:closed.home')}
          </Link>
        )}
        <p>
          <Link
            href={`/${locale}/emergency`}
            className="inline-flex min-h-[48px] items-center px-5 font-semibold text-danger underline"
          >
            {t('common:closed.emergency')}
          </Link>
        </p>
      </div>
    </main>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, locale, setLocale, isBangla } = useLocale();
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { isLoading, isAuthenticated, isAdmin, signOut } = useSession();
  const { status: accessStatus, access } = useDashboardAccess();
  const settings = useAppSettings(pathname);
  const path = pathname.replace(/^\/(bn|en)(?=\/|$)/, '').replace(/\/$/, '') || '/';
  const isOwnerFrame = useIsOwnerFrame(path);
  const heldWorkRole = useWorkRoleFor(path);
  const isAdminFrame = useIsAdminFrame(path);
  const workRole = isOwnerFrame || isAdminFrame ? null : heldWorkRole;
  const activeSection = useActiveSection(BAR_SECTIONS, path === '/');

  // The address decides the language, also after the browser's back and forward buttons
  const addressLocale = /^\/(bn|en)(?=\/|$)/.exec(pathname)?.[1] as Locale | undefined;
  useEffect(() => {
    if (addressLocale && addressLocale !== locale) void setLocale(addressLocale);
    // Only when the address changes: the language button updates both together
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const isAuthPage = isPublicAuthPath(pathname);
  // Services need an account; home, sign-in and legal pages are open to everyone
  const requiresAuth = !isPublicPath(pathname);

  // After signing out, the page just left is not remembered: the next account may have another role
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (isLoading) return;
    if (isAuthenticated) wasSignedIn.current = true;
    else if (!requiresAuth) wasSignedIn.current = false;
    else {
      const next = wasSignedIn.current ? undefined : pathname + window.location.search;
      router.replace(loginHref(locale, next));
    }
  }, [isLoading, isAuthenticated, requiresAuth, pathname, locale, router]);

  // Admins keep full access, and sign-in stays open so they can get back in
  const feature = featureForPath(path);
  const maintenance = settings.maintenance_mode;
  const isOpenPath =
    path === '/login' ||
    path === '/staff-login' ||
    path.startsWith('/admin') ||
    path.startsWith('/superadmin') ||
    path.startsWith('/emergency');
  if (!isAdmin && !isOpenPath) {
    if (maintenance.enabled) {
      return (
        <ClosedNotice
          title={t('common:closed.maintenanceTitle')}
          text={isBangla ? maintenance.message_bn : maintenance.message_en}
        />
      );
    }
    if (feature && !settings.feature_flags[feature]) {
      return (
        <ClosedNotice
          title={t('common:closed.featureTitle')}
          text={t(
            feature === 'ai_vet' && !canUseAssistant(access)
              ? 'common:closed.notForWork'
              : 'common:closed.featureText'
          )}
          homeHref={`/${locale}`}
        />
      );
    }
  }

  if (requiresAuth) {
    // Whether the AI is open depends on the person's roles
    if (isLoading || (feature === 'ai_vet' && accessStatus === 'loading')) {
      return (
        <div
          lang={locale}
          className="min-h-screen w-full bg-app-bg text-content-primary flex items-center justify-center p-6"
        >
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 rounded-full border-2 border-accent border-t-transparent animate-spin" />
            <p className="text-sm text-content-secondary">
              {isBangla ? 'নিরাপদ সেশন যাচাই করা হচ্ছে...' : 'Checking authentication...'}
            </p>
          </div>
        </div>
      );
    }

    if (!isAuthenticated) {
      return (
        <div
          lang={locale}
          className="min-h-screen w-full bg-app-bg text-content-primary flex items-center justify-center p-6"
        >
          <p className="text-sm text-content-secondary">
            {isBangla ? 'লগইন পাতায় নিয়ে যাওয়া হচ্ছে...' : 'Redirecting to sign in...'}
          </p>
        </div>
      );
    }
  }

  // On auth pages (login / signup / forgot-password), keep screen clean with zero nav leakage.
  // Also just after signing in: another layout would restart the page and lose the chosen roles.
  if (isAuthPage) {
    return (
      <div lang={locale} className="min-h-screen w-full bg-app-bg text-content-primary">
        {children}
      </div>
    );
  }

  const menu: SiteMenu =
    path === '/'
      ? 'landing'
      : isOwnerFrame || isAdminFrame || isDashboardPage(path, workRole)
        ? 'dashboard'
        : 'site';

  const getActiveId = () => {
    if (path === '/notifications') return 'notifications';
    if (activeSection) return 'services';
    if (
      workRole ||
      isOwnerFrame ||
      isAdminFrame ||
      isConsumerPage(path) ||
      /^\/(dashboard|admin|superadmin)(\/|$)/.test(path)
    ) {
      return 'mine';
    }
    if (pathname.includes('/clinics') || pathname.includes('/map')) return 'clinics';
    if (
      pathname.includes('/services') ||
      pathname.includes('/shop') ||
      pathname.includes('/training') ||
      pathname.includes('/sitting') ||
      pathname.includes('/pet-taxi')
    ) {
      return 'services';
    }
    return 'home';
  };

  const home = {
    id: 'home',
    label: isBangla ? 'হোম' : 'Home',
    icon: <House className="h-6 w-6" aria-hidden="true" />,
  };
  const services = {
    id: 'services',
    label: isBangla ? 'সেবা' : 'Services',
    icon: <LayoutGrid className="h-6 w-6" aria-hidden="true" />,
  };
  const mine = {
    id: 'mine',
    label: t('dash-core:openDashboard'),
    icon: <LayoutDashboard className="h-6 w-6" aria-hidden="true" />,
  };
  const visitorItems = [
    home,
    services,
    {
      id: 'login',
      label: isBangla ? 'লগইন' : 'Sign In',
      icon: <User className="h-6 w-6" aria-hidden="true" />,
    },
    {
      id: 'signup',
      label: isBangla ? 'সাইন আপ' : 'Sign Up',
      icon: <UserPlus className="h-6 w-6" aria-hidden="true" />,
    },
  ];
  // Empty places, so the bar does not show the wrong buttons before the session is known
  const waitingItems = [
    home,
    services,
    ...['wait-1', 'wait-2'].map((id) => ({
      id,
      label: '\u00a0',
      icon: <span className="block h-6 w-6" />,
    })),
  ];
  const landingMemberItems = [
    home,
    services,
    mine,
    {
      id: 'logout',
      label: isBangla ? 'লগআউট' : 'Sign Out',
      icon: <LogOut className="h-6 w-6" aria-hidden="true" />,
    },
  ];
  const dashboardItems = [
    mine,
    {
      id: 'notifications',
      label: t('dash-consumer:links.notifications'),
      icon: (
        <span className="relative block">
          <Bell className="h-6 w-6" aria-hidden="true" />
          <UnreadBadge />
        </span>
      ),
    },
  ];
  const memberItems = [
    home,
    mine,
    {
      id: 'clinics',
      label: isBangla ? 'ক্লিনিক' : 'Clinics',
      icon: <Stethoscope className="h-6 w-6" aria-hidden="true" />,
    },
    services,
  ];
  const barItems = isLoading
    ? waitingItems
    : !isAuthenticated
      ? visitorItems
      : menu === 'landing'
        ? landingMemberItems
        : menu === 'dashboard'
          ? dashboardItems
          : memberItems;
  // On the landing page these open its own sections, before and after sign-in
  const opensPages = isAuthenticated && menu !== 'landing';

  const standaloneDashboard = workRole
    ? null
    : (STANDALONE_DASHBOARDS[path as keyof typeof STANDALONE_DASHBOARDS] ?? null);

  const page = (
    <>
      {standaloneDashboard && (
        <div className="mx-auto max-w-6xl space-y-4 px-4 pt-4 empty:hidden">
          <div className="empty:hidden sm:max-w-xs">
            <DashboardSwitcher current={standaloneDashboard} />
          </div>
          {/* These two have no menu, where the others have these links */}
          <div className="flex flex-wrap gap-x-6">
            <Link
              href={`/${locale}${ROLES_PATH}`}
              className="inline-flex min-h-[48px] items-center gap-2 text-base font-semibold text-accent underline-offset-4 hover:underline"
            >
              <UserPlus className="h-5 w-5" aria-hidden="true" />
              {t('dash-core:requests.menuLabel')}
            </Link>
            <Link
              href={`/${locale}/rescue/report`}
              className="inline-flex min-h-[48px] items-center gap-2 text-base font-semibold text-accent underline-offset-4 hover:underline"
            >
              <Megaphone className="h-5 w-5" aria-hidden="true" />
              {t('dash-consumer:quick.rescue')}
            </Link>
          </div>
          <AddPhoneCard />
          <UnreadNotice />
        </div>
      )}
      {isConsumerPage(path) ? (
        <MemberFrame path={path}>{children}</MemberFrame>
      ) : isAdminFrame ? (
        <AdminFrame>{children}</AdminFrame>
      ) : isOwnerFrame ? (
        // WorkFrame gives the pages it can hold their main element, the others have their own
        <ConsumerFrame pageHasMain={!workRolesForPage(path).length}>{children}</ConsumerFrame>
      ) : workRolesForPage(path).length ? (
        <WorkFrame path={path} role={workRole}>
          {children}
        </WorkFrame>
      ) : (
        children
      )}
    </>
  );
  const pageRoles = rolesForWorkPage(path);
  const hasChat = accessStatus !== 'loading' && (isAdmin || settings.feature_flags.ai_vet);

  const handleNavChange = (id: string) => {
    if (id.startsWith('wait-')) return;
    if (id === 'home') router.push(`/${locale}`);
    else if (id === 'mine') router.push(`/${locale}/dashboard`);
    else if (id === 'clinics') router.push(`/${locale}/clinics`);
    else if (id === 'services') router.push(opensPages ? `/${locale}/services` : `/${locale}#all-services`);
    else if (id === 'logout') void signOut().then(() => window.location.assign(`/${locale}`));
    else router.push(`/${locale}/${id}`);
  };

  return (
    <div
      lang={locale}
      className="min-h-screen w-full overflow-x-clip flex flex-col bg-app-bg text-content-primary"
    >
      <LanguageHeader menu={menu} />
      <div className={`flex-1 min-w-0 w-full ${hasChat ? chatButtonSpace(path) : 'pb-24 md:pb-8'}`}>
        {pageRoles ? <WorkPageGate roles={pageRoles}>{page}</WorkPageGate> : page}
      </div>
      {hasChat && <ChatButton path={path} />}
      <div className="fixed bottom-0 inset-x-0 z-40 md:hidden">
        <BottomNav
          items={barItems}
          activeId={getActiveId()}
          onChange={handleNavChange}
          onFabClick={() => router.push(opensPages ? `/${locale}/emergency` : `/${locale}#emergency-info`)}
          fabLabel={isBangla ? 'জরুরি সেবা' : 'Emergency Help'}
          fabIcon={<Siren className="h-7 w-7" aria-hidden="true" />}
        />
      </div>
    </div>
  );
}
