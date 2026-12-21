import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { MapPin, Calendar, Armchair, Clock } from 'lucide-react';
import { apiFetch, getNextDays, formatTimeVN, formatMoney } from '../api';
import { useApp } from '../context/AppContext';

export default function ShowtimesPage() {
  const { branches, selectedBranchId, selectBranch } = useApp();
  const days = getNextDays(5);
  const [activeDay, setActiveDay] = useState(days[0].iso);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    if (!selectedBranchId) return;
    setLoading(true);
    apiFetch(`/api/showtimes?branchId=${selectedBranchId}&date=${activeDay}`)
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [selectedBranchId, activeDay]);

  const grouped = useMemo(() => {
    const map = {};
    for (const r of rows) {
      if (!map[r.phim_id]) {
        map[r.phim_id] = {
          phim_id: r.phim_id,
          ten_phim: r.ten_phim,
          poster: r.poster,
          thoi_luong: r.thoi_luong,
          the_loai: r.the_loai,
          do_tuoi: r.do_tuoi,
          dinh_dang: r.dinh_dang,
          showtimes: [],
        };
      }
      map[r.phim_id].showtimes.push(r);
    }
    return Object.values(map);
  }, [rows]);

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[#03599d] pb-4 mb-6">
        <h1 className="font-oswald uppercase text-3xl font-bold text-[#03599d]">
          Lịch chiếu theo rạp
        </h1>
        <div className="flex items-center gap-2">
          <MapPin className="w-5 h-5 text-[#03599d]" />
          <select
            value={selectedBranchId || ''}
            onChange={(e) => selectBranch(e.target.value)}
            className="px-4 py-2 rounded-lg border-2 border-[#03599d] bg-white font-semibold text-sm text-[#03599d]"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.ten}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Date strip */}
      <div className="flex gap-2.5 overflow-x-auto pb-3 mb-8">
        {days.map((d) => (
          <button
            key={d.iso}
            onClick={() => setActiveDay(d.iso)}
            className={`shrink-0 px-5 py-2.5 rounded-xl border text-center cursor-pointer transition ${
              activeDay === d.iso
                ? 'bg-[#03599d] text-white border-[#03599d] shadow-md'
                : 'bg-white border-slate-200 hover:bg-sky-50 text-slate-700'
            }`}
          >
            <div className="font-oswald text-xl font-bold leading-none">{d.dayNum}/{d.monthNum}</div>
            <div className="text-xs mt-1">{d.dow}</div>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center text-slate-400">Đang tải lịch chiếu...</div>
      ) : grouped.length === 0 ? (
        <div className="py-16 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300">
          <Calendar className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-slate-600 font-semibold">Không có suất chiếu nào trong ngày đã chọn.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map((g) => (
            <div key={g.phim_id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row gap-6">
              <Link to={`/phim/${g.phim_id}`} className="w-full sm:w-40 shrink-0">
                <div className="aspect-[2/3] rounded-xl overflow-hidden shadow relative">
                  <img src={g.poster} alt={g.ten_phim} className="w-full h-full object-cover" />
                  <span className={`absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded age-badge-${g.do_tuoi}`}>
                    {g.do_tuoi}
                  </span>
                </div>
              </Link>
              <div className="flex-1">
                <Link to={`/phim/${g.phim_id}`}>
                  <h2 className="font-oswald uppercase text-2xl font-bold text-[#03599d] hover:text-[#f97316]">
                    {g.ten_phim}
                  </h2>
                </Link>
                <div className="flex flex-wrap gap-3 text-xs text-slate-600 mt-1.5 mb-4">
                  <span className="font-semibold text-[#03599d] bg-sky-50 px-2 py-0.5 rounded">{g.dinh_dang}</span>
                  <span>{g.the_loai}</span>
                  <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {g.thoi_luong} phút</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                  {g.showtimes.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => navigate(`/dat-ve/${s.id}`)}
                      className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-[#03599d] hover:text-white hover:border-[#03599d] transition text-center cursor-pointer group"
                    >
                      <div className="font-oswald text-lg font-bold">{formatTimeVN(s.gio_bat_dau)}</div>
                      <div className="text-[10px] opacity-80">{s.ten_phong.split('(')[0]}</div>
                      <div className="text-[11px] font-semibold mt-0.5 flex items-center justify-center gap-1">
                        <Armchair className="w-3 h-3" /> {s.ghe_con_trong} • {formatMoney(s.gia_thuong).replace('000đ', 'K')}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
