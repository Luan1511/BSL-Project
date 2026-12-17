import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { cookies } from "next/headers";
import { LanguageProvider } from "@/components/common/Language";
import { languageCookie, resolveLanguage } from "@/lib/i18n";
import "./globals.css";

// Typeface drawn for Vietnamese diacritics; self-hosted by next/font at build time
const sans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam",
  display: "swap",
});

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
    <html lang={language} className={sans.variable}>
      <body>
        <LanguageProvider initialLanguage={language}>{children}</LanguageProvider>
      </body>
    </html>
  );
}
