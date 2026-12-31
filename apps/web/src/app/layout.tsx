import type { Metadata } from 'next';
import { RULE_SNAPSHOT_DATE, RULE_SNAPSHOT_LABEL } from '@takhti/core';
import './globals.css';
import { SiteHeader } from '@/components/SiteHeader';

export const metadata: Metadata = {
  title: 'Takhti — Local GST & MSME Paperwork Toolkit',
  description:
    'Zero-upload, browser-local, open-source suite of deterministic Indian GST, invoice pre-flight, reconciliation & MSME utilities.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.svg',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-paper text-ink">
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
        <footer className="mt-12 border-t border-rule bg-surface/60">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-ink-secondary sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="max-w-3xl leading-relaxed">
              <strong>Disclaimer:</strong> Takhti runs 100% locally in your browser — files never
              leave this device. Checks are deterministic pre-flight aids based on rule snapshot{' '}
              <span className="font-mono-data">{RULE_SNAPSHOT_DATE}</span> ({RULE_SNAPSHOT_LABEL}),
              not legal, tax, or CA advice. Always verify live GSTIN status on{' '}
              <a
                href="https://services.gst.gov.in/services/searchtp"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-rule hover:text-ink"
              >
                gst.gov.in
              </a>
              .
            </p>
            <div className="shrink-0 font-mono-data text-[11px] text-ink-muted">
              MIT Open Source · 0 Analytics
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
