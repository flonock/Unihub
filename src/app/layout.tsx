import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AeroSpace Workspace",
  description: "Productivity workspace for university studies",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
