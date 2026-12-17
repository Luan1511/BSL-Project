// Marks pages whose figures are simulated rather than read from the backend
import { useLanguage } from '@/components/common/Language';
export default function MockBadge() {
  const { t } = useLanguage();
  return (
    <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-status-warning/10 text-status-warning border border-status-warning/30">{t("Dữ liệu mô phỏng")}</span>
  );
}
