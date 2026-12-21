const TOKEN_KEY = 'tlu_cinema_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json() : await res.text();

  if (!res.ok) {
    const err = new Error(data?.error || 'Đã xảy ra lỗi. Vui lòng thử lại.');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function downloadWithAuth(path, filename) {
  const token = getToken();
  const res = await fetch(path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Không thể xuất file Excel.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function formatMoney(n) {
  return `${Number(n || 0).toLocaleString('vi-VN')}đ`;
}

export function formatDateVN(str) {
  if (!str) return '';
  const d = new Date(str.replace(' ', 'T'));
  if (isNaN(d.getTime())) return str;
  const pad = (x) => String(x).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formatTimeVN(str) {
  if (!str) return '';
  return str.slice(11, 16);
}

export function formatDateTimeVN(str) {
  if (!str) return '';
  return `${formatTimeVN(str)} ${formatDateVN(str)}`;
}

export function getNextDays(count = 6) {
  const days = [];
  const dowNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  for (let i = 0; i < count; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const pad = (x) => String(x).padStart(2, '0');
    const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    days.push({
      iso,
      dayNum: pad(d.getDate()),
      monthNum: pad(d.getMonth() + 1),
      dow: i === 0 ? 'Hôm nay' : dowNames[d.getDay()],
      label: `${pad(d.getDate())}/${pad(d.getMonth() + 1)} - ${i === 0 ? 'Hôm nay' : dowNames[d.getDay()]}`,
    });
  }
  return days;
}

export const ORDER_STATUS_META = {
  cho_thanh_toan: { label: 'Chờ thanh toán', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  da_thanh_toan: { label: 'Đã thanh toán', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  da_su_dung: { label: 'Đã sử dụng', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
  het_han: { label: 'Hết hạn', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  da_huy: { label: 'Đã hủy', cls: 'bg-red-100 text-red-700 border-red-200' },
};

export const ROLE_LABELS = {
  khach_hang: 'Khách hàng',
  nhan_vien: 'Nhân viên rạp',
  quan_tri: 'Quản trị viên',
};
