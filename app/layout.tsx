import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Universal Video Making Tool",
  description: "Clone any YouTube style, turn a script into a finished video.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
