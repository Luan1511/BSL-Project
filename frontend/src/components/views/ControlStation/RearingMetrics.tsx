import { useLanguage } from '@/components/common/Language';
import type { BatchReport } from '@/lib/rearing';

export const localDateTime = (value: string, locale: string) => new Date(value).toLocaleString(locale, { timeZone: 'Asia/Ho_Chi_Minh' });
export const formatNumber = (value: number, locale: string) => value.toLocaleString(locale, { maximumFractionDigits: 2 });
export const kg = (value: number, locale: string) => `${formatNumber(value, locale)} kg`;
export function ReportNumbers({ report }: { report: BatchReport }) {
  const { t, locale } = useLanguage();
  const { forecast, scale } = report;
  const feeding = scale?.fed_kg != null
    ? `${kg(scale.fed_kg, locale)}${scale.feeding_status === 'partial' ? ` ${t('(dữ liệu một phần)')}` : ''}` : t('Chưa đủ dữ liệu');
  const cumulative = scale?.cumulative_fed_kg != null
    ? `${kg(scale.cumulative_fed_kg, locale)}${scale.cumulative_status === 'partial' ? ` ${t('(dữ liệu một phần)')}` : ''}` : t('Chưa đủ dữ liệu');
  const entries = [
    ['Tuổi sau nở', t('{age} ngày', { age: formatNumber(forecast.age_days, locale) })], ['Giai đoạn theo tuổi', t(forecast.stage)],
    ['Rác nạp trong ngày', feeding], ['Rác nạp lũy kế', cumulative],
  ];
  return <dl className="grid gap-x-4 gap-y-3 rounded-lg bg-surface-highest p-3 sm:grid-cols-2 lg:grid-cols-4">
    {entries.map(([label, value]) => <div key={label}><dt className="text-xs text-muted">{t(label)}</dt><dd className="text-sm font-semibold">{value}</dd></div>)}
  </dl>;
}

export function HarvestWindows({ report }: { report: BatchReport }) {
  const { t, locale } = useLanguage();
  return <div className="overflow-x-auto">
    <h3 className="mb-2 font-semibold">{t("Lịch thu hoạch theo tuổi")}</h3>
    <table className="w-full text-left text-sm">
      <thead><tr className="border-b border-outline"><th className="p-2">{t("Mục tiêu")}</th><th className="p-2">{t("Cửa sổ theo tuổi (UTC+7)")}</th></tr></thead>
      <tbody>{report.forecast.windows.map(window => <tr key={window.goal} className="border-b border-outline/60">
        <th scope="row" className="p-2 font-medium">{t(window.label)}</th>
        <td className="p-2">{t('{start} đến {end}', {
          start: localDateTime(window.baseline_window.start, locale),
          end: localDateTime(window.baseline_window.end, locale),
        })}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

