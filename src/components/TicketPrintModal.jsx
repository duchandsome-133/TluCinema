import React, { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { apiFetch, formatDateTimeVN, formatMoney } from '../api';

export default function TicketPrintModal({ order, onClose, onPrinted }) {
  const [qrImg, setQrImg] = useState('');

  useEffect(() => {
    if (!order) return;
    apiFetch(`/api/qr/${encodeURIComponent(order.ma_dat_ve)}`)
      .then((d) => setQrImg(d.qr))
      .catch(() => {});
  }, [order]);

  if (!order) return null;

  const handlePrint = async () => {
    if (onPrinted) await onPrinted();
    setTimeout(() => window.print(), 150);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-[#03599d] text-white no-print">
          <h4 className="font-oswald uppercase font-bold">Mẫu vé in (Khổ nhiệt / A4)</h4>
          <button onClick={onClose} className="p-1 rounded hover:bg-white/20"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-5 printable-ticket bg-white text-slate-900">
          <div className="text-center border-b-2 border-dashed border-slate-300 pb-3 mb-3">
            <h2 className="font-oswald text-2xl font-bold text-[#03599d]">TLU CINEMA</h2>
            <p className="text-xs text-slate-600">{order.ten_chi_nhanh}</p>
            <p className="text-[11px] text-slate-500">{order.dia_chi_chi_nhanh}</p>
            <p className="mt-1 text-xs font-bold uppercase tracking-wider">VÉ XEM PHIM / E-TICKET</p>
          </div>

          <div className="space-y-1.5 text-xs mb-3">
            <p className="font-oswald text-base font-bold uppercase text-[#03599d]">{order.ten_phim}</p>
            <div className="flex justify-between">
              <span className="text-slate-500">Độ tuổi / Định dạng:</span>
              <strong>{order.do_tuoi} • {order.dinh_dang}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Phòng chiếu:</span>
              <strong>{order.ten_phong}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Suất chiếu:</span>
              <strong>{formatDateTimeVN(order.gio_bat_dau)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Ghế:</span>
              <strong className="text-sm">{order.tickets?.map((t) => `${t.hang}${t.so}`).join(', ')}</strong>
            </div>
            {order.combos?.length > 0 && (
              <div className="pt-1 border-t border-slate-200">
                <span className="text-slate-500 block">Combo bắp nước:</span>
                {order.combos.map((c) => (
                  <p key={c.id} className="font-semibold">• {c.so_luong}x {c.ten}</p>
                ))}
              </div>
            )}
            <div className="flex justify-between pt-1.5 border-t border-dashed border-slate-300">
              <span className="text-slate-500">Tổng thanh toán:</span>
              <strong className="text-sm">{formatMoney(order.tong_tien)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Mã đặt vé:</span>
              <strong className="font-mono text-sm">{order.ma_dat_ve}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Kênh bán:</span>
              <strong>{order.kenh_ban === 'tai_quay' ? 'Tại quầy' : 'Online'}</strong>
            </div>
          </div>

          <div className="flex flex-col items-center border-t-2 border-dashed border-slate-300 pt-3">
            {qrImg ? (
              <img src={qrImg} alt={order.ma_dat_ve} className="w-36 h-36 border border-slate-200 rounded p-1" />
            ) : (
              <div className="w-36 h-36 bg-slate-100 animate-pulse rounded" />
            )}
            <p className="text-[10px] text-slate-500 mt-1.5 text-center">
              Vé chỉ có giá trị sử dụng 01 lần. Phim {order.do_tuoi !== 'P' ? `giới hạn độ tuổi ${order.do_tuoi}, vui lòng mang theo CCCD/Thẻ SV.` : 'phù hợp mọi lứa tuổi.'}
            </p>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex gap-2 no-print">
          <button
            onClick={handlePrint}
            className="flex-1 btn-beta py-2.5 rounded-lg font-oswald uppercase font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> In vé ngay
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-medium hover:bg-slate-100"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
