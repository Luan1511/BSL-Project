import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, Cpu, Leaf, Mail, MapPin, Phone, Recycle, Sprout, Wind } from 'lucide-react';
import { Cooperative, Product, UsageNotes, WarrantyPolicy } from '@/data/cooperative';

export const metadata: Metadata = {
  title: `Giới thiệu | ${Cooperative.name}`,
  description: `${Cooperative.name} — ${Product.name}, giải pháp xử lý rác hữu cơ tại nguồn bằng ấu trùng BSF và IoT.`,
};

const PILLARS = [
  { icon: Recycle, title: 'Xử lý tại nguồn', text: 'Rác hữu cơ được chuyển hóa ngay nơi phát sinh, giảm khối lượng phải thu gom và chôn lấp.' },
  { icon: Sprout, title: 'Tuần hoàn tài nguyên', text: 'Rác thải trở thành sinh khối ấu trùng và phân bón sinh học quay lại phục vụ nông nghiệp.' },
  { icon: Cpu, title: 'Giám sát thông minh', text: 'Cảm biến khí, cân khối lượng và camera AI gửi dữ liệu theo thời gian thực về Dashboard.' },
  { icon: Leaf, title: 'Minh bạch ESG', text: 'Tự động quy đổi lượng giảm phát thải CO₂e và xuất báo cáo chỉ số ESG.' },
];

const STEPS = [
  { title: 'Nạp rác hữu cơ', text: `Mỗi ngày nạp rác hữu cơ mềm (thức ăn thừa, rau củ quả), công suất ${Product.dailyKgMin} – ${Product.dailyKgMax} kg/ngày.` },
  { title: 'Ấu trùng chuyển hóa', text: 'Ấu trùng BSF 5 – 7 ngày tuổi do HTX ương sẵn cùng vi sinh xử lý rác; quạt thông gió và than hoạt tính giảm mùi.' },
  { title: 'Thu hoạch', text: 'Sau 10 – 14 ngày, thu sâu trưởng thành và phân sâu làm phân bón sinh học.' },
  { title: 'Theo dõi & báo cáo', text: 'Dashboard hiển thị khối lượng, khí thải, hình ảnh khoang chứa và lượng CO₂e đã giảm.' },
];

const SERVICES = [
  { title: 'Doanh nghiệp (B2B) – Thuê bao dịch vụ', points: [WarrantyPolicy.b2b.points[0], WarrantyPolicy.b2b.points[1], WarrantyPolicy.b2b.points[3]] },
  { title: 'Hộ gia đình (B2C) – Mua thiết bị', points: WarrantyPolicy.b2c.items.map((i) => `${i.group}: bảo hành ${i.period.toLowerCase()}.`) },
  { title: 'Vật tư & sinh khối giống', points: ['Combo vật tư thay nhanh (cảm biến MQ-4, cụm than hoạt tính) dạng rút – cắm.', 'Cung cấp định kỳ sinh khối ấu trùng ương sẵn 5 – 7 ngày tuổi theo lịch bảo dưỡng.'] },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-bg text-on-surface">
      {/* Top bar */}
      <header className="sticky top-0 z-10 bg-surface/90 backdrop-blur border-b border-outline">
        <div className="max-w-[1100px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/about" className="flex items-center gap-3">
            <div className="w-9 h-9 bg-primary rounded-[10px] flex items-center justify-center">
              <div className="w-6 h-6 bg-white rounded" />
            </div>
            <span className="font-semibold text-sm hidden sm:block">Smart BSFL</span>
          </Link>
          <Link href="/" className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:opacity-90">
            Vào Dashboard <ArrowRight size={16} />
          </Link>
        </div>
      </header>

      <main className="max-w-[1100px] mx-auto px-4 md:px-6">
        {/* Hero */}
        <section className="grid md:grid-cols-[1.1fr_1fr] gap-8 items-center py-12 md:py-16">
          <div className="flex flex-col gap-5">
            <span className="w-fit px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700">Nông nghiệp xanh · Kinh tế tuần hoàn</span>
            <h1 className="text-3xl md:text-4xl font-bold leading-tight">{Cooperative.name}</h1>
            <p className="text-base opacity-75 leading-relaxed">
              HTX phát triển và vận hành <strong>{Product.name.toLowerCase()}</strong>: kết hợp ấu trùng ruồi lính đen (BSF), vi sinh và hệ thống
              giám sát IoT để biến rác thải hữu cơ của hộ gia đình, nhà hàng, khách sạn, bếp ăn công nghiệp thành phân bón sinh học, đồng thời
              minh bạch hóa lượng phát thải được cắt giảm.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="#lien-he" className="px-5 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:opacity-90">Liên hệ hợp tác</a>
              <a href="#san-pham" className="px-5 py-2.5 rounded-lg border border-outline bg-surface text-sm font-semibold hover:bg-black/5">Xem sản phẩm</a>
            </div>
          </div>
          <div className="card !p-4 flex items-center justify-center">
            <img src="/about/bsf-machine-render.png" alt={Product.name} className="w-full max-w-[420px] h-auto" />
          </div>
        </section>

        {/* Pillars */}
        <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-12">
          {PILLARS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card flex flex-col gap-3">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-emerald-500/10 text-emerald-700"><Icon size={22} /></div>
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm opacity-70 leading-relaxed">{text}</p>
            </div>
          ))}
        </section>

        {/* Product */}
        <section id="san-pham" className="py-12 border-t border-outline scroll-mt-20">
          <h2 className="text-2xl font-bold mb-2">{Product.name}</h2>
          <p className="opacity-70 mb-8">Thiết bị đặt tại nơi phát sinh rác, vận hành tự động và kết nối Wi-Fi về Web Dashboard.</p>
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="grid sm:grid-cols-2 gap-4">
              {Product.features.map((f) => (
                <div key={f.title} className="card !p-5 flex flex-col gap-2">
                  <h3 className="font-semibold text-sm">{f.title}</h3>
                  <ul className="flex flex-col gap-1.5">
                    {f.points.map((p) => (
                      <li key={p} className="flex gap-2 text-sm opacity-80"><BadgeCheck size={15} className="text-emerald-600 flex-shrink-0 mt-0.5" />{p}</li>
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
                        <td className="px-4 py-2.5 opacity-60 w-[45%]">{s.label}</td>
                        <td className="px-4 py-2.5 font-medium">{s.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <figure className="card !p-0 overflow-hidden">
                <img src="/about/bsf-machine-prototype.jpg" alt="Nguyên mẫu máy xử lý rác hữu cơ" className="w-full h-64 object-cover" />
                <figcaption className="px-4 py-2 text-xs opacity-60">Ảnh nguyên mẫu (phiên bản cũ của thiết bị)</figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="py-12 border-t border-outline">
          <h2 className="text-2xl font-bold mb-8">Quy trình vận hành</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {STEPS.map((s, i) => (
              <div key={s.title} className="card flex flex-col gap-2">
                <span className="w-8 h-8 rounded-full bg-primary text-on-primary text-sm font-semibold flex items-center justify-center">{i + 1}</span>
                <h3 className="font-semibold">{s.title}</h3>
                <p className="text-sm opacity-70 leading-relaxed">{s.text}</p>
              </div>
            ))}
          </div>
          <div className="card mt-4 flex flex-col gap-2">
            <h3 className="font-semibold flex items-center gap-2"><Wind size={18} /> Lưu ý sử dụng</h3>
            <ul className="list-disc pl-5 flex flex-col gap-1 text-sm opacity-80">
              {UsageNotes.map((n) => <li key={n}>{n}</li>)}
            </ul>
          </div>
        </section>

        {/* Services */}
        <section className="py-12 border-t border-outline">
          <h2 className="text-2xl font-bold mb-8">Dịch vụ & bảo hành</h2>
          <div className="grid lg:grid-cols-3 gap-4">
            {SERVICES.map((s) => (
              <div key={s.title} className="card flex flex-col gap-3">
                <h3 className="font-semibold">{s.title}</h3>
                <ul className="flex flex-col gap-2">
                  {s.points.map((p) => (
                    <li key={p} className="flex gap-2 text-sm opacity-80"><BadgeCheck size={15} className="text-emerald-600 flex-shrink-0 mt-0.5" />{p}</li>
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
              <h2 className="text-2xl font-bold mb-2">Liên hệ</h2>
              <p className="opacity-70">Tư vấn lắp đặt, hợp tác thuê bao dịch vụ và hỗ trợ bảo hành.</p>
            </div>
            <div className="flex flex-col gap-3 text-sm">
              <span className="flex items-start gap-3"><MapPin size={18} className="flex-shrink-0 mt-0.5" />{Cooperative.address}</span>
              <a href={`tel:${Cooperative.hotline}`} className="flex items-center gap-3 hover:underline"><Phone size={18} />Hotline: {Cooperative.hotline}</a>
              <a href={`mailto:${Cooperative.email}`} className="flex items-center gap-3 hover:underline"><Mail size={18} />{Cooperative.email}</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-outline py-6 text-center text-xs opacity-60">© {new Date().getFullYear()} {Cooperative.name}</footer>
    </div>
  );
}
