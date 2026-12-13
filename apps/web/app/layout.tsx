import type { Metadata } from 'next';
import './globals.css';
import { SessionProvider } from '../hooks/useSession';
import { ToastProvider } from '../components/ToastProvider';

export const metadata: Metadata = {
  title: 'Pranora · প্রাণোরা',
  description: 'আপনার পোষা প্রাণীর সম্পূর্ণ যত্ন, এক জায়গায়।',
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
      </head>
      <body>
        <SessionProvider>
          <ToastProvider>{children as any}</ToastProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
