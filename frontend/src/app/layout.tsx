import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BSL Waste",
  description: "Smart BSL Waste Management Dashboard",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
