import type { Metadata } from 'next';
import { RULE_SNAPSHOT_DATE, RULE_SNAPSHOT_LABEL } from '@takhti/core';
import './globals.css';
import { SiteHeader } from '@/components/SiteHeader';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://tak-taupe.vercel.app'),
  title: 'Takhti: Local GST and MSME Paperwork Toolkit',
  description:
    'Zero-upload, browser-local, open-source suite of deterministic Indian GST, invoice pre-flight, reconciliation, and MSME utilities.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.svg',
  },
  openGraph: {
    title: 'Takhti: Local GST and MSME Paperwork Toolkit',
    description:
      'Twelve deterministic browser tools for Indian tax registers, GSTR-2B matching, bank audits, and invoice PDFs. Zero uploads.',
    images: [{ url: '/images/og-takhti.jpg', width: 1344, height: 756, alt: 'Takhti writing slate, bamboo kalam, and brass dawaat' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Takhti: Local GST and MSME Paperwork Toolkit',
    description:
      'Check GST files in your browser. Zero uploads, offline-ready, MIT open source.',
    images: ['/images/og-takhti.jpg'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="overflow-x-clip">
      <body className="flex min-h-screen flex-col overflow-x-clip bg-paper text-ink">
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
        <footer className="mt-20 border-t border-brass/30 bg-slate-deep text-slate-ink">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-end sm:justify-between sm:px-6">
            <div className="max-w-xl space-y-3">
              <div className="flex items-center gap-3">
                <img src="/icon.svg" alt="" width={28} height={28} className="rounded-[6px] ring-1 ring-brass/40" />
                <span className="font-display text-xl font-semibold tracking-tight text-slate-ink">
                  Takhti
                </span>
                <span className="text-sm text-brass/90" lang="hi">
                  तख़्ती
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-muted">
                Every file stays inside this browser tab. Checks are deterministic pre-flight aids
                based on rule snapshot{' '}
                <span className="font-mono-data text-slate-ink">{RULE_SNAPSHOT_DATE}</span> (
                {RULE_SNAPSHOT_LABEL}), not legal or tax advice. Confirm live GSTIN status on{' '}
                <a
                  href="https://services.gst.gov.in/services/searchtp"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brass underline decoration-brass/50 underline-offset-2 transition-colors hover:text-slate-ink"
                >
                  gst.gov.in
                </a>
                .
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-5 text-xs text-slate-muted">
              <span>MIT License</span>
              <span>No uploads</span>
              <span>No analytics</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
