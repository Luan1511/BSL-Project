import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LanguageProvider } from "@/components/common/Language";
import { languageCookie, resolveLanguage } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "BSL Waste",
  description: "Smart BSL Waste Management Dashboard",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const language = resolveLanguage((await cookies()).get(languageCookie)?.value);
  return (
    <html lang={language}>
      <body>
        <LanguageProvider initialLanguage={language}>{children}</LanguageProvider>
      </body>
    </html>
  );
}
