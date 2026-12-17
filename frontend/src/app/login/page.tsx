"use client";

import { LanguageSwitch, useLanguage } from '@/components/common/Language';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/useApi';
import { Eye, EyeOff, Loader2, Sprout } from 'lucide-react';

export default function LoginPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const { data } = await api.post('/auth/login', {
        email,
        password
      });

      if (data.access_token) {
        localStorage.setItem('access_token', data.access_token);
        window.location.href = '/'; // Redirect to dashboard
      }
    } catch (err) {
      setError(apiErrorMessage(err, 'Đăng nhập thất bại. Vui lòng kiểm tra lại email/password.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-12">
      <div className="absolute right-4 top-4 sm:right-6"><LanguageSwitch /></div>

      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-on-primary">
              <Sprout size={22} strokeWidth={2.2} />
            </div>
            <span className="text-lg font-semibold tracking-tight text-on-surface">Smart BSFL</span>
          </div>
          <h1 className="mt-8 text-2xl font-semibold tracking-tight text-on-surface">{t('Đăng nhập')}</h1>
        </div>

        <div className="rounded-2xl border border-outline bg-surface p-6 shadow-[0_1px_2px_rgba(16,24,20,0.04)] sm:p-8">
          <form className="flex flex-col gap-5" onSubmit={handleLogin}>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="login-email" className="text-[13px] font-medium text-on-surface">Email</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input h-11"
                placeholder="admin@example.com"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="login-password" className="text-[13px] font-medium text-on-surface">{t("Mật khẩu")}</label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input h-11 pr-11"
                  placeholder="********"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? t('Ẩn mật khẩu') : t('Hiện mật khẩu')}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-subtle transition-colors hover:text-on-surface"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-lg border border-status-critical/25 bg-status-critical/5 px-3 py-2.5 text-sm text-status-critical">{t(error)}</div>
            )}

            <button type="submit" disabled={loading} className="btn btn-primary h-11 w-full">
              {loading && <Loader2 size={16} className="animate-spin" />}
              {loading ? t('Đang xử lý...') : t('Đăng nhập')}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm">
          <Link href="/about" className="font-medium text-muted transition-colors hover:text-primary">{t("Giới thiệu Hợp tác xã Công nghệ nông nghiệp xanh và Tuần hoàn Đà Nẵng")}</Link>
        </p>
      </div>
    </div>
  );
}
