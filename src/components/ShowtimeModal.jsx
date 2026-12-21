import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, MapPin, Calendar, Clock, Armchair } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, getNextDays, formatMoney, formatTimeVN } from '../api';

export default function ShowtimeModal() {
  const { showtimeMovie, setShowtimeMovie, branches, selectedBranchId, selectBranch } = useApp();
  const days = getNextDays(5);
  const [activeDay, setActiveDay] = useState(days[0].iso);
  const [showtimes, setShowtimes] = useState([]);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!showtimeMovie || !selectedBranchId) return;
    setLoading(true);
    apiFetch(`/api/showtimes?movieId=${showtimeMovie.id}&branchId=${selectedBranchId}&date=${activeDay}`)
      .then((data) => setShowtimes(data))
      .catch(() => setShowtimes([]))
      .finally(() => setLoading(false));
  }, [showtimeMovie, selectedBranchId, activeDay]);

  if (!showtimeMovie) return null;

  const branchName = branches.find((b) => b.id === selectedBranchId)?.ten || '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#03599d] to-[#258dcf] text-white">
          <div>
            <p className="text-xs uppercase tracking-wider opacity-90">Lịch chiếu</p>
            <h3 className="font-oswald font-bold text-xl uppercase">{showtimeMovie.ten}</h3>
          </div>
          <button
            onClick={() => setShowtimeMovie(null)}
            className="p-1.5 rounded-full hover:bg-white/20 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {/* Branch picker */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2 text-sm text-slate-700 font-semibold">
              <MapPin className="w-4 h-4 text-[#03599d]" />
              <span>Rạp đang chọn:</span>
              <span className="text-[#03599d]">{branchName}</span>
            </div>
            <select
              value={selectedBranchId || ''}
              onChange={(e) => selectBranch(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-medium focus:outline-none focus:border-[#03599d]"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.ten}</option>
              ))}
            </select>
          </div>

          {/* Date strip */}
          <div>
            <p className="text-xs font-bold uppercase text-slate-500 mb-2 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> Chọn ngày chiếu
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {days.map((d) => (
                <button
                  key={d.iso}
                  onClick={() => setActiveDay(d.iso)}
                  className={`shrink-0 px-4 py-2 rounded-lg border text-center transition ${
                    activeDay === d.iso
                      ? 'bg-[#03599d] text-white border-[#03599d] shadow'
                      : 'bg-slate-50 hover:bg-sky-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <div className="font-oswald text-lg font-bold leading-none">{d.dayNum}/{d.monthNum}</div>
                  <div className="text-[11px] mt-0.5 opacity-90">{d.dow}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Showtimes */}
          <div>
            <p className="text-xs font-bold uppercase text-slate-500 mb-2.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Chọn suất chiếu ({showtimeMovie.dinh_dang})
            </p>
            {loading ? (
              <div className="py-10 text-center text-slate-400 text-sm">Đang tải lịch chiếu...</div>
            ) : showtimes.length === 0 ? (
              <div className="py-10 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300">
                <p className="text-slate-600 font-medium">Chưa có suất chiếu cho ngày này tại {branchName}.</p>
                <p className="text-xs text-slate-400 mt-1">Vui lòng thử chọn ngày hoặc chi nhánh rạp khác.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {showtimes.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      setShowtimeMovie(null);
                      navigate(`/dat-ve/${s.id}`);
                    }}
                    className="group p-3 rounded-lg border border-slate-200 bg-white hover:border-[#03599d] hover:bg-sky-50/60 transition text-left cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-oswald text-xl font-bold text-[#03599d] group-hover:text-[#f97316]">
                        {formatTimeVN(s.gio_bat_dau)}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                        {s.ten_phong.split('(')[0].trim()}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs text-slate-600 flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Armchair className="w-3.5 h-3.5 text-emerald-600" />
                        {s.ghe_con_trong} ghế trống
                      </span>
                      <span className="font-semibold text-slate-800">{formatMoney(s.gia_thuong)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
