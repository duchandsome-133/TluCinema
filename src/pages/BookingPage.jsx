import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Clock, Popcorn, Tag, CreditCard, CheckCircle2, XCircle,
  ArrowLeft, ShieldCheck, AlertTriangle, Plus, Minus,
} from 'lucide-react';
import { apiFetch, formatMoney, formatDateTimeVN } from '../api';
import { useApp } from '../context/AppContext';

export default function BookingPage() {
  const { showtimeId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const resumeOrderId = searchParams.get('orderId');
  const { user, showToast } = useApp();

  const [step, setStep] = useState(1); // 1: seats+combo, 2: payment sandbox, 3: success
  const [showtime, setShowtime] = useState(null);
  const [seats, setSeats] = useState([]);
  const [combos, setCombos] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [comboQty, setComboQty] = useState({});
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [heldOrder, setHeldOrder] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [paymentMethod, setPaymentMethod] = useState('vnpay_sandbox');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [qrImg, setQrImg] = useState('');

  const loadSeatMap = async () => {
    setLoading(true);
    try {
      const [seatData, comboList] = await Promise.all([
        apiFetch(`/api/showtimes/${showtimeId}/seats`),
        apiFetch('/api/combos'),
      ]);
      setShowtime(seatData.showtime);
      setSeats(seatData.seats);
      setCombos(comboList);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSeatMap();
  }, [showtimeId]);

  // Resume pending order payment when navigated from My Tickets (?orderId=...)
  useEffect(() => {
    if (!resumeOrderId || !user) return;
    apiFetch('/api/my-orders')
      .then((list) => {
        const found = (list || []).find((o) => String(o.id) === String(resumeOrderId));
        if (!found) {
          showToast('Không tìm thấy đơn hàng cần thanh toán.', 'error');
          return;
        }
        if (found.trang_thai !== 'cho_thanh_toan') {
          showToast('Đơn hàng này đã hết hạn, đã hủy hoặc đã thanh toán.', 'error');
          return;
        }
        setHeldOrder(found);
        setStep(2);
      })
      .catch((err) => showToast(err.message, 'error'));
  }, [resumeOrderId, user]);

  // Countdown timer for 10-minute seat hold (FR-11)
  useEffect(() => {
    if (step !== 2 || !heldOrder?.han_giu_ghe) return;
    const calc = () => {
      const exp = new Date(heldOrder.han_giu_ghe.replace(' ', 'T')).getTime();
      const diff = Math.max(0, Math.floor((exp - Date.now()) / 1000));
      setSecondsLeft(diff);
      if (diff === 0) {
        showToast('Hết 10 phút giữ ghế! Ghế đã được tự động nhả lại.', 'error');
        setHeldOrder(null);
        setSelectedSeats([]);
        setStep(1);
        loadSeatMap();
      }
    };
    calc();
    const timer = setInterval(calc, 1000);
    return () => clearInterval(timer);
  }, [step, heldOrder]);

  const rowsGrouped = useMemo(() => {
    const map = {};
    for (const s of seats) {
      if (!map[s.hang]) map[s.hang] = [];
      map[s.hang].push(s);
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [seats]);

  const toggleSeat = (seat) => {
    if (seat.status !== 'trong') return;
    setSelectedSeats((prev) => {
      if (prev.some((s) => s.id === seat.id)) {
        return prev.filter((s) => s.id !== seat.id);
      }
      if (prev.length >= 8) {
        showToast('Mỗi đơn hàng chỉ được chọn tối đa 8 ghế.', 'error');
        return prev;
      }
      return [...prev, seat];
    });
  };

  const seatTotal = selectedSeats.reduce((sum, s) => sum + s.gia, 0);
  const comboTotal = combos.reduce((sum, c) => sum + c.gia * (comboQty[c.id] || 0), 0);
  const subtotal = seatTotal + comboTotal;
  const discountAmount = appliedPromo ? appliedPromo.discount : 0;
  const grandTotal = Math.max(0, subtotal - discountAmount);

  const handleApplyPromo = async () => {
    if (!promoInput.trim()) {
      setAppliedPromo(null);
      return;
    }
    try {
      const res = await apiFetch('/api/promos/validate', {
        method: 'POST',
        body: JSON.stringify({ ma: promoInput.trim(), subtotal }),
      });
      setAppliedPromo({ code: res.promo.ma, discount: res.discount, mo_ta: res.promo.mo_ta });
      showToast(res.message);
    } catch (err) {
      setAppliedPromo(null);
      showToast(err.message, 'error');
    }
  };

  const handleConfirmHold = async () => {
    if (!user) {
      showToast('Vui lòng đăng nhập để giữ ghế và đặt vé.', 'error');
      navigate('/dang-nhap');
      return;
    }
    if (selectedSeats.length === 0) {
      showToast('Vui lòng chọn ít nhất 1 ghế.', 'error');
      return;
    }
    setBusy(true);
    try {
      const comboPayload = Object.entries(comboQty)
        .filter(([, q]) => q > 0)
        .map(([id, q]) => ({ combo_id: Number(id), so_luong: q }));
      const order = await apiFetch('/api/orders/hold', {
        method: 'POST',
        body: JSON.stringify({
          suat_chieu_id: Number(showtimeId),
          seat_ids: selectedSeats.map((s) => s.id),
          combos: comboPayload,
          promo_code: appliedPromo?.code || '',
        }),
      });
      setHeldOrder(order);
      setStep(2);
      showToast('Đã giữ ghế thành công trong 10 phút! Vui lòng hoàn tất thanh toán.');
    } catch (err) {
      showToast(err.message, 'error');
      loadSeatMap();
    } finally {
      setBusy(false);
    }
  };

  const handlePay = async (simulateResult) => {
    if (!heldOrder) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/orders/${heldOrder.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ phuong_thuc: paymentMethod, simulate_result: simulateResult }),
      });
      setHeldOrder(res.order);
      const qr = await apiFetch(`/api/qr/${encodeURIComponent(res.order.ma_dat_ve)}`);
      setQrImg(qr.qr);
      setStep(3);
      showToast('Thanh toán thành công! Vé điện tử đã sẵn sàng.');
    } catch (err) {
      showToast(err.message, 'error');
      setHeldOrder(null);
      setSelectedSeats([]);
      setStep(1);
      loadSeatMap();
    } finally {
      setBusy(false);
    }
  };

  const handleCancelHold = async () => {
    if (!heldOrder) return;
    try {
      await apiFetch(`/api/orders/${heldOrder.id}/cancel`, { method: 'POST', body: JSON.stringify({ ly_do: 'Hủy giữ ghế' }) });
      showToast('Đã hủy giữ ghế.');
    } catch {
      // ignore
    }
    setHeldOrder(null);
    setSelectedSeats([]);
    setStep(1);
    loadSeatMap();
  };

  const formatTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  if (loading || !showtime) {
    return <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center text-slate-400">Đang tải sơ đồ ghế...</div>;
  }

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Progress breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <button onClick={() => navigate(-1)} className="text-sm text-slate-600 hover:text-[#03599d] flex items-center gap-1 font-semibold">
          <ArrowLeft className="w-4 h-4" /> Quay lại
        </button>
        <div className="flex items-center gap-2 text-xs sm:text-sm font-oswald uppercase tracking-wide">
          <span className={`px-3 py-1 rounded-full ${step === 1 ? 'bg-[#03599d] text-white' : 'bg-emerald-100 text-emerald-700'}`}>1. Chọn ghế & Combo</span>
          <span className="text-slate-300">→</span>
          <span className={`px-3 py-1 rounded-full ${step === 2 ? 'bg-[#03599d] text-white' : step === 3 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>2. Thanh toán</span>
          <span className="text-slate-300">→</span>
          <span className={`px-3 py-1 rounded-full ${step === 3 ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}`}>3. Nhận vé QR</span>
        </div>
      </div>

      {/* STEP 1: Seat Map & Combos */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-6">
            {/* Cinema Screen + Seat Grid */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <h2 className="font-oswald uppercase text-xl font-bold text-[#03599d]">
                  Chọn ghế — {showtime.ten_phong}
                </h2>
                <span className="text-xs text-slate-500">Tối đa 8 ghế/đơn • Nhấp để chọn</span>
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center justify-center gap-4 text-xs mb-6 bg-slate-50 py-2.5 px-3 rounded-lg">
                <span className="flex items-center gap-1.5"><span className="w-5 h-5 rounded bg-slate-200 border border-slate-300 inline-block" /> Ghế thường ({formatMoney(showtime.gia_thuong)})</span>
                <span className="flex items-center gap-1.5"><span className="w-5 h-5 rounded bg-amber-100 border-2 border-amber-400 inline-block" /> Ghế VIP ({formatMoney(showtime.gia_vip)})</span>
                <span className="flex items-center gap-1.5"><span className="w-5 h-5 rounded bg-[#03599d] inline-block" /> Đang chọn</span>
                <span className="flex items-center gap-1.5"><span className="w-5 h-5 rounded bg-orange-400 inline-block" /> Đang giữ</span>
                <span className="flex items-center gap-1.5"><span className="w-5 h-5 rounded bg-slate-500 inline-block" /> Đã đặt</span>
              </div>

              {/* Screen curve */}
              <div className="mb-8 text-center">
                <div className="h-3 w-4/5 mx-auto bg-gradient-to-b from-[#03599d] to-[#3db1f3]/20 rounded-t-full shadow-sm" />
                <p className="font-oswald uppercase text-xs tracking-[0.3em] text-slate-500 mt-1">Màn hình chiếu</p>
              </div>

              {/* Seat matrix */}
              <div className="overflow-x-auto pb-2">
                <div className="min-w-[440px] space-y-2 flex flex-col items-center">
                  {rowsGrouped.map(([rowLabel, rowSeats]) => (
                    <div key={rowLabel} className="flex items-center gap-1.5 sm:gap-2">
                      <span className="w-6 text-center font-oswald font-bold text-sm text-slate-500">{rowLabel}</span>
                      {rowSeats.map((s) => {
                        const isSelected = selectedSeats.some((x) => x.id === s.id);
                        let cls = 'bg-slate-200 border border-slate-300 text-slate-700 hover:bg-sky-100 hover:border-[#03599d] cursor-pointer';
                        if (s.loai_ghe === 'vip') {
                          cls = 'bg-amber-50 border-2 border-amber-400 text-amber-900 hover:bg-amber-100 cursor-pointer';
                        }
                        if (isSelected) {
                          cls = 'bg-[#03599d] border-2 border-[#024276] text-white shadow-md scale-105 cursor-pointer';
                        } else if (s.status === 'dang_giu') {
                          cls = 'bg-orange-400 border border-orange-500 text-white cursor-not-allowed opacity-90';
                        } else if (s.status === 'da_dat') {
                          cls = 'bg-slate-500 border border-slate-600 text-white/70 cursor-not-allowed';
                        }
                        return (
                          <button
                            key={s.id}
                            type="button"
                            disabled={s.status !== 'trong'}
                            onClick={() => toggleSeat(s)}
                            title={`${s.hang}${s.so} (${s.loai_ghe === 'vip' ? 'VIP' : 'Thường'} - ${formatMoney(s.gia)})`}
                            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-md text-[11px] font-bold transition flex items-center justify-center ${cls}`}
                          >
                            {s.hang}{s.so}
                          </button>
                        );
                      })}
                      <span className="w-6 text-center font-oswald font-bold text-sm text-slate-500">{rowLabel}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Combo Bắp Nước (FR-50) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
              <h2 className="font-oswald uppercase text-xl font-bold text-[#03599d] mb-4 flex items-center gap-2">
                <Popcorn className="w-5 h-5 text-[#f97316]" /> Chọn combo bắp nước ưu đãi
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {combos.map((c) => {
                  const qty = comboQty[c.id] || 0;
                  return (
                    <div key={c.id} className={`p-3 rounded-xl border flex gap-3 items-center transition ${qty > 0 ? 'border-[#03599d] bg-sky-50/40' : 'border-slate-200'}`}>
                      <img src={c.hinh_anh} alt={c.ten} className="w-20 h-16 rounded-lg object-cover shrink-0" />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-sm text-slate-800 truncate">{c.ten}</h4>
                        <p className="text-[11px] text-slate-500 line-clamp-1">{c.mo_ta}</p>
                        <p className="font-oswald font-bold text-[#f97316] text-base">{formatMoney(c.gia)}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setComboQty((prev) => ({ ...prev, [c.id]: Math.max(0, (prev[c.id] || 0) - 1) }))}
                          className="w-7 h-7 rounded-full border border-slate-300 flex items-center justify-center hover:bg-slate-100"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-5 text-center text-sm font-bold">{qty}</span>
                        <button
                          type="button"
                          onClick={() => setComboQty((prev) => ({ ...prev, [c.id]: (prev[c.id] || 0) + 1 }))}
                          className="w-7 h-7 rounded-full bg-[#03599d] text-white flex items-center justify-center hover:bg-[#024276]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Order Summary */}
          <div className="lg:col-span-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden sticky top-28">
              <div className="flex gap-3 p-4 bg-[#f8f9fb] border-b border-slate-200">
                <img src={showtime.poster} alt={showtime.ten_phim} className="w-20 h-28 rounded-lg object-cover shadow" />
                <div className="min-w-0">
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded age-badge-${showtime.do_tuoi}`}>{showtime.do_tuoi}</span>
                  <h3 className="font-oswald font-bold text-lg text-[#03599d] uppercase leading-tight mt-1">{showtime.ten_phim}</h3>
                  <p className="text-xs text-slate-600 mt-1">{showtime.ten_chi_nhanh}</p>
                  <p className="text-xs text-slate-600">{showtime.ten_phong}</p>
                  <p className="text-xs font-bold text-slate-800 mt-0.5">{formatDateTimeVN(showtime.gio_bat_dau)}</p>
                </div>
              </div>

              <div className="p-4 space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Ghế đã chọn ({selectedSeats.length}):</span>
                  <strong className="text-[#03599d] text-right">
                    {selectedSeats.length ? selectedSeats.map((s) => `${s.hang}${s.so}`).join(', ') : 'Chưa chọn'}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tiền vé:</span>
                  <strong>{formatMoney(seatTotal)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Combo bắp nước:</span>
                  <strong>{formatMoney(comboTotal)}</strong>
                </div>

                {/* Promo input */}
                <div className="pt-2 border-t border-slate-100">
                  <label className="text-xs font-semibold text-slate-600 flex items-center gap-1 mb-1">
                    <Tag className="w-3.5 h-3.5 text-[#03599d]" /> Mã giảm giá (thử: TLUSINHVIEN)
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Nhập mã..."
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm uppercase font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-[#03599d] transition"
                    >
                      Áp dụng
                    </button>
                  </div>
                  {appliedPromo && (
                    <p className="text-xs text-emerald-700 mt-1 font-medium">
                      Đã áp dụng {appliedPromo.code}: -{formatMoney(appliedPromo.discount)}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t-2 border-dashed border-slate-200 flex justify-between items-center">
                  <span className="font-bold text-slate-800">Tổng thanh toán:</span>
                  <span className="font-oswald text-2xl font-bold text-[#f97316]">{formatMoney(grandTotal)}</span>
                </div>

                {!user && (
                  <p className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-2.5 flex items-start gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    Bạn cần đăng nhập để giữ ghế và thanh toán.
                  </p>
                )}

                <button
                  disabled={busy || selectedSeats.length === 0}
                  onClick={handleConfirmHold}
                  className="w-full btn-beta py-3 rounded-lg font-oswald uppercase font-bold tracking-wider cursor-pointer"
                >
                  {busy ? 'Đang khóa ghế...' : user ? 'Tiếp tục & Giữ ghế (10 phút)' : 'Đăng nhập để đặt vé'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Sandbox Payment Gateway (FR-14, FR-15) */}
      {step === 2 && heldOrder && (
        <div className="max-w-2xl mx-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
            <div className="bg-gradient-to-r from-[#03599d] to-[#258dcf] p-5 text-white flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase opacity-90">Cổng thanh toán thử nghiệm (Sandbox)</p>
                <h2 className="font-oswald text-2xl font-bold uppercase">Đơn #{heldOrder.ma_dat_ve}</h2>
              </div>
              <div className="bg-white/20 backdrop-blur px-4 py-2 rounded-xl flex items-center gap-2 font-oswald text-xl font-bold">
                <Clock className="w-5 h-5 text-amber-300" />
                {formatTimer(secondsLeft)}
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 text-sm space-y-1">
                <p><strong className="text-[#03599d]">Phim:</strong> {heldOrder.ten_phim}</p>
                <p><strong className="text-[#03599d]">Rạp / Phòng:</strong> {heldOrder.ten_chi_nhanh} • {heldOrder.ten_phong}</p>
                <p><strong className="text-[#03599d]">Suất chiếu:</strong> {formatDateTimeVN(heldOrder.gio_bat_dau)}</p>
                <p><strong className="text-[#03599d]">Ghế đang giữ:</strong> {heldOrder.tickets.map((t) => `${t.hang}${t.so}`).join(', ')}</p>
                {heldOrder.combos?.length > 0 && (
                  <p><strong className="text-[#03599d]">Combo:</strong> {heldOrder.combos.map((c) => `${c.so_luong}x ${c.ten}`).join(', ')}</p>
                )}
                {heldOrder.giam_gia > 0 && (
                  <p className="text-emerald-700"><strong>Giảm giá ({heldOrder.ma_khuyen_mai}):</strong> -{formatMoney(heldOrder.giam_gia)}</p>
                )}
                <p className="pt-2 border-t border-sky-200 flex justify-between items-center text-base">
                  <strong>Số tiền cần thanh toán:</strong>
                  <span className="font-oswald text-2xl font-bold text-[#f97316]">{formatMoney(heldOrder.tong_tien)}</span>
                </p>
              </div>

              <div>
                <p className="text-sm font-bold text-slate-700 mb-2">Chọn phương thức thanh toán:</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('vnpay_sandbox')}
                    className={`p-3 rounded-xl border-2 text-left transition ${paymentMethod === 'vnpay_sandbox' ? 'border-[#03599d] bg-sky-50' : 'border-slate-200'}`}
                  >
                    <div className="font-bold text-[#03599d] flex items-center gap-2"><CreditCard className="w-4 h-4" /> VNPay Sandbox</div>
                    <p className="text-xs text-slate-500 mt-0.5">ATM / QR / Ví điện tử thử nghiệm</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('gia_lap')}
                    className={`p-3 rounded-xl border-2 text-left transition ${paymentMethod === 'gia_lap' ? 'border-[#03599d] bg-sky-50' : 'border-slate-200'}`}
                  >
                    <div className="font-bold text-slate-800 flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600" /> Thanh toán giả lập</div>
                    <p className="text-xs text-slate-500 mt-0.5">Không lưu thông tin thẻ</p>
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  disabled={busy}
                  onClick={() => handlePay('success')}
                  className="flex-1 btn-beta py-3 rounded-lg font-oswald uppercase font-bold tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" /> Xác nhận thanh toán thành công
                </button>
                <button
                  disabled={busy}
                  onClick={() => handlePay('failed')}
                  className="px-4 py-3 rounded-lg border-2 border-red-300 text-red-600 hover:bg-red-50 font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" /> Giả lập thất bại
                </button>
              </div>
              <button onClick={handleCancelHold} className="w-full text-center text-xs text-slate-500 hover:text-red-600 underline">
                Hủy giữ ghế và quay lại sơ đồ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: E-Ticket Issued (FR-16, FR-17) */}
      {step === 3 && heldOrder && (
        <div className="max-w-lg mx-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden text-center">
            <div className="bg-gradient-to-r from-emerald-600 to-teal-500 p-6 text-white">
              <CheckCircle2 className="w-12 h-12 mx-auto mb-2" />
              <h2 className="font-oswald text-3xl font-bold uppercase">Đặt vé thành công!</h2>
              <p className="text-sm opacity-90 mt-1">Vé điện tử đã được lưu trong "Vé của tôi" và gửi qua email.</p>
            </div>
            <div className="p-6 space-y-4">
              {qrImg && (
                <div className="flex flex-col items-center">
                  <img src={qrImg} alt={heldOrder.ma_dat_ve} className="w-48 h-48 border-2 border-[#03599d] rounded-xl p-2 shadow-sm" />
                  <p className="font-mono font-bold text-xl text-[#03599d] mt-2 tracking-widest">{heldOrder.ma_dat_ve}</p>
                </div>
              )}
              <div className="text-left bg-slate-50 rounded-xl p-4 text-sm space-y-1.5 border border-slate-200">
                <p><strong>Phim:</strong> {heldOrder.ten_phim}</p>
                <p><strong>Rạp:</strong> {heldOrder.ten_chi_nhanh} ({heldOrder.ten_phong})</p>
                <p><strong>Suất chiếu:</strong> {formatDateTimeVN(heldOrder.gio_bat_dau)}</p>
                <p><strong>Ghế:</strong> {heldOrder.tickets.map((t) => `${t.hang}${t.so}`).join(', ')}</p>
                {heldOrder.combos?.length > 0 && (
                  <p><strong>Combo:</strong> {heldOrder.combos.map((c) => `${c.so_luong}x ${c.ten}`).join(', ')}</p>
                )}
                <p><strong>Tổng tiền:</strong> <span className="text-[#f97316] font-bold">{formatMoney(heldOrder.tong_tien)}</span></p>
              </div>
              <div className="flex gap-3">
                <Link to="/ve-cua-toi" className="flex-1 btn-beta py-2.5 rounded-lg font-oswald uppercase font-bold text-sm">
                  Xem vé của tôi
                </Link>
                <Link to="/" className="flex-1 btn-beta-outline py-2.5 rounded-lg font-oswald uppercase font-bold text-sm">
                  Về trang chủ
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
