import type { ReactNode } from "react";
import { GeistSans } from "geist/font/sans";
import "./globals.css";
import "./explorer/explorer.css";
import "./board/board.css";

export const metadata = {
  title: "BG Stats · Board game dashboard",
  description: "Explore your tabletop play history privately.",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={GeistSans.className}>
      <body>{children}</body>
    </html>
  );
}
