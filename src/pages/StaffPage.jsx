import React, { useEffect, useState, useMemo } from 'react';
import {
  Search, QrCode, Printer, CheckCircle2, Popcorn, Store,
  Banknote, Smartphone, Plus, Minus, ShieldAlert,
} from 'lucide-react';
import { apiFetch, formatMoney, formatDateTimeVN, formatTimeVN, getNextDays, ORDER_STATUS_META } from '../api';
import { useApp } from '../context/AppContext';
import TicketPrintModal from '../components/TicketPrintModal';

export default function StaffPage() {
  const { user, branches, showToast } = useApp();
  const [tab, setTab] = useState('lookup'); // lookup | pos
  const [searchCode, setSearchCode] = useState('');
  const [foundOrder, setFoundOrder] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [printOrder, setPrintOrder] = useState(null);

  // POS states
  const days = getNextDays(4);
  const [posBranchId, setPosBranchId] = useState(user?.chi_nhanh_id || branches[0]?.id || 1);
  const [posDate, setPosDate] = useState(days[0].iso);
  const [showtimes, setShowtimes] = useState([]);
  const [selectedShowId, setSelectedShowId] = useState('');
  const [seatData, setSeatData] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [combos, setCombos] = useState([]);
  const [comboQty, setComboQty] = useState({});
  const [promoCode, setPromoCode] = useState('');
  const [customerName, setCustomerName] = useState('Khách mua tại quầy');
  const [payMethod, setPayMethod] = useState('tien_mat');
  const [posBusy, setPosBusy] = useState(false);

  const loadRecent = () => {
    const q = user?.vai_tro === 'quan_tri' ? '' : `?branchId=${user?.chi_nhanh_id}`;
    apiFetch(`/api/staff/orders${q}`).then(setRecentOrders).catch(() => {});
  };

  useEffect(() => {
    if (!user || !['nhan_vien', 'quan_tri'].includes(user.vai_tro)) return;
    if (user.chi_nhanh_id) setPosBranchId(user.chi_nhanh_id);
    loadRecent();
    apiFetch('/api/combos').then(setCombos).catch(() => {});
  }, [user]);

  useEffect(() => {
    if (tab !== 'pos' || !posBranchId) return;
    apiFetch(`/api/showtimes?branchId=${posBranchId}&date=${posDate}`)
      .then((list) => {
        setShowtimes(list);
        setSelectedShowId(list[0]?.id ? String(list[0].id) : '');
      })
      .catch(() => setShowtimes([]));
  }, [tab, posBranchId, posDate]);

  useEffect(() => {
    if (!selectedShowId) { setSeatData(null); return; }
    setSelectedSeats([]);
    apiFetch(`/api/showtimes/${selectedShowId}/seats`).then(setSeatData).catch(() => setSeatData(null));
  }, [selectedShowId]);

  if (!user || !['nhan_vien', 'quan_tri'].includes(user.vai_tro)) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <ShieldAlert className="w-12 h-12 text-amber-500 mx-auto mb-3" />
        <h1 className="font-oswald text-2xl font-bold uppercase text-slate-800">Khu vực dành cho nhân viên rạp</h1>
        <p className="text-sm text-slate-600 mt-2">Vui lòng đăng nhập bằng tài khoản nhân viên hoặc quản trị viên.</p>
      </div>
    );
  }

  const handleLookup = async (e) => {
    e?.preventDefault();
    if (!searchCode.trim()) return;
    try {
      const order = await apiFetch(`/api/staff/lookup?q=${encodeURIComponent(searchCode.trim())}`);
      setFoundOrder(order);
      showToast(`Đã tìm thấy đơn #${order.ma_dat_ve}`);
    } catch (err) {
      setFoundOrder(null);
      showToast(err.message, 'error');
    }
  };

  const handleCheckin = async () => {
    if (!foundOrder) return;
    try {
      const res = await apiFetch(`/api/staff/orders/${foundOrder.id}/checkin`, { method: 'POST' });
      setFoundOrder(res.order);
      loadRecent();
      showToast(res.message);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeliverCombo = async (comboDetailId) => {
    if (!foundOrder) return;
    try {
      const res = await apiFetch(`/api/staff/orders/${foundOrder.id}/combos/${comboDetailId}/deliver`, { method: 'POST' });
      setFoundOrder(res.order);
      showToast(res.message);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const recordPrint = async (orderId) => {
    try {
      const res = await apiFetch(`/api/staff/orders/${orderId}/print`, { method: 'POST' });
      if (foundOrder?.id === orderId) setFoundOrder(res.order);
      showToast('Đã ghi nhận lần in vé (BR-12).');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const rowsGrouped = useMemo(() => {
    if (!seatData?.seats) return [];
    const map = {};
    for (const s of seatData.seats) {
      if (!map[s.hang]) map[s.hang] = [];
      map[s.hang].push(s);
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [seatData]);

  const togglePosSeat = (seat) => {
    if (seat.status !== 'trong') return;
    setSelectedSeats((prev) => {
      if (prev.some((s) => s.id === seat.id)) return prev.filter((s) => s.id !== seat.id);
      if (prev.length >= 8) { showToast('Tối đa 8 ghế/đơn.', 'error'); return prev; }
      return [...prev, seat];
    });
  };

  const posSeatTotal = selectedSeats.reduce((s, x) => s + x.gia, 0);
  const posComboTotal = combos.reduce((s, c) => s + c.gia * (comboQty[c.id] || 0), 0);

  const handlePosCheckout = async () => {
    if (!selectedShowId || selectedSeats.length === 0) {
      showToast('Vui lòng chọn suất chiếu và ít nhất 1 ghế.', 'error');
      return;
    }
    setPosBusy(true);
    try {
      const comboPayload = Object.entries(comboQty).filter(([, q]) => q > 0).map(([id, q]) => ({ combo_id: Number(id), so_luong: q }));
      const order = await apiFetch('/api/staff/pos-orders', {
        method: 'POST',
        body: JSON.stringify({
          suat_chieu_id: Number(selectedShowId),
          seat_ids: selectedSeats.map((s) => s.id),
          combos: comboPayload,
          promo_code: promoCode.trim(),
          phuong_thuc: payMethod,
          ten_khach_le: customerName,
        }),
      });
      showToast(`Xuất vé tại quầy thành công! Mã đơn #${order.ma_dat_ve}`);
      setPrintOrder(order);
      setSelectedSeats([]);
      setComboQty({});
      setPromoCode('');
      loadRecent();
      // Refresh seat map immediately
      apiFetch(`/api/showtimes/${selectedShowId}/seats`).then(setSeatData).catch(() => {});
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setPosBusy(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#03599d] pb-4 mb-6">
        <div>
          <h1 className="font-oswald uppercase text-3xl font-bold text-[#03599d] flex items-center gap-2">
            <Store className="w-7 h-7 text-amber-500" /> Quầy bán vé & Soát vé
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Nhân viên: <strong>{user.ho_ten}</strong> • Chi nhánh phụ trách:{' '}
            <strong className="text-[#03599d]">{user.ten_chi_nhanh || 'Toàn hệ thống (Quản trị)'}</strong>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('lookup')}
            className={`px-4 py-2 rounded-lg font-oswald uppercase font-bold text-sm cursor-pointer ${tab === 'lookup' ? 'bg-[#03599d] text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Tra cứu & Soát vé
          </button>
          <button
            onClick={() => setTab('pos')}
            className={`px-4 py-2 rounded-lg font-oswald uppercase font-bold text-sm cursor-pointer ${tab === 'pos' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            Bán vé tại quầy (POS)
          </button>
        </div>
      </div>

      {/* TAB 1: Lookup, Check-in, Reprint, Deliver Combo */}
      {tab === 'lookup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <form onSubmit={handleLookup} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex gap-2">
              <div className="relative flex-1">
                <QrCode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value)}
                  placeholder="Nhập mã đặt vé (VD: TLUPAID3) hoặc quét mã QR..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm font-mono uppercase focus:outline-none focus:border-[#03599d]"
                />
              </div>
              <button className="btn-beta px-5 py-2.5 rounded-lg font-oswald uppercase font-bold text-sm flex items-center gap-1.5 cursor-pointer">
                <Search className="w-4 h-4" /> Tra cứu
              </button>
            </form>

            {foundOrder ? (
              <div className="bg-white rounded-2xl border-2 border-[#03599d]/30 p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div>
                    <p className="text-xs text-slate-500">Mã đặt vé</p>
                    <h3 className="font-mono font-bold text-2xl text-[#03599d]">{foundOrder.ma_dat_ve}</h3>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold border ${ORDER_STATUS_META[foundOrder.trang_thai]?.cls}`}>
                    {ORDER_STATUS_META[foundOrder.trang_thai]?.label}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                  <p><strong>Phim:</strong> {foundOrder.ten_phim}</p>
                  <p><strong>Độ tuổi:</strong> <span className={`px-1.5 py-0.5 rounded text-xs font-bold age-badge-${foundOrder.do_tuoi}`}>{foundOrder.do_tuoi}</span></p>
                  <p><strong>Phòng:</strong> {foundOrder.ten_phong}</p>
                  <p><strong>Suất chiếu:</strong> {formatDateTimeVN(foundOrder.gio_bat_dau)}</p>
                  <p><strong>Khách:</strong> {foundOrder.ten_khach_hang || foundOrder.ten_khach_le || 'Khách lẻ'}</p>
                  <p><strong>Tổng tiền:</strong> <span className="text-[#f97316] font-bold">{formatMoney(foundOrder.tong_tien)}</span></p>
                  <p className="col-span-2">
                    <strong>Ghế ({foundOrder.tickets.length}):</strong>{' '}
                    {foundOrder.tickets.map((t) => `${t.hang}${t.so} (in ${t.so_lan_in} lần)`).join(', ')}
                  </p>
                </div>

                {foundOrder.do_tuoi !== 'P' && (
                  <p className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-2.5">
                    Lưu ý BR-03: Phim giới hạn độ tuổi <strong>{foundOrder.do_tuoi}</strong> — vui lòng kiểm tra giấy tờ tùy thân khi soát vé.
                  </p>
                )}

                {foundOrder.combos?.length > 0 && (
                  <div className="bg-slate-50 rounded-xl p-3 space-y-2 border border-slate-200">
                    <p className="text-xs font-bold uppercase text-slate-600 flex items-center gap-1"><Popcorn className="w-4 h-4 text-[#f97316]" /> Combo bắp nước (FR-51)</p>
                    {foundOrder.combos.map((c) => (
                      <div key={c.id} className="flex items-center justify-between text-sm">
                        <span>{c.so_luong}x <strong>{c.ten}</strong></span>
                        {c.da_giao ? (
                          <span className="text-xs text-emerald-700 font-bold flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Đã giao</span>
                        ) : (
                          <button
                            onClick={() => handleDeliverCombo(c.id)}
                            className="text-xs px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                          >
                            Xác nhận đã giao
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    disabled={foundOrder.trang_thai !== 'da_thanh_toan'}
                    onClick={handleCheckin}
                    className="flex-1 btn-beta py-2.5 rounded-lg font-oswald uppercase font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Soát vé vào phòng
                  </button>
                  <button
                    disabled={!['da_thanh_toan', 'da_su_dung'].includes(foundOrder.trang_thai)}
                    onClick={() => setPrintOrder(foundOrder)}
                    className="px-5 py-2.5 rounded-lg border-2 border-[#03599d] text-[#03599d] hover:bg-sky-50 font-oswald uppercase font-bold text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" /> In / In lại vé
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-slate-500 text-sm">
                Nhập mã đặt vé (ví dụ <code>TLUPAID3</code>) hoặc chọn một đơn ở danh sách bên phải để thao tác.
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-4 py-3 bg-[#f8f9fb] border-b border-slate-200 font-oswald uppercase font-bold text-[#03599d]">
                Đơn gần đây tại chi nhánh
              </div>
              <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
                {recentOrders.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => { setSearchCode(r.ma_dat_ve); apiFetch(`/api/staff/lookup?q=${r.ma_dat_ve}`).then(setFoundOrder).catch(() => {}); }}
                    className="w-full p-3.5 hover:bg-sky-50 text-left flex items-center justify-between gap-2 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-sm text-[#03599d]">{r.ma_dat_ve} <span className="font-sans text-xs font-normal text-slate-500">({r.kenh_ban === 'tai_quay' ? 'Tại quầy' : 'Online'})</span></p>
                      <p className="text-xs text-slate-600 truncate">{r.ten_phim} • {formatDateTimeVN(r.gio_bat_dau)}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-slate-800">{formatMoney(r.tong_tien)}</p>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${ORDER_STATUS_META[r.trang_thai]?.cls}`}>
                        {ORDER_STATUS_META[r.trang_thai]?.label}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: POS Counter Sale (FR-27..FR-30) */}
      {tab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">Chi nhánh</label>
                <select
                  disabled={user.vai_tro === 'nhan_vien'}
                  value={posBranchId}
                  onChange={(e) => setPosBranchId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100"
                >
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.ten}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">Ngày chiếu</label>
                <select value={posDate} onChange={(e) => setPosDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                  {days.map((d) => <option key={d.iso} value={d.iso}>{d.label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">Suất chiếu</label>
                <select value={selectedShowId} onChange={(e) => setSelectedShowId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                  {showtimes.length === 0 && <option value="">Không có suất</option>}
                  {showtimes.map((s) => (
                    <option key={s.id} value={s.id}>{formatTimeVN(s.gio_bat_dau)} — {s.ten_phim} ({s.ghe_con_trong} trống)</option>
                  ))}
                </select>
              </div>
            </div>

            {seatData && (
              <div className="bg-white p-5 rounded-xl border border-slate-200 overflow-x-auto">
                <p className="text-center font-oswald uppercase text-xs tracking-[0.25em] text-slate-400 mb-3">Màn hình — {seatData.showtime.ten_phong}</p>
                <div className="space-y-1.5 flex flex-col items-center min-w-[420px]">
                  {rowsGrouped.map(([rowLabel, rowSeats]) => (
                    <div key={rowLabel} className="flex items-center gap-1.5">
                      <span className="w-5 text-xs font-bold text-slate-400">{rowLabel}</span>
                      {rowSeats.map((s) => {
                        const sel = selectedSeats.some((x) => x.id === s.id);
                        let cls = s.loai_ghe === 'vip' ? 'bg-amber-50 border-2 border-amber-400 text-amber-900' : 'bg-slate-200 border border-slate-300';
                        if (sel) cls = 'bg-[#03599d] text-white border-[#024276]';
                        else if (s.status !== 'trong') cls = 'bg-slate-500 text-white/60 cursor-not-allowed';
                        return (
                          <button
                            key={s.id}
                            disabled={s.status !== 'trong'}
                            onClick={() => togglePosSeat(s)}
                            className={`w-8 h-8 rounded text-[10px] font-bold ${cls}`}
                          >
                            {s.hang}{s.so}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <p className="font-oswald uppercase text-sm font-bold text-[#03599d] mb-2">Thêm combo bắp nước</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {combos.map((c) => (
                  <div key={c.id} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 text-xs">
                    <div>
                      <strong className="text-slate-800">{c.ten}</strong>
                      <p className="text-[#f97316] font-bold">{formatMoney(c.gia)}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => setComboQty((p) => ({ ...p, [c.id]: Math.max(0, (p[c.id] || 0) - 1) }))} className="w-6 h-6 rounded-full border flex items-center justify-center"><Minus className="w-3 h-3" /></button>
                      <span className="w-4 text-center font-bold">{comboQty[c.id] || 0}</span>
                      <button onClick={() => setComboQty((p) => ({ ...p, [c.id]: (p[c.id] || 0) + 1 }))} className="w-6 h-6 rounded-full bg-[#03599d] text-white flex items-center justify-center"><Plus className="w-3 h-3" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-md space-y-3 sticky top-24">
              <h3 className="font-oswald uppercase text-xl font-bold text-[#03599d] border-b pb-2">Hóa đơn tại quầy</h3>
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Tên khách hàng"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <input
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="Mã giảm giá (nếu có)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono uppercase"
              />
              <div className="text-sm space-y-1">
                <div className="flex justify-between"><span>Ghế ({selectedSeats.length}):</span><strong>{selectedSeats.map((s) => `${s.hang}${s.so}`).join(', ') || '-'}</strong></div>
                <div className="flex justify-between"><span>Tiền vé:</span><strong>{formatMoney(posSeatTotal)}</strong></div>
                <div className="flex justify-between"><span>Combo:</span><strong>{formatMoney(posComboTotal)}</strong></div>
                <div className="flex justify-between pt-2 border-t text-base">
                  <strong>Tổng dự kiến:</strong>
                  <span className="font-oswald text-2xl font-bold text-[#f97316]">{formatMoney(posSeatTotal + posComboTotal)}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setPayMethod('tien_mat')} className={`py-2 px-3 rounded-lg border-2 text-xs font-bold flex items-center justify-center gap-1 ${payMethod === 'tien_mat' ? 'border-[#03599d] bg-sky-50 text-[#03599d]' : 'border-slate-200'}`}>
                  <Banknote className="w-4 h-4" /> Tiền mặt
                </button>
                <button onClick={() => setPayMethod('qr_tai_quay')} className={`py-2 px-3 rounded-lg border-2 text-xs font-bold flex items-center justify-center gap-1 ${payMethod === 'qr_tai_quay' ? 'border-[#03599d] bg-sky-50 text-[#03599d]' : 'border-slate-200'}`}>
                  <Smartphone className="w-4 h-4" /> Quét QR
                </button>
              </div>
              <button
                disabled={posBusy || selectedSeats.length === 0}
                onClick={handlePosCheckout}
                className="w-full btn-beta py-3 rounded-lg font-oswald uppercase font-bold tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Thu tiền & Xuất vé ngay
              </button>
            </div>
          </div>
        </div>
      )}

      <TicketPrintModal
        order={printOrder}
        onClose={() => setPrintOrder(null)}
        onPrinted={printOrder ? () => recordPrint(printOrder.id) : null}
      />
    </div>
  );
}
