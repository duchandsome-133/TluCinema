import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft, ChevronRight, Plus, Calendar, Clock, AlertTriangle,
  CheckCircle2, Pencil, Trash2, XCircle, Settings, Search, X, Sparkles,
} from 'lucide-react';
import { apiFetch, formatDateVN, formatMoney, formatTimeVN } from '../../api';
import { useApp } from '../../context/AppContext';

const TIMELINE_START_HOUR = 8; // 08:00
const TIMELINE_END_HOUR = 24;  // 24:00
const TOTAL_MINUTES = (TIMELINE_END_HOUR - TIMELINE_START_HOUR) * 60; // 960 min
const HOURS = Array.from({ length: TIMELINE_END_HOUR - TIMELINE_START_HOUR + 1 }, (_, i) => TIMELINE_START_HOUR + i);

function shiftDateISO(iso, deltaDays) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function calcEndDateTime(dateStr, timeStr, durationMin) {
  if (!dateStr || !timeStr || !durationMin) return null;
  const start = new Date(`${dateStr}T${timeStr}:00`);
  if (isNaN(start.getTime())) return null;
  const end = new Date(start.getTime() + Number(durationMin) * 60000);
  const endDateStr = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
  const endTimeStr = `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`;
  return {
    start,
    end,
    endDateStr,
    endTimeStr,
    crossMidnight: endDateStr !== dateStr,
  };
}

function getDefaultPricesForDate(dateStr, priceRows) {
  if (!dateStr || !priceRows?.length) return { thuong: 50000, vip: 70000 };
  const dt = new Date(`${dateStr}T00:00:00`);
  const dow = dt.getDay();
  const loaiNgay = dow === 0 || dow === 5 || dow === 6 ? 'cuoi_tuan' : 'ngay_thuong';
  const pThuong = priceRows.find((p) => p.loai_ngay === loaiNgay && p.loai_ghe === 'thuong')?.gia ?? 50000;
  const pVip = priceRows.find((p) => p.loai_ngay === loaiNgay && p.loai_ghe === 'vip')?.gia ?? 70000;
  return { thuong: pThuong, vip: pVip };
}

function getShowtimeVisualState(s) {
  if (s.trang_thai === 'da_huy') {
    return { key: 'cancelled', label: 'Đã hủy', bg: 'bg-red-500 hover:bg-red-600 border-red-700 text-white', badge: 'bg-red-100 text-red-700' };
  }
  const now = new Date();
  const start = new Date(String(s.gio_bat_dau).replace(' ', 'T'));
  const end = new Date(String(s.gio_ket_thuc).replace(' ', 'T'));
  if (end < now) {
    return { key: 'ended', label: 'Đã kết thúc', bg: 'bg-slate-400 hover:bg-slate-500 border-slate-600 text-white', badge: 'bg-slate-200 text-slate-700' };
  }
  if (start <= now && end >= now) {
    return { key: 'ongoing', label: 'Đang mở bán', bg: 'bg-emerald-500 hover:bg-emerald-600 border-emerald-700 text-white', badge: 'bg-emerald-100 text-emerald-700' };
  }
  return { key: 'upcoming', label: 'Sắp diễn ra', bg: 'bg-[#03599d] hover:bg-[#024276] border-[#012d52] text-white', badge: 'bg-sky-100 text-[#03599d]' };
}

export default function AdminShowtimeScheduler({ movie = null, rooms: propRooms = null, prices: propPrices = null }) {
  const { showToast } = useApp();
  const todayISO = new Date().toISOString().slice(0, 10);

  // Standalone data if not provided via props
  const [internalMovies, setInternalMovies] = useState([]);
  const [internalRooms, setInternalRooms] = useState([]);
  const [internalPrices, setInternalPrices] = useState([]);
  const rooms = propRooms || internalRooms;
  const prices = propPrices || internalPrices;

  // Timeline filters
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [branchFilter, setBranchFilter] = useState('all');
  const [roomFilter, setRoomFilter] = useState('all');

  // Data
  const [dayShowtimes, setDayShowtimes] = useState([]);
  const [movieShowtimes, setMovieShowtimes] = useState([]);
  const [bufferConfig, setBufferConfig] = useState({ global: 0, map: {} });
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  // Table filters
  const [tableSearch, setTableSearch] = useState('');
  const [tableMovieFilter, setTableMovieFilter] = useState('all');
  const [tableStatus, setTableStatus] = useState('all');
  const [tableScope, setTableScope] = useState('selectedDate'); // 'all' | 'selectedDate'

  // Smart Create / Edit Showtime Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingShowtime, setEditingShowtime] = useState(null);
  const [form, setForm] = useState({
    phim_id: movie ? String(movie.id) : '',
    ngay_chieu: todayISO,
    gio_bat_dau: '19:00',
    phong_id: '',
    gia_thuong: 50000,
    gia_vip: 70000,
    trang_thai: 'mo_ban',
  });
  const [availability, setAvailability] = useState(null);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Buffer config modal
  const [bufferModalOpen, setBufferModalOpen] = useState(false);
  const [bufferScope, setBufferScope] = useState('global');
  const [bufferTargetId, setBufferTargetId] = useState('');
  const [bufferMinutes, setBufferMinutes] = useState(0);

  const branches = useMemo(() => {
    const map = new Map();
    rooms.forEach((r) => {
      if (!map.has(r.chi_nhanh_id)) map.set(r.chi_nhanh_id, r.ten_chi_nhanh);
    });
    return [...map.entries()].map(([id, ten]) => ({ id, ten }));
  }, [rooms]);

  const visibleRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (branchFilter !== 'all' && String(r.chi_nhanh_id) !== String(branchFilter)) return false;
      if (roomFilter !== 'all' && String(r.id) !== String(roomFilter)) return false;
      return true;
    });
  }, [rooms, branchFilter, roomFilter]);

  useEffect(() => {
    if (!movie) {
      apiFetch('/api/admin/movies').then((data) => setInternalMovies(data.filter((m) => !m.is_deleted && m.trang_thai !== 'ngung_chieu'))).catch(() => {});
    }
    if (!propRooms) {
      apiFetch('/api/admin/rooms').then(setInternalRooms).catch(() => {});
    }
    if (!propPrices) {
      apiFetch('/api/admin/prices').then((d) => setInternalPrices(d.prices || [])).catch(() => {});
    }
  }, [movie, propRooms, propPrices]);

  const activeFormMovie = useMemo(() => {
    if (movie) return movie;
    if (editingShowtime) {
      return internalMovies.find((m) => m.id === editingShowtime.phim_id) || {
        id: editingShowtime.phim_id,
        ten: editingShowtime.ten_phim,
        thoi_luong: editingShowtime.thoi_luong,
        dinh_dang: editingShowtime.dinh_dang,
      };
    }
    return internalMovies.find((m) => String(m.id) === String(form.phim_id)) || internalMovies[0] || null;
  }, [movie, editingShowtime, internalMovies, form.phim_id]);

  const loadTimeline = useCallback(async () => {
    setLoadingTimeline(true);
    try {
      const tableUrl = movie ? `/api/admin/showtimes?movieId=${movie.id}` : '/api/admin/showtimes';
      const [dayRes, movieRes, bufRes] = await Promise.allSettled([
        apiFetch(`/api/admin/showtimes?date=${selectedDate}`),
        apiFetch(tableUrl),
        apiFetch('/api/admin/showtimes/buffer-config'),
      ]);
      if (dayRes.status === 'fulfilled' && Array.isArray(dayRes.value)) setDayShowtimes(dayRes.value);
      if (movieRes.status === 'fulfilled' && Array.isArray(movieRes.value)) setMovieShowtimes(movieRes.value);
      if (bufRes.status === 'fulfilled' && bufRes.value) setBufferConfig(bufRes.value);
      if (dayRes.status === 'rejected') showToast(dayRes.reason?.message || 'Không tải được lịch chiếu.', 'error');
    } finally {
      setLoadingTimeline(false);
    }
  }, [selectedDate, movie, showToast]);

  useEffect(() => {
    loadTimeline();
  }, [loadTimeline]);

  // Real-time room availability check whenever date/time/movie/modal changes
  useEffect(() => {
    const targetMovieId = movie ? movie.id : (editingShowtime ? editingShowtime.phim_id : form.phim_id);
    if (!modalOpen || !targetMovieId || !form.ngay_chieu || !form.gio_bat_dau) return;
    let cancelled = false;
    setCheckingAvail(true);
    const gioBatDau = `${form.ngay_chieu}T${form.gio_bat_dau}`;
    const excludeParam = editingShowtime ? `&excludeShowtimeId=${editingShowtime.id}` : '';
    apiFetch(`/api/admin/showtimes/availability?movieId=${targetMovieId}&gioBatDau=${encodeURIComponent(gioBatDau)}${excludeParam}`)
      .then((res) => {
        if (cancelled) return;
        setAvailability(res);
        setFormError('');
        // If current selected room is not available and we're creating new, auto-pick best available room
        if (!editingShowtime && res.rooms?.length) {
          const currentRoom = res.rooms.find((r) => String(r.id) === String(form.phong_id));
          if (!currentRoom || !currentRoom.available) {
            const firstAvail = res.rooms.find((r) => r.available);
            if (firstAvail) {
              setForm((prev) => ({ ...prev, phong_id: String(firstAvail.id) }));
            }
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setFormError(err.message);
      })
      .finally(() => {
        if (!cancelled) setCheckingAvail(false);
      });
    return () => { cancelled = true; };
  }, [modalOpen, form.ngay_chieu, form.gio_bat_dau, form.phim_id, movie, editingShowtime]);

  const openCreateModal = (presetRoomId = null, presetHour = 19) => {
    setEditingShowtime(null);
    setFormError('');
    const defPrices = getDefaultPricesForDate(selectedDate, prices);
    const timeStr = `${String(presetHour).padStart(2, '0')}:00`;
    setForm({
      phim_id: movie ? String(movie.id) : (internalMovies[0] ? String(internalMovies[0].id) : ''),
      ngay_chieu: selectedDate,
      gio_bat_dau: timeStr,
      phong_id: presetRoomId ? String(presetRoomId) : (visibleRooms[0] ? String(visibleRooms[0].id) : ''),
      gia_thuong: defPrices.thuong,
      gia_vip: defPrices.vip,
      trang_thai: 'mo_ban',
    });
    setModalOpen(true);
  };

  const openEditModal = (s) => {
    setEditingShowtime(s);
    setFormError('');
    const raw = String(s.gio_bat_dau);
    setForm({
      phim_id: String(s.phim_id),
      ngay_chieu: raw.slice(0, 10),
      gio_bat_dau: raw.slice(11, 16),
      phong_id: String(s.phong_id),
      gia_thuong: s.gia_thuong,
      gia_vip: s.gia_vip,
      trang_thai: s.trang_thai,
    });
    setModalOpen(true);
  };

  const handleSubmitShowtime = async (e) => {
    e.preventDefault();
    setFormError('');
    const selectedAvailRoom = availability?.rooms?.find((r) => String(r.id) === String(form.phong_id));
    if (form.trang_thai === 'mo_ban' && selectedAvailRoom && !selectedAvailRoom.available) {
      setFormError(`Không thể chọn ${selectedAvailRoom.ten_chi_nhanh} - ${selectedAvailRoom.ten_phong}: ${selectedAvailRoom.reason}`);
      return;
    }
    setSaving(true);
    const gioBatDauISO = `${form.ngay_chieu}T${form.gio_bat_dau}`;
    try {
      if (editingShowtime) {
        await apiFetch(`/api/admin/showtimes/${editingShowtime.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            phong_id: Number(form.phong_id),
            gio_bat_dau: gioBatDauISO,
            gia_thuong: Number(form.gia_thuong),
            gia_vip: Number(form.gia_vip),
            trang_thai: form.trang_thai,
          }),
        });
        showToast('Đã cập nhật suất chiếu thành công!');
      } else {
        await apiFetch('/api/admin/showtimes', {
          method: 'POST',
          body: JSON.stringify({
            phim_id: movie ? movie.id : Number(form.phim_id),
            phong_id: Number(form.phong_id),
            gio_bat_dau: gioBatDauISO,
            gia_thuong: Number(form.gia_thuong),
            gia_vip: Number(form.gia_vip),
            trang_thai: form.trang_thai,
          }),
        });
        showToast('Đã tạo suất chiếu mới thành công!');
      }
      setModalOpen(false);
      await loadTimeline();
    } catch (err) {
      setFormError(err.message);
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteShowtime = async (s) => {
    if (!window.confirm('Xác nhận xóa suất chiếu này?')) return;
    try {
      await apiFetch(`/api/admin/showtimes/${s.id}`, { method: 'DELETE' });
      showToast('Đã xóa suất chiếu!');
      await loadTimeline();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCancelAllShowtime = async (s) => {
    if (!window.confirm('Hủy suất chiếu này và tự động tạo hoàn tiền 100% cho toàn bộ đơn đã thanh toán?')) return;
    try {
      await apiFetch(`/api/admin/showtimes/${s.id}/cancel-all`, {
        method: 'POST',
        body: JSON.stringify({ ly_do: 'Rạp hủy suất chiếu' }),
      });
      showToast('Đã hủy suất chiếu và xử lý hoàn tiền cho các đơn liên quan!');
      await loadTimeline();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveBuffer = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/admin/showtimes/buffer-config', {
        method: 'PUT',
        body: JSON.stringify({ scope: bufferScope, targetId: bufferTargetId || null, minutes: Number(bufferMinutes) }),
      });
      showToast(res.message);
      setBufferModalOpen(false);
      await loadTimeline();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const getRoomBuffer = (r) => {
    const m = bufferConfig.map || {};
    if (Number.isFinite(m[`room_buffer_${r.id}`])) return m[`room_buffer_${r.id}`];
    if (Number.isFinite(m[`branch_buffer_${r.chi_nhanh_id}`])) return m[`branch_buffer_${r.chi_nhanh_id}`];
    return bufferConfig.global || 0;
  };

  // Compute timeline block position (08:00 to 24:00)
  const getBlockStyle = (s) => {
    const dayStartMs = new Date(`${selectedDate}T08:00:00`).getTime();
    const dayEndMs = new Date(`${selectedDate}T24:00:00`).getTime();
    const sStart = new Date(String(s.gio_bat_dau).replace(' ', 'T')).getTime();
    const sEnd = new Date(String(s.gio_ket_thuc).replace(' ', 'T')).getTime();

    const clampedStart = Math.max(sStart, dayStartMs);
    const clampedEnd = Math.min(sEnd, dayEndMs);
    if (clampedEnd <= clampedStart) return null;

    const leftPct = ((clampedStart - dayStartMs) / 60000 / TOTAL_MINUTES) * 100;
    const widthPct = ((clampedEnd - clampedStart) / 60000 / TOTAL_MINUTES) * 100;
    const crossesMidnight = sEnd > dayEndMs;
    const fromPrevNight = sStart < dayStartMs;

    return {
      left: `${leftPct}%`,
      width: `${Math.max(widthPct, 2.5)}%`,
      crossesMidnight,
      fromPrevNight,
    };
  };

  const filteredTableShowtimes = useMemo(() => {
    return movieShowtimes.filter((s) => {
      if (tableScope === 'selectedDate' && String(s.gio_bat_dau).slice(0, 10) !== selectedDate) return false;
      if (!movie && tableMovieFilter !== 'all' && String(s.phim_id) !== String(tableMovieFilter)) return false;
      if (branchFilter !== 'all' && String(s.chi_nhanh_id) !== String(branchFilter)) return false;
      if (roomFilter !== 'all' && String(s.phong_id) !== String(roomFilter)) return false;
      if (tableStatus !== 'all' && s.trang_thai !== tableStatus) return false;
      if (tableSearch.trim()) {
        const q = tableSearch.trim().toLowerCase();
        const hay = `${s.ten_phong} ${s.ten_chi_nhanh} ${s.ten_phim}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movieShowtimes, movie, tableMovieFilter, tableScope, selectedDate, branchFilter, roomFilter, tableStatus, tableSearch]);

  const endCalc = calcEndDateTime(form.ngay_chieu, form.gio_bat_dau, activeFormMovie?.thoi_luong);

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(shiftDateISO(selectedDate, -1))}
            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            title="Ngày trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-[#03599d]"
          />
          <button
            type="button"
            onClick={() => setSelectedDate(shiftDateISO(selectedDate, 1))}
            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            title="Ngày tiếp theo"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(todayISO)}
            className="px-3.5 py-2 rounded-xl border border-[#03599d] text-[#03599d] hover:bg-sky-50 text-xs font-bold uppercase cursor-pointer"
          >
            Hôm nay
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={branchFilter}
            onChange={(e) => { setBranchFilter(e.target.value); setRoomFilter('all'); }}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium"
          >
            <option value="all">Tất cả chi nhánh</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.ten}</option>
            ))}
          </select>

          <select
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium"
          >
            <option value="all">Tất cả phòng chiếu</option>
            {rooms
              .filter((r) => branchFilter === 'all' || String(r.chi_nhanh_id) === String(branchFilter))
              .map((r) => (
                <option key={r.id} value={r.id}>{r.ten_chi_nhanh} — {r.ten_phong}</option>
              ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setBufferScope('global');
              setBufferMinutes(bufferConfig.global || 0);
              setBufferModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            title="Cấu hình thời gian nghỉ giữa 2 suất chiếu"
          >
            <Settings className="w-4 h-4 text-[#03599d]" /> Nghỉ giữa suất ({bufferConfig.global || 0}p)
          </button>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="btn-beta px-4 py-2 rounded-xl font-oswald uppercase font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Tạo suất chiếu
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 px-1">
        <span className="font-bold text-slate-700">Chú thích trạng thái:</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-500" /> Đang mở bán</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-[#03599d]" /> Sắp diễn ra</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-slate-400" /> Đã kết thúc</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-500" /> Đã hủy</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded border border-dashed border-slate-400 bg-white" /> Vùng trống (nhấp vào để tạo nhanh suất chiếu)</span>
      </div>

      {/* Timeline Calendar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
        <div className="min-w-[980px]">
          {/* Time Header */}
          <div className="flex border-b border-slate-200 bg-slate-50">
            <div className="w-56 shrink-0 px-4 py-3 text-xs font-bold uppercase text-slate-600 border-r border-slate-200">
              Phòng chiếu ({visibleRooms.length})
            </div>
            <div className="flex-1 relative h-10">
              {HOURS.map((h, idx) => {
                const leftPct = (idx / (HOURS.length - 1)) * 100;
                return (
                  <div
                    key={h}
                    style={{ left: `${leftPct}%` }}
                    className={`absolute top-0 bottom-0 flex items-center text-[11px] font-semibold text-slate-500 ${
                      idx === HOURS.length - 1 ? '-translate-x-full pr-1' : '-translate-x-1/2'
                    }`}
                  >
                    {String(h).padStart(2, '0')}:00
                  </div>
                );
              })}
            </div>
          </div>

          {/* Room Rows */}
          {loadingTimeline ? (
            <div className="py-12 text-center text-slate-400 text-sm">Đang tải lịch chiếu...</div>
          ) : visibleRooms.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm">Không có phòng chiếu phù hợp bộ lọc.</div>
          ) : (
            visibleRooms.map((r) => {
              const roomShows = dayShowtimes.filter((s) => s.phong_id === r.id);
              const buf = getRoomBuffer(r);
              return (
                <div key={r.id} className="flex border-b border-slate-100 last:border-b-0 hover:bg-slate-50/40">
                  {/* Room Info Column */}
                  <div className="w-56 shrink-0 px-4 py-3 border-r border-slate-200 flex flex-col justify-center">
                    <div className="font-bold text-sm text-[#03599d]">{r.ten_phong}</div>
                    <div className="text-xs text-slate-500">{r.ten_chi_nhanh} • {r.tong_ghe} ghế</div>
                    <div className="flex items-center gap-1.5 mt-1">
                      {r.trang_thai !== 'hoat_dong' && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-bold">Bảo trì</span>
                      )}
                      {buf > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          Nghỉ {buf}p
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Timeline Grid Track */}
                  <div className="flex-1 relative h-20 bg-white">
                    {/* Clickable hour slots */}
                    <div className="absolute inset-0 flex">
                      {HOURS.slice(0, -1).map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => r.trang_thai === 'hoat_dong' && openCreateModal(r.id, h)}
                          title={r.trang_thai === 'hoat_dong' ? `Nhấp để tạo suất chiếu tại ${r.ten_phong} lúc ${String(h).padStart(2, '0')}:00` : 'Phòng đang bảo trì'}
                          className="flex-1 border-r border-dashed border-slate-100 hover:bg-sky-50/60 transition cursor-pointer"
                        />
                      ))}
                    </div>

                    {/* Showtime blocks */}
                    {roomShows.map((s) => {
                      const pos = getBlockStyle(s);
                      if (!pos) return null;
                      const st = getShowtimeVisualState(s);
                      const isCurrentMovie = movie ? s.phim_id === movie.id : false;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(s);
                          }}
                          style={{ left: pos.left, width: pos.width }}
                          title={`${s.ten_phim} (${formatTimeVN(s.gio_bat_dau)} - ${formatTimeVN(s.gio_ket_thuc)})`}
                          className={`absolute top-2 bottom-2 rounded-lg border px-2 py-1 text-left overflow-hidden shadow-xs transition cursor-pointer flex flex-col justify-center ${st.bg} ${
                            isCurrentMovie ? 'ring-2 ring-amber-300' : 'opacity-90'
                          }`}
                        >
                          <div className="text-[11px] font-bold truncate leading-tight">
                            {s.ten_phim}
                          </div>
                          <div className="text-[10px] opacity-95 truncate mt-0.5">
                            {pos.fromPrevNight ? '← ' : ''}
                            {formatTimeVN(s.gio_bat_dau)} - {formatTimeVN(s.gio_ket_thuc)}
                            {pos.crossesMidnight ? ' (+1)' : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Showtimes List Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-oswald uppercase text-xl font-bold text-[#03599d]">
            {movie ? `Danh sách suất chiếu của phim (${filteredTableShowtimes.length})` : `Danh sách suất chiếu (${filteredTableShowtimes.length})`}
          </h3>
          <div className="flex flex-wrap items-center gap-2.5">
            {!movie && (
              <select
                value={tableMovieFilter}
                onChange={(e) => setTableMovieFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium max-w-[200px]"
              >
                <option value="all">Tất cả phim</option>
                {internalMovies.map((m) => (
                  <option key={m.id} value={m.id}>{m.ten}</option>
                ))}
              </select>
            )}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm phòng, chi nhánh..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                className="pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#03599d]"
              />
            </div>
            <select
              value={tableScope}
              onChange={(e) => setTableScope(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium"
            >
              <option value="all">Tất cả ngày</option>
              <option value="selectedDate">Chỉ ngày {formatDateVN(selectedDate)}</option>
            </select>
            <select
              value={tableStatus}
              onChange={(e) => setTableStatus(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="mo_ban">Mở bán</option>
              <option value="da_huy">Đã hủy</option>
            </select>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Ngày chiếu</th>
                <th className="px-4 py-3 text-left">Tên phim</th>
                <th className="px-4 py-3">Giờ bắt đầu</th>
                <th className="px-4 py-3">Giờ kết thúc</th>
                <th className="px-4 py-3 text-left">Phòng chiếu</th>
                <th className="px-4 py-3">Giá vé thường / VIP</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTableShowtimes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Chưa có suất chiếu nào phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredTableShowtimes.map((s) => {
                  const st = getShowtimeVisualState(s);
                  const startD = String(s.gio_bat_dau).slice(0, 10);
                  const endD = String(s.gio_ket_thuc).slice(0, 10);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium">{formatDateVN(s.gio_bat_dau)}</td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{s.ten_phim}</td>
                      <td className="px-4 py-3 text-center font-oswald font-bold text-[#03599d] text-base">
                        {formatTimeVN(s.gio_bat_dau)}
                      </td>
                      <td className="px-4 py-3 text-center text-slate-600">
                        {formatTimeVN(s.gio_ket_thuc)}
                        {endD !== startD && (
                          <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">
                            +1 ngày
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <strong className="text-slate-800">{s.ten_phong}</strong>
                        <span className="block text-xs text-slate-500">{s.ten_chi_nhanh}</span>
                      </td>
                      <td className="px-4 py-3 text-center text-xs">
                        {formatMoney(s.gia_thuong)} / <strong className="text-amber-700">{formatMoney(s.gia_vip)}</strong>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${st.badge}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            className="text-[#03599d] hover:underline font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Sửa
                          </button>
                          {s.trang_thai === 'mo_ban' && (
                            <button
                              type="button"
                              onClick={() => handleCancelAllShowtime(s)}
                              className="text-amber-700 hover:underline font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Hủy suất
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteShowtime(s)}
                            className="text-red-600 hover:underline font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Smart Create / Edit Showtime Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#03599d] to-[#258dcf] text-white">
              <div>
                <h3 className="font-oswald uppercase text-xl font-bold">
                  {editingShowtime ? `Chỉnh sửa suất chiếu #${editingShowtime.id}` : 'Tạo suất chiếu thông minh'}
                </h3>
                <p className="text-xs text-sky-100 mt-0.5">
                  Phim: <strong>{activeFormMovie?.ten || 'Chưa chọn phim'}</strong>
                  {activeFormMovie ? ` (${activeFormMovie.thoi_luong} phút • ${activeFormMovie.dinh_dang})` : ''}
                </p>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitShowtime} className="p-6 overflow-y-auto space-y-5 text-sm">
              {formError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {!movie && !editingShowtime && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Chọn phim *</label>
                  <select
                    required
                    value={form.phim_id}
                    onChange={(e) => setForm({ ...form, phim_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold text-[#03599d]"
                  >
                    {internalMovies.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.ten} ({m.thoi_luong} phút • {m.dinh_dang})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Ngày chiếu *</label>
                  <input
                    type="date"
                    required
                    value={form.ngay_chieu}
                    onChange={(e) => {
                      const d = e.target.value;
                      const defP = getDefaultPricesForDate(d, prices);
                      setForm({ ...form, ngay_chieu: d, gia_thuong: defP.thuong, gia_vip: defP.vip });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Giờ bắt đầu *</label>
                  <input
                    type="time"
                    required
                    value={form.gio_bat_dau}
                    onChange={(e) => setForm({ ...form, gio_bat_dau: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Giờ kết thúc (tự động)</label>
                  <div className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-[#03599d] flex items-center justify-between">
                    <span>{endCalc ? endCalc.endTimeStr : '--:--'}</span>
                    {endCalc?.crossMidnight && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                        +1 ngày ({formatDateVN(endCalc.endDateStr)})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Real-time Room Availability Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-600">
                    Chọn phòng chiếu (tự động kiểm tra phòng trống) *
                  </label>
                  {checkingAvail && <span className="text-xs text-[#03599d]">Đang kiểm tra lịch trống...</span>}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                  {(availability?.rooms || rooms.map((r) => ({ ...r, available: true, reason: 'Đang kiểm tra...' }))).map((r, idx) => {
                    const isSelected = String(form.phong_id) === String(r.id);
                    const disabled = !r.available && form.trang_thai === 'mo_ban';
                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setForm({ ...form, phong_id: String(r.id) })}
                        className={`p-3 rounded-xl border-2 text-left transition ${
                          disabled
                            ? 'border-slate-200 bg-slate-50 opacity-65 cursor-not-allowed'
                            : isSelected
                            ? 'border-[#03599d] bg-sky-50 cursor-pointer'
                            : 'border-slate-200 hover:border-[#03599d]/50 bg-white cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800 text-xs">
                            {r.ten_chi_nhanh} — {r.ten_phong}
                          </span>
                          {r.available ? (
                            idx === 0 ? (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold inline-flex items-center gap-0.5">
                                <Sparkles className="w-2.5 h-2.5" /> Đề xuất
                              </span>
                            ) : (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            )
                          ) : (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-bold">Bận</span>
                          )}
                        </div>
                        <div className={`text-[11px] mt-1 ${r.available ? 'text-emerald-700' : 'text-red-600'}`}>
                          {r.available ? `Phòng trống (${r.tong_ghe} ghế${r.buffer_minutes ? `, nghỉ ${r.buffer_minutes}p` : ''})` : r.reason}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Định dạng chiếu</label>
                  <input readOnly value={activeFormMovie?.dinh_dang || '2D Phụ đề'} className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-600" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Giá vé Thường (đ)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    required
                    value={form.gia_thuong}
                    onChange={(e) => setForm({ ...form, gia_thuong: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Giá vé VIP (đ)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    required
                    value={form.gia_vip}
                    onChange={(e) => setForm({ ...form, gia_vip: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Trạng thái</label>
                  <select
                    value={form.trang_thai}
                    onChange={(e) => setForm({ ...form, trang_thai: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="mo_ban">Mở bán</option>
                    <option value="da_huy">Đã hủy</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-beta px-5 py-2 rounded-xl font-oswald uppercase font-bold cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : editingShowtime ? 'Lưu thay đổi' : 'Xác nhận tạo suất'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Buffer Time Configuration Modal */}
      {bufferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#03599d] text-white">
              <h3 className="font-oswald uppercase text-lg font-bold">Cấu hình thời gian nghỉ (Buffer)</h3>
              <button onClick={() => setBufferModalOpen(false)} className="p-1 rounded-full hover:bg-white/20 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveBuffer} className="p-5 space-y-4 text-sm">
              <p className="text-xs text-slate-500">
                Thời gian nghỉ giữa 2 suất chiếu liên tiếp trong cùng phòng (0 phút nếu cho phép chiếu nối tiếp ngay).
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phạm vi áp dụng</label>
                <select
                  value={bufferScope}
                  onChange={(e) => {
                    const sc = e.target.value;
                    setBufferScope(sc);
                    if (sc === 'branch' && branches[0]) setBufferTargetId(String(branches[0].id));
                    if (sc === 'room' && rooms[0]) setBufferTargetId(String(rooms[0].id));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="global">Mặc định toàn hệ thống</option>
                  <option value="branch">Theo chi nhánh rạp</option>
                  <option value="room">Theo phòng chiếu cụ thể</option>
                </select>
              </div>
              {bufferScope === 'branch' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Chọn chi nhánh</label>
                  <select value={bufferTargetId} onChange={(e) => setBufferTargetId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white">
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.ten}</option>)}
                  </select>
                </div>
              )}
              {bufferScope === 'room' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Chọn phòng chiếu</label>
                  <select value={bufferTargetId} onChange={(e) => setBufferTargetId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white">
                    {rooms.map((r) => <option key={r.id} value={r.id}>{r.ten_chi_nhanh} — {r.ten_phong}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Thời gian nghỉ (phút)</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  required
                  value={bufferMinutes}
                  onChange={(e) => setBufferMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setBufferModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold cursor-pointer">Hủy</button>
                <button type="submit" className="btn-beta px-5 py-2 rounded-xl font-oswald uppercase font-bold cursor-pointer">Lưu cấu hình</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
