import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Lock, Unlock, XCircle, Eye, EyeOff } from 'lucide-react';
import { apiFetch, formatMoney, formatDateTimeVN, formatDateVN } from '../../api';
import { useApp } from '../../context/AppContext';

export default function AdminCatalogTab({ section, branches, reloadBranches }) {
  const { showToast } = useApp();
  const [movies, setMovies] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [roomSeatView, setRoomSeatView] = useState(null);
  const [showtimes, setShowtimes] = useState([]);
  const [prices, setPrices] = useState([]);
  const [configs, setConfigs] = useState([]);
  const [promos, setPromos] = useState([]);
  const [combos, setCombos] = useState([]);
  const [users, setUsers] = useState([]);
  const [banners, setBanners] = useState([]);
  const [news, setNews] = useState([]);
  const [reviews, setReviews] = useState([]);

  // Quick add forms
  const [movieForm, setMovieForm] = useState({ ten: '', the_loai: 'Hành động', thoi_luong: 110, do_tuoi: 'T13', ngay_khoi_chieu: new Date().toISOString().slice(0, 10), trang_thai: 'dang_chieu', poster: '/assets/poster-action.jpg', mo_ta: '' });
  const [showForm, setShowForm] = useState({ phim_id: '', phong_id: '', gio_bat_dau: '' });
  const [branchForm, setBranchForm] = useState({ ten: '', dia_chi: '', so_dien_thoai: '' });
  const [staffForm, setStaffForm] = useState({ ho_ten: '', email: '', mat_khau: 'staff123', chi_nhanh_id: '' });
  const [promoForm, setPromoForm] = useState({ ma: '', mo_ta: '', loai_giam: 'phan_tram', muc_giam: 15, han_dung: '2027-12-31', so_luot_toi_da: 100 });
  const [comboForm, setComboForm] = useState({ ten: '', mo_ta: '', gia: 65000 });
  const [roomForm, setRoomForm] = useState({ chi_nhanh_id: '', ten_phong: '', so_hang: 7, so_cot: 10 });

  const loadAll = () => {
    if (section === 'movies') apiFetch('/api/admin/movies').then(setMovies).catch(() => {});
    if (section === 'rooms') apiFetch('/api/admin/rooms').then(setRooms).catch(() => {});
    if (section === 'showtimes') {
      apiFetch('/api/admin/movies').then(setMovies).catch(() => {});
      apiFetch('/api/admin/rooms').then(setRooms).catch(() => {});
      apiFetch('/api/admin/showtimes').then(setShowtimes).catch(() => {});
    }
    if (section === 'pricing') apiFetch('/api/admin/prices').then((d) => { setPrices(d.prices); setConfigs(d.configs); }).catch(() => {});
    if (section === 'marketing') {
      apiFetch('/api/admin/promos').then(setPromos).catch(() => {});
      apiFetch('/api/admin/combos').then(setCombos).catch(() => {});
      apiFetch('/api/admin/banners').then(setBanners).catch(() => {});
      apiFetch('/api/admin/news').then(setNews).catch(() => {});
      apiFetch('/api/admin/reviews').then(setReviews).catch(() => {});
    }
    if (section === 'users') apiFetch('/api/admin/users').then(setUsers).catch(() => {});
  };

  useEffect(loadAll, [section]);

  const act = async (fn, msg) => {
    try { await fn(); showToast(msg); loadAll(); } catch (err) { showToast(err.message, 'error'); }
  };

  if (section === 'movies') {
    return (
      <div className="space-y-5">
        <form
          onSubmit={(e) => { e.preventDefault(); act(() => apiFetch('/api/admin/movies', { method: 'POST', body: JSON.stringify(movieForm) }), 'Đã thêm phim mới!'); }}
          className="bg-slate-50 p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs"
        >
          <input required placeholder="Tên phim" value={movieForm.ten} onChange={(e) => setMovieForm({ ...movieForm, ten: e.target.value })} className="px-3 py-2 rounded border bg-white sm:col-span-2" />
          <input required placeholder="Thể loại" value={movieForm.the_loai} onChange={(e) => setMovieForm({ ...movieForm, the_loai: e.target.value })} className="px-3 py-2 rounded border bg-white" />
          <input type="number" required placeholder="Phút" value={movieForm.thoi_luong} onChange={(e) => setMovieForm({ ...movieForm, thoi_luong: Number(e.target.value) })} className="px-3 py-2 rounded border bg-white" />
          <select value={movieForm.do_tuoi} onChange={(e) => setMovieForm({ ...movieForm, do_tuoi: e.target.value })} className="px-3 py-2 rounded border bg-white">
            <option value="P">P</option><option value="T13">T13</option><option value="T16">T16</option><option value="T18">T18</option>
          </select>
          <select value={movieForm.trang_thai} onChange={(e) => setMovieForm({ ...movieForm, trang_thai: e.target.value })} className="px-3 py-2 rounded border bg-white">
            <option value="dang_chieu">Đang chiếu</option><option value="sap_chieu">Sắp chiếu</option><option value="dac_biet">Suất đặc biệt</option>
          </select>
          <input type="date" value={movieForm.ngay_khoi_chieu} onChange={(e) => setMovieForm({ ...movieForm, ngay_khoi_chieu: e.target.value })} className="px-3 py-2 rounded border bg-white" />
          <button className="btn-beta rounded font-oswald uppercase font-bold flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-4 h-4" /> Thêm phim</button>
        </form>

        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr><th className="px-3 py-2.5 text-left">Phim</th><th className="px-3 py-2.5">Thể loại</th><th className="px-3 py-2.5">Thời lượng</th><th className="px-3 py-2.5">Trạng thái</th><th className="px-3 py-2.5">Thao tác</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movies.map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2 flex items-center gap-2">
                    <img src={m.poster} alt="" className="w-9 h-12 rounded object-cover" />
                    <div><strong>{m.ten}</strong><br /><span className={`text-[10px] px-1.5 rounded font-bold age-badge-${m.do_tuoi}`}>{m.do_tuoi}</span></div>
                  </td>
                  <td className="px-3 py-2 text-center">{m.the_loai}</td>
                  <td className="px-3 py-2 text-center">{m.thoi_luong} phút</td>
                  <td className="px-3 py-2 text-center">
                    <select
                      value={m.trang_thai}
                      onChange={(e) => act(() => apiFetch(`/api/admin/movies/${m.id}`, { method: 'PUT', body: JSON.stringify({ trang_thai: e.target.value }) }), 'Đã cập nhật trạng thái phim')}
                      className="px-2 py-1 rounded border text-xs"
                    >
                      <option value="dang_chieu">Đang chiếu</option>
                      <option value="sap_chieu">Sắp chiếu</option>
                      <option value="dac_biet">Đặc biệt</option>
                      <option value="ngung_chieu">Ngừng chiếu</option>
                    </select>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button onClick={() => act(() => apiFetch(`/api/admin/movies/${m.id}`, { method: 'DELETE' }), 'Đã xóa mềm phim')} className="text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" /> Xóa mềm
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'rooms') {
    return (
      <div className="space-y-5">
        <form
          onSubmit={(e) => { e.preventDefault(); act(() => apiFetch('/api/admin/rooms', { method: 'POST', body: JSON.stringify({ ...roomForm, chi_nhanh_id: roomForm.chi_nhanh_id || branches[0]?.id }) }), 'Đã thêm phòng chiếu & sinh sơ đồ ghế!'); }}
          className="bg-slate-50 p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs"
        >
          <select value={roomForm.chi_nhanh_id || branches[0]?.id || ''} onChange={(e) => setRoomForm({ ...roomForm, chi_nhanh_id: e.target.value })} className="px-3 py-2 rounded border bg-white">
            {branches.map((b) => <option key={b.id} value={b.id}>{b.ten}</option>)}
          </select>
          <input required placeholder="Tên phòng (VD: Phòng 03)" value={roomForm.ten_phong} onChange={(e) => setRoomForm({ ...roomForm, ten_phong: e.target.value })} className="px-3 py-2 rounded border bg-white" />
          <input type="number" min={3} max={14} value={roomForm.so_hang} onChange={(e) => setRoomForm({ ...roomForm, so_hang: Number(e.target.value) })} placeholder="Số hàng" className="px-3 py-2 rounded border bg-white" />
          <input type="number" min={4} max={16} value={roomForm.so_cot} onChange={(e) => setRoomForm({ ...roomForm, so_cot: Number(e.target.value) })} placeholder="Số cột" className="px-3 py-2 rounded border bg-white" />
          <button className="btn-beta rounded font-oswald uppercase font-bold cursor-pointer">Tạo phòng</button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {rooms.map((r) => (
            <div key={r.id} className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="font-oswald text-lg font-bold text-[#03599d] uppercase">{r.ten_phong}</h4>
                  <p className="text-xs text-slate-500">{r.ten_chi_nhanh}</p>
                </div>
                <span className="text-xs bg-sky-50 text-[#03599d] px-2 py-0.5 rounded font-bold">{r.tong_ghe} ghế</span>
              </div>
              <p className="text-xs text-slate-600">{r.so_hang} hàng × {r.so_cot} cột • {r.ghe_vip} ghế VIP</p>
              <button
                onClick={() => apiFetch(`/api/admin/rooms/${r.id}/seats`).then(setRoomSeatView)}
                className="w-full btn-beta-outline py-1.5 rounded-lg text-xs font-bold cursor-pointer"
              >
                Chỉnh sửa loại ghế (Thường / VIP)
              </button>
            </div>
          ))}
        </div>

        {roomSeatView && (
          <div className="bg-white p-5 rounded-xl border-2 border-[#03599d]/30">
            <div className="flex justify-between items-center mb-3">
              <h4 className="font-oswald uppercase font-bold text-[#03599d]">Sơ đồ {roomSeatView.room.ten_phong} — Nhấp ghế để đổi Thường ↔ VIP</h4>
              <button onClick={() => setRoomSeatView(null)} className="text-xs text-slate-500 hover:underline">Đóng</button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {roomSeatView.seats.map((s) => (
                <button
                  key={s.id}
                  onClick={async () => {
                    const updated = await apiFetch(`/api/admin/seats/${s.id}/toggle-type`, { method: 'PUT' });
                    setRoomSeatView((prev) => ({ ...prev, seats: prev.seats.map((x) => (x.id === s.id ? updated : x)) }));
                    loadAll();
                  }}
                  className={`w-10 h-8 rounded text-[10px] font-bold cursor-pointer ${s.loai_ghe === 'vip' ? 'bg-amber-400 text-slate-900' : 'bg-slate-200 text-slate-700'}`}
                >
                  {s.hang}{s.so}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (section === 'showtimes') {
    return (
      <div className="space-y-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act(() => apiFetch('/api/admin/showtimes', { method: 'POST', body: JSON.stringify({ phim_id: showForm.phim_id || movies[0]?.id, phong_id: showForm.phong_id || rooms[0]?.id, gio_bat_dau: showForm.gio_bat_dau }) }), 'Đã thêm suất chiếu mới (đã kiểm tra cách 15 phút dọn phòng BR-05)!');
          }}
          className="bg-slate-50 p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs"
        >
          <select value={showForm.phim_id || movies[0]?.id || ''} onChange={(e) => setShowForm({ ...showForm, phim_id: e.target.value })} className="px-3 py-2 rounded border bg-white">
            {movies.map((m) => <option key={m.id} value={m.id}>{m.ten} ({m.thoi_luong}p)</option>)}
          </select>
          <select value={showForm.phong_id || rooms[0]?.id || ''} onChange={(e) => setShowForm({ ...showForm, phong_id: e.target.value })} className="px-3 py-2 rounded border bg-white">
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.ten_chi_nhanh} - {r.ten_phong}</option>)}
          </select>
          <input type="datetime-local" required value={showForm.gio_bat_dau} onChange={(e) => setShowForm({ ...showForm, gio_bat_dau: e.target.value })} className="px-3 py-2 rounded border bg-white" />
          <button className="btn-beta rounded font-oswald uppercase font-bold cursor-pointer">Thêm suất chiếu</button>
        </form>

        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto max-h-[520px]">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500 sticky top-0">
              <tr><th className="px-3 py-2 text-left">Phim</th><th className="px-3 py-2 text-left">Rạp / Phòng</th><th className="px-3 py-2">Giờ chiếu</th><th className="px-3 py-2">Đã đặt</th><th className="px-3 py-2">Trạng thái</th><th className="px-3 py-2">FR-35</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {showtimes.slice(0, 60).map((s) => (
                <tr key={s.id}>
                  <td className="px-3 py-2 font-bold">{s.ten_phim}</td>
                  <td className="px-3 py-2">{s.ten_chi_nhanh} • {s.ten_phong}</td>
                  <td className="px-3 py-2 text-center">{formatDateTimeVN(s.gio_bat_dau)}</td>
                  <td className="px-3 py-2 text-center">{s.ghe_da_dat}/{s.tong_ghe}</td>
                  <td className="px-3 py-2 text-center">{s.trang_thai === 'mo_ban' ? <span className="text-emerald-700 font-bold">Mở bán</span> : <span className="text-red-600 font-bold">Đã hủy</span>}</td>
                  <td className="px-3 py-2 text-center">
                    {s.trang_thai === 'mo_ban' && (
                      <button
                        onClick={() => {
                          if (window.confirm(`Hủy suất chiếu này và tự động tạo hoàn tiền 100% cho toàn bộ đơn đã thanh toán?`)) {
                            act(() => apiFetch(`/api/admin/showtimes/${s.id}/cancel-all`, { method: 'POST', body: JSON.stringify({ ly_do: 'Hủy lịch bảo trì phòng chiếu' }) }), 'Đã hủy hàng loạt suất chiếu!');
                          }
                        }}
                        className="text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Hủy suất
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'pricing') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
          <h3 className="font-oswald uppercase text-lg font-bold text-[#03599d]">Bảng giá vé (FR-23)</h3>
          {prices.map((p, idx) => (
            <div key={p.id} className="flex items-center justify-between text-sm">
              <span>{p.loai_ghe === 'vip' ? 'Ghế VIP' : 'Ghế Thường'} — {p.loai_ngay === 'cuoi_tuan' ? 'Cuối tuần' : 'Ngày thường'}</span>
              <input
                type="number"
                value={p.gia}
                onChange={(e) => setPrices(prices.map((x, i) => (i === idx ? { ...x, gia: Number(e.target.value) } : x)))}
                className="w-28 px-2.5 py-1 rounded border text-right font-bold"
              />
            </div>
          ))}
          <button onClick={() => act(() => apiFetch('/api/admin/prices', { method: 'PUT', body: JSON.stringify({ items: prices }) }), 'Đã lưu bảng giá mới!')} className="btn-beta px-5 py-2 rounded-lg text-xs font-oswald uppercase font-bold cursor-pointer">
            Lưu bảng giá
          </button>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
          <h3 className="font-oswald uppercase text-lg font-bold text-[#03599d]">Cấu hình hệ thống (BR-07)</h3>
          {configs.map((c) => (
            <div key={c.khoa} className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-600 flex-1">{c.mo_ta}</span>
              <input
                defaultValue={c.gia_tri}
                onBlur={(e) => apiFetch('/api/admin/config', { method: 'PUT', body: JSON.stringify({ key: c.khoa, value: e.target.value }) }).then(() => showToast('Đã lưu cấu hình!')).catch(() => {})}
                className="w-24 px-2 py-1 rounded border text-right font-bold"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'users') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiFetch('/api/admin/branches', { method: 'POST', body: JSON.stringify(branchForm) });
              setBranchForm({ ten: '', dia_chi: '', so_dien_thoai: '' });
              reloadBranches();
              showToast('Đã thêm chi nhánh rạp mới (FR-40)!');
            }}
            className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs"
          >
            <h4 className="font-oswald uppercase font-bold text-[#03599d] text-sm">Thêm chi nhánh rạp (FR-40)</h4>
            <input required placeholder="Tên chi nhánh" value={branchForm.ten} onChange={(e) => setBranchForm({ ...branchForm, ten: e.target.value })} className="w-full px-3 py-1.5 rounded border bg-white" />
            <input required placeholder="Địa chỉ" value={branchForm.dia_chi} onChange={(e) => setBranchForm({ ...branchForm, dia_chi: e.target.value })} className="w-full px-3 py-1.5 rounded border bg-white" />
            <input required placeholder="Số điện thoại" value={branchForm.so_dien_thoai} onChange={(e) => setBranchForm({ ...branchForm, so_dien_thoai: e.target.value })} className="w-full px-3 py-1.5 rounded border bg-white" />
            <button className="btn-beta px-4 py-1.5 rounded font-oswald uppercase font-bold cursor-pointer">Thêm chi nhánh</button>
          </form>

          <form
            onSubmit={(e) => { e.preventDefault(); act(() => apiFetch('/api/admin/staff', { method: 'POST', body: JSON.stringify({ ...staffForm, chi_nhanh_id: staffForm.chi_nhanh_id || branches[0]?.id }) }), 'Đã tạo tài khoản nhân viên & gán chi nhánh (FR-43)!'); }}
            className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs"
          >
            <h4 className="font-oswald uppercase font-bold text-[#03599d] text-sm">Tạo tài khoản nhân viên (FR-43)</h4>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Họ tên" value={staffForm.ho_ten} onChange={(e) => setStaffForm({ ...staffForm, ho_ten: e.target.value })} className="px-3 py-1.5 rounded border bg-white" />
              <input required type="email" placeholder="Email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="px-3 py-1.5 rounded border bg-white" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Mật khẩu" value={staffForm.mat_khau} onChange={(e) => setStaffForm({ ...staffForm, mat_khau: e.target.value })} className="px-3 py-1.5 rounded border bg-white" />
              <select value={staffForm.chi_nhanh_id || branches[0]?.id || ''} onChange={(e) => setStaffForm({ ...staffForm, chi_nhanh_id: e.target.value })} className="px-3 py-1.5 rounded border bg-white">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.ten}</option>)}
              </select>
            </div>
            <button className="btn-beta px-4 py-1.5 rounded font-oswald uppercase font-bold cursor-pointer">Tạo nhân viên</button>
          </form>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500">
              <tr><th className="px-3 py-2 text-left">Họ tên / Email</th><th className="px-3 py-2">Vai trò</th><th className="px-3 py-2">Chi nhánh</th><th className="px-3 py-2">Trạng thái</th><th className="px-3 py-2">Thao tác</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-3 py-2"><strong>{u.ho_ten}</strong><br /><span className="text-slate-400">{u.email}</span></td>
                  <td className="px-3 py-2 text-center font-semibold">{u.vai_tro}</td>
                  <td className="px-3 py-2 text-center">{u.ten_chi_nhanh || '-'}</td>
                  <td className="px-3 py-2 text-center">
                    <span className={`px-2 py-0.5 rounded-full font-bold ${u.trang_thai === 'hoat_dong' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                      {u.trang_thai === 'hoat_dong' ? 'Hoạt động' : 'Bị khóa'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button onClick={() => act(() => apiFetch(`/api/admin/users/${u.id}/toggle-status`, { method: 'PUT' }), 'Đã cập nhật trạng thái tài khoản')} className="text-[#03599d] hover:underline inline-flex items-center gap-1 cursor-pointer">
                      {u.trang_thai === 'hoat_dong' ? <><Lock className="w-3.5 h-3.5" /> Khóa</> : <><Unlock className="w-3.5 h-3.5" /> Mở khóa</>}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // marketing: Combos, Promos, Banners, News, Reviews
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <h4 className="font-oswald uppercase font-bold text-[#03599d]">Mã giảm giá (FR-24)</h4>
          <form onSubmit={(e) => { e.preventDefault(); act(() => apiFetch('/api/admin/promos', { method: 'POST', body: JSON.stringify(promoForm) }), 'Đã tạo mã giảm giá!'); }} className="flex flex-wrap gap-2 text-xs">
            <input required placeholder="Mã (VD: TLU30)" value={promoForm.ma} onChange={(e) => setPromoForm({ ...promoForm, ma: e.target.value.toUpperCase() })} className="px-2 py-1.5 rounded border w-28 font-mono" />
            <input type="number" required value={promoForm.muc_giam} onChange={(e) => setPromoForm({ ...promoForm, muc_giam: Number(e.target.value) })} className="px-2 py-1.5 rounded border w-20" />
            <input required placeholder="Mô tả" value={promoForm.mo_ta} onChange={(e) => setPromoForm({ ...promoForm, mo_ta: e.target.value })} className="px-2 py-1.5 rounded border flex-1" />
            <button className="btn-beta px-3 py-1.5 rounded font-bold cursor-pointer">Thêm</button>
          </form>
          <div className="space-y-1.5 text-xs">
            {promos.map((p) => (
              <div key={p.id} className="flex justify-between items-center bg-slate-50 px-3 py-1.5 rounded">
                <span><strong className="font-mono text-[#03599d]">{p.ma}</strong> ({p.da_su_dung}/{p.so_luot_toi_da}) — {p.mo_ta}</span>
                <button onClick={() => act(() => apiFetch(`/api/admin/promos/${p.id}/toggle`, { method: 'PUT' }), 'Đã đổi trạng thái mã')} className="text-[11px] underline text-slate-600 cursor-pointer">{p.trang_thai === 'hoat_dong' ? 'Tạm ngừng' : 'Kích hoạt'}</button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <h4 className="font-oswald uppercase font-bold text-[#03599d]">Combo bắp nước (FR-49)</h4>
          <form onSubmit={(e) => { e.preventDefault(); act(() => apiFetch('/api/admin/combos', { method: 'POST', body: JSON.stringify(comboForm) }), 'Đã thêm combo!'); }} className="flex flex-wrap gap-2 text-xs">
            <input required placeholder="Tên combo" value={comboForm.ten} onChange={(e) => setComboForm({ ...comboForm, ten: e.target.value })} className="px-2 py-1.5 rounded border flex-1" />
            <input type="number" required value={comboForm.gia} onChange={(e) => setComboForm({ ...comboForm, gia: Number(e.target.value) })} className="px-2 py-1.5 rounded border w-24" />
            <button className="btn-beta px-3 py-1.5 rounded font-bold cursor-pointer">Thêm</button>
          </form>
          <div className="space-y-1.5 text-xs">
            {combos.map((c) => (
              <div key={c.id} className="flex justify-between items-center bg-slate-50 px-3 py-1.5 rounded">
                <span><strong>{c.ten}</strong> — {formatMoney(c.gia)}</span>
                <button onClick={() => act(() => apiFetch(`/api/admin/combos/${c.id}`, { method: 'PUT', body: JSON.stringify({ trang_thai: c.trang_thai === 'dang_ban' ? 'ngung_ban' : 'dang_ban' }) }), 'Đã cập nhật combo')} className="text-[11px] underline text-slate-600 cursor-pointer">
                  {c.trang_thai === 'dang_ban' ? 'Ngừng bán' : 'Mở bán'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
        <h4 className="font-oswald uppercase font-bold text-[#03599d]">Duyệt bình luận / đánh giá phim (FR-47)</h4>
        {reviews.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded text-xs">
            <div>
              <strong>{r.ten_phim}</strong> — {r.ho_ten} ({r.diem}★): "{r.noi_dung}"
            </div>
            <button
              onClick={() => act(() => apiFetch(`/api/admin/reviews/${r.id}/status`, { method: 'PUT', body: JSON.stringify({ trang_thai_duyet: r.trang_thai_duyet === 'da_duyet' ? 'da_an' : 'da_duyet' }) }), 'Đã cập nhật hiển thị bình luận')}
              className="px-2.5 py-1 rounded border bg-white inline-flex items-center gap-1 cursor-pointer"
            >
              {r.trang_thai_duyet === 'da_duyet' ? <><EyeOff className="w-3.5 h-3.5" /> Ẩn</> : <><Eye className="w-3.5 h-3.5" /> Duyệt hiện</>}
            </button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
          <h4 className="font-oswald uppercase font-bold text-[#03599d]">Banner trang chủ (FR-48)</h4>
          {banners.map((b) => (
            <div key={b.id} className="flex justify-between items-center bg-slate-50 px-3 py-1.5 rounded">
              <span className="truncate flex-1 pr-2"><strong>{b.tieu_de}</strong> ({formatDateVN(b.bat_dau)} – {formatDateVN(b.ket_thuc)})</span>
              <button onClick={() => act(() => apiFetch(`/api/admin/banners/${b.id}/toggle`, { method: 'PUT' }), 'Đã đổi trạng thái banner')} className="underline text-[#03599d] cursor-pointer">{b.trang_thai === 'hien_thi' ? 'Ẩn' : 'Hiện'}</button>
            </div>
          ))}
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
          <h4 className="font-oswald uppercase font-bold text-[#03599d]">Tin tức & Khuyến mãi (FR-48)</h4>
          {news.map((n) => (
            <div key={n.id} className="flex justify-between items-center bg-slate-50 px-3 py-1.5 rounded">
              <span className="truncate flex-1 pr-2"><strong>{n.tieu_de}</strong></span>
              <button onClick={() => act(() => apiFetch(`/api/admin/news/${n.id}/toggle`, { method: 'PUT' }), 'Đã đổi trạng thái bài viết')} className="underline text-[#03599d] cursor-pointer">{n.trang_thai === 'hien_thi' ? 'Ẩn' : 'Hiện'}</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
