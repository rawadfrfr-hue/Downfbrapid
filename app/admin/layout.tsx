import type { Metadata, Viewport } from 'next';
import '../globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0F172A',
};

export const metadata: Metadata = {
  title: {
    default: 'Save Vibe Admin',
    template: '%s · Save Vibe Admin',
  },
  description: 'Save Vibe multi-language, SEO, and downloader operations console.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body
        style={{ fontFamily: 'var(--font-admin-sans), system-ui, sans-serif' }}
        className="antialiased bg-[#F8FAFC] text-slate-900"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
