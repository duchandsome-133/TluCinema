import React from 'react';
import { Link } from 'react-router-dom';
import { Play, Ticket, Clock, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function MovieCard({ movie }) {
  const { setTrailerUrl, setShowtimeMovie } = useApp();

  return (
    <article className="group flex flex-col bg-white rounded-2xl overflow-hidden border border-slate-100 shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1.5 p-2.5">
      {/* Poster wrapper */}
      <div className="relative aspect-[2/3] rounded-xl overflow-hidden shadow-md bg-slate-100">
        {movie.nhan_hot ? <div className="movie-ribbon">HOT</div> : null}

        <span
          className={`absolute top-2.5 right-2.5 z-10 text-[11px] font-bold px-2 py-0.5 rounded font-oswald tracking-wider shadow age-badge-${movie.do_tuoi}`}
        >
          {movie.do_tuoi}
        </span>

        <span className="absolute bottom-2.5 left-2.5 z-10 text-[10px] font-semibold px-2 py-0.5 rounded bg-black/70 text-white backdrop-blur-sm">
          {movie.dinh_dang}
        </span>

        {movie.diem_tb > 0 && (
          <span className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-0.5 text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-400 text-slate-900 shadow">
            <Star className="w-3 h-3 fill-slate-900" /> {movie.diem_tb}
          </span>
        )}

        <img
          src={movie.poster}
          alt={movie.ten}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />

        {/* Hover overlay with trailer play button — classic Beta Cinemas UX */}
        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col items-center justify-center gap-3 p-4">
          {movie.trailer && (
            <button
              onClick={(e) => {
                e.preventDefault();
                setTrailerUrl({ title: movie.ten, url: movie.trailer });
              }}
              className="w-14 h-14 rounded-full bg-white/90 hover:bg-white text-[#03599d] flex items-center justify-center shadow-lg hover:scale-110 transition"
              title="Xem trailer"
            >
              <Play className="w-6 h-6 fill-[#03599d] ml-0.5" />
            </button>
          )}
          <Link
            to={`/phim/${movie.id}`}
            className="text-xs font-semibold text-white border border-white/80 rounded-full px-4 py-1.5 hover:bg-white hover:text-[#03599d] transition"
          >
            Xem chi tiết
          </Link>
        </div>
      </div>

      {/* Metadata */}
      <div className="pt-4 px-1 pb-1 flex-1 flex flex-col">
        <Link to={`/phim/${movie.id}`}>
          <h3 className="font-oswald font-bold text-xl leading-snug text-[#03599d] hover:text-[#f97316] transition line-clamp-1 uppercase">
            {movie.ten}
          </h3>
        </Link>

        <div className="mt-2 space-y-1 text-sm text-slate-600 flex-1">
          <p className="line-clamp-1">
            <strong className="text-slate-800">Thể loại:</strong> {movie.the_loai}
          </p>
          <p className="flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-slate-400" />
            <strong className="text-slate-800">Thời lượng:</strong> {movie.thoi_luong} phút
          </p>
        </div>

        {/* Buy ticket CTA */}
        <button
          onClick={() => setShowtimeMovie(movie)}
          className="mt-4 w-full py-3 rounded-xl btn-beta font-oswald font-bold text-[15px] uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
        >
          <Ticket className="w-4 h-4" />
          {movie.trang_thai === 'sap_chieu' ? 'Xem lịch / Chi tiết' : 'Mua vé'}
        </button>
      </div>
    </article>
  );
}
