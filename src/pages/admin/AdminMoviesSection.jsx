import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus, Search, Filter, ArrowLeft, Film, Clock, Calendar,
  Pencil, Trash2, Save, X, CalendarClock, Sparkles, XCircle,
} from 'lucide-react';
import { apiFetch, formatDateVN } from '../../api';
import { useApp } from '../../context/AppContext';
import AdminShowtimeScheduler from './AdminShowtimeScheduler';

const STATUS_LABELS = {
  dang_chieu: 'Đang chiếu',
  sap_chieu: 'Sắp chiếu',
  dac_biet: 'Suất đặc biệt',
  ngung_chieu: 'Ngừng chiếu',
};

const STATUS_BADGES = {
  dang_chieu: 'bg-emerald-100 text-emerald-800',
  sap_chieu: 'bg-sky-100 text-[#03599d]',
  dac_biet: 'bg-amber-100 text-amber-800',
  ngung_chieu: 'bg-slate-200 text-slate-600',
};

const EMPTY_MOVIE = {
  ten: '',
  the_loai: 'Hành động',
  thoi_luong: 110,
  do_tuoi: 'T13',
  dinh_dang: '2D Phụ đề',
  trang_thai: 'dang_chieu',
  ngay_khoi_chieu: new Date().toISOString().slice(0, 10),
  poster: '/assets/poster-action.jpg',
  trailer: '',
  dao_dien: '',
  dien_vien: '',
  mo_ta: '',
  nhan_hot: false,
};

function computeEndTime(dateStr, timeStr, durationMin) {
  if (!dateStr || !timeStr || !durationMin) return '--:--';
  const dt = new Date(`${dateStr}T${timeStr}:00`);
  if (isNaN(dt.getTime())) return '--:--';
  dt.setMinutes(dt.getMinutes() + Number(durationMin));
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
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

export default function AdminMoviesSection() {
  const { showToast } = useApp();
  const [movies, setMovies] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [prices, setPrices] = useState([]);
  const [loading, setLoading] = useState(true);

  // List filters
  const [search, setSearch] = useState('');
  const [genreFilter, setGenreFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Add movie modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newMovie, setNewMovie] = useState(EMPTY_MOVIE);

  // Selected movie detail view
  const [selectedMovieId, setSelectedMovieId] = useState(null);
  const [detailTab, setDetailTab] = useState('info'); // 'info' | 'showtimes'
  const [editForm, setEditForm] = useState(null);

  // Showtimes for selected movie
  const [movieShowtimes, setMovieShowtimes] = useState([]);
  const [editingShowtimeId, setEditingShowtimeId] = useState(null);
  const [showtimeForm, setShowtimeForm] = useState({
    ngay_chieu: new Date().toISOString().slice(0, 10),
    gio_bat_dau: '19:00',
    phong_id: '',
    gia_thuong: 50000,
    gia_vip: 70000,
    trang_thai: 'mo_ban',
  });

  const loadMovies = async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/api/admin/movies');
      setMovies(data);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadRoomsAndPrices = async () => {
    try {
      const [rData, pData] = await Promise.all([
        apiFetch('/api/admin/rooms'),
        apiFetch('/api/admin/prices'),
      ]);
      setRooms(rData);
      setPrices(pData.prices || []);
      if (rData.length && !showtimeForm.phong_id) {
        setShowtimeForm((prev) => ({ ...prev, phong_id: String(rData[0].id) }));
      }
    } catch {
      // ignore
    }
  };

  const loadMovieShowtimes = async (movieId) => {
    try {
      const data = await apiFetch(`/api/admin/showtimes?movieId=${movieId}`);
      setMovieShowtimes(data);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadMovies();
    loadRoomsAndPrices();
  }, []);

  const selectedMovie = useMemo(
    () => movies.find((m) => m.id === selectedMovieId) || null,
    [movies, selectedMovieId]
  );

  useEffect(() => {
    if (selectedMovie) {
      setEditForm({
        ...selectedMovie,
        ngay_khoi_chieu: selectedMovie.ngay_khoi_chieu ? String(selectedMovie.ngay_khoi_chieu).slice(0, 10) : '',
        nhan_hot: Boolean(selectedMovie.nhan_hot),
      });
      loadMovieShowtimes(selectedMovie.id);
    }
  }, [selectedMovie]);

  const genres = useMemo(() => {
    const set = new Set();
    movies.forEach((m) => {
      String(m.the_loai || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((g) => set.add(g));
    });
    return [...set].sort();
  }, [movies]);

  const filteredMovies = useMemo(() => {
    return movies.filter((m) => {
      if (search.trim() && !m.ten.toLowerCase().includes(search.trim().toLowerCase())) return false;
      if (genreFilter !== 'all' && !String(m.the_loai || '').toLowerCase().includes(genreFilter.toLowerCase())) return false;
      if (statusFilter !== 'all' && m.trang_thai !== statusFilter) return false;
      return true;
    });
  }, [movies, search, genreFilter, statusFilter]);

  const openMovieDetail = (movie, tab = 'info') => {
    setSelectedMovieId(movie.id);
    setDetailTab(tab);
    setEditingShowtimeId(null);
    const today = new Date().toISOString().slice(0, 10);
    const defPrices = getDefaultPricesForDate(today, prices);
    setShowtimeForm({
      ngay_chieu: today,
      gio_bat_dau: '19:00',
      phong_id: rooms[0] ? String(rooms[0].id) : '',
      gia_thuong: defPrices.thuong,
      gia_vip: defPrices.vip,
      trang_thai: 'mo_ban',
    });
  };

  const handleCreateMovie = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/movies', {
        method: 'POST',
        body: JSON.stringify(newMovie),
      });
      showToast('Đã thêm phim mới thành công!');
      setShowAddModal(false);
      setNewMovie(EMPTY_MOVIE);
      await loadMovies();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveMovieInfo = async (e) => {
    e.preventDefault();
    if (!editForm) return;
    try {
      await apiFetch(`/api/admin/movies/${editForm.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      showToast('Đã cập nhật thông tin phim thành công!');
      await loadMovies();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSoftDeleteMovie = async (movie, e) => {
    e?.stopPropagation();
    if (!window.confirm(`Xác nhận xóa mềm phim "${movie.ten}"?`)) return;
    try {
      await apiFetch(`/api/admin/movies/${movie.id}`, { method: 'DELETE' });
      showToast('Đã xóa mềm phim.');
      if (selectedMovieId === movie.id) setSelectedMovieId(null);
      await loadMovies();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveShowtime = async (e) => {
    e.preventDefault();
    if (!selectedMovie) return;
    const gioBatDauISO = `${showtimeForm.ngay_chieu}T${showtimeForm.gio_bat_dau}`;
    try {
      if (editingShowtimeId) {
        await apiFetch(`/api/admin/showtimes/${editingShowtimeId}`, {
          method: 'PUT',
          body: JSON.stringify({
            phong_id: Number(showtimeForm.phong_id),
            gio_bat_dau: gioBatDauISO,
            gia_thuong: Number(showtimeForm.gia_thuong),
            gia_vip: Number(showtimeForm.gia_vip),
            trang_thai: showtimeForm.trang_thai,
          }),
        });
        showToast('Đã cập nhật suất chiếu!');
        setEditingShowtimeId(null);
      } else {
        await apiFetch('/api/admin/showtimes', {
          method: 'POST',
          body: JSON.stringify({
            phim_id: selectedMovie.id,
            phong_id: Number(showtimeForm.phong_id),
            gio_bat_dau: gioBatDauISO,
            gia_thuong: Number(showtimeForm.gia_thuong),
            gia_vip: Number(showtimeForm.gia_vip),
            trang_thai: showtimeForm.trang_thai,
          }),
        });
        showToast('Đã thêm suất chiếu mới!');
      }
      await loadMovieShowtimes(selectedMovie.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleEditShowtime = (s) => {
    const raw = String(s.gio_bat_dau);
    setEditingShowtimeId(s.id);
    setShowtimeForm({
      ngay_chieu: raw.slice(0, 10),
      gio_bat_dau: raw.slice(11, 16),
      phong_id: String(s.phong_id),
      gia_thuong: s.gia_thuong,
      gia_vip: s.gia_vip,
      trang_thai: s.trang_thai,
    });
  };

  const handleDeleteShowtime = async (s) => {
    if (!window.confirm('Xác nhận xóa suất chiếu này?')) return;
    try {
      await apiFetch(`/api/admin/showtimes/${s.id}`, { method: 'DELETE' });
      showToast('Đã xóa suất chiếu!');
      await loadMovieShowtimes(selectedMovie.id);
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
      await loadMovieShowtimes(selectedMovie.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // ==================== VIEW 2: CHI TIẾT PHIM ====================
  if (selectedMovie && editForm) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedMovieId(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Quay lại danh sách phim
          </button>
          <span className="text-xs text-slate-400">Mã phim: #{selectedMovie.id}</span>
        </div>

        {/* Overview Header */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row gap-6 items-start">
          <img
            src={selectedMovie.poster}
            alt={selectedMovie.ten}
            className="w-28 sm:w-32 aspect-[2/3] rounded-xl object-cover shadow-md shrink-0 bg-slate-100"
          />
          <div className="flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${STATUS_BADGES[selectedMovie.trang_thai] || 'bg-slate-100 text-slate-700'}`}>
                {STATUS_LABELS[selectedMovie.trang_thai] || selectedMovie.trang_thai}
              </span>
              <span className={`text-xs font-bold px-2 py-0.5 rounded font-oswald age-badge-${selectedMovie.do_tuoi}`}>
                {selectedMovie.do_tuoi}
              </span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded bg-sky-50 text-[#03599d]">
                {selectedMovie.dinh_dang}
              </span>
              {selectedMovie.nhan_hot ? (
                <span className="text-xs font-bold px-2.5 py-0.5 rounded bg-gradient-to-r from-rose-600 to-orange-500 text-white inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> HOT
                </span>
              ) : null}
            </div>
            <h2 className="font-oswald text-2xl sm:text-3xl font-bold uppercase text-[#03599d]">
              {selectedMovie.ten}
            </h2>
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
              <span className="flex items-center gap-1.5"><Film className="w-4 h-4 text-[#03599d]" /> {selectedMovie.the_loai}</span>
              <span className="flex items-center gap-1.5"><Clock className="w-4 h-4 text-[#03599d]" /> {selectedMovie.thoi_luong} phút</span>
              <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4 text-[#03599d]" /> Khởi chiếu: {formatDateVN(selectedMovie.ngay_khoi_chieu)}</span>
            </div>
            {selectedMovie.mo_ta && (
              <p className="text-sm text-slate-500 line-clamp-2 max-w-3xl">{selectedMovie.mo_ta}</p>
            )}
          </div>
        </div>

        {/* Form Thông tin phim */}
        <form onSubmit={handleSaveMovieInfo} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5 text-sm">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Tên phim *</label>
                <input
                  required
                  value={editForm.ten || ''}
                  onChange={(e) => setEditForm({ ...editForm, ten: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#03599d]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Thể loại *</label>
                <input
                  required
                  value={editForm.the_loai || ''}
                  onChange={(e) => setEditForm({ ...editForm, the_loai: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#03599d]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Thời lượng (phút) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editForm.thoi_luong || 90}
                  onChange={(e) => setEditForm({ ...editForm, thoi_luong: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#03599d]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Độ tuổi</label>
                <select
                  value={editForm.do_tuoi || 'P'}
                  onChange={(e) => setEditForm({ ...editForm, do_tuoi: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-[#03599d]"
                >
                  <option value="P">P (Mọi lứa tuổi)</option>
                  <option value="T13">T13 (Trên 13 tuổi)</option>
                  <option value="T16">T16 (Trên 16 tuổi)</option>
                  <option value="T18">T18 (Trên 18 tuổi)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Định dạng</label>
                <input
                  list="movie-format-options"
                  value={editForm.dinh_dang || ''}
                  onChange={(e) => setEditForm({ ...editForm, dinh_dang: e.target.value })}
                  placeholder="2D Phụ đề / 2D Lồng tiếng / 3D..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#03599d]"
                />
                <datalist id="movie-format-options">
                  <option value="2D Phụ đề" />
                  <option value="2D Lồng tiếng" />
                  <option value="2D IMAX" />
                  <option value="3D Phụ đề" />
                  <option value="3D Lồng tiếng" />
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Trạng thái phim</label>
                <select
                  value={editForm.trang_thai || 'dang_chieu'}
                  onChange={(e) => setEditForm({ ...editForm, trang_thai: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-[#03599d]"
                >
                  <option value="dang_chieu">Đang chiếu</option>
                  <option value="sap_chieu">Sắp chiếu</option>
                  <option value="dac_biet">Suất đặc biệt</option>
                  <option value="ngung_chieu">Ngừng chiếu</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Ngày khởi chiếu *</label>
                <input
                  type="date"
                  required
                  value={editForm.ngay_khoi_chieu || ''}
                  onChange={(e) => setEditForm({ ...editForm, ngay_khoi_chieu: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#03599d]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Đạo diễn</label>
                <input
                  value={editForm.dao_dien || ''}
                  onChange={(e) => setEditForm({ ...editForm, dao_dien: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#03599d]"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Diễn viên</label>
                <input
                  value={editForm.dien_vien || ''}
                  onChange={(e) => setEditForm({ ...editForm, dien_vien: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#03599d]"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Đường dẫn Poster</label>
                <input
                  value={editForm.poster || ''}
                  onChange={(e) => setEditForm({ ...editForm, poster: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#03599d]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nhãn nổi bật</label>
                <label className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(editForm.nhan_hot)}
                    onChange={(e) => setEditForm({ ...editForm, nhan_hot: e.target.checked })}
                  />
                  Gắn nhãn HOT trên poster
                </label>
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Link Trailer YouTube</label>
                <input
                  value={editForm.trailer || ''}
                  onChange={(e) => setEditForm({ ...editForm, trailer: e.target.value })}
                  placeholder="https://www.youtube.com/watch?v=... hoặc https://www.youtube.com/embed/..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#03599d]"
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Mô tả nội dung</label>
                <textarea
                  rows={4}
                  value={editForm.mo_ta || ''}
                  onChange={(e) => setEditForm({ ...editForm, mo_ta: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#03599d]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setEditForm({
                    ...selectedMovie,
                    ngay_khoi_chieu: selectedMovie.ngay_khoi_chieu ? String(selectedMovie.ngay_khoi_chieu).slice(0, 10) : '',
                    nhan_hot: Boolean(selectedMovie.nhan_hot),
                  });
                  showToast('Đã hủy các thay đổi chưa lưu.', 'info');
                }}
                className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="btn-beta px-6 py-2.5 rounded-xl font-oswald uppercase font-bold flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" /> Lưu thay đổi
              </button>
            </div>
          </form>
      </div>
    );
  }

  // ==================== VIEW 1: DANH SÁCH PHIM (MẶC ĐỊNH) ====================
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-oswald uppercase text-2xl font-bold text-[#03599d]">Quản lý phim</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tổng số {filteredMovies.length} phim • Nhấp vào tên phim hoặc nút Chi tiết để chỉnh sửa thông tin và quản lý suất chiếu.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setNewMovie(EMPTY_MOVIE);
            setShowAddModal(true);
          }}
          className="btn-beta px-5 py-2.5 rounded-xl font-oswald uppercase font-bold text-sm inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Thêm phim
        </button>
      </div>

      {/* Search & Filter bar */}
      <div className="bg-[#f8f9fb] p-4 rounded-2xl border border-slate-200 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm kiếm phim theo tên..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#03599d]"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[180px]">
            <Filter className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className="w-full pl-10 pr-8 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#03599d]"
            >
              <option value="all">Tất cả thể loại</option>
              {genres.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#03599d]"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="dang_chieu">Đang chiếu</option>
            <option value="sap_chieu">Sắp chiếu</option>
            <option value="dac_biet">Suất đặc biệt</option>
            <option value="ngung_chieu">Ngừng chiếu</option>
          </select>
        </div>
      </div>

      {/* Movies Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">Poster</th>
              <th className="px-4 py-3 text-left">Tên phim</th>
              <th className="px-4 py-3 text-left">Thể loại</th>
              <th className="px-4 py-3">Thời lượng</th>
              <th className="px-4 py-3">Độ tuổi</th>
              <th className="px-4 py-3">Ngày khởi chiếu</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-slate-400">Đang tải danh sách phim...</td>
              </tr>
            ) : filteredMovies.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-slate-400">Không tìm thấy phim nào phù hợp.</td>
              </tr>
            ) : (
              filteredMovies.map((m) => (
                <tr
                  key={m.id}
                  onClick={() => openMovieDetail(m, 'info')}
                  className="hover:bg-sky-50/40 transition cursor-pointer"
                >
                  <td className="px-4 py-3">
                    <img src={m.poster} alt={m.ten} className="w-11 h-16 rounded-lg object-cover shadow-xs bg-slate-100" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#03599d] hover:text-[#f97316] transition">{m.ten}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{m.dinh_dang}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{m.the_loai}</td>
                  <td className="px-4 py-3 text-center text-slate-700">{m.thoi_luong} phút</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded font-oswald age-badge-${m.do_tuoi}`}>
                      {m.do_tuoi}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center text-slate-600">{formatDateVN(m.ngay_khoi_chieu)}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${STATUS_BADGES[m.trang_thai] || 'bg-slate-100 text-slate-700'}`}>
                      {STATUS_LABELS[m.trang_thai] || m.trang_thai}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openMovieDetail(m, 'info')}
                        className="px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-[#03599d] text-[#03599d] hover:text-white font-semibold text-xs transition cursor-pointer"
                      >
                        Chi tiết
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleSoftDeleteMovie(m, e)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition cursor-pointer"
                        title="Xóa mềm phim"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add Movie Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#03599d] to-[#258dcf] text-white">
              <h3 className="font-oswald uppercase text-xl font-bold">Thêm phim mới</h3>
              <button onClick={() => setShowAddModal(false)} className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateMovie} className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Tên phim *</label>
                  <input required value={newMovie.ten} onChange={(e) => setNewMovie({ ...newMovie, ten: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Thể loại *</label>
                  <input required value={newMovie.the_loai} onChange={(e) => setNewMovie({ ...newMovie, the_loai: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Thời lượng (phút) *</label>
                  <input type="number" min={1} required value={newMovie.thoi_luong} onChange={(e) => setNewMovie({ ...newMovie, thoi_luong: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Độ tuổi</label>
                  <select value={newMovie.do_tuoi} onChange={(e) => setNewMovie({ ...newMovie, do_tuoi: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                    <option value="P">P</option><option value="T13">T13</option><option value="T16">T16</option><option value="T18">T18</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Định dạng</label>
                  <input value={newMovie.dinh_dang} onChange={(e) => setNewMovie({ ...newMovie, dinh_dang: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Ngày khởi chiếu *</label>
                  <input type="date" required value={newMovie.ngay_khoi_chieu} onChange={(e) => setNewMovie({ ...newMovie, ngay_khoi_chieu: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Trạng thái</label>
                  <select value={newMovie.trang_thai} onChange={(e) => setNewMovie({ ...newMovie, trang_thai: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                    <option value="dang_chieu">Đang chiếu</option>
                    <option value="sap_chieu">Sắp chiếu</option>
                    <option value="dac_biet">Suất đặc biệt</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Đạo diễn</label>
                  <input value={newMovie.dao_dien} onChange={(e) => setNewMovie({ ...newMovie, dao_dien: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Diễn viên</label>
                  <input value={newMovie.dien_vien} onChange={(e) => setNewMovie({ ...newMovie, dien_vien: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Đường dẫn Poster</label>
                  <input value={newMovie.poster} onChange={(e) => setNewMovie({ ...newMovie, poster: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Link Trailer YouTube</label>
                  <input value={newMovie.trailer} onChange={(e) => setNewMovie({ ...newMovie, trailer: e.target.value })} placeholder="https://www.youtube.com/watch?v=..." className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Mô tả nội dung</label>
                  <textarea rows={3} value={newMovie.mo_ta} onChange={(e) => setNewMovie({ ...newMovie, mo_ta: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={newMovie.nhan_hot} onChange={(e) => setNewMovie({ ...newMovie, nhan_hot: e.target.checked })} />
                  Gắn nhãn HOT
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer">Hủy</button>
                <button type="submit" className="btn-beta px-5 py-2 rounded-lg font-oswald uppercase font-bold cursor-pointer">+ Thêm phim</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
