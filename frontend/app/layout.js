import './globals.css';

export const metadata = {
  title: 'Builder Index — ERC-8021 on Base',
  description: 'Real-time indexer and visual explorer of ERC-8021 builder codes on Base. See who\'s building, how active they are, and explore the ecosystem.',
  openGraph: {
    title: 'Builder Index — ERC-8021 on Base',
    description: 'Real-time indexer and visual explorer of ERC-8021 builder codes on Base.',
    url: 'https://builders.darksol.net',
    siteName: 'Builder Index',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Builder Index — ERC-8021 on Base',
    description: 'Real-time indexer and visual explorer of ERC-8021 builder codes on Base.',
    creator: '@Darks0l_',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
