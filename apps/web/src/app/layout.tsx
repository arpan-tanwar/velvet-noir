import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono, Playfair_Display } from 'next/font/google';
import './globals.css';

const sans = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
const serif = Playfair_Display({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-playfair',
});
const mono = JetBrains_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-jetbrains' });

const DESCRIPTION =
  'An 18+ virtual social casino: walk a first-person noir floor, play nine casino games, take in the jazz. Play chips only, no cash value.';

export const metadata: Metadata = {
  title: 'Velvet Noir — 3D Social Casino',
  description: DESCRIPTION,
  applicationName: 'Velvet Noir',
  openGraph: { title: 'Velvet Noir — 3D Social Casino', description: DESCRIPTION, type: 'website' },
};

export const viewport: Viewport = {
  themeColor: '#07070a',
  colorScheme: 'dark',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
