import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { Cooperative } from '@/data/cooperative';
import { languageCookie, resolveLanguage, translate } from '@/lib/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const language = resolveLanguage((await cookies()).get(languageCookie)?.value);
  const cooperative = translate(language, Cooperative.name);
  return {
    title: `${translate(language, 'Giới thiệu')} | ${cooperative}`,
    description: translate(language, '{cooperative} phát triển giải pháp xử lý rác hữu cơ tại nguồn bằng ấu trùng BSF và IoT.', { cooperative }),
  };
}

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
