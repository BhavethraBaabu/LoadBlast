import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LoadBlast",
  description: "Browser-based load testing, in real time.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
