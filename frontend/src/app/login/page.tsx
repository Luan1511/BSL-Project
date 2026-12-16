"use client";

import { LanguageSwitch, useLanguage } from '@/components/common/Language';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { apiErrorMessage } from '@/hooks/useApi';
import { LogIn } from 'lucide-react';

export default function LoginPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="absolute right-4 top-4 sm:right-6"><LanguageSwitch /></div>
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center text-slate-900">
          <LogIn size={48} />
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold text-slate-900">
          {t('Đăng nhập')}
        </h2>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow-sm sm:rounded-lg sm:px-10 border border-slate-200">
          <form className="space-y-6" onSubmit={handleLogin}>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <div className="mt-1">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="appearance-none block w-full px-3 py-2 border border-slate-300 bg-white rounded-md text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-slate-400 focus:border-slate-400 sm:text-sm"
                  placeholder="admin@example.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">{t("Mật khẩu")}</label>
              <div className="mt-1">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="appearance-none block w-full px-3 py-2 border border-slate-300 bg-white rounded-md text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-slate-400 focus:border-slate-400 sm:text-sm"
                  placeholder="********"
                />
              </div>
            </div>

            {error && (
              <div className="text-red-500 text-sm">{t(error)}</div>
            )}

            <div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-900 focus:ring-offset-white disabled:opacity-50"
              >
                {loading ? t('Đang xử lý...') : t('Đăng nhập')}
              </button>
            </div>
            
          </form>
        </div>
        <p className="mt-4 text-center text-sm text-slate-500">
          <Link href="/about" className="font-medium text-slate-700 hover:underline">{t("Giới thiệu Hợp tác xã Công nghệ nông nghiệp xanh và Tuần hoàn Đà Nẵng")}</Link>
        </p>
      </div>
    </div>
  );
}
