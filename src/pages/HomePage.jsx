import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search, Filter, Calendar, Sparkles, Tag, ArrowRight } from 'lucide-react';
import { apiFetch, formatDateVN } from '../api';
import { useApp } from '../context/AppContext';
import MovieCard from '../components/MovieCard';

const MOVIE_TABS = [
  { key: 'sap_chieu', label: 'Phim sắp chiếu' },
  { key: 'dang_chieu', label: 'Phim đang chiếu' },
  { key: 'dac_biet', label: 'Suất chiếu đặc biệt' },
];

export default function HomePage() {
  const { selectedBranchId, selectedBranch } = useApp();
  const [banners, setBanners] = useState([]);
  const [slide, setSlide] = useState(0);
  const [activeTab, setActiveTab] = useState('dang_chieu');
  const [movies, setMovies] = useState([]);
  const [genres, setGenres] = useState([]);
  const [selectedGenre, setSelectedGenre] = useState('all');
  const [search, setSearch] = useState('');
  const [news, setNews] = useState([]);
  const [promos, setPromos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/banners').then(setBanners).catch(() => {});
    apiFetch('/api/genres').then(setGenres).catch(() => {});
    apiFetch('/api/news').then(setNews).catch(() => {});
    apiFetch('/api/promotions').then(setPromos).catch(() => {});
  }, []);

  useEffect(() => {
    if (banners.length <= 1) return;
    const t = setInterval(() => setSlide((s) => (s + 1) % banners.length), 5500);
    return () => clearInterval(t);
  }, [banners.length]);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      status: activeTab,
      genre: selectedGenre,
    });
    if (search.trim()) params.set('search', search.trim());
    if (selectedBranchId && activeTab !== 'sap_chieu') params.set('branchId', String(selectedBranchId));
    apiFetch(`/api/movies?${params.toString()}`)
      .then(setMovies)
      .catch(() => setMovies([]))
      .finally(() => setLoading(false));
  }, [activeTab, selectedGenre, search, selectedBranchId]);

  const currentBanner = banners[slide];

  return (
    <div>
      {/* Hero Banner Carousel */}
      <section className="relative bg-[#0b1320] overflow-hidden">
        {currentBanner ? (
          <div className="relative h-[320px] sm:h-[420px] lg:h-[490px] w-full">
            <img
              src={currentBanner.hinh_anh}
              alt={currentBanner.tieu_de}
              className="w-full h-full object-cover object-center transition-all duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#041d38]/85 via-[#03599d]/40 to-transparent flex items-center">
              <div className="max-w-[1200px] mx-auto px-6 sm:px-10 w-full">
                <div className="max-w-xl text-white space-y-3 sm:space-y-4">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f97316] text-xs font-bold uppercase tracking-wider font-oswald">
                    <Sparkles className="w-3.5 h-3.5" /> Ưu đãi nổi bật tại TLU Cinema
                  </span>
                  <h1 className="font-oswald text-3xl sm:text-5xl font-bold uppercase leading-tight drop-shadow">
                    {currentBanner.tieu_de}
                  </h1>
                  <p className="text-sm sm:text-base text-sky-100 leading-relaxed drop-shadow">
                    {currentBanner.mo_ta}
                  </p>
                  <div className="pt-2 flex flex-wrap gap-3">
                    <Link
                      to={currentBanner.lien_ket || '/lich-chieu'}
                      className="btn-beta px-6 py-3 rounded-md font-oswald font-bold uppercase tracking-wider text-sm inline-flex items-center gap-2 shadow-lg"
                    >
                      Đặt vé ngay <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link
                      to="/lich-chieu"
                      className="px-6 py-3 rounded-md bg-white/15 hover:bg-white/25 backdrop-blur-sm border border-white/40 text-white font-oswald font-bold uppercase tracking-wider text-sm transition"
                    >
                      Xem lịch chiếu
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            {banners.length > 1 && (
              <>
                <button
                  onClick={() => setSlide((s) => (s - 1 + banners.length) % banners.length)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 hover:bg-[#03599d] text-white flex items-center justify-center transition"
                  aria-label="Banner trước"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  onClick={() => setSlide((s) => (s + 1) % banners.length)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 hover:bg-[#03599d] text-white flex items-center justify-center transition"
                  aria-label="Banner tiếp"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2">
                  {banners.map((b, idx) => (
                    <button
                      key={b.id}
                      onClick={() => setSlide(idx)}
                      className={`h-2.5 rounded-full transition-all ${
                        idx === slide ? 'w-8 bg-[#3db1f3]' : 'w-2.5 bg-white/60 hover:bg-white'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="h-[320px] flex items-center justify-center text-white">Đang tải banner...</div>
        )}
      </section>

      {/* Main Movie Section — Beta Cinemas iconic tab switcher */}
      <section className="max-w-[1200px] mx-auto px-4 pt-10 pb-8">
        <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-12 border-b border-slate-200 mb-6">
          {MOVIE_TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className={`font-oswald uppercase text-xl sm:text-2xl font-bold pb-3 border-b-4 transition cursor-pointer ${
                  active
                    ? 'text-[#03599d] border-[#03599d]'
                    : 'text-slate-600 border-transparent hover:text-[#03599d]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Filter & Search bar (FR-06) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-8 bg-[#f8f9fb] p-3 rounded-xl border border-slate-200">
          <div className="text-sm text-slate-600 flex items-center gap-2 px-1">
            <Calendar className="w-4 h-4 text-[#03599d]" />
            <span>
              Đang hiển thị phim tại: <strong className="text-[#03599d]">{selectedBranch?.ten || 'Tất cả rạp'}</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm tên phim..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full sm:w-56 pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#03599d]"
              />
            </div>
            <div className="relative">
              <Filter className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={selectedGenre}
                onChange={(e) => setSelectedGenre(e.target.value)}
                className="pl-9 pr-8 py-1.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#03599d]"
              >
                <option value="all">Tất cả thể loại</option>
                {genres.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 4-column movie grid */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-[2/3] bg-slate-200 rounded-xl" />
                <div className="h-5 bg-slate-200 rounded mt-3 w-3/4" />
                <div className="h-4 bg-slate-200 rounded mt-2 w-1/2" />
              </div>
            ))}
          </div>
        ) : movies.length === 0 ? (
          <div className="py-16 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300">
            <p className="text-slate-600 font-semibold">Không tìm thấy phim phù hợp.</p>
            <p className="text-sm text-slate-400 mt-1">Thử đổi tab, thể loại hoặc chi nhánh rạp khác.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-7">
            {movies.map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </div>
        )}
      </section>

      {/* Active promo codes strip */}
      {promos.length > 0 && (
        <section className="bg-gradient-to-r from-[#03599d] via-[#0e6cb5] to-[#258dcf] py-8 my-8">
          <div className="max-w-[1200px] mx-auto px-4">
            <h2 className="font-oswald uppercase text-2xl font-bold text-white text-center mb-5 flex items-center justify-center gap-2">
              <Tag className="w-5 h-5 text-amber-300" /> Mã giảm giá đang áp dụng
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {promos.slice(0, 3).map((p) => (
                <div key={p.id} className="bg-white rounded-xl p-4 shadow-md flex items-center justify-between gap-3">
                  <div>
                    <div className="font-oswald text-xl font-bold text-[#03599d] tracking-wider">{p.ma}</div>
                    <p className="text-xs text-slate-600 mt-0.5">{p.mo_ta}</p>
                    <p className="text-[11px] text-slate-400 mt-1">HSD: {formatDateVN(p.han_dung)}</p>
                  </div>
                  <div className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-100 text-amber-800 font-oswald font-bold text-sm">
                    {p.loai_giam === 'phan_tram' ? `-${p.muc_giam}%` : `-${(p.muc_giam / 1000).toFixed(0)}K`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* News & Promotions section */}
      <section className="max-w-[1200px] mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6 border-b-2 border-[#03599d] pb-2">
          <h2 className="font-oswald uppercase text-2xl sm:text-3xl font-bold text-[#03599d]">
            Tin mới và ưu đãi
          </h2>
          <Link to="/tin-tuc" className="text-sm font-semibold text-[#03599d] hover:text-[#f97316] flex items-center gap-1">
            Xem tất cả <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {news.slice(0, 4).map((n) => (
            <Link
              key={n.id}
              to="/tin-tuc"
              className="group bg-white rounded-xl overflow-hidden border border-slate-200 hover:shadow-lg transition flex flex-col"
            >
              <div className="aspect-[16/10] bg-slate-100 overflow-hidden relative">
                <img
                  src={n.hinh_anh}
                  alt={n.tieu_de}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                />
                <span className="absolute top-2 left-2 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#f97316] text-white">
                  {n.loai === 'khuyen_mai' ? 'Khuyến mãi' : n.loai === 'su_kien' ? 'Sự kiện' : 'Tin tức'}
                </span>
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <p className="text-[11px] text-slate-400 mb-1">{formatDateVN(n.ngay_dang)}</p>
                <h3 className="font-oswald font-bold text-base text-[#03599d] group-hover:text-[#f97316] line-clamp-2 uppercase">
                  {n.tieu_de}
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 line-clamp-2 flex-1">{n.tom_tat}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
