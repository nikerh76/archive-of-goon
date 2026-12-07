import type { Metadata } from "next";
import { Rubik_Wet_Paint } from "next/font/google";
import "./globals.css";

const rubikWetPaint = Rubik_Wet_Paint({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-slimy",
});

export const metadata: Metadata = {
  title: "Archive of Goon - Admin & Reader",
  description: "Perpustakaan Manga, Manhwa, dan Manhua Pribadi",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`dark ${rubikWetPaint.variable}`}>
      <head>
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css"
        />
      </head>
      <body className="bg-[#121215] text-[#dcdce0] min-h-screen flex flex-col antialiased selection:bg-[#c93b5b]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}