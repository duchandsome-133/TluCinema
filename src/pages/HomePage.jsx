import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Sparkles, Tag, ArrowRight } from 'lucide-react';
import { apiFetch, formatDateVN } from '../api';
import MovieCard from '../components/MovieCard';
import PromoSideVideo from '../components/PromoSideVideo';

const MOVIE_TABS = [
  { key: 'sap_chieu', label: 'Phim sắp chiếu' },
  { key: 'dang_chieu', label: 'Phim đang chiếu' },
  { key: 'dac_biet', label: 'Suất chiếu đặc biệt' },
];

export default function HomePage() {
  const [banners, setBanners] = useState([]);
  const [slide, setSlide] = useState(0);
  const [activeTab, setActiveTab] = useState('dang_chieu');
  const [movies, setMovies] = useState([]);
  const [news, setNews] = useState([]);
  const [promos, setPromos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/banners').then(setBanners).catch(() => {});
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
    const params = new URLSearchParams({ status: activeTab });
    apiFetch(`/api/movies?${params.toString()}`)
      .then(setMovies)
      .catch(() => setMovies([]))
      .finally(() => setLoading(false));
  }, [activeTab]);

  const currentBanner = banners[slide];

  return (
    <div>
      {/* Hero Banner Carousel */}
      <section className="relative bg-[#0b1320] overflow-hidden">
        {currentBanner ? (
          <div className="relative h-[380px] sm:h-[480px] lg:h-[580px] xl:h-[620px] w-full">
            <img
              src={currentBanner.hinh_anh}
              alt={currentBanner.tieu_de}
              className="w-full h-full object-cover object-center transition-all duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#041d38]/90 via-[#03599d]/45 to-transparent flex items-center">
              <div className="max-w-[1380px] mx-auto px-6 sm:px-10 w-full">
                <div className="max-w-2xl text-white space-y-4 sm:space-y-5">
                  <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#f97316] text-xs sm:text-sm font-bold uppercase tracking-wider font-oswald shadow">
                    <Sparkles className="w-4 h-4" /> Ưu đãi nổi bật tại TLU Cinema
                  </span>
                  <h1 className="font-oswald text-4xl sm:text-5xl lg:text-6xl font-bold uppercase leading-tight drop-shadow-md">
                    {currentBanner.tieu_de}
                  </h1>
                  <p className="text-base sm:text-lg text-sky-100 leading-relaxed drop-shadow max-w-xl">
                    {currentBanner.mo_ta}
                  </p>
                  <div className="pt-2 flex flex-wrap gap-4">
                    <Link
                      to={currentBanner.lien_ket || '/lich-chieu'}
                      className="btn-beta px-7 py-3.5 rounded-xl font-oswald font-bold uppercase tracking-wider text-base inline-flex items-center gap-2 shadow-xl"
                    >
                      Đặt vé ngay <ArrowRight className="w-5 h-5" />
                    </Link>
                    <Link
                      to="/lich-chieu"
                      className="px-7 py-3.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm border border-white/40 text-white font-oswald font-bold uppercase tracking-wider text-base transition"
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
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/40 hover:bg-[#03599d] text-white flex items-center justify-center transition shadow-lg cursor-pointer"
                  aria-label="Banner trước"
                >
                  <ChevronLeft className="w-7 h-7" />
                </button>
                <button
                  onClick={() => setSlide((s) => (s + 1) % banners.length)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/40 hover:bg-[#03599d] text-white flex items-center justify-center transition shadow-lg cursor-pointer"
                  aria-label="Banner tiếp"
                >
                  <ChevronRight className="w-7 h-7" />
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
      <section className="max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-6 pt-12 pb-10 flex items-start justify-center gap-5 2xl:gap-8">
        {/* Left Christmas Promo Banner */}
        <aside className="hidden xl:block w-[150px] 2xl:w-[216px] shrink-0 sticky top-[max(8.5rem,calc(50vh-170px))] mt-14">
          <PromoSideVideo />
        </aside>

        {/* Center Movie List */}
        <div className="flex-1 max-w-[1380px] min-w-0">
        <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-14 border-b border-slate-200 mb-9">
          {MOVIE_TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className={`font-oswald uppercase text-2xl sm:text-3xl font-bold pb-4 border-b-4 transition cursor-pointer ${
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

        {/* 4-column movie grid */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-7">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-[2/3] bg-slate-200 rounded-2xl" />
                <div className="h-5 bg-slate-200 rounded mt-3 w-3/4" />
                <div className="h-4 bg-slate-200 rounded mt-2 w-1/2" />
              </div>
            ))}
          </div>
        ) : movies.length === 0 ? (
          <div className="py-16 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300">
            <p className="text-slate-600 font-semibold text-lg">Không tìm thấy phim phù hợp.</p>
            <p className="text-sm text-slate-400 mt-1">Thử đổi tab, thể loại hoặc chi nhánh rạp khác.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7 lg:gap-8">
            {movies.map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </div>
        )}
        </div>

        {/* Right Christmas Promo Banner */}
        <aside className="hidden xl:block w-[150px] 2xl:w-[216px] shrink-0 sticky top-[max(8.5rem,calc(50vh-170px))] mt-14">
          <PromoSideVideo />
        </aside>
      </section>

      {/* Active promo codes strip */}
      {promos.length > 0 && (
        <section className="bg-gradient-to-r from-[#03599d] via-[#0e6cb5] to-[#258dcf] py-12 my-10">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="font-oswald uppercase text-3xl font-bold text-white text-center mb-7 flex items-center justify-center gap-2.5">
              <Tag className="w-6 h-6 text-amber-300" /> Mã giảm giá đang áp dụng
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {promos.slice(0, 3).map((p) => (
                <div key={p.id} className="bg-white rounded-2xl p-5 shadow-lg flex items-center justify-between gap-4 hover:-translate-y-0.5 transition">
                  <div>
                    <div className="font-oswald text-2xl font-bold text-[#03599d] tracking-wider">{p.ma}</div>
                    <p className="text-sm text-slate-600 mt-1">{p.mo_ta}</p>
                    <p className="text-xs text-slate-400 mt-1.5">HSD: {formatDateVN(p.han_dung)}</p>
                  </div>
                  <div className="shrink-0 px-4 py-2 rounded-xl bg-amber-100 text-amber-800 font-oswald font-bold text-base">
                    {p.loai_giam === 'phan_tram' ? `-${p.muc_giam}%` : `-${(p.muc_giam / 1000).toFixed(0)}K`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* News & Promotions section */}
      <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex items-center justify-between mb-7 border-b-2 border-[#03599d] pb-3">
          <h2 className="font-oswald uppercase text-3xl sm:text-4xl font-bold text-[#03599d]">
            Tin mới và ưu đãi
          </h2>
          <Link to="/tin-tuc" className="text-base font-semibold text-[#03599d] hover:text-[#f97316] flex items-center gap-1.5">
            Xem tất cả <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7">
          {news.slice(0, 4).map((n) => (
            <Link
              key={n.id}
              to="/tin-tuc"
              className="group bg-white rounded-2xl overflow-hidden border border-slate-200 hover:shadow-xl hover:-translate-y-1 transition flex flex-col"
            >
              <div className="aspect-[16/10] bg-slate-100 overflow-hidden relative">
                <img
                  src={n.hinh_anh}
                  alt={n.tieu_de}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                />
                <span className="absolute top-2.5 left-2.5 text-[11px] font-bold uppercase px-2.5 py-0.5 rounded bg-[#f97316] text-white shadow">
                  {n.loai === 'khuyen_mai' ? 'Khuyến mãi' : n.loai === 'su_kien' ? 'Sự kiện' : 'Tin tức'}
                </span>
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <p className="text-xs text-slate-400 mb-1.5">{formatDateVN(n.ngay_dang)}</p>
                <h3 className="font-oswald font-bold text-lg text-[#03599d] group-hover:text-[#f97316] line-clamp-2 uppercase">
                  {n.tieu_de}
                </h3>
                <p className="text-sm text-slate-600 mt-2 line-clamp-2 flex-1">{n.tom_tat}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
