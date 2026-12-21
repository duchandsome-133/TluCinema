import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell,
} from 'recharts';
import { Download, DollarSign, Ticket, ShoppingBag, Users, AlertCircle, RefreshCw } from 'lucide-react';
import { apiFetch, downloadWithAuth, formatMoney } from '../../api';
import { useApp } from '../../context/AppContext';

const COLORS = ['#03599d', '#f97316', '#258dcf', '#10b981', '#eab308'];

export default function AdminDashboardTab({ branches }) {
  const { showToast } = useApp();
  const [branchId, setBranchId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [summary, setSummary] = useState(null);
  const [report, setReport] = useState({ byDate: [], byMovie: [], byBranch: [], byChannel: [] });
  const [loading, setLoading] = useState(false);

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
    Promise.all([
      apiFetch(`/api/admin/summary${q}`),
      apiFetch(`/api/admin/reports/revenue${q}`),
    ])
      .then(([s, r]) => { setSummary(s); setReport(r); })
      .catch((err) => showToast(err.message, 'error'))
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

  const dateTotals = useMemo(() => {
    return report.byDate.reduce(
      (acc, r) => ({
        so_don: acc.so_don + Number(r.so_don || 0),
        doanh_thu_ve: acc.doanh_thu_ve + Number(r.doanh_thu_ve || 0),
        doanh_thu_combo: acc.doanh_thu_combo + Number(r.doanh_thu_combo || 0),
        doanh_thu: acc.doanh_thu + Number(r.doanh_thu || 0),
      }),
      { so_don: 0, doanh_thu_ve: 0, doanh_thu_combo: 0, doanh_thu: 0 }
    );
  }, [report.byDate]);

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
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <h3 className="font-oswald uppercase text-lg font-bold text-[#03599d] mb-4">Doanh thu theo phim</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.byMovie} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tickFormatter={(v) => `${Math.round(v / 1000)}K`} />
                <YAxis type="category" dataKey="ten_phim" width={140} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatMoney(val)} />
                <Bar dataKey="doanh_thu" fill="#03599d" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
          <h3 className="font-oswald uppercase text-lg font-bold text-[#03599d] mb-4">Tỷ trọng theo chi nhánh</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={report.byBranch}
                  dataKey="doanh_thu"
                  nameKey="ten_chi_nhanh"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                >
                  {report.byBranch.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => formatMoney(val)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Revenue by date table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-5 py-3 bg-[#f8f9fb] border-b font-oswald uppercase font-bold text-[#03599d]">
          Doanh thu chi tiết theo ngày
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left">Ngày</th>
                <th className="px-4 py-2.5 text-center">Số đơn</th>
                <th className="px-4 py-2.5 text-right">Tiền vé</th>
                <th className="px-4 py-2.5 text-right">Tiền combo</th>
                <th className="px-4 py-2.5 text-right">Tổng doanh thu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.byDate.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">Không có dữ liệu doanh thu trong khoảng thời gian đã chọn.</td>
                </tr>
              ) : (
                report.byDate.map((r) => (
                  <tr key={r.ngay} className="hover:bg-sky-50/40">
                    <td className="px-4 py-2.5 font-medium">{r.ngay}</td>
                    <td className="px-4 py-2.5 text-center">{r.so_don}</td>
                    <td className="px-4 py-2.5 text-right">{formatMoney(r.doanh_thu_ve)}</td>
                    <td className="px-4 py-2.5 text-right">{formatMoney(r.doanh_thu_combo)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-[#03599d]">{formatMoney(r.doanh_thu)}</td>
                  </tr>
                ))
              )}
            </tbody>
            {report.byDate.length > 0 && (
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
      </div>
    </div>
  );
}
