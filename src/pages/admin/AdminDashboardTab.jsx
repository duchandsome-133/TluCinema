import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell,
} from 'recharts';
import {
  Download, DollarSign, Ticket, ShoppingBag, Users, AlertCircle,
  RefreshCw, BarChart3, PieChart as PieChartIcon, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { apiFetch, downloadWithAuth, formatMoney } from '../../api';
import { useApp } from '../../context/AppContext';

const COLORS = ['#03599d', '#f97316', '#258dcf', '#10b981', '#eab308', '#8b5cf6'];
const PAGE_SIZE = 10;

function formatCompactVND(value) {
  const num = Number(value || 0);
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)} tỷ`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)} tr`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}K`;
  return `${num}đ`;
}

function formatDateVN(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function MovieTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-lg p-3 text-xs space-y-1 max-w-[240px]">
      <p className="font-bold text-[#03599d] text-sm leading-snug">{item.ten_phim}</p>
      <p className="text-slate-600">Số vé bán: <span className="font-semibold text-slate-800">{item.so_ve ?? 0} vé</span></p>
      <p className="text-slate-600">Số đơn thành công: <span className="font-semibold text-slate-800">{item.so_don ?? 0} đơn</span></p>
      <p className="text-slate-600">Tổng doanh thu: <span className="font-bold text-[#f97316]">{formatMoney(item.doanh_thu)}</span></p>
    </div>
  );
}

function BranchTooltip({ active, payload, totalRevenue }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  const pct = totalRevenue > 0 ? ((Number(item.doanh_thu || 0) / totalRevenue) * 100).toFixed(1) : '0.0';
  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-lg p-3 text-xs space-y-1">
      <p className="font-bold text-[#03599d] text-sm">{item.ten_chi_nhanh}</p>
      <p className="text-slate-600">Doanh thu: <span className="font-bold text-[#f97316]">{formatMoney(item.doanh_thu)}</span></p>
      <p className="text-slate-600">Tỷ trọng: <span className="font-semibold text-slate-800">{pct}%</span></p>
      <p className="text-slate-600">Số đơn thành công: <span className="font-semibold text-slate-800">{item.so_don ?? 0} đơn</span></p>
    </div>
  );
}

export default function AdminDashboardTab({ branches }) {
  const { showToast } = useApp();
  const [branchId, setBranchId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [summary, setSummary] = useState(null);
  const [report, setReport] = useState({ byDate: [], byMovie: [], byBranch: [], byChannel: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (branchId) params.set('branchId', branchId);
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    const str = params.toString();
    return str ? `?${str}` : '';
  }, [branchId, fromDate, toDate]);

  const loadData = useCallback(() => {
    const q = buildQueryString();
    setLoading(true);
    setError(null);
    Promise.all([
      apiFetch(`/api/admin/summary${q}`),
      apiFetch(`/api/admin/reports/revenue${q}`),
    ])
      .then(([s, r]) => {
        setSummary(s);
        setReport({
          byDate: Array.isArray(r?.byDate) ? r.byDate : [],
          byMovie: Array.isArray(r?.byMovie) ? r.byMovie : [],
          byBranch: Array.isArray(r?.byBranch) ? r.byBranch : [],
          byChannel: Array.isArray(r?.byChannel) ? r.byChannel : [],
        });
        setPage(1);
      })
      .catch((err) => {
        const msg = err?.message || 'Không thể tải dữ liệu thống kê doanh thu.';
        setError(msg);
        showToast(msg, 'error');
      })
      .finally(() => setLoading(false));
  }, [buildQueryString, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const setPresetRange = (preset) => {
    const now = new Date();
    const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
    } else if (preset === 'today') {
      const t = toISO(now);
      setFromDate(t);
      setToDate(t);
    } else if (preset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setFromDate(toISO(start));
      setToDate(toISO(end));
    }
  };

  const movieChartData = useMemo(() => {
    return [...report.byMovie]
      .map((m) => ({
        ...m,
        doanh_thu: Number(m.doanh_thu || 0),
        so_ve: Number(m.so_ve || 0),
        so_don: Number(m.so_don || 0),
      }))
      .sort((a, b) => b.doanh_thu - a.doanh_thu);
  }, [report.byMovie]);

  const branchChartData = useMemo(() => {
    return report.byBranch
      .map((b) => ({
        ...b,
        doanh_thu: Number(b.doanh_thu || 0),
        so_don: Number(b.so_don || 0),
      }))
      .filter((b) => b.doanh_thu > 0)
      .sort((a, b) => b.doanh_thu - a.doanh_thu);
  }, [report.byBranch]);

  const totalBranchRevenue = useMemo(() => {
    return branchChartData.reduce((sum, b) => sum + b.doanh_thu, 0);
  }, [branchChartData]);

  const sortedByDate = useMemo(() => {
    return [...report.byDate].sort((a, b) => String(b.ngay).localeCompare(String(a.ngay)));
  }, [report.byDate]);

  const totalPages = Math.max(1, Math.ceil(sortedByDate.length / PAGE_SIZE));
  const paginatedByDate = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return sortedByDate.slice(start, start + PAGE_SIZE);
  }, [sortedByDate, page]);

  const dateTotals = useMemo(() => {
    return sortedByDate.reduce(
      (acc, r) => ({
        so_don: acc.so_don + Number(r.so_don || 0),
        doanh_thu_ve: acc.doanh_thu_ve + Number(r.doanh_thu_ve || 0),
        doanh_thu_combo: acc.doanh_thu_combo + Number(r.doanh_thu_combo || 0),
        doanh_thu: acc.doanh_thu + Number(r.doanh_thu || 0),
      }),
      { so_don: 0, doanh_thu_ve: 0, doanh_thu_combo: 0, doanh_thu: 0 }
    );
  }, [sortedByDate]);

  const handleExport = async () => {
    try {
      const q = buildQueryString();
      await downloadWithAuth(`/api/admin/reports/revenue/export/xlsx${q}`, 'TLU_Cinema_BaoCaoDoanhThu.xlsx');
      showToast('Đã xuất báo cáo doanh thu Excel!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <label className="text-sm font-semibold text-slate-600">Chi nhánh:</label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-medium"
            >
              <option value="">Tất cả chi nhánh</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.ten}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
              title="Từ ngày"
            />
            <span className="text-slate-400 text-xs">→</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
              title="Đến ngày"
            />
          </div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setPresetRange('all')} className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-sky-50 text-xs font-semibold text-slate-700 cursor-pointer">Tất cả</button>
            <button type="button" onClick={() => setPresetRange('today')} className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-sky-50 text-xs font-semibold text-slate-700 cursor-pointer">Hôm nay</button>
            <button type="button" onClick={() => setPresetRange('month')} className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-sky-50 text-xs font-semibold text-slate-700 cursor-pointer">Tháng này</button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
          </button>
          <button
            onClick={handleExport}
            className="btn-beta px-4 py-2 rounded-lg font-oswald uppercase font-bold text-xs flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Xuất Excel báo cáo
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-red-700 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Thử tải lại
          </button>
        </div>
      )}

      {/* KPI cards */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <DollarSign className="w-5 h-5 text-[#03599d] mb-1" />
            <p className="text-xs text-slate-500">Tổng doanh thu</p>
            <p className="font-oswald text-2xl font-bold text-[#03599d]">{formatMoney(summary.doanh_thu)}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <Ticket className="w-5 h-5 text-emerald-600 mb-1" />
            <p className="text-xs text-slate-500">Vé đã bán</p>
            <p className="font-oswald text-2xl font-bold text-slate-800">{summary.tong_ve_ban}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <ShoppingBag className="w-5 h-5 text-[#f97316] mb-1" />
            <p className="text-xs text-slate-500">Đơn Online / Quầy</p>
            <p className="font-oswald text-2xl font-bold text-slate-800">{summary.don_online} / {summary.don_tai_quay}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <Users className="w-5 h-5 text-sky-600 mb-1" />
            <p className="text-xs text-slate-500">Khách hàng</p>
            <p className="font-oswald text-2xl font-bold text-slate-800">{summary.tong_khach_hang}</p>
          </div>
          <div className="bg-white rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs">
            <AlertCircle className="w-5 h-5 text-amber-600 mb-1" />
            <p className="text-xs text-amber-700">Chờ hoàn tiền</p>
            <p className="font-oswald text-2xl font-bold text-amber-700">{summary.hoan_tien_cho_xu_ly} đơn</p>
            <p className="text-[11px] text-amber-600 mt-0.5">{formatMoney(summary.tien_cho_hoan || 0)}</p>
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Movie Revenue Column Chart */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-oswald uppercase text-lg font-bold text-[#03599d] flex items-center gap-2">
              <BarChart3 className="w-5 h-5" /> Doanh thu theo phim
            </h3>
            {movieChartData.length > 0 && (
              <span className="text-xs text-slate-500">{movieChartData.length} phim</span>
            )}
          </div>

          {loading ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">
              <RefreshCw className="w-5 h-5 animate-spin mr-2 text-[#03599d]" /> Đang tải biểu đồ...
            </div>
          ) : movieChartData.length === 0 ? (
            <div className="h-72 flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-lg border border-dashed border-slate-200 px-4">
              <BarChart3 className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm text-slate-500">Chưa có dữ liệu doanh thu trong khoảng thời gian đã chọn</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div style={{ minWidth: movieChartData.length > 5 ? `${movieChartData.length * 105}px` : '100%' }} className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={movieChartData} margin={{ top: 10, right: 16, left: 10, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="ten_phim"
                      interval={0}
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickFormatter={(v) => (v && v.length > 16 ? `${v.slice(0, 15)}…` : v)}
                      angle={movieChartData.length > 4 ? -15 : 0}
                      textAnchor={movieChartData.length > 4 ? 'end' : 'middle'}
                      height={48}
                    />
                    <YAxis
                      tickFormatter={formatCompactVND}
                      tick={{ fontSize: 11, fill: '#475569' }}
                      width={60}
                    />
                    <Tooltip content={<MovieTooltip />} />
                    <Bar dataKey="doanh_thu" fill="#03599d" radius={[6, 6, 0, 0]} maxBarSize={56} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        {/* Branch Share Donut Chart */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-oswald uppercase text-lg font-bold text-[#03599d] flex items-center gap-2">
              <PieChartIcon className="w-5 h-5" /> Tỷ trọng theo chi nhánh
            </h3>
            {branchChartData.length > 0 && (
              <span className="text-xs text-slate-500">{branchChartData.length} chi nhánh có doanh thu</span>
            )}
          </div>

          {loading ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">
              <RefreshCw className="w-5 h-5 animate-spin mr-2 text-[#03599d]" /> Đang tải biểu đồ...
            </div>
          ) : branchChartData.length === 0 ? (
            <div className="h-72 flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-lg border border-dashed border-slate-200 px-4">
              <PieChartIcon className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm text-slate-500">Chưa có dữ liệu doanh thu trong khoảng thời gian đã chọn</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4 h-auto sm:h-72">
              <div className="h-56 sm:h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={branchChartData}
                      dataKey="doanh_thu"
                      nameKey="ten_chi_nhanh"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={86}
                      paddingAngle={2}
                    >
                      {branchChartData.map((_, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<BranchTooltip totalRevenue={totalBranchRevenue} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5 overflow-y-auto max-h-64 pr-1">
                {branchChartData.map((b, idx) => {
                  const pct = totalBranchRevenue > 0 ? ((b.doanh_thu / totalBranchRevenue) * 100).toFixed(1) : '0.0';
                  return (
                    <div key={b.ten_chi_nhanh} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50/80 border border-slate-100 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                        />
                        <span className="font-semibold text-slate-700 truncate">{b.ten_chi_nhanh}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-bold text-[#03599d] block">{formatMoney(b.doanh_thu)}</span>
                        <span className="text-[11px] text-slate-500">{pct}% ({b.so_don} đơn)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Revenue by date table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-5 py-3 bg-[#f8f9fb] border-b flex flex-wrap items-center justify-between gap-2">
          <span className="font-oswald uppercase font-bold text-[#03599d]">
            Doanh thu chi tiết theo ngày
          </span>
          {sortedByDate.length > 0 && (
            <span className="text-xs text-slate-500">
              {sortedByDate.length} ngày có giao dịch thành công
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left">Ngày</th>
                <th className="px-4 py-2.5 text-center">Số đơn hàng thành công</th>
                <th className="px-4 py-2.5 text-right">Tiền vé</th>
                <th className="px-4 py-2.5 text-right">Tiền combo</th>
                <th className="px-4 py-2.5 text-right">Tổng doanh thu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Đang tải dữ liệu doanh thu...
                  </td>
                </tr>
              ) : sortedByDate.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Chưa có dữ liệu doanh thu trong khoảng thời gian đã chọn.
                  </td>
                </tr>
              ) : (
                paginatedByDate.map((r) => (
                  <tr key={r.ngay} className="hover:bg-sky-50/40">
                    <td className="px-4 py-2.5 font-medium text-slate-800">{formatDateVN(r.ngay)}</td>
                    <td className="px-4 py-2.5 text-center">{r.so_don}</td>
                    <td className="px-4 py-2.5 text-right">{formatMoney(r.doanh_thu_ve)}</td>
                    <td className="px-4 py-2.5 text-right">{formatMoney(r.doanh_thu_combo)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-[#03599d]">{formatMoney(r.doanh_thu)}</td>
                  </tr>
                ))
              )}
            </tbody>
            {sortedByDate.length > 0 && (
              <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold text-sm">
                <tr>
                  <td className="px-4 py-2.5 text-slate-700">Tổng cộng</td>
                  <td className="px-4 py-2.5 text-center text-slate-700">{dateTotals.so_don}</td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{formatMoney(dateTotals.doanh_thu_ve)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{formatMoney(dateTotals.doanh_thu_combo)}</td>
                  <td className="px-4 py-2.5 text-right text-[#03599d]">{formatMoney(dateTotals.doanh_thu)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between text-xs text-slate-600">
            <span>
              Trang <strong>{page}</strong> / {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Trước
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                Sau <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
