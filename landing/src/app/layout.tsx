import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Impacta+ — Plataforma SaaS para ONGs y Conservación',
  description: 'Referencia visual de los módulos de gestión disponibles en Impacta+.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark scroll-smooth">
      <body className="bg-[#0e0e0e] text-[#e5e2e1] antialiased selection:bg-[#00a8ff]/30 selection:text-[#95ccff]">
        {children}
      </body>
    </html>
  );
}
