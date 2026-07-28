import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PopaPost",
  description: "Create Once, Publish Everywhere — scheduling for non-profits",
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
