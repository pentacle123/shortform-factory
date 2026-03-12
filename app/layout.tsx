import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ShortForm Factory — AI Commerce Video Engine',
  description: 'AI-Powered Short-Form Commerce Video Generation Platform',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
