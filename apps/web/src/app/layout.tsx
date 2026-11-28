import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'VELVET NOIR — 3D Social Casino',
  description:
    'Closed-loop Midnight Onyx & Gold first-person 3D social casino.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
