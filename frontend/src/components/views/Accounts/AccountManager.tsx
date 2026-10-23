"use client";

import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Lock, Pencil, Plus, RefreshCw, ShieldAlert, Trash2, UserCog, Users, X } from 'lucide-react';
import { apiErrorMessage, useApi, UserAccount, UserRole } from '@/hooks/useApi';

interface AccountManagerProps {
  isAdmin: boolean;
}

const roleLabel = (role: string) => (role === 'admin' ? 'Quản trị viên' : 'Người dùng');

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

const inputClass =
  'w-full p-2.5 bg-surface-highest border border-outline rounded-lg text-on-surface text-sm outline-none focus:border-primary';

export default function AccountManager({ isAdmin }: AccountManagerProps) {
  const { getMe, listUsers, updateUser, deleteUser } = useApi();
  const [me, setMe] = useState<UserAccount | null>(null);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(isAdmin);
  const [listError, setListError] = useState('');
  const [editing, setEditing] = useState<UserAccount | 'new' | null>(null);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    setListError('');
    try {
      setUsers(await listUsers());
    } catch (err) {
      setListError(apiErrorMessage(err, 'Không tải được danh sách tài khoản.'));
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin, listUsers]);

  useEffect(() => {
    let active = true;
    getMe().then((m) => active && setMe(m)).catch(() => active && setMe(null));
    if (isAdmin) {
      listUsers()
        .then((list) => active && setUsers(list))
        .catch((err) => active && setListError(apiErrorMessage(err, 'Không tải được danh sách tài khoản.')))
        .finally(() => active && setLoadingUsers(false));
    }
    return () => { active = false; };
  }, [getMe, listUsers, isAdmin]);

  const toggleActive = async (user: UserAccount) => {
    try {
      await updateUser(user.id, { is_active: !user.is_active });
      await loadUsers();
    } catch (err) {
      alert(apiErrorMessage(err, 'Không cập nhật được trạng thái tài khoản.'));
    }
  };

  const removeUser = async (user: UserAccount) => {
    if (!confirm(`Xóa tài khoản ${user.email}? Thao tác này không thể hoàn tác.`)) return;
    try {
      await deleteUser(user.id);
      await loadUsers();
    } catch (err) {
      alert(apiErrorMessage(err, 'Không xóa được tài khoản.'));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-on-surface mb-1">Quản Lý Tài Khoản</h2>
        <p className="text-sm text-on-surface opacity-50">Thông tin đăng nhập, mật khẩu và phân quyền người dùng</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* My account */}
        <div className="card flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-primary/10 text-primary">
              <UserCog size={22} />
            </div>
            <div className="flex flex-col">
              <span className="text-[15px] font-semibold text-on-surface">Tài khoản của tôi</span>
              <span className="text-xs text-on-surface opacity-50">{me ? me.email : 'Đang tải...'}</span>
            </div>
          </div>
          {me && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <InfoItem label="Họ tên" value={me.full_name || '—'} />
              <InfoItem label="Vai trò" value={roleLabel(me.role)} />
              <InfoItem label="Trạng thái" value={me.is_active ? 'Đang hoạt động' : 'Đã khóa'} />
              <InfoItem label="Ngày tạo" value={formatDate(me.created_at)} />
            </div>
          )}
        </div>

        <ChangePasswordCard />
      </div>

      {/* User administration */}
      {isAdmin ? (
        <div className="card flex flex-col gap-4 !p-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-5 border-b border-outline">
            <div className="flex items-center gap-2">
              <Users size={18} className="text-primary" />
              <h3 className="text-base font-semibold text-on-surface">Danh sách tài khoản</h3>
              <span className="text-xs text-on-surface opacity-50">({users.length})</span>
            </div>
            <div className="flex gap-2">
              <button
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-outline text-xs font-semibold text-on-surface hover:bg-black/5"
                onClick={loadUsers}
              >
                <RefreshCw size={14} className={loadingUsers ? 'animate-spin' : ''} /> Làm mới
              </button>
              <button
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90"
                onClick={() => setEditing('new')}
              >
                <Plus size={14} /> Thêm tài khoản
              </button>
            </div>
          </div>

          {listError && <div className="mx-4 md:mx-5 p-3 rounded-lg bg-red-500/10 text-red-600 text-sm">{listError}</div>}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="text-left text-[11px] font-semibold tracking-wide text-on-surface opacity-50 uppercase">
                  <th className="px-5 py-2.5">Email</th>
                  <th className="px-5 py-2.5">Họ tên</th>
                  <th className="px-5 py-2.5">Vai trò</th>
                  <th className="px-5 py-2.5">Trạng thái</th>
                  <th className="px-5 py-2.5">Ngày tạo</th>
                  <th className="px-5 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const isMe = me?.id === user.id;
                  return (
                    <tr key={user.id} className="border-t border-outline">
                      <td className="px-5 py-3 font-medium text-on-surface">
                        {user.email}
                        {isMe && <span className="ml-2 text-[10px] font-semibold text-primary opacity-60">(bạn)</span>}
                      </td>
                      <td className="px-5 py-3 text-on-surface opacity-80">{user.full_name || '—'}</td>
                      <td className="px-5 py-3">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${user.role === 'admin' ? 'bg-primary/10 text-primary' : 'bg-gray-500/10 text-gray-600'}`}>
                          {roleLabel(user.role)}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${user.is_active ? 'bg-emerald-500/10 text-emerald-600' : 'bg-red-500/10 text-red-600'}`}>
                          {user.is_active ? 'Hoạt động' : 'Đã khóa'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-on-surface opacity-70">{formatDate(user.created_at)}</td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          <IconButton title="Sửa / đặt lại mật khẩu" onClick={() => setEditing(user)}>
                            <Pencil size={15} />
                          </IconButton>
                          <IconButton title={user.is_active ? 'Khóa tài khoản' : 'Mở khóa tài khoản'} onClick={() => toggleActive(user)} disabled={isMe}>
                            {user.is_active ? <Lock size={15} /> : <KeyRound size={15} />}
                          </IconButton>
                          <IconButton title="Xóa tài khoản" onClick={() => removeUser(user)} disabled={isMe} danger>
                            <Trash2 size={15} />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loadingUsers && users.length === 0 && !listError && (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-on-surface opacity-50">Chưa có tài khoản nào.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card flex items-center gap-3 text-sm text-on-surface opacity-70">
          <ShieldAlert size={18} /> Chỉ quản trị viên mới quản lý được tài khoản của người khác.
        </div>
      )}

      {editing && (
        <UserFormModal
          user={editing === 'new' ? null : editing}
          isSelf={editing !== 'new' && editing.id === me?.id}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await loadUsers();
          }}
        />
      )}
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 p-2.5 rounded-lg bg-surface-highest">
      <span className="text-[11px] text-on-surface opacity-50">{label}</span>
      <span className="font-medium text-on-surface">{value}</span>
    </div>
  );
}

interface IconButtonProps {
  children: React.ReactNode;
  title: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}

function IconButton({ children, title, onClick, disabled, danger }: IconButtonProps) {
  return (
    <button
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`p-2 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${danger ? 'text-red-500 hover:bg-red-500/10' : 'text-on-surface hover:bg-black/5'}`}
    >
      {children}
    </button>
  );
}

function ChangePasswordCard() {
  const { changeMyPassword } = useApi();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmNext, setConfirmNext] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== confirmNext) {
      setMessage({ ok: false, text: 'Mật khẩu mới nhập lại không khớp.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await changeMyPassword(current, next);
      setCurrent('');
      setNext('');
      setConfirmNext('');
      setMessage({ ok: true, text: 'Đã đổi mật khẩu.' });
    } catch (err) {
      setMessage({ ok: false, text: apiErrorMessage(err, 'Không đổi được mật khẩu.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="card flex flex-col gap-3" onSubmit={submit}>
      <div className="flex items-center gap-2">
        <KeyRound size={18} className="text-primary" />
        <span className="text-[15px] font-semibold text-on-surface">Đổi mật khẩu</span>
      </div>
      <input type="password" required autoComplete="current-password" placeholder="Mật khẩu hiện tại" className={inputClass} value={current} onChange={(e) => setCurrent(e.target.value)} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input type="password" required minLength={8} autoComplete="new-password" placeholder="Mật khẩu mới (≥ 8 ký tự)" className={inputClass} value={next} onChange={(e) => setNext(e.target.value)} />
        <input type="password" required minLength={8} autoComplete="new-password" placeholder="Nhập lại mật khẩu mới" className={inputClass} value={confirmNext} onChange={(e) => setConfirmNext(e.target.value)} />
      </div>
      {message && <div className={`text-sm ${message.ok ? 'text-emerald-600' : 'text-red-600'}`}>{message.text}</div>}
      <button type="submit" disabled={saving} className="self-start px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold disabled:opacity-50">
        {saving ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
      </button>
    </form>
  );
}

function UserFormModal({ user, isSelf, onClose, onSaved }: { user: UserAccount | null; isSelf: boolean; onClose: () => void; onSaved: () => void }) {
  const { createUser, updateUser } = useApi();
  const [email, setEmail] = useState(user?.email ?? '');
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [role, setRole] = useState<UserRole>(user?.role === 'admin' ? 'admin' : 'viewer');
  const [isActive, setIsActive] = useState(user?.is_active ?? true);
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (user) {
        await updateUser(user.id, {
          full_name: fullName || null,
          ...(isSelf ? {} : { role, is_active: isActive }),
          ...(password ? { password } : {}),
        });
      } else {
        await createUser({ email, full_name: fullName || null, password, role, is_active: isActive });
      }
      onSaved();
    } catch (err) {
      setError(apiErrorMessage(err, 'Không lưu được tài khoản.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[2000] flex items-center justify-center p-4">
      <form onSubmit={submit} className="bg-surface w-full max-w-md rounded-xl shadow-2xl border border-outline flex flex-col overflow-hidden">
        <div className="p-4 border-b border-outline flex justify-between items-center bg-surface-highest">
          <h3 className="text-base font-bold text-on-surface">{user ? 'Cập nhật tài khoản' : 'Thêm tài khoản mới'}</h3>
          <button type="button" className="p-1.5 rounded-lg hover:bg-black/5" onClick={onClose}>
            <X size={18} className="text-on-surface opacity-70" />
          </button>
        </div>
        <div className="p-5 flex flex-col gap-3">
          <Field label="Email">
            <input type="email" required disabled={!!user} className={`${inputClass} disabled:opacity-60`} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Họ tên">
            <input className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Vai trò">
              <select className={inputClass} value={role} disabled={isSelf} onChange={(e) => setRole(e.target.value as UserRole)}>
                <option value="viewer">Người dùng</option>
                <option value="admin">Quản trị viên</option>
              </select>
            </Field>
            <Field label="Trạng thái">
              <select className={inputClass} value={isActive ? '1' : '0'} disabled={isSelf} onChange={(e) => setIsActive(e.target.value === '1')}>
                <option value="1">Hoạt động</option>
                <option value="0">Khóa</option>
              </select>
            </Field>
          </div>
          <Field label={user ? 'Đặt lại mật khẩu (để trống nếu giữ nguyên)' : 'Mật khẩu'}>
            <input type="password" autoComplete="new-password" required={!user} minLength={8} placeholder="≥ 8 ký tự" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {isSelf && <p className="text-xs text-on-surface opacity-60">Không thể tự đổi vai trò hoặc khóa tài khoản đang đăng nhập.</p>}
          {error && <div className="p-2.5 rounded-lg bg-red-500/10 text-red-600 text-sm">{error}</div>}
        </div>
        <div className="p-4 border-t border-outline flex justify-end gap-2">
          <button type="button" className="px-4 py-2 rounded-lg border border-outline text-sm font-semibold text-on-surface hover:bg-black/5" onClick={onClose}>
            Hủy
          </button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold disabled:opacity-50">
            {saving ? 'Đang lưu...' : 'Lưu'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-on-surface opacity-70">{label}</span>
      {children}
    </label>
  );
}
