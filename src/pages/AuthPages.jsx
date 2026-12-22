import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, KeyRound, User, Shield, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../api';
import { useApp } from '../context/AppContext';

export function LoginPage() {
  const { login, showToast } = useApp();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, mat_khau: password }),
      });
      login(data.token, data.user);
      showToast(`Chào mừng ${data.user.ho_ten}!`);
      if (data.user.vai_tro === 'quan_tri') navigate('/quan-tri');
      else if (data.user.vai_tro === 'nhan_vien') navigate('/nhan-vien');
      else navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (em, pw) => {
    setEmail(em);
    setPassword(pw);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="flex justify-center mb-6">
        <img
          src="/images/tlu-cinema-logo.webp"
          alt="TLU Cinema"
          className="h-[68px] w-auto object-contain"
        />
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
        <div className="bg-gradient-to-r from-[#03599d] to-[#258dcf] p-6 text-white text-center">
          <LogIn className="w-8 h-8 mx-auto mb-2" />
          <h1 className="font-oswald text-2xl font-bold uppercase">Đăng nhập TLU Cinema</h1>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#03599d]"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Mật khẩu</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#03599d]"
            />
          </div>
          <div className="flex justify-end">
            <Link to="/quen-mat-khau" className="text-xs text-[#03599d] hover:underline font-medium">Quên mật khẩu?</Link>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full btn-beta py-2.5 rounded-lg font-oswald uppercase font-bold tracking-wider cursor-pointer"
          >
            {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>

          <p className="text-center text-sm text-slate-600">
            Chưa có tài khoản? <Link to="/dang-ky" className="text-[#03599d] font-bold hover:underline">Đăng ký ngay</Link>
          </p>

          <div className="pt-4 border-t border-slate-200">
            <p className="text-xs font-bold uppercase text-slate-500 mb-2">Điền nhanh tài khoản thử nghiệm:</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <button type="button" onClick={() => quickFill('khachhang@gmail.com', '123456')} className="py-1.5 px-2 rounded bg-sky-50 hover:bg-sky-100 text-[#03599d] font-semibold border border-sky-200 cursor-pointer">Khách hàng</button>
              <button type="button" onClick={() => quickFill('admin@tlucinema.vn', 'admin123')} className="py-1.5 px-2 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold border border-slate-300 cursor-pointer">Quản trị</button>
              <button type="button" onClick={() => quickFill('nv.tayson@tlucinema.vn', 'staff123')} className="py-1.5 px-2 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold border border-amber-200 cursor-pointer">NV Tây Sơn</button>
              <button type="button" onClick={() => quickFill('nv.caugiay@tlucinema.vn', 'staff123')} className="py-1.5 px-2 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold border border-amber-200 cursor-pointer">NV Cầu Giấy</button>
              <button type="button" onClick={() => quickFill('nv.mydinh@tlucinema.vn', 'staff123')} className="py-1.5 px-2 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold border border-amber-200 cursor-pointer">NV Mỹ Đình</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { login, showToast } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState({ ho_ten: '', email: '', so_dien_thoai: '', mat_khau: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.mat_khau !== form.confirm) return setError('Mật khẩu xác nhận không khớp.');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          ho_ten: form.ho_ten,
          email: form.email,
          so_dien_thoai: form.so_dien_thoai,
          mat_khau: form.mat_khau,
        }),
      });
      login(data.token, data.user);
      showToast('Đăng ký thành công! Chào mừng bạn đến với TLU Cinema.');
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="flex justify-center mb-6">
        <img
          src="/images/tlu-cinema-logo.webp"
          alt="TLU Cinema"
          className="h-[68px] w-auto object-contain"
        />
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
        <div className="bg-gradient-to-r from-[#03599d] to-[#258dcf] p-6 text-white text-center">
          <UserPlus className="w-8 h-8 mx-auto mb-2" />
          <h1 className="font-oswald text-2xl font-bold uppercase">Đăng ký thành viên</h1>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-3.5">
          {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
          <div>
            <label className="block text-sm font-semibold mb-1">Họ và tên</label>
            <input required value={form.ho_ten} onChange={(e) => setForm({ ...form, ho_ten: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">Email</label>
            <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">Số điện thoại</label>
            <input value={form.so_dien_thoai} onChange={(e) => setForm({ ...form, so_dien_thoai: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">Mật khẩu</label>
            <input type="password" required minLength={6} value={form.mat_khau} onChange={(e) => setForm({ ...form, mat_khau: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1">Nhập lại mật khẩu</label>
            <input type="password" required value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <button disabled={loading} className="w-full btn-beta py-2.5 rounded-lg font-oswald uppercase font-bold tracking-wider cursor-pointer mt-2">
            {loading ? 'Đang tạo tài khoản...' : 'Đăng ký ngay'}
          </button>
          <p className="text-center text-sm text-slate-600">
            Đã có tài khoản? <Link to="/dang-nhap" className="text-[#03599d] font-bold hover:underline">Đăng nhập</Link>
          </p>
        </form>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { showToast } = useApp();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPass, setNewPass] = useState('');
  const [demoToken, setDemoToken] = useState('');
  const [error, setError] = useState('');

  const handleRequest = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
      setDemoToken(res.demo_token);
      setToken(res.demo_token);
      setStep(2);
      showToast('Đã gửi mã đặt lại mật khẩu (xem trong Hộp thư mô phỏng).');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, mat_khau_moi: newPass }) });
      showToast('Đặt lại mật khẩu thành công!');
      navigate('/dang-nhap');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
        <div className="bg-[#03599d] p-6 text-white text-center">
          <KeyRound className="w-8 h-8 mx-auto mb-2" />
          <h1 className="font-oswald text-2xl font-bold uppercase">Đặt lại mật khẩu</h1>
        </div>
        <div className="p-6 space-y-4">
          {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
          {step === 1 ? (
            <form onSubmit={handleRequest} className="space-y-4">
              <p className="text-sm text-slate-600">Nhập email tài khoản để nhận mã xác nhận đặt lại mật khẩu.</p>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="khachhang@gmail.com" className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm" />
              <button className="w-full btn-beta py-2.5 rounded-lg font-oswald uppercase font-bold">Gửi mã xác nhận</button>
            </form>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <div>Email mô phỏng đã gửi! Mã xác nhận: <code className="font-bold">{demoToken}</code></div>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">Mã xác nhận</label>
                <input required value={token} onChange={(e) => setToken(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono" />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">Mật khẩu mới</label>
                <input type="password" required minLength={6} value={newPass} onChange={(e) => setNewPass(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <button className="w-full btn-beta py-2.5 rounded-lg font-oswald uppercase font-bold">Cập nhật mật khẩu</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { user, setUser, showToast } = useApp();
  const [hoTen, setHoTen] = useState(user?.ho_ten || '');
  const [sdt, setSdt] = useState(user?.so_dien_thoai || '');
  const [pw, setPw] = useState({ old: '', next: '' });

  const handleProfile = async (e) => {
    e.preventDefault();
    try {
      const data = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ ho_ten: hoTen, so_dien_thoai: sdt }),
      });
      setUser(data.user);
      showToast('Đã cập nhật thông tin cá nhân.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleChangePw = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'PUT',
        body: JSON.stringify({ mat_khau_cu: pw.old, mat_khau_moi: pw.next }),
      });
      setPw({ old: '', next: '' });
      showToast('Đổi mật khẩu thành công!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!user) return <div className="p-12 text-center">Vui lòng đăng nhập để xem thông tin tài khoản.</div>;

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <h1 className="font-oswald uppercase text-3xl font-bold text-[#03599d] border-b-2 border-[#03599d] pb-3">
        Thông tin tài khoản
      </h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form onSubmit={handleProfile} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <h2 className="font-oswald text-lg uppercase font-bold text-slate-800 flex items-center gap-2"><User className="w-5 h-5 text-[#03599d]" /> Hồ sơ cá nhân</h2>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Email</label>
            <input disabled value={user.email} className="w-full px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên</label>
            <input required value={hoTen} onChange={(e) => setHoTen(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
            <input value={sdt} onChange={(e) => setSdt(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <button className="btn-beta px-5 py-2 rounded-lg font-oswald uppercase font-bold text-sm cursor-pointer">Lưu thay đổi</button>
        </form>

        <form onSubmit={handleChangePw} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <h2 className="font-oswald text-lg uppercase font-bold text-slate-800 flex items-center gap-2"><Shield className="w-5 h-5 text-[#03599d]" /> Đổi mật khẩu</h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mật khẩu hiện tại</label>
            <input type="password" required value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mật khẩu mới</label>
            <input type="password" required minLength={6} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <button className="btn-beta-outline px-5 py-2 rounded-lg font-oswald uppercase font-bold text-sm cursor-pointer">Đổi mật khẩu</button>
        </form>
      </div>
    </div>
  );
}
