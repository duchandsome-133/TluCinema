import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Play, Clock, Calendar, Film, Star, Armchair, MapPin, UserCheck, Send } from 'lucide-react';
import { apiFetch, formatDateVN, formatTimeVN, formatMoney, getNextDays } from '../api';
import { useApp } from '../context/AppContext';

export default function MovieDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, branches, selectedBranchId, selectBranch, setTrailerUrl, showToast } = useApp();
  const days = getNextDays(5);
  const [movie, setMovie] = useState(null);
  const [activeDay, setActiveDay] = useState(days[0].iso);
  const [showtimes, setShowtimes] = useState([]);
  const [canReviewInfo, setCanReviewInfo] = useState({ can_review: false, has_used_ticket: false });
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadMovie = useCallback(() => {
    apiFetch(`/api/movies/${id}`).then(setMovie).catch(() => setMovie(null));
  }, [id]);

  useEffect(() => {
    loadMovie();
  }, [loadMovie]);

  useEffect(() => {
    if (!selectedBranchId) return;
    apiFetch(`/api/showtimes?movieId=${id}&branchId=${selectedBranchId}&date=${activeDay}`)
      .then(setShowtimes)
      .catch(() => setShowtimes([]));
  }, [id, selectedBranchId, activeDay]);

  useEffect(() => {
    if (!user) {
      setCanReviewInfo({ can_review: false, has_used_ticket: false });
      return;
    }
    apiFetch(`/api/movies/${id}/can-review`).then(setCanReviewInfo).catch(() => {});
  }, [id, user]);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch(`/api/movies/${id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ diem: rating, noi_dung: comment }),
      });
      showToast('Cảm ơn bạn đã gửi đánh giá phim!');
      setComment('');
      loadMovie();
      setCanReviewInfo({ can_review: false, has_used_ticket: true });
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!movie) {
    return <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center text-slate-500">Đang tải thông tin phim...</div>;
  }

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="text-sm text-slate-500 mb-6">
        <Link to="/" className="hover:text-[#03599d]">Trang chủ</Link> /{' '}
        <span className="text-[#03599d] font-semibold">{movie.ten}</span>
      </div>

      {/* Top info card */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 mb-12">
        <div className="md:col-span-4 lg:col-span-3">
          <div className="relative aspect-[2/3] rounded-xl overflow-hidden shadow-lg bg-slate-100">
            <img src={movie.poster} alt={movie.ten} className="w-full h-full object-cover" />
            <span className={`absolute top-3 right-3 text-xs font-bold px-2.5 py-1 rounded font-oswald age-badge-${movie.do_tuoi}`}>
              {movie.do_tuoi}
            </span>
          </div>
          {movie.trailer && (
            <button
              onClick={() => setTrailerUrl({ title: movie.ten, url: movie.trailer })}
              className="mt-4 w-full py-2.5 rounded-lg btn-beta-outline font-oswald uppercase font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" /> Xem trailer
            </button>
          )}
        </div>

        <div className="md:col-span-8 lg:col-span-9 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded bg-[#03599d] text-white text-xs font-bold uppercase">{movie.dinh_dang}</span>
            <span className="px-2.5 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-bold flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              {movie.diem_tb > 0 ? `${movie.diem_tb}/5 (${movie.so_danh_gia} đánh giá)` : 'Chưa có đánh giá'}
            </span>
          </div>

          <h1 className="font-oswald text-3xl sm:text-4xl font-bold uppercase text-[#03599d]">{movie.ten}</h1>
          <p className="text-slate-700 leading-relaxed text-[15px]">{movie.mo_ta}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#f8f9fb] p-4 rounded-xl border border-slate-200 text-sm">
            <p><strong className="text-slate-800">Đạo diễn:</strong> {movie.dao_dien || 'Đang cập nhật'}</p>
            <p><strong className="text-slate-800">Diễn viên:</strong> {movie.dien_vien || 'Đang cập nhật'}</p>
            <p className="flex items-center gap-1.5"><Film className="w-4 h-4 text-[#03599d]" /> <strong>Thể loại:</strong> {movie.the_loai}</p>
            <p className="flex items-center gap-1.5"><Clock className="w-4 h-4 text-[#03599d]" /> <strong>Thời lượng:</strong> {movie.thoi_luong} phút</p>
            <p className="flex items-center gap-1.5"><Calendar className="w-4 h-4 text-[#03599d]" /> <strong>Khởi chiếu:</strong> {formatDateVN(movie.ngay_khoi_chieu)}</p>
            <p><strong>Phân loại độ tuổi:</strong> <span className={`px-2 py-0.5 rounded text-xs font-bold age-badge-${movie.do_tuoi}`}>{movie.do_tuoi}</span></p>
          </div>

          {/* Showtimes section */}
          <div className="pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 border-b-2 border-[#03599d] pb-2">
              <h2 className="font-oswald uppercase text-2xl font-bold text-[#03599d]">Lịch chiếu phim</h2>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#03599d]" />
                <select
                  value={selectedBranchId || ''}
                  onChange={(e) => selectBranch(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-semibold"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.ten}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
              {days.map((d) => (
                <button
                  key={d.iso}
                  onClick={() => setActiveDay(d.iso)}
                  className={`shrink-0 px-4 py-2 rounded-lg border text-center cursor-pointer transition ${
                    activeDay === d.iso
                      ? 'bg-[#03599d] text-white border-[#03599d]'
                      : 'bg-white border-slate-200 hover:bg-sky-50 text-slate-700'
                  }`}
                >
                  <div className="font-oswald font-bold text-lg leading-none">{d.dayNum}/{d.monthNum}</div>
                  <div className="text-[11px] mt-0.5">{d.dow}</div>
                </button>
              ))}
            </div>

            {showtimes.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-sm">
                Không có suất chiếu nào cho ngày này tại rạp đã chọn.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {showtimes.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => navigate(`/dat-ve/${s.id}`)}
                    className="p-3 rounded-xl border border-slate-200 hover:border-[#03599d] hover:bg-sky-50 bg-white transition text-left cursor-pointer group"
                  >
                    <div className="font-oswald text-2xl font-bold text-[#03599d] group-hover:text-[#f97316]">
                      {formatTimeVN(s.gio_bat_dau)}
                    </div>
                    <div className="text-xs text-slate-500">{s.ten_phong}</div>
                    <div className="mt-1.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1 text-emerald-700 font-medium">
                        <Armchair className="w-3.5 h-3.5" /> {s.ghe_con_trong} trống
                      </span>
                      <span className="font-bold text-slate-800">{formatMoney(s.gia_thuong)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Reviews Section (FR-46, FR-47) */}
      <section className="bg-[#f8f9fb] rounded-2xl p-6 border border-slate-200">
        <h2 className="font-oswald uppercase text-2xl font-bold text-[#03599d] mb-4 flex items-center gap-2">
          <Star className="w-5 h-5 text-amber-500 fill-amber-500" /> Đánh giá từ khán giả ({movie.reviews?.length || 0})
        </h2>

        {canReviewInfo.can_review ? (
          <form onSubmit={handleReviewSubmit} className="bg-white p-4 rounded-xl border border-sky-200 mb-6 space-y-3">
            <p className="text-sm font-semibold text-[#03599d] flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" /> Bạn đã xem phim này — hãy chia sẻ cảm nhận (1–5 sao):
            </p>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  onClick={() => setRating(star)}
                  className="p-1 cursor-pointer"
                >
                  <Star className={`w-7 h-7 ${star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                </button>
              ))}
              <span className="ml-2 font-bold text-sm text-slate-700">{rating}/5 sao</span>
            </div>
            <textarea
              rows={3}
              required
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Viết bình luận của bạn về bộ phim..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#03599d]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="btn-beta px-5 py-2 rounded-lg text-sm font-oswald uppercase font-bold flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" /> Gửi đánh giá
            </button>
          </form>
        ) : (
          <p className="text-xs text-slate-500 bg-white px-4 py-2.5 rounded-lg border border-slate-200 mb-5">
            {!user
              ? 'Đăng nhập và có vé "Đã sử dụng" của phim này để gửi đánh giá.'
              : canReviewInfo.existing_review
              ? 'Bạn đã gửi đánh giá cho bộ phim này (mỗi khách tối đa 1 lần/phim).'
              : 'Chỉ khách hàng đã có vé "Đã sử dụng" của phim này mới được đánh giá.'}
          </p>
        )}

        <div className="space-y-3">
          {movie.reviews?.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">Chưa có bình luận nào cho phim này.</p>
          ) : (
            movie.reviews.map((r) => (
              <div key={r.id} className="bg-white p-4 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between mb-1.5">
                  <strong className="text-sm text-slate-800">{r.ho_ten}</strong>
                  <span className="text-xs text-slate-400">{formatDateVN(r.created_at)}</span>
                </div>
                <div className="flex items-center gap-0.5 mb-2">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} className={`w-3.5 h-3.5 ${s <= r.diem ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`} />
                  ))}
                </div>
                <p className="text-sm text-slate-700">{r.noi_dung}</p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
