'use client';

import { useLanguage } from '@/components/common/Language';
import { useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { BinData } from '@/data/mockData';
import { apiErrorMessage, type UserAccount } from '@/hooks/useApi';
import { rearingApi, type DevicePermission } from '@/lib/rearing';

const inputClass = 'mt-1 w-full rounded-lg border border-outline bg-surface-highest p-2 text-sm';
type Selection = DevicePermission | 'none';

export default function DeviceAccessPanel({ bins, users }: { bins: BinData[]; users: UserAccount[] }) {
  const { t } = useLanguage();
  const [selectedBin, setSelectedBin] = useState('');
  const [selectedUser, setSelectedUser] = useState('');
  const [loaded, setLoaded] = useState<{ key: string; saved: Selection; draft: Selection } | null>(null);
  const [notice, setNotice] = useState<{ key: string; kind: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const binId = bins.find(bin => bin.id === selectedBin)?.id ?? bins[0]?.id;
  const userId = users.find(user => user.id === selectedUser)?.id ?? users[0]?.id;
  const key = `${binId}/${userId}`;
  const access = loaded?.key === key ? loaded : null;
  const message = notice?.key === key ? notice : null;

  useEffect(() => {
    if (!binId || !userId) return;
    let active = true;
    rearingApi.userPermission(binId, userId).then(permission => {
      if (active) setLoaded({ key, saved: permission ?? 'none', draft: permission ?? 'none' });
    }).catch(error => {
      if (active) setNotice({ key, kind: 'error', text: apiErrorMessage(error, 'Không tải được quyền trên thùng.') });
    });
    return () => { active = false; };
  }, [binId, userId, key]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!binId || !userId || !access || access.draft === access.saved || saving) return;
    setSaving(true);
    setNotice(null);
    try {
      if (access.draft === 'none') await rearingApi.revokeUserPermission(binId, userId);
      else await rearingApi.setUserPermission(binId, userId, access.draft);
      setLoaded({ ...access, saved: access.draft });
      setNotice({ key, kind: 'success', text: 'Đã cập nhật quyền trên thùng.' });
    } catch (error) {
      setNotice({ key, kind: 'error', text: apiErrorMessage(error, 'Không lưu được quyền trên thùng.') });
    } finally {
      setSaving(false);
    }
  }

  return <section className="card space-y-4">
    <h3 className="flex items-center gap-2 text-base font-semibold"><ShieldCheck size={18} /> {t("Phân quyền theo thùng")}</h3>
    {binId && userId ? <form onSubmit={save} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm">{t("Thùng")}<select className={inputClass} value={binId} disabled={saving} onChange={event => { setSelectedBin(event.target.value); setLoaded(null); setNotice(null); }}>
            {bins.map(bin => <option key={bin.id} value={bin.id}>{bin.name}</option>)}
          </select>
        </label>
        <label className="block text-sm">{t("Người dùng")}<select className={inputClass} value={userId} disabled={saving} onChange={event => { setSelectedUser(event.target.value); setLoaded(null); setNotice(null); }}>
            {users.map(user => <option key={user.id} value={user.id}>{user.full_name ? `${user.full_name} · ${user.email}` : user.email}</option>)}
          </select>
        </label>
        <label className="block text-sm">{t("Quyền")}<select className={inputClass} value={access?.draft ?? ''} disabled={!access || saving}
            onChange={event => { if (access) setLoaded({ ...access, draft: event.target.value as Selection }); setNotice(null); }}>
            <option value="" disabled>{message?.kind === 'error' ? t('Chưa tải được quyền') : t('Đang tải…')}</option>
            <option value="none">{t("Không được cấp quyền")}</option>
            <option value="view">{t("Chỉ xem")}</option>
            <option value="operate">{t("Vận hành")}</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!access || access.draft === access.saved || saving}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-45">{t("Lưu quyền")}</button>
        {message && <p role={message.kind === 'error' ? 'alert' : 'status'} className={message.kind === 'error' ? 'text-sm text-red-600' : 'text-sm text-emerald-700'}>{t(message.text)}</p>}
      </div>
    </form> : <p className="text-sm opacity-70">{t("Cần có thùng và tài khoản Người dùng để cấp quyền.")}</p>}
  </section>;
}
