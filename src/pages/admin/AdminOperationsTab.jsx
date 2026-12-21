import React, { useEffect, useState } from 'react';
import { Download, Search, Eye, CheckCircle2, X } from 'lucide-react';
import { apiFetch, downloadWithAuth, formatMoney, formatDateTimeVN, ORDER_STATUS_META } from '../../api';
import { useApp } from '../../context/AppContext';

export default function AdminOperationsTab({ branches }) {
  const { showToast } = useApp();
  const [sub, setSub] = useState('orders'); // orders | refunds | txns
  const [orders, setOrders] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [txns, setTxns] = useState([]);
  const [filters, setFilters] = useState({ branchId: '', status: 'all', channel: 'all', search: '' });
  const [detail, setDetail] = useState(null);

  const loadOrders = () => {
    const p = new URLSearchParams();
    if (filters.branchId) p.set('branchId', filters.branchId);
    if (filters.status !== 'all') p.set('status', filters.status);
    if (filters.channel !== 'all') p.set('channel', filters.channel);
    if (filters.search.trim()) p.set('search', filters.search.trim());
    apiFetch(`/api/admin/orders?${p.toString()}`).then(setOrders).catch(() => {});
  };

  const loadRefunds = () => apiFetch('/api/admin/refunds').then(setRefunds).catch(() => {});
  const loadTxns = () => apiFetch('/api/admin/transactions').then(setTxns).catch(() => {});

  useEffect(() => {
    if (sub === 'orders') loadOrders();
    if (sub === 'refunds') loadRefunds();
    if (sub === 'txns') loadTxns();
  }, [sub, filters]);

  const handleCompleteRefund = async (id) => {
    try {
      await apiFetch(`/api/admin/refunds/${id}/complete`, { method: 'POST' });
      showToast('Đã xác nhận hoàn tiền và gửi email cho khách hàng (FR-34).');
      loadRefunds();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const openDetail = async (id) => {
    const d = await apiFetch(`/api/admin/orders/${id}`);
    setDetail(d);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {[
            { k: 'orders', l: 'Danh sách đơn hàng' },
            { k: 'refunds', l: 'Yêu cầu hoàn tiền' },
            { k: 'txns', l: 'Giao dịch thanh toán' },
          ].map((t) => (
            <button
              key={t.k}
              onClick={() => setSub(t.k)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase cursor-pointer ${sub === t.k ? 'bg-[#03599d] text-white' : 'bg-slate-100 text-slate-700'}`}
            >
              {t.l}
            </button>
          ))}
        </div>
        {sub === 'orders' && (
          <button
            onClick={() => downloadWithAuth('/api/admin/orders/export/xlsx', 'TLU_Cinema_DonHang.xlsx').then(() => showToast('Đã xuất file Excel đơn hàng!'))}
            className="btn-beta px-4 py-1.5 rounded-lg text-xs font-oswald uppercase font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Xuất Excel (FR-39)
          </button>
        )}
      </div>

      {sub === 'orders' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                placeholder="Mã vé / email / tên..."
                className="w-full pl-8 pr-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
              />
            </div>
            <select value={filters.branchId} onChange={(e) => setFilters({ ...filters, branchId: e.target.value })} className="px-2 py-1.5 rounded border border-slate-300 bg-white text-xs">
              <option value="">Tất cả chi nhánh</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.ten}</option>)}
            </select>
            <select value={filters.channel} onChange={(e) => setFilters({ ...filters, channel: e.target.value })} className="px-2 py-1.5 rounded border border-slate-300 bg-white text-xs">
              <option value="all">Mọi kênh bán</option>
              <option value="online">Online</option>
              <option value="tai_quay">Tại quầy</option>
            </select>
            <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className="px-2 py-1.5 rounded border border-slate-300 bg-white text-xs">
              <option value="all">Mọi trạng thái</option>
              <option value="da_thanh_toan">Đã thanh toán</option>
              <option value="da_su_dung">Đã sử dụng</option>
              <option value="cho_thanh_toan">Chờ thanh toán</option>
              <option value="da_huy">Đã hủy</option>
              <option value="het_han">Hết hạn</option>
            </select>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5 text-left">Mã vé</th>
                  <th className="px-3 py-2.5 text-left">Khách hàng</th>
                  <th className="px-3 py-2.5 text-left">Phim / Chi nhánh</th>
                  <th className="px-3 py-2.5 text-center">Kênh</th>
                  <th className="px-3 py-2.5 text-right">Tổng tiền</th>
                  <th className="px-3 py-2.5 text-center">Trạng thái</th>
                  <th className="px-3 py-2.5 text-center">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-sky-50/40">
                    <td className="px-3 py-2.5 font-mono font-bold text-[#03599d]">{o.ma_dat_ve}</td>
                    <td className="px-3 py-2.5">{o.ten_khach}<br /><span className="text-slate-400">{o.email_khach}</span></td>
                    <td className="px-3 py-2.5"><strong>{o.ten_phim}</strong><br /><span className="text-slate-500">{o.ten_chi_nhanh} • {formatDateTimeVN(o.gio_bat_dau)}</span></td>
                    <td className="px-3 py-2.5 text-center">{o.kenh_ban === 'tai_quay' ? 'Tại quầy' : 'Online'}</td>
                    <td className="px-3 py-2.5 text-right font-bold">{formatMoney(o.tong_tien)}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full font-bold border ${ORDER_STATUS_META[o.trang_thai]?.cls}`}>
                        {ORDER_STATUS_META[o.trang_thai]?.label}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button onClick={() => openDetail(o.id)} className="text-[#03599d] hover:underline inline-flex items-center gap-1 cursor-pointer">
                        <Eye className="w-3.5 h-3.5" /> Xem
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {sub === 'refunds' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5 text-left">Mã đơn</th>
                <th className="px-3 py-2.5 text-left">Khách hàng</th>
                <th className="px-3 py-2.5 text-left">Lý do</th>
                <th className="px-3 py-2.5 text-right">Gốc / Phí</th>
                <th className="px-3 py-2.5 text-right">Cần hoàn</th>
                <th className="px-3 py-2.5 text-center">Trạng thái</th>
                <th className="px-3 py-2.5 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {refunds.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2.5 font-mono font-bold text-[#03599d]">{r.ma_dat_ve}</td>
                  <td className="px-3 py-2.5">{r.ten_khach_hang}<br /><span className="text-slate-400">{r.email_khach_hang}</span></td>
                  <td className="px-3 py-2.5 max-w-xs">{r.ly_do}</td>
                  <td className="px-3 py-2.5 text-right">{formatMoney(r.so_tien_goc)}<br /><span className="text-red-500">-{formatMoney(r.phi_huy)}</span></td>
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-700">{formatMoney(r.so_tien_hoan)}</td>
                  <td className="px-3 py-2.5 text-center">
                    <span className={`px-2 py-0.5 rounded-full font-bold ${r.trang_thai === 'da_hoan_tien' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {r.trang_thai === 'da_hoan_tien' ? 'Đã hoàn tiền' : 'Chờ xử lý'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {r.trang_thai === 'cho_xu_ly' ? (
                      <button onClick={() => handleCompleteRefund(r.id)} className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Đã hoàn
                      </button>
                    ) : (
                      <span className="text-slate-400">{r.ten_nguoi_xu_ly}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sub === 'txns' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5 text-left">Mã giao dịch</th>
                <th className="px-3 py-2.5 text-left">Mã đơn</th>
                <th className="px-3 py-2.5 text-center">Phương thức</th>
                <th className="px-3 py-2.5 text-right">Số tiền</th>
                <th className="px-3 py-2.5 text-center">Trạng thái</th>
                <th className="px-3 py-2.5 text-left">Thời gian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {txns.map((t) => (
                <tr key={t.id}>
                  <td className="px-3 py-2.5 font-mono font-bold">{t.ma_giao_dich}</td>
                  <td className="px-3 py-2.5 font-mono text-[#03599d]">{t.ma_dat_ve}</td>
                  <td className="px-3 py-2.5 text-center">{t.phuong_thuc}</td>
                  <td className="px-3 py-2.5 text-right font-bold">{formatMoney(t.so_tien)}</td>
                  <td className="px-3 py-2.5 text-center">
                    <span className={`px-2 py-0.5 rounded-full font-bold ${t.trang_thai === 'thanh_cong' ? 'bg-emerald-100 text-emerald-700' : t.trang_thai === 'that_bai' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                      {t.trang_thai}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-slate-500">{formatDateTimeVN(t.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Order detail modal (FR-37) */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl p-6 space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-oswald text-2xl font-bold text-[#03599d] uppercase">Chi tiết đơn #{detail.ma_dat_ve}</h3>
              <button onClick={() => setDetail(null)} className="p-1 hover:bg-slate-100 rounded"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-lg">
              <p><strong>Phim:</strong> {detail.ten_phim}</p>
              <p><strong>Rạp / Phòng:</strong> {detail.ten_chi_nhanh} • {detail.ten_phong}</p>
              <p><strong>Khách:</strong> {detail.ten_khach_hang || detail.ten_khach_le}</p>
              <p><strong>Nhân viên bán:</strong> {detail.ten_nhan_vien || 'Đặt online'}</p>
              <p><strong>Vé ({detail.tickets.length}):</strong> {detail.tickets.map((t) => `${t.hang}${t.so}`).join(', ')}</p>
              <p><strong>Tổng tiền:</strong> <strong className="text-[#f97316]">{formatMoney(detail.tong_tien)}</strong></p>
            </div>
            <div>
              <h4 className="font-bold text-xs uppercase text-slate-500 mb-1">Lịch sử trạng thái</h4>
              <ul className="space-y-1 text-xs">
                {detail.history.map((h) => (
                  <li key={h.id} className="bg-slate-50 px-3 py-1.5 rounded flex justify-between">
                    <span><strong>{h.trang_thai_moi}</strong> — {h.ghi_chu} ({h.nguoi_thuc_hien})</span>
                    <span className="text-slate-400">{formatDateTimeVN(h.created_at)}</span>
                  </li>
                ))}
              </ul>
            </div>
            {detail.printLogs?.length > 0 && (
              <div>
                <h4 className="font-bold text-xs uppercase text-slate-500 mb-1">Lịch sử in vé (BR-12: {detail.printLogs.length} lượt)</h4>
                <ul className="space-y-1 text-xs">
                  {detail.printLogs.map((l) => (
                    <li key={l.id} className="bg-amber-50 px-3 py-1 rounded">
                      Ghế {l.hang}{l.so} — in bởi <strong>{l.ten_nhan_vien}</strong> lúc {formatDateTimeVN(l.thoi_diem_in)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
