"use client";

import { useLanguage } from '@/components/common/Language';
import { useMemo, useState } from 'react';
import { BadgeCheck, ClipboardList, Clock, Minus, Package, Phone, Plus, ShieldCheck, ShoppingCart, Truck, Wrench, type LucideIcon } from 'lucide-react';
import { BinData } from '@/data/mockData';
import { Cooperative, WarrantyPolicy } from '@/data/cooperative';
import MockBadge from '@/components/common/MockBadge';

export type WarrantyTab = 'status' | 'tickets' | 'orders' | 'policy';
type Tab = WarrantyTab;

interface WarrantyCenterProps {
  bins: BinData[];
  // Controlled by the page URL so a refresh keeps the open tab
  tab?: string | null;
  onTabChange?: (tab: WarrantyTab) => void;
}

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'status', label: 'Tình trạng bảo hành', icon: ShieldCheck },
  { id: 'tickets', label: 'Báo cáo sự cố', icon: Wrench },
  { id: 'orders', label: 'Đặt vật tư thay thế', icon: ShoppingCart },
  { id: 'policy', label: 'Chính sách', icon: ClipboardList },
];

// Product photos live in public/parts; cut-out shots are contained, scene photos fill the frame
interface PartImage { src: string; fit: 'contain' | 'cover'; position?: string }
const MQ4_IMG: PartImage = { src: '/parts/mq4.jpg', fit: 'contain' };
const CARBON_IMG: PartImage = { src: '/parts/carbon.jpg', fit: 'cover' };

// Replacement parts named in the catalog; prices are placeholders for the mock
const PARTS: { id: string; name: string; detail: string; price: number; wear: boolean; images: PartImage[] }[] = [
  { id: 'combo', name: 'Combo vật tư thay nhanh', detail: 'Cảm biến MQ-4 + cụm than hoạt tính, giắc cắm rút – cắm', price: 390000, wear: true, images: [MQ4_IMG, CARBON_IMG] },
  { id: 'mq4', name: 'Module cảm biến khí MQ-4', detail: 'Thay định kỳ, dạng giắc cắm nhanh', price: 150000, wear: true, images: [MQ4_IMG] },
  { id: 'carbon', name: 'Cụm than hoạt tính', detail: 'Khử mùi kết hợp vi sinh', price: 260000, wear: true, images: [CARBON_IMG] },
  { id: 'larvae', name: 'Sinh khối giống ấu trùng BSF', detail: 'Ấu trùng ương sẵn 5 – 7 ngày tuổi, 1 mẻ nạp', price: 120000, wear: false, images: [{ src: '/parts/larvae.jpg', fit: 'cover', position: 'center 80%' }] },
  { id: 'adapter', name: 'Adapter nguồn 12V DC 2,5A', detail: 'Jack 5.5, nguồn cấp khuyến nghị', price: 180000, wear: false, images: [{ src: '/parts/adapter.jpg', fit: 'contain' }] },
  { id: 'board', name: 'Bo mạch điều khiển', detail: 'Vi điều khiển + relay + nguồn (ngoài bảo hành)', price: 1250000, wear: false, images: [{ src: '/parts/board.jpg', fit: 'contain' }] },
];

const ISSUE_TYPES = ['Khối mạch điều khiển', 'Cảm biến khí MQ-4', 'Cụm than hoạt tính', 'Camera / hình ảnh', 'Phần mềm & Dashboard', 'Kết cấu khoang ủ', 'Khác'];

const TICKET_STEPS = ['Đã tiếp nhận', 'Chẩn đoán từ xa', 'Kỹ thuật viên xử lý', 'Hoàn tất'];

const vnd = (n: number, locale: string) => n.toLocaleString(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const fmtDate = (d: Date, locale: string) => d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
const addMonths = (d: Date, m: number) => {
  const r = new Date(d);
  r.setMonth(r.getMonth() + m);
  return r;
};
const seed = (s: string) => Array.from(s).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

interface Ticket { code: string; binName: string; type: string; description: string; created: Date; step: number; sample?: boolean }
interface Order { code: string; binName: string; items: { name: string; qty: number; price: number }[]; total: number; created: Date; status: string }

export default function WarrantyCenter({ bins, tab: tabParam, onTabChange }: WarrantyCenterProps) {
  const { t, locale } = useLanguage();
  const [localTab, setLocalTab] = useState<Tab>('status');
  const tab: Tab = TABS.some((t) => t.id === tabParam) ? (tabParam as Tab) : onTabChange ? 'status' : localTab;
  const setTab = (next: Tab) => (onTabChange ? onTabChange(next) : setLocalTab(next));
  const today = useMemo(() => new Date(), []);

  const warranties = useMemo(() => bins.map((bin) => {
    const h = seed(bin.id);
    const plan = h % 2 === 0 ? 'B2B' : 'B2C';
    const handover = new Date(2026, 0, 10 + (h % 150));
    let nextService = addMonths(handover, 3);
    while (nextService < today) nextService = addMonths(nextService, 3);
    return {
      bin,
      plan,
      handover,
      boardUntil: addMonths(handover, 12),
      wearUntil: addMonths(handover, 6),
      freeSwapsLeft: 2 - (h % 3),
      contractUntil: addMonths(handover, 24),
      nextService,
    };
  }), [bins, today]);

  const [tickets, setTickets] = useState<Ticket[]>(() => bins.slice(0, 2).map((bin, i) => ({
    code: `BH-${2610 + i}`,
    binName: bin.name,
    type: i === 0 ? 'Cảm biến khí MQ-4' : 'Camera / hình ảnh',
    description: i === 0 ? 'Chỉ số khí NH3 không cập nhật từ chiều qua.' : 'Ảnh camera bị mờ, nghi bám hơi nước.',
    created: new Date(Date.now() - (i + 1) * 26 * 3600 * 1000),
    step: i === 0 ? 1 : 3,
    sample: true,
  })));

  const [orders, setOrders] = useState<Order[]>(() => bins.slice(0, 1).map((bin) => ({
    code: 'DH-1024',
    binName: bin.name,
    items: [{ name: PARTS[0].name, qty: 1, price: PARTS[0].price }, { name: PARTS[3].name, qty: 2, price: PARTS[3].price }],
    total: PARTS[0].price + 2 * PARTS[3].price,
    created: new Date(Date.now() - 4 * 24 * 3600 * 1000),
    status: 'Đang giao',
  })));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-on-surface mb-1">{t("Bảo Hành & Vật Tư Thay Thế")}</h2>
          <p className="text-sm text-on-surface opacity-50">{t('Theo dõi bảo hành thiết bị, báo cáo sự cố và đặt vật tư từ {cooperative}', { cooperative: t(Cooperative.shortName) })}</p>
        </div>
        <MockBadge />
      </div>

      <div className="flex gap-1 p-1 bg-surface-highest rounded-xl overflow-x-auto">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${tab === id ? 'bg-surface shadow-sm text-on-surface' : 'text-on-surface opacity-60 hover:opacity-100'}`}
          >
            <Icon size={16} /> {t(label)}
          </button>
        ))}
      </div>

      {tab === 'status' && (
        <div className="card !p-0 overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold tracking-wide text-on-surface opacity-50 uppercase">
                <th className="px-5 py-3">{t("Thiết bị")}</th>
                <th className="px-5 py-3">{t("Gói")}</th>
                <th className="px-5 py-3">{t("Bàn giao")}</th>
                <th className="px-5 py-3">{t("Khối mạch điều khiển")}</th>
                <th className="px-5 py-3">{t("Linh kiện hao mòn")}</th>
                <th className="px-5 py-3">{t("Phần mềm")}</th>
                <th className="px-5 py-3">{t("Bảo dưỡng kế tiếp")}</th>
              </tr>
            </thead>
            <tbody>
              {warranties.map((w) => (
                <tr key={w.bin.id} className="border-t border-outline align-top">
                  <td className="px-5 py-3 font-medium text-on-surface">{w.bin.name}</td>
                  <td className="px-5 py-3">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${w.plan === 'B2B' ? 'bg-blue-500/10 text-blue-600' : 'bg-violet-500/10 text-violet-600'}`}>
                      {w.plan === 'B2B' ? t('B2B · Thuê bao') : t('B2C · Mua đứt')}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-on-surface opacity-80">{fmtDate(w.handover, locale)}</td>
                  {w.plan === 'B2B' ? (
                    <>
                      <td className="px-5 py-3"><Validity ok label={t('Trọn đời HĐ (đến {date})', { date: fmtDate(w.contractUntil, locale) })} /></td>
                      <td className="px-5 py-3"><Validity ok label={t("Thay miễn phí mỗi kỳ bảo dưỡng")} /></td>
                    </>
                  ) : (
                    <>
                      <td className="px-5 py-3"><Validity ok={w.boardUntil > today} label={t('Đến {date}', { date: fmtDate(w.boardUntil, locale) })} /></td>
                      <td className="px-5 py-3">
                        <Validity ok={w.wearUntil > today} label={w.wearUntil > today ? t('Đến {date} · còn {count}/2 lần đổi', {
                          date: fmtDate(w.wearUntil, locale), count: w.freeSwapsLeft,
                        }) : t('Hết hạn · giảm 30% khi mua mới')} />
                      </td>
                    </>
                  )}
                  <td className="px-5 py-3"><Validity ok label={t("Trọn đời")} /></td>
                  <td className="px-5 py-3 text-on-surface opacity-80">{w.plan === 'B2B' ? fmtDate(w.nextService, locale) : t('Theo yêu cầu')}</td>
                </tr>
              ))}
              {warranties.length === 0 && <EmptyRow cols={7} text={t("Chưa có thiết bị nào.")} />}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'tickets' && <TicketsTab bins={bins} tickets={tickets} onCreate={(t) => setTickets((prev) => [t, ...prev])} />}

      {tab === 'orders' && <OrdersTab bins={bins} orders={orders} onCreate={(o) => setOrders((prev) => [o, ...prev])} />}

      {tab === 'policy' && <PolicyTab />}
    </div>
  );
}

function TicketsTab({ bins, tickets, onCreate }: { bins: BinData[]; tickets: Ticket[]; onCreate: (t: Ticket) => void }) {
  const { t, locale } = useLanguage();
  const [binId, setBinId] = useState(bins[0]?.id ?? '');
  const [type, setType] = useState(ISSUE_TYPES[0]);
  const [description, setDescription] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const bin = bins.find((b) => b.id === binId);
    if (!bin) return;
    onCreate({ code: `BH-${2612 + tickets.length}`, binName: bin.name, type, description, created: new Date(), step: 0 });
    setDescription('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-4">
      <form className="card flex flex-col gap-3 h-fit" onSubmit={submit}>
        <span className="text-[15px] font-semibold text-on-surface">{t("Gửi yêu cầu bảo hành")}</span>
        <select className="p-2.5 bg-surface-highest border border-outline rounded-lg text-sm" value={binId} onChange={(e) => setBinId(e.target.value)}>
          {bins.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select className="p-2.5 bg-surface-highest border border-outline rounded-lg text-sm" value={type} onChange={(e) => setType(e.target.value)}>
          {ISSUE_TYPES.map((issue) => <option key={issue} value={issue}>{t(issue)}</option>)}
        </select>
        <textarea required rows={4} placeholder={t("Mô tả sự cố...")} className="p-2.5 bg-surface-highest border border-outline rounded-lg text-sm resize-none" value={description} onChange={(e) => setDescription(e.target.value)} />
        <button type="submit" disabled={!binId} className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold disabled:opacity-50">{t("Gửi yêu cầu")}</button>
        <p className="text-xs text-on-surface opacity-60 flex items-center gap-1.5"><Clock size={13} /> {t("Phản hồi trong 2 – 6 giờ, xử lý tận nơi trong 24 giờ (nội thành Đà Nẵng).")}</p>
      </form>

      <div className="flex flex-col gap-3">
        {tickets.map((ticket) => (
          <div key={ticket.code + ticket.created.getTime()} className="card !p-4 flex flex-col gap-3">
            <div className="flex flex-wrap justify-between gap-2">
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-on-surface">{ticket.code} · {t(ticket.type)}</span>
                <span className="text-xs text-on-surface opacity-60">{ticket.binName} · {ticket.created.toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <span className={`h-fit px-2 py-0.5 rounded text-[11px] font-semibold ${ticket.step === 3 ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}`}>{t(TICKET_STEPS[ticket.step])}</span>
            </div>
            <p className="text-sm text-on-surface opacity-80">{ticket.sample ? t(ticket.description) : ticket.description}</p>
            <div className="flex gap-1.5">
              {TICKET_STEPS.map((s, i) => (
                <div key={s} className="flex-1 flex flex-col gap-1">
                  <div className={`h-1.5 rounded-full ${i <= ticket.step ? 'bg-emerald-500' : 'bg-outline'}`} />
                  <span className="text-[10px] text-on-surface opacity-60">{t(s)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
        {tickets.length === 0 && <div className="card text-sm text-on-surface opacity-50 text-center">{t("Chưa có yêu cầu bảo hành.")}</div>}
      </div>
    </div>
  );
}

function OrdersTab({ bins, orders, onCreate }: { bins: BinData[]; orders: Order[]; onCreate: (o: Order) => void }) {
  const { t, locale } = useLanguage();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [binId, setBinId] = useState(bins[0]?.id ?? '');
  const items = PARTS.filter((p) => cart[p.id]).map((p) => ({ name: p.name, qty: cart[p.id], price: p.price }));
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);

  const setQty = (id: string, qty: number) => setCart((c) => ({ ...c, [id]: Math.max(0, qty) }));

  const placeOrder = () => {
    const bin = bins.find((b) => b.id === binId);
    if (!bin || items.length === 0) return;
    onCreate({ code: `DH-${1024 + orders.length}`, binName: bin.name, items, total, created: new Date(), status: 'Chờ xác nhận' });
    setCart({});
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {PARTS.map((p) => (
          <div key={p.id} className="card !p-0 overflow-hidden flex flex-col">
            <div className="relative">
              <PartPhotos images={p.images} name={t(p.name)} />
              {p.wear && (
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/90 text-emerald-700 border border-emerald-500/30 shadow-sm">{t("B2C −30% sau hạn BH 6 tháng")}</span>
              )}
            </div>
            <div className="p-4 flex flex-col gap-3 flex-1">
              <div className="flex flex-col gap-0.5 min-h-[3.25rem]">
                <span className="text-sm font-semibold text-on-surface">{t(p.name)}</span>
                <span className="text-xs text-on-surface opacity-60 line-clamp-2">{t(p.detail)}</span>
              </div>
              <div className="flex items-center justify-between mt-auto">
                <span className="text-base font-bold text-on-surface">{vnd(p.price, locale)}</span>
                <div className="flex items-center gap-1">
                  <button className="p-1.5 rounded-lg border border-outline hover:bg-black/5" onClick={() => setQty(p.id, (cart[p.id] || 0) - 1)}><Minus size={14} /></button>
                  <span className="w-7 text-center text-sm font-semibold">{cart[p.id] || 0}</span>
                  <button className="p-1.5 rounded-lg border border-outline hover:bg-black/5" onClick={() => setQty(p.id, (cart[p.id] || 0) + 1)}><Plus size={14} /></button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card flex flex-wrap items-center gap-3 justify-between">
        <div className="flex items-center gap-3">
          <ShoppingCart size={20} className="text-primary" />
          <span className="text-sm font-semibold text-on-surface">{t('{count} mặt hàng · {total}', { count: items.length, total: vnd(total, locale) })}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="p-2 bg-surface-highest border border-outline rounded-lg text-sm" value={binId} onChange={(e) => setBinId(e.target.value)}>
            {bins.map((b) => <option key={b.id} value={b.id}>{t("Giao cho:")} {b.name}</option>)}
          </select>
          <button disabled={items.length === 0 || !binId} onClick={placeOrder} className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold disabled:opacity-40">{t("Đặt hàng")}</button>
        </div>
      </div>

      <div className="card !p-0 overflow-x-auto">
        <div className="px-5 py-3 border-b border-outline flex items-center gap-2 text-sm font-semibold text-on-surface"><Truck size={16} /> {t("Đơn đã đặt")}</div>
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="text-left text-[11px] font-semibold tracking-wide text-on-surface opacity-50 uppercase">
              <th className="px-5 py-2.5">{t("Mã đơn")}</th><th className="px-5 py-2.5">{t("Ngày đặt")}</th><th className="px-5 py-2.5">{t("Thiết bị")}</th>
              <th className="px-5 py-2.5">{t("Vật tư")}</th><th className="px-5 py-2.5">{t("Tổng")}</th><th className="px-5 py-2.5">{t("Trạng thái")}</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.code + o.created.getTime()} className="border-t border-outline align-top">
                <td className="px-5 py-3 font-medium">{o.code}</td>
                <td className="px-5 py-3 opacity-80">{fmtDate(o.created, locale)}</td>
                <td className="px-5 py-3 opacity-80">{o.binName}</td>
                <td className="px-5 py-3 opacity-80">{o.items.map((i) => `${i.qty}× ${t(i.name)}`).join(', ')}</td>
                <td className="px-5 py-3 font-semibold">{vnd(o.total, locale)}</td>
                <td className="px-5 py-3"><span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-500/10 text-blue-600">{t(o.status)}</span></td>
              </tr>
            ))}
            {orders.length === 0 && <EmptyRow cols={6} text={t("Chưa có đơn hàng.")} />}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PolicyTab() {
  const { t } = useLanguage();
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="card flex flex-col gap-3">
        <span className="text-[15px] font-semibold text-on-surface">{t("Khách hàng B2B")}</span>
        <span className="text-xs text-on-surface opacity-60">{t(WarrantyPolicy.b2b.audience)}</span>
        <ul className="flex flex-col gap-2">
          {WarrantyPolicy.b2b.points.map((p) => <li key={p} className="flex gap-2 text-sm text-on-surface"><BadgeCheck size={16} className="text-emerald-500 flex-shrink-0 mt-0.5" />{t(p)}</li>)}
        </ul>
      </div>
      <div className="card flex flex-col gap-3">
        <span className="text-[15px] font-semibold text-on-surface">{t("Khách hàng B2C")}</span>
        <span className="text-xs text-on-surface opacity-60">{t(WarrantyPolicy.b2c.audience)}</span>
        {WarrantyPolicy.b2c.items.map((i) => (
          <div key={i.group} className="p-3 rounded-lg bg-surface-highest flex flex-col gap-1">
            <div className="flex justify-between gap-2 text-sm font-semibold text-on-surface"><span>{t(i.group)}</span><span className="whitespace-nowrap">{t(i.period)}</span></div>
            <span className="text-xs text-on-surface opacity-70">{t(i.handling)}</span>
          </div>
        ))}
      </div>
      <div className="card flex flex-col gap-3">
        <span className="text-[15px] font-semibold text-on-surface">{t("Trường hợp từ chối bảo hành miễn phí")}</span>
        <ul className="list-disc pl-5 flex flex-col gap-1.5 text-sm text-on-surface opacity-80">
          {WarrantyPolicy.exclusions.map((e) => <li key={e}>{t(e)}</li>)}
        </ul>
      </div>
      <div className="card flex flex-col gap-3">
        <span className="text-[15px] font-semibold text-on-surface">{t("Quy trình tiếp nhận & xử lý")}</span>
        {WarrantyPolicy.process.map((p, i) => (
          <div key={p.step} className="flex gap-3 text-sm">
            <span className="w-6 h-6 rounded-full bg-primary text-on-primary text-xs flex items-center justify-center flex-shrink-0">{i + 1}</span>
            <div><strong className="text-on-surface">{t(p.step)}:</strong> <span className="text-on-surface opacity-80">{t(p.detail)}</span></div>
          </div>
        ))}
        <div className="mt-1 p-3 rounded-lg bg-surface-highest text-sm text-on-surface flex flex-col gap-1">
          <span className="flex items-center gap-2"><Phone size={14} /> {t("Hotline:")} <strong>{Cooperative.hotline}</strong></span>
          <span className="opacity-80">{t("Email:")} {Cooperative.email}</span>
          <span className="opacity-80">{Cooperative.address}</span>
        </div>
      </div>
    </div>
  );
}

// Fixed-height photo strip so every card lines up; two photos (combo) are split with a "+" marker.
// A photo that fails to load falls back to an icon tile instead of a broken image.
function PartPhotos({ images, name }: { images: PartImage[]; name: string }) {
  const [failed, setFailed] = useState<string[]>([]);
  const visible = images.filter((img) => !failed.includes(img.src));

  if (visible.length === 0) {
    return (
      <div className="h-44 bg-surface-highest border-b border-outline flex items-center justify-center text-emerald-600">
        <Package size={40} strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <div className={`h-44 bg-white border-b border-outline grid ${visible.length > 1 ? 'grid-cols-2' : 'grid-cols-1'} relative`}>
      {visible.map((img, i) => (
        <div key={img.src} className={`relative overflow-hidden ${i > 0 ? 'border-l border-outline' : ''}`}>
          <img
            src={img.src}
            alt={name}
            loading="lazy"
            onError={() => setFailed((f) => [...f, img.src])}
            style={img.position ? { objectPosition: img.position } : undefined}
            className={`absolute inset-0 w-full h-full ${img.fit === 'cover' ? 'object-cover' : 'object-contain p-4'}`}
          />
        </div>
      ))}
      {visible.length > 1 && (
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white border border-outline shadow-sm flex items-center justify-center text-on-surface">
          <Plus size={14} />
        </span>
      )}
    </div>
  );
}

function Validity({ ok, label }: { ok: boolean; label: string }) {
  return <span className={`text-xs font-medium ${ok ? 'text-emerald-600' : 'text-red-500'}`}>{ok ? '● ' : '○ '}{label}</span>;
}

function EmptyRow({ cols, text }: { cols: number; text: string }) {
  return <tr><td colSpan={cols} className="px-5 py-8 text-center text-on-surface opacity-50">{text}</td></tr>;
}
