import type { Metadata } from 'next';
import { IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from 'next/font/google';
import { ViewTransitions } from 'next-view-transitions';
import 'katex/dist/katex.min.css';
import './globals.css';
import { AppProvider } from '@/context/AppContext';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { IdeologyQuizModal } from '@/components/IdeologyQuizModal';
import { CompareFloatingBar } from '@/components/CompareFloatingBar';
import { SITE_URL } from '@/lib/siteConfig';
import { getServerSnapshot } from '@/lib/snapshotServer';
import { ToastNotification } from '@/components/ToastNotification';

const sourceSerif = Source_Serif_4({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-serif',
  display: 'swap',
});

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  icons: {
    icon: '/logo.png',
    apple: '/logo.png',
  },
  title: {
    default: 'Congresso em Números — Transparência e Avaliação Isenta',
    template: '%s — Congresso em Números',
  },
  description:
    'Portal independente de jornalismo de dados e transparência pública: avalie todos os 513 deputados federais e 81 senadores separando mérito técnico de ideologia.',
  keywords: [
    'Congresso Nacional',
    'ranking deputados federais',
    'ranking senadores',
    'transparência pública',
    'CEAP',
    'CEAPS',
    'emendas parlamentares',
    'match ideológico',
  ],
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    url: SITE_URL,
    siteName: 'Congresso em Números',
    title: 'Congresso em Números — Transparência e Avaliação Isenta',
    description:
      'Avaliação auditável dos 513 deputados federais e 81 senadores com Nota Objetiva fixa (0–10) separada matematicamente do Match Ideológico (0–100%).',
    images: [
      {
        url: '/logo.png',
        width: 512,
        height: 470,
        alt: 'Congresso em Números — Portal independente de jornalismo de dados',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Congresso em Números — Transparência e Avaliação Isenta',
    description:
      'Avalie os 513 deputados federais e 81 senadores separando mérito técnico (0–10) de alinhamento ideológico (0–100%).',
    images: ['/logo.png'],
  },
  robots: {
    index: true,
    follow: true,
  },
};

const themeInitScript = `
(function() {
  try {
    var saved = window.localStorage.getItem('congresso_em_numeros_theme_v1');
    if (saved === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const snapshot = getServerSnapshot();
  return (
    <ViewTransitions>
      <html
        lang="pt-BR"
        suppressHydrationWarning
        className={`${sourceSerif.variable} ${ibmPlexSans.variable} ${ibmPlexMono.variable}`}
      >
        <head>
          <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        </head>
        <body className="flex min-h-screen flex-col overflow-x-clip bg-[#F4F1EA] text-[#1B2430] antialiased dark:bg-[#0E151D] dark:text-[#E8EDF2]">
          <a
            href="#conteudo-principal"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded focus:bg-[#1A6B70] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
          >
            Pular para o conteúdo principal
          </a>
          <AppProvider
            initialMeta={snapshot?.meta ?? null}
            initialUpdatedAt={snapshot?.updatedAt ?? null}
          >
            <Header />
            <main
              id="conteudo-principal"
              className="mx-auto w-full max-w-7xl min-w-0 flex-1 px-4 pt-10 pb-8 sm:px-6 lg:px-8"
            >
              {children}
            </main>
            <Footer />
            <IdeologyQuizModal />
            <CompareFloatingBar />
            <ToastNotification />
          </AppProvider>
        </body>
      </html>
    </ViewTransitions>
  );
}
