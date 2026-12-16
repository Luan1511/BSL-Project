import english from './messages.en.json';

export type Language = 'vi' | 'en';
export const languageCookie = 'bsf-language';
export const locales: Record<Language, string> = { vi: 'vi-VN', en: 'en-GB' };

export const resolveLanguage = (value: string | undefined): Language => value === 'en' ? 'en' : 'vi';

const vietnameseApiMessages: Readonly<Record<string, string>> = {
  'Invalid email or password': 'Email hoặc mật khẩu không đúng',
  'Invalid or expired token': 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
  'Not authenticated': 'Vui lòng đăng nhập',
  'Admin privileges required': 'Cần quyền quản trị viên',
  'User not found': 'Không tìm thấy tài khoản',
  'Device not found': 'Không tìm thấy thùng',
};

export type Translate = (message: string, values?: Record<string, string | number>) => string;
export function translate(language: Language, message: string, values?: Record<string, string | number>): string {
  const dictionary: Readonly<Record<string, string>> = language === 'en' ? english : vietnameseApiMessages;
  const template = Object.hasOwn(dictionary, message) ? dictionary[message] : message;
  return values ? template.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : placeholder) : template;
}
