'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { ArrowRight, Maximize2, Move3d, X, BadgeCheck, Cpu, Leaf, Mail, MapPin, Phone, Recycle, Sprout, Wind } from 'lucide-react';
import { Cooperative, Product, UsageNotes, WarrantyPolicy } from '@/data/cooperative';
import { LanguageSwitch, useLanguage } from '@/components/common/Language';
import { MODEL_GROUPS } from '@/components/common/modelGroups';
import { loadBinModel } from '@/components/common/modelAsset';

const MODEL_POSTER = '/about/bsf-machine-render.png';
const ModelViewer = dynamic(() => import('@/components/common/ModelViewer'), {
  ssr: false,
  loading: () => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={MODEL_POSTER} alt="" className="h-full w-full object-contain" />
  ),
});

function MachineModel({ alt }: { alt: string }) {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [expanded]);

  const toggleGroup = (id: string) => setHidden((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const viewSwitch = (
    <div className="inline-flex h-9 items-center rounded-lg bg-surface-highest/80 p-0.5 text-[13px] font-medium" role="group" aria-label={t('Chế độ xem')}>
      {[{ value: false, label: t('Lắp ráp') }, { value: true, label: t('Tách rời') }].map((option) => (
        <button key={option.label} type="button" aria-pressed={exploded === option.value} onClick={() => setExploded(option.value)}
          className={`h-8 rounded-md px-3 transition-colors ${exploded === option.value ? 'bg-surface text-on-surface shadow-sm' : 'text-muted hover:text-on-surface'}`}>
          {option.label}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <div className="card relative !p-0 overflow-hidden">
        {expanded
          ? <div className="h-[340px] w-full md:h-[380px]" />
          : <ModelViewer load={loadBinModel} poster={MODEL_POSTER} alt={alt} className="h-[340px] w-full md:h-[380px]" exploded={exploded} />}
        <div className="absolute left-3 top-3">{viewSwitch}</div>
        <button type="button" className="icon-btn absolute right-3 top-3 border border-outline bg-surface/90" onClick={() => setExpanded(true)}
          aria-label={t('Phóng to mô hình 3D')} title={t('Phóng to mô hình 3D')}>
          <Maximize2 size={16} />
        </button>
        <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-medium text-muted">
          <Move3d size={13} /> {t('Kéo để xoay mô hình')}
        </span>
      </div>

      {expanded && (
        <div role="dialog" aria-modal="true" aria-label={alt} className="fixed inset-0 z-[2000] flex flex-col bg-bg">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline bg-surface px-4 py-3 md:px-6">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-on-surface">{alt}</p>
              <p className="text-xs text-muted">{t('Kéo để xoay, cuộn để phóng to')}</p>
            </div>
            <div className="flex items-center gap-2">
              {viewSwitch}
              <button type="button" className="icon-btn" onClick={() => setExpanded(false)} aria-label={t('Đóng')} autoFocus>
                <X size={18} />
              </button>
            </div>
          </div>
          <div className="relative min-h-0 flex-1">
            <ModelViewer load={loadBinModel} poster={MODEL_POSTER} alt={alt} className="h-full w-full" turnSeconds={80} exploded={exploded} hiddenGroups={hidden} />
            <div className="absolute bottom-4 left-4 right-4 flex flex-wrap gap-2 md:right-auto md:max-w-[560px]" role="group" aria-label={t('Bộ phận')}>
              {MODEL_GROUPS.map((group) => {
                const shown = !hidden.has(group.id);
                return (
                  <button key={group.id} type="button" aria-pressed={shown} onClick={() => toggleGroup(group.id)}
                    className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors ${shown ? 'border-outline bg-surface text-on-surface' : 'border-dashed border-outline-strong bg-surface/60 text-subtle'}`}>
                    <span className="h-2.5 w-2.5 rounded-full border border-black/10" style={{ background: shown ? group.color : 'transparent' }} />
                    {t(group.label)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const PILLARS = [
  { icon: Recycle, title: 'Xử lý tại nguồn', text: 'Rác hữu cơ được chuyển hóa ngay nơi phát sinh, giảm khối lượng phải thu gom và chôn lấp.' },
  { icon: Sprout, title: 'Tuần hoàn tài nguyên', text: 'Rác thải trở thành sinh khối ấu trùng và phân bón sinh học quay lại phục vụ nông nghiệp.' },
  { icon: Cpu, title: 'Giám sát thông minh', text: 'Cảm biến khí và cân gửi số liệu về dashboard. Camera gửi ảnh để theo dõi thùng từ xa.' },
  { icon: Leaf, title: 'Minh bạch ESG', text: 'Xem chỉ số CO₂e và báo cáo ESG từ dữ liệu mô phỏng.' },
];

export default function AboutPage() {
  const { t, locale } = useLanguage();
  const steps = [
    { title: 'Nạp rác hữu cơ', text: t('Mỗi ngày nạp rác hữu cơ mềm (thức ăn thừa, rau củ quả), công suất {min} – {max} kg/ngày.', { min: Product.dailyKgMin.toLocaleString(locale), max: Product.dailyKgMax.toLocaleString(locale) }) },
    { title: 'Ấu trùng chuyển hóa', text: t('Ấu trùng BSF 5 – 7 ngày tuổi do HTX ương sẵn cùng vi sinh xử lý rác; quạt thông gió và than hoạt tính giảm mùi.') },
    { title: 'Thu hoạch', text: t('Chọn mốc thu hoạch theo mục tiêu và tuổi sâu. Xác nhận tình trạng thực tế trước khi thu.') },
    { title: 'Theo dõi & báo cáo', text: t('Dashboard hiển thị khối lượng, khí thải, ảnh khoang chứa và nhật ký từng lứa.') },
  ];
  const services = [
    { title: 'Doanh nghiệp (B2B) – Thuê bao dịch vụ', points: [0, 1, 3].map(index => t(WarrantyPolicy.b2b.points[index])) },
    { title: 'Hộ gia đình (B2C) – Mua thiết bị', points: WarrantyPolicy.b2c.items.map(item => t('{group}: bảo hành {period}.', { group: t(item.group), period: t(item.period).toLocaleLowerCase(locale) })) },
    { title: 'Vật tư & sinh khối giống', points: [t('Combo vật tư thay nhanh (cảm biến MQ-4, cụm than hoạt tính) dạng rút – cắm.'), t('Cung cấp định kỳ sinh khối ấu trùng ương sẵn 5 – 7 ngày tuổi theo lịch bảo dưỡng.')] },
  ];
  return (
    <div className="min-h-screen bg-bg text-on-surface">
      {/* Top bar */}
      <header className="sticky top-0 z-10 bg-surface/90 backdrop-blur border-b border-outline">
        <div className="max-w-[1100px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/about" className="flex items-center gap-3">
            <div className="w-9 h-9 bg-primary text-on-primary rounded-lg flex items-center justify-center">
              <Sprout size={20} strokeWidth={2.2} />
            </div>
            <span className="font-semibold text-sm hidden sm:block">Smart BSFL</span>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitch />
            <Link href="/" className="btn btn-primary">{t("Vào Dashboard")} <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-[1100px] mx-auto px-4 md:px-6">
        {/* Hero */}
        <section className="grid md:grid-cols-[1.1fr_1fr] gap-8 items-center py-12 md:py-16">
          <div className="flex flex-col gap-5">
            <span className="w-fit px-3 py-1 rounded-full text-xs font-semibold bg-primary-soft text-primary">{t("Nông nghiệp xanh · Kinh tế tuần hoàn")}</span>
            <h1 className="text-3xl md:text-4xl font-bold leading-tight">{t(Cooperative.name)}</h1>
            <p className="text-base text-muted leading-relaxed">
              {t('HTX phát triển và vận hành hệ thống xử lý rác thải hữu cơ tại nguồn. Thiết bị kết hợp ấu trùng ruồi lính đen (BSF), vi sinh và hệ thống giám sát IoT để xử lý rác hữu cơ từ hộ gia đình, nhà hàng, khách sạn và bếp ăn công nghiệp.')}
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="#lien-he" className="btn btn-primary h-10 px-5">{t("Liên hệ hợp tác")}</a>
              <a href="#san-pham" className="px-5 py-2.5 rounded-lg border border-outline bg-surface text-sm font-semibold hover:bg-surface-highest">{t("Xem sản phẩm")}</a>
            </div>
          </div>
          <MachineModel alt={t(Product.name)} />
        </section>

        {/* Pillars */}
        <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-12">
          {PILLARS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card flex flex-col gap-3">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-primary-soft text-primary"><Icon size={22} /></div>
              <h3 className="font-semibold">{t(title)}</h3>
              <p className="text-sm text-muted leading-relaxed">{t(text)}</p>
            </div>
          ))}
        </section>

        {/* Product */}
        <section id="san-pham" className="py-12 border-t border-outline scroll-mt-20">
          <h2 className="text-2xl font-bold mb-2">{t(Product.name)}</h2>
          <p className="text-muted mb-8">{t("Thiết bị đặt tại nơi phát sinh rác, vận hành tự động và kết nối Wi-Fi về Web Dashboard.")}</p>
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="grid sm:grid-cols-2 gap-4">
              {Product.features.map((f) => (
                <div key={f.title} className="card !p-5 flex flex-col gap-2">
                  <h3 className="font-semibold text-sm">{t(f.title)}</h3>
                  <ul className="flex flex-col gap-1.5">
                    {f.points.map((p) => (
                      <li key={p} className="flex gap-2 text-sm text-muted"><BadgeCheck size={15} className="text-primary flex-shrink-0 mt-0.5" />{t(p)}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-4">
              <div className="card !p-0 overflow-hidden">
                <table className="w-full text-sm">
                  <tbody>
                    {Product.specs.map((s) => (
                      <tr key={s.label} className="border-t border-outline first:border-t-0">
                        <td className="px-4 py-2.5 text-muted w-[45%]">{t(s.label)}</td>
                        <td className="px-4 py-2.5 font-medium">{t(s.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <figure className="card !p-0 overflow-hidden">
                <img src="/about/bsf-machine-prototype.jpg" alt={t("Nguyên mẫu máy xử lý rác hữu cơ")} className="w-full h-64 object-cover" />
                <figcaption className="px-4 py-2 text-xs text-muted">{t("Ảnh nguyên mẫu (phiên bản cũ của thiết bị)")}</figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="py-12 border-t border-outline">
          <h2 className="text-2xl font-bold mb-8">{t("Quy trình vận hành")}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {steps.map((s, i) => (
              <div key={s.title} className="card flex flex-col gap-2">
                <span className="w-8 h-8 rounded-full bg-primary text-on-primary text-sm font-semibold flex items-center justify-center">{i + 1}</span>
                <h3 className="font-semibold">{t(s.title)}</h3>
                <p className="text-sm text-muted leading-relaxed">{s.text}</p>
              </div>
            ))}
          </div>
          <div className="card mt-4 flex flex-col gap-2">
            <h3 className="font-semibold flex items-center gap-2"><Wind size={18} /> {t("Lưu ý sử dụng")}</h3>
            <ul className="list-disc pl-5 flex flex-col gap-1 text-sm text-muted">
              {UsageNotes.map((n) => <li key={n}>{t(n)}</li>)}
            </ul>
          </div>
        </section>

        {/* Services */}
        <section className="py-12 border-t border-outline">
          <h2 className="text-2xl font-bold mb-8">{t("Dịch vụ & bảo hành")}</h2>
          <div className="grid lg:grid-cols-3 gap-4">
            {services.map((s) => (
              <div key={s.title} className="card flex flex-col gap-3">
                <h3 className="font-semibold">{t(s.title)}</h3>
                <ul className="flex flex-col gap-2">
                  {s.points.map((p) => (
                    <li key={p} className="flex gap-2 text-sm text-muted"><BadgeCheck size={15} className="text-primary flex-shrink-0 mt-0.5" />{p}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Contact */}
        <section id="lien-he" className="py-12 border-t border-outline scroll-mt-20">
          <div className="card grid md:grid-cols-[1.2fr_1fr] gap-6 items-center">
            <div>
              <h2 className="text-2xl font-bold mb-2">{t("Liên hệ")}</h2>
              <p className="text-muted">{t("Tư vấn lắp đặt, hợp tác thuê bao dịch vụ và hỗ trợ bảo hành.")}</p>
            </div>
            <div className="flex flex-col gap-3 text-sm">
              <span className="flex items-start gap-3"><MapPin size={18} className="flex-shrink-0 mt-0.5" />{Cooperative.address}</span>
              <a href={`tel:${Cooperative.hotline}`} className="flex items-center gap-3 hover:underline"><Phone size={18} />{t("Hotline:")} {Cooperative.hotline}</a>
              <a href={`mailto:${Cooperative.email}`} className="flex items-center gap-3 hover:underline"><Mail size={18} />{Cooperative.email}</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-outline py-6 text-center text-xs text-muted">© {new Date().getFullYear()} {t(Cooperative.name)}</footer>
    </div>
  );
}
