import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Film, Ticket, Popcorn, Mail, RefreshCw } from 'lucide-react';
import { apiFetch, formatMoney, formatDateVN, formatDateTimeVN } from '../api';
import { useApp } from '../context/AppContext';

export function BranchesPage() {
  const { branches, selectBranch } = useApp();
  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-oswald uppercase text-3xl font-bold text-[#03599d] border-b-2 border-[#03599d] pb-3 mb-8">
        Hệ thống cụm rạp TLU Cinema
      </h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {branches.map((b) => (
          <div key={b.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-lg transition">
            <div className="h-36 bg-gradient-to-br from-[#03599d] to-[#3db1f3] p-5 text-white flex flex-col justify-end">
              <span className="text-xs uppercase tracking-wider opacity-90">{b.thanh_pho}</span>
              <h2 className="font-oswald text-2xl font-bold uppercase">{b.ten}</h2>
            </div>
            <div className="p-5 space-y-2.5 text-sm text-slate-600">
              <p className="flex items-start gap-2"><MapPin className="w-4 h-4 text-[#f97316] shrink-0 mt-0.5" /> {b.dia_chi}</p>
              <p className="flex items-center gap-2"><Phone className="w-4 h-4 text-[#03599d]" /> {b.so_dien_thoai}</p>
              <p className="flex items-center gap-2"><Film className="w-4 h-4 text-[#03599d]" /> {b.so_phong} phòng chiếu hoạt động</p>
              <Link
                to="/lich-chieu"
                onClick={() => selectBranch(b.id)}
                className="mt-3 w-full btn-beta py-2 rounded-lg font-oswald uppercase font-bold text-sm flex items-center justify-center gap-2"
              >
                <Ticket className="w-4 h-4" /> Xem lịch chiếu rạp này
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PricesPage() {
  const [data, setData] = useState({ prices: [], config: {} });
  const [combos, setCombos] = useState([]);

  useEffect(() => {
    apiFetch('/api/prices').then(setData).catch(() => {});
    apiFetch('/api/combos').then(setCombos).catch(() => {});
  }, []);

  const findPrice = (loaiGhe, loaiNgay) =>
    data.prices.find((p) => p.loai_ghe === loaiGhe && p.loai_ngay === loaiNgay)?.gia || 0;

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div>
        <h1 className="font-oswald uppercase text-3xl font-bold text-[#03599d] border-b-2 border-[#03599d] pb-3 mb-6">
          Bảng giá vé niêm yết
        </h1>
        <div className="overflow-x-auto bg-white rounded-2xl border border-slate-200 shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#03599d] text-white font-oswald uppercase tracking-wider">
                <th className="py-3.5 px-5 text-left">Loại ghế</th>
                <th className="py-3.5 px-5 text-center">Ngày thường (T2 – T5)</th>
                <th className="py-3.5 px-5 text-center">Cuối tuần (T6 – CN)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr className="hover:bg-sky-50/40">
                <td className="py-4 px-5 font-bold text-slate-800">Ghế Thường (Standard)</td>
                <td className="py-4 px-5 text-center font-oswald text-xl font-bold text-[#03599d]">{formatMoney(findPrice('thuong', 'ngay_thuong'))}</td>
                <td className="py-4 px-5 text-center font-oswald text-xl font-bold text-[#f97316]">{formatMoney(findPrice('thuong', 'cuoi_tuan'))}</td>
              </tr>
              <tr className="hover:bg-sky-50/40">
                <td className="py-4 px-5 font-bold text-slate-800">Ghế VIP (Trung tâm màn hình)</td>
                <td className="py-4 px-5 text-center font-oswald text-xl font-bold text-[#03599d]">{formatMoney(findPrice('vip', 'ngay_thuong'))}</td>
                <td className="py-4 px-5 text-center font-oswald text-xl font-bold text-[#f97316]">{formatMoney(findPrice('vip', 'cuoi_tuan'))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="mt-4 bg-sky-50 border border-sky-200 rounded-xl p-4 text-sm text-slate-700 space-y-1">
          <p>• Nhập mã <strong>TLUSINHVIEN</strong> khi đặt online để được giảm ngay 20% (tối đa 30.000đ).</p>
          <p>• Chính sách hủy vé: Khách được hủy vé trước giờ chiếu tối thiểu <strong>{data.config.cancelMinHours || 4} giờ</strong> (phí hủy {data.config.cancelFeePercent || 10}%).</p>
        </div>
      </div>

      <div>
        <h2 className="font-oswald uppercase text-3xl font-bold text-[#03599d] border-b-2 border-[#03599d] pb-3 mb-6 flex items-center gap-2">
          <Popcorn className="w-6 h-6 text-[#f97316]" /> Combo bắp nước
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {combos.map((c) => (
            <div key={c.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition">
              <img src={c.hinh_anh} alt={c.ten} className="w-full h-40 object-cover" />
              <div className="p-4">
                <h3 className="font-oswald font-bold text-lg text-[#03599d] uppercase">{c.ten}</h3>
                <p className="text-xs text-slate-600 mt-1">{c.mo_ta}</p>
                <div className="font-oswald text-xl font-bold text-[#f97316] mt-3">{formatMoney(c.gia)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function NewsPage() {
  const [news, setNews] = useState([]);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    apiFetch(filter ? `/api/news?loai=${filter}` : '/api/news').then(setNews).catch(() => {});
  }, [filter]);

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#03599d] pb-3 mb-8">
        <h1 className="font-oswald uppercase text-3xl font-bold text-[#03599d]">Tin mới và ưu đãi</h1>
        <div className="flex gap-2">
          {[
            { k: '', l: 'Tất cả' },
            { k: 'khuyen_mai', l: 'Khuyến mãi' },
            { k: 'su_kien', l: 'Sự kiện' },
            { k: 'tin_tuc', l: 'Tin tức' },
          ].map((t) => (
            <button
              key={t.k}
              onClick={() => setFilter(t.k)}
              className={`px-3.5 py-1.5 rounded-full text-sm font-semibold cursor-pointer ${
                filter === t.k ? 'bg-[#03599d] text-white' : 'bg-slate-100 text-slate-700 hover:bg-sky-50'
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {news.map((n) => (
          <article key={n.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs flex flex-col sm:flex-row">
            <img src={n.hinh_anh} alt={n.tieu_de} className="sm:w-48 h-44 sm:h-auto object-cover" />
            <div className="p-5 flex-1">
              <div className="flex items-center gap-2 text-xs text-slate-400 mb-1.5">
                <span className="px-2 py-0.5 rounded bg-[#f97316] text-white font-bold uppercase text-[10px]">{n.loai}</span>
                <span>{formatDateVN(n.ngay_dang)}</span>
              </div>
              <h2 className="font-oswald font-bold text-xl text-[#03599d] uppercase mb-2">{n.tieu_de}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{n.noi_dung}</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function EmailDemoPage() {
  const { user } = useApp();
  const [logs, setLogs] = useState([]);

  const load = () => {
    const q = user?.vai_tro === 'khach_hang' ? `?email=${encodeURIComponent(user.email)}` : '';
    apiFetch(`/api/email-logs${q}`).then(setLogs).catch(() => {});
  };

  useEffect(load, [user]);

  return (
    <div className="max-w-[1000px] mx-auto px-4 py-10">
      <div className="flex items-center justify-between border-b-2 border-[#03599d] pb-3 mb-6">
        <div>
          <h1 className="font-oswald uppercase text-3xl font-bold text-[#03599d] flex items-center gap-2">
            <Mail className="w-7 h-7" /> Hộp thư email mô phỏng
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Hiển thị toàn bộ email hệ thống đã gửi (vé điện tử QR, đặt lại mật khẩu, hủy vé, hoàn tiền).
          </p>
        </div>
        <button onClick={load} className="btn-beta-outline px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5">
          <RefreshCw className="w-4 h-4" /> Làm mới
        </button>
      </div>
      <div className="space-y-4">
        {logs.length === 0 ? (
          <div className="p-10 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500">Chưa có email nào.</div>
        ) : (
          logs.map((l) => (
            <div key={l.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 className="font-bold text-[#03599d]">{l.tieu_de}</h3>
                <span className="text-xs text-slate-400">{formatDateTimeVN(l.created_at)}</span>
              </div>
              <p className="text-xs text-slate-500 mb-2">Người nhận: <strong className="text-slate-700">{l.nguoi_nhan}</strong></p>
              <pre className="whitespace-pre-wrap font-sans text-sm text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-100">{l.noi_dung}</pre>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
