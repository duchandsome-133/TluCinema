import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  MapPin, ChevronDown, User, Ticket, LogOut, ShieldCheck,
  Store, Menu, X, Film, Mail,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ROLE_LABELS } from '../api';

export default function Navbar() {
  const { user, logout, branches, selectedBranchId, selectBranch } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const navigate = useNavigate();

  const navItems = [
    { to: '/lich-chieu', label: 'Lịch chiếu theo rạp' },
    { to: '/phim', label: 'Phim' },
    { to: '/rap', label: 'Rạp' },
    { to: '/gia-ve', label: 'Giá vé' },
    { to: '/tin-tuc', label: 'Tin mới & Ưu đãi' },
  ];

  const handleLogout = async () => {
    setUserMenuOpen(false);
    await logout();
    navigate('/');
  };

  const userMenuSection = !user ? (
    <div className="flex items-center gap-2 text-sm font-semibold">
      <Link
        to="/dang-nhap"
        className="px-3 py-1.5 rounded-full text-slate-700 hover:text-[#03599d] hover:bg-sky-50 transition whitespace-nowrap"
      >
        Đăng nhập
      </Link>
      <Link
        to="/dang-ky"
        className="px-3.5 py-1.5 rounded-full bg-[#03599d] hover:bg-[#024276] text-white transition whitespace-nowrap shadow-xs"
      >
        Đăng ký
      </Link>
    </div>
  ) : (
    <div className="relative">
      <button
        onClick={() => setUserMenuOpen((v) => !v)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 hover:border-[#03599d] hover:bg-sky-50/70 transition text-sm font-semibold text-slate-800 cursor-pointer"
      >
        <User className="w-4 h-4 text-[#03599d] shrink-0" />
        <span className="max-w-[140px] truncate">{user.ho_ten}</span>
        <span className="hidden sm:inline text-[10px] px-2 py-0.5 rounded-full bg-[#03599d] text-white uppercase tracking-wide">
          {ROLE_LABELS[user.vai_tro]}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      </button>
      {userMenuOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
          <div className="absolute right-0 mt-2 w-60 bg-white text-slate-800 rounded-xl shadow-xl border border-slate-200 py-1.5 z-50">
            <div className="px-3.5 py-2.5 border-b border-slate-100">
              <p className="font-semibold text-sm truncate">{user.ho_ten}</p>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
              {user.ten_chi_nhanh && (
                <p className="text-[11px] text-[#03599d] mt-0.5">Chi nhánh: {user.ten_chi_nhanh}</p>
              )}
            </div>
            <Link
              to="/ve-cua-toi"
              onClick={() => setUserMenuOpen(false)}
              className="flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-sky-50 text-slate-700"
            >
              <Ticket className="w-4 h-4 text-[#03599d]" /> Vé của tôi
            </Link>
            <Link
              to="/tai-khoan"
              onClick={() => setUserMenuOpen(false)}
              className="flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-sky-50 text-slate-700"
            >
              <User className="w-4 h-4 text-[#03599d]" /> Thông tin tài khoản
            </Link>
            <Link
              to="/hop-thu-demo"
              onClick={() => setUserMenuOpen(false)}
              className="flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-sky-50 text-slate-700"
            >
              <Mail className="w-4 h-4 text-[#03599d]" /> Hộp thư mô phỏng
            </Link>
            {(user.vai_tro === 'nhan_vien' || user.vai_tro === 'quan_tri') && (
              <Link
                to="/nhan-vien"
                onClick={() => setUserMenuOpen(false)}
                className="flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-amber-50 text-amber-700 font-medium border-t border-slate-100"
              >
                <Store className="w-4 h-4" /> Quầy bán vé & Soát vé
              </Link>
            )}
            {user.vai_tro === 'quan_tri' && (
              <Link
                to="/quan-tri"
                onClick={() => setUserMenuOpen(false)}
                className="flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-blue-50 text-[#03599d] font-medium"
              >
                <ShieldCheck className="w-4 h-4" /> Quản trị hệ thống
              </Link>
            )}
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-2 px-3.5 py-2 text-sm hover:bg-red-50 text-red-600 border-t border-slate-100 mt-1 cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> Đăng xuất
            </button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <header className="sticky top-0 z-40 bg-white shadow-sm">
      {/* Slim dark top bar */}
      <div className="bg-[#0b1320] text-slate-200 text-xs sm:text-[13px]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between">
          <div className="flex items-center gap-3 text-slate-300">
            <span>Hotline: <strong className="text-sky-300">1900 6868</strong></span>
            <span className="hidden sm:inline text-slate-600">|</span>
            <span className="hidden sm:inline">Rạp chiếu phim sinh viên TLU — Giá vé chỉ từ 50.000đ</span>
          </div>
          <div className="hidden sm:block text-slate-400">
            Mở cửa: <strong className="text-slate-200">08:30 – 23:30</strong> hàng ngày
          </div>
        </div>
      </div>

      {/* Main white header */}
      <div className="border-b border-slate-200">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-[82px] flex items-center gap-4 lg:gap-6">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#03599d] via-[#258dcf] to-[#3db1f3] flex items-center justify-center shadow-md group-hover:scale-105 transition">
              <Film className="w-6 h-6 text-white" />
            </div>
            <div className="leading-none">
              <div className="font-oswald font-bold text-[26px] tracking-tight text-[#03599d] flex items-center">
                TLU<span className="text-[#f97316] ml-0.5">CINEMA</span>
              </div>
              <div className="text-[10px] tracking-[0.18em] text-slate-500 font-semibold uppercase mt-0.5">
                Đặt vé trực tuyến
              </div>
            </div>
          </Link>

          {/* Desktop nav + User info */}
          <div className="hidden lg:flex items-center gap-5 ml-auto">
            <nav className="flex items-center gap-5">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `font-oswald uppercase text-[16px] tracking-wide font-semibold transition whitespace-nowrap ${
                      isActive
                        ? 'text-[#03599d] border-b-2 border-[#03599d] pb-1'
                        : 'text-[#333333] hover:text-[#03599d] pb-1 border-b-2 border-transparent'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              {(user?.vai_tro === 'nhan_vien' || user?.vai_tro === 'quan_tri') && (
                <NavLink
                  to="/nhan-vien"
                  className="font-oswald uppercase text-[13px] px-3 py-1 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-semibold tracking-wide transition whitespace-nowrap"
                >
                  Quầy vé
                </NavLink>
              )}
              {user?.vai_tro === 'quan_tri' && (
                <NavLink
                  to="/quan-tri"
                  className="font-oswald uppercase text-[13px] px-3 py-1 rounded-full bg-[#03599d] hover:bg-[#024276] text-white font-semibold tracking-wide transition whitespace-nowrap"
                >
                  Quản trị
                </NavLink>
              )}
            </nav>

            <div className="h-6 w-px bg-slate-200" />
            {userMenuSection}
          </div>

          {/* Mobile user + toggle */}
          <div className="lg:hidden ml-auto flex items-center gap-2">
            {userMenuSection}
            <button
              onClick={() => setMenuOpen((v) => !v)}
              className="p-2 rounded-lg text-slate-700 hover:bg-slate-100"
              aria-label="Menu"
            >
              {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile menu drawer */}
        {menuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#03599d]" />
              <select
                value={selectedBranchId || ''}
                onChange={(e) => selectBranch(e.target.value)}
                className="flex-1 py-2 px-3 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.ten}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col space-y-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMenuOpen(false)}
                  className="font-oswald uppercase text-base font-semibold py-2 px-2 rounded hover:bg-sky-50 text-slate-800"
                >
                  {item.label}
                </NavLink>
              ))}
              {user && (
                <NavLink
                  to="/ve-cua-toi"
                  onClick={() => setMenuOpen(false)}
                  className="font-oswald uppercase text-base font-semibold py-2 px-2 rounded hover:bg-sky-50 text-[#03599d]"
                >
                  Vé của tôi
                </NavLink>
              )}
              {(user?.vai_tro === 'nhan_vien' || user?.vai_tro === 'quan_tri') && (
                <NavLink
                  to="/nhan-vien"
                  onClick={() => setMenuOpen(false)}
                  className="font-oswald uppercase text-base font-semibold py-2 px-2 rounded bg-amber-50 text-amber-700"
                >
                  Quầy bán vé & Soát vé
                </NavLink>
              )}
              {user?.vai_tro === 'quan_tri' && (
                <NavLink
                  to="/quan-tri"
                  onClick={() => setMenuOpen(false)}
                  className="font-oswald uppercase text-base font-semibold py-2 px-2 rounded bg-blue-50 text-[#03599d]"
                >
                  Quản trị hệ thống
                </NavLink>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
