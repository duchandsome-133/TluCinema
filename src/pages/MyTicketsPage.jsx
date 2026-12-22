import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, QrCode, XCircle, Printer, AlertTriangle, CreditCard } from 'lucide-react';
import { apiFetch, formatDateTimeVN, formatMoney, ORDER_STATUS_META } from '../api';
import { useApp } from '../context/AppContext';
import TicketPrintModal from '../components/TicketPrintModal';

export default function MyTicketsPage() {
  const { user, showToast } = useApp();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [qrOrder, setQrOrder] = useState(null);
  const [cancelModal, setCancelModal] = useState(null);
  const [cancelReason, setCancelReason] = useState('Bận việc đột xuất');
  const [payModal, setPayModal] = useState(null);
  const [payMethod, setPayMethod] = useState('vnpay_sandbox');
  const [paying, setPaying] = useState(false);

  const load = () => {
    if (!user) { setLoading(false); return; }
    setLoading(true);
    apiFetch('/api/my-orders')
      .then(setOrders)
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(load, [user]);

  const openCancelModal = async (order) => {
    try {
      const preview = await apiFetch(`/api/orders/${order.id}/cancel-preview`);
      setCancelModal({ order, preview });
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const confirmCancel = async () => {
    if (!cancelModal) return;
    try {
      await apiFetch(`/api/orders/${cancelModal.order.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ ly_do: cancelReason }),
      });
      showToast('Đã hủy vé thành công. Yêu cầu hoàn tiền đã được tạo.');
      setCancelModal(null);
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const confirmPay = async () => {
    if (!payModal) return;
    setPaying(true);
    try {
      const res = await apiFetch(`/api/orders/${payModal.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ phuong_thuc: payMethod, simulate_result: 'success' }),
      });
      showToast('Thanh toán thành công! Vé điện tử đã sẵn sàng.');
      setPayModal(null);
      load();
      if (res?.order) setQrOrder(res.order);
    } catch (err) {
      showToast(err.message, 'error');
      load();
    } finally {
      setPaying(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-[800px] mx-auto px-4 py-16 text-center">
        <Ticket className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h1 className="font-oswald text-2xl font-bold text-[#03599d] uppercase">Vé của tôi</h1>
        <p className="text-slate-600 mt-2 mb-5">Vui lòng đăng nhập để xem lịch sử đặt vé và mã QR.</p>
        <Link to="/dang-nhap" className="btn-beta px-6 py-2.5 rounded-lg font-oswald uppercase font-bold">Đăng nhập</Link>
      </div>
    );
  }

  const filtered = filter === 'all' ? orders : orders.filter((o) => o.trang_thai === filter);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#03599d] pb-3 mb-6">
        <h1 className="font-oswald uppercase text-3xl font-bold text-[#03599d] flex items-center gap-2">
          <Ticket className="w-7 h-7" /> Vé của tôi
        </h1>
        <div className="flex flex-wrap gap-2">
          {[
            { k: 'all', l: 'Tất cả' },
            { k: 'cho_thanh_toan', l: 'Chờ thanh toán' },
            { k: 'da_thanh_toan', l: 'Đã thanh toán' },
            { k: 'da_su_dung', l: 'Đã sử dụng' },
            { k: 'da_huy', l: 'Đã hủy' },
          ].map((t) => (
            <button
              key={t.k}
              onClick={() => setFilter(t.k)}
              className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer ${
                filter === t.k ? 'bg-[#03599d] text-white' : 'bg-slate-100 text-slate-700 hover:bg-sky-50'
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-400">Đang tải danh sách vé...</div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300">
          <p className="text-slate-600 font-medium">Chưa có đơn vé nào ở trạng thái này.</p>
          <Link to="/" className="inline-block mt-4 btn-beta px-5 py-2 rounded-lg font-oswald uppercase text-sm font-bold">Đặt vé ngay</Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((o) => {
            const st = ORDER_STATUS_META[o.trang_thai] || ORDER_STATUS_META.het_han;
            return (
              <div key={o.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row gap-5">
                <img src={o.poster} alt={o.ten_phim} className="w-24 h-36 rounded-xl object-cover shadow shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-oswald uppercase text-xl font-bold text-[#03599d]">{o.ten_phim}</h3>
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${st.cls}`}>{st.label}</span>
                  </div>
                  <p className="text-sm text-slate-600">
                    <strong>{o.ten_chi_nhanh}</strong> • {o.ten_phong} • Suất: <strong>{formatDateTimeVN(o.gio_bat_dau)}</strong>
                  </p>
                  <p className="text-sm text-slate-600">
                    Mã đặt vé: <strong className="font-mono text-[#03599d]">{o.ma_dat_ve}</strong> • Ghế: <strong>{o.tickets.map((t) => `${t.hang}${t.so}`).join(', ')}</strong>
                  </p>
                  {o.combos?.length > 0 && (
                    <p className="text-sm text-slate-600">
                      Combo: {o.combos.map((c) => `${c.so_luong}x ${c.ten} (${c.da_giao ? 'Đã nhận' : 'Chưa nhận'})`).join(', ')}
                    </p>
                  )}
                  <p className="text-sm">
                    Tổng tiền: <strong className="text-[#f97316] font-oswald text-lg">{formatMoney(o.tong_tien)}</strong>
                    {o.giam_gia > 0 && <span className="text-xs text-emerald-700 ml-2">(Đã giảm {formatMoney(o.giam_gia)})</span>}
                  </p>
                  {o.refund && (
                    <div className="mt-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      <strong>Hoàn tiền:</strong> {formatMoney(o.refund.so_tien_hoan)} (phí hủy {formatMoney(o.refund.phi_huy)}) — Trạng thái:{' '}
                      <strong className={o.refund.trang_thai === 'da_hoan_tien' ? 'text-emerald-700' : 'text-amber-700'}>
                        {o.refund.trang_thai === 'da_hoan_tien' ? 'Đã hoàn tiền' : 'Chờ xử lý'}
                      </strong>
                    </div>
                  )}
                </div>
                <div className="flex md:flex-col gap-2 justify-center shrink-0">
                  {o.trang_thai === 'cho_thanh_toan' && (
                    <Link
                      to={`/dat-ve/${o.suat_chieu_id}?orderId=${o.id}`}
                      className="btn-beta px-4 py-2 rounded-lg text-xs font-oswald uppercase font-bold flex items-center justify-center gap-1.5"
                    >
                      <CreditCard className="w-4 h-4" /> Thanh toán tiếp
                    </Link>
                  )}
                  {['da_thanh_toan', 'da_su_dung'].includes(o.trang_thai) && (
                    <button
                      onClick={() => setQrOrder(o)}
                      className="btn-beta px-4 py-2 rounded-lg text-xs font-oswald uppercase font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <QrCode className="w-4 h-4" /> Mã QR / In vé
                    </button>
                  )}
                  {o.trang_thai === 'da_thanh_toan' && (
                    <button
                      onClick={() => openCancelModal(o)}
                      className="px-4 py-2 rounded-lg border border-red-300 text-red-600 hover:bg-red-50 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" /> Hủy vé
                    </button>
                  )}
                  {o.trang_thai === 'da_su_dung' && (
                    <Link
                      to={`/phim/${o.phim_id}`}
                      className="btn-beta-outline px-4 py-2 rounded-lg text-xs font-oswald uppercase font-bold text-center"
                    >
                      Đánh giá phim
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Continue payment modal */}
      {payModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-oswald uppercase text-xl font-bold text-[#03599d] flex items-center gap-2">
              <CreditCard className="w-5 h-5" /> Tiếp tục thanh toán
            </h3>
            <div className="bg-slate-50 rounded-xl p-3.5 text-sm space-y-1">
              <p><span className="text-slate-500">Phim:</span> <strong className="text-slate-800">{payModal.ten_phim}</strong></p>
              <p><span className="text-slate-500">Mã đặt vé:</span> <strong className="font-mono text-[#03599d]">{payModal.ma_dat_ve}</strong></p>
              <p><span className="text-slate-500">Số tiền cần thanh toán:</span> <strong className="text-[#f97316]">{formatMoney(payModal.tong_tien)}</strong></p>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Phương thức thanh toán</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="vnpay_sandbox">VNPay Sandbox (Thẻ / QR)</option>
                <option value="momo_mock">Ví MoMo</option>
                <option value="zalopay_mock">Ví ZaloPay</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={paying}
                onClick={() => setPayModal(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={paying}
                onClick={confirmPay}
                className="btn-beta px-5 py-2 rounded-lg text-sm font-oswald uppercase font-bold cursor-pointer disabled:opacity-60"
              >
                {paying ? 'Đang xử lý...' : 'Xác nhận thanh toán'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel confirmation modal (FR-32) */}
      {cancelModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-oswald text-2xl uppercase font-bold text-red-600 flex items-center gap-2">
              <AlertTriangle className="w-6 h-6" /> Xác nhận hủy vé #{cancelModal.order.ma_dat_ve}
            </h3>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm space-y-1.5">
              <div className="flex justify-between"><span>Tổng tiền đã thanh toán:</span><strong>{formatMoney(cancelModal.preview.original_amount)}</strong></div>
              <div className="flex justify-between text-red-600"><span>Phí hủy ({cancelModal.preview.fee_percent}%):</span><strong>-{formatMoney(cancelModal.preview.cancel_fee)}</strong></div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-base">
                <span className="font-bold">Số tiền được hoàn:</span>
                <strong className="text-emerald-700 font-oswald text-xl">{formatMoney(cancelModal.preview.refund_amount)}</strong>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Sau khi hủy, ghế sẽ được nhả ngay, mã QR bị vô hiệu hóa và quản trị viên sẽ xử lý hoàn tiền thủ công.
            </p>
            <input
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Lý do hủy vé..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex gap-2">
              <button onClick={confirmCancel} className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-oswald uppercase font-bold text-sm cursor-pointer">
                Xác nhận hủy vé
              </button>
              <button onClick={() => setCancelModal(null)} className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-medium">
                Quay lại
              </button>
            </div>
          </div>
        </div>
      )}

      <TicketPrintModal order={qrOrder} onClose={() => setQrOrder(null)} />
    </div>
  );
}
