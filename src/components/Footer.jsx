import React from 'react';
import { Link } from 'react-router-dom';
import { Film, MapPin, Phone, Mail, Clock } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function Footer() {
  const { branches } = useApp();

  return (
    <footer className="bg-[#f4f6f9] border-t-4 border-[#03599d] text-slate-600 mt-16 no-print">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
        <div>
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#03599d] to-[#3db1f3] flex items-center justify-center shadow">
              <Film className="w-6 h-6 text-white" />
            </div>
            <div className="font-oswald font-bold text-[26px] text-[#03599d]">
              TLU<span className="text-[#f97316]">CINEMA</span>
            </div>
          </div>
          <p className="text-sm leading-relaxed mb-4">
            Hệ thống rạp chiếu phim trực tuyến trẻ trung dành cho sinh viên và gia đình Việt — chất lượng chiếu phim hiện đại, giá vé hợp lý chỉ từ 50.000đ.
          </p>
          <div className="space-y-1.5 text-sm">
            <p className="flex items-center gap-2"><Phone className="w-4 h-4 text-[#03599d]" /> Hotline: <strong>1900 6868</strong></p>
            <p className="flex items-center gap-2"><Mail className="w-4 h-4 text-[#03599d]" /> cskh@tlucinema.vn</p>
            <p className="flex items-center gap-2"><Clock className="w-4 h-4 text-[#03599d]" /> 08:30 – 23:30 hàng ngày</p>
          </div>
        </div>

        <div>
          <h4 className="font-oswald uppercase text-base font-bold text-[#03599d] mb-4 border-b-2 border-[#03599d] inline-block pb-1">
            Danh mục
          </h4>
          <ul className="space-y-2 text-sm">
            <li><Link to="/" className="hover:text-[#03599d] transition">Trang chủ</Link></li>
            <li><Link to="/phim" className="hover:text-[#03599d] transition">Phim đang chiếu & sắp chiếu</Link></li>
            <li><Link to="/lich-chieu" className="hover:text-[#03599d] transition">Lịch chiếu theo rạp</Link></li>
            <li><Link to="/gia-ve" className="hover:text-[#03599d] transition">Bảng giá vé & Combo</Link></li>
            <li><Link to="/tin-tuc" className="hover:text-[#03599d] transition">Tin mới & Ưu đãi</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-oswald uppercase text-base font-bold text-[#03599d] mb-4 border-b-2 border-[#03599d] inline-block pb-1">
            Cụm rạp TLU Cinema
          </h4>
          <ul className="space-y-2.5 text-sm">
            {branches.map((b) => (
              <li key={b.id} className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#f97316] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800 block">{b.ten}</strong>
                  <span className="text-xs text-slate-500">{b.dia_chi}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="font-oswald uppercase text-base font-bold text-[#03599d] mb-4 border-b-2 border-[#03599d] inline-block pb-1">
            Tài khoản & Hỗ trợ
          </h4>
          <ul className="space-y-2 text-sm mb-4">
            <li><Link to="/ve-cua-toi" className="hover:text-[#03599d] transition">Vé của tôi & Hủy vé</Link></li>
            <li><Link to="/hop-thu-demo" className="hover:text-[#03599d] transition">Hộp thư email mô phỏng</Link></li>
            <li><Link to="/dang-nhap" className="hover:text-[#03599d] transition">Đăng nhập thành viên</Link></li>
          </ul>
          <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs space-y-1">
            <p className="font-bold text-[#03599d] uppercase font-oswald">Tài khoản trải nghiệm nhanh</p>
            <p>Khách: <code>khachhang@gmail.com</code> / <code>123456</code></p>
            <p>NV Tây Sơn: <code>nv.tayson@tlucinema.vn</code> / <code>staff123</code></p>
            <p>NV Cầu Giấy: <code>nv.caugiay@tlucinema.vn</code> / <code>staff123</code></p>
            <p>NV Mỹ Đình: <code>nv.mydinh@tlucinema.vn</code> / <code>staff123</code></p>
            <p>Admin: <code>admin@tlucinema.vn</code> / <code>admin123</code></p>
          </div>
        </div>
      </div>
      <div className="bg-[#0b1320] text-slate-400 text-xs py-4 text-center px-4">
        © 2026 TLU Cinema — Hệ thống bán vé xem phim trực tuyến.
      </div>
    </footer>
  );
}
