import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ShowtimeModal from './components/ShowtimeModal';
import TrailerModal from './components/TrailerModal';

import HomePage from './pages/HomePage';
import MoviesPage from './pages/MoviesPage';
import MovieDetailPage from './pages/MovieDetailPage';
import ShowtimesPage from './pages/ShowtimesPage';
import BookingPage from './pages/BookingPage';
import MyTicketsPage from './pages/MyTicketsPage';
import StaffPage from './pages/StaffPage';
import AdminPage from './pages/AdminPage';
import { BranchesPage, PricesPage, NewsPage, EmailDemoPage } from './pages/PricesAndBranchesPages';
import { LoginPage, RegisterPage, ForgotPasswordPage, ProfilePage } from './pages/AuthPages';

function ToastBanner() {
  const { toast, setToast } = useApp();
  if (!toast) return null;
  const styles =
    toast.type === 'error'
      ? 'bg-red-600 text-white'
      : toast.type === 'info'
      ? 'bg-[#03599d] text-white'
      : 'bg-emerald-600 text-white';
  const Icon = toast.type === 'error' ? AlertCircle : toast.type === 'info' ? Info : CheckCircle2;

  return (
    <div className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 text-sm font-medium max-w-sm no-print ${styles}`}>
      <Icon className="w-5 h-5 shrink-0" />
      <span className="flex-1">{toast.message}</span>
      <button onClick={() => setToast(null)} className="opacity-80 hover:opacity-100"><X className="w-4 h-4" /></button>
    </div>
  );
}

function AppLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/phim" element={<MoviesPage />} />
          <Route path="/phim/:id" element={<MovieDetailPage />} />
          <Route path="/lich-chieu" element={<ShowtimesPage />} />
          <Route path="/rap" element={<BranchesPage />} />
          <Route path="/gia-ve" element={<PricesPage />} />
          <Route path="/tin-tuc" element={<NewsPage />} />
          <Route path="/dat-ve/:showtimeId" element={<BookingPage />} />
          <Route path="/ve-cua-toi" element={<MyTicketsPage />} />
          <Route path="/dang-nhap" element={<LoginPage />} />
          <Route path="/dang-ky" element={<RegisterPage />} />
          <Route path="/quen-mat-khau" element={<ForgotPasswordPage />} />
          <Route path="/tai-khoan" element={<ProfilePage />} />
          <Route path="/hop-thu-demo" element={<EmailDemoPage />} />
          <Route path="/nhan-vien" element={<StaffPage />} />
          <Route path="/quan-tri" element={<AdminPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </main>
      <Footer />
      <ShowtimeModal />
      <TrailerModal />
      <ToastBanner />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppLayout />
      </BrowserRouter>
    </AppProvider>
  );
}
