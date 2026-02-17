import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Newfoundation Whyte - UI font
const whyte = localFont({
  src: [
    {
      path: "../fonts/NewfoundationWhyte-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../fonts/NewfoundationWhyte-Medium.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../fonts/NewfoundationWhyte-Bold.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-whyte",
  fallback: ["system-ui", "sans-serif"],
});

// ABC Viafont - Display/card font (monospace style)
const viafont = localFont({
  src: "../fonts/ABCViafont-Regular-Trial.otf",
  variable: "--font-viafont",
  fallback: ["monospace"],
});

// TeX Gyre Heros - Bold display font
const texGyreHeros = localFont({
  src: "../fonts/texgyreheros-bold.otf",
  variable: "--font-tex-gyre",
  fallback: ["Helvetica", "Arial", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Newcoin Assembly",
  description: "Compose and manage your AI nodes",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${whyte.variable} ${viafont.variable} ${texGyreHeros.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
