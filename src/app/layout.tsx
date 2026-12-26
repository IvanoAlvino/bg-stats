import type { Viewport } from "next";
import type { ReactNode } from "react";
import { GeistSans } from "geist/font/sans";
import "./globals.css";
import "./explorer/explorer.css";
import "./board/board.css";
import "./analytics/style.css";
import "./activity/style.css";
import "./collection/style.css";
import "./ui/ui.css";
import "./mobile.css";

export const metadata = {
  title: "Game Night Atlas · Board game dashboard",
  description: "Explore your tabletop play history privately.",
  // An iPhone uses these when the app opens from the home screen.
  appleWebApp: { capable: true, title: "Atlas", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};
// The page also uses the area below the bars of the phone. The CSS keeps the
// controls out of it.
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#0c101c",
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={GeistSans.className}>
      <body>{children}</body>
    </html>
  );
}
