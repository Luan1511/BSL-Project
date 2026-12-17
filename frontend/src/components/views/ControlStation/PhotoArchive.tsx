"use client";

import { useEffect, useState } from 'react';
import { useLanguage } from '@/components/common/Language';
import { useApi } from '@/hooks/useApi';
import type { ImageRecord } from '@/lib/rearing';
import { Images, RefreshCw, X } from 'lucide-react';

const PAGE = 24;

const takenAt = (image: ImageRecord) => new Date(image.captured_at ?? image.created_at).getTime();
const fmt = (image: ImageRecord) =>
  new Date(takenAt(image)).toLocaleString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });

function Thumb({ deviceId, image, onOpen }: { deviceId: string; image: ImageRecord; onOpen: (url: string) => void }) {
  const { getDeviceImageUrl } = useApi();
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let blob: string | null = null;
    getDeviceImageUrl(deviceId, image.id).then((u: string | null) => {
      blob = u;
      if (active) setUrl(u);
      else if (u) URL.revokeObjectURL(u);
    });
    return () => { active = false; if (blob) URL.revokeObjectURL(blob); };
  }, [deviceId, image.id, getDeviceImageUrl]);

  return (
    <button
      type="button"
      disabled={!url}
      onClick={() => url && onOpen(url)}
      className="group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-lg border border-outline bg-on-surface disabled:cursor-wait"
    >
      {url
        ? <img src={url} alt={fmt(image)} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        : <span className="absolute inset-0 flex items-center justify-center text-white opacity-30"><RefreshCw className="animate-spin" size={20} /></span>}
      <span className="num absolute inset-x-0 bottom-0 bg-black/55 px-2 py-1 text-left text-[11px] text-white">{fmt(image)}</span>
    </button>
  );
}

/** Mọi ảnh camera đã lưu của thùng, kể cả ảnh không thuộc lứa nào (ví dụ dữ liệu import từ Firebase). */
export default function PhotoArchive({ deviceId }: { deviceId: string }) {
  const { t } = useLanguage();
  const { getDeviceImages } = useApi();
  const [images, setImages] = useState<ImageRecord[] | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [viewer, setViewer] = useState<{ image: ImageRecord; url: string } | null>(null);

  useEffect(() => {
    let active = true;
    getDeviceImages(deviceId, false).then(list => {
      if (active) setImages([...list].sort((a, b) => takenAt(b) - takenAt(a)));
    });
    return () => { active = false; };
  }, [deviceId, getDeviceImages]);

  return (
    <div className="card flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-on-surface">
          <Images size={18} className="text-muted" />{t("Lịch sử ảnh camera")}
        </h2>
        {images && <span className="badge num border-outline bg-surface-highest text-muted">{images.length} {t("ảnh")}</span>}
      </div>

      {images === null ? (
        <div className="py-10 text-center text-sm text-subtle">{t("Đang tải dữ liệu...")}</div>
      ) : images.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted">{t("Thùng này chưa có ảnh camera nào.")}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {images.slice(0, shown).map(image => (
              <Thumb key={image.id} deviceId={deviceId} image={image} onOpen={url => setViewer({ image, url })} />
            ))}
          </div>
          {shown < images.length && (
            <button
              type="button"
              className="btn btn-secondary self-center"
              onClick={() => setShown(n => n + PAGE)}
            >
              {t("Xem thêm")} ({images.length - shown})
            </button>
          )}
        </>
      )}

      {viewer && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/85 p-4"
          role="dialog" aria-modal="true" onClick={() => setViewer(null)}
        >
          <button
            type="button" aria-label={t("Đóng")}
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
            onClick={() => setViewer(null)}
          ><X size={22} /></button>
          <img src={viewer.url} alt={fmt(viewer.image)} className="max-h-[85vh] max-w-full rounded-lg object-contain" onClick={e => e.stopPropagation()} />
          <span className="text-sm text-white opacity-80">{fmt(viewer.image)}</span>
        </div>
      )}
    </div>
  );
}
