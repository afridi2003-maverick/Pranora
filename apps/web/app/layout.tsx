import type { Metadata } from 'next';
import './globals.css';
import { SessionProvider } from '../hooks/useSession';
import { UnreadNotificationsProvider } from '../hooks/useUnreadNotifications';
import { ToastProvider } from '../components/ToastProvider';
import { APP_INTRO_SCRIPT } from '../lib/appIntroScript';

export const metadata: Metadata = {
  metadataBase: new URL('https://pranora.com.bd'),
  title: {
    default: 'Pranora · প্রাণোরা — Khamari, Veterinary Care & Pranora Shop Bangladesh',
    template: '%s | Pranora · প্রাণোরা',
  },
  description:
    'বাংলাদেশের খামারি (গরু, ছাগল, হাঁস-মুরগি), পোষা প্রাণীর ভেটেরিনারি চিকিৎসা, অনলাইন ভেট পরামর্শ, টিকা, গ্রুমিং ও পেট শপ—সব এক প্ল্যাটফর্মে।',
  keywords: [
    'Pranora',
    'প্রাণোরা',
    'khamari Bangladesh',
    'livestock vet Bangladesh',
    'poultry vaccine Bangladesh',
    'pet care Bangladesh',
    'vet clinic Dhaka',
    'pet shop Bangladesh',
    'pet food Dhaka',
    'online vet consultation',
  ],
  openGraph: {
    type: 'website',
    siteName: 'Pranora · প্রাণোরা',
    locale: 'bn_BD',
    alternateLocale: ['en_US'],
  },
  // The iPhone does not read the name and full screen setting from the manifest alone
  appleWebApp: { capable: true, title: 'Pranora', statusBarStyle: 'default' },
  twitter: {
    card: 'summary_large_image',
  },
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var saved = localStorage.getItem('pranora-theme');
    var theme = saved === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="bn" data-theme="dark" className="dark" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="dark light" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: APP_INTRO_SCRIPT }} />
      </head>
      <body>
        <SessionProvider>
          <UnreadNotificationsProvider>
            <ToastProvider>{children}</ToastProvider>
          </UnreadNotificationsProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
