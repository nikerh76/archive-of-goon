// File: app/layout.tsx
import type { Metadata } from "next";
import { Cinzel_Decorative } from "next/font/google";
import "./globals.css";

const display = Cinzel_Decorative({
  weight: ["400", "700", "900"],
  subsets: ["latin"],
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "Archive of Alexandria - Perpustakaan Digital",
  description:
    "Perpustakaan Manga, Manhwa, dan Manhua pribadi, terinspirasi Perpustakaan Alexandria dan Rumah Kebijaksanaan Baghdad",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`dark ${display.variable}`}>
      <head>
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css"
        />
      </head>
      <body className="text-[#e8dcc0] min-h-screen flex flex-col antialiased selection:bg-[#d4af37]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
