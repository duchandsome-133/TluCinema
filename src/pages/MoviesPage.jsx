import React, { useEffect, useState } from 'react';
import { Search, Filter, MapPin } from 'lucide-react';
import { apiFetch } from '../api';
import { useApp } from '../context/AppContext';
import MovieCard from '../components/MovieCard';

export default function MoviesPage() {
  const { branches, selectedBranchId, selectBranch, selectedBranch } = useApp();
  const [status, setStatus] = useState('all');
  const [genre, setGenre] = useState('all');
  const [search, setSearch] = useState('');
  const [genres, setGenres] = useState([]);
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/genres').then(setGenres).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ status, genre });
    if (search.trim()) params.set('search', search.trim());
    if (selectedBranchId && status !== 'sap_chieu' && status !== 'all') params.set('branchId', String(selectedBranchId));
    apiFetch(`/api/movies?${params.toString()}`)
      .then(setMovies)
      .catch(() => setMovies([]))
      .finally(() => setLoading(false));
  }, [status, genre, search, selectedBranchId]);

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b-2 border-[#03599d] pb-4 mb-6">
        <div>
          <h1 className="font-oswald text-3xl uppercase font-bold text-[#03599d]">Kho phim TLU Cinema</h1>
          <p className="text-sm text-slate-500 mt-1">
            Chi nhánh hiện tại: <strong className="text-slate-800">{selectedBranch?.ten}</strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { k: 'all', l: 'Tất cả' },
            { k: 'dang_chieu', l: 'Đang chiếu' },
            { k: 'sap_chieu', l: 'Sắp chiếu' },
            { k: 'dac_biet', l: 'Suất đặc biệt' },
          ].map((t) => (
            <button
              key={t.k}
              onClick={() => setStatus(t.k)}
              className={`px-4 py-1.5 rounded-full text-sm font-semibold transition cursor-pointer ${
                status === t.k ? 'bg-[#03599d] text-white' : 'bg-slate-100 text-slate-700 hover:bg-sky-50'
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 mb-8 bg-[#f8f9fb] p-4 rounded-xl border border-slate-200">
        <div className="relative min-w-[210px]">
          <MapPin className="w-4 h-4 text-[#03599d] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            aria-label="Chọn địa điểm rạp"
            value={selectedBranchId || ''}
            onChange={(e) => selectBranch(e.target.value)}
            className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-[#03599d] focus:outline-none focus:border-[#03599d] cursor-pointer"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.ten}</option>
            ))}
          </select>
        </div>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nhập tên phim cần tìm..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#03599d]"
          />
        </div>
        <div className="relative min-w-[200px]">
          <Filter className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#03599d]"
          >
            <option value="all">Tất cả thể loại</option>
            {genres.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-slate-400">Đang tải danh sách phim...</div>
      ) : movies.length === 0 ? (
        <div className="py-16 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300">
          Không tìm thấy phim phù hợp.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {movies.map((m) => (
            <MovieCard key={m.id} movie={m} />
          ))}
        </div>
      )}
    </div>
  );
}
