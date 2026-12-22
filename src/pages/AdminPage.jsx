import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard, ShoppingCart, Film, Armchair, CalendarClock,
  DollarSign, Users, Megaphone, ShieldAlert,
} from 'lucide-react';
import { apiFetch } from '../api';
import { useApp } from '../context/AppContext';
import AdminDashboardTab from './admin/AdminDashboardTab';
import AdminOperationsTab from './admin/AdminOperationsTab';
import AdminCatalogTab from './admin/AdminCatalogTab';

const ADMIN_TABS = [
  { key: 'dashboard', label: 'Doanh thu', icon: LayoutDashboard },
  { key: 'operations', label: 'Đơn hàng & Hoàn tiền', icon: ShoppingCart },
  { key: 'movies', label: 'Phim', icon: Film },
  { key: 'showtimes', label: 'Lịch chiếu & Suất chiếu', icon: CalendarClock },
  { key: 'rooms', label: 'Phòng & Ghế', icon: Armchair },
  { key: 'pricing', label: 'Giá vé & Cấu hình', icon: DollarSign },
  { key: 'users', label: 'Chi nhánh & Nhân sự', icon: Users },
  { key: 'marketing', label: 'Combo, KM & Tin', icon: Megaphone },
];

export default function AdminPage() {
  const { user, loadBranches } = useApp();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [branches, setBranches] = useState([]);

  const refreshBranches = () => {
    apiFetch('/api/admin/branches').then(setBranches).catch(() => {});
    loadBranches();
  };

  useEffect(() => {
    if (user?.vai_tro === 'quan_tri') {
      apiFetch('/api/admin/branches').then(setBranches).catch(() => {});
    }
  }, [user]);

  if (!user || user.vai_tro !== 'quan_tri') {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <ShieldAlert className="w-12 h-12 text-red-500 mx-auto mb-3" />
        <h1 className="font-oswald text-2xl font-bold uppercase text-slate-800">Khu vực dành riêng cho Quản trị viên</h1>
        <p className="text-sm text-slate-600 mt-2">Đăng nhập bằng tài khoản <code>admin@tlucinema.vn / admin123</code> để truy cập.</p>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6 border-b-2 border-[#03599d] pb-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src="/images/tlu-cinema-logo.webp"
            alt="TLU Cinema"
            className="h-[60px] w-auto object-contain shrink-0"
          />
          <div>
            <h1 className="font-oswald uppercase text-2xl sm:text-3xl font-bold text-[#03599d]">Quản trị hệ thống TLU Cinema</h1>
            <p className="text-xs text-slate-500 mt-0.5">Quản lý chi nhánh, phim, phòng chiếu, suất chiếu, giá vé, đơn hàng, hoàn tiền và báo cáo doanh thu.</p>
          </div>
        </div>
      </div>

      {/* Horizontal pill tab navigation */}
      <div className="flex gap-2 overflow-x-auto pb-3 mb-6">
        {ADMIN_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`shrink-0 px-4 py-2 rounded-lg text-xs font-oswald uppercase font-bold tracking-wide flex items-center gap-1.5 transition cursor-pointer ${
                active ? 'bg-[#03599d] text-white shadow' : 'bg-slate-100 text-slate-700 hover:bg-sky-50'
              }`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'dashboard' && <AdminDashboardTab branches={branches} />}
      {activeTab === 'operations' && <AdminOperationsTab branches={branches} />}
      {['movies', 'showtimes', 'rooms', 'pricing', 'users', 'marketing'].includes(activeTab) && (
        <AdminCatalogTab section={activeTab} branches={branches} reloadBranches={refreshBranches} />
      )}
    </div>
  );
}
